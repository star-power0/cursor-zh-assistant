'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BUNDLED_CONFIG_PATH = path.join(ROOT, 'config', 'config.json');
const PORTABLE_DATA_DIR_NAME = 'cursor-zh-assistant-data';

const DEFAULT_CONFIG = {
  cursorPath: '',
  workspacePath: '',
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

function fileExists(filePath) {
  return !!filePath && fs.existsSync(filePath);
}

function isPortableRuntime() {
  return !!process.env.PORTABLE_EXECUTABLE_DIR;
}

function getPortableDataDir() {
  return path.join(process.env.PORTABLE_EXECUTABLE_DIR || ROOT, PORTABLE_DATA_DIR_NAME);
}

function getDataRoot(app) {
  return isPortableRuntime() ? getPortableDataDir() : app.getPath('userData');
}

function getUserConfigPath(app) {
  return path.join(getDataRoot(app), 'config.json');
}

function detectWorkspacePath() {
  const candidates = [
    process.env.CURSOR_WORKSPACE,
    process.cwd()
  ].filter(Boolean);
  return candidates.find(candidate => {
    if (candidate === process.cwd()) return fileExists(path.join(candidate, 'package.json'));
    return fileExists(candidate);
  }) || '';
}

function getReportsDir(app) {
  return path.join(getDataRoot(app), 'reports');
}

function findCursorExeNear(commandPath) {
  if (!commandPath) return '';
  let directory = path.dirname(commandPath);
  for (let depth = 0; depth < 6; depth++) {
    const candidate = path.join(directory, 'Cursor.exe');
    if (fileExists(candidate)) return candidate;
    const parent = path.dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return '';
}

function detectCursorPath() {
  const candidates = [
    process.env.CURSOR_PATH,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Cursor', 'Cursor.exe') : '',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'cursor', 'Cursor.exe') : '',
    process.env['ProgramFiles'] ? path.join(process.env['ProgramFiles'], 'Cursor', 'Cursor.exe') : '',
    process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'Cursor', 'Cursor.exe') : '',
    process.env.PORTABLE_EXECUTABLE_DIR ? path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'Cursor.exe') : '',
    process.env.PORTABLE_EXECUTABLE_DIR ? path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'Cursor', 'Cursor.exe') : '',
    process.cwd() ? path.join(process.cwd(), 'Cursor.exe') : ''
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fileExists(candidate)) return candidate;
  }

  if (process.platform === 'win32') {
    const directResult = spawnSync('where', ['Cursor.exe'], { encoding: 'utf8' });
    if (directResult.status === 0) {
      const hits = String(directResult.stdout || '')
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);
      const existing = hits.find(fileExists);
      if (existing) return existing;
    }

    const commandResult = spawnSync('where', ['cursor'], { encoding: 'utf8' });
    if (commandResult.status === 0) {
      const commandPaths = String(commandResult.stdout || '')
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);
      for (const commandPath of commandPaths) {
        const nearby = findCursorExeNear(commandPath);
        if (nearby) return nearby;
      }
    }
  }

  return '';
}

function buildResolvedConfig(sourceConfig = {}) {
  const merged = { ...DEFAULT_CONFIG, ...sourceConfig };
  if (!merged.workspacePath) {
    const detectedWorkspace = detectWorkspacePath();
    if (detectedWorkspace) merged.workspacePath = detectedWorkspace;
  }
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

function updateRuntimeConfig(app, patch) {
  const current = readRuntimeConfig(app);
  const next = buildResolvedConfig({ ...current, ...patch });
  writeUserConfig(app, next);
  return readRuntimeConfig(app);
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
    bundledConfigPath: BUNDLED_CONFIG_PATH,
    dataRoot: getDataRoot(app),
    reportsDir: getReportsDir(app),
    isPortableRuntime: isPortableRuntime()
  };
}

module.exports = {
  BUNDLED_CONFIG_PATH,
  DEFAULT_CONFIG,
  PORTABLE_DATA_DIR_NAME,
  detectCursorPath,
  detectWorkspacePath,
  getDataRoot,
  getReportsDir,
  getPortableDataDir,
  getUserConfigPath,
  isPortableRuntime,
  readRuntimeConfig,
  updateRuntimeConfig,
  writeUserConfig
};
