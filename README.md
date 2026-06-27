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

### 首次使用体验

- 首次启动协议确认
- 首次使用教程引导
- 主界面内可随时重新打开教程与协议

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

## 方式一：安装版（推荐）

下载 Release 中的：

- `cursor-zh-assistant-setup-vX.Y.Z.exe`

双击安装后启动即可。

适合：

- 想像正常桌面软件一样安装和使用
- 希望开始菜单 / 桌面入口更完整

## 方式二：便携版

下载 Release 中的：

- `cursor-zh-assistant-portable-vX.Y.Z.exe`

双击直接运行即可。

适合：

- 不想安装
- 想放在固定目录自用
- 想随身带走

---

## 首次使用流程

第一次打开建议按这个顺序：

1. 阅读并同意使用协议
2. 完成首次使用教程
3. 确认主界面的 Cursor 路径和调试端口
4. 点击“启动 Cursor”
5. 如有需要，点击“重新注入中文”
6. 用“扫描 Customize 全页”或“扫描 Settings 全页”做回归检查
7. 如仍有漏翻，用“导出当前页未翻英文”定位问题

---

## 报告输出

所有报告统一输出到本地：

- `reports/`

### 当前页报告

- `reports/unknown-english-report.json`

### Customize 报告

- `reports/customize-report.json`
- `reports/customize-report.md`

### Settings 报告

- `reports/settings-report.json`
- `reports/settings-report.md`

---

## 配置

配置文件：`config/config.json`

```json
{
  "cursorPath": "D:\\cursor\\Cursor.exe",
  "debugPort": 39228,
  "autoLaunchCursor": true,
  "autoInject": true
}
```

说明：

- `cursorPath`：真实 Cursor 可执行文件路径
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
```

### 打包

```bash
npm run dist
```

输出目录：

- `dist/`

---

## 验证建议

发布前至少检查：

- `npm run check`
- `npm run collect:settings`
- `npm run scan:customize`
- 安装版 exe 启动
- 便携版 exe 启动
- 托盘图标正常
- 首次协议与首次引导逻辑正常

---

## 边界说明

本项目只做**本地 UI 汉化辅助**，不承诺覆盖 Cursor 的全部英文内容；模型名、产品名、协议名、用户输入、代码、AI 输出默认保留原文。

如果 Cursor 升级导致 DOM 结构变化，需要重新巡检与补词。

---

## 开源与发布计划

当前发布形态：

- Windows 安装版 exe
- Windows 便携版 exe
- GitHub Release 分发

后续可以继续补：

- 自动更新
- 更完整的首次设置向导
- 更细致的图标与产品视觉
- 更完善的回归验证脚本

---

## License

MIT
