# Changelog

## 2026-10-08 · v0.2.0

界面重构版本。功能范围不变，仍是启动 Cursor、注入中文、三类巡检，但整套界面按 Windows 11 桌面工具惯例重做。

### 界面结构

- 由单页滚动改为**左侧导航 + 工作区 + 底部状态栏**，拆分为「运行 / 巡检 / 报告 / 设置 / 帮助」五个页面。
- 原「配置与报告」的 12 项路径表格拆分：常用项进入状态栏常驻，其余归入「设置」页。
- 底部状态栏常驻显示 Cursor 运行状态、扫描状态与调试端口。
- 窗口默认尺寸由 880×680 调整为 1040×720，最小尺寸 900×600。

### 视觉

- 设计基线改为 Fluent 2：中性色板与描边色采用其 `colorNeutral*` 实测值，阴影采用 shadow2 / shadow16 层级。
- 圆角回到 Windows 11 几何规范：窗口与卡片 8px、控件 4px（原为 24px 大圆角和落地页式大投影）。
- 字体改为 `Segoe UI Variable Text`，正文 14px、辅助文字 12.5px。
- 窗口改为无边框标题栏（`titleBarStyle: 'hidden'`），使用 `titleBarOverlay` 绘制原生窗口按钮。

### 新增能力

- **主题切换**：支持跟随系统 / 浅色 / 深色三档，切换时标题栏、窗口底色与页面同步更新，选择持久化到 `app-state.json`。
- **提示条（toast）**：一次性操作反馈，采用 `role="status"` + `aria-live="polite"`，悬停暂停计时。
- 弹窗区分「首次引导」与「用户手动打开」两种来源，手动打开的弹窗不会被状态推送关闭，并提供独立关闭按钮。
- 报告页按文件展示路径、生成时间与 Markdown 伴随文件状态。

### 应用图标

- 新图标：白色圆角窗口框 + 蓝色「中」字，右下缺口表示界面被替换。
- 新增 `scripts/build-icon.js`，由单张正方形 PNG 生成 16 / 24 / 32 / 48 / 64 / 128 / 256 共 7 档尺寸的 ico。
- 图标设计需求与生图提示词见 `assets/ICON-PROMPTS.md`。

### 清理

- 移除未被调用的 `get-app-state` IPC 通道与 `getAppState` 预加载接口。
- 移除未使用的样式类 `.btn--icon`、`.btn--subtle` 与 CSS 变量 `--shadow-8`、`--stroke-accent`、`--accent-subtle-hover`。

### 已验证

- 五个页面在明暗两套主题下逐页截图核对，导航高亮每页恰好一项。
- 首次使用流程：协议弹窗（无关闭按钮）→ 引导弹窗 → 完成，徽标状态正确翻转。
- 主题切换经真实 IPC 落盘，`app-state.json` 正确写入 `themeSource`。
- 渲染进程无控制台报错，CSP 生效，进度条计算正确，扫描期间巡检按钮正确禁用。
- `npm run check` 通过。

## 2026-08-04 · v0.1.6

- 扫描完成卡直接显示实际报告目录的绝对路径。
- 新增“打开”按钮，可从扫描进度卡直接打开报告文件夹。
- 版本更新为 0.1.6，发布包文件名同步更新。

## 2026-08-04 · v0.1.5

- 全页扫描新增实时进度面板，显示扫描类型、当前页/总页数、当前页签或分区、扫描阶段和已用时间。
- 扫描期间禁用重复巡检按钮；完成后显示剩余英文数量和报告状态，失败时显示具体错误。
- 明确报告覆盖规则：扫描失败保留旧报告，只有完整扫描成功并写入新报告后才覆盖同名文件。
- 修复新版 Cursor Settings 侧栏定位：通用和个人资料位于滚动区域上方时也能被准确点击，Settings 达到 18/18 分区。
- Customize 扫描从 Settings 开始时自动使用新版 data-action-id="back" 返回主工作台，再进入 Customize。
- 版本更新为 0.1.5，发布包文件名同步更新。

## 2026-08-04 · v0.1.4

- 修复 Cursor 3.14.7 Customize 扫描在重复注入后破坏导航 DOM 的问题：带子元素的容器不再被整体替换为纯文本。
- Customize 全页扫描改用 Cursor 新版稳定的 `data-customize-manage-tab-id` 属性切换页签，并兼容子 Agent 页实际使用的 `agents` 标识。
- 补齐 Cursor 更新后 Settings 新增固定 UI 文案，包括 Agent 工具批准、MCP 工具保护、语音提交、第三方导入、Beta 续接等设置。
- 补齐 `IDE`、`Add`、`Browse`、`Close toast`、账户加载提示及 Customize 插件说明翻译。
- 实测 Cursor 3.14.7：Customize 7/7 页签点击成功且固定 UI 英文剩余 0 条；Settings 18/18 分区点击成功，剩余项仅为模型名、Gmail 和 LSP。
- 版本更新为 `0.1.4`，发布包文件名同步更新。

