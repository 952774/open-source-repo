/**
 * 从 GitHub 拉取精选开源 Android App 的真实元数据。
 * 候选仓库为人工按分类精选，逐条用 GitHub REST API 验真；
 * 404 / 敏感内容 / 非应用类仓库一律跳过，不编造任何数据。
 */
import fs from 'node:fs';
import path from 'node:path';

const TOKEN = fs.readFileSync(path.resolve('E:/AI/2026-11-24-14-10-00/toolark/.github-token'), 'utf8').trim();
const OUT = path.resolve('E:/AI/2026-11-24-14-10-00/toolark-android/src/data/apps-raw.json');

/** 分类 id 与桌面端 ToolArk 保持一致：每个应用只归一个主分类，避免重复 */
const CANDIDATES = {
  dev: [
    'termux/termux-app', 'termux/termux-api', 'termux/termux-widget',
    'Xed-Editor/Xed-Editor', 'de-haven/acode', 'gitnex/GitNex',
    'LibChecker/LibChecker', 'jonan/ForkHub', 'DP-Hridayan/aShellYou',
    'ExTV/Podroid', 'CodingGay/BlackDex',
  ],
  system: [
    'topjohnwu/Magisk', 'tiann/KernelSU', 'KernelSU-Next/KernelSU-Next',
    'RikkaApps/Shizuku', 'RikkaApps/Riru', 'zhanghai/MaterialFiles',
    'FossifyOrg/File-Manager', 'MuntashirAkon/AppManager', 'fdroid/fdroidclient',
    'FossifyOrg/Settings', 'AdAway/AdAway', 'gkd-kit/gkd',
    'ReVanced/revanced-manager', 'samolego/Canta', 'NeoApplications/Neo-Store',
    'rumboalla/apkupdater', 'plainhub/plain-app', 'TeamAmaze/AmazeFileManager',
    'zfdang/Android-Touch-Helper', 'rddmwmddr/android-ad-cleaner',
    'sameerasw/essentials', 'komi-store/komi-store', 'Nain57/Smart-AutoClicker',
    'pppscn/SmsForwarder', 'Raival-e/Prism-File-Explorer',

    'librepods-org/librepods',
    'MorpheApp/morphe-manager',
    'florisboard/florisboard',
    'gurecn/YuyanIme',
    'AnySoftKeyboard/AnySoftKeyboard',
    'Julow/Unexpected-Keyboard',
    'Cyletix/CyIME',
  ],
  beautify: [
    'LawnchairLauncher/lawnchair', 'tanujnotes/Olauncher', 'FossifyOrg/Launcher',
    'MM2-0/Kvaesitso', 'Neamar/KISS', 'OpenLauncherTeam/openlauncher',
    'Arcticons-Team/Arcticons', 'romannurik/muzei', 'iisu-network/iiSU',
    'pengchujin/aerial-tv',
  ],
  remote: [
    'rustdesk/rustdesk', 'genymobile/scrcpy', 'syncthing/syncthing-android',
    'KDE/kdeconnect-android', 'localsend/localsend', 'connectbot/connectbot',
    'tonyantony300/dashbeam', 'thtbee/nectarlink', 'InukaAsith/TwinDesk',
    'H-M-H/Weylus',

    'andreknieriem/open-headunit',
  ],
  office: [
    'laurent22/joplin', 'streetwriters/notesnook', 'ankidroid/Anki-Android',
    'tasks/tasks', 'gsantner/markor', 'orgzly/orgzly-android',
    'FossifyOrg/Notes', 'FossifyOrg/Calendar', 'FossifyOrg/Contacts',
    'FossifyOrg/Clock', 'ReadYouApp/ReadYou', 'spacecowboy/Feeder',
    'Etar-Group/Etar-Calendar', 'saber-notes/saber', 'AhmadHassan-BTed/Parchment',
    'wikimedia/apps-android-wikipedia', 'jocmp/capyreader', 'mudkipme/MoeMemosAndroid',

    'streetcomplete/StreetComplete',
    'PimpinPumpkin/Vela',
  ],
  media: [
    'JunkFood02/Seal', 'FossifyOrg/Gallery', 'deckerst/aves',
    'IacobIonut01/ReFra', 'WSTxda/QP-Gallery-Releases', 'anonfaded/FadCam',
    'GrapheneOS/Camera', 'almalence/OpenCamera', 'AhmadHassan-BTed/MotionShot',
    'ethereal-developers/OpenScan', 'potatameister/PaperKnife', 'mokshablr/gander',
    'LLhon/Android-Video-Editor',

    'AhmadHassan-BTed/AhSilence',
    'UnevenSoftware/LeafPic',
  ],
  network: [
    'GopeedLab/gopeed', 'deniscerri/ytdlnis', 'brave/brave-browser',
    'OutlineFoundation/outline-apps', 'Mygod/VPNHotspot', 'ProtonVPN/android-app',
    'ardia-browser/ardia', 'jqssun/android-titanium-browser',
    'anthonycr/Lightning-Browser', 'Genymobile/gnirehtet',
    'WireGuard/wireguard-android', 'tailscale/tailscale-android',
    'celzero/rethink-app', 'duckduckgo/Android', 'nextcloud/android',
    'vpnhood/VpnHood',

    'bromite/bromite',
  ],
  design: [
    'KDE/krita', 'FossifyOrg/Draw', 'FossifyOrg/Image-Editor',
    'T8RIN/ImageToolbox', 'SimpleMobileTools/Simple-Draw', 'knighthat/Kreate',
  ],
  security: [
    'bitwarden/android', 'Kunzisoft/KeePassDX', 'beemdevelopment/Aegis',
    'android-password-store/Android-Password-Store', 'guardianproject/orbot-android',
    'oasisfeng/island', 'GrapheneOS/Auditor', 'PhilippC/keepass2android',
    'AChep/keyguard-app', 'authpass/authpass', 'stratumauth/app',
    'blokadaorg/blokada', 'pass-with-high-score/blockads-android',
    'AhmetCanArslan/ShizuWall', 'Verlintas/NOIR',

    'ente/ente',
  ],
  social: [
    'signalapp/Signal-Android', 'element-hq/element-android',
    'oxen-io/session-android', 'briar/briar-android', 'tuskyapp/Tusky',
    'mastodon/mastodon-android', 'FossifyOrg/Sms', 'moezbhatti/qksms',
    'QuantumBadger/RedReader', 'aeharding/voyager', 'niedev/RTranslator',
    'nonbili/Nora',

    'TwidereProject/Twidere-Android',
  ],
  entertainment: [
    'TeamNewPipe/NewPipe', 'videolan/vlc-android', 'mpv-android/mpv-android',
    'AntennaPod/AntennaPod', 'mihonapp/mihon', 'KotatsuAPP/Kotatsu',
    'jellyfin/jellyfin-android', 'xbmc/xbmc', 'FossifyOrg/Music',
    'team-spotube/spotube', 'Predidit/Kazumi', 'yuliskov/SmartTube',
    'MetrolistGroup/Metrolist', 'maxrave-dev/SimpMusic', 'libre-tube/LibreTube',
    'InfinityLoop1308/PipePipe', 'z-huang/InnerTune', 'OuterTune/OuterTune',
    'RetroMusicPlayer/RetroMusicPlayer', 'OxygenCobalt/Auxio', 'namidaco/namida',
    'gokadzev/Musify', 'anandnet/Harmony-Music', 'PaulWoitaschek/Voice',
    'mytv-android/mytv-android', 'marlboro-advance/mpvEx',
    'wangchenyan/ponymusic', 'Moriafly/SaltPlayerSource',

    'rukamori/ArchiveTune',
    'CeuiLiSA/Pixiv-Shaft',
    'czy0729/Bangumi',
    'tiajinsha/JKVideo',
    'harmonoid/harmonoid',
    'cwuom/NeriPlayer',
    'vivizzz007/vivi-music',
    'Flow-Tube/Flow',
    'dmzz-yyhyy/LightNovelReader',
  ],
  game: [
    'PojavLauncherTeam/PojavLauncher', 'hrydgard/ppsspp', 'dolphin-emu/dolphin',
    'brunofdev/Winlator', 'libretro/RetroArch', 'Swordfish90/Lemuroid',
    'limboemu/limbo', 'FCL-Team/FoldCraftLauncher', 'nikita36078/J2ME-Loader',
    'Trixarian/NetherSX2-patch', 'keymapperorg/KeyMapper',
    'moonlight-stream/moonlight-android', 'rafaelvcaetano/melonDS-android',

    'Anuken/Mindustry',
    'xoureldeen/Vectras-VM-Android',
  ],
  ai: [
    'AAswordman/Operit', 'rikkahub/rikkahub', 'wangzan101/Mika',
    'xororz/local-dream', 'off-grid-ai/OGAM', 'Chevey339/kelivo',
    'CherryHQ/cherry-studio-app', 'wangzhishou/OneBox', 'sosauce/Chocola',
    'jackwener/DSH-Android',

    'ccch1mneyyy/dsh-Go',
    'DSH-APP/DSHA',
  ],
  'ai-plugin': [
    'nano-muse/nanoMuse', 'ShiftHackZ/SDAI-KMP', 'Taewan-P/gpt_mobile',
  ],
};

/**
 * 排除合规风险与明显非应用。
 * 注意：不 block "vpn"——WireGuard / Tailscale / ProtonVPN 等是正规 VPN 客户端；
 * 但屏蔽用于突破网络管制的代理工具（v2ray/shadowsocks/lantern 等）与灰色内容。
 */
const BLOCK = /(dictatorship|politics|porn|gambling|crack|cheat|modapk|破解|翻墙|v2ray|shadowsocks|clash|lantern|torrent|copymanga|pikapika|jasmine|ehviewer)/i;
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
    // 全局去重：同一应用只归一个主分类，避免跨分类重复
    if (seen.has(full.toLowerCase())) { skipped++; continue; }
    seen.add(full.toLowerCase());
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
        id: r.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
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
