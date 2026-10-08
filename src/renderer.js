'use strict';

const $ = (id) => document.getElementById(id);
const api = window.assistant;

/* ---------- 导航 ---------- */

const PAGES = ['run', 'scan', 'reports', 'settings', 'help'];

function showPage(name) {
  if (!PAGES.includes(name)) name = 'run';
  for (const page of PAGES) {
    $(`page-${page}`).classList.toggle('is-active', page === name);
  }
  for (const item of document.querySelectorAll('.nav-item')) {
    const active = item.dataset.page === name;
    item.classList.toggle('is-active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  document.querySelector('.workspace').scrollTop = 0;
  location.hash = name;
}

for (const item of document.querySelectorAll('.nav-item')) {
  item.addEventListener('click', () => showPage(item.dataset.page));
}

/* ---------- 提示条 ---------- */

const toastHost = $('toasts');

function toast(message, kind = 'info', timeout = 4000) {
  const el = document.createElement('div');
  el.className = `toast toast--${kind}`;
  el.innerHTML = '<span class="toast__dot" aria-hidden="true"></span><span></span>';
  el.lastElementChild.textContent = message;
  toastHost.appendChild(el);

  let timer = null;
  const dismiss = () => {
    if (timer) clearTimeout(timer);
    el.classList.add('toast--leaving');
    el.addEventListener('animationend', () => el.remove(), { once: true });
  };

  const start = () => {
    timer = setTimeout(dismiss, timeout);
  };

  // 悬停时暂停计时，避免提示在读屏或阅读途中消失
  el.addEventListener('mouseenter', () => timer && clearTimeout(timer));
  el.addEventListener('mouseleave', start);
  el.addEventListener('click', dismiss);
  start();
}

/* ---------- 弹窗 ---------- */

const overlays = {
  agreement: $('agreementOverlay'),
  onboarding: $('onboardingOverlay')
};

// 状态推送很频繁（扫描时每 500ms 一次）。这里要区分两种弹窗来源：
// 首次引导由状态自动决定，用户手动打开的则不能被状态推送关掉。
let visibleOverlay = null;
let manualOverlay = false;

function showOverlay(name, { manual = false } = {}) {
  if (manual) manualOverlay = true;
  if (visibleOverlay === name) return;
  for (const el of Object.values(overlays)) el.classList.remove('show');
  if (!overlays[name]) {
    visibleOverlay = null;
    return;
  }
  overlays[name].classList.add('show');
  visibleOverlay = name;
  // 手动打开的弹窗需要有独立的关闭出口，首次引导则必须走主按钮
  for (const btn of overlays[name].querySelectorAll('[data-close-modal]')) btn.hidden = !manual;
  const focusable = overlays[name].querySelector('button:not([hidden])');
  if (focusable) focusable.focus();
}

function hideOverlay(name) {
  if (!overlays[name]) return;
  overlays[name].classList.remove('show');
  if (visibleOverlay === name) {
    visibleOverlay = null;
    manualOverlay = false;
  }
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  for (const [name, el] of Object.entries(overlays)) {
    if (el.classList.contains('show')) hideOverlay(name);
  }
});

// 手动打开的弹窗（帮助页入口）可以自行关闭；首次引导不显示该按钮
for (const btn of document.querySelectorAll('[data-close-modal]')) {
  btn.addEventListener('click', () => hideOverlay(visibleOverlay));
}

/* ---------- 主题 ---------- */

function applyTheme(theme) {
  const source = theme && theme.source ? theme.source : 'system';
  const resolved = theme && theme.shouldUseDarkColors ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  for (const btn of document.querySelectorAll('#themeSeg button')) {
    btn.classList.toggle('is-active', btn.dataset.themeSource === source);
  }
}

for (const btn of document.querySelectorAll('#themeSeg button')) {
  btn.addEventListener('click', async () => {
    applyTheme(await api.setThemeSource(btn.dataset.themeSource));
  });
}

/* ---------- 应用状态 ---------- */

function renderAppState(appState = {}) {
  const accepted = !!appState.acceptedAgreement;
  const onboarded = !!appState.finishedOnboarding;

  $('agreementState').textContent = accepted ? '已同意使用协议' : '尚未同意使用协议';
  $('onboardingState').textContent = onboarded ? '已完成' : '未完成';
  $('stateFilePath').textContent = appState.stateFilePath || '读取中';

  const badge = $('readyBadge');
  const ready = accepted && onboarded;
  badge.textContent = ready ? '首次使用已完成' : '首次使用待完成';
  badge.className = ready ? 'badge badge--ok' : 'badge badge--warn';

  // 用户手动打开的弹窗不受状态推送影响，先于任何自动开关判断
  if (manualOverlay) return;

  if (!accepted) {
    showOverlay('agreement');
    return;
  }
  if (visibleOverlay === 'agreement') hideOverlay('agreement');
  if (!onboarded) {
    showOverlay('onboarding');
    return;
  }
  if (visibleOverlay === 'onboarding') hideOverlay('onboarding');
}

/* ---------- 扫描进度 ---------- */

function formatElapsed(ms) {
  const seconds = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  if (seconds < 60) return `已用时 ${seconds} 秒`;
  return `已用时 ${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
}

function renderScanProgress(scan = {}) {
  const panel = $('scanProgress');
  const active = !!scan.active;
  const visible = active || scan.status === 'completed' || scan.status === 'failed';
  panel.hidden = !visible;

  for (const id of ['collect', 'scanCustomize', 'scanSettings']) {
    $(id).disabled = active;
  }

  const title = scan.status === 'completed' ? '扫描完成'
    : scan.status === 'failed' ? '扫描失败'
      : (scan.type ? `正在扫描 ${scan.type}` : '准备扫描');
  $('sbScan').textContent = active ? `${title} · ${formatElapsed(scan.elapsedMs)}`
    : scan.status === 'completed' ? '上次扫描完成'
      : scan.status === 'failed' ? '上次扫描失败' : '空闲';

  if (!visible) return;

  const total = Number(scan.total || 0);
  const current = Math.min(Number(scan.current || 0), total);
  const percent = total > 0 ? Math.round((current / total) * 100) : 0;

  $('scanProgressTitle').textContent = title;
  $('scanProgressTime').textContent = formatElapsed(scan.elapsedMs);
  $('scanProgressBar').style.width = `${percent}%`;
  $('scanProgressStep').textContent = total > 0 ? `${current}/${total} · ${scan.label || '准备中'}` : (scan.label || '准备中');
  $('scanProgressStage').textContent = scan.stage || '准备中';
  $('scanProgressMessage').textContent = scan.message
    || (scan.status === 'completed' ? '新报告已写入，旧报告已被覆盖。' : '旧报告会在新报告完成后覆盖。');
  $('scanProgressPath').textContent = scan.reportsDir || '等待扫描目录';
}

/* ---------- 主状态 ---------- */

function render(status) {
  const error = status.lastError || '';

  $('lastInject').textContent = status.lastInject || '尚未注入';
  $('error').textContent = error;
  $('errorWrap').hidden = !error;

  const dot = $('statusDot');
  dot.className = 'status-card__dot'
    + (error ? ' status-card__dot--err' : status.scan && status.scan.active ? ' status-card__dot--busy' : ' status-card__dot--ok');

  const sbDot = $('sbDot');
  sbDot.className = status.cursorRunning ? 'statusbar__dot statusbar__dot--ok' : 'statusbar__dot';
  $('sbCursor').textContent = status.cursorRunning ? 'Cursor 已启动' : 'Cursor 未启动';

  renderAppState(status.appState || {});
  renderScanProgress(status.scan || {});
}

/* ---------- 报告 ---------- */

const REPORTS = [
  { key: 'unknown-english-report.json', path: 'unknownReportPath', status: 'unknownReportStatus' },
  { key: 'customize-report.json', path: 'customizeReportPath', status: 'customizeReportStatus', companion: 'customize-report.md' },
  { key: 'settings-report.json', path: 'settingsReportPath', status: 'settingsReportStatus', companion: 'settings-report.md' }
];

function renderReportStatus(reportStatus) {
  if (!reportStatus) return;
  $('reportsDir').textContent = reportStatus.reportsDir || '读取中';

  const byName = Object.fromEntries((reportStatus.files || []).map((file) => [file.name, file]));
  for (const definition of REPORTS) {
    const file = byName[definition.key];
    const companion = definition.companion ? byName[definition.companion] : null;

    $(definition.path).textContent = file ? file.path : '尚未生成';
    if (!file || !file.exists) {
      $(definition.status).textContent = definition.companion ? '尚未生成 JSON / Markdown 报告' : '尚未生成';
      continue;
    }
    const suffix = definition.companion
      ? `；Markdown ${companion && companion.exists ? '已生成' : '未生成'}`
      : '';
    $(definition.status).textContent = `已生成 · ${file.modifiedAt || '时间未知'}${suffix}`;
  }
}

/* ---------- 配置 ---------- */

function renderConfig(config) {
  $('cursorPath').textContent = config.cursorPath || '未探测到 Cursor.exe，请手动指定';
  $('workspacePath').textContent = config.workspacePath || '未指定，启动时不会自动打开工作区';
  $('port').textContent = config.debugPort;
  $('sbPort').textContent = config.debugPort;
  $('configFilePath').textContent = config.configFilePath || '读取中';
  $('bundledConfigPath').textContent = config.bundledConfigPath || '读取中';
  $('dataRoot').textContent = config.dataRoot || '读取中';
  $('runtimeMode').textContent = config.isPortableRuntime ? '便携模式（数据跟随 exe）' : '安装模式（数据保存在用户目录）';
}

/* ---------- 事件绑定 ---------- */

$('launch').addEventListener('click', async () => {
  try {
    await api.launchCursor();
    toast('已启动 Cursor，正在等待调试端口就绪');
  } catch (error) {
    toast(error.message || String(error), 'err');
  }
});

$('inject').addEventListener('click', async () => {
  try {
    const count = await api.inject();
    toast(`已注入 ${count} 个窗口`, 'ok');
  } catch (error) {
    toast(error.message || String(error), 'err');
  }
});

$('collect').addEventListener('click', async () => {
  try {
    const report = await api.collectUnknownEnglish();
    renderReportStatus(await api.getReportStatus());
    toast(`当前页未知英文 ${report.total} 条`, 'ok');
  } catch (error) {
    toast(error.message || String(error), 'err');
  }
});

$('scanCustomize').addEventListener('click', async () => {
  try {
    const result = await api.scanCustomize();
    renderReportStatus(await api.getReportStatus());
    toast(`Customize 巡检完成，剩余 ${result.total} 条`, 'ok');
  } catch (error) {
    toast(error.message || String(error), 'err');
  }
});

$('scanSettings').addEventListener('click', async () => {
  try {
    const result = await api.scanSettings();
    renderReportStatus(await api.getReportStatus());
    toast(`Settings 巡检完成，剩余 ${result.total} 条`, 'ok');
  } catch (error) {
    toast(error.message || String(error), 'err');
  }
});

$('openReportsDir').addEventListener('click', () => api.openReportsDir().catch((error) => toast(error.message, 'err')));
$('scanProgressOpen').addEventListener('click', () => api.openReportsDir().catch((error) => toast(error.message, 'err')));

$('chooseCursorPath').addEventListener('click', async () => {
  try {
    renderConfig(await api.chooseCursorPath());
  } catch (error) {
    toast(error.message || String(error), 'err');
  }
});

$('chooseWorkspacePath').addEventListener('click', async () => {
  try {
    renderConfig(await api.chooseWorkspacePath());
  } catch (error) {
    toast(error.message || String(error), 'err');
  }
});

$('openOnboarding').addEventListener('click', () => showOverlay('onboarding', { manual: true }));
$('openAgreement').addEventListener('click', () => showOverlay('agreement', { manual: true }));
$('resetOnboarding').addEventListener('click', async () => {
  renderAppState(await api.resetOnboarding());
  showOverlay('onboarding', { manual: true });
});

$('acceptAgreement').addEventListener('click', async () => {
  manualOverlay = false;
  renderAppState(await api.acceptAgreement());
  toast('已确认使用协议', 'ok');
});

$('completeOnboarding').addEventListener('click', async () => {
  manualOverlay = false;
  renderAppState(await api.completeOnboarding());
  toast('引导已完成，可以开始使用', 'ok');
});

api.onStatus(render);
api.onTheme(applyTheme);

/* ---------- 初始化 ---------- */

async function init() {
  showPage(location.hash.slice(1) || 'run');
  const [config, status, reportStatus, theme] = await Promise.all([
    api.getConfig(),
    api.getStatus(),
    api.getReportStatus(),
    api.getTheme()
  ]);
  renderConfig(config);
  renderReportStatus(reportStatus);
  applyTheme(theme);
  render(status);
}

init().catch((error) => toast(error.message || String(error), 'err'));
