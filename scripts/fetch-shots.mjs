/**
 * 从各开源 Android App 的 GitHub README 提取真实界面截图。
 * 过滤徽章 / logo / 赞助图等非界面图片，输出 shots-raw.json。
 * 复用桌面端 ToolArk scripts/fetch_shots.py 的过滤规则。
 */
import fs from 'node:fs';
import path from 'node:path';

const TOKEN = fs.readFileSync('E:/AI/2026-11-24-14-10-00/toolark/.github-token', 'utf8').trim();
const RAW = path.resolve('src/data/apps-raw.json');
const OUT = path.resolve('src/data/shots-raw.json');
const MAX_SHOTS = 3;

const BAD_WORDS = [
  'badge', 'shield', 'shields.io', 'travis', 'appveyor', 'codecov', 'coverage', 'license',
  'build-status', 'actions/workflow', 'star-history', 'contributors', 'awesome', 'logo',
  'icon', 'favicon', 'banner', 'sponsor', 'donate', 'paypal', 'opencollective',
  'github-readme-stats', 'wakatime', 'visitor', 'counter', 'hits', 'discord.com/api',
  'discordapp.com/api', 'discord.gg', 'avatars.githubusercontent.com', 'kiwiirc.com/buttons',
  'embed.png', 'embed.svg', 'liberapay', 'buymeacoffee', 'ko-fi', 'patreon', 'matrix.to', 'gitter.im',
  'izzyondroid', 'get-it-on', 'header.webp', 'header.png', 'header.jpg', 'avatars2.githubusercontent',
];

const IMG_MD = /!\[[^\]]*\]\(\s*([^)\s]+)/g;
const IMG_HTML = /<img[^>]+src=["']([^"']+)["']/gi;

function looksBad(url) {
  const low = url.toLowerCase();
  if (BAD_WORDS.some(w => low.includes(w))) return true;
  if (/[\\'"<>`{}]/.test(url)) return true;
  if (low.split('?')[0].endsWith('.svg')) return true;
  // webp 常见于 header 横幅；只保留明确带截图语义的
  if (low.split('?')[0].endsWith('.webp') && !/screen|preview|shot|screenshot/.test(low)) return true;
  return false;
}

function resolve(url, owner, repo, branch) {
  let u = url.trim();
  if (u.startsWith('//')) u = 'https:' + u;
  if (u.startsWith('http://')) u = 'https://' + u.slice(7);
  if (u.startsWith('https://')) return u;
  if (u.startsWith('data:')) return null;
  u = u.replace(/^\.\//, '').replace(/^\//, '');
  if (!u) return null;
  return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${u}`;
}

function pickShots(md, owner, repo, branch) {
  const candidates = [];
  for (const m of md.matchAll(IMG_MD)) candidates.push(m[1]);
  for (const m of md.matchAll(IMG_HTML)) candidates.push(m[1]);
  const shots = [];
  const screenShots = [];
  for (const raw of candidates) {
    if (looksBad(raw)) continue;
    const abs = resolve(raw, owner, repo, branch);
    if (!abs || shots.includes(abs) || screenShots.includes(abs)) continue;
    // 路径含 screen/shot/screenshot 的优先（真机截图），其余作为兜底
    if (/screen|shot|screenshot|preview/i.test(abs)) screenShots.push(abs);
    else shots.push(abs);
  }
  return [...screenShots, ...shots].slice(0, MAX_SHOTS);
}

async function get(url, raw = false) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'toolark-android-shots',
        Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
        Authorization: `Bearer ${TOKEN}`,
      },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) return { data: null, status: res.status };
    return { data: raw ? await res.text() : await res.json(), status: 200 };
  } catch {
    return { data: null, status: 0 };
  }
}

const raw = JSON.parse(fs.readFileSync(RAW, 'utf8'));
const repos = [...new Set(Object.values(raw).flat().map(a => a.fullName))];
console.log(`共 ${repos.length} 个唯一仓库`);

const result = {};
let withShots = 0, totalShots = 0;

for (let i = 0; i < repos.length; i++) {
  const full = repos[i];
  const [owner, repo] = full.split('/');
  const { data: meta, status } = await get(`https://api.github.com/repos/${full}`);
  if (status !== 200) { result[full] = []; continue; }
  const branch = meta.default_branch || 'main';
  let shots = [];
  for (const name of ['README.md', 'readme.md', 'README.MD', 'Readme.md', 'README.rst', 'README']) {
    const { data: text, status: st } = await get(
      `https://raw.githubusercontent.com/${full}/${branch}/${name}`, true
    );
    if (st === 200 && typeof text === 'string') {
      shots = pickShots(text, owner, repo, branch);
      break;
    }
  }
  result[full] = shots;
  if (shots.length) { withShots++; totalShots += shots.length; }
  if ((i + 1) % 20 === 0) console.log(`  ${i + 1}/${repos.length} · 有截图 ${withShots}`);
  await new Promise(r => setTimeout(r, 80));
}

// 国内网络直连 raw.githubusercontent.com 不通，统一走 gh-proxy 镜像
const MIRROR = 'https://gh-proxy.com/';
for (const [repo, urls] of Object.entries(result)) {
  result[repo] = urls.map(u =>
    u.startsWith('https://raw.githubusercontent.com/') || u.startsWith('https://user-images.githubusercontent.com/')
      ? MIRROR + u
      : u
  );
}

fs.writeFileSync(OUT, JSON.stringify(result, null, 2), 'utf8');
console.log(`DONE 有截图 ${withShots}/${repos.length} 张数 ${totalShots}`);
