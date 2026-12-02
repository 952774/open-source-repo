import { useEffect, useMemo, useRef, useState } from 'react';
import { APPS, CATEGORIES, HOT_KEYWORDS, appsOf, getCategory, searchApps, uniqueApps, type AppItem, type CategoryId } from './data/apps';
import UpdateDialog from './components/UpdateDialog';
import SettingsPage, { type ThemeMode } from './components/SettingsPage';
import { AppStateContext, useAppState } from './lib/appState';
import { getFavorites, toggleFavorite as toggleFav } from './lib/favorites';
import { detectInstalled } from './lib/installed';
import { resolveDownloadUrl } from './lib/download';
import { downloads } from './lib/apkDownload';
import DownloadsPage from './components/DownloadsPage';
import DownloadMiniBar from './components/DownloadMiniBar';
import UpdatesPage from './components/UpdatesPage';
import { installErrorHandlers } from './lib/errorLog';

type TabId = 'today' | 'apps' | 'updates' | 'search' | 'profile';

/* ---------- 图标（iOS SF Symbols 风格线性图标） ---------- */
type SvgProps = { className?: string; style?: React.CSSProperties };

const Svg = {
  search: (p: SvgProps) => (
    <svg {...p} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" />
    </svg>
  ),
  today: (p: SvgProps) => (
    <svg {...p} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" />
      <rect x="7" y="13" width="4" height="4" rx="1" fill="currentColor" stroke="none" />
    </svg>
  ),
  apps: (p: SvgProps) => (
    <svg {...p} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </svg>
  ),
  profile: (p: SvgProps) => (
    <svg {...p} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
      <circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  ),
  back: (p: SvgProps) => (
    <svg {...p} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  ),
  star: (p: SvgProps) => (
    <svg {...p} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.6 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8L12 2z" />
    </svg>
  ),
  // 更新：圆形箭头
  updates: (p: SvgProps) => (
    <svg {...p} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v5h-5" />
    </svg>
  ),
  // 下载：向下箭头入托盘
  download: (p: SvgProps) => (
    <svg {...p} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M4 21h16" />
    </svg>
  ),
};

/* ---------- 轻提示 ---------- */
function useToast() {
  const [msg, setMsg] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (text: string) => {
    setMsg(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 1900);
  };
  return { msg, show };
}

/* ---------- 触觉反馈（Capacitor Haptics，web 下降级为空） ---------- */
async function haptic() {
  try {
    const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch { /* web 环境忽略 */ }
}

/* ---------- 打开外部链接（Capacitor Browser，web 下 window.open） ---------- */
async function openExternal(url: string) {
  await haptic();
  // APK 下载链接必须走系统浏览器：WebView 内打开无法触发下载
  if (/\.apk($|\?)/i.test(url)) {
    try {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url });
      return;
    } catch { /* web 环境降级 */ }
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  try {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url, presentationStyle: 'popover' });
    return;
  } catch { /* web 环境降级 */ }
  window.open(url, '_blank', 'noopener,noreferrer');
}

/* ---------- 主题：跟随系统 / 浅色 / 深色 三态 ---------- */
function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('toolark-theme-mode') as ThemeMode | null;
    if (saved === 'system' || saved === 'light' || saved === 'dark') return saved;
    return 'system';
  });
  const [systemDark, setSystemDark] = useState(() =>
    window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const theme: 'light' | 'dark' = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('toolark-theme-mode', mode);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#000000' : '#f2f2f7');
  }, [theme, mode]);

  const setThemeMode = (m: ThemeMode) => { haptic(); setMode(m); };
  return { theme, mode, setThemeMode };
}

/* ---------- 图片镜像：raw.githubusercontent 国内不通，统一走 gh-proxy ---------- */
function mirrorImg(url: string): string {
  if (!url) return url;
  if (url.startsWith('https://gh-proxy.com/') || url.startsWith('https://ghfast.top/')) return url;
  if (url.startsWith('https://raw.githubusercontent.com/') || url.startsWith('https://github.com/')) {
    return 'https://gh-proxy.com/' + url;
  }
  return url;
}

