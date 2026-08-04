'use strict';

const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'config.json');
const REPORTS_DIR = path.join(ROOT, 'reports');
const REPORT_PATH = path.join(REPORTS_DIR, 'unknown-english-report.json');

const PRESERVED = new Set([
  'Agent', 'Agents', 'Beta', 'BETA', 'Chat', 'Cursor', 'CursorWorkspace', 'Git', 'GitHub',
  'Home', 'HTTP/2', 'MCP', 'MCPs', 'Pro', 'Tab', 'Auto', 'OpenAI', 'Anthropic', 'Google',
  'Azure OpenAI', 'AWS Bedrock', 'Composer 2.5 Fast'
]);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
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

  async evaluate(expression, timeoutMs = 20000) {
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

function collectExpression(preserved) {
  return `(() => {
    if (window.__cursorZhAssistantRefresh) window.__cursorZhAssistantRefresh();
    const preserved = new Set(${JSON.stringify(Array.from(preserved))});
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
}

async function main() {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const config = readJson(CONFIG_PATH);
  const targets = await requestJson(`http://127.0.0.1:${config.debugPort}/json`);
  const page = targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl);
  if (!page) throw new Error('No Cursor page target found.');
  const client = new CdpClient(page.webSocketDebuggerUrl);
  try {
    const items = await client.evaluate(collectExpression(PRESERVED));
    const report = {
      title: page.title,
      url: page.url,
      reportsDir: REPORTS_DIR,
      jsonPath: REPORT_PATH,
      total: Array.isArray(items) ? items.length : 0,
      items: Array.isArray(items) ? items : [],
      generatedAt: new Date().toISOString()
    };
    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    client.close();
  }
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
