/**
 * 已安装检测：通过原生插件 ToolarkApps 查询 PackageManager。
 * 只对数据里明确给出 Android 包名的应用有效（从 homepage 的 F-Droid 链接提取），
 * 其余不猜包名，返回空集合——这是诚实做法。
 * Web 环境（浏览器预览）降级为空集合，不报错。
 */
import type { AppItem } from '../data/apps';

export async function detectInstalled(apps: AppItem[]): Promise<Set<string>> {
  const withPkg = apps.filter(a => a.packageName);
  if (!withPkg.length) return new Set();

  try {
    const cap = await import('@capacitor/core');
    if (!cap.Capacitor.isNativePlatform()) return new Set();
    const { registerPlugin } = cap;
    type AppsPlugin = { filterInstalled(o: { packageNames: string[] }): Promise<{ installed: string[] }> };
    const Plugin = registerPlugin<AppsPlugin>('ToolarkApps');
    const names = withPkg.map(a => a.packageName);
    const res = await Plugin.filterInstalled({ packageNames: names });
    return new Set(res.installed || []);
  } catch {
    return new Set();
  }
}
