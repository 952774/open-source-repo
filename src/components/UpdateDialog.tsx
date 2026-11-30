import { useEffect, useState } from 'react';
import { checkUpdate, dismissVersion, isDismissed, CURRENT_VERSION, type UpdateInfo } from '../lib/updater';

/** iOS 风格更新提示：半透明背景 + 弹簧弹出 + 毛玻璃卡片 */
export default function UpdateDialog({ onOpenUrl }: { onOpenUrl: (url: string) => void }) {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let alive = true;
    // 延迟 1.2s 检查，避免抢占首屏渲染
    const timer = setTimeout(async () => {
      const found = await checkUpdate();
      if (alive && found && !isDismissed(found.version)) {
        setInfo(found);
        requestAnimationFrame(() => setVisible(true));
      }
    }, 1200);
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const close = () => {
    setVisible(false);
    if (info) dismissVersion(info.version);
    setTimeout(() => setInfo(null), 280);
  };

  if (!info) return null;

  return (
    <div className={`update-mask ${visible ? 'show' : ''}`} onClick={close}>
      <div className="update-card" onClick={e => e.stopPropagation()}>
        <div className="update-glyph">✨</div>
        <div className="update-title">发现新版本</div>
        <div className="update-version">ToolArk {CURRENT_VERSION} → {info.version}</div>
        <div className="update-notes">{info.notes}</div>
        <button className="update-btn" onClick={() => { onOpenUrl(info.apk.url); close(); }}>
          前往下载
        </button>
        <button className="update-btn ghost" onClick={close}>稍后再说</button>
      </div>
    </div>
  );
}
