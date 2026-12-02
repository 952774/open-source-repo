/**
 * 全局错误收集：JS 异常、Promise 未捕获、手动上报。
 * 存本地环形缓冲（最多 60 条），设置页可查看与复制，便于真机排障。
 */
const KEY = 'toolark-error-log';
const MAX = 60;

export interface ErrEntry {
  time: string;
  type: string;
  message: string;
  stack?: string;
  ua?: string;
}

function read(): ErrEntry[] {
  try {
    const s = localStorage.getItem(KEY);
    return s ? JSON.parse(s) as ErrEntry[] : [];
  } catch { return []; }
}

function write(list: ErrEntry[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* 忽略 */ }
}

export function logError(type: string, err: unknown) {
  const e = err as { message?: string; stack?: string } | string;
  const entry: ErrEntry = {
    time: new Date().toISOString().replace('T', ' ').slice(0, 19),
    type,
    message: typeof e === 'string' ? e : (e?.message || String(e)),
    stack: typeof e === 'object' ? (e?.stack || '').slice(0, 1200) : '',
    ua: navigator.userAgent.slice(0, 120),
  };
  write([entry, ...read()]);
  // 同步打到控制台，便于 adb logcat
  console.error(`[${type}]`, err);
}

export function getErrorLog(): ErrEntry[] {
  return read();
}

export function clearErrorLog() {
  try { localStorage.removeItem(KEY); } catch { /* 忽略 */ }
}

let installed = false;

/** 安装全局监听（幂等） */
export function installErrorHandlers() {
  if (installed) return;
  installed = true;

  window.addEventListener('error', ev => {
    // 资源加载失败（img/script）也走这里，单独标注
    if (ev.target && ev.target !== window) {
      const el = ev.target as HTMLElement;
      if (el.tagName === 'IMG') return; // 图片加载失败太常见，不记
      logError('resource', `${el.tagName} 加载失败: ${(el as HTMLImageElement).src || ''}`);
      return;
    }
    logError('js', ev.error || ev.message);
  }, true);

  window.addEventListener('unhandledrejection', ev => {
    logError('promise', ev.reason);
  });
}
