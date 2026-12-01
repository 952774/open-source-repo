/**
 * 应用内下载并安装 APK。
 * 原生端：ToolarkDownload 插件（HttpURLConnection + FileProvider 安装）
 * Web 预览环境：降级为 window.open，不阻塞开发调试。
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

interface DownloadPluginType {
  download(o: { url: string; fileName: string }): Promise<{ path: string; size: number }>;
  cancel(): Promise<{ cancelled: boolean }>;
  install(o: { path: string }): Promise<{ opened: boolean }>;
  canInstall(): Promise<{ canInstall: boolean }>;
  openInstallSettings(): Promise<void>;
  addListener(event: 'downloadProgress', cb: (data: { percent: number; received: number; total: number }) => void): Promise<{ remove: () => void }>;
}

export interface DownloadState {
  phase: 'idle' | 'downloading' | 'needPermission' | 'installing' | 'done' | 'error';
  name: string;
  percent: number;   // -1 表示未知
  received: number;
  total: number;
  path?: string;     // 下载完成后本地路径（权限授权后继续安装）
  error?: string;
}

type Listener = (state: DownloadState) => void;

class ApkDownloadManager {
  private plugin: DownloadPluginType | null = null;
  private listeners = new Set<Listener>();
  private state: DownloadState = { phase: 'idle', name: '', percent: 0, received: 0, total: 0 };
  private progressHandle: { remove: () => void } | null = null;

  subscribe(cb: Listener): () => void {
    this.listeners.add(cb);
    cb(this.state);
    return () => this.listeners.delete(cb);
  }

  private emit(patch: Partial<DownloadState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(cb => cb(this.state));
  }

  async download(url: string, fileName: string): Promise<boolean> {
    // Web 预览降级：打开链接（浏览器无法静默安装 APK）
    if (!Capacitor.isNativePlatform()) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    }
    try {
      if (!this.plugin) {
        this.plugin = registerPlugin<DownloadPluginType>('ToolarkDownload');
        this.progressHandle = await this.plugin.addListener('downloadProgress', data => {
          this.emit({ percent: data.percent, received: data.received, total: data.total });
        });
      }
      this.emit({ phase: 'downloading', name: fileName, percent: 0, received: 0, total: 0, error: undefined });
      const res = await this.plugin.download({ url, fileName });
      // Android 8+ 需要用户授权"安装未知应用"，否则下载完也装不上
      const { canInstall } = await this.plugin.canInstall();
      if (!canInstall) {
        this.emit({ phase: 'needPermission', percent: 100, path: res.path });
        return false;
      }
      this.emit({ phase: 'installing', percent: 100 });
      await this.plugin.install({ path: res.path });
      this.emit({ phase: 'done' });
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.emit({ phase: msg === '已取消' ? 'idle' : 'error', error: msg });
      return false;
    }
  }

  async cancel() {
    if (!this.plugin) return;
    try { await this.plugin.cancel(); } catch { /* 忽略 */ }
    this.emit({ phase: 'idle' });
  }

  /** 跳转系统设置授权"安装未知应用"，用户返回后继续安装 */
  async grantAndInstall() {
    if (!this.plugin) return;
    try { await this.plugin.openInstallSettings(); } catch { /* 忽略 */ }
  }

  /** 用户从设置返回后主动重试安装（用已下载的文件，不重新下载） */
  async retryInstall() {
    if (!this.plugin || !this.state.path) return;
    try {
      this.emit({ phase: 'installing' });
      await this.plugin.install({ path: this.state.path });
      this.emit({ phase: 'done' });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.emit({ phase: 'error', error: msg });
    }
  }

  /** 关闭浮层（错误/完成态） */
  dismiss() {
    this.emit({ phase: 'idle' });
  }
}

export const apkDownload = new ApkDownloadManager();

/** 格式化字节数 */
export function fmtSize(n: number): string {
  if (n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
