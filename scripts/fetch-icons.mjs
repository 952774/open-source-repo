/**
 * 抓取每个应用的真实图标。
 * 策略：查 GitHub 仓库 git tree，按优先级挑图标文件
 *   metadata/<locale>/images/icon.png   （F-Droid 标准，最清楚）
 *   fastlane/metadata/android/<locale>/images/icon.png
 *   ic_launcher-web.png / ic_launcher.png
 *   mipmap-xxxhdpi/ic_launcher.png（Android 资源，兜底）
 *
 * 输出 src/data/icons-raw.json：{ fullName: rawUrl }
 * 用法：node scripts/fetch-icons.mjs [--limit N]
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'src/data/apps-raw.json');
const OUT = path.join(ROOT, 'src/data/icons-raw.json');
const TOKEN_FILE = 'E:/AI/2026-11-24-14-10-00/toolark/.github-token';

const token = fs.existsSync(TOKEN_FILE) ? fs.readFileSync(TOKEN_FILE, 'utf-8').trim() : '';
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? parseInt(process.argv[limitArg + 1], 10) : 0;
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg > 0 ? process.argv[onlyArg + 1].split(',').map(s => s.trim()) : null;

const raw = JSON.parse(fs.readFileSync(DATA, 'utf-8'));
let repos = [...new Set(Object.values(raw).flat().map(a => a.fullName))];
if (only) repos = repos.filter(r => only.includes(r));
if (limit) repos.splice(limit);

// --only 模式：合并已有结果，不丢其他应用
const existing = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf-8')) : {};

const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'toolark-icons' };
if (token) headers.Authorization = `Bearer ${token}`;

/** 图标候选的优先级评分，越小越优先 */
function scoreIconPath(p) {
  const low = p.toLowerCase();
  if (!/\.(png|webp|jpg|jpeg)$/.test(low)) return -1;
  if (low.includes('screenshot') || low.includes('featuregraphic') || low.includes('banner')) return -1;

  // F-Droid / fastlane 标准图标
  if (/metadata\/[^/]+\/images\/icon\.png$/.test(low)) return 1;
  if (/fastlane\/metadata\/android\/[^/]+\/images\/icon\.png$/.test(low)) return 1;
  // 通用 icon.png
  if (/(^|\/)icon\.png$/.test(low)) return 2;
  if (/ic_launcher-web\.png$/.test(low)) return 3;
  // Android 资源（密度越高越好）
  if (/mipmap-xxxhdpi\/ic_launcher(_round)?\.png$/.test(low)) return 4;
  if (/mipmap-xxhdpi\/ic_launcher(_round)?\.png$/.test(low)) return 5;
  if (/mipmap-xhdpi\/ic_launcher(_round)?\.png$/.test(low)) return 6;
  if (/mipmap-hdpi\/ic_launcher(_round)?\.png$/.test(low)) return 7;
  if (/drawable-xxxhdpi\/ic_launcher(_round)?\.png$/.test(low)) return 8;
  if (/mipmap[^/]*\/ic_launcher(_round)?\.(png|webp)$/.test(low)) return 9;
  // 任意位置的 launcher 图标
  if (/(^|\/)ic_launcher(_round|_foreground)?\.(png|webp)$/.test(low)) return 10;
  if (/(^|\/)(app_icon|launcher_icon|logo)\.(png|webp)$/.test(low)) return 11;
  // 名字里带 icon 的图片（弱信号）
  if (/icon.*\.(png|webp)$/.test(low) && !/iconset|iconography|weather-icons/.test(low)) return 12;
  return -1;
}

async function getJson(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function findIcon(fullName) {
  // 先拿默认分支
  const repo = await getJson(`https://api.github.com/repos/${fullName}`);
  const branch = repo.default_branch || 'main';

  // tree 可能被截断，truncated 时用主目录兜底
  const tree = await getJson(
    `https://api.github.com/repos/${fullName}/git/trees/${branch}?recursive=1`,
  );
  const files = (tree.tree || []).filter(n => n.type === 'blob');

  let best = null;
  let bestScore = 999;
  for (const f of files) {
    const s = scoreIconPath(f.path);
    if (s >= 0 && s < bestScore) { bestScore = s; best = f.path; }
  }
  if (!best) return null;

  // 用 raw 直链（前端走镜像加载）
  return `https://raw.githubusercontent.com/${fullName}/${branch}/${best}`;
}

const result = { ...existing };
let ok = 0, miss = 0, fail = 0;

for (let i = 0; i < repos.length; i++) {
  const full = repos[i];
  try {
    const url = await findIcon(full);
    if (url) { result[full] = url; ok++; }
    else { miss++; }
  } catch (e) {
    fail++;
    console.log(`  ! ${full}: ${e.message}`);
  }
  if ((i + 1) % 10 === 0) console.log(`  ${i + 1}/${repos.length}  命中 ${ok} 无图 ${miss} 失败 ${fail}`);
  await new Promise(r => setTimeout(r, 120));
}

fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
console.log(`\n完成：${ok} 个有图标 / ${miss} 个未找到 / ${fail} 个请求失败`);
console.log(`输出：${OUT}`);
