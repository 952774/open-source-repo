/**
 * 解析应用的最优下载地址：
 *  - 查 GitHub latest release 的 assets，优先找 .apk 直链
 *  - 找不到 APK 就回退到 Releases 页（让用户自己选）
 *  - 匿名 API 限额 60/h，结果缓存 30 分钟
 */
import type { AppItem } from '../data/apps';

const CACHE_KEY = 'toolark-download-cache';
const CACHE_TTL = 1000 * 60 * 30;

type Cached = { time: number; data: Record<string, string> };

export async function resolveDownloadUrl(app: AppItem): Promise<string> {
  const fallback = `${app.repo}/releases`;
  try {
    const cached = readCache();
    if (cached && cached.time > Date.now() - CACHE_TTL && cached.data[app.fullName]) {
      return cached.data[app.fullName];
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`https://api.github.com/repos/${app.fullName}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'toolark-android' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return fallback;

    const rel = await res.json() as { assets?: { name: string; browser_download_url: string }[] };
    const apks = (rel.assets || []).filter(a => /\.apk$/i.test(a.name));
    if (!apks.length) {
      // 无 APK asset，缓存 Releases 页结果避免反复请求
      writeCache(app.fullName, fallback);
      return fallback;
    }
    // 优先级：universal/arm64 > 带版本号正式包 > 排除 debug/test > 第一个
    const formal = apks.filter(a => !/debug|test|unsigned/i.test(a.name));
    const pick = formal.find(a => /universal|arm64/i.test(a.name))
      || formal.find(a => /\d/.test(a.name))
      || formal[0]
      || apks[0];
    // 国内直连 github release 慢，走 gh-proxy 镜像（仅代理下载，不改变 APK 内容）
    const url = 'https://gh-proxy.com/' + pick.browser_download_url;
    writeCache(app.fullName, url);
    return url;
  } catch {
    return fallback;
  }
}

function readCache(): Cached | null {
  try {
    const s = localStorage.getItem(CACHE_KEY);
    return s ? JSON.parse(s) as Cached : null;
  } catch { return null; }
}

function writeCache(fullName: string, url: string) {
  try {
    const c = readCache() || { time: Date.now(), data: {} };
    c.data[fullName] = url;
    localStorage.setItem(CACHE_KEY, JSON.stringify(c));
  } catch { /* 忽略 */ }
}
