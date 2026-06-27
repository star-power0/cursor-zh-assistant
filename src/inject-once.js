'use strict';

const WebSocket = require('ws');
const { buildInjectionScript } = require('./injector');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'config.json');
const TRANSLATIONS_PATH = path.join(ROOT, 'config', 'translations.json');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

async function requestJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
}

async function evaluate(webSocketDebuggerUrl, expression) {
  const socket = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });

  let id = 1;
  function call(method, params) {
    const currentId = id++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout: ${method}`)), 10000);
      function onMessage(data) {
        const message = JSON.parse(data.toString());
        if (message.id !== currentId) return;
        clearTimeout(timer);
        socket.off('message', onMessage);
        if (message.error) reject(new Error(message.error.message || JSON.stringify(message.error)));
        else resolve(message.result);
      }
      socket.on('message', onMessage);
      socket.send(JSON.stringify({ id: currentId, method, params }));
    });
  }

  try {
    return await call('Runtime.evaluate', { expression, awaitPromise: false, returnByValue: true });
  } finally {
    socket.close();
  }
}

async function main() {
  const config = readJson(CONFIG_PATH);
  const translations = readJson(TRANSLATIONS_PATH);
  const targets = await requestJson(`http://127.0.0.1:${config.debugPort}/json`);
  const pages = targets.filter(target => target.type === 'page' && target.webSocketDebuggerUrl);
  const script = buildInjectionScript(translations);
  const result = [];
  for (const page of pages) {
    await evaluate(page.webSocketDebuggerUrl, script);
    const probe = await evaluate(page.webSocketDebuggerUrl, `(() => ({ installed: !!window.__cursorZhAssistantInstalled, text: document.body.innerText.slice(0, 2000), hasChinese: /[\\u4e00-\\u9fa5]/.test(document.body.innerText) }))()`);
    result.push({ title: page.title, url: page.url, probe: probe.result && probe.result.value });
  }
  console.log(JSON.stringify({ injected: result.length, result }, null, 2));
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
