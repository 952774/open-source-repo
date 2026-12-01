import { useEffect, useState } from 'react';
import { apkDownload, fmtSize, type DownloadState } from '../lib/apkDownload';

/** 应用内下载进度浮层：iOS 风格玻璃卡片 */
export default function DownloadSheet() {
  const [state, setState] = useState<DownloadState>({ phase: 'idle', name: '', percent: 0, received: 0, total: 0 });

  useEffect(() => apkDownload.subscribe(setState), []);

  if (state.phase === 'idle') return null;

  const isErr = state.phase === 'error';
  const isDone = state.phase === 'done';
  const isInstalling = state.phase === 'installing';
  const needPerm = state.phase === 'needPermission';
  const pct = state.percent < 0 ? 0 : state.percent;

  return (
    <div className="download-mask">
      <div className="download-sheet glass-card">
        <div className="download-icon">{isErr ? '⚠️' : needPerm ? '🔐' : isDone ? '✅' : isInstalling ? '📦' : '⬇️'}</div>
        <div className="download-title">
          {isErr ? '下载失败' : needPerm ? '需要安装权限' : isDone ? '已开始安装' : isInstalling ? '准备安装…' : '正在下载'}
        </div>
        <div className="download-name">{state.name}</div>

        {!isErr && !isDone && (
          <>
            <div className="download-bar"><div style={{ width: `${pct}%` }} /></div>
            <div className="download-meta">
              <span>{state.percent < 0 ? '计算中…' : `${pct}%`}</span>
              <span>{fmtSize(state.received)}{state.total > 0 ? ` / ${fmtSize(state.total)}` : ''}</span>
            </div>
          </>
        )}
        {isErr && <div className="download-error">{state.error}</div>}
        {isDone && <div className="download-meta">请在系统安装界面完成安装</div>}
        {needPerm && <div className="download-error">请在系统设置中允许本应用安装未知应用，返回后点击「继续安装」</div>}

        {needPerm && (
          <>
            <button className="download-cancel" style={{ color: 'var(--ios-green)', background: 'rgba(48,209,88,.1)' }}
              onClick={() => apkDownload.grantAndInstall()}>去授权</button>
            <button className="download-cancel" style={{ marginTop: 8 }} onClick={() => apkDownload.retryInstall()}>继续安装</button>
          </>
        )}
        {!isInstalling && !isDone && !needPerm && (
          <button className="download-cancel" onClick={() => {
            if (isErr) apkDownload.dismiss();
            else apkDownload.cancel();
          }}>{isErr ? '知道了' : '取消下载'}</button>
        )}
      </div>
    </div>
  );
}
