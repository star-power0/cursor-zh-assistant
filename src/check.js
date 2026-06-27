'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');

const ROOT = path.resolve(__dirname, '..');
const TRANSLATIONS_PATH = path.join(ROOT, 'config', 'translations.json');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function checkPort(port) {
  return new Promise(resolve => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, '127.0.0.1');
  });
}

async function main() {
  const report = [];
  function ok(name, detail) { report.push({ status: 'ok', name, detail }); }
  function fail(name, detail) { report.push({ status: 'fail', name, detail }); }

  const appStub = {
    getPath(name) {
      if (name !== 'userData') throw new Error(`Unsupported path request: ${name}`);
      return path.join(ROOT, '.tmp', 'user-data-check');
    }
  };

  let config;
  try {
    const { readRuntimeConfig } = require('./app-config');
    config = readRuntimeConfig(appStub);
    ok('runtime config', config.configFilePath);
  } catch (error) {
    fail('runtime config', error.message);
  }

  try {
    const translations = readJson(TRANSLATIONS_PATH);
    const count = Object.keys(translations).length;
    if (count > 0) ok('translations.json', `${count} entries`);
    else fail('translations.json', 'empty translation map');
  } catch (error) {
    fail('translations.json', error.message);
  }

  if (config) {
    if (config.cursorPath && fs.existsSync(config.cursorPath)) ok('Cursor path', config.cursorPath);
    else fail('Cursor path', `not found: ${config.cursorPath || 'empty path'}`);

    if (Number.isInteger(config.debugPort) && config.debugPort > 1024) {
      const available = await checkPort(config.debugPort);
      if (available) ok('debug port', `${config.debugPort} is available`);
      else fail('debug port', `${config.debugPort} is already in use; Cursor may already be running with this port`);
    } else {
      fail('debug port', `invalid port: ${config.debugPort}`);
    }
  }

  try {
    require('ws');
    ok('dependency: ws', 'installed');
  } catch {
    fail('dependency: ws', 'missing; run npm install');
  }

  try {
    require('electron');
    ok('dependency: electron', 'installed');
  } catch {
    fail('dependency: electron', 'missing; run npm install');
  }

  const failed = report.filter(item => item.status === 'fail');
  console.log(JSON.stringify({ pass: failed.length === 0, report }, null, 2));
  if (failed.length > 0) process.exit(1);
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
