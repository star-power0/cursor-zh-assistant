'use strict';

const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, nativeTheme, dialog, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { buildInjectionScript } = require('./injector');
const { scanCustomizePages, getCustomizeReportPaths } = require('./customize-scan');
const { scanSettingsPages, getSettingsReportPaths } = require('./settings-scan');
const { getStateFilePath, readAppState, writeAppState } = require('./app-state');
const { readRuntimeConfig, updateRuntimeConfig } = require('./app-config');

const ROOT = path.resolve(__dirname, '..');
const TRANSLATIONS_PATH = path.join(ROOT, 'config', 'translations.json');
const APP_ICON_PATH = path.join(ROOT, 'assets', 'cursor-zh-assistant-icon.png');
const REPORT_FILE_NAMES = [
  'unknown-english-report.json',
  'customize-report.json',
  'customize-report.md',
  'settings-report.json',
  'settings-report.md'
];

const PRESERVED_UNKNOWN_TERMS = [
  'Agent', 'Agents', 'Beta', 'BETA', 'Chat', 'Cursor', 'CursorWorkspace', 'Git', 'GitHub',
  'Home', 'HTTP/2', 'MCP', 'MCPs', 'Pro', 'Tab', 'Auto', 'OpenAI', 'Anthropic', 'Google',
  'Azure OpenAI', 'AWS Bedrock', 'Composer 2.5 Fast', 'Cursor Tab', 'Browser Tab'
];

let mainWindow;
let tray;
let appState;
let status = {
  cursorRunning: false,
  lastInject: '尚未注入',
  lastError: '',
  injectedTargets: 0,
  scan: { status: 'idle', active: false, type: '', stage: '', current: 0, total: 0, label: '', elapsedMs: 0, message: '', reportsDir: '' }
};
let activeScan = null;
let scanTimer = null;

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function ensureReportsDir(reportsDir) {
  fs.mkdirSync(reportsDir, { recursive: true });
}

function getConfig() {
  return readRuntimeConfig(app);
}

function getTranslations() {
  return readJson(TRANSLATIONS_PATH);
}

function getPublicState() {
  const state = appState || readAppState(app);
  return {
    acceptedAgreement: !!state.acceptedAgreement,
    finishedOnboarding: !!state.finishedOnboarding,
    stateFilePath: getStateFilePath(app)
  };
}

// 标题栏与窗口背景需要和渲染层用同一套颜色，主题切换时一起更新
const TITLEBAR_COLORS = {
  light: { color: '#f3f3f3', symbolColor: '#1b1b1b' },
  dark: { color: '#1b1b1b', symbolColor: '#f5f5f5' }
};

function getThemePayload() {
  const source = (appState && appState.themeSource) || 'system';
  return { source, shouldUseDarkColors: nativeTheme.shouldUseDarkColors };
}

function applyNativeTheme() {
  const source = (appState && appState.themeSource) || 'system';
  nativeTheme.themeSource = source;
  const colors = TITLEBAR_COLORS[nativeTheme.shouldUseDarkColors ? 'dark' : 'light'];
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.setTitleBarOverlay(colors);
      mainWindow.setBackgroundColor(colors.color);
    } catch {
      // 旧版 Windows 不支持标题栏覆盖层，忽略即可
    }
  }
}

function sendTheme() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('theme', getThemePayload());
  }
}

function setThemeSource(source) {
  const allowed = ['system', 'light', 'dark'];
  const next = allowed.includes(source) ? source : 'system';
  appState = writeAppState(app, { themeSource: next });
  applyNativeTheme();
  sendTheme();
  return getThemePayload();
}

function updateAppState(patch) {
  appState = writeAppState(app, patch);
  sendStatus();
  return getPublicState();
}

function getAppIcon() {
  if (!fs.existsSync(APP_ICON_PATH)) return null;
  const icon = nativeImage.createFromPath(APP_ICON_PATH);
  return icon.isEmpty() ? null : icon;
}

