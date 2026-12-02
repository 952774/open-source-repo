import { useEffect, useState } from 'react';
import { downloads, fmtSize, type DownloadTask } from '../lib/apkDownload';

/**
 * 底部迷你下载条：有进行中任务时浮在 tabbar 上方，
 * 显示当前任务进度，点击进入下载管理页。
 */
export default function DownloadMiniBar({ onOpen }: { onOpen: () => void }) {
  const [tasks, setTasks] = useState<DownloadTask[]>([]);
  useEffect(() => downloads.subscribe(setTasks), []);

  const active = tasks.filter(t => t.status === 'downloading' || t.status === 'queued' || t.status === 'installing');
  if (!active.length) return null;

  const cur = active.find(t => t.status === 'downloading') || active[0];
  const pct = cur.percent < 0 ? 0 : cur.percent;
  const more = active.length - 1;

  return (
    <button className="mini-dl" onClick={onOpen}>
      <div className="mini-dl-icon">
        {cur.iconUrl ? <img src={cur.iconUrl} alt="" /> : <span>⬇️</span>}
      </div>
      <div className="mini-dl-main">
        <div className="mini-dl-top">
          <span className="mini-dl-name">{cur.appName}</span>
          <span className="mini-dl-pct">
            {cur.status === 'installing' ? '安装中' : cur.status === 'queued' ? '排队中' : `${pct}%`}
            {more > 0 ? ` · 另 ${more} 个` : ''}
          </span>
        </div>
        <div className="mini-dl-bar">
          <div style={{ width: cur.status === 'installing' || cur.status === 'queued' ? '100%' : `${pct}%` }} />
        </div>
        <div className="mini-dl-sub">
          {fmtSize(cur.received)}{cur.total > 0 ? ` / ${fmtSize(cur.total)}` : ''}
        </div>
      </div>
    </button>
  );
}
