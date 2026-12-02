/**
 * 已安装应用的更新检查。
 *
 * 逻辑：
 *  - 只检查「已安装」的应用（通常十几个），避免 200 款全查把 GitHub 匿名 API 打爆
 *  - 拉每个仓库的 latest release，取其 tag 与本地记录的已安装版本比对
 *  - 本地没记录版本时（用户从别处装的），只报告「有新版本可下」，不做版本比较
 *  - 结果缓存 6 小时，避免反复请求
 */
import type { AppItem } from '../data/apps';
import { compareVersion } from './updater';

const CACHE_KEY = 'toolark-update-check';
const TTL = 1000 * 60 * 60 * 6;
const CONCURRENCY = 4;

export interface AppUpdate {
  appId: string;
  fullName: string;
  latestVersion: string;   // release tag，如 v1.2.3
  currentVersion: string;  // 本地记录，可能为空
  publishedAt: string;
  noteUrl: string;
}

interface Cache {
  time: number;
  data: AppUpdate[];
}

function readCache(): Cache | null {
  try {
    const s = localStorage.getItem(CACHE_KEY);
    return s ? JSON.parse(s) as Cache : null;
  } catch { return null; }
}

function writeCache(data: AppUpdate[]) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), data })); } catch { /* 忽略 */ }
}

/** 已安装版本记录（下载安装时写入，用于精确比较） */
const VER_KEY = 'toolark-installed-versions';

export function recordInstalledVersion(appId: string, version: string) {
  try {
    const raw = localStorage.getItem(VER_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    map[appId] = version;
    localStorage.setItem(VER_KEY, JSON.stringify(map));
  } catch { /* 忽略 */ }
}

export function getInstalledVersion(appId: string): string {
  try {
    const raw = localStorage.getItem(VER_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    return map[appId] || '';
  } catch { return ''; }
}

/** 提取 release tag 里的版本号数字部分 */
function pickVersion(tag: string): string {
  const m = tag.match(/\d+(\.\d+)*/);
  return m ? m[0] : tag;
}

async function fetchLatest(app: AppItem): Promise<AppUpdate | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(`https://api.github.com/repos/${app.fullName}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'toolark-android' },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const rel = await res.json() as { tag_name?: string; published_at?: string; html_url?: string };
    if (!rel.tag_name) return null;
    const latest = pickVersion(rel.tag_name);
    const current = getInstalledVersion(app.id);
    // 有本地版本才做精确比较；没有则视为「可能有新版」，交给用户判断
    if (current && compareVersion(latest, current) <= 0) return null;
    return {
      appId: app.id,
      fullName: app.fullName,
      latestVersion: latest,
      currentVersion: current,
      publishedAt: (rel.published_at || '').slice(0, 10),
      noteUrl: rel.html_url || `${app.repo}/releases`,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** 并发受限的批量检查 */
async function runPool(apps: AppItem[], limit: number): Promise<AppUpdate[]> {
  const out: AppUpdate[] = [];
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, apps.length) }, async () => {
    while (idx < apps.length) {
      const app = apps[idx++];
      const r = await fetchLatest(app);
      if (r) out.push(r);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function checkInstalledUpdates(
  installedApps: AppItem[],
  force = false,
): Promise<AppUpdate[]> {
  if (!force) {
    const c = readCache();
    if (c && Date.now() - c.time < TTL) return c.data;
  }
  if (!installedApps.length) return [];
  const list = await runPool(installedApps, CONCURRENCY);
  list.sort((a, b) => a.fullName.localeCompare(b.fullName));
  writeCache(list);
  return list;
}

export function clearUpdateCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch { /* 忽略 */ }
}
