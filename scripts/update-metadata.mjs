/**
 * 刷新 apps-raw.json 的动态字段（stars / pushedAt / license / language）。
 * 只改数值，不动 id / name / category 等结构，避免破坏人工映射与排序。
 *
 * 用法：node scripts/update-metadata.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'src/data/apps-raw.json');
const TOKEN_FILE = 'E:/AI/2026-11-24-14-10-00/toolark/.github-token';

const token = fs.existsSync(TOKEN_FILE) ? fs.readFileSync(TOKEN_FILE, 'utf-8').trim() : '';
const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'toolark-meta' };
if (token) headers.Authorization = `Bearer ${token}`;

const raw = JSON.parse(fs.readFileSync(DATA, 'utf-8'));
const repos = [...new Set(Object.values(raw).flat().map(a => a.fullName))];

const meta = {};
let changed = 0;

for (let i = 0; i < repos.length; i++) {
  const full = repos[i];
  try {
    const res = await fetch(`https://api.github.com/repos/${full}`, { headers });
    if (!res.ok) { console.log(`  ! ${full} HTTP ${res.status}`); continue; }
    const j = await res.json();
    meta[full] = {
      stars: j.stargazers_count ?? 0,
      pushedAt: (j.pushed_at || '').slice(0, 10),
      license: j.license?.spdx_id && j.license.spdx_id !== 'NOASSERTION'
        ? j.license.spdx_id : '见仓库',
      language: j.language || 'Other',
    };
  } catch (e) {
    console.log(`  ! ${full}: ${e.message}`);
  }
  if ((i + 1) % 15 === 0) console.log(`  ${i + 1}/${repos.length}`);
  await new Promise(r => setTimeout(r, 100));
}

// 应用回写
for (const items of Object.values(raw)) {
  for (const a of items) {
    const m = meta[a.fullName];
    if (!m) continue;
    if (a.stars !== m.stars || a.pushedAt !== m.pushedAt) changed++;
    a.stars = m.stars;
    a.pushedAt = m.pushedAt;
    a.license = m.license;
    a.language = m.language;
  }
}

fs.writeFileSync(DATA, JSON.stringify(raw, null, 2) + '\n');
console.log(`\n更新完成：${Object.keys(meta).length}/${repos.length} 个仓库，${changed} 条记录有变化`);
