import { useEffect, useState } from 'react';
import type { AppItem } from '../data/apps';
import { checkInstalledUpdates, clearUpdateCache, type AppUpdate } from '../lib/appUpdates';

/** 更新页：只检查已安装应用，列出可更新项 */
export default function UpdatesPage({
  installedApps,
  onOpen,
  onUpdate,
  onToast,
}: {
  installedApps: AppItem[];
  onOpen: (a: AppItem) => void;
  onUpdate: (a: AppItem) => void;
  onToast: (msg: string) => void;
}) {
  const [updates, setUpdates] = useState<AppUpdate[]>([]);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);

  const run = async (force = false) => {
    if (loading) return;
    if (!installedApps.length) { setChecked(true); return; }
    setLoading(true);
    try {
      const list = await checkInstalledUpdates(installedApps, force);
      setUpdates(list);
      setChecked(true);
      if (force) onToast(list.length ? `发现 ${list.length} 款可更新` : '已是最新版本');
    } finally {
      setLoading(false);
    }
  };

  // 首次进入自动检查（走缓存）
  useEffect(() => {
    if (installedApps.length) void run(false);
    else setChecked(true);
  }, [installedApps.length]);

  const byId = new Map(installedApps.map(a => [a.id, a]));

  return (
    <div className="page scroll">
      <div className="page-head">
        <h1 className="page-title">更新</h1>
        <button
          className="head-action"
          onClick={() => { clearUpdateCache(); void run(true); }}
          disabled={loading}
        >{loading ? '检查中…' : '刷新'}</button>
      </div>

      {installedApps.length === 0 && (
        <div className="empty">
          <div className="empty-glyph">📦</div>
          <div className="empty-title">还没检测到已安装的应用</div>
          <div className="empty-sub">在应用详情页下载安装后，这里会显示可用的更新</div>
        </div>
      )}

      {installedApps.length > 0 && loading && updates.length === 0 && (
        <div className="empty"><div className="empty-glyph">🔄</div><div className="empty-title">正在检查更新…</div></div>
      )}

      {checked && installedApps.length > 0 && !loading && updates.length === 0 && (
        <div className="empty">
          <div className="empty-glyph">✅</div>
          <div className="empty-title">全部是最新版本</div>
          <div className="empty-sub">已检查 {installedApps.length} 款已安装应用</div>
        </div>
      )}

      {updates.length > 0 && (
        <div className="section">
          <div className="section-head">
            <span className="section-title">可更新</span>
            <span className="section-action">{updates.length} 款</span>
          </div>
          <div className="up-list">
            {updates.map(u => {
              const app = byId.get(u.appId);
              if (!app) return null;
              return (
                <div key={u.appId} className="up-row">
                  <button className="up-icon" onClick={() => onOpen(app)}>
                    {app.iconUrl ? <img src={app.iconUrl} alt="" loading="lazy" /> : <span>{app.icon}</span>}
                  </button>
                  <div className="up-main" onClick={() => onOpen(app)}>
                    <div className="up-name">{app.name}</div>
                    <div className="up-ver">
                      {u.currentVersion ? `v${u.currentVersion} → v${u.latestVersion}` : `最新 v${u.latestVersion}`}
                      {u.publishedAt ? ` · ${u.publishedAt}` : ''}
                    </div>
                  </div>
                  <button className="up-btn" onClick={() => onUpdate(app)}>更新</button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {installedApps.length > 0 && (
        <div className="section" style={{ marginTop: 20 }}>
          <div className="section-head">
            <span className="section-title">已安装</span>
            <span className="section-action">{installedApps.length} 款</span>
          </div>
          <div className="up-list">
            {installedApps.map(app => (
              <div key={app.id} className="up-row" onClick={() => onOpen(app)}>
                <div className="up-icon">
                  {app.iconUrl ? <img src={app.iconUrl} alt="" loading="lazy" /> : <span>{app.icon}</span>}
                </div>
                <div className="up-main">
                  <div className="up-name">{app.name}</div>
                  <div className="up-ver">{app.nameEn}</div>
                </div>
                <span className="up-badge">已安装</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
