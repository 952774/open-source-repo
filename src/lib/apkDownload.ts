/**
 * 应用内下载管理器：任务队列 + 进度 + 安装。
 *
 * - 串行下载（一次一个），其余排队，避免多线程抢带宽与写坏文件
 * - 每个任务有独立状态，供「下载」页展示历史与进度
 * - 多镜像自动重试、SHA-256 校验、安装权限引导
 * - Web 预览环境降级为 window.open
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
  addListener(event: 'downloadProgress', cb: (d: { percent: number; received: number; total: number }) => void): Promise<{ remove: () => void }>;
}

export type TaskStatus = 'queued' | 'downloading' | 'needPermission' | 'installing' | 'done' | 'error' | 'cancelled';

export interface DownloadTask {
  id: string;
  appId: string;
  appName: string;
  iconUrl: string;
  fileName: string;
  url: string;
  version: string;
  expectedSha256?: string;   // 仅 ToolArk 自身升级有
  status: TaskStatus;
  percent: number;      // -1 表示未知
  received: number;
  total: number;
  path?: string;
  error?: string;
  createdAt: number;
}

type Listener = (tasks: DownloadTask[]) => void;

/**
 * 下载镜像前缀（空串代表直连 GitHub）。
 * 2026-12 实测：gh-proxy.com / ghfast.top 可用；ghproxy.net 等其余镜像均已失效。
 */
const MIRRORS = ['https://gh-proxy.com/', 'https://ghfast.top/', ''];

function mirrorVariants(rawUrl: string): string[] {
  let origin = rawUrl;
  for (const m of MIRRORS) {
    if (m && rawUrl.startsWith(m)) { origin = rawUrl.slice(m.length); break; }
  }
  return MIRRORS.map(m => m + origin);
}

class DownloadManager {
  private plugin: DownloadPluginType | null = null;
  private listeners = new Set<Listener>();
  private tasks: DownloadTask[] = [];
  private running = false;
  private currentTaskId: string | null = null;
  private seq = 0;

  constructor() {
    this.tasks = this.loadHistory();
  }

  private loadHistory(): DownloadTask[] {
    try {
      const raw = localStorage.getItem('toolark-downloads');
      const arr = raw ? JSON.parse(raw) as DownloadTask[] : [];
      // 上次未完成的任务标记为中断
      return arr.map(t =>
        (t.status === 'downloading' || t.status === 'queued' || t.status === 'installing')
          ? { ...t, status: 'error' as TaskStatus, error: '应用重启，下载中断' }
          : t,
      ).slice(0, 30);
    } catch { return []; }
  }

  private saveHistory() {
    try {
      const keep = this.tasks
        .filter(t => t.status === 'done' || t.status === 'error' || t.status === 'cancelled')
        .slice(0, 30);
      localStorage.setItem('toolark-downloads', JSON.stringify(keep));
    } catch { /* 忽略 */ }
  }

  subscribe(cb: Listener): () => void {
    this.listeners.add(cb);
    cb(this.tasks.map(t => ({ ...t })));
    return () => this.listeners.delete(cb);
  }

  private emit() {
    const snapshot = this.tasks.map(t => ({ ...t }));
    this.listeners.forEach(cb => cb(snapshot));
  }

  private patch(id: string, patch: Partial<DownloadTask>) {
    const t = this.tasks.find(x => x.id === id);
    if (t) { Object.assign(t, patch); this.emit(); }
  }

  getTask(id: string) { return this.tasks.find(t => t.id === id); }
  getActive() { return this.tasks.filter(t => t.status === 'downloading' || t.status === 'queued' || t.status === 'installing'); }
  getTaskByApp(appId: string) { return this.tasks.find(t => t.appId === appId && (t.status === 'downloading' || t.status === 'queued' || t.status === 'installing')); }

  private async ensurePlugin(): Promise<DownloadPluginType> {
    if (!this.plugin) {
      this.plugin = registerPlugin<DownloadPluginType>('ToolarkDownload');
      await this.plugin.addListener('downloadProgress', d => {
        if (this.currentTaskId) this.patch(this.currentTaskId, { percent: d.percent, received: d.received, total: d.total });
      });
    }
    return this.plugin;
  }