## 2026-08-04 · v0.1.2

- 修复 `report:unknown` 输出路径：当前页未翻英文报告统一写入开发环境的 `reports/unknown-english-report.json`，不再落在项目根目录。
- 修复打包版报告写入位置：安装版写入用户数据目录，便携版写入 `cursor-zh-assistant-data/reports/`，避免向只读的 `app.asar` 写文件。
- 主界面新增报告绝对路径、生成状态、更新时间和“打开报告目录”入口，解决报告生成后难以定位的问题。
- Customize / Settings JSON 报告新增 `generatedAt`、`reportsDir`、`jsonPath` 和 `markdownPath` 元数据。
- 自动探测补充 PATH 中的 `cursor` 启动命令，可识别本机 `D:\\cursor\\Cursor.exe` 这类安装位置；仍支持手动选择 `Cursor.exe`。
- 根据 Cursor 3.14.7 实际当前页报告补齐欢迎页文案：`The best way to code with AI`、`Log In`、`Sign Up`。
- 补齐 Cursor 扩展临时禁用提示：`All installed extensions are temporarily disabled.` 与 `Reload and Enable Extensions`。
- 补充 README 的报告位置、生成条件、命令行入口和 Cursor CDP 调试端口说明。

## 2026-08-04 · v0.1.3

- 修复核心巡检链路：助手启动 Cursor 时自动打开当前项目工作区，避免停在 Agents 欢迎页导致 Customize / Settings 全页扫描无法开始。
- 兼容 Cursor 3.14.7 新 Settings DOM 结构，更新 Settings 侧栏定位、Settings 入口和返回主工作台逻辑。
- Customize 扫描从 Settings 页面开始时会先自动返回主工作台，再进入 Customize。
- 适配 Cursor 3.14.7 Settings 新导航：补齐 Profile、Git & PRs、Browser & Network、Code Intelligence，Settings 全页扫描目标更新为 18 个分区。
- 实测 Cursor 3.14.7：Settings 18/18 个分区点击成功，Customize 7/7 个入口点击成功；报告分别记录剩余固定 UI 英文 44 条与 245 条。

## 2026-06-28

- 修复便携版数据目录：新增 portable 运行模式判断，便携版默认把 `config.json`、`app-state.json` 等运行时文件写入 exe 同目录下的 `cursor-zh-assistant-data/`，不再散落到 `AppData\\Roaming`。
- 保留安装版使用用户目录数据的策略，区分“便携模式（数据跟随 exe）”与“安装模式（数据保存在用户目录）”。
- 新增“选择 Cursor.exe”按钮，找不到路径时可直接在桌面助手中手动选择真实 `Cursor.exe`，不再强依赖自动探测。
- 自动探测补充 portable 场景：额外检查 exe 同目录、当前工作目录等常见位置，提高自用环境的命中率。
- 主界面新增“数据目录”“运行模式”“安装提示”展示，明确提示安装版不要放进源码目录，便携版会把状态和配置收进 `cursor-zh-assistant-data/`。
- 首次使用教程同步更新数据目录说明，避免用户误以为打包版也必须改源码目录里的配置。
- 已验证：`npm run check` 通过，运行时配置与 Cursor 路径探测逻辑可正常工作。
- 已验证：`npm run dist` 成功产出 `dist/cursor-zh-assistant-setup-v0.1.1.exe` 与 `dist/cursor-zh-assistant-portable-v0.1.1.exe`。

## 2026-06-28

