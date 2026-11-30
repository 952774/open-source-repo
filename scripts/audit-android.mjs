/**
 * 审计 apps-raw.json 里的仓库是否真是 Android App。
 * 判定依据（GitHub API 真实数据，不猜）：
 *  - topics 含 android / android-app / android-library 等
 *  - description 明确 Android
 *  - releases 资产含 .apk
 *  - 仓库根目录存在 AndroidManifest.xml / app/build.gradle
 * 输出审计结果与建议剔除清单。
 */
import fs from 'node:fs';

const TOKEN = fs.readFileSync('E:/AI/2026-11-24-14-10-00/toolark/.github-token', 'utf8').trim();
const raw = JSON.parse(fs.readFileSync('src/data/apps-raw.json', 'utf8'));
const repos = [...new Set(Object.values(raw).flat().map(a => a.fullName))];

async function get(url, raw = false) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'toolark-android-audit',
        Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
        Authorization: `Bearer ${TOKEN}`,
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { data: null, status: res.status };
    return { data: raw ? await res.text() : await res.json(), status: 200 };
  } catch { return { data: null, status: 0 }; }
}

const results = [];
for (const full of repos) {
  const { data: meta } = await get(`https://api.github.com/repos/${full}`);
  const topics = meta?.topics || [];
  const desc = (meta?.description || '').toLowerCase();
  const signals = [];

  if (topics.some(t => /android|kotlin|material-you/.test(t))) signals.push('topics');
  if (/android/.test(desc)) signals.push('desc');

  // releases 里是否有 APK（只查最新 3 个 release 的资产名）
  let hasApk = false;
  const { data: rels } = await get(`https://api.github.com/repos/${full}/releases?per_page=3`);
  if (Array.isArray(rels)) {
    for (const r of rels) {
      if ((r.assets || []).some(a => /\.apk$/i.test(a.name))) { hasApk = true; break; }
    }
  }
  if (hasApk) signals.push('apk-release');

  // 仓库根 AndroidManifest（common path）
  const { data: manifest, status } = await get(`https://raw.githubusercontent.com/${full}/${meta?.default_branch || 'main'}/AndroidManifest.xml`, true);
  if (status === 200 && /<manifest/.test(manifest || '')) signals.push('manifest-root');

  const isApp = hasApk || signals.includes('manifest-root') || (signals.includes('topics') && signals.includes('desc'));
  results.push({
    full,
    isApp,
    signals,
    topics: topics.slice(0, 6),
    lang: meta?.language || '',
    desc: (meta?.description || '').slice(0, 70),
  });
  console.log(`${isApp ? '✓' : '✗'} ${full.padEnd(48)} [${signals.join(',') || '无信号'}] ${(meta?.language || '').slice(0,10)}`);
  await new Promise(r => setTimeout(r, 60));
}

fs.writeFileSync('reports/android-audit.json', JSON.stringify(results, null, 2), 'utf8');
const bad = results.filter(r => !r.isApp);
console.log(`\nDONE 总 ${results.length}，疑似非 Android App ${bad.length}`);
console.log('疑似非 App 清单：');
bad.forEach(r => console.log(`  ${r.full} | ${r.lang} | ${r.desc}`));
