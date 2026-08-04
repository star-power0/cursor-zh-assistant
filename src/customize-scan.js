'use strict';

const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'config.json');

function getCustomizeReportPaths(reportsDir = path.join(ROOT, 'reports')) {
  return {
    reportsDir,
    jsonPath: path.join(reportsDir, 'customize-report.json'),
    markdownPath: path.join(reportsDir, 'customize-report.md')
  };
}

const CUSTOMIZE_TABS = [
  { key: 'plugins', label: '插件', labels: ['Plugins', '插件'] },
  { key: 'mcps', label: 'MCP', labels: ['MCPs', 'MCP', 'MCP Servers'] },
  { key: 'skills', label: '技能', labels: ['Skills', '技能'] },
  { key: 'subagents', tabKey: 'agents', label: '子 Agent', labels: ['Subagents', 'Sub Agents', 'Sub Agent', '子 Agent'] },
  { key: 'rules', label: '规则', labels: ['Rules', '规则'] },
  { key: 'commands', label: '命令', labels: ['Commands', '命令'] },
  { key: 'hooks', label: '钩子', labels: ['Hooks', 'Hook', '钩子'] }
];

const PRESERVED_TERMS = [
  'Agent', 'Agents', 'Beta', 'BETA', 'Chat', 'CLI', 'Cursor', 'CursorWorkspace', 'Git', 'GitHub',
  'Home', 'HTTP/2', 'MCP', 'MCPs', 'OpenAI', 'Anthropic', 'Google', 'Azure OpenAI', 'AWS Bedrock',
  'Pro', 'Tab', 'Tabs', 'Auto', 'JSON', 'Markdown', 'Marketplace', 'Documentation', 'Model Context Protocol', 'Figma', 'Linear', 'Notion', 'qiang huang'
];

function ensureReportsDir(reportsDir) {
  fs.mkdirSync(reportsDir, { recursive: true });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForMainWorkspace(client, attempts = 40) {
  const expression = `(() => {
    const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim();
    const visible = element => { const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && rect.bottom >= 0 && rect.top <= innerHeight; };
    const inSettings = !!document.querySelector('.glass-settings-sidebar, [class*=\"settings-sidebar\"], .cursor-settings-pane-outer-wrapper, .cursor-settings-layout-main, .cursor-settings-tab');
    const customize = Array.from(document.querySelectorAll('.ui-sidebar-menu-button, [role=\"button\"], button')).find(element => visible(element) && [normalize(element.textContent), normalize(element.getAttribute('aria-label')), normalize(element.getAttribute('title'))].includes('Customize') || [normalize(element.textContent), normalize(element.getAttribute('aria-label')), normalize(element.getAttribute('title'))].includes('自定义'));
    return !inSettings && !!customize;
  })()`;
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (await client.evaluate(expression, { timeoutMs: 10000 })) return;
    await sleep(250);
  }
  throw new Error('Cursor 主工作台尚未准备好，无法进入 Customize');
}

async function clickCustomizeTabWithRetry(client, tab, attempts = 8) {
  let result = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    result = await client.evaluate(clickCustomizeTabExpression(tab), { timeoutMs: 10000 });
    if (result && result.clicked) return result;
    await sleep(250);
  }
  return result;
}

async function requestJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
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

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 1;
    this.ready = new Promise((resolve, reject) => {
      this.socket.once('open', resolve);
      this.socket.once('error', reject);
    });
  }

  async evaluate(expression, options = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.socket.off('message', onMessage);
        reject(new Error('Timeout: Runtime.evaluate'));
      }, options.timeoutMs || 20000);

      const onMessage = data => {
        let message;
        try {
          message = JSON.parse(data.toString());
        } catch {
          return;
        }
        if (message.id !== id) return;
        clearTimeout(timer);
        this.socket.off('message', onMessage);
        if (message.error) {
          reject(new Error(message.error.message || JSON.stringify(message.error)));
        } else {
          resolve(message.result.result && message.result.result.value);
        }
      };

      this.socket.on('message', onMessage);
      this.socket.send(JSON.stringify({
        id,
        method: 'Runtime.evaluate',
        params: {
          expression,
          awaitPromise: !!options.awaitPromise,
          returnByValue: true
        }
      }));
    });
  }

  close() {
    this.socket.close();
  }
}