function createWindow() {
  const icon = getAppIcon();
  const colors = TITLEBAR_COLORS[nativeTheme.shouldUseDarkColors ? 'dark' : 'light'];
  mainWindow = new BrowserWindow({
    width: 1040,
    height: 720,
    minWidth: 900,
    minHeight: 600,
    title: 'Cursor 中文助手',
    icon: icon || undefined,
    backgroundColor: colors.color,
    // 隐藏系统标题栏，由 titleBarOverlay 绘制原生窗口按钮
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...colors, height: 32 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js')
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.on('close', (event) => {
    if (!app.isQuiting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  const icon = getAppIcon() || nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('Cursor 中文助手');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '显示窗口', click: () => mainWindow.show() },
    { label: '启动 Cursor', click: () => launchCursor().catch(setError) },
    { label: '重新注入中文', click: () => injectAllTargets().catch(setError) },
    { type: 'separator' },
    { label: '退出助手', click: () => { app.isQuiting = true; app.quit(); } }
  ]));
  tray.on('click', () => mainWindow.show());
}

function setError(error) {
  status.lastError = error && error.message ? error.message : String(error);
  sendStatus();
}

function setInfo(info) {
  status = { ...status, ...info, lastError: '' };
  sendStatus();
}

function clearScanTimer() {
  if (scanTimer) clearInterval(scanTimer);
  scanTimer = null;
}

function publishScan(scanPatch, errorMessage = null) {
  const scan = { ...status.scan, ...scanPatch };
  status = { ...status, scan, lastError: errorMessage === null ? status.lastError : errorMessage };
  sendStatus();
}

function beginScan(type, total, reportsDir) {
 if (activeScan) throw new Error(`${activeScan.type} 扫描正在进行，请等待完成`);
  activeScan = { type, total, reportsDir, startedAt: Date.now() };
 status = { ...status, lastInject: `正在扫描 ${type}...` };
  publishScan({ status: 'running', active: true, type, stage: '准备中', current: 0, total, label: '准备中', elapsedMs: 0, reportsDir, message: '正在准备扫描，旧报告会在新报告完成后覆盖' }, '');
  scanTimer = setInterval(() => {
    if (!activeScan) return;
    publishScan({ elapsedMs: Date.now() - activeScan.startedAt });
  }, 500);
}

function updateScan(progress) {
  if (!activeScan) return;
  publishScan({ ...progress, status: 'running', active: true, elapsedMs: Date.now() - activeScan.startedAt });
}

function finishScan(progress) {
  if (!activeScan) return;
  const scan = activeScan;
  clearScanTimer();
  publishScan({ ...progress, status: 'completed', active: false, type: scan.type, total: scan.total, reportsDir: scan.reportsDir, elapsedMs: Date.now() - scan.startedAt });
  activeScan = null;
}

function failScan(error) {
  if (!activeScan) return;
  const scan = activeScan;
  const message = error && error.message ? error.message : String(error);
  clearScanTimer();
  publishScan({ status: 'failed', active: false, type: scan.type, stage: '扫描失败', label: '扫描失败', reportsDir: scan.reportsDir, message, elapsedMs: Date.now() - scan.startedAt }, message);
  activeScan = null;
}

function sendStatus() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('status', { ...status, appState: getPublicState() });
  }
}

async function launchCursor() {
  const config = getConfig();
  if (!fs.existsSync(config.cursorPath)) {
    throw new Error(`找不到 Cursor: ${config.cursorPath}`);
  }
  const args = [
    `--remote-debugging-port=${config.debugPort}`,
    '--remote-debugging-address=127.0.0.1'
  ];
  if (config.workspacePath && fs.existsSync(config.workspacePath)) {
    args.unshift(config.workspacePath);
  }
  const childEnv = { ...process.env };
  delete childEnv.ELECTRON_RUN_AS_NODE;
  const child = spawn(config.cursorPath, args, {
    detached: true,
    stdio: 'ignore',
    cwd: path.dirname(config.cursorPath),
    env: childEnv
  });
  child.unref();
  setInfo({ cursorRunning: true, lastInject: 'Cursor 已启动，等待注入...' });
  setTimeout(() => injectAllTargets().catch(setError), 3500);
}

async function requestJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForTargets(debugPort, attempts = 30) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const targets = await requestJson(`http://127.0.0.1:${debugPort}/json`);
      if (Array.isArray(targets) && targets.length > 0) return targets;
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`无法连接 Cursor 调试端口 ${debugPort}: ${lastError ? lastError.message : '没有可用页面'}`);
}

async function evaluateTarget(webSocketDebuggerUrl, expression, options = {}) {
  const WebSocket = require('ws');
  const socket = new WebSocket(webSocketDebuggerUrl);
  let nextId = 1;

  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });

  function call(method, params) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off('message', onMessage);
        reject(new Error(`CDP command timed out: ${method}`));
      }, options.timeoutMs || 8000);

      function onMessage(data) {
        let message;
        try {
          message = JSON.parse(data.toString());
        } catch {
          return;
        }
        if (message.id !== id) return;
        clearTimeout(timer);
        socket.off('message', onMessage);
        if (message.error) {
          reject(new Error(`${method}: ${message.error.message || JSON.stringify(message.error)}`));
        } else {
          resolve(message.result);
        }
      }

      socket.on('message', onMessage);
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  try {
    const result = await call('Runtime.evaluate', {
      expression,
      awaitPromise: !!options.awaitPromise,
      returnByValue: true
    });
    return result.result && result.result.value;
  } finally {
    socket.close();
  }
}

