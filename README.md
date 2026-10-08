# Cursor 中文助手

一个面向 Windows 的本地桌面工具：**启动真实 Cursor，并通过本地 Chrome DevTools Protocol 调试端口注入固定 UI 中文映射**。

它的目标不是替换 Cursor，也不是全量翻译一切英文，而是把日常最常见、最固定的框架层 UI 文案稳定地变成中文，并提供巡检报告，方便补词和回归。

---

## 这是什么

Cursor 中文助手会：

- 启动真实 `Cursor.exe`
- 通过本地调试端口连接 Cursor 窗口
- 注入固定 UI 中文映射
- 提供三类巡检能力：
  - 当前页未翻英文导出
  - Customize 全页扫描
  - Settings 全页扫描

它**不会**：

- 修改 `Cursor.exe`
- 覆盖 Cursor 安装目录资源
- 翻译 AI 输出
- 翻译代码编辑区、终端、输入框正文

---

## 适合谁用

适合：

- 希望本地使用中文 Cursor 框架界面的用户
- 想持续补齐 Cursor UI 词库的人
- 需要对 Settings / Customize 做回归巡检的人

不适合：

- 想把 Cursor 所有内容都自动翻译成中文的人
- 想翻译 AI 对话、代码、终端输出的人

---

## 当前能力

### 运行操作

- 启动 Cursor
- 重新注入中文

### 巡检与导出

- 导出当前页未翻英文
- 扫描 Customize 全页
- 扫描 Settings 全页

### 界面结构（v0.2.0）

