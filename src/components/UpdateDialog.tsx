import { useEffect, useState } from 'react';
import { checkUpdate, dismissVersion, isDismissed, CURRENT_VERSION, type UpdateInfo } from '../lib/updater';
import { downloads } from '../lib/apkDownload';

/** 把纯文本更新说明按空行切成段落，保留 ▍小节标题 */
function parseNotes(notes: string): string[] {
  return notes
    .split(/\n\s*\n/)
    .map(s => s.trim())
    .filter(Boolean);
}

/** iOS 风格更新提示：半透明背景 + 弹簧弹出 + 毛玻璃卡片 + 分段更新内容 */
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

  const upgrade = () => {
    if (!info) return;
    close();
    // 进下载队列；清单里有 SHA-256，安装前校验防篡改
    downloads.enqueue({
      appId: 'self',
      appName: '工具方舟',
      url: info.apk.url,
      fileName: info.apk.name,
      version: info.version,
      expectedSha256: info.apk.sha256,
    });
  };

  if (!info) return null;
  const paragraphs = parseNotes(info.notes);

  return (
    <div className={`update-mask ${visible ? 'show' : ''}`} onClick={close}>
      <div className="update-card" onClick={e => e.stopPropagation()}>
        <div className="update-glyph">✨</div>
        <div className="update-title">发现新版本</div>
        <div className="update-version">ToolArk {CURRENT_VERSION} → {info.version}</div>
        <div className="update-notes">
          {paragraphs.map((p, i) => (
            <p key={i} className={p.startsWith('▍') ? 'note-section' : ''}>{p}</p>
          ))}
        </div>
        <button className="update-btn" onClick={upgrade}>立即升级</button>
        <button className="update-btn ghost" onClick={close}>稍后再说</button>
      </div>
    </div>
  );
}