async function injectAllTargets() {
  const config = getConfig();
  const translations = getTranslations();
  const script = buildInjectionScript(translations);
  const targets = await waitForTargets(config.debugPort);
  const pages = targets.filter(target => {
    if (target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
    const url = target.url || '';
    return !url.startsWith('devtools://');
  });
  let injected = 0;
  const errors = [];
  for (const page of pages) {
    try {
      await evaluateTarget(page.webSocketDebuggerUrl, script);
      injected++;
    } catch (error) {
      errors.push(`${page.title || page.url || 'unknown'}: ${error.message}`);
    }
  }
  if (injected === 0 && errors.length > 0) {
    throw new Error(errors.join('; '));
  }
  setInfo({ injectedTargets: injected, lastInject: `已注入 ${injected} 个窗口` });
  return injected;
}

async function collectUnknownEnglish() {
  const config = getConfig();
  const reportsDir = config.reportsDir;
  ensureReportsDir(reportsDir);
  const reportPath = path.join(reportsDir, 'unknown-english-report.json');
  const targets = await waitForTargets(config.debugPort);
  const page = targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl && !(target.url || '').startsWith('devtools://'));
  if (!page) throw new Error('没有可采集的 Cursor 页面');
  const expression = `(() => {
    if (window.__cursorZhAssistantRefresh) window.__cursorZhAssistantRefresh();
    const preserved = new Set(${JSON.stringify(PRESERVED_UNKNOWN_TERMS)});
    const values = new Map();
    const skipSelector = ['textarea','input','[contenteditable="true"]','.monaco-editor','.xterm','code','pre'].join(',');
    function normalize(value) { return String(value || '').replace(/\\s+/g, ' ').trim(); }
    function visible(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= innerHeight; }
    function isNoise(text) {
      if (!text || text.length < 2 || text.length > 260) return true;
      if (!/[A-Za-z]/.test(text)) return true;
      if (/[\\u4e00-\\u9fa5]/.test(text)) return true;
      if (preserved.has(text)) return true;
      if (/^[A-Z]$/.test(text)) return true;
      if (/^[^@\\s]+@[^@\\s]+$/.test(text)) return true;
      if (/^[a-z][a-z]+ [a-z][a-z]+$/i.test(text)) return true;
      if (/^[⇧⌘⌥^+A-Za-z0-9,./\\s-]+$/.test(text) && /[+⇧⌘⌥^]/.test(text)) return true;
      if (/^\\$?\\d+(?:[.,]\\d+)?\\/(?:mo|month|yr|year)$/i.test(text)) return true;
      if (/^[A-Z][a-z]{2} \\d{1,2}, \\d{4}$/.test(text)) return true;
      if (/^To pick up a draggable item, press the space bar\./.test(text)) return true;
      if (/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/i.test(text)) return true;
      if (/^(Codex|Composer|GPT|Grok|mimo|Opus|Sonnet|Coralogix|Datadog|Figma|Linear|Netlify|Railway|Slack)\\b/.test(text)) return true;
      return false;
    }
    for (const el of document.querySelectorAll('h1,h2,h3,p,span,div,label,button,[placeholder],[title],[aria-label]')) {
      if (!visible(el) || el.closest(skipSelector)) continue;
      const candidates = [el.textContent, el.getAttribute && el.getAttribute('placeholder'), el.getAttribute && el.getAttribute('title'), el.getAttribute && el.getAttribute('aria-label')];
      for (const value of candidates) {
        const text = normalize(value);
        if (isNoise(text)) continue;
        if (!values.has(text)) values.set(text, { text, tag: el.tagName, className: String(el.className || '').slice(0, 120) });
      }
    }
    return Array.from(values.values()).sort((a, b) => a.text.localeCompare(b.text));
  })()`;
  const items = await evaluateTarget(page.webSocketDebuggerUrl, expression, { timeoutMs: 20000 });
  const report = {
    title: page.title,
    url: page.url,
    reportsDir,
    jsonPath: reportPath,
    total: Array.isArray(items) ? items.length : 0,
    items: Array.isArray(items) ? items : [],
    generatedAt: new Date().toISOString()
  };
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  setInfo({ lastInject: `当前页未知英文 ${report.total} 条，已导出 ${reportPath}` });
  return report;
}