- 新增 `src/app-state.js`，为桌面助手增加本地状态层，使用 `app.getPath('userData')/app-state.json` 保存协议确认与首次引导完成状态，不再把此类状态写入源码目录。
- 主进程新增 `get-app-state`、`accept-agreement`、`complete-onboarding`、`reset-onboarding` IPC，并把协议/引导状态并入助手实时状态回传，给后续打包版保留稳定入口。
- 精修助手产品界面：增加“首次使用与说明”区块，把教程、协议、本地状态文件位置集中展示，增强主界面的产品完整度。
- 新增首次启动使用协议弹层，明确“本地注入、不改 Cursor 核心文件、不翻译 AI 输出 / 代码 / 终端”等边界说明。
- 新增首次使用教程弹层，补齐首次启动后的上手路径说明，并支持在主界面中随时重新查看教程与协议。
- `README.md` 重写为发布态结构，补齐安装版/便携版说明、首次使用流程、报告出口、开发命令和发布边界。
- `package.json` 升级到 `0.1.0`，接入 `electron-builder`，新增 `npm run dist` / `npm run dist:dir`，并配置 Windows 安装版 NSIS 与便携版 portable 双产物。
- 打包资源统一使用 `assets/cursor-zh-assistant-icon.ico`，补齐应用图标、产物命名和 `dist/` 输出目录配置。
- 已验证：`npm run check` 通过，配置文件、翻译表、Cursor 路径、调试端口与依赖检查全部为 `ok`。
- 已验证：`npm run dist` 成功产出 `dist/cursor-zh-assistant-setup-v0.1.0.exe` 与 `dist/cursor-zh-assistant-portable-v0.1.0.exe`。

## 2026-06-28

- 新增 `src/settings-scan.js`，把 Settings 全页巡检抽成可复用模块，统一输出 `reports/settings-report.json` 与 `reports/settings-report.md`。
- 保留 `npm run collect:settings` 命令，但改为复用 `src/settings-scan.js`，避免 CLI 脚本与桌面助手各自维护一套 Settings 巡检逻辑。
- 助手主进程新增 `scanSettings()` 与 `scan-settings` IPC，统一当前页导出 / Customize 全页 / Settings 全页三类巡检入口的调用口径。
- `preload.js` 新增 `scanSettings()` 暴露，助手窗口可直接触发 Settings 全页巡检。
- 重画助手首页结构：将运行操作、巡检与导出、配置与报告、当前状态拆成四个信息区块，补齐 Settings 报告展示位并统一按钮与状态层级。
- 新增极简工具感图标资源 `assets/cursor-zh-assistant-icon.png` / `.ico`，并接入窗口图标与托盘图标加载逻辑，修复原先托盘空白图标问题。
- 修复 Settings 巡检入口健壮性：兼容从 `aria-label="设置"` 识别入口，找不到正文按钮时自动回退到更稳的入口匹配。
- 修复 Settings 巡检导航匹配：补齐“智能体”中文标签，16 个 Settings 分区均可点击扫描。
- 修复 Customize 巡检入口恢复能力：若当前停留在 Settings 侧栏，先识别“关闭设置 / 返回”退出，再回到主侧栏点击“自定义 / Customize”，保证 Settings 与 Customize 两条全页巡检链路都能从当前页面继续执行。
- 已验证：执行 `npm run scan:customize`，7 个子页巡检可正常启动，结果 `pageCount: 7`、`total: 12`。
- 已验证：执行 `npm run collect:settings`，Settings 16 页全部点击成功，漏翻 `total: 0`。
- 已验证：更新后的 `src/settings-scan.js`、`src/collect-settings.js`、`src/customize-scan.js`、`src/preload.js`、`src/main.js` 语法检查通过。

## 2026-06-28

- 补齐 Customize 页面当前可见英文词库，覆盖 Marketplace、搜索提示、空状态等文案。
- 补齐 Customize「规则」Tab 卡片文案，覆盖 `Guide Agent with Rules` 及规则说明句。
- 新增短语规则翻译层，统一处理 `Search/Browse/Open/Add/Create/Configure/Manage/No ... Yet`、`Go Back/Go Forward/Hide Sidebar/View options`、`Search ... for ...` 等 UI 句式，提高 Cursor 文案小幅变动后的耐受性。
- 新增助手窗口“一键导出当前页未翻英文”与“扫描 Customize 全页”按钮。
- 新增 `src/customize-scan.js` 与 `npm run scan:customize`，自动巡检插件、MCP、技能、子 Agent、规则、命令、钩子 7 个子页。
- 巡检报告统一输出到 `reports/`，包含给机器继续补词用的 `customize-report.json` 与给人直接阅读的 `customize-report.md`。
- 当前页未翻报告改为输出到 `reports/unknown-english-report.json`。
- 收紧 Customize 巡检噪声过滤，排除拖拽无障碍提示、技能 slug、options 按钮和中英混排技能内容等非框架层 UI 噪声。
- 已验证：执行 `npm run inject` 后重新运行 `npm run report:unknown`，当前可见页剩余英文 `total: 0`。
- 已验证：执行 `npm run scan:customize`，Customize 7 个子页框架层 UI 剩余英文从 91 条收敛到 12 条；剩余项主要集中在 Skills 列表的技能名称/描述数据，不属于本轮框架层漏翻。

