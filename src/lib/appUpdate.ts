/**
 * 检查收录应用是否有新版本。
 * 数据源：GitHub API /repos/{owner}/{repo}/releases/latest（真实数据，不编造）。
 * 比对本地 apps-raw.json 记录的 pushedAt 与远端 latest release 发布时间。
 */
import rawJson from '../data/apps-raw.json';
import type { AppItem } from '../data/apps';

interface RawApp { fullName: string; pushedAt: string }

export interface AppUpdateResult {
  fullName: string;
  hasRelease: boolean;
  latestTag?: string;
  latestDate?: string;
  releaseUrl?: string;
  newer: boolean;       // 远端 release 比本地记录的 pushedAt 更新
  error?: string;
}

const CACHE_KEY = 'toolark-app-update-cache';
const CACHE_TTL = 1000 * 60 * 30; // 30 分钟

/**
 * 批量检查应用更新（带缓存）。
 * onProgress 回调用于设置页展示进度。
 */
export async function checkAppUpdates(
  apps: AppItem[],
  token = '',
  onProgress?: (done: number, total: number) => void,
): Promise<AppUpdateResult[]> {
  const cached = readCache();
  const results: AppUpdateResult[] = [];
  let done = 0;

  for (const app of apps) {
    const key = app.fullName.toLowerCase();
    if (cached && cached.time > Date.now() - CACHE_TTL && cached.data[key]) {
      results.push(cached.data[key]);
    } else {
      const raw = (rawJson as Record<string, RawApp[]>)
        ? Object.values(rawJson as Record<string, RawApp[]>).flat().find(r => r.fullName === app.fullName)
        : undefined;
      results.push(await checkOne(app.fullName, raw?.pushedAt || app.lastUpdate, token));
    }
    done++;
    onProgress?.(done, apps.length);
    await new Promise(r => setTimeout(r, 80)); // 温和请求，避免触发限流
  }

  writeCache(results);
  return results;
}

async function checkOne(fullName: string, localPushedAt: string, token: string): Promise<AppUpdateResult> {
  const headers: Record<string, string> = {
    'User-Agent': 'toolark-android',
    Accept: 'application/vnd.github+json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`https://api.github.com/repos/${fullName}/releases/latest`, {
      headers, signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.status === 404) {
      return { fullName, hasRelease: false, newer: false }; // 没有 release 不算错
    }
    if (res.status === 403) {
      return { fullName, hasRelease: false, newer: false, error: 'API 限流' };
    }
    if (!res.ok) {
      return { fullName, hasRelease: false, newer: false, error: `HTTP ${res.status}` };
    }

    const rel = await res.json() as {
      tag_name: string; published_at: string; html_url: string;
    };
    const latestDate = (rel.published_at || '').slice(0, 10);
    return {
      fullName,
      hasRelease: true,
      latestTag: rel.tag_name,
      latestDate,
      releaseUrl: rel.html_url,
      newer: !!latestDate && !!localPushedAt && latestDate > localPushedAt,
    };
  } catch {
    return { fullName, hasRelease: false, newer: false, error: '网络错误' };
  }
}

type Cache = { time: number; data: Record<string, AppUpdateResult> };

function readCache(): Cache | null {
  try {
    const s = localStorage.getItem(CACHE_KEY);
    if (!s) return null;
    return JSON.parse(s) as Cache;
  } catch { return null; }
}

function writeCache(results: AppUpdateResult[]) {
  try {
    const data: Record<string, AppUpdateResult> = {};
    results.forEach(r => { data[r.fullName.toLowerCase()] = r; });
    localStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), data } as Cache));
  } catch { /* 存储满时忽略 */ }
}

export function clearUpdateCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch { /* 忽略 */ }
}
