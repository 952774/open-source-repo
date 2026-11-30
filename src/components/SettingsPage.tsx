import { useEffect, useMemo, useState } from 'react';
import { APPS, CATEGORIES } from '../data/apps';
import { checkAppUpdates, clearUpdateCache, type AppUpdateResult } from '../lib/appUpdate';
import { CURRENT_VERSION, checkUpdate } from '../lib/updater';

export type ThemeMode = 'system' | 'light' | 'dark';

interface Props {
  themeMode: ThemeMode;
  onThemeMode: (m: ThemeMode) => void;
  onOpenUrl: (url: string) => void;
  onToast: (msg: string) => void;
}

/** iOS 设置页风格：分组列表 + 玻璃卡片 */
export default function SettingsPage({ themeMode, onThemeMode, onOpenUrl, onToast }: Props) {
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<AppUpdateResult[] | null>(null);
  const [selfChecking, setSelfChecking] = useState(false);

  const unique = useMemo(() => {
    const seen = new Set<string>();
    return APPS.filter(a => { if (seen.has(a.fullName)) return false; seen.add(a.fullName); return true; });
  }, []);

  const newerCount = results?.filter(r => r.newer).length ?? 0;
  const releaseCount = results?.filter(r => r.hasRelease).length ?? 0;

  useEffect(() => {
    try {
      const s = localStorage.getItem('toolark-app-update-cache');
      if (s) setResults(Object.values((JSON.parse(s) as { data: Record<string, AppUpdateResult> }).data));
    } catch { /* 忽略 */ }
  }, []);

  const runCheck = async () => {
    if (checking) return;
    setChecking(true);
    setProgress(0);
    onToast('正在检查收录应用的新版本…');
    try {
      const r = await checkAppUpdates(unique.slice(0, 30), '', (done, total) => setProgress(Math.round(done / total * 100)));
      setResults(r);
      const n = r.filter(x => x.newer).length;
      onToast(n ? `发现 ${n} 款应用有新版本` : '已检查 30 款应用，暂无新版本');
    } catch {
      onToast('检查失败，请稍后重试');
    } finally {
      setChecking(false);
    }
  };

  const runSelfUpdate = async () => {
    if (selfChecking) return;
    setSelfChecking(true);
    const info = await checkUpdate();
    setSelfChecking(false);
    if (info) {
      onToast(`发现新版本 ${info.version}`);
      onOpenUrl(info.apk.url);
    } else {
      onToast('当前已是最新版本');
    }
  };

  const clearCache = () => {
    clearUpdateCache();
    setResults(null);
    onToast('缓存已清除');
  };

  const themeOptions: { id: ThemeMode; label: string; icon: string }[] = [
    { id: 'system', label: '跟随系统', icon: '📱' },
    { id: 'light', label: '浅色', icon: '☀️' },
    { id: 'dark', label: '深色', icon: '🌙' },
  ];

  return (
    <div className="page scroll settings-page">
      <div className="settings-hero">
        <div className="settings-hero-icon">🐕</div>
        <div>
          <div className="settings-hero-title">设置</div>
          <div className="settings-hero-sub">ToolArk · 工具方舟</div>
        </div>
      </div>

      {/* 外观 */}
      <div className="settings-section-title">外观</div>
      <div className="settings-group glass-card segment-group">
        <div className="settings-segment">
          {themeOptions.map(o => (
            <button key={o.id}
              className={`segment-item ${themeMode === o.id ? 'active' : ''}`}
              onClick={() => { onThemeMode(o.id); onToast(`已切换：${o.label}`); }}>
              <span>{o.icon}</span>{o.label}
            </button>
          ))}
        </div>
      </div>

      {/* 更新 */}
      <div className="settings-section-title">更新</div>
      <div className="settings-group glass-card">
        <button className="settings-row" onClick={runSelfUpdate} disabled={selfChecking}>
          <span className="settings-ic" style={{ background: '#007aff' }}>⬆️</span>
          <span className="settings-label">{selfChecking ? '检查中…' : '检查 ToolArk 版本'}</span>
          <span className="settings-value">v{CURRENT_VERSION}</span>
          <span className="settings-chevron">›</span>
        </button>
        <button className="settings-row" onClick={runCheck} disabled={checking}>
          <span className="settings-ic" style={{ background: '#34c759' }}>🔄</span>
          <span className="settings-label">{checking ? `检查中 ${progress}%` : '检查收录应用更新'}</span>
          {newerCount > 0 && <span className="settings-badge">{newerCount} 个更新</span>}
          <span className="settings-chevron">›</span>
        </button>
        {results && (
          <div className="settings-result">
            已检查 {results.length} 款 · {releaseCount} 款有 Release
            {newerCount > 0 && ` · ${newerCount} 款可更新`}
          </div>
        )}
        {checking && <div className="settings-progress"><div style={{ width: `${progress}%` }} /></div>}
      </div>

      {/* 数据 */}
      <div className="settings-section-title">数据</div>
      <div className="settings-group glass-card">
        <button className="settings-row" onClick={clearCache}>
          <span className="settings-ic" style={{ background: '#ff9500' }}>🧹</span>
          <span className="settings-label">清除检查缓存</span>
          <span className="settings-chevron">›</span>
        </button>
        <div className="settings-row" style={{ cursor: 'default' }}>
          <span className="settings-ic" style={{ background: '#5e5ce6' }}>📦</span>
          <span className="settings-label">应用清单</span>
          <span className="settings-value">{APPS.length} 条 · {CATEGORIES.length} 类</span>
        </div>
      </div>

      {/* 关于 */}
      <div className="settings-section-title">关于</div>
      <div className="settings-group glass-card">
        <button className="settings-row" onClick={() => onOpenUrl('https://github.com/952774/open-source-repo')}>
          <span className="settings-ic" style={{ background: '#3c3c43' }}>⚙️</span>
          <span className="settings-label">开源仓库</span>
          <span className="settings-chevron">›</span>
        </button>
        <div className="settings-row" style={{ cursor: 'default' }}>
          <span className="settings-ic" style={{ background: '#af52de' }}>ℹ️</span>
          <span className="settings-label">版本</span>
          <span className="settings-value">v{CURRENT_VERSION}</span>
        </div>
        <div className="settings-about">
          所有应用均来自 GitHub 开源仓库，版权归各自作者所有。<br />
          点击「获取」跳转至项目页下载安装，本应用不静默安装第三方 APK。
        </div>
      </div>
    </div>
  );
}