  /** 加入下载队列，返回任务 id（Web 环境返回空串） */
  enqueue(opts: {
    appId: string;
    appName: string;
    iconUrl?: string;
    url: string;
    fileName: string;
    version?: string;
    expectedSha256?: string;
  }): string {
    if (!Capacitor.isNativePlatform()) {
      window.open(opts.url, '_blank', 'noopener,noreferrer');
      return '';
    }
    const id = `dl-${Date.now()}-${++this.seq}`;
    const task: DownloadTask = {
      id,
      appId: opts.appId,
      appName: opts.appName,
      iconUrl: opts.iconUrl || '',
      url: opts.url,
      fileName: opts.fileName,
      version: opts.version || '',
      expectedSha256: opts.expectedSha256,
      status: 'queued',
      percent: 0,
      received: 0,
      total: 0,
      createdAt: Date.now(),
    };
    this.tasks = [task, ...this.tasks];
    this.emit();
    void this.pump(id);
    return id;
  }

  /** 串行执行队列 */
  private async pump(preferId?: string) {
    if (this.running) return;
    const next = (preferId && this.tasks.find(t => t.id === preferId && t.status === 'queued'))
      || this.tasks.find(t => t.status === 'queued');
    if (!next) { this.running = false; return; }
    this.running = true;
    this.currentTaskId = next.id;
    try {
      await this.doDownload(next);
    } finally {
      this.running = false;
      this.currentTaskId = null;
      this.saveHistory();
      void this.pump();
    }
  }

  private async doDownload(task: DownloadTask) {
    const id = task.id;
    const expectedSha256 = task.expectedSha256;
    const plugin = await this.ensurePlugin();
    const candidates = mirrorVariants(task.url);
    let lastErr = '';

    for (const target of candidates) {
      this.patch(id, { status: 'downloading', percent: 0, received: 0, total: 0, error: undefined });
      try {
        const res = await plugin.download({ url: target, fileName: task.fileName });

        if (expectedSha256) {
          const { sha256 } = await plugin.sha256({ path: res.path });
          if (sha256.toLowerCase() !== expectedSha256.toLowerCase()) {
            try { await plugin.removeFile({ path: res.path }); } catch { /* 忽略 */ }
            this.patch(id, { status: 'error', error: '文件校验失败，可能被篡改，已阻止安装' });
            return;
          }
        }

        // Android 8+ 需用户授权「安装未知应用」
        const { canInstall } = await plugin.canInstall();
        if (!canInstall) {
          this.patch(id, { status: 'needPermission', percent: 100, path: res.path });
          return;
        }
        this.patch(id, { status: 'installing', percent: 100, path: res.path });
        await plugin.install({ path: res.path });
        this.patch(id, { status: 'done', path: res.path });
        return;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
        if (lastErr === '已取消') {
          this.patch(id, { status: 'cancelled' });
          return;
        }
        // 换下一个镜像
      }
    }
    this.patch(id, { status: 'error', error: `下载失败（已尝试 ${candidates.length} 个镜像）：${lastErr}` });
  }

  async cancel(id: string) {
    if (this.currentTaskId === id && this.plugin) {
      try { await this.plugin.cancel(); } catch { /* 忽略 */ }
    } else {
      this.patch(id, { status: 'cancelled' });
    }
  }

  /** 权限授权后继续安装；未授权则跳设置页 */
  async installNow(id: string) {
    const task = this.getTask(id);
    if (!task?.path || !this.plugin) return;
    try {
      const { canInstall } = await this.plugin.canInstall();
      if (!canInstall) { await this.plugin.openInstallSettings(); return; }
      this.patch(id, { status: 'installing' });
      await this.plugin.install({ path: task.path });
      this.patch(id, { status: 'done' });
    } catch (e) {
      this.patch(id, { status: 'error', error: e instanceof Error ? e.message : String(e) });
    }
  }

  retry(id: string) {
    const t = this.getTask(id);
    if (!t) return;
    this.patch(id, { status: 'queued', percent: 0, received: 0, total: 0, error: undefined });
    void this.pump();
  }

  remove(id: string) {
    this.tasks = this.tasks.filter(t => t.id !== id);
    this.emit();
    this.saveHistory();
  }

  clearFinished() {
    this.tasks = this.tasks.filter(t =>
      t.status === 'downloading' || t.status === 'queued' || t.status === 'installing');
    this.emit();
    this.saveHistory();
  }
}

export const downloads = new DownloadManager();

/** 格式化字节数 */
export function fmtSize(n: number): string {
  if (n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