function clickByLabelsExpression(labels) {
  return `(() => {
    const labels = ${JSON.stringify(labels)}.map(v => String(v || '').replace(/\\s+/g, ' ').trim());
    function normalize(value) { return String(value || '').replace(/\\s+/g, ' ').trim(); }
    function visible(el) {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom >= 0 && rect.top <= innerHeight;
    }
    function candidates() {
      return Array.from(document.querySelectorAll('button, [role="tab"], [role="button"], .ui-sidebar-menu-button, .ui-button, label, div, span, [aria-label], [title]'));
    }
    function exact(el) {
      const values = [
        normalize(el.textContent),
        normalize(el.getAttribute && el.getAttribute('aria-label')),
        normalize(el.getAttribute && el.getAttribute('title'))
      ].filter(Boolean);
      if (!values.some(value => labels.includes(value))) return false;
      const rect = el.getBoundingClientRect();
      return rect.width <= 320 && rect.height <= 100;
    }
    const matches = candidates().filter(visible).filter(exact);
    const clickable = el => el.closest('button, [role="tab"], [role="button"], .ui-sidebar-menu-button, .ui-button, .ui-pill') || el;
    const targets = Array.from(new Set(matches.map(clickable)));
    const node = targets.find(el => labels.includes(normalize(el.textContent || el.getAttribute('aria-label') || el.getAttribute('title')))) || targets[0] || null;
    const available = Array.from(new Set(candidates()
      .filter(visible)
      .flatMap(el => [
        normalize(el.textContent),
        normalize(el.getAttribute && el.getAttribute('aria-label')),
        normalize(el.getAttribute && el.getAttribute('title'))
      ])
      .filter(text => text && text.length <= 60)))
      .slice(0, 80);
    if (!node) return { clicked: false, available };
    const target = clickable(node);
    target.click();
    return { clicked: true, text: normalize(target.textContent || target.getAttribute('aria-label') || target.getAttribute('title') || node.textContent) };
  })()`;
}

function leaveSettingsExpression() {
  return `(() => {
    function normalize(value) { return String(value || '').replace(/\\s+/g, ' ').trim(); }
    function visible(el) {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom >= 0 && rect.top <= innerHeight;
    }
    const inSettings = !!document.querySelector('.glass-settings-sidebar, [class*="settings-sidebar"], .cursor-settings-pane-outer-wrapper, .cursor-settings-layout-main, .cursor-settings-tab, [data-action-id="back"]');
    if (!inSettings) return { changed: false, reason: 'not-in-settings' };
    const labels = ['关闭设置', 'Close Settings', '返回', 'Back'];
    const candidates = Array.from(document.querySelectorAll('button, [role="button"], a, .ui-sidebar-menu-button, .ui-button, div, span, [aria-label], [title]'));
    const directBack = candidates.find(el => el.getAttribute && el.getAttribute('data-action-id') === 'back');
    const returnMatches = candidates
      .filter(visible)
      .filter(el => {
        const values = [
          normalize(el.textContent),
          normalize(el.getAttribute && el.getAttribute('aria-label')),
          normalize(el.getAttribute && el.getAttribute('title'))
        ].filter(Boolean);
        return values.some(value => value === '返回' || value === 'Back');
      })
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const closeMatches = candidates.filter(visible).filter(el => {
      const values = [normalize(el.textContent), normalize(el.getAttribute && el.getAttribute('aria-label')), normalize(el.getAttribute && el.getAttribute('title'))].filter(Boolean);
      return values.some(value => value === '关闭设置' || value === 'Close Settings');
    });
    const node = directBack || returnMatches.find(el => el.closest('button, [role="button"], a, .ui-sidebar-menu-button, .ui-button')) || closeMatches[0] || null;
    if (!node) return { changed: false, reason: 'control-not-found' };
    const target = node.closest('button, [role="button"], a, .ui-sidebar-menu-button, .ui-button') || node;
    target.click();
    return { changed: true, source: normalize(target.textContent || target.getAttribute('aria-label') || target.getAttribute('title') || node.textContent) };
  })()`;
}

function clickCustomizeTabExpression(tab) {
  const tabKey = tab.tabKey || tab.key;
  return `(() => {
    const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim();
    const visible = element => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom >= 0 && rect.top <= innerHeight;
    };
    const direct = document.querySelector('[data-customize-manage-tab-id=\"${tabKey}\"]');
    if (direct && visible(direct)) {
      direct.click();
      return { clicked: true, text: normalize(direct.textContent), source: 'data-customize-manage-tab-id' };
    }
    return {
      clicked: false,
      available: Array.from(document.querySelectorAll('[data-customize-manage-tab-id]')).filter(visible).map(element => normalize(element.textContent))
    };
  })()`;
}