## 2026-06-27

- 修复 Settings 全页采集超时：`collect-settings.js` 改为逐页点击、短 CDP 调用、多步滚动采样，避免单次 `Runtime.evaluate` 超时。
- 新增 `README.md`，说明运行时注入原理、非污染边界、使用方式、验证命令、轻量化方向和开源打包路线。
- 新增 `.gitignore`，排除依赖、打包产物和采集输出。
- 新增 MIT `LICENSE`，为后续开源做准备。
- 补齐顶部菜单弹出项汉化，覆盖 `Open Folder`、`New Terminal`、`New Browser`、`Open Editor Window`、`Changes`、`Files`、`Terminal`、`Status Bar`、`Select All`、`View License` 等。
- 新增 `src/verify-menus.js` 与 `npm run verify:menus`，逐个打开“文件/编辑/视图/帮助”菜单并检查弹出菜单可见英文。
- 已验证：执行 `npm run verify:menus`，四个顶部菜单弹出项剩余英文 `total: 0`。
- 修复 Settings 左侧独立 `Agents` 分组标题显示拥挤且未汉化的问题，左侧分组标题改为“智能体”，正文中的 Agent/Agents 术语仍按语境保留。
- 补齐 Models / API Keys 区域文案，覆盖 OpenAI、Anthropic、Google AI Studio、Azure OpenAI、AWS Bedrock 的密钥说明、输入提示和字段名。
- 修复 API Keys 区域链接文本先被局部翻译后导致整句半中半英的问题。
- 修复 Settings 右侧详情页大量英文未翻译：注入器新增元素级整段翻译，处理 Cursor 将一句 UI 文案拆成多个 DOM 文本节点的情况。
- 修复漏翻验收口径：采集器不再跳过“词库已有”的英文，改为检查页面上仍可见的英文，避免词库有但 DOM 未翻译时误报 `total: 0`。
- 新增 `src/verify-settings-detail.js` 与 `npm run verify:settings-detail`，逐个点击 16 个 Settings 分类并只检查右侧详情页可见英文。
- 修复 Settings 详情页验证脚本误点左侧滚动容器的问题，未实际点到具体分类不再算通过。
- 修复 Hooks 页面切页后未自动翻译：注入器在点击、键盘和滚动后延迟刷新整页，覆盖 React 复用节点导致 MutationObserver 不触发新增节点的场景。
- 补充 Hooks 页遗漏词条：`Execution Log`、`Clear log` 等，并统一 Hooks 页面展示为“钩子”。
- 修复设置页导航采集：兼容已汉化导航文字，并点击最近的可点击父元素，保证 16 个 Settings 分页都能扫描。
- 补充 Settings 页 126 条 UI 汉化映射，覆盖 Agents、Worktrees、Plugins、Rules/Skills/Subagents、Hooks、Indexing、Network、Beta 等页面。
- 收紧漏翻采集过滤规则，排除价格、日期、代码示例、模型名、插件名、skill 标识和路径前缀等非 UI 文案噪声。
- 已验证：执行 `npm run inject` 后重新运行 `npm run collect:settings`，Settings 16 页全部采集成功，漏翻 `total: 0`。

## 2026-06-27

- 修复 Electron 启动环境：新增 `scripts/start.js`，启动助手时清理 `ELECTRON_RUN_AS_NODE`，避免 Electron 被当作 Node 运行。
- 修复助手启动 Cursor 时的环境继承问题：启动真实 `D:\cursor\Cursor.exe` 前清理 `ELECTRON_RUN_AS_NODE`。
- 将 CDP 注入从手写 WebSocket 帧改为 `ws` 客户端，解决大脚本注入不稳定问题。
- 新增 `src/check.js` 自检脚本，检查 Cursor 路径、调试端口、翻译表和依赖。
- 新增 `src/inject-once.js`，支持对已打开且带调试端口的 Cursor 执行一次性注入。
- 新增 `npm run inject` 命令，便于手动重新注入。
- 优化 DOM 注入脚本：重复注入会刷新词表，不重复注册 MutationObserver。
- 优化 DOM 注入脚本：输入框内容仍跳过，但允许翻译 `placeholder`、`title`、`aria-label`。
- 补充 Settings / Tab / Models 页面常见 UI 文案映射。
- 已验证：直接用 `D:\cursor\Cursor.exe --remote-debugging-port=39228 --remote-debugging-address=127.0.0.1` 启动 Cursor 后，执行 `npm run inject` 可成功注入 1 个窗口并显示中文 UI。
