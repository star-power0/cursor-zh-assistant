'use strict';

/**
 * 由单张 PNG 生成 Windows 图标 assets/cursor-zh-assistant-icon.ico。
 *
 * 用法：
 *   node scripts/build-icon.js <源图.png>
 *   node scripts/build-icon.js <源图.png> --png     # 同时覆盖应用图标 PNG
 *
 * ICO 内嵌 PNG 数据（Vista 及以上支持），因此不需要额外图像库；
 * 缩放交给 Electron 的 nativeImage 完成。
 */

const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const ICO_PATH = path.join(ASSETS, 'cursor-zh-assistant-icon.ico');
const PNG_PATH = path.join(ASSETS, 'cursor-zh-assistant-icon.png');
const SIZES = [16, 24, 32, 48, 64, 128, 256];

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);

  const directory = Buffer.alloc(16 * entries.length);
  let offset = header.length + directory.length;

  entries.forEach((entry, index) => {
    const base = index * 16;
    // 256 在 ICO 目录项里用 0 表示
    directory.writeUInt8(entry.size >= 256 ? 0 : entry.size, base);
    directory.writeUInt8(entry.size >= 256 ? 0 : entry.size, base + 1);
    directory.writeUInt8(0, base + 2); // 调色板数
    directory.writeUInt8(0, base + 3); // 保留
    directory.writeUInt16LE(1, base + 4); // 色彩平面
    directory.writeUInt16LE(32, base + 6); // 位深
    directory.writeUInt32LE(entry.data.length, base + 8);
    directory.writeUInt32LE(offset, base + 12);
    offset += entry.data.length;
  });

  return Buffer.concat([header, directory, ...entries.map((entry) => entry.data)]);
}

app.whenReady().then(() => {
  const source = process.argv[2];
  if (!source) {
    console.error('用法: node scripts/build-icon.js <源图.png> [--png]');
    app.exit(1);
    return;
  }

  const sourcePath = path.resolve(source);
  if (!fs.existsSync(sourcePath)) {
    console.error(`找不到源图: ${sourcePath}`);
    app.exit(1);
    return;
  }

  const image = nativeImage.createFromPath(sourcePath);
  if (image.isEmpty()) {
    console.error(`无法读取图片: ${sourcePath}`);
    app.exit(1);
    return;
  }

  const { width, height } = image.getSize();
  if (width !== height) {
    console.error(`源图必须是正方形，当前为 ${width}x${height}`);
    app.exit(1);
    return;
  }
  if (width < 256) {
    console.error(`源图边长至少 256px，当前为 ${width}px`);
    app.exit(1);
    return;
  }

  const entries = SIZES.map((size) => ({
    size,
    data: image.resize({ width: size, height: size, quality: 'best' }).toPNG()
  }));

  fs.writeFileSync(ICO_PATH, buildIco(entries));
  console.log(`已生成 ${ICO_PATH}`);
  console.log(`尺寸: ${SIZES.join(', ')}（源图 ${width}x${height}）`);

  if (process.argv.includes('--png')) {
    fs.writeFileSync(PNG_PATH, image.resize({ width: 512, height: 512, quality: 'best' }).toPNG());
    console.log(`已更新 ${PNG_PATH}（512x512）`);
  }

  app.exit(0);
});
