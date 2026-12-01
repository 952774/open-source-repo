/**
 * ToolArk Android 应用清单
 * 数据源：scripts/fetch-apps.mjs 经 GitHub API 验真的真实开源仓库（apps-raw.json）
 * 中文名 / 图标 / 配色 / 场景为展示层补充，仓库元数据（star / license / 更新时间）不编造。
 */
import rawJson from './apps-raw.json';
import shotsJson from './shots-raw.json';
import iconsJson from './icons-raw.json';
import { pinyinInitials } from '../lib/pinyin';

export type CategoryId =
  | 'dev' | 'system' | 'beautify' | 'remote' | 'office' | 'media' | 'network'
  | 'design' | 'security' | 'social' | 'entertainment' | 'game' | 'ai' | 'ai-plugin';

export interface Category {
  id: CategoryId;
  name: string;
  icon: string;
  color: string;
  desc: string;
}

interface RawApp {
  id: string;
  name: string;
  fullName: string;
  category: string;
  description: string;
  stars: number;
  license: string;
  pushedAt: string;
  homepage: string;
  repo: string;
  topics: string[];
  language: string;
}

const raw = rawJson as Record<string, RawApp[]>;

export const CATEGORIES: Category[] = [
  { id: 'dev',           name: '开发效率', icon: '🛠️', color: '#5e5ce6', desc: '写代码更快一点' },
  { id: 'system',        name: '系统增强', icon: '⚙️', color: '#3c3c43', desc: '让 Android 更好用' },
  { id: 'beautify',      name: '桌面美化', icon: '✨', color: '#ff2d55', desc: '桌面、图标、壁纸' },
  { id: 'remote',        name: '远程互联', icon: '🛰️', color: '#007aff', desc: '远程控制与跨设备传输' },
  { id: 'office',        name: '效率办公', icon: '⚡', color: '#ff9500', desc: '记录、管理、专注' },
  { id: 'media',         name: '媒体处理', icon: '🎬', color: '#af52de', desc: '音视频与图片' },
  { id: 'network',       name: '网络下载', icon: '🌐', color: '#30b0c7', desc: '连接与传输' },
  { id: 'design',        name: '设计创作', icon: '🎨', color: '#ff9500', desc: '图形与创作' },
  { id: 'security',      name: '安全隐私', icon: '🔐', color: '#34c759', desc: '保护数字生活' },
  { id: 'social',        name: '社交沟通', icon: '💬', color: '#007aff', desc: '聊天、协作、保持连接' },
  { id: 'entertainment', name: '影音娱乐', icon: '🎵', color: '#ff2d55', desc: '播放、音乐、串流' },
  { id: 'game',          name: '游戏工具', icon: '🎮', color: '#5e5ce6', desc: '模拟器、串流、游戏库' },
  { id: 'ai',            name: 'AI 工具', icon: '🤖', color: '#007aff', desc: '本地大模型与智能助手' },
  { id: 'ai-plugin',     name: 'AI 增强', icon: '🧩', color: '#30b0c7', desc: '扩展、脚本与 Agent 增强' },
];

export interface AppItem {
  id: string;
  name: string;
  nameEn: string;
  category: CategoryId;
  description: string;
  scenarios: string[];
  license: string;
  stars: number;
  starsText: string;
  lastUpdate: string;
  homepage: string;
  repo: string;
  fullName: string;
  /** Android 包名（仅当仓库 homepage 明确给出 F-Droid 包名时才有，不猜） */
  packageName: string;
  shots: string[];
  language: string;
  icon: string;        // emoji 兜底
  iconUrl: string;     // 真实应用图标（原始 raw 地址，渲染时走镜像）；空串表示无
  color: string;
  featured: boolean;
}

