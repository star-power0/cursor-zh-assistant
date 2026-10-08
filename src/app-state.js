'use strict';

const fs = require('fs');
const path = require('path');
const { getDataRoot } = require('./app-config');

const DEFAULT_STATE = {
  acceptedAgreement: false,
  finishedOnboarding: false,
  themeSource: 'system'
};

function getStateFilePath(app) {
  return path.join(getDataRoot(app), 'app-state.json');
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function readAppState(app) {
  const filePath = getStateFilePath(app);
  if (!fs.existsSync(filePath)) return { ...DEFAULT_STATE };
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return { ...DEFAULT_STATE, ...parsed };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function writeAppState(app, patch) {
  const filePath = getStateFilePath(app);
  const nextState = { ...readAppState(app), ...patch };
  ensureDir(filePath);
  fs.writeFileSync(filePath, JSON.stringify(nextState, null, 2) + '\n', 'utf8');
  return nextState;
}

module.exports = {
  DEFAULT_STATE,
  getStateFilePath,
  readAppState,
  writeAppState
};
