'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BUNDLED_CONFIG_PATH = path.join(ROOT, 'config', 'config.json');

const DEFAULT_CONFIG = {
  cursorPath: '',
  debugPort: 39228,
  autoLaunchCursor: true,
  autoInject: true,
  preserveTerms: [
    'Cursor',
    'Agent',
    'Agents',
    'Composer',
    'Chat',
    'MCP',
    'Tab',
    'Claude',
    'GPT',
    'Gemini',
    'GitHub',
    'VS Code'
  ]
};

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function getUserConfigPath(app) {
  return path.join(app.getPath('userData'), 'config.json');
}

function fileExists(filePath) {
  return !!filePath && fs.existsSync(filePath);
}

function detectCursorPath() {
  const candidates = [
    process.env.CURSOR_PATH,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Cursor', 'Cursor.exe') : '',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'cursor', 'Cursor.exe') : '',
    process.env['ProgramFiles'] ? path.join(process.env['ProgramFiles'], 'Cursor', 'Cursor.exe') : '',
    process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'Cursor', 'Cursor.exe') : ''
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fileExists(candidate)) return candidate;
  }

  if (process.platform === 'win32') {
    const result = spawnSync('where', ['Cursor.exe'], { encoding: 'utf8' });
    if (result.status === 0) {
      const hits = String(result.stdout || '')
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);
      const existing = hits.find(fileExists);
      if (existing) return existing;
    }
  }

  return '';
}

function buildResolvedConfig(sourceConfig = {}) {
  const merged = { ...DEFAULT_CONFIG, ...sourceConfig };
  if (!fileExists(merged.cursorPath)) {
    const detected = detectCursorPath();
    if (detected) merged.cursorPath = detected;
  }
  return merged;
}

function writeUserConfig(app, config) {
  const filePath = getUserConfigPath(app);
  ensureDir(filePath);
  fs.writeFileSync(filePath, JSON.stringify(config, null, 2) + '\n', 'utf8');
  return filePath;
}

function readRuntimeConfig(app) {
  const bundled = readJsonSafe(BUNDLED_CONFIG_PATH) || {};
  const userConfigPath = getUserConfigPath(app);
  const user = readJsonSafe(userConfigPath);
  const resolved = buildResolvedConfig({ ...bundled, ...(user || {}) });

  if (!user || JSON.stringify(user) !== JSON.stringify(resolved)) {
    writeUserConfig(app, resolved);
  }

  return {
    ...resolved,
    configFilePath: userConfigPath,
    bundledConfigPath: BUNDLED_CONFIG_PATH
  };
}

module.exports = {
  BUNDLED_CONFIG_PATH,
  DEFAULT_CONFIG,
  detectCursorPath,
  getUserConfigPath,
  readRuntimeConfig,
  writeUserConfig
};