/** 中文名映射：key 为 GitHub full_name（小写） */
const ZH_NAMES: Record<string, string> = {
  'termux/termux-app': 'Termux 终端',
  'xed-editor/xed-editor': 'Xed 编辑器',
  'de-haven/acode': 'Acode 代码编辑器',
  'gsantner/markor': 'Markor 记事本',
  'orgzly/orgzly-android': 'Orgzly 待办',
  'gitnex/gitnex': 'GitNex',
  'termux/termux-api': 'Termux API',
  'termux/termux-widget': 'Termux 小组件',
  'libchecker/libchecker': 'LibChecker',
  'topjohnwu/magisk': 'Magisk',
  'tiann/kernelsu': 'KernelSU',
  'rikkaapps/shizuku': 'Shizuku',
  'zhanghai/materialfiles': 'Material Files',
  'fossifyorg/file-manager': 'Fossify 文件管理',
  'muntashirakon/appmanager': 'App Manager',
  'fdroid/fdroidclient': 'F-Droid 应用商店',
  'auroraoss/aurorastore': 'Aurora Store',
  'rikkaapps/riru': 'Riru',
  'rikkaapps/hidden-api-bypass': '隐藏 API 绕过',
  'fossifyorg/settings': 'Fossify 设置',
  'lawnchairlauncher/lawnchair': 'Lawnchair 启动器',
  'tanujnotes/olauncher': 'Olauncher 极简桌面',
  'romannurik/muzei': 'Muzei 壁纸',
  'pengchujin/aerial-tv': 'Aerial TV 桌面',
  'iconify-ic/iconify-project': 'Iconify 图标',
  'fossifyorg/launcher': 'Fossify 桌面',
  'kde/krita': 'Krita 绘画',
  'amirz/style': 'Style 主题引擎',
  'connectbot/connectbot': 'ConnectBot SSH',
  'rustdesk/rustdesk': 'RustDesk 远程桌面',
  'genymobile/scrcpy': 'scrcpy 投屏',
  'wireguard/wireguard-android': 'WireGuard',
  'tailscale/tailscale': 'Tailscale',
  'syncthing/syncthing-android': 'Syncthing 同步',
  'kde/kdeconnect-android': 'KDE Connect',
  'localsend/localsend': 'LocalSend 互传',
  'laurent22/joplin': 'Joplin 笔记',
  'streetwriters/notesnook': 'Notesnook 笔记',
  'ankidroid/anki-android': 'AnkiDroid 记忆卡',
  'tasks/tasks': 'Tasks.org 任务',
  'fossifyorg/notes': 'Fossify 记事',
  'fossifyorg/calendar': 'Fossify 日历',
  'fossifyorg/contacts': 'Fossify 通讯录',
  'nextcloud/android': 'Nextcloud 客户端',
  'fossifyorg/clock': 'Fossify 时钟',
  'videolan/vlc-android': 'VLC 播放器',
  'mpv-android/mpv-android': 'MPV 播放器',
  'xbmc/xbmc': 'Kodi 影音中心',
  'teamnewpipe/newpipe': 'NewPipe',
  'junkfood02/seal': 'Seal 下载器',
  'fossifyorg/gallery': 'Fossify 相册',
  'antennapod/antennapod': 'AntennaPod 播客',
  'mihonapp/mihon': 'Mihon 漫画',
  'kotatsuapp/kotatsu': 'Kotatsu 漫画',
  'jellyfin/jellyfin-android': 'Jellyfin 客户端',
  'mozilla-mobile/fenix': 'Firefox 浏览器',
  'celzero/rethink-app': 'RethinkDNS',
  'fossifyorg/browser': 'Fossify 浏览器',
  'duckduckgo/android': 'DuckDuckGo 浏览器',
  'simple-icons/simple-icons': 'Simple Icons',
  'googlefonts/noto-cjk': 'Noto CJK 字体',
  'inkscape/inkscape': 'Inkscape',
  'fossifyorg/draw': 'Fossify 绘画',
  'bitwarden/clients': 'Bitwarden 密码库',
  'bitwarden/android': 'Bitwarden 密码库',
  'aaswordman/operit': 'Operit AI 助手',
  'rikkahub/rikkahub': 'RikkaHub',
  'wangzan101/mika': 'Mika 本地 AI',
  'xororz/local-dream': 'Local Dream 绘画',
  'shifthackz/sdai-kmp': 'SDAI 绘画',
  'off-grid-ai/ogam': 'OGAM 离线 AI',
  'taewan-p/gpt_mobile': 'GPT Mobile',
  'jackwener/dsh-android': 'DSH Android',
  'chevey339/kelivo': 'Kelivo AI 聊天',
  'nano-muse/nanomuse': 'nanoMuse 智能体',
  'kunzisoft/keepassdx': 'KeePassDX',
  'beemdevelopment/aegis': 'Aegis 验证器',
  'andotp/andotp': 'andOTP 验证器',
  'android-password-store/android-password-store': 'Password Store',
  'guardianproject/orbot-android': 'Orbot',
  'oasisfeng/island': 'Island 双开',
  'grapheneos/auditor': 'Auditor 设备校验',
  'signalapp/signal-android': 'Signal',
  'element-hq/element-android': 'Element 聊天',
  'oxen-io/session-android': 'Session 聊天',
  'briar/briar-android': 'Briar',
  'tuskyapp/tusky': 'Tusky 长毛象',
  'mastodon/mastodon-android': 'Mastodon 官方',
  'fossifyorg/sms': 'Fossify 短信',
  'teamnewpipe/newpipeextractor': 'NewPipe Extractor',
  'fossifyorg/music': 'Fossify 音乐',
  'pojavlauncherteam/pojavlauncher': 'PojavLauncher',
  'libretro/retroarch': 'RetroArch',
  'dolphin-emu/dolphin': 'Dolphin 模拟器',
  'hrydgard/ppsspp': 'PPSSPP 模拟器',
  'brunofdev/winlator': 'Winlator',
  'nillerusr/termux-x11': 'Termux X11',
  'ggml-org/llama.cpp': 'llama.cpp',
  'ggml-org/whisper.cpp': 'Whisper.cpp',
  'alibaba/mnn': 'MNN 推理框架',
  'tensorflow/tensorflow': 'TensorFlow Lite',
  'pocketpal-ai/pocketpal-ai': 'PocketPal AI',
  'maaassistantarknights/maaassistantarknights': 'MAA 助手',
  'microsoft/onnxruntime': 'ONNX Runtime',
  'opencv/opencv': 'OpenCV',
  'github/git-lfs': 'Git LFS',
  'lsposed/lsposed': 'LSPosed 框架',
  'kernelsu-next/kernelsu-next': 'KernelSU Next',
  'librepods-org/librepods': '蓝牙耳机管理',
  'morpheapp/morphe-manager': 'Morphe 补丁',
  'florisboard/florisboard': 'Florisboard 输入法',
  'gurecn/yuyanime': '语燕输入法',
  'anysoftkeyboard/anysoftkeyboard': 'AnySoft 输入法',
  'julow/unexpected-keyboard': '极简键盘',
  'cyletix/cyime': '青柠输入法',
  'samolego/canta': 'Canta 卸载工具',
  'rumboalla/apkupdater': 'APKUpdater 更新',
  'plainhub/plain-app': 'PlainApp 手机管家',
  'teamamaze/amazefilemanager': 'Amaze 文件管理',
  'zfdang/android-touch-helper': '广告跳过助手',
  'sameerasw/essentials': '安卓工具箱',
  'komi-store/komi-store': 'Komi 应用商店',
  'nain57/smart-autoclicker': '智能连点器',
  'pppscn/smsforwarder': '短信转发器',
  'raival-e/prism-file-explorer': 'Prism 文件管理',
  'rddmwmddr/android-ad-cleaner': '广告清理',
  'neoapplications/neo-store': 'Neo Store 商店',
  'adaway/adaway': 'AdAway 广告拦截',
  'mm2-0/kvaesitso': 'Kvaesitso 启动器',
  'neamar/kiss': 'KISS 启动器',
  'openlauncherteam/openlauncher': 'OpenLauncher 启动器',
  'arcticons-team/arcticons': 'Arcticons 图标包',
  'iisu-network/iisu': 'iiSU 启动器',
  'tonyantony300/dashbeam': 'DashBeam 互传',
  'thtbee/nectarlink': 'NectarLink 互联',
  'inukaasith/twindesk': 'TwinDesk 同屏',
  'h-m-h/weylus': 'Weylus 手写板',
  'andreknieriem/open-headunit': '车机投屏',
  'spacecowboy/feeder': 'Feeder 阅读器',
  'etar-group/etar-calendar': 'Etar 日历',
  'saber-notes/saber': 'Saber 手写笔记',
  'ahmadhassan-bted/parchment': 'Parchment PDF',
  'wikimedia/apps-android-wikipedia': '维基百科',
  'jocmp/capyreader': 'Capy 阅读器',
  'mudkipme/moememosandroid': 'MoeMemos 笔记',
  'streetcomplete/streetcomplete': '街景补全',
  'pimpinpumpkin/vela': 'Vela 导航',
  'deckerst/aves': 'Aves 相册',
  'iacobionut01/refra': 'ReFra 相册',
  'wstxda/qp-gallery-releases': 'QP 相册',
  'anonfaded/fadcam': 'FadCam 相机',
  'grapheneos/camera': 'Graphene 相机',
  'almalence/opencamera': 'OpenCamera 相机',
  'ahmadhassan-bted/motionshot': 'MotionShot 连拍',
  'ethereal-developers/openscan': 'OpenScan 扫描',
  'potatameister/paperknife': 'PaperKnife PDF',
  'mokshablr/gander': 'Gander 文件预览',
  'llhon/android-video-editor': '视频编辑器',
  'ahmadhassan-bted/ahsilence': '主动降噪',
  'unevensoftware/leafpic': 'LeafPic 相册',
  'gopeedlab/gopeed': 'Gopeed 下载器',
  'deniscerri/ytdlnis': 'YTDLnis 下载器',
  'brave/brave-browser': 'Brave 浏览器',
  'outlinefoundation/outline-apps': 'Outline 代理',
  'mygod/vpnhotspot': 'VPN 热点共享',
  'protonvpn/android-app': 'Proton VPN',
  'ardia-browser/ardia': 'Ardia 浏览器',
  'jqssun/android-titanium-browser': 'Titanium 浏览器',
  'anthonycr/lightning-browser': 'Lightning 浏览器',
  'genymobile/gnirehtet': '反向网络共享',
  'vpnhood/vpnhood': 'VpnHood',
  'bromite/bromite': 'Bromite 浏览器',
  'achep/keyguard-app': 'Keyguard 密码库',
  'authpass/authpass': 'AuthPass 密码库',
  'stratumauth/app': 'Stratum 二次验证',
  'blokadaorg/blokada': 'Blokada 广告拦截',
  'pass-with-high-score/blockads-android': 'BlockAds DNS',
  'ahmetcanarslan/shizuwall': 'ShizuWall 防火墙',
  'verlintas/noir': 'NOIR 隐私审计',
  'ente/ente': 'ente 加密云',
  'moezbhatti/qksms': 'QKSMS 短信',
  'quantumbadger/redreader': 'RedReader',
  'aeharding/voyager': 'Voyager 社区',
  'niedev/rtranslator': 'RTranslator 翻译',
  'nonbili/nora': 'Nora 社交浏览',
  'twidereproject/twidere-android': 'Twidere',
  'predidit/kazumi': 'Kazumi 番剧',
  'yuliskov/smarttube': 'SmartTube',
  'metrolistgroup/metrolist': 'Metrolist 音乐',
  'maxrave-dev/simpmusic': 'SimpMusic 音乐',
  'libre-tube/libretube': 'LibreTube',
  'infinityloop1308/pipepipe': 'PipePipe 视频',
  'z-huang/innertune': 'InnerTune 音乐',
  'outertune/outertune': 'OuterTune 音乐',
  'retromusicplayer/retromusicplayer': 'Retro Music',
  'oxygencobalt/auxio': 'Auxio 音乐',
  'namidaco/namida': 'Namida 播放器',
  'gokadzev/musify': 'Musify 音乐',
  'anandnet/harmony-music': 'Harmony 音乐',
  'paulwoitaschek/voice': 'Voice 有声书',
  'mytv-android/mytv-android': 'MyTV 直播',
  'marlboro-advance/mpvex': 'mpvEx 播放器',
  'wangchenyan/ponymusic': '波尼音乐',
  'moriafly/saltplayersource': 'Salt Player',
  'team-spotube/spotube': 'Spotube 音乐',
  'rukamori/archivetune': 'ArchiveTune 音乐',
  'ceuilisa/pixiv-shaft': 'Pixiv 客户端',
  'czy0729/bangumi': 'Bangumi 番组',
  'tiajinsha/jkvideo': 'JKVideo 哔哩',
  'harmonoid/harmonoid': 'Harmonoid 音乐',
  'cwuom/neriplayer': 'NeriPlayer 音乐',
  'vivizzz007/vivi-music': 'Vivi 音乐',
  'flow-tube/flow': 'Flow 视频',
  'dmzz-yyhyy/lightnovelreader': '轻小说阅读器',
  'swordfish90/lemuroid': 'Lemuroid 模拟器',
  'limboemu/limbo': 'Limbo 虚拟机',
  'fcl-team/foldcraftlauncher': 'FoldCraft 启动器',
  'nikita36078/j2me-loader': 'J2ME 模拟器',
  'trixarian/nethersx2-patch': 'NetherSX2',
  'keymapperorg/keymapper': 'KeyMapper 按键映射',
  'moonlight-stream/moonlight-android': 'Moonlight 串流',
  'rafaelvcaetano/melonds-android': 'melonDS 模拟器',
  'anuken/mindustry': 'Mindustry',
  'xoureldeen/vectras-vm-android': 'Vectras 虚拟机',
  'cherryhq/cherry-studio-app': 'Cherry Studio',
  'wangzhishou/onebox': 'OneBox AI',
  'sosauce/chocola': 'Chocola AI',
  'ccch1mneyyy/dsh-go': 'dsh-Go',
  'dsh-app/dsha': 'DSHA',
  'codinggay/blackdex': 'BlackDex 脱壳',
  'extv/podroid': 'Podroid 容器',
  'jonan/forkhub': 'ForkHub 客户端',
  'dp-hridayan/ashellyou': 'aShellYou 终端',
  'gkd-kit/gkd': 'GKD 跳广告',
  'revanced/revanced-manager': 'ReVanced 补丁',
  'muzei/muzei': 'Muzei 壁纸',
  'readyouapp/readyou': 'ReadYou 阅读',
  'tailscale/tailscale-android': 'Tailscale',
  't8rin/imagetoolbox': '图片工具箱',
  'knighthat/kreate': 'Kreate 绘画',
  'simplemobiletools/simple-draw': 'Simple 画板',
  'fossifyorg/paint': 'Fossify 画板',
  'philippc/keepass2android': 'KeePass2Android',
};

