/**
 * 已安装检测。
 *
 * 三条通路，逐层提升命中率：
 *  1. 包名精确匹配——只有少数应用有 F-Droid 链接，能拿到包名（准确但覆盖低）
 *  2. 显示名匹配——原生返回系统已装应用的 label，和清单里的中英文名归一化比对
 *  3. 本地记录——通过本应用下载安装过的，回前台确认后记为已安装
 *
 * 返回值为命中的 AppItem.id 集合。
 */
import type { AppItem } from '../data/apps';

const LOCAL_KEY = 'toolark-installed-local';

type NativeApps = { getInstalledApps(): Promise<{ apps: { packageName: string; label: string }[] }> };
type PkgPlugin = { filterInstalled(o: { packageNames: string[] }): Promise<{ installed: string[] }> };

/** 名称归一化：小写、去空格/标点/括号内容，便于跨语言比对 */
export function normName(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '')   // 去掉括号里的副标题
    .replace(/[^a-z0-9\u4e00-\u9fa5]/g, '') // 只留字母数字与汉字
    .trim();
}

function readLocal(): Set<string> {
  try {
    const s = localStorage.getItem(LOCAL_KEY);
    return new Set<string>(s ? JSON.parse(s) : []);
  } catch { return new Set<string>(); }
}

/** 记录"通过本应用装了某款"，用于下次启动时直接标记 */
export function rememberInstalled(appId: string) {
  const set = readLocal();
  set.add(appId);
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify([...set])); } catch { /* 忽略 */ }
}

export async function detectInstalled(apps: AppItem[]): Promise<Set<string>> {
  const result = new Set<string>(readLocal());
  try {
    const cap = await import('@capacitor/core');
    if (!cap.Capacitor.isNativePlatform()) return result;
    const { registerPlugin } = cap;

    // 1) 包名精确匹配（最准确）
    const withPkg = apps.filter(a => a.packageName);
    if (withPkg.length) {
      const P = registerPlugin<PkgPlugin>('ToolarkApps');
      const res = await P.filterInstalled({ packageNames: withPkg.map(a => a.packageName) });
      const hitPkgs = new Set(res.installed || []);
      for (const a of withPkg) if (hitPkgs.has(a.packageName)) result.add(a.id);
    }

    // 2) 显示名匹配（大幅提升覆盖率）
    const N = registerPlugin<NativeApps>('ToolarkApps');
    const { apps: nativeApps } = await N.getInstalledApps();
    if (nativeApps?.length) {
      // 系统里已装应用的归一化名称集合
      const nativeNames = new Set<string>();
      for (const na of nativeApps) {
        const n = normName(na.label);
        if (n.length >= 2) nativeNames.add(n);
      }
      for (const a of apps) {
        if (result.has(a.id)) continue;
        // 中文名、英文名任一命中即认为已安装
        const candidates = [normName(a.name), normName(a.nameEn)].filter(n => n.length >= 3);
        if (candidates.some(n => nativeNames.has(n))) result.add(a.id);
      }
    }
  } catch { /* 原生不可用则用本地记录 */ }
  return result;
}