function collectCustomizeExpression(tabKey, tabLabel) {
  return `(() => {
    if (window.__cursorZhAssistantRefresh) window.__cursorZhAssistantRefresh();
    const preserved = ${JSON.stringify(PRESERVED_TERMS)};
    const values = new Map();
    const skipSelector = ['textarea', 'input[type="text"]', '[contenteditable="true"]', '.monaco-editor', '.xterm', 'code', 'pre'].join(',');
    function normalize(value) { return String(value || '').replace(/\\s+/g, ' ').trim(); }
    function visible(el) {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom >= 0 && rect.top <= innerHeight;
    }
    function stripPreserved(text) {
      let next = text;
      for (const term of preserved) next = next.split(term).join('');
      return next;
    }
    function isNoise(text) {
      if (!text || text.length < 2 || text.length > 260) return true;
      const stripped = stripPreserved(text);
      if (!/[A-Za-z]/.test(stripped)) return true;
      if (/^[A-Z]$/.test(text)) return true;
      if (/^[^@\\s]+@[^@\\s]+$/.test(text)) return true;
      if (/^[⇧⌘⌥^+A-Za-z0-9,./\\s-]+$/.test(text) && /[+⇧⌘⌥^]/.test(text)) return true;
      if (/^\\$?\\d+(?:[.,]\\d+)?\\/(?:mo|month|yr|year)$/i.test(text)) return true;
      if (/^[A-Z][a-z]{2} \\d{1,2}, \\d{4}$/.test(text)) return true;
      if (/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/i.test(text)) return true;
      if (/^[a-z][\\w.-]*\\/$/i.test(text)) return true;
      if (/^To pick up a draggable item, press the space bar\./.test(text)) return true;
      if (/^(Codex|Composer|GPT|Grok|mimo|Opus|Sonnet|Coralogix|Datadog|Figma|Linear|Netlify|Railway|Slack)\\b/.test(text)) return true;
      if (/^[a-z0-9-]+ options$/i.test(text)) return true;
      if (/^[a-z0-9-]{2,}$/i.test(text) && !/[A-Z]/.test(text) && !/\s/.test(text)) return true;
      if (/^(Anthony Fu|You MUST|Use when facing)/.test(text)) return true;
      if (/^Browse 市场$/.test(text)) return true;
      if (/^Model Context Protocol 服务器/.test(text)) return true;
      if (/^[A-Za-z0-9_-]+(?=[A-Z])/.test(text) && /[一-龥]/.test(text)) return true;
      const chineseCount = (text.match(/[一-龥]/g) || []).length;
      const englishCount = (text.match(/[A-Za-z]/g) || []).length;
      if (chineseCount > 0 && englishCount > 0 && chineseCount >= englishCount) return true;
      return false;
    }
    function push(text, el, source) {
      if (${JSON.stringify(tabKey)} === 'skills') return;
      const normalized = normalize(text);
      if (isNoise(normalized) || values.has(normalized)) return;
      values.set(normalized, {
        tabKey: ${JSON.stringify(tabKey)},
        tabLabel: ${JSON.stringify(tabLabel)},
        text: normalized,
        source,
        tag: el.tagName,
        className: String(el.className || '').slice(0, 160)
      });
    }
    const elements = Array.from(document.querySelectorAll('h1, h2, h3, p, span, div, label, button, input, textarea, [placeholder], [title], [aria-label]'));
    for (const el of elements) {
      if (!visible(el) || (el.closest(skipSelector) && !el.matches('[placeholder], [title], [aria-label]'))) continue;
      const ownText = normalize(el.textContent);
      const textLike = el.matches('button, p, h1, h2, h3, label') || el.childElementCount === 0;
      if (textLike) push(ownText, el, 'text');
      for (const attr of ['placeholder', 'title', 'aria-label']) {
        const value = el.getAttribute && el.getAttribute(attr);
        if (value) push(value, el, attr);
      }
    }
    return Array.from(values.values()).sort((a, b) => a.text.localeCompare(b.text));
  })()`;
}

