/**
 * 收集 GitHub 上高质量 Android 应用候选（供人工审核分类）。
 * 输出 reports/candidates.json，不直接改 apps-raw.json。
 */
import fs from 'node:fs';

const TOKEN = fs.readFileSync('E:/AI/2026-11-24-14-10-00/toolark/.github-token', 'utf8').trim();
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'toolark-cand',
  Authorization: `Bearer ${TOKEN}`,
};

const QUERIES = [
  // 顶级流行
  'topic:android stars:>3000 archived:false',
  'topic:android-app stars:>1000 archived:false',
  'topic:android-applications stars:>500 archived:false',
  // 应用商店生态
  'topic:f-droid stars:>500 archived:false',
  'topic:material-design android stars:>2000 archived:false',
  // 近期飙升：新仓库高星
  'topic:android created:>2025-01-01 stars:>400 archived:false',
  'topic:android-app created:>2024-06-01 stars:>300 archived:false',
  // 分类补充
  'android launcher stars:>800 archived:false',
  'android music player stars:>800 archived:false',
  'android file manager stars:>500 archived:false',
  'android note app stars:>600 archived:false',
  'android rss reader stars:>400 archived:false',
  'android emulator stars:>1500 archived:false',
  'android vpn stars:>800 archived:false',
  'android password manager stars:>800 archived:false',
  'android gallery stars:>400 archived:false',
  'android camera stars:>500 archived:false',
  'android keyboard stars:>800 archived:false',
  'android browser stars:>1500 archived:false',
  'android podcast stars:>400 archived:false',
];

const seen = new Map();

function isProbablyApp(r) {
  const d = (`${r.name} ${r.description || ''}`).toLowerCase();
  // 排除明显的库 / SDK / 文档 / 资源集合
  const deny = [
    'library', 'sdk', 'framework', 'gradle plugin', 'android studio plugin',
    'awesome ', 'curated list', 'collection of', 'sample app', 'demo app',
    'tutorial', 'boilerplate', 'template', 'cheatsheet', 'interview',
    'jetpack compose library', 'kotlin extensions', 'kils', 'ktx',
  ];
  if (deny.some(k => d.includes(k))) return false;
  // 排除纯文档/资源仓库
  if (/\.github\.io$/.test(r.homepage || '') && !r.has_pages) { /* 允许 */ }
  if ((r.size || 0) < 200) return false; // 太小，多半不是完整应用
  if (!r.topics?.includes('android') && !r.topics?.includes('android-app')
      && !r.topics?.includes('f-droid') && !r.topics?.includes('android-applications')) {
    // 没有 android 主题的，看描述
    if (!/android/i.test(r.description || '')) return false;
  }
  return true;
}

for (const q of QUERIES) {
  try {
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=60`;
    const res = await fetch(url, { headers });
    if (!res.ok) {
      console.log(`  ! ${q} -> HTTP ${res.status}`);
      await new Promise(r => setTimeout(r, 8000));
      continue;
    }
    const j = await res.json();
    let add = 0;
    for (const r of j.items || []) {
      if (seen.has(r.full_name)) continue;
      if (!isProbablyApp(r)) continue;
      seen.set(r.full_name, {
        fullName: r.full_name,
        name: r.name,
        desc: (r.description || '').slice(0, 120),
        stars: r.stargazers_count,
        pushedAt: (r.pushed_at || '').slice(0, 10),
        createdAt: (r.created_at || '').slice(0, 10),
        topics: (r.topics || []).slice(0, 8),
        homepage: r.homepage || '',
        lang: r.language || '',
      });
      add++;
    }
    console.log(`${q}  -> +${add} (累计 ${seen.size})`);
  } catch (e) {
    console.log(`  ! ${q}: ${e.message}`);
  }
  await new Promise(r => setTimeout(r, 6500)); // Search API 限流 10/min（认证）
}

fs.mkdirSync('reports', { recursive: true });
const list = [...seen.values()].sort((a, b) => b.stars - a.stars);
fs.writeFileSync('reports/candidates.json', JSON.stringify(list, null, 2));
console.log(`\n候选总数：${list.length}`);
console.log(`输出：reports/candidates.json`);
