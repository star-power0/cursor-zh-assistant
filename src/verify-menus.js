'use strict';

const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'config.json');

const MENUS = ['文件', '编辑', '视图', '帮助'];
const PRESERVED = new Set(['Agent', 'Agents', 'Ctrl', 'Shift', 'Home', 'Composer 2.5 Fast', 'Multitask']);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function requestJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
}

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 1;
    this.ready = new Promise((resolve, reject) => {
      this.socket.once('open', resolve);
      this.socket.once('error', reject);
    });
  }

  async evaluate(expression, timeoutMs = 15000) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.socket.off('message', onMessage);
        reject(new Error('Timeout: Runtime.evaluate'));
      }, timeoutMs);
      const onMessage = data => {
        let message;
        try { message = JSON.parse(data.toString()); } catch { return; }
        if (message.id !== id) return;
        clearTimeout(timer);
        this.socket.off('message', onMessage);
        if (message.error) reject(new Error(message.error.message || JSON.stringify(message.error)));
        else resolve(message.result.result && message.result.result.value);
      };
      this.socket.on('message', onMessage);
      this.socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
    });
  }

  close() { this.socket.close(); }
}

function clickMenuExpression(label) {
  return `(() => {
    function normalize(value) { return String(value || '').replace(/\\s+/g, ' ').trim(); }
    function visible(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= innerHeight; }
    const candidates = Array.from(document.querySelectorAll('[role="menuitem"], [role="button"], button, div, span'))
      .filter(visible)
      .filter(el => normalize(el.textContent) === ${JSON.stringify(label)});
    const item = candidates.find(el => el.getBoundingClientRect().top < 60) || candidates[0];
    if (!item) return false;
    item.click();
    return true;
  })()`;
}

function collectMenuExpression() {
  return `(() => {
    if (window.__cursorZhAssistantRefresh) window.__cursorZhAssistantRefresh();
    function normalize(value) { return String(value || '').replace(/\\s+/g, ' ').trim(); }
    function visible(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= innerHeight; }
    function isNoise(text) {
      if (!text || !/[A-Za-z]/.test(text)) return true;
      if (/[\\u4e00-\\u9fa5]/.test(text)) return true;
      if (${JSON.stringify(Array.from(PRESERVED))}.includes(text)) return true;
      if (/^[A-Z]$/.test(text)) return true;
      if (/^[a-z][a-z]+ [a-z][a-z]+$/i.test(text)) return true;
      if ((/[+⇧⌘⌥^]/.test(text) || text.includes(String.fromCharCode(96))) && !/[一-龥]/.test(text) && text.length <= 24) return true;
      if (/^(Ctrl|Shift|Alt|Meta|\\+|,|-|=|\\d|\\s)+$/i.test(text)) return true;
      if (/^Ctrl[+A-Za-z0-9,-]+$/.test(text)) return true;
      return false;
    }
    const values = new Set();
    for (const el of document.querySelectorAll('[role="menu"], [role="menuitem"], .monaco-menu, .context-view, div, span')) {
      if (!visible(el)) continue;
      const text = normalize(el.textContent);
      if (text.length > 80) continue;
      if (!isNoise(text)) values.add(text);
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b));
  })()`;
}

async function main() {
  const config = readJson(CONFIG_PATH);
  const targets = await requestJson(`http://127.0.0.1:${config.debugPort}/json`);
  const page = targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl);
  if (!page) throw new Error('No Cursor page target found.');
  const client = new CdpClient(page.webSocketDebuggerUrl);
  const results = [];
  try {
    for (const menu of MENUS) {
      const clicked = await client.evaluate(clickMenuExpression(menu));
      await sleep(300);
      const items = clicked ? await client.evaluate(collectMenuExpression(), 20000) : [];
      results.push({ menu, clicked, items: Array.isArray(items) ? items : [] });
      await client.evaluate('document.body.click()');
      await sleep(100);
    }
  } finally {
    client.close();
  }
  const all = Array.from(new Set(results.flatMap(item => item.items))).sort((a, b) => a.localeCompare(b));
  console.log(JSON.stringify({ results, all, total: all.length }, null, 2));
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
