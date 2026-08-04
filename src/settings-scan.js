'use strict';

const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'config.json');

function getSettingsReportPaths(reportsDir = path.join(ROOT, 'reports')) {
  return {
    reportsDir,
    jsonPath: path.join(reportsDir, 'settings-report.json'),
    markdownPath: path.join(reportsDir, 'settings-report.md')
  };
}

const SETTINGS_PAGES = [
  { key: 'general', label: '通用', labels: ['General', '通用'] },
  { key: 'profile', label: '个人资料', labels: ['Profile', '个人资料'] },
  { key: 'appearance', label: '外观', labels: ['Appearance', '外观'] },
  { key: 'plan-usage', label: '套餐与用量', labels: ['Plan & Usage', '套餐与用量'] },
  { key: 'agents', label: '智能体', labels: ['Agents', 'Agent', '智能体'] },
  { key: 'tab', label: 'Tab', labels: ['Tab'] },
  { key: 'models', label: '模型', labels: ['Models', '模型'] },
  { key: 'cloud-agents', label: '云端 Agent', labels: ['Cloud Agents', '云端 Agent', '云端 Agents'] },
  { key: 'git-prs', label: 'Git 与 PR', labels: ['Git & PRs', 'Git 与 PR'] },
  { key: 'worktrees', label: '工作树', labels: ['Worktrees', '工作树'] },
  { key: 'plugins', label: '插件', labels: ['Plugins', '插件'] },
  { key: 'rules-skills-subagents', label: '规则、技能、子 Agent', labels: ['Rules, Skills, Subagents', '规则、技能、子 Agent'] },
  { key: 'tools-mcps', label: '工具与 MCP', labels: ['Tools & MCPs', '工具与 MCP'] },
  { key: 'hooks', label: '钩子', labels: ['Hooks', 'Hook', 'Hooks', '钩子'] },
  { key: 'browser-network', label: '浏览器与网络', labels: ['Browser & Network', '浏览器与网络'] },
  { key: 'code-intelligence', label: '代码智能', labels: ['Code Intelligence', '代码智能'] },
  { key: 'beta', label: 'Beta', labels: ['Beta'] },
  { key: 'docs', label: '文档', labels: ['Docs', '文档'] }
];

const PRESERVED_TERMS = [
  'Agent', 'Agents', 'Beta', 'BETA', 'Chat', 'Cursor', 'CursorWorkspace', 'Git', 'GitHub',
  'Home', 'HTTP/2', 'MCP', 'MCPs', 'Pro', 'Tab', 'Auto', 'OpenAI', 'Anthropic', 'Google',
  'Azure OpenAI', 'AWS Bedrock', 'Composer 2.5 Fast', 'Cursor Tab', 'Browser Tab'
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

async function clickSettingsSectionWithRetry(client, section, attempts = 8) {
  let result = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    result = await client.evaluate(clickByLabelsExpression(section.labels), { timeoutMs: 12000 });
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

  async call(method, params = {}, timeoutMs = 20000) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.socket.off('message', onMessage);
        reject(new Error(`Timeout: ${method}`));
      }, timeoutMs);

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
          resolve(message.result);
        }
      };

      this.socket.on('message', onMessage);
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, options = {}) {
    const result = await this.call('Runtime.evaluate', {
      expression,
      awaitPromise: !!options.awaitPromise,
      returnByValue: true
    }, options.timeoutMs || 20000);
    return result.result && result.result.value;
  }

  close() {
    this.socket.close();
  }
}