async function scanCustomize() {
  const config = getConfig();
  beginScan('Customize', 7, config.reportsDir);
  try {
    const report = await scanCustomizePages({
      config,
      reportsDir: config.reportsDir,
      onProgress: progress => updateScan(progress)
    });
    const reportPaths = getCustomizeReportPaths(config.reportsDir);
    const result = {
      type: 'customize',
      total: report.total,
      pageCount: report.pageCount,
      jsonPath: reportPaths.jsonPath,
      markdownPath: reportPaths.markdownPath
    };
    finishScan({ current: report.pageCount, stage: '报告已生成', message: `${report.total} 条剩余英文` });
    setInfo({ lastInject: `Customize 巡检完成：${report.total} 条，已导出 ${reportPaths.reportsDir}` });
    return result;
  } catch (error) {
    failScan(error);
    throw error;
  }
}

async function scanSettings() {
  const config = getConfig();
  beginScan('Settings', 18, config.reportsDir);
  try {
    const report = await scanSettingsPages({
      config,
      reportsDir: config.reportsDir,
      onProgress: progress => updateScan(progress)
    });
    const reportPaths = getSettingsReportPaths(config.reportsDir);
    const result = {
      type: 'settings',
      total: report.total,
      pageCount: report.pageCount,
      jsonPath: reportPaths.jsonPath,
      markdownPath: reportPaths.markdownPath
    };
    finishScan({ current: report.pageCount, stage: '报告已生成', message: `${report.total} 条剩余英文` });
    setInfo({ lastInject: `Settings 巡检完成：${report.total} 条，已导出 ${reportPaths.reportsDir}` });
    return result;
  } catch (error) {
    failScan(error);
    throw error;
  }
}

function getReportStatus() {
  const reportsDir = getConfig().reportsDir;
  ensureReportsDir(reportsDir);
  return {
    reportsDir,
    files: REPORT_FILE_NAMES.map(name => {
      const filePath = path.join(reportsDir, name);
      if (!fs.existsSync(filePath)) return { name, path: filePath, exists: false };
      const stat = fs.statSync(filePath);
      return { name, path: filePath, exists: true, size: stat.size, modifiedAt: stat.mtime.toISOString() };
    })
  };
}

async function openReportsDir() {
  const reportsDir = getReportStatus().reportsDir;
  const error = await shell.openPath(reportsDir);
  if (error) throw new Error(error);
  return reportsDir;
}

async function chooseCursorPath() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择 Cursor.exe',
    properties: ['openFile'],
    filters: [
      { name: 'Cursor 可执行文件', extensions: ['exe'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return getConfig();
  }
  const selectedPath = result.filePaths[0];
  if (path.basename(selectedPath).toLowerCase() !== 'cursor.exe') {
    throw new Error('请选择真实的 Cursor.exe 文件');
  }
  const config = updateRuntimeConfig(app, { cursorPath: selectedPath });
  setInfo({ lastInject: `已更新 Cursor 路径：${selectedPath}` });
  return config;
}

async function chooseWorkspacePath() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择 Cursor 工作区',
    properties: ['openDirectory']
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return getConfig();
  }
  const selectedPath = result.filePaths[0];
  const config = updateRuntimeConfig(app, { workspacePath: selectedPath });
  setInfo({ lastInject: '已更新 Cursor 工作区：' + selectedPath });
  return config;
}

ipcMain.handle('get-status', () => ({ ...status, appState: getPublicState() }));
ipcMain.handle('get-theme', () => getThemePayload());
ipcMain.handle('set-theme-source', (_event, source) => setThemeSource(source));
ipcMain.handle('launch-cursor', () => launchCursor());
ipcMain.handle('inject', () => injectAllTargets());
ipcMain.handle('get-config', () => getConfig());
ipcMain.handle('get-report-status', () => getReportStatus());
ipcMain.handle('open-reports-dir', () => openReportsDir());
ipcMain.handle('choose-cursor-path', () => chooseCursorPath());
ipcMain.handle('choose-workspace-path', () => chooseWorkspacePath());
ipcMain.handle('accept-agreement', () => updateAppState({ acceptedAgreement: true }));
ipcMain.handle('complete-onboarding', () => updateAppState({ finishedOnboarding: true }));
ipcMain.handle('reset-onboarding', () => updateAppState({ finishedOnboarding: false }));
ipcMain.handle('collect-unknown-english', () => collectUnknownEnglish());
ipcMain.handle('scan-customize', () => scanCustomize());
ipcMain.handle('scan-settings', () => scanSettings());

app.whenReady().then(() => {
  appState = readAppState(app);
  nativeTheme.themeSource = appState.themeSource || 'system';
  createWindow();
  createTray();
  // 跟随系统时，系统主题变化需要同步标题栏与页面
  nativeTheme.on('updated', () => {
    applyNativeTheme();
    sendTheme();
  });
  if (getConfig().autoLaunchCursor) {
    launchCursor().catch(setError);
  }
});

app.on('window-all-closed', (event) => event.preventDefault());
