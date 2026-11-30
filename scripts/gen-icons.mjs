/** 用桌面端 ToolArk 品牌图标生成 Android 各密度 mipmap 图标 */
import sharp from 'sharp';
import path from 'node:path';

const SRC = 'E:/AI/2026-11-24-14-10-00/toolark/app-icon.png';
const RES = path.resolve('android/app/src/main/res');

// Android 图标尺寸：mdp i48 / hdpi72 / xhdpi96 / xxhdpi144 / xxxhdpi192
const sizes = {
  mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192,
};

for (const [density, size] of Object.entries(sizes)) {
  const dir = path.join(RES, `mipmap-${density}`);
  // 方形图标（自适应图标前景用）
  await sharp(SRC).resize(size, size).png().toFile(path.join(dir, 'ic_launcher.png'));
  // 圆形图标
  await sharp(SRC)
    .resize(size, size)
    .composite([{
      input: Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${size/2}" fill="white"/></svg>`),
      blend: 'dest-in',
    }])
    .png()
    .toFile(path.join(dir, 'ic_launcher_round.png'));
  console.log(`✓ ${density} ${size}px`);
}
console.log('DONE');