function ensureSettingsOpenExpression() {
  return `(() => {
    function normalize(value) { return String(value || '').replace(/\\s+/g, ' ').trim(); }
    function visible(el) {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom >= 0 && rect.top <= innerHeight;
    }
    function hasSidebar() {
    return !!document.querySelector('.glass-settings-sidebar, [class*="settings-sidebar"], .cursor-settings-pane-outer-wrapper, .cursor-settings-layout-main, .cursor-settings-tab, [data-action-id="back"]');
    }
    if (hasSidebar()) return { opened: true, source: 'already-open' };
    const direct = Array.from(document.querySelectorAll('button, [role="button"], [aria-label], [title]'))
      .find(el => {
        const values = [normalize(el.getAttribute && el.getAttribute('aria-label')), normalize(el.getAttribute && el.getAttribute('title'))];
        return values.includes('Open Cursor Settings') || values.includes('Open Settings');
      });
    if (direct) {
      (direct.closest('button, [role="button"]') || direct).click();
      return { opened: true, source: 'aria-label' };
    }
    const labels = ['Settings', '设置'];
    const candidates = Array.from(document.querySelectorAll('button, [role="button"], a, div, span, [aria-label], [title]'));
    const matches = candidates
      .filter(visible)
      .filter(el => {
        const values = [
          normalize(el.textContent),
          normalize(el.getAttribute && el.getAttribute('aria-label')),
          normalize(el.getAttribute && el.getAttribute('title'))
        ].filter(Boolean);
        return values.some(value => labels.includes(value));
      })
      .filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.width <= 260 && rect.height <= 80;
      });
    const node = matches.find(el => el.closest('button, [role="button"], a')) || matches[0] || null;
    const available = Array.from(new Set(candidates
      .filter(visible)
      .flatMap(el => [
        normalize(el.textContent),
        normalize(el.getAttribute && el.getAttribute('aria-label')),
        normalize(el.getAttribute && el.getAttribute('title'))
      ])
      .filter(text => text && text.length <= 40)))
      .slice(0, 120);
    if (!node) return { opened: false, available };
    const target = node.closest('button, [role="button"], a') || node;
    target.click();
    return { opened: true, source: normalize(target.textContent || target.getAttribute('aria-label') || target.getAttribute('title') || node.textContent) };
  })()`;
}

function clickByLabelsExpression(labels) {
  return `(() => {
    const labels = ${JSON.stringify(labels)}.map(v => String(v || '').replace(/\\s+/g, ' ').trim());
    function normalize(v) { return String(v || '').replace(/\\s+/g, ' ').trim(); }
    function visible(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= innerHeight; }
    function sidebar() { return document.querySelector('nav.ui-sidebar, .glass-sidebar-docked, .ui-sidebar, .glass-settings-sidebar') || document.body; }
    function buttons() { return Array.from(sidebar().querySelectorAll('.ui-sidebar-menu-button, [role="button"]')); }
    function textNodes() { return Array.from(sidebar().querySelectorAll('div, span')).filter(el => normalize(el.textContent).length <= 80 && (el.children.length === 0 || labels.includes(normalize(el.textContent)))); }
    function isExactCandidate(el) {
      const values = [normalize(el.textContent), normalize(el.getAttribute && el.getAttribute('aria-label')), normalize(el.getAttribute && el.getAttribute('title'))].filter(Boolean);
      if (!values.some(value => labels.includes(value))) return false;
      const r = el.getBoundingClientRect();
      return r.width < 260 && r.height < 60;
    }
    function find() {
      const candidates = [...buttons(), ...textNodes()].filter(isExactCandidate);
      const visibleCandidate = candidates.find(visible);
      if (visibleCandidate) return visibleCandidate;
      const offscreenCandidate = candidates[0] || null;
      if (offscreenCandidate && typeof offscreenCandidate.scrollIntoView === 'function') {
        offscreenCandidate.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      return offscreenCandidate;
    }
    const nav = find();
    const available = Array.from(new Set([...buttons(), ...textNodes()].filter(isExactCandidate).map(el => normalize(el.textContent)).filter(Boolean)));
    if (!nav) return { clicked: false, available };
    const target = nav.closest('.ui-sidebar-menu-button, [role="button"]') || nav;
    target.click();
    return { clicked: true, text: normalize(target.textContent || nav.textContent) };
  })()`;
}

