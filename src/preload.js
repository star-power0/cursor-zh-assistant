'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('assistant', {
  getStatus: () => ipcRenderer.invoke('get-status'),
  launchCursor: () => ipcRenderer.invoke('launch-cursor'),
  inject: () => ipcRenderer.invoke('inject'),
  collectUnknownEnglish: () => ipcRenderer.invoke('collect-unknown-english'),
  scanCustomize: () => ipcRenderer.invoke('scan-customize'),
  scanSettings: () => ipcRenderer.invoke('scan-settings'),
  getConfig: () => ipcRenderer.invoke('get-config'),
  getReportStatus: () => ipcRenderer.invoke('get-report-status'),
  openReportsDir: () => ipcRenderer.invoke('open-reports-dir'),
  chooseCursorPath: () => ipcRenderer.invoke('choose-cursor-path'),
  chooseWorkspacePath: () => ipcRenderer.invoke('choose-workspace-path'),
  acceptAgreement: () => ipcRenderer.invoke('accept-agreement'),
  completeOnboarding: () => ipcRenderer.invoke('complete-onboarding'),
  resetOnboarding: () => ipcRenderer.invoke('reset-onboarding'),
  getTheme: () => ipcRenderer.invoke('get-theme'),
  setThemeSource: (source) => ipcRenderer.invoke('set-theme-source', source),
  onStatus: (callback) => ipcRenderer.on('status', (_event, status) => callback(status)),
  onTheme: (callback) => ipcRenderer.on('theme', (_event, theme) => callback(theme))
});