/** 场景关键词：用于搜索与场景标签 */
const SCENARIO_MAP: Record<string, string[]> = {
  dev: ['写代码', '终端', '代码管理', '笔记'],
  system: ['系统增强', 'ROOT', '文件管理', '应用管理'],
  beautify: ['桌面美化', '启动器', '壁纸', '图标'],
  remote: ['远程控制', '投屏', '文件互传', 'SSH'],
  office: ['记录', '待办', '日历', '云同步'],
  media: ['音视频', '播放器', '图片', '下载'],
  network: ['浏览器', '网络连接', 'DNS', '下载'],
  design: ['绘图', '创作', '字体', '设计'],
  security: ['密码管理', '双因素认证', '隐私', '设备校验'],
  social: ['即时通讯', '社交', '聊天', '社区'],
  entertainment: ['影音', '播客', '漫画', '串流'],
  game: ['游戏模拟器', '串流', '游戏管理', '容器'],
  ai: ['本地大模型', '语音识别', '机器学习', 'AI 助手'],
  'ai-plugin': ['扩展', '脚本', 'MCP', 'Agent'],
};

/** 图标字形 + 渐变配色：按仓库名 hash 稳定分配 */
const GLYPHS = ['📱', '🔧', '🚀', '💡', '🎯', '🧰', '📦', '⚡', '🌊', '🔮', '🧠', '🎨', '🛡️', '🌐', '🎵', '📷'];
const GRADIENTS = [
  'linear-gradient(135deg,#0a84ff,#0060df)',
  'linear-gradient(135deg,#5e5ce6,#3634a3)',
  'linear-gradient(135deg,#ff9f0a,#ff6a00)',
  'linear-gradient(135deg,#30d158,#248a3d)',
  'linear-gradient(135deg,#ff375f,#c1123a)',
  'linear-gradient(135deg,#bf5af2,#8944ab)',
  'linear-gradient(135deg,#64d2ff,#0a84ff)',
  'linear-gradient(135deg,#ffd60a,#ff9f0a)',
  'linear-gradient(135deg,#8e8e93,#48484a)',
  'linear-gradient(135deg,#ac8e68,#6d5b43)',
  'linear-gradient(135deg,#00c7be,#00848b)',
  'linear-gradient(135deg,#ff6482,#c12542)',
];
const CAT_GLYPH: Record<string, string> = {
  dev: '🛠️', system: '⚙️', beautify: '✨', remote: '🛰️', office: '⚡', media: '🎬',
  network: '🌐', design: '🎨', security: '🔐', social: '💬', entertainment: '🎵',
  game: '🎮', ai: '🤖', 'ai-plugin': '🧩',
};

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function formatStars(n: number): string {
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
}