/* ---------- 应用图标：真实图标优先，加载失败回退 emoji ---------- */
function AppIcon({ app, size = 'md' }: { app: AppItem; size?: 'sm' | 'md' | 'lg' }) {
  const [failed, setFailed] = useState(false);
  const cls = `app-icon ${size === 'md' ? '' : size}`;
  if (app.iconUrl && !failed) {
    return (
      <div className={`${cls} has-img`} style={{ background: app.color }}>
        <img src={mirrorImg(app.iconUrl)} alt={app.name} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      </div>
    );
  }
  return <div className={cls} style={{ background: app.color }}>{app.icon}</div>;
}

/* ---------- 应用行 ---------- */
function AppRow({ app, rank, onOpen, onGet }: {
  app: AppItem; rank?: number; onOpen: () => void; onGet: () => void;
}) {
  const { favorites, installed } = useAppState();
  const isInstalled = installed.has(app.id);
  const isFav = favorites.includes(app.fullName);
  const badge = isInstalled ? <span className="installed-badge">已安装</span> : isFav ? <span className="fav-badge">★</span> : null;
  if (rank !== undefined) {
    return (
      <button className="rank-row" onClick={onOpen}>
        <span className="rank-num">{rank}</span>
        <AppIcon app={app} size="sm" />
        <div className="app-meta">
          <div className="app-name">{app.name} {badge}</div>
          <div className="app-sub">{app.nameEn} · {app.starsText} stars</div>
        </div>
        <span className="get-btn" onClick={(e) => { e.stopPropagation(); onGet(); }}>{isInstalled ? '打开' : '获取'}</span>
      </button>
    );
  }
  return (
    <div className="app-row" onClick={onOpen} role="button" tabIndex={0}>
      <AppIcon app={app} />
      <div className="app-meta">
        <div className="app-name">{app.name} {badge}</div>
        <div className="app-sub">{app.nameEn}</div>
        <div className="app-stars"><Svg.star className="star-ic" style={{ width: 11, height: 11 }} /> <b>{app.starsText}</b> · {getCategory(app.category).name}</div>
      </div>
      <button className="get-btn" onClick={(e) => { e.stopPropagation(); onGet(); }}>{isInstalled ? '打开' : '获取'}</button>
    </div>
  );
}

/* ---------- 顶部导航 ---------- */
function NavBar({ eyebrow, title, subtitle, onSearch, scrolled }: {
  eyebrow: string; title: string; subtitle?: string; onSearch: () => void; scrolled: boolean;
}) {
  return (
    <div className={`nav-bar ${scrolled ? 'scrolled' : ''}`}>
      <div className="nav-topline">
        <span className="nav-title">{eyebrow}</span>
        <div className="nav-avatar">T</div>
      </div>
      <div className="nav-large-title">{title}</div>
      {subtitle && <div className="nav-subtitle">{subtitle}</div>}
      <button className="search-pill" onClick={onSearch}>
        <Svg.search /> 搜索应用、分类、开发者
      </button>
    </div>
  );
}

