import { useEffect, useState } from 'react';
import { downloads, fmtSize, type DownloadTask } from '../lib/apkDownload';

const STATUS_TEXT: Record<string, string> = {
  queued: '排队中',
  downloading: '下载中',
  needPermission: '待授权安装',
  installing: '正在安装',
  done: '已下载',
  error: '失败',
  cancelled: '已取消',
};

function timeAgo(ts: number): string {
  const d = Date.now() - ts;
  if (d < 60000) return '刚刚';
  if (d < 3600000) return `${Math.floor(d / 60000)} 分钟前`;
  if (d < 86400000) return `${Math.floor(d / 3600000)} 小时前`;
  return `${Math.floor(d / 86400000)} 天前`;
}

function TaskRow({ t }: { t: DownloadTask }) {
  const active = t.status === 'downloading' || t.status === 'queued' || t.status === 'installing';
  const pct = t.percent < 0 ? 0 : t.percent;

  return (
    <div className="dl-row">
      <div className="dl-icon">
        {t.iconUrl ? <img src={t.iconUrl} alt="" loading="lazy" /> : <span>⬇️</span>}
      </div>
      <div className="dl-main">
        <div className="dl-top">
          <span className="dl-name">{t.appName}</span>
          <span className={`dl-status ${t.status}`}>{STATUS_TEXT[t.status] || t.status}</span>
        </div>

        {t.status === 'downloading' && (
          <>
            <div className="dl-bar"><div style={{ width: `${pct}%` }} /></div>
            <div className="dl-meta">
              <span>{t.percent < 0 ? '计算中…' : `${pct}%`}</span>
              <span>{fmtSize(t.received)}{t.total > 0 ? ` / ${fmtSize(t.total)}` : ''}</span>
            </div>
          </>
        )}

        {(t.status === 'queued' || t.status === 'installing') && (
          <div className="dl-meta"><span>{t.status === 'queued' ? '等待前面的任务完成…' : '调起系统安装界面…'}</span></div>
        )}

        {t.status === 'needPermission' && (
          <div className="dl-meta"><span>需允许「安装未知应用」</span></div>
        )}

        {t.status === 'done' && (
          <div className="dl-meta"><span>{t.version ? `v${t.version} · ` : ''}{timeAgo(t.createdAt)}</span></div>
        )}

        {t.status === 'error' && <div className="dl-error">{t.error}</div>}
        {t.status === 'cancelled' && <div className="dl-meta"><span>{timeAgo(t.createdAt)}</span></div>}
      </div>

      <div className="dl-actions">
        {t.status === 'downloading' && (
          <button className="dl-btn" onClick={() => downloads.cancel(t.id)}>取消</button>
        )}
        {t.status === 'queued' && (
          <button className="dl-btn" onClick={() => downloads.cancel(t.id)}>取消</button>
        )}
        {t.status === 'needPermission' && (
          <button className="dl-btn primary" onClick={() => downloads.installNow(t.id)}>安装</button>
        )}
        {(t.status === 'error' || t.status === 'cancelled') && (
          <button className="dl-btn" onClick={() => downloads.retry(t.id)}>重试</button>
        )}
        {t.status === 'done' && t.path && (
          <button className="dl-btn" onClick={() => downloads.installNow(t.id)}>安装</button>
        )}
        {!active && (
          <button className="dl-btn ghost" onClick={() => downloads.remove(t.id)}>删除</button>
        )}
      </div>
    </div>
  );
}

export default function DownloadsPage({ onClose }: { onClose: () => void }) {
  const [tasks, setTasks] = useState<DownloadTask[]>([]);
  useEffect(() => downloads.subscribe(setTasks), []);

  const active = tasks.filter(t => t.status === 'downloading' || t.status === 'queued' || t.status === 'installing' || t.status === 'needPermission');
  const finished = tasks.filter(t => !active.includes(t));

  return (
    <div className="page scroll">
      <div className="page-head">
        <button className="head-back" onClick={onClose} aria-label="返回">‹</button>
        <h1 className="page-title">下载</h1>
        {finished.length > 0 ? (
          <button className="head-action" onClick={() => downloads.clearFinished()}>清空记录</button>
        ) : <span className="head-action" />}
      </div>

      {tasks.length === 0 && (
        <div className="empty">
          <div className="empty-glyph">⬇️</div>
          <div className="empty-title">还没有下载任务</div>
          <div className="empty-sub">在应用详情页点「获取」即可下载</div>
        </div>
      )}

      {active.length > 0 && (
        <div className="section">
          <div className="section-head"><span className="section-title">进行中</span><span className="section-action">{active.length} 个</span></div>
          <div className="dl-list">{active.map(t => <TaskRow key={t.id} t={t} />)}</div>
        </div>
      )}

      {finished.length > 0 && (
        <div className="section" style={{ marginTop: active.length ? 18 : 0 }}>
          <div className="section-head"><span className="section-title">历史记录</span></div>
          <div className="dl-list">{finished.map(t => <TaskRow key={t.id} t={t} />)}</div>
        </div>
      )}
    </div>
  );
}
