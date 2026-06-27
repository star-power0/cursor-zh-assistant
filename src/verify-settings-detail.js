'use strict';

const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'config.json');

const NAV_NAMES = [
  ['General', '通用'],
  ['Appearance', '外观'],
  ['Plan & Usage', '套餐与用量'],
  ['Agents', 'Agent', 'Agents'],
  ['Tab', 'Tab'],
  ['Models', '模型'],
  ['Cloud Agents', '云端 Agent', '云端 Agents'],
  ['Worktrees', '工作树'],
  ['Plugins', '插件'],
  ['Rules, Skills, Subagents', '规则、技能、子 Agent'],
  ['Tools & MCPs', '工具与 MCP'],
  ['Hooks', 'Hook', 'Hooks', '钩子'],
  ['Indexing', '索引'],
  ['Network', '网络'],
  ['Beta', 'Beta'],
  ['Docs', '文档']
];

const PRESERVED = new Set([
  'Agent', 'Agents', 'Beta', 'BETA', 'Chat', 'Cursor', 'CursorWorkspace', 'Git', 'GitHub',
  'Home', 'HTTP/2', 'MCP', 'Pro', 'Tab', 'Auto', 'Composer 2.5 Fast', 'Cursor Tab', 'Browser Tab'
]);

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
      this.socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: false } }));
    });
  }

  close() { this.socket.close(); }
}

function clickExpression(pair) {
  return `(() => {
    const names = ${JSON.stringify(pair)}.map(v => String(v || '').replace(/\\s+/g, ' ').trim());
    function normalize(v) { return String(v || '').replace(/\\s+/g, ' ').trim(); }
    function visible(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= innerHeight; }
    function sidebar() { return document.querySelector('.glass-settings-sidebar') || document.querySelector('.glass-sidebar-docked') || document.body; }
    function buttons() { return Array.from(sidebar().querySelectorAll('.ui-sidebar-menu-button, [role="button"], [tabindex]')); }
    function textNodes() { return Array.from(sidebar().querySelectorAll('div, span')).filter(el => normalize(el.textContent).length <= 40 && (el.children.length === 0 || names.includes(normalize(el.textContent)))); }
    function isExactCandidate(el) {
      const text = normalize(el.textContent);
      if (!names.includes(text)) return false;
      if (text.length > 40) return false;
      const r = el.getBoundingClientRect();
      return r.width < 240 && r.height < 60;
    }
    function find() {
      return buttons().filter(visible).find(isExactCandidate) ||
        textNodes().filter(visible).find(isExactCandidate);
    }
    let nav = find();
    const scroller = sidebar().closest('.ui-scroll-area, [class*="scroll"]') || sidebar().querySelector('.ui-scroll-area, [class*="scroll"]');
    if (!nav && scroller) {
      const max = scroller.scrollHeight - scroller.clientHeight;
      for (const top of [0, max * 0.25, max * 0.5, max * 0.75, max]) {
        scroller.scrollTop = top;
        scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
        nav = find();
        if (nav) break;
      }
    }
    const available = Array.from(new Set([...buttons(), ...textNodes()].filter(visible).map(el => normalize(el.textContent)).filter(Boolean)));
    if (!nav) return { clicked: false, available };
    const target = nav.closest('.ui-sidebar-menu-button, [role="button"]') || nav;
    target.click();
    return { clicked: true, text: normalize(target.textContent || nav.textContent) };
  })()`;
}

function collectExpression() {
  return `(() => {
    if (window.__cursorZhAssistantRefresh) window.__cursorZhAssistantRefresh();
    const values = new Set();
    const skipSelector = ['textarea','input','[contenteditable="true"]','.monaco-editor','.xterm','code','pre'].join(',');
    function visible(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= innerHeight; }
    function normalize(v) { return String(v || '').replace(/\\s+/g, ' ').trim(); }
    function isNoise(text) {
      if (!text || !/[A-Za-z]/.test(text)) return true;
      if (/[\\u4e00-\\u9fa5]/.test(text)) return true;
      if (${JSON.stringify(Array.from(PRESERVED))}.includes(text)) return true;
      if (/^[A-Z]$/.test(text)) return true;
      if (/^[^@\\s]+@[^@\\s]+$/.test(text)) return true;
      if (/^\\$?\\d+(?:[.,]\\d+)?\\/(?:mo|month|yr|year)$/i.test(text)) return true;
      if (/^[A-Z][a-z]{2} \\d{1,2}, \\d{4}$/.test(text)) return true;
      if (/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/i.test(text)) return true;
      if (/^(amap|drawio)$/i.test(text)) return true;
      if (/^[a-z][\\w.-]*\\/$/i.test(text)) return true;
      if (/^(Codex|Composer|GPT|Grok|mimo|Opus|Sonnet|Coralogix|Datadog|Figma|Linear|Netlify|Railway|Slack)\\b/.test(text)) return true;
      return false;
    }
    const candidates = Array.from(document.querySelectorAll('.cursor-settings-tab-title, .cursor-settings-section-header-title, .cursor-settings-cell-label, .cursor-settings-cell-description, .solid-dropdown-toggle-label, p, h1, h2, h3, label, button'));
    for (const el of candidates) {
      if (!visible(el) || el.closest(skipSelector)) continue;
      const text = normalize(el.textContent);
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
  const pages = [];
  try {
    for (const pair of NAV_NAMES) {
      const pageName = pair[0];
      const click = await client.evaluate(clickExpression(pair));
      if (!click || !click.clicked) {
        pages.push({ page: pageName, clicked: false, items: [], error: 'Navigation item not found', available: click && click.available });
        continue;
      }
      await sleep(600);
      const items = await client.evaluate(collectExpression(), 20000);
      pages.push({ page: pageName, clicked: true, click, items: Array.isArray(items) ? items : [] });
    }
  } finally {
    client.close();
  }
  const all = Array.from(new Set(pages.flatMap(page => page.items))).sort((a, b) => a.localeCompare(b));
  console.log(JSON.stringify({ pages, all, total: all.length }, null, 2));
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
