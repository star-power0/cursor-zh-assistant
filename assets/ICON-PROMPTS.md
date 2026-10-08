# 应用图标设计需求与生图提示词

本文件用于重新生成「Cursor 中文助手」的应用图标。生成后按最后一节的操作即可落地。

---

## 一、图标要表达什么

这个工具做三件事：**启动真实 Cursor**、**把界面英文注入为中文**、**巡检并输出报告**。

图标必须让人一眼看出「**把一个界面变成中文**」这个核心动作，而不是一个通用的编辑器图标或通用工具图标。

需要规避的三种俗套：

1. 齿轮、扳手、魔法棒——通用工具符号，跟汉化没关系。
2. 纯粹的「中」字方章——只有中文属性，没有「界面 / 注入」的意思。
3. 纯代码尖括号 `</>`——那是编辑器或程序员的图标，不是汉化工具的。

---

## 二、设计约束（Windows 应用图标）

| 项目 | 要求 |
|---|---|
| 画布 | 正方形，1024×1024 或 2048×2048，纯色背景便于抠图 |
| 主体占比 | 图形占画布约 70%～78%，四周留出安全边距 |
| 最小可读尺寸 | 缩到 **16×16** 仍能辨认，因此细节层级不超过 2 层 |
| 线条粗细 | 折算到 1024 画布上不低于 **48px**，否则小尺寸会糊成一团 |
| 颜色数量 | 主色 + 强调色 + 背景，不超过 3 色 |
| 文字 | **不要出现文字或字母**，小尺寸下必然糊掉 |
| 风格 | 扁平、几何、圆角，与 Windows 11 应用图标观感一致 |

尺寸规范参考 Microsoft 的图标设计指引（应用图标应准备多档尺寸，且在小尺寸下简化细节）。

---

## 三、配色

与助手界面同一套色系，保证图标和窗口看起来是一家人：

| 用途 | 颜色 | 说明 |
|---|---|---|
| 主结构 / 深色底 | `#12233F` 深藏蓝 | 也可以做成透明背景 |
| 前景主体 | `#FFFFFF` 纯白 | 界面轮廓 |
| 强调色 | `#2E6CF4` 亮蓝 | 翻译标记、注入光点 |

背景不要用渐变和光效，扁平纯色或直接透明。

---

## 四、生图提示词（主推方案）

**方案 A：界面方块 + 中文标记**

> A minimalist flat app icon, square canvas, centered composition. A rounded-square window frame representing a software interface, drawn with a thick white stroke on a deep navy `#12233F` background. Inside the frame, a single bright blue `#2E6CF4` glyph that reads as a Chinese character stroke — one clean horizontal bar and one vertical bar crossing it, like a simplified 中 shape. The frame has a subtle notch on its right edge suggesting a panel being replaced. Flat vector style, geometric, no gradients, no shadows, no text, no letters, thick strokes, high contrast, crisp edges, centered with generous margin, 1024x1024.

**方案 B：对话气泡 + 中字**

> A minimalist flat app icon on a deep navy `#12233F` square background. A rounded speech-bubble shape drawn in thick white outline, centered. Inside the bubble, a bold bright blue `#2E6CF4` simplified Chinese character stroke mark made of one horizontal and one vertical bar. Flat vector, geometric, no gradient, no shadow, no text, no letters, thick uniform strokes, high contrast, centered with generous margin, 1024x1024.

**方案 C：两个方块（英文变中文）**

> A minimalist flat app icon, square canvas. Two rounded squares side by side: the left one drawn in thin gray outline containing three short horizontal lines suggesting text, the right one drawn in thick white outline containing a bold bright blue `#2E6CF4` horizontal-and-vertical bar mark. A subtle blue arrow or light dot between them suggests transformation. Deep navy `#12233F` background. Flat vector, geometric, no gradients, no shadows, no text, no letters, thick strokes, high contrast, centered, 1024x1024.

---

## 五、反向提示词（所有方案通用）

> text, letters, words, watermark, signature, gradient, drop shadow, bevel, 3D, glossy, photorealistic, cluttered detail, thin hairline strokes, tiny elements, complex illustration, mockup, device frame, multiple icons, grid of icons

---

## 六、验收标准

生成后按顺序自检，**任何一条不通过就重新生成**：

1. 缩到 16×16 时，主体轮廓仍然可辨，没有糊成色块。
2. 画面里没有任何文字、字母、数字。
3. 只有 3 种颜色以内，没有渐变和阴影。
4. 主体在画面正中，四周留白均匀。
5. 放进 Windows 任务栏和托盘后，跟系统图标放在一起不显得突兀。
6. 图标配色与助手界面的蓝色系一致。

---

## 七、生成后如何落地

生图工具通常输出**竖版或方版但留白过多**的图片（本图标初版为 832×1216，主体仅占画布 43%），
因此先裁成正方形再生成 ico。

### 第一步：裁成正方形

按内容包围盒居中裁切，让主体占正方形边长约 72%（对应第二节 70%～78% 的要求）：

```python
from PIL import Image
import numpy as np

im = Image.open('生成的图.png').convert('RGB')
a = np.asarray(im).astype(np.int16)

# 内容掩码：白色窗口框 + 蓝色「中」字
r, g, b = a[..., 0], a[..., 1], a[..., 2]
mask = ((r > 200) & (g > 200) & (b > 200)) | ((b > 150) & (b - r > 60) & (b - g > 40))
ys, xs = np.where(mask)

cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
content = max(xs.max() - xs.min() + 1, ys.max() - ys.min() + 1)
side = int(round(content / 0.72)); side += side % 2

# 背景实测均匀（四边 std < 2），越界部分可用背景色填充
bg = tuple(int(round(v)) for v in np.asarray(im).reshape(-1, 3)[:1000].mean(axis=0))
canvas = Image.new('RGB', (side, side), bg)
left, top = int(round(cx - side / 2)), int(round(cy - side / 2))
box = (max(0, left), max(0, top), min(im.width, left + side), min(im.height, top + side))
canvas.paste(im.crop(box), (box[0] - left, box[1] - top))
canvas.save('assets/icon-source.png')
```

### 第二步：生成 ico

```bash
cd A:\ClaudeWorkspace\cursor-zh-assistant

# 只生成 ico（多尺寸）
node scripts/build-icon.js assets/icon-source.png

# 同时更新应用图标 PNG（512x512，界面与托盘用）
node scripts/build-icon.js assets/icon-source.png --png
```

脚本会输出 16 / 24 / 32 / 48 / 64 / 128 / 256 共 7 档尺寸的 `assets/cursor-zh-assistant-icon.ico`，
打包配置（`package.json` 的 `build.win.icon`）已经指向该文件，无需再改。

### 第三步：验收

- 缩到 16×16 时仍能看出「框 + 字」结构（Windows 任务栏实际使用 24～32px，会更清晰）。
- 窗口左上角、任务栏、托盘三处图标都已更新。
- 生成完成后重启一次助手确认。