function buildMarkdown(report) {
  const lines = [
    '# Customize 巡检报告',
    '',
    `- 扫描子页数：${report.pageCount}`,
    `- 剩余英文总数：${report.total}`,
    `- 报告目录：\`${report.reportsDir || 'reports/'}\``,
    `- JSON 报告：\`${report.jsonPath || 'reports/customize-report.json'}\``,
    `- Markdown 报告：\`${report.markdownPath || 'reports/customize-report.md'}\``,
    ''
  ];

  for (const page of report.pages) {
    lines.push(`## ${page.tabLabel}`);
    lines.push('');
    if (!page.clicked) {
      lines.push(`- 扫描失败：${page.error || '未找到对应标签'}`);
      if (page.available && page.available.length > 0) {
        lines.push(`- 当时可见候选：${page.available.join(' / ')}`);
      }
      lines.push('');
      continue;
    }
    lines.push(`- 剩余英文：${page.total}`);
    if (page.total === 0) {
      lines.push('');
      continue;
    }
    lines.push('');
    lines.push('| 序号 | 文案 | 来源 |');
    lines.push('| --- | --- | --- |');
    page.items.forEach((item, index) => {
      lines.push(`| ${index + 1} | ${item.text.replace(/\|/g, '\\|')} | ${item.source} |`);
    });
    lines.push('');
  }

  return lines.join('\n') + '\n';
}

async function scanCustomizePages(options = {}) {
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
  const reportPaths = getCustomizeReportPaths(options.reportsDir);
  ensureReportsDir(reportPaths.reportsDir);
  const config = options.config || readJson(CONFIG_PATH);
  const targets = await waitForTargets(config.debugPort);
  const page = targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl && !(target.url || '').startsWith('devtools://'));
  if (!page) throw new Error('没有可扫描的 Cursor 页面');

  const client = new CdpClient(page.webSocketDebuggerUrl);
  const pages = [];

  try {
    onProgress({ stage: '打开 Customize', current: 0, total: CUSTOMIZE_TABS.length, label: '打开 Customize', message: '正在进入主工作台' });
    await client.evaluate(leaveSettingsExpression(), { timeoutMs: 10000 });
    await waitForMainWorkspace(client);
    const openCustomize = await client.evaluate(clickByLabelsExpression(['Customize', '自定义']), { timeoutMs: 10000 });
    if (!openCustomize || !openCustomize.clicked) {
      throw new Error('请先打开 Cursor 主界面，并确保左侧存在“自定义 / Customize”入口');
    }
    await sleep(500);

    for (const tab of CUSTOMIZE_TABS) {
      onProgress({ stage: '切换页签', current: pages.length, total: CUSTOMIZE_TABS.length, label: tab.label, message: `正在扫描 ${tab.label}` });
      const click = await clickCustomizeTabWithRetry(client, tab);
      if (!click || !click.clicked) {
        pages.push({
          key: tab.key,
          tabLabel: tab.label,
          clicked: false,
          error: '未找到标签按钮',
          available: click && click.available ? click.available : [] ,
          total: 0,
          items: []
        });
        onProgress({ stage: '扫描页面', current: pages.length, total: CUSTOMIZE_TABS.length, label: tab.label, message: `${tab.label} 未找到，已跳过` });
        continue;
      }
      await sleep(700);
      const items = await client.evaluate(collectCustomizeExpression(tab.key, tab.label), { timeoutMs: 20000 });
      pages.push({
        key: tab.key,
        tabLabel: tab.label,
        clicked: true,
        total: Array.isArray(items) ? items.length : 0,
        items: Array.isArray(items) ? items : []
      });
      onProgress({ stage: '扫描页面', current: pages.length, total: CUSTOMIZE_TABS.length, label: tab.label, message: `${tab.label} 扫描完成` });
    }
  } finally {
    client.close();
  }

  const failedPages = pages.filter(pageResult => !pageResult.clicked);
  if (failedPages.length > 0) {
    throw new Error(`Customize 扫描未完成：${failedPages.map(pageResult => pageResult.tabLabel).join('、')}`);
  }

  const allItems = pages.flatMap(pageResult => pageResult.items || []);
  const report = {
    title: page.title,
    url: page.url,
    reportsDir: reportPaths.reportsDir,
    jsonPath: reportPaths.jsonPath,
    markdownPath: reportPaths.markdownPath,
    pageCount: pages.length,
    total: allItems.length,
    pages,
    generatedAt: new Date().toISOString()
  };

  fs.writeFileSync(reportPaths.jsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  fs.writeFileSync(reportPaths.markdownPath, buildMarkdown(report), 'utf8');
  return report;
}

module.exports = {
  getCustomizeReportPaths,
  scanCustomizePages
};
