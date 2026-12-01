/**
 * 应用内下载并安装 APK。
 * 原生端：ToolarkDownload 插件（HttpURLConnection + FileProvider 安装 + SHA-256）
 * Web 预览环境：降级为 window.open，不阻塞开发调试。
 *
 * 健壮性：
 *  - 并发保护：下载/安装中拒绝新的下载请求
 *  - 多镜像：直连 + 多个 gh-proxy 镜像，逐个重试
 *  - 哈希校验：传入 expectedSha256 时校验，不匹配拒绝安装
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

interface DownloadPluginType {
  download(o: { url: string; fileName: string }): Promise<{ path: string; size: number }>;
  cancel(): Promise<{ cancelled: boolean }>;
  install(o: { path: string }): Promise<{ opened: boolean }>;
  canInstall(): Promise<{ canInstall: boolean }>;
  openInstallSettings(): Promise<void>;
  sha256(o: { path: string }): Promise<{ sha256: string }>;
  removeFile(o: { path: string }): Promise<void>;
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

/**
 * 下载镜像前缀（空串代表直连 GitHub）。
 * 2026-12-01 实测：gh-proxy.com / ghfast.top 可用；ghproxy.net、ghproxy.cc、
 * hub.gitmirror.com、ghp.ci 均已失效，不要加回来。
 */
const MIRRORS = ['https://gh-proxy.com/', 'https://ghfast.top/', ''];

/** 把原始 GitHub URL 展开成多镜像候选 */
function mirrorVariants(rawUrl: string): string[] {
  // 已经是镜像 URL：剥掉已知前缀拿回原始地址
  let origin = rawUrl;
  for (const m of MIRRORS) {
    if (m && rawUrl.startsWith(m)) { origin = rawUrl.slice(m.length); break; }
  }
  return MIRRORS.map(m => m + origin);
}

class ApkDownloadManager {
  private plugin: DownloadPluginType | null = null;
  private listeners = new Set<Listener>();
  private state: DownloadState = { phase: 'idle', name: '', percent: 0, received: 0, total: 0 };
  private progressHandle: { remove: () => void } | null = null;
  private busy = false;

  subscribe(cb: Listener): () => void {
    this.listeners.add(cb);
    cb(this.state);
    return () => this.listeners.delete(cb);
  }

  private emit(patch: Partial<DownloadState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(cb => cb(this.state));
  }

  private async ensurePlugin(): Promise<DownloadPluginType> {
    if (!this.plugin) {
      this.plugin = registerPlugin<DownloadPluginType>('ToolarkDownload');
      this.progressHandle = await this.plugin.addListener('downloadProgress', data => {
        this.emit({ percent: data.percent, received: data.received, total: data.total });
      });
    }
    return this.plugin;
  }

  /**
   * 下载并安装。
   * @param url 原始 GitHub 下载地址（或已带镜像前缀）
   * @param fileName 保存文件名
   * @param expectedSha256 可选，校验下载文件哈希
   */
  async download(url: string, fileName: string, expectedSha256?: string): Promise<boolean> {
    // Web 预览降级：浏览器无法静默安装 APK
    if (!Capacitor.isNativePlatform()) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    }
    // 并发保护：下载/安装进行中，忽略重复点击
    if (this.busy || this.state.phase === 'downloading' || this.state.phase === 'installing') {
      return false;
    }
    this.busy = true;
    try {
      const plugin = await this.ensurePlugin();
      const candidates = mirrorVariants(url);
      let lastErr = '';

      for (let i = 0; i < candidates.length; i++) {
        const target = candidates[i];
        this.emit({
          phase: 'downloading', name: fileName, percent: 0, received: 0, total: 0, error: undefined,
        });
        try {
          const res = await plugin.download({ url: target, fileName });

          // 哈希校验（仅当调用方提供期望值）
          if (expectedSha256) {
            const { sha256 } = await plugin.sha256({ path: res.path });
            if (sha256.toLowerCase() !== expectedSha256.toLowerCase()) {
              try { await plugin.removeFile({ path: res.path }); } catch { /* 忽略 */ }
              this.emit({ phase: 'error', error: '文件校验失败，可能被篡改，已阻止安装' });
              return false;
            }
          }

          // Android 8+ 需要用户授权"安装未知应用"
          const { canInstall } = await plugin.canInstall();
          if (!canInstall) {
            this.emit({ phase: 'needPermission', percent: 100, path: res.path });
            return false;
          }
          this.emit({ phase: 'installing', percent: 100 });
          await plugin.install({ path: res.path });
          this.emit({ phase: 'done' });
          return true;
        } catch (e) {
          lastErr = e instanceof Error ? e.message : String(e);
          if (lastErr === '已取消') {
            this.emit({ phase: 'idle' });
            return false;
          }
          // 换下一个镜像重试
        }
      }
      this.emit({ phase: 'error', error: `下载失败（已尝试 ${candidates.length} 个镜像）：${lastErr}` });
      return false;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.emit({ phase: msg === '已取消' ? 'idle' : 'error', error: msg });
      return false;
    } finally {
      this.busy = false;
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