/** 精选首页推荐：每个分类 star 最高的应用（同一仓库只标一次） */
const featuredIds = new Set<string>();
const featuredClaimed = new Set<string>();
for (const list of Object.values(raw)) {
  const top = [...list].sort((a, b) => b.stars - a.stars)[0];
  if (top && !featuredClaimed.has(top.fullName.toLowerCase())) {
    featuredIds.add(top.fullName.toLowerCase());
    featuredClaimed.add(top.fullName.toLowerCase());
  }
}

/** 全量应用列表：同一仓库允许跨分类出现（App Store 常见做法），首页展示时去重 */
export const APPS: AppItem[] = Object.entries(raw)
  .flatMap(([cat, list]) =>
    list.map((r) => {
      const key = r.fullName.toLowerCase();
      const h = hash(r.fullName);
      return {
        id: r.id,
        name: ZH_NAMES[key] || r.name,
        nameEn: r.name,
        category: cat as CategoryId,
        description: r.description || `${r.name} —— 来自 GitHub 的开源 Android 应用。`,
        scenarios: SCENARIO_MAP[cat] || [],
        license: r.license,
        stars: r.stars,
        starsText: formatStars(r.stars),
        lastUpdate: r.pushedAt,
        homepage: r.homepage,
        repo: r.repo,
        fullName: r.fullName,
        packageName: (r.homepage || '').match(/f-droid\.org\/(?:en\/)?packages\/([a-zA-Z0-9_.]+)/i)?.[1] || '',
        shots: (shotsJson as Record<string, string[]>)[r.fullName] || [],
        language: r.language,
        icon: CAT_GLYPH[cat] || GLYPHS[h % GLYPHS.length],
        iconUrl: (iconsJson as Record<string, string>)[r.fullName] || '',
        color: GRADIENTS[h % GRADIENTS.length],
        featured: featuredIds.has(key),
      } as AppItem;
    })
  )
  .sort((a, b) => b.stars - a.stars);