function setupCollectorExpression() {
  return `(() => {
    const preserved = new Set(${JSON.stringify(PRESERVED_TERMS)});
    const skipSelector = ['textarea','input','[contenteditable="true"]','.monaco-editor','.xterm','code','pre'].join(',');
    function visible(el) {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= window.innerHeight;
    }
    function normalize(value) {
      return String(value || '').replace(/\\s+/g, ' ').trim();
    }
    function isCollectable(text) {
      if (!text) return false;
      if (preserved.has(text)) return false;
      if (!/[A-Za-z]/.test(text)) return false;
      if (/[\\u4e00-\\u9fa5]/.test(text)) return false;
      if (text.length < 2 || text.length > 260) return false;
      if (/^[\\d\\s%+.,:;()/-]+$/.test(text)) return false;
      if (/^[A-Z]$/.test(text)) return false;
      if (/^[^@\\s]+@[^@\\s]+$/.test(text)) return false;
      if (/^[a-z][a-z]+ [a-z][a-z]+$/i.test(text)) return false;
      if (/^\\$?\\d+(?:[.,]\\d+)?\\/(?:mo|month|yr|year)$/i.test(text)) return false;
      if (/^[A-Z][a-z]{2} \\d{1,2}, \\d{4}$/.test(text)) return false;
      if (/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/i.test(text)) return false;
      if (/^(amap|drawio)$/i.test(text)) return false;
      if (/^[a-z][\\w.-]*\\/$/i.test(text)) return false;
      if (/^(const|return|result|files|more\\)|e\\.g\\.,.*)$/i.test(text)) return false;
      if (/^(Codex|Composer|GPT|Grok|mimo|Opus|Sonnet|Coralogix|Datadog|Figma|Linear|Netlify|Railway|Slack)\\b/.test(text)) return false;
      if (/^[a-z_][\\w$ ]*[=+;][\\w$ +;]*$/i.test(text)) return false;
      return true;
    }
    function addValue(values, value) {
      const text = normalize(value);
      if (isCollectable(text)) values.add(text);
    }
    function collectVisible() {
      if (window.__cursorZhAssistantRefresh) window.__cursorZhAssistantRefresh();
      const values = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (parent.closest(skipSelector)) return NodeFilter.FILTER_REJECT;
          if (!visible(parent)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      while (walker.nextNode()) addValue(values, walker.currentNode.nodeValue);
      for (const el of document.querySelectorAll('[placeholder], [title], [aria-label]')) {
        if (!visible(el)) continue;
        if (el.closest(skipSelector) && el.tagName !== 'INPUT') continue;
        addValue(values, el.getAttribute('placeholder'));
        addValue(values, el.getAttribute('title'));
        addValue(values, el.getAttribute('aria-label'));
      }
      return Array.from(values).sort((a, b) => a.localeCompare(b));
    }
    function scrollables() {
      return Array.from(document.querySelectorAll('*'))
        .filter(el => el.scrollHeight > el.clientHeight + 24)
        .filter(el => {
          const style = getComputedStyle(el);
          return /(auto|scroll)/.test(style.overflowY + style.overflow);
        })
        .filter(visible)
        .sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight));
    }
    function getScroller() {
      return scrollables().find(el => el.clientWidth > 360 && el.clientHeight > 240) || scrollables()[0] || null;
    }
    window.__cursorZhSettingsCollector = {
      collectVisible,
      scrollTop() {
        const scroller = getScroller();
        if (!scroller) return { found: false };
        scroller.scrollTop = 0;
        scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
        return { found: true, top: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight };
      },
      scrollNext() {
        const scroller = getScroller();
        if (!scroller) return { found: false, done: true };
        const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        const before = scroller.scrollTop;
        const step = Math.max(240, Math.floor(scroller.clientHeight * 0.75));
        scroller.scrollTop = Math.min(max, before + step);
        scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
        return { found: true, done: scroller.scrollTop >= max || scroller.scrollTop === before, top: scroller.scrollTop, max };
      }
    };
    return true;
  })()`;
}

async function collectCurrentSettingsPage(client) {
  const values = new Set();
  await client.evaluate('window.__cursorZhSettingsCollector.scrollTop()', { timeoutMs: 8000 });
  await sleep(180);
  for (let step = 0; step < 16; step++) {
    const items = await client.evaluate('window.__cursorZhSettingsCollector.collectVisible()', { timeoutMs: 10000 });
    for (const item of Array.isArray(items) ? items : []) values.add(item);
    const state = await client.evaluate('window.__cursorZhSettingsCollector.scrollNext()', { timeoutMs: 8000 });
    if (!state || state.done) break;
    await sleep(180);
  }
  return Array.from(values).sort((a, b) => a.localeCompare(b));
}

