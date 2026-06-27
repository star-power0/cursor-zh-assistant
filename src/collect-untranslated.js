'use strict';

const WebSocket = require('ws');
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
  const page = targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl);
  if (!page) throw new Error('No Cursor page target found.');

  const expression = `(() => {
    const known = new Set(${JSON.stringify(Object.keys(translations))});
    const skipSelector = ['textarea','input','[contenteditable="true"]','.monaco-editor','.xterm','code','pre'].join(',');
    const values = new Set();
    function add(value) {
      const text = String(value || '').replace(/\\s+/g, ' ').trim();
      if (!text) return;
      if (known.has(text)) return;
      if (!/[A-Za-z]/.test(text)) return;
      if (/[\\u4e00-\\u9fa5]/.test(text)) return;
      if (text.length < 2 || text.length > 220) return;
      if (/^[\\d\\s%+.,:;()/-]+$/.test(text)) return;
      values.add(text);
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest(skipSelector)) return NodeFilter.FILTER_REJECT;
        const rect = parent.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) add(walker.currentNode.nodeValue);
    for (const el of document.querySelectorAll('[placeholder], [title], [aria-label]')) {
      if (el.closest(skipSelector) && el.tagName !== 'INPUT') continue;
      add(el.getAttribute('placeholder'));
      add(el.getAttribute('title'));
      add(el.getAttribute('aria-label'));
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b));
  })()`;

  const result = await evaluate(page.webSocketDebuggerUrl, expression);
  console.log(JSON.stringify({ title: page.title, count: result.result.value.length, items: result.result.value }, null, 2));
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
