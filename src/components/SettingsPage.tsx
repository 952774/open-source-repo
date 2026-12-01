import { useEffect, useMemo, useState } from 'react';
import { APPS, CATEGORIES } from '../data/apps';
import { checkAppUpdates, clearUpdateCache, CHECK_LIMIT, type AppUpdateResult, type UpdateCheckSummary } from '../lib/appUpdate';
import { CURRENT_VERSION, checkUpdate } from '../lib/updater';
import { apkDownload } from '../lib/apkDownload';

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
  const [summary, setSummary] = useState<UpdateCheckSummary | null>(null);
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
      const s = await checkAppUpdates(unique.slice(0, CHECK_LIMIT), '', (done, total) => setProgress(Math.round(done / total * 100)));
      setResults(s.results);
      setSummary(s);
      // 如实反馈：有新版本 / 全部失败 / 部分失败 / 干净
      if (s.checked === 0) {
        onToast('没有可检查的应用');
      } else if (s.rateLimited && s.errors === s.checked) {
        onToast(`GitHub API 限流（抽查 ${s.checked} 款全部失败），请稍后再试`);
      } else if (s.newer > 0) {
        onToast(`抽查 ${s.checked} 款，发现 ${s.newer} 款有新版本${s.errors ? `，${s.errors} 款检查失败` : ''}`);
      } else if (s.errors > 0) {
        onToast(`抽查 ${s.checked} 款：${s.errors} 款失败，其余暂无新版本`);
      } else {
        onToast(`已抽查 ${s.checked} 款，暂无新版本`);
      }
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
      onToast(`发现新版本 ${info.version}，正在下载…`);
      apkDownload.download(info.apk.url, info.apk.name, info.apk.sha256);
    } else {
      onToast('当前已是最新版本');
    }
  };

  const clearCache = () => {
    clearUpdateCache();
    setResults(null);
    setSummary(null);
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
          <span className="settings-label">{checking ? `检查中 ${progress}%` : `抽查 ${CHECK_LIMIT} 款应用更新`}</span>
          {newerCount > 0 && <span className="settings-badge">{newerCount} 个更新</span>}
          <span className="settings-chevron">›</span>
        </button>
        {results && (
          <div className="settings-result">
            {summary
              ? `抽查 ${summary.checked}/${unique.length} 款 · ${releaseCount} 款有 Release · ${summary.newer} 款可更新${summary.errors ? ` · ${summary.errors} 款失败${summary.rateLimited ? '（API 限流）' : ''}` : ''}`
              : `缓存 ${results.length} 款结果 · ${releaseCount} 款有 Release · ${newerCount} 款可更新`}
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
          <span className="settings-value">{unique.length} 款 · {CATEGORIES.length} 类</span>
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