async function openSettings(client) {
  const direct = await client.evaluate(ensureSettingsOpenExpression(), { timeoutMs: 10000 });
  if (direct && direct.opened) {
    await sleep(800);
    return true;
  }

  await client.call('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 17, code: 'ControlLeft', key: 'Control' }, 8000);
  await client.call('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 188, code: 'Comma', key: ',' }, 8000);
  await client.call('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: 188, code: 'Comma', key: ',' }, 8000);
  await client.call('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: 17, code: 'ControlLeft', key: 'Control' }, 8000);
  await sleep(1200);

  const afterShortcut = await client.evaluate(ensureSettingsOpenExpression(), { timeoutMs: 10000 });
  return !!(afterShortcut && afterShortcut.opened);
}

function buildMarkdown(report) {
  const lines = [
    '# Settings 巡检报告',
    '',
    `- 扫描子页数：${report.pageCount}`,
    `- 剩余英文总数：${report.total}`,
    `- 报告目录：\`${report.reportsDir || 'reports/'}\``,
    `- JSON 报告：\`${report.jsonPath || 'reports/settings-report.json'}\``,
    `- Markdown 报告：\`${report.markdownPath || 'reports/settings-report.md'}\``,
    ''
  ];

  for (const page of report.pages) {
    lines.push(`## ${page.pageLabel}`);
    lines.push('');
    if (!page.clicked) {
      lines.push(`- 扫描失败：${page.error || '未找到对应导航'}`);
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
    lines.push('| 序号 | 文案 |');
    lines.push('| --- | --- |');
    page.items.forEach((item, index) => {
      lines.push(`| ${index + 1} | ${item.replace(/\|/g, '\\|')} |`);
    });
    lines.push('');
  }

  return lines.join('\n') + '\n';
}

async function scanSettingsPages(options = {}) {
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
  const reportPaths = getSettingsReportPaths(options.reportsDir);
  ensureReportsDir(reportPaths.reportsDir);
  const config = options.config || readJson(CONFIG_PATH);
  const targets = await waitForTargets(config.debugPort);
  const page = targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl && !(target.url || '').startsWith('devtools://'));
  if (!page) throw new Error('没有可扫描的 Cursor 页面');

  const client = new CdpClient(page.webSocketDebuggerUrl);
  const pages = [];

  try {
    onProgress({ stage: '打开 Settings', current: 0, total: SETTINGS_PAGES.length, label: 'Settings', message: '正在进入 Settings 页面' });
    const settingsOpened = await openSettings(client);
    if (!settingsOpened) {
      throw new Error('请先打开 Cursor 主界面，并确保能进入 Settings 页面');
    }
    await client.evaluate(setupCollectorExpression(), { timeoutMs: 30000 });

    for (const section of SETTINGS_PAGES) {
      onProgress({ stage: '切换分区', current: pages.length, total: SETTINGS_PAGES.length, label: section.label, message: `正在扫描 ${section.label}` });
      const click = await clickSettingsSectionWithRetry(client, section);
      if (!click || !click.clicked) {
        pages.push({
          key: section.key,
          pageLabel: section.label,
          clicked: false,
          error: '未找到导航项',
          available: click && click.available ? click.available : [],
          total: 0,
          items: []
        });
        onProgress({ stage: '扫描分区', current: pages.length, total: SETTINGS_PAGES.length, label: section.label, message: `${section.label} 未找到，已跳过` });
        continue;
      }
      await sleep(900);
      const items = await collectCurrentSettingsPage(client);
      pages.push({
        key: section.key,
        pageLabel: section.label,
        clicked: true,
        total: Array.isArray(items) ? items.length : 0,
        items: Array.isArray(items) ? items : []
      });
      onProgress({ stage: '扫描分区', current: pages.length, total: SETTINGS_PAGES.length, label: section.label, message: `${section.label} 扫描完成` });
      await sleep(150);
    }
  } finally {
    client.close();
  }

  const failedPages = pages.filter(pageResult => !pageResult.clicked);
  if (failedPages.length > 0) {
    throw new Error(`Settings 扫描未完成：${failedPages.map(pageResult => pageResult.pageLabel).join('、')}`);
  }

  const allItems = Array.from(new Set(pages.flatMap(section => section.items || []))).sort((a, b) => a.localeCompare(b));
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
  getSettingsReportPaths,
  scanSettingsPages
};
