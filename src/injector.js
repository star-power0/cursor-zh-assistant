'use strict';

function buildInjectionScript(translations) {
  return `(() => {
    window.__cursorZhAssistantTextMap = ${JSON.stringify(translations)};

    function getTextMap() {
      return window.__cursorZhAssistantTextMap || {};
    }

    const TEXT_SKIP_SELECTOR = [
      'textarea',
      'input',
      '[contenteditable="true"]',
      '.monaco-editor',
      '.xterm',
      'code',
      'pre'
    ].join(',');

    const ATTR_SKIP_SELECTOR = [
      '[contenteditable="true"]',
      '.monaco-editor',
      '.xterm',
      'code',
      'pre'
    ].join(',');

    function shouldSkipText(node) {
      const element = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      if (!element) return true;
      if (element.closest && element.closest(TEXT_SKIP_SELECTOR)) return true;
      const ariaRole = element.getAttribute && element.getAttribute('role');
      if (ariaRole === 'textbox' || ariaRole === 'code') return true;
      return false;
    }

    function shouldSkipAttr(node) {
      if (!node || node.nodeType !== Node.ELEMENT_NODE) return true;
      if (node.closest && node.closest(ATTR_SKIP_SELECTOR)) return true;
      const ariaRole = node.getAttribute && node.getAttribute('role');
      if (ariaRole === 'code') return true;
      return false;
    }

    const RULE_TERMS = {
      'Automations': '自动化',
      'Commands': '命令',
      'Customize': '自定义中心',
      'Documentation': '文档',
      'Hooks': '钩子',
      'Marketplace': '市场',
      'MCP Servers': 'MCP 服务器',
      'MCPs': 'MCP',
      'Plugins': '插件',
      'Repositories': '仓库',
      'Reusable Commands': '可复用命令',
      'Rules': '规则',
      'scope': '范围',
      'Sidebar': '侧边栏',
      'Skills': '技能',
      'Subagents': '子 Agent',
      'Tools': '工具',
      'Workspace': '工作区',
      'plugins, MCPs, skills, rules, commands, and hooks': '插件、MCP、技能、规则、命令和钩子'
    };

    function termTranslation(text) {
      return RULE_TERMS[text] || text;
    }

    function ruleTranslation(text) {
      if (!text || typeof text !== 'string') return null;
      let match = text.match(/^Welcome to (.+)$/);
      if (match) return '欢迎来到' + termTranslation(match[1]);
      match = text.match(/^Search (.+?) for .+\.\.\.$/);
      if (match) return '搜索' + termTranslation(match[1]) + '...';
      match = text.match(/^Search (.+)$/);
      if (match) return '搜索' + termTranslation(match[1]);
      match = text.match(/^Search (.+) for$/);
      if (match) return '搜索' + termTranslation(match[1]) + '：';
      match = text.match(/^Browse (.+)$/);
      if (match) return '浏览' + termTranslation(match[1]);
      match = text.match(/^Open (.+)$/);
      if (match && text.length <= 40) return '打开' + termTranslation(match[1]);
      match = text.match(/^Add (.+)$/);
      if (match && text.length <= 48) return '添加' + termTranslation(match[1]);
      if (text === 'Add') return '添加';
      match = text.match(/^Create (.+)$/);
      if (match && text.length <= 48) return '创建' + termTranslation(match[1]);
      match = text.match(/^Connect (.+) with (.+)$/);
      if (match && text.length <= 80) return '用' + termTranslation(match[2]) + '连接' + termTranslation(match[1]);
      match = text.match(/^Extend Cursor with (.+)$/);
      if (match && text.length <= 80) return '用' + termTranslation(match[1]) + '扩展 Cursor';
      match = text.match(/^Configure (.+)$/);
      if (match && text.length <= 60) return '配置' + termTranslation(match[1]);
      match = text.match(/^Customize (.+)$/);
      if (match && text.length <= 60) return '自定义' + termTranslation(match[1]);
      if (text === 'Dismiss welcome') return '关闭欢迎提示';
      if (text === 'Go Back') return '返回';
      if (text === 'Go Forward') return '前进';
      if (text === 'Hide Sidebar') return '隐藏侧边栏';
      match = text.match(/^(.+) options$/);
      if (match && text.length <= 60) return termTranslation(match[1]) + '选项';
      if (text === 'View options') return '查看选项';
      match = text.match(/^Manage (.+) in one place\.$/);
      if (match) return '在一处管理' + termTranslation(match[1]) + '。';
      match = text.match(/^(.+) that run during the agent's loop will show up here\.$/);
      if (match) return 'Agent 循环期间运行的' + termTranslation(match[1]) + '会显示在这里。';
      match = text.match(/^(.+) run custom scripts at lifecycle events to observe, control, and extend the agent loop\.$/);
      if (match) return termTranslation(match[1]) + '会在生命周期事件中运行自定义脚本，用于观察、控制并扩展 Agent 循环。';
      match = text.match(/^Manage (.+)$/);
      if (match && text.length <= 80) return '管理' + termTranslation(match[1]);
      match = text.match(/^(.+) Settings$/);
      if (match && text.length <= 60) return termTranslation(match[1]) + '设置';
      match = text.match(/^(.+) Documentation$/);
      if (match && text.length <= 80) return termTranslation(match[1]) + '文档';
      match = text.match(/^No (.+) yet$/i);
      if (match) return '暂无' + termTranslation(match[1]);
      match = text.match(/^(.+) will show up here\.$/);
      if (match) return termTranslation(match[1]) + '会显示在这里。';
      return null;
    }

    function translateTextNode(node) {
      if (!node || shouldSkipText(node)) return;
      const raw = node.nodeValue;
      if (!raw) return;
      const trimmed = raw.trim();
      const mapped = getTextMap()[trimmed] || sidebarTitleTranslation(node.parentElement, trimmed) || ruleTranslation(trimmed);
      if (!mapped) return;
      node.nodeValue = raw.replace(trimmed, mapped);
    }

    function translateAttributes(root) {
      if (!root || root.nodeType !== Node.ELEMENT_NODE) return;
      const nodes = [root, ...root.querySelectorAll('[placeholder], [title], [aria-label]')];
      for (const node of nodes) {
        if (shouldSkipAttr(node)) continue;
        for (const attr of ['placeholder', 'title', 'aria-label']) {
          const value = node.getAttribute(attr);
          if (!value) continue;
          const mapped = getTextMap()[value.trim()] || ruleTranslation(value.trim());
          if (mapped) node.setAttribute(attr, mapped);
        }
      }
    }

    function sidebarTitleTranslation(element, text) {
      if (!element || !element.closest) return null;
      if (text !== 'Agent' && text !== 'Agents') return null;
      if (element.closest('.glass-settings-sidebar, .glass-settings-sidebar__scroll, .cursor-settings-sidebar, .glass-sidebar-docked')) return '智能体';
      const rect = element.getBoundingClientRect && element.getBoundingClientRect();
      if (rect && rect.left < 260 && rect.width < 220) return '智能体';
      return null;
    }

    function translateElementText(element) {
      if (!element || element.nodeType !== Node.ELEMENT_NODE || shouldSkipText(element)) return false;
      if (element.children && element.children.length > 0) return false;
      const text = element.textContent && element.textContent.trim();
      const mapped = getTextMap()[text] || sidebarTitleTranslation(element, text) || ruleTranslation(text);
      if (!mapped) return false;
      const childElements = Array.from(element.children || []);
      if (childElements.some(child => child.matches && child.matches('button, input, select, textarea, [role="button"], [role="switch"], [role="slider"], [contenteditable="true"]'))) return false;
      element.textContent = mapped;
      return true;
    }

    function translateSidebarSpecials() {
      for (const sidebar of document.querySelectorAll('.glass-settings-sidebar__scroll, .glass-settings-sidebar, .cursor-settings-sidebar, .glass-sidebar-docked')) {
        for (const element of sidebar.querySelectorAll('div, span')) {
          const text = element.textContent && element.textContent.trim();
          if (text !== 'Agent' && text !== 'Agents') continue;
          const rect = element.getBoundingClientRect();
          if (rect.width > 240 || rect.height > 60) continue;
          element.textContent = '智能体';
        }
      }
    }

    function walk(root) {
      if (!root) return;
      if (root.nodeType === Node.TEXT_NODE) {
        translateTextNode(root);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
      translateAttributes(root.nodeType === Node.DOCUMENT_NODE ? document.body : root);
      if (root.nodeType === Node.ELEMENT_NODE && translateElementText(root)) return;
      if (root.nodeType === Node.ELEMENT_NODE && shouldSkipText(root)) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (shouldSkipText(node)) return NodeFilter.FILTER_REJECT;
          return getTextMap()[node.nodeValue.trim()] ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const node of nodes) translateTextNode(node);
      const elementRoot = root.nodeType === Node.DOCUMENT_NODE ? document.body : root;
      for (const element of elementRoot.querySelectorAll('p, span, div, label, button, h1, h2, h3')) translateElementText(element);
      translateSidebarSpecials();
    }

    let scheduled = false;
    const pending = new Set();
    function schedule(root) {
      if (!root) return;
      pending.add(root);
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        const roots = Array.from(pending);
        pending.clear();
        for (const item of roots) walk(item);
      });
    }

    window.__cursorZhAssistantRefresh = () => walk(document.body);

    function refreshSoon() {
      setTimeout(() => window.__cursorZhAssistantRefresh(), 80);
      setTimeout(() => window.__cursorZhAssistantRefresh(), 300);
    }

    if (!window.__cursorZhAssistantInstalled) {
      window.__cursorZhAssistantInstalled = true;
      new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) schedule(node);
          if (mutation.type === 'characterData') schedule(mutation.target);
          if (mutation.type === 'attributes') schedule(mutation.target);
        }
      }).observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['placeholder', 'title', 'aria-label']
      });
    }

    if (!window.__cursorZhAssistantRefreshEventsInstalled) {
      window.__cursorZhAssistantRefreshEventsInstalled = true;
      document.addEventListener('click', refreshSoon, true);
      document.addEventListener('keydown', refreshSoon, true);
      document.addEventListener('scroll', refreshSoon, true);
    }

    window.__cursorZhAssistantRefresh();
  })();`;
}

module.exports = { buildInjectionScript };
