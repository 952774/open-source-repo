import { useEffect, useMemo, useState } from 'react';
import { APPS, CATEGORIES } from '../data/apps';
import { clearUpdateCache } from '../lib/appUpdate';
import { clearUpdateCache as clearAppUpdatesCache } from '../lib/appUpdates';
import { CURRENT_VERSION, checkUpdate } from '../lib/updater';
import { downloads } from '../lib/apkDownload';
import { getErrorLog, clearErrorLog, type ErrEntry } from '../lib/errorLog';

export type ThemeMode = 'system' | 'light' | 'dark';

interface Props {
  themeMode: ThemeMode;
  onThemeMode: (m: ThemeMode) => void;
  onOpenUrl: (url: string) => void;
  onToast: (msg: string) => void;
  onGoUpdates: () => void;
  onGoDownloads: () => void;
}

/** iOS 设置页风格：分组列表 + 玻璃卡片 */
export default function SettingsPage({ themeMode, onThemeMode, onOpenUrl, onToast, onGoUpdates, onGoDownloads }: Props) {
  const [errOpen, setErrOpen] = useState(false);
  const [errList, setErrList] = useState<ErrEntry[]>([]);
  const [selfChecking, setSelfChecking] = useState(false);

  const unique = useMemo(() => {
    const seen = new Set<string>();
    return APPS.filter(a => { if (seen.has(a.fullName)) return false; seen.add(a.fullName); return true; });
  }, []);

  const runSelfUpdate = async () => {
    if (selfChecking) return;
    setSelfChecking(true);
    const info = await checkUpdate();
    setSelfChecking(false);
    if (info) {
      onToast(`发现新版本 ${info.version}，正在下载…`);
      downloads.enqueue({
        appId: 'self', appName: '工具方舟', url: info.apk.url,
        fileName: info.apk.name, version: info.version, expectedSha256: info.apk.sha256,
      });
    } else {
      onToast('当前已是最新版本');
    }
  };

  const clearCache = () => {
    clearUpdateCache();       // 旧的全量抽查缓存
    clearAppUpdatesCache();   // 已安装应用更新缓存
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
        <button className="settings-row" onClick={onGoUpdates}>
          <span className="settings-ic" style={{ background: '#34c759' }}>🔄</span>
          <span className="settings-label">已安装应用更新</span>
          <span className="settings-chevron">›</span>
        </button>
      </div>

      {/* 数据 */}
      <div className="settings-section-title">数据</div>
      <div className="settings-group glass-card">
        <button className="settings-row" onClick={onGoDownloads}>
          <span className="settings-ic" style={{ background: '#007aff' }}>⬇️</span>
          <span className="settings-label">下载记录</span>
          <span className="settings-chevron">›</span>
        </button>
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
        <button className="settings-row" onClick={() => { setErrList(getErrorLog()); setErrOpen(v => !v); }}>
          <span className="settings-ic" style={{ background: '#ff3b30' }}>🐞</span>
          <span className="settings-label">错误日志</span>
          <span className="settings-value">{errList.length || getErrorLog().length} 条</span>
          <span className="settings-chevron">{errOpen ? '⌄' : '›'}</span>
        </button>
        {errOpen && (
          <div className="err-panel">
            {errList.length === 0 && <div className="err-empty">没有错误记录，一切正常</div>}
            {errList.map((e, i) => (
              <div key={i} className="err-item">
                <div className="err-head"><span>{e.type}</span><span>{e.time}</span></div>
                <div className="err-msg">{e.message}</div>
                {e.stack && <div className="err-stack">{e.stack}</div>}
              </div>
            ))}
            {errList.length > 0 && (
              <div className="err-actions">
                <button onClick={() => {
                  const text = errList.map(e => `[${e.time}] ${e.type}\n${e.message}\n${e.stack || ''}`).join('\n\n');
                  navigator.clipboard?.writeText(text).then(() => onToast('已复制到剪贴板')).catch(() => onToast('复制失败'));
                }}>复制全部</button>
                <button onClick={() => { clearErrorLog(); setErrList([]); onToast('已清空'); }}>清空</button>
              </div>
            )}
          </div>
        )}
        <div className="settings-about">
          所有应用均来自 GitHub 开源仓库，版权归各自作者所有。<br />
          点击「获取」在应用内下载并调起系统安装界面，不静默安装。
        </div>
      </div>
    </div>
  );
}