export function getCategory(id: CategoryId): Category {
  return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
}

export function appsOf(category: CategoryId): AppItem[] {
  return APPS.filter((a) => a.category === category);
}

/** 按 fullName 去重，用于首页榜单 / 新上架 / 精选，避免同一应用重复出现 */
export function uniqueApps(): AppItem[] {
  const seen = new Set<string>();
  return APPS.filter((a) => {
    if (seen.has(a.fullName)) return false;
    seen.add(a.fullName);
    return true;
  });
}

export function searchApps(query: string): AppItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return uniqueApps().filter((a) => {
    const cat = CATEGORIES.find(c => c.id === a.category);
    const haystack = [
      a.name, a.nameEn, a.description, a.fullName, ...a.scenarios,
      cat?.name || '', cat?.desc || '',
    ].join(' ').toLowerCase();
    if (haystack.includes(q)) return true;
    // 拼音首字母：'zd' 命中「终端」；纯字母查询才启用，避免中文串误伤
    if (/^[a-z]+$/.test(q)) {
      const zhText = `${a.name} ${cat?.name || ''}`;
      const initials = pinyinInitials(zhText);
      if (initials.includes(q)) return true;
    }
    return false;
  });
}

export const HOT_KEYWORDS = ['终端', '文件管理', '启动器', '播放器', '密码', '远程', '大模型', '笔记', '浏览器', '模拟器'];