界面按 Windows 11 桌面工具惯例组织为**左侧导航 + 工作区 + 底部状态栏**，分为「运行 / 巡检 / 报告 / 设置 / 帮助」五个页面，详见下文[界面导航](#界面导航)。

### 首次使用体验

- 首次启动协议确认
- 首次使用教程引导
- 主界面内可随时重新打开教程与协议

### 路径与配置体验（v0.1.6 起）

- 新增“选择 Cursor.exe”按钮
- 安装版与便携版区分数据目录策略
- 主界面直接显示运行时配置文件、数据目录与运行模式
- 新增“选择工作区目录”，启动 Cursor 时自动打开该工作区，保证全页巡检从主工作台开始
- 全页扫描显示扫描类型、当前页/总页数、当前页签或分区、阶段与实时耗时
- 扫描期间锁定三个巡检按钮，避免重复启动；失败时在界面显示具体错误

---

## 工作方式

1. 助手用调试端口启动真实 Cursor。
2. 通过 `http://127.0.0.1:<debugPort>/json` 找到 Cursor 页面。
3. 通过 WebSocket CDP 执行运行时注入脚本。
4. 注入脚本只在当前运行中的 Cursor 窗口内翻译固定 UI 文案。

这意味着：

- 关闭 Cursor 后，下一次启动仍需重新注入。
- 使用助手启动 Cursor 时会自动注入。
- 直接用原 Cursor 快捷方式启动时，不会被本项目影响。

---

## 安装与使用

## 方式一：安装版

从 Release 下载：

- `cursor-zh-assistant-setup-v0.2.0.exe`

双击安装后启动即可。

适合：

- 想像正常桌面软件一样安装和使用
- 希望开始菜单 / 桌面入口更完整
- 接受数据保存在 Windows 用户目录的人

**注意：不要把安装版装进源码目录。**

## 方式二：便携版（自用推荐）

从 Release 下载：

- `cursor-zh-assistant-portable-v0.2.0.exe`

双击直接运行即可。

适合：

- 不想安装
- 想放在固定目录自用
- 想让配置和状态都跟着 exe 走

### 便携版数据目录

便携版默认会在 exe 同目录下创建：

- `cursor-zh-assistant-data/`

其中会保存：

- 运行时配置
- 首次协议状态
- 首次引导状态
- 主题选择

---

## 首次使用流程

第一次打开建议按这个顺序：

1. 阅读并同意使用协议
2. 完成首次使用教程
3. 在“设置”页确认 Cursor 路径、调试端口、运行时配置文件与数据目录位置
4. 如果提示找不到 Cursor，点击 **选择 Cursor.exe**
5. 在“运行”页点击“启动 Cursor”
6. 如有需要，点击“重新注入中文”
7. 在“巡检”页用“扫描 Customize 全页”或“扫描 Settings 全页”做回归检查
8. 如仍有漏翻，用“当前页未翻英文”定位问题

---

## 界面导航

| 页面 | 内容 |
|---|---|
| 运行 | 启动 Cursor、重新注入中文、最近一次动作结果 |
| 巡检 | 三类扫描任务与实时进度（当前页/总页数、阶段、耗时） |
| 报告 | 三类报告的路径、生成时间与 Markdown 伴随文件状态 |
| 设置 | Cursor 路径、工作区、调试端口、数据目录与主题 |
| 帮助 | 首次使用教程、协议与边界说明、版本信息 |

底部状态栏常驻显示 Cursor 运行状态、当前扫描状态与调试端口，不需要切页就能看到。

### 主题

在“设置 → 外观”中可切换**跟随系统 / 浅色 / 深色**。切换时标题栏、窗口底色与页面同步更新，选择会保存在数据目录的状态文件中，下次启动沿用。

---

## 报告输出

所有报告统一输出到本地：

- `reports/`

开发环境运行命令会把报告写到项目根目录的 `reports/`。打包后的桌面助手不会向只读的 `app.asar` 写文件，而是把报告写到界面显示的运行时数据目录：

- 安装版：通常为 `%APPDATA%/cursor-zh-assistant/reports/`
- 便携版：`exe 同目录/cursor-zh-assistant-data/reports/`

主界面的“配置与报告”区域会显示绝对路径、每个报告是否已生成以及最后更新时间；点击“打开报告目录”即可直接打开文件夹。

### 当前页报告

- `reports/unknown-english-report.json`

只在当前 Cursor 页面完成扫描后生成。桌面助手和 `npm run report:unknown` 都会输出 JSON；后者固定写入开发目录的 `reports/`。

### Customize 报告

- `reports/customize-report.json`
- `reports/customize-report.md`

### Settings 报告

- `reports/settings-report.json`
- `reports/settings-report.md`

JSON 报告里会记录 `generatedAt`、`reportsDir`、`jsonPath` 和 `markdownPath`，便于确认报告是不是本次扫描产生的，以及文件实际落点。

扫描时主界面的进度面板会立即显示“正在扫描 Customize / Settings”，并持续更新当前页签或分区、阶段和耗时。扫描完成后会显示剩余英文数量和报告生成状态；扫描失败时会保留上一次报告，并显示失败原因。新报告只有在整次扫描完成后才会覆盖同名旧报告。

扫描进度卡会直接显示本次实际使用的报告目录绝对路径，并提供“打开”按钮；便携版通常是 exe 同目录/cursor-zh-assistant-data/reports/，安装版通常是 %APPDATA%/cursor-zh-assistant/reports/。

Customize 扫描如果发现 Cursor 当前停在 Settings，会先自动点击新版 Settings 的“返回”控件回到主工作台，再进入 Customize，不需要手动切页。

---

## 配置

当前版本优先使用**运行时配置文件**，不是让用户直接修改仓库里的源码配置。

### 安装版运行时配置

通常位于：

- `%APPDATA%/cursor-zh-assistant/config.json`

### 便携版运行时配置

位于：

- `exe 同目录/cursor-zh-assistant-data/config.json`

### 配置示例

```json
{
  "cursorPath": "",
  "workspacePath": "",
  "debugPort": 39228,
  "autoLaunchCursor": true,
  "autoInject": true
}
```

说明：

- `cursorPath`：真实 `Cursor.exe` 路径；为空时会尝试自动探测，也可以在主界面手动选择
- `workspacePath`：启动 Cursor 时自动打开的工作区目录；也可以在主界面点击“选择工作区目录”指定
- `debugPort`：本地调试端口
- `autoLaunchCursor`：启动助手时是否自动启动 Cursor
- `autoInject`：当前版本保留字段，后续可继续扩展

---

## 开发环境运行

```bash
npm install
npm run check
npm run start
```

### 常用命令

```bash
npm run inject
npm run collect:settings
npm run scan:customize
npm run verify:settings-detail
npm run verify:menus
npm run report:unknown
```

升级 Cursor 后建议按顺序执行：

1. 启动助手并确认 Cursor 工作区已打开
2. 执行 `npm run inject`
3. 执行 `npm run collect:settings`
4. 执行 `npm run scan:customize`
5. 查看 `reports/settings-report.md` 与 `reports/customize-report.md`

### 打包

```bash
npm run dist
```

输出目录：

- `dist/`

### 应用图标

图标设计需求与生图提示词见 [`assets/ICON-PROMPTS.md`](assets/ICON-PROMPTS.md)。

拿到正方形 PNG 源图（边长 ≥ 256px）后，用脚本一键生成多尺寸 ico：

```bash
# 只生成 ico
node scripts/build-icon.js assets/icon-source.png

# 同时更新应用图标 PNG（界面与托盘使用）
node scripts/build-icon.js assets/icon-source.png --png
```

脚本输出 16 / 24 / 32 / 48 / 64 / 128 / 256 共 7 档尺寸到
`assets/cursor-zh-assistant-icon.ico`，打包配置已指向该文件，无需另行修改。

---

## 验证建议

发布前至少检查：

- `npm run check`
- `npm run collect:settings`
- `npm run scan:customize`
- `npm run report:unknown`（需要 Cursor 已通过调试端口运行）
- 安装版 exe 启动
- 便携版 exe 启动
- 托盘图标正常
- 五个页面切换正常，底部状态栏信息正确
- 明暗主题切换后标题栏与页面同步
- 首次协议与首次引导逻辑正常
- 便携版数据目录是否正确落到 `cursor-zh-assistant-data/`

---

## 边界说明

本项目只做**本地 UI 汉化辅助**，不承诺覆盖 Cursor 的全部英文内容；模型名、产品名、协议名、用户输入、代码、AI 输出默认保留原文。

如果 Cursor 升级导致 DOM 结构变化，需要重新巡检与补词。

### Cursor 安装路径

助手会自动尝试常见安装目录、`Cursor.exe`、`cursor` 命令所在目录，以及 PATH 中的 Cursor 启动命令。若仍未找到，可在主界面点击“选择 Cursor.exe”。

当前巡检依赖 Cursor 的本地 CDP 调试端口；助手启动 Cursor 时会自动带上配置的工作区路径，避免落在 Agents 欢迎页。如果端口未开放或页面仍未加载完成，报告不会生成，主界面会在错误区域显示原因。

---

## 发布形态

当前 Release 主要提供：

- `cursor-zh-assistant-setup-v0.2.0.exe`
- `cursor-zh-assistant-portable-v0.2.0.exe`

本次 Cursor 3.14.7 回归验证：

- Customize 7/7 个页签点击成功，固定 UI 英文剩余 0 条。
- Settings 18/18 个分区点击成功，剩余项仅为模型名 `Cursor Grok 4.5`、`Fable 5`、`Medium`、插件名 `Gmail` 和技术缩写 `LSP`。
- 全页报告写入 `reports/customize-report.json`、`reports/customize-report.md`、`reports/settings-report.json` 和 `reports/settings-report.md`。

---

## License

MIT