/* ---------- 今日页 ---------- */
function TodayPage({ onOpen, onGet, goSearch, goCategory }: {
  onOpen: (a: AppItem) => void; onGet: (a: AppItem) => void; goSearch: () => void; goCategory: (c: CategoryId) => void;
}) {
  const [scrolled, setScrolled] = useState(false);
  const unique = useMemo(() => uniqueApps(), []);
  const featured = useMemo(() => unique.filter(a => a.featured).slice(0, 8), [unique]);
  const ranked = useMemo(() => [...unique].sort((a, b) => b.stars - a.stars).slice(0, 6), [unique]);
  const heroGradients = [
    'linear-gradient(135deg,#0a84ff,#5e5ce6)',
    'linear-gradient(135deg,#ff375f,#ff9f0a)',
    'linear-gradient(135deg,#30d158,#0a84ff)',
    'linear-gradient(135deg,#bf5af2,#ff375f)',
  ];
  return (
    <div className="page scroll" onScroll={(e) => setScrolled((e.target as HTMLElement).scrollTop > 8)}>
      <NavBar eyebrow="TOOLARK · 工具方舟" title="今日" subtitle="为你精选的开源 Android 应用" onSearch={goSearch} scrolled={scrolled} />

      <div className="section">
        <div className="section-head"><span className="section-title">本周精选</span><button className="section-action" onClick={goSearch}>查看全部 ›</button></div>
        <div className="hero-scroll">
          {featured.slice(0, 4).map((app, i) => (
            <button key={app.id} className="hero-card" style={{ background: heroGradients[i % heroGradients.length] }} onClick={() => onOpen(app)}>
              <div>
                <div className="hero-eyebrow">编辑推荐 · {getCategory(app.category).name}</div>
                <div className="hero-name">{app.name}</div>
                <div className="hero-desc">{app.description.slice(0, 54)}{app.description.length > 54 ? '…' : ''}</div>
              </div>
              <span className="hero-badge">⭐ {app.starsText} · 开源免费</span>
              <span className="hero-glyph">{app.icon}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="section-head"><span className="section-title">分类浏览</span></div>
        <div className="cat-scroll">
          {CATEGORIES.map(c => (
            <button key={c.id} className="cat-chip" onClick={() => goCategory(c.id)}>{c.icon} {c.name}</button>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="section-head"><span className="section-title">热门榜</span><button className="section-action" onClick={() => goCategory('dev')}>更多分类 ›</button></div>
        <div className="rank-list">
          {ranked.map((app, i) => <AppRow key={app.id} app={app} rank={i + 1} onOpen={() => onOpen(app)} onGet={() => onGet(app)} />)}
        </div>
      </div>

      <div className="section">
        <div className="section-head"><span className="section-title">新上架</span></div>
        {unique.slice(0, 5).map(app => <AppRow key={app.id} app={app} onOpen={() => onOpen(app)} onGet={() => onGet(app)} />)}
      </div>
    </div>
  );
}

/* ---------- 应用页（分类 + 列表） ---------- */
function AppsPage({ onOpen, onGet, goSearch }: { onOpen: (a: AppItem) => void; onGet: (a: AppItem) => void; goSearch: () => void }) {
  const [scrolled, setScrolled] = useState(false);
  const [cat, setCat] = useState<CategoryId | 'all' | 'fav'>('all');
  const [sort, setSort] = useState<'stars' | 'recent' | 'name'>(() => (localStorage.getItem('toolark-sort') as 'stars' | 'recent' | 'name') || 'stars');
  const { favorites } = useAppState();

  const base = cat === 'all' ? uniqueApps() : cat === 'fav'
    ? uniqueApps().filter(a => favorites.includes(a.fullName))
    : appsOf(cat);

  const list = useMemo(() => {
    const arr = [...base];
    if (sort === 'stars') arr.sort((a, b) => b.stars - a.stars);
    else if (sort === 'recent') arr.sort((a, b) => (b.lastUpdate || '').localeCompare(a.lastUpdate || ''));
    else arr.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    return arr;
  }, [base, sort]);

  const changeSort = (s: 'stars' | 'recent' | 'name') => {
    haptic();
    setSort(s);
    try { localStorage.setItem('toolark-sort', s); } catch { /* 忽略 */ }
  };
  return (
    <div className="page scroll" onScroll={(e) => setScrolled((e.target as HTMLElement).scrollTop > 8)}>
      <NavBar eyebrow="TOOLARK · 工具方舟" title="App" subtitle={`${uniqueApps().length} 款开源 Android 应用`} onSearch={goSearch} scrolled={scrolled} />
      <div className="cat-scroll" style={{ marginTop: 14 }}>
        <button className={`cat-chip ${cat === 'all' ? 'active' : ''}`} onClick={() => setCat('all')}>全部</button>
        <button className={`cat-chip ${cat === 'fav' ? 'active' : ''}`} onClick={() => setCat('fav')}>★ 收藏 {favorites.length ? `(${favorites.length})` : ''}</button>
        {CATEGORIES.map(c => (
          <button key={c.id} className={`cat-chip ${cat === c.id ? 'active' : ''}`} onClick={() => setCat(c.id)}>{c.icon} {c.name}</button>
        ))}
      </div>
      <div className="sort-row">
        {([['stars', '最热'], ['recent', '最近更新'], ['name', '名称']] as const).map(([k, label]) => (
          <button key={k} className={`sort-chip ${sort === k ? 'active' : ''}`} onClick={() => changeSort(k)}>{label}</button>
        ))}
      </div>

      <div className="section" style={{ marginTop: 14 }}>
        <div className="section-head">
          <span className="section-title">{cat === 'all' ? '全部应用' : cat === 'fav' ? '我的收藏' : getCategory(cat).name}</span>
          <span className="section-action">{list.length} 款</span>
        </div>
        {list.length ? list.map(app => <AppRow key={app.id} app={app} onOpen={() => onOpen(app)} onGet={() => onGet(app)} />)
          : <div className="empty"><div className="empty-glyph">★</div><div className="empty-title">还没有收藏</div><div className="empty-sub">在应用详情页点 ☆ 收藏</div></div>}
      </div>
    </div>
  );
}

/* ---------- 搜索页 ---------- */
const HISTORY_KEY = 'toolark-search-history';

function getHistory(): string[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
}

function pushHistory(q: string) {
  const v = q.trim();
  if (v.length < 1) return;
  const list = [v, ...getHistory().filter(x => x !== v)].slice(0, 10);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); } catch { /* 忽略 */ }
}

function SearchPage({ onOpen, onGet }: { onOpen: (a: AppItem) => void; onGet: (a: AppItem) => void }) {
  const [q, setQ] = useState('');
  const [history, setHistory] = useState<string[]>(() => getHistory());
  const results = useMemo(() => searchApps(q).slice(0, 40), [q]);

  // 停止输入 1 秒后记入历史，避免每个字符都写一次
  useEffect(() => {
    if (q.trim().length < 1) return;
    const t = setTimeout(() => { pushHistory(q); setHistory(getHistory()); }, 1000);
    return () => clearTimeout(t);
  }, [q]);

  const clearHistory = () => {
    try { localStorage.removeItem(HISTORY_KEY); } catch { /* 忽略 */ }
    setHistory([]);
  };
  return (
    <div className="page scroll search-page">
      <div className="search-input-wrap">
        <div className="search-field">
          <Svg.search />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="搜索应用、分类、开发者" />
          {q && <button className="search-clear" onClick={() => setQ('')}>取消</button>}
        </div>
      </div>
      {!q ? (
        <>
          {history.length > 0 && (
            <div className="section" style={{ marginTop: 18 }}>
              <div className="section-head">
                <span className="section-title">最近搜索</span>
                <button className="section-action" onClick={clearHistory}>清空</button>
              </div>
              <div className="hot-tags">
                {history.map(h => (
                  <button key={h} className="hot-tag" onClick={() => { haptic(); setQ(h); }}>{h}</button>
                ))}
              </div>
            </div>
          )}
          <div className="section" style={{ marginTop: 18 }}>
            <div className="section-head"><span className="section-title">热门搜索</span></div>
            <div className="hot-tags">
              {HOT_KEYWORDS.map(k => <button key={k} className="hot-tag" onClick={() => { haptic(); setQ(k); }}>{k}</button>)}
            </div>
          </div>
          <div className="section">
            <div className="section-head"><span className="section-title">分类</span></div>
            <div className="cat-grid">
              {CATEGORIES.map(c => (
                <button key={c.id} className="cat-grid-card" style={{ background: c.color }} onClick={() => setQ(c.name)}>
                  <span style={{ fontSize: 24 }}>{c.icon}</span>{c.name}
                  <span style={{ position: 'absolute', right: -10, bottom: -18, fontSize: 70, opacity: .2 }}>{c.icon}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      ) : results.length ? (
        <div style={{ paddingTop: 8 }}>
          {results.map(app => <AppRow key={app.id} app={app} onOpen={() => onOpen(app)} onGet={() => onGet(app)} />)}
        </div>
      ) : (
        <div className="empty">
          <div className="empty-glyph">🔍</div>
          <div className="empty-title">没有找到「{q}」</div>
          <div className="empty-sub">试试其他关键词，或在「App」页按分类浏览</div>
        </div>
      )}
    </div>
  );
}

/* ---------- 详情页（iOS push 栈） ---------- */
function DetailPage({ app, onClose, onGet }: {
  app: AppItem; onClose: () => void; onGet: (a: AppItem) => void;
}) {
  const { favorites, installed, toggleFavorite } = useAppState();
  const isInstalled = installed.has(app.id);
  const isFav = favorites.includes(app.fullName);
  const onToggleFavorite = () => {
    const added = toggleFavorite(app.fullName);
    haptic();
    // toast 通过 context 不方便，直接浮层提示由 toast 组件处理，这里静默
    void added;
  };
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [navTitle, setNavTitle] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
  }, []);

  const close = () => {
    haptic();
    setClosing(true);
    setTimeout(onClose, 300);
  };

  const transform = closing ? 'translateX(100%)' : entered ? 'translateX(0)' : 'translateX(100%)';
  const cat = getCategory(app.category);

  return (
    <div
      ref={scrollRef}
      className="detail scroll"
      style={{ transform, transition: `transform .32s cubic-bezier(.32,.72,0,1)` }}
      onScroll={(e) => setNavTitle((e.target as HTMLElement).scrollTop > 70)}
    >
      <div className="detail-glass-nav">
        <button className="back-btn" onClick={close}><Svg.back /> 返回</button>
        <span className={`detail-nav-title ${navTitle ? 'show' : ''}`}>{app.name}</span>
        <span style={{ width: 44 }} />
      </div>

      <div className="detail-hero">
        <AppIcon app={app} size="lg" />
        <div className="app-meta">
          <div className="detail-name">{app.name}</div>
          <div className="detail-dev">{app.fullName}</div>
          <div className="app-stars" style={{ marginTop: 6 }}>
            <Svg.star style={{ width: 12, height: 12 }} /> <b>{app.starsText}</b> · {app.license}
          </div>
        </div>
      </div>

      <div className="detail-actions">
        <button className="big-btn" onClick={() => onGet(app)}>{isInstalled ? '打开' : '获取'}</button>
        <button className="big-btn ghost" onClick={() => openExternal(`${app.repo}/releases`)}>检查更新</button>
        <button className={`big-btn icon-btn ${isFav ? 'faved' : ''}`} onClick={onToggleFavorite} title={isFav ? '取消收藏' : '收藏'}>{isFav ? '★' : '☆'}</button>
      </div>

      <div className="stat-row">
        <div className="stat-item"><div className="stat-val">{app.starsText}</div><div className="stat-key">Stars</div></div>
        <div className="stat-item"><div className="stat-val">{cat.name}</div><div className="stat-key">分类</div></div>
        <div className="stat-item"><div className="stat-val">{app.language || '—'}</div><div className="stat-key">语言</div></div>
      </div>

      <div className="section-head" style={{ marginBottom: 10 }}>
        <span className="section-title">预览</span>
        {app.shots.length > 0 && <span className="section-action">来自项目 README</span>}
      </div>
      <div className="shots-scroll">
        {app.shots.length > 0 ? app.shots.map((url, i) => (
          <div key={i} className="shot shot-real" style={{ background: app.color }}>
            <img src={mirrorImg(url)} alt={`${app.name} 截图 ${i + 1}`} loading="lazy"
              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
          </div>
        )) : [
          { label: app.name, sub: '主界面预览', bg: app.color },
          { label: cat.name, sub: '功能亮点', bg: 'linear-gradient(135deg,#5e5ce6,#af52de)' },
          { label: 'Open Source', sub: '完全开源 · 免费使用', bg: 'linear-gradient(135deg,#30d158,#0a84ff)' },
        ].map((s, i) => (
          <div key={i} className="shot" style={{ background: s.bg }}>
            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{ fontSize: 52, marginBottom: 16 }}>{app.icon}</div>
              <div style={{ fontSize: 20 }}>{s.label}</div>
              <div style={{ fontSize: 13, opacity: .8, marginTop: 6 }}>{s.sub}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="detail-body">
        <div className="section-title" style={{ fontSize: 20, marginBottom: 8 }}>简介</div>
        <div className="detail-desc">{app.description}</div>
        <div className="detail-scenarios">
          {app.scenarios.map(s => <span key={s} className="scenario-tag">{s}</span>)}
        </div>

        <div className="info-group">
          <div className="info-row"><span className="info-key">开发者</span><span className="info-val">{app.fullName.split('/')[0]}</span></div>
          <div className="info-row"><span className="info-key">分类</span><span className="info-val">{cat.name}</span></div>
          <div className="info-row"><span className="info-key">许可证</span><span className="info-val">{app.license}</span></div>
          <div className="info-row"><span className="info-key">最近更新</span><span className="info-val">{app.lastUpdate || '—'}</span></div>
          <div className="info-row"><span className="info-key">语言</span><span className="info-val">{app.language || '—'}</span></div>
          <div className="info-row"><span className="info-key">Stars</span><span className="info-val">{app.stars.toLocaleString()}</span></div>
          <div className="info-row"><span className="info-key">仓库</span><span className="info-val">{app.fullName}</span></div>
        </div>

        <div style={{ marginTop: 20, fontSize: 12, color: 'var(--ink-4)', lineHeight: 1.6, textAlign: 'center' }}>
          数据来自 GitHub 公开仓库 · 点击「获取」跳转至项目页
        </div>
      </div>
    </div>
  );
}

/* ---------- 分类筛选页（从今日页进入） ---------- */
function CategoryPage({ cat, onBack, onOpen, onGet }: {
  cat: CategoryId; onBack: () => void; onOpen: (a: AppItem) => void; onGet: (a: AppItem) => void;
}) {
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  useEffect(() => { requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true))); }, []);
  const close = () => { setClosing(true); setTimeout(onBack, 300); };
  const c = getCategory(cat);
  const list = appsOf(cat);
  return (
    <div className="detail scroll" style={{
      transform: closing ? 'translateX(100%)' : entered ? 'translateX(0)' : 'translateX(100%)',
      transition: 'transform .32s cubic-bezier(.32,.72,0,1)',
      boxShadow: '-8px 0 30px rgba(0,0,0,.18)',
    }}>
      <div className="detail-glass-nav">
        <button className="back-btn" onClick={close}><Svg.back /> 返回</button>
        <span className="detail-nav-title show">{c.name}</span>
        <span style={{ width: 44 }} />
      </div>
      <div style={{ padding: '20px 20px 4px' }}>
        <div style={{ fontSize: 34, fontWeight: 700 }}>{c.icon} {c.name}</div>
        <div style={{ fontSize: 14, color: 'var(--ink-3)', marginTop: 6 }}>{c.desc} · {list.length} 款应用</div>
      </div>
      <div className="section" style={{ marginTop: 14 }}>
        {list.map(app => <AppRow key={app.id} app={app} onOpen={() => onOpen(app)} onGet={() => onGet(app)} />)}
      </div>
    </div>
  );
}

/* ---------- 底部 Tab ---------- */
const TABS: { id: TabId; label: string; icon: (p: SvgProps) => JSX.Element }[] = [
  { id: 'today', label: '今日', icon: Svg.today },
  { id: 'apps', label: 'App', icon: Svg.apps },
  { id: 'updates', label: '更新', icon: Svg.updates },
  { id: 'search', label: '搜索', icon: Svg.search },
  { id: 'profile', label: '我的', icon: Svg.profile },
];

export default function App() {
  installErrorHandlers();
  const [tab, setTab] = useState<TabId>(() => {
    const h = location.hash;
    if (h === '#settings') return 'profile';
    if (h === '#apps') return 'apps';
    if (h === '#search') return 'search';
    if (h === '#updates') return 'updates';
    return 'today';
  });
  // 支持 #app/<id> 直接打开详情，便于调试与分享
  const [detail, setDetail] = useState<AppItem | null>(() => {
    const m = location.hash.match(/#app\/([^/?#]+)/);
    if (!m) return null;
    return APPS.find(a => a.id === m[1] || a.fullName.toLowerCase() === m[1].toLowerCase()) || null;
  });
  const [category, setCategory] = useState<CategoryId | null>(null);
  // 下载管理页（独立全屏，可从「更新」页或底部进度条进入）
  const [showDownloads, setShowDownloads] = useState(() => location.hash === '#downloads');
  const { mode: themeMode, setThemeMode } = useTheme();
  const { msg, show } = useToast();
  const [favorites, setFavorites] = useState<string[]>(() => getFavorites());
  const [installed, setInstalled] = useState<Set<string>>(new Set());

  // 原生侧查询已安装包（仅对有明确包名的应用）
  useEffect(() => {
    detectInstalled(uniqueApps()).then(setInstalled).catch(() => {});
  }, []);

  // 从安装界面/后台返回时重新检测，装完回来马上显示「已安装」
  useEffect(() => {
    let remove: (() => void) | undefined;
    (async () => {
      try {
        const { App: CapApp } = await import('@capacitor/app');
        const h = await CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) detectInstalled(uniqueApps()).then(setInstalled).catch(() => {});
        });
        remove = () => { h.remove(); };
      } catch { /* web 环境忽略 */ }
    })();
    return () => remove?.();
  }, []);

  const toggleFavorite = (fullName: string) => {
    const added = toggleFav(fullName);
    setFavorites(getFavorites());
    show(added ? '已收藏' : '已取消收藏');
    return added;
  };

  const openApp = (a: AppItem) => { haptic(); setDetail(a); };
  // 「获取」直达 GitHub Releases 下载页（有 releases 的仓库），否则回仓库首页
  const getApp = async (a: AppItem) => {
    // 移动网络下提醒，避免用户不知情消耗流量（APK 常见几十 MB）
    const conn = (navigator as unknown as { connection?: { type?: string; effectiveType?: string } }).connection;
    const cellular = conn?.type === 'cellular' || /2g|3g|4g/i.test(conn?.effectiveType || '');
    show(cellular ? `移动网络下载中，注意流量 · ${a.name}` : `正在查找 ${a.name} 的下载地址…`);
    const url = await resolveDownloadUrl(a);
    if (/\.apk($|\?)/i.test(url)) {
      // 有 APK 直链：进下载队列
      const name = url.split('/').pop()?.split('?')[0] || `${a.id}.apk`;
      downloads.enqueue({ appId: a.id, appName: a.name, iconUrl: a.iconUrl ? mirrorImg(a.iconUrl) : '', url, fileName: name });
      show(`已加入下载队列`);
    } else {
      // 没有 APK asset：只能跳 Releases 页让用户自己选
      show(`该项目未提供 APK 直链，正在打开下载页…`);
      openExternal(url);
    }
  };
  const switchTab = (t: TabId) => { haptic(); setTab(t); };

  // 物理返回键（Android）：pop 页面栈；栈空时交给原生插件退出
  useEffect(() => {
    (window as unknown as { toolarkBack: () => void }).toolarkBack = () => {
      if (showDownloads) { setShowDownloads(false); return; }
      if (detail) { setDetail(null); return; }
      if (category) { setCategory(null); return; }
      (window as unknown as { ToolarkNav?: { exitIfIdle: (o: { idle: boolean }) => Promise<unknown> } })
        .ToolarkNav?.exitIfIdle({ idle: true }).catch(() => {});
    };
    return () => { delete (window as unknown as { toolarkBack?: () => void }).toolarkBack; };
  }, [detail, category, showDownloads]);

  const appState = { favorites, installed, toggleFavorite, openApp: (fullName: string) => {
    const a = APPS.find(x => x.fullName === fullName);
    if (a) openApp(a);
  } };

  return (
    <AppStateContext.Provider value={appState}>
    <div className="app-shell">
      {tab === 'today' && <TodayPage key="today" onOpen={openApp} onGet={getApp} goSearch={() => switchTab('search')} goCategory={(c) => { haptic(); setCategory(c); }} />}
      {tab === 'apps' && <AppsPage key="apps" onOpen={openApp} onGet={getApp} goSearch={() => switchTab('search')} />}
      {tab === 'updates' && (
        <UpdatesPage
          installedApps={uniqueApps().filter(a => installed.has(a.id))}
          onOpen={openApp}
          onUpdate={(a) => { void getApp(a); }}
          onToast={show}
        />
      )}
      {tab === 'search' && <SearchPage key="search" onOpen={openApp} onGet={getApp} />}
      {tab === 'profile' && <SettingsPage
          themeMode={themeMode}
          onThemeMode={setThemeMode}
          onOpenUrl={openExternal}
          onToast={show}
          onGoUpdates={() => switchTab('updates')}
          onGoDownloads={() => setShowDownloads(true)}
        />}

      {category && <CategoryPage cat={category} onBack={() => setCategory(null)} onOpen={openApp} onGet={getApp} />}
      {detail && <DetailPage key={detail.id} app={detail} onClose={() => setDetail(null)} onGet={getApp} />}
      {showDownloads && <div className="overlay-page"><DownloadsPage onClose={() => setShowDownloads(false)} /></div>}

      <div className="tabbar">
        {TABS.map(t => (
          <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => switchTab(t.id)}>
            <t.icon className="" />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {msg && <div className="toast">{msg}</div>}
      <UpdateDialog onOpenUrl={openExternal} />
      <DownloadMiniBar onOpen={() => setShowDownloads(true)} />
    </div>
    </AppStateContext.Provider>
  );
}
