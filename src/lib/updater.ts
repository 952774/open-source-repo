/**
 * 应用内更新检查：拉取 GitHub Release 上的 latest-android.json，比对版本号。
 * 与桌面端 Tauri updater 对应，但安卓端只提示 + 跳转 Release 页下载，不静默安装。
 *
 * 清单地址：https://gh-proxy.com/https://github.com/<repo>/releases/latest/download/latest-android.json
 */
import pkg from '../../package.json';

export interface UpdateInfo {
  version: string;
  notes: string;
  pub_date: string;
  platform: string;
  apk: { name: string; size: number; sha256: string; url: string };
}

const MANIFEST_URLS = [
  // 本地清单优先：打包时若 public/ 放了 latest-android.json 会命中；
  // 发布版没有该文件会 404 自动跳到远端，不影响线上更新检查。
  './latest-android.json',
  'https://gh-proxy.com/https://github.com/952774/open-source-repo/releases/latest/download/latest-android.json',
  'https://github.com/952774/open-source-repo/releases/latest/download/latest-android.json',
];

export const CURRENT_VERSION: string = (pkg as { version?: string }).version ?? '0.0.0';

/** 版本号比较：x.y.z 逐段数字比较，非数字段按 0 处理 */
export function compareVersion(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split('.').map(s => parseInt(s, 10) || 0);
  const pb = b.replace(/^v/, '').split('.').map(s => parseInt(s, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** 拉取更新清单，失败时静默返回 null（不该因为检查更新影响正常使用） */
export async function checkUpdate(): Promise<UpdateInfo | null> {
  for (const url of MANIFEST_URLS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json() as UpdateInfo;
      if (!data?.version || !data?.apk?.url) continue;
      return compareVersion(data.version, CURRENT_VERSION) > 0 ? data : null;
    } catch {
      // 换下一个地址
    }
  }
  return null;
}

/** 本次会话忽略该版本更新 */
export function dismissVersion(version: string) {
  sessionStorage.setItem('toolark-update-dismissed', version);
}

export function isDismissed(version: string): boolean {
  return sessionStorage.getItem('toolark-update-dismissed') === version;
}
