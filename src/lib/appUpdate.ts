/**
 * 检查收录应用是否有新版本。
 * 数据源：GitHub API /repos/{owner}/{repo}/releases/latest（真实数据，不编造）。
 * 比对本地 apps-raw.json 记录的 pushedAt 与远端 latest release 发布时间。
 *
 * 重要：匿名 GitHub API 限额 60 次/小时，所以这里只抽查前 CHECK_LIMIT 款，
 * UI 文案必须如实写"抽查 N 款"，不能说"检查全部"。
 * 错误结果不进缓存，避免限流后 30 分钟内一直显示假结果。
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
  rateLimited?: boolean; // 命中 API 限流
}

export interface UpdateCheckSummary {
  results: AppUpdateResult[];
  checked: number;       // 实际检查数量
  newer: number;
  errors: number;
  rateLimited: boolean;
}

/** 匿名 API 限额下最多抽查的应用数 */
export const CHECK_LIMIT = 30;

const CACHE_KEY = 'toolark-app-update-cache';
const CACHE_TTL = 1000 * 60 * 30; // 30 分钟

/**
 * 批量检查应用更新（带缓存，只缓存成功结果）。
 */
export async function checkAppUpdates(
  apps: AppItem[],
  token = '',
  onProgress?: (done: number, total: number) => void,
): Promise<UpdateCheckSummary> {
  const cached = readCache();
  const results: AppUpdateResult[] = [];
  let done = 0;

  for (const app of apps) {
    const key = app.fullName.toLowerCase();
    const hit = cached && cached.time > Date.now() - CACHE_TTL ? cached.data[key] : null;
    if (hit) {
      results.push(hit);
    } else {
      const raw = Object.values(rawJson as Record<string, RawApp[]>)
        .flat().find(r => r.fullName === app.fullName);
      results.push(await checkOne(app.fullName, raw?.pushedAt || app.lastUpdate, token));
    }
    done++;
    onProgress?.(done, apps.length);
    await new Promise(r => setTimeout(r, 80)); // 温和请求
  }

  // 只缓存成功结果，错误不缓存
  writeCache(results.filter(r => !r.error));

  return {
    results,
    checked: results.length,
    newer: results.filter(r => r.newer).length,
    errors: results.filter(r => r.error).length,
    rateLimited: results.some(r => r.rateLimited),
  };
}

/** 检查单个应用（详情/设置页复用） */
export async function checkOne(
  fullName: string, localPushedAt: string, token = '',
): Promise<AppUpdateResult> {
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
      return { fullName, hasRelease: false, newer: false }; // 无 release 不算错
    }
    if (res.status === 403 || res.headers.get('X-RateLimit-Remaining') === '0') {
      return { fullName, hasRelease: false, newer: false, error: 'API 限流', rateLimited: true };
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
