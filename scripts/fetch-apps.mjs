/**
 * 从 GitHub 拉取精选开源 Android App 的真实元数据。
 * 候选仓库为人工按分类精选，逐条用 GitHub REST API 验真；
 * 404 / 敏感内容 / 非应用类仓库一律跳过，不编造任何数据。
 */
import fs from 'node:fs';
import path from 'node:path';

const TOKEN = fs.readFileSync(path.resolve('E:/AI/2026-11-24-14-10-00/toolark/.github-token'), 'utf8').trim();
const OUT = path.resolve('E:/AI/2026-11-24-14-10-00/toolark-android/src/data/apps-raw.json');

/** 分类 id 与桌面端 ToolArk 保持一致 */
const CANDIDATES = {
  dev: [
    'termux/termux-app', 'Xed-Editor/Xed-Editor', 'de-haven/acode', 'gsantner/markor',
    'orgzly/orgzly-android', 'gitnex/GitNex', 'termux/termux-api', 'termux/termux-widget',
    'LibChecker/LibChecker', 'VladimirGl,',
  ],
  system: [
    'topjohnwu/Magisk', 'tiann/KernelSU', 'RikkaApps/Shizuku', 'zhanghai/MaterialFiles',
    'FossifyOrg/File-Manager', 'MuntashirAkon/AppManager', 'fdroid/fdroidclient',
    'RikkaApps/Riru', 'FossifyOrg/Settings', 'FossifyOrg/App-Launcher',
  ],
  beautify: [
    'LawnchairLauncher/lawnchair', 'tanujnotes/Olauncher', 'romannurik/muzei',
    'pengchujin/aerial-tv', 'Iconify-Ic/Iconify-Project', 'FossifyOrg/Launcher',
    'KDE/krita', 'amirz/style',
  ],
  remote: [
    'connectbot/connectbot', 'rustdesk/rustdesk', 'genymobile/scrcpy',
    'WireGuard/wireguard-android', 'tailscale/tailscale', 'syncthing/syncthing-android',
    'KDE/kdeconnect-android', 'localsend/localsend', 'termux/termux-app',
  ],
  office: [
    'laurent22/joplin', 'streetwriters/notesnook', 'ankidroid/Anki-Android',
    'tasks/tasks', 'gsantner/markor', 'orgzly/orgzly-android',
    'FossifyOrg/Notes', 'FossifyOrg/Calendar', 'FossifyOrg/Contacts',
    'nextcloud/android', 'FossifyOrg/Clock',
  ],
  media: [
    'videolan/vlc-android', 'mpv-android/mpv-android', 'xbmc/xbmc',
    'TeamNewPipe/NewPipe', 'JunkFood02/Seal', 'FossifyOrg/Gallery',
    'KDE/krita', 'AntennaPod/AntennaPod', 'mihonapp/mihon',
    'KotatsuAPP/Kotatsu', 'jellyfin/jellyfin-android',
  ],
  network: [
    'TeamNewPipe/NewPipe', 'celzero/rethink-app', 'connectbot/connectbot',
    'WireGuard/wireguard-android', 'tailscale/tailscale', 'guardianproject/orbot-android',
    'duckduckgo/Android', 'nextcloud/android', 'FossifyOrg/File-Manager',
  ],
  design: [
    'FossifyOrg/Draw', 'FossifyOrg/Gallery', 'FossifyOrg/Image-Editor',
    'SimpleMobileTools/Simple-Draw', 'KDE/krita',
  ],
  security: [
    'bitwarden/android', 'Kunzisoft/KeePassDX', 'beemdevelopment/Aegis',
    'andOTP/andOTP', 'android-password-store/Android-Password-Store',
    'guardianproject/orbot-android', 'celzero/rethink-app', 'oasisfeng/island',
    'GrapheneOS/Auditor', 'FossifyOrg/Contacts',
  ],
  social: [
    'signalapp/Signal-Android', 'element-hq/element-android',
    'oxen-io/session-android', 'briar/briar-android', 'tuskyapp/Tusky',
    'mastodon/mastodon-android', 'FossifyOrg/Sms',
  ],
  entertainment: [
    'TeamNewPipe/NewPipe', 'videolan/vlc-android', 'mpv-android/mpv-android',
    'AntennaPod/AntennaPod', 'mihonapp/mihon', 'KotatsuAPP/Kotatsu',
    'jellyfin/jellyfin-android', 'xbmc/xbmc', 'FossifyOrg/Music',
    'PojavLauncherTeam/PojavLauncher',
  ],
  game: [
    'PojavLauncherTeam/PojavLauncher', 'hrydgard/ppsspp', 'dolphin-emu/dolphin',
    'brunofdev/Winlator', 'libretro/RetroArch', 'FossifyOrg/Gallery',
  ],
  ai: [
    'AAswordman/Operit', 'rikkahub/rikkahub', 'wangzan101/Mika',
    'xororz/local-dream', 'ShiftHackZ/SDAI-KMP', 'off-grid-ai/OGAM',
    'Taewan-P/gpt_mobile',
  ],
  'ai-plugin': [
    'termux/termux-app', 'RikkaApps/Shizuku', 'jackwener/DSH-Android',
    'Chevey339/kelivo', 'nano-muse/nanoMuse',
  ],
};

/** 明显不是应用 / 存在合规风险的仓库关键词 */
const BLOCK = /(dictatorship|politics|porn|gambling|crack|cheat|modapk|破解|翻墙|vpn)/i;
/** 非应用类仓库（库、awesome 列表、图标集等）——保留少数工具类库但排除纯资源库 */
const NON_APP = /(^awesome-|awesome-|\/awesome|starter|template|tutorial|sample|docs?$|-docs|resources$|collection$)/i;

const results = {};
const seen = new Set();
let checked = 0, ok = 0, skipped = 0;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

for (const [cat, repos] of Object.entries(CANDIDATES)) {
  results[cat] = [];
  for (const full of repos) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(full)) continue;
    const dedupKey = `${cat}::${full}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    if (BLOCK.test(full)) { skipped++; continue; }
    checked++;
    try {
      const res = await fetch(`https://api.github.com/repos/${full}`, {
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'toolark-android-builder',
        },
      });
      if (!res.ok) { skipped++; continue; }
      const r = await res.json();
      const desc = r.description || '';
      if (r.archived || r.fork || BLOCK.test(desc + ' ' + full)) { skipped++; continue; }
      // 镜像仓库不是一手项目，跳过后用官方仓库补齐
      if (/^mirror only|mirror of|镜像(仓库|站点)?/i.test(desc)) { skipped++; continue; }
      if (NON_APP.test(full) && !/^termux\//.test(full)) { skipped++; continue; }
      const item = {
        id: r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        name: r.name.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
        fullName: r.full_name,
        category: cat,
        description: (r.description || '').slice(0, 160),
        stars: r.stargazers_count,
        license: r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id : '见仓库',
        pushedAt: (r.pushed_at || '').slice(0, 10),
        homepage: r.homepage || '',
        repo: r.html_url,
        topics: (r.topics || []).slice(0, 8),
        language: r.language || '',
      };
      results[cat].push(item);
      ok++;
      console.log(`✓ ${cat.padEnd(10)} ${full.padEnd(42)} ${String(item.stars).padStart(7)}`);
    } catch (e) {
      skipped++;
      console.log(`✗ ${full} ${e.message}`);
    }
    await sleep(120);
  }
  results[cat].sort((a, b) => b.stars - a.stars);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(results, null, 2), 'utf8');
console.log(`\nDONE checked=${checked} ok=${ok} skipped=${skipped}`);
console.log('CATEGORY COUNTS', Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.length])));
