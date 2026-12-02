/**
 * 更新检查逻辑测试：mock localStorage + fetch，验证
 *  - 有新版本才返回
 *  - 版本相同时不返回
 *  - 有本地版本记录时做精确比较
 *  - 缓存生效
 * 运行：npx tsx scripts/test-updates.mts
 */
import { checkInstalledUpdates, clearUpdateCache, recordInstalledVersion, getInstalledVersion } from '../src/lib/appUpdates';
import { uniqueApps } from '../src/data/apps';

// ---- mock 环境 ----
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as unknown as Storage;

let fetchCalls = 0;
const releases: Record<string, string | null> = {
  'termux/termux-app': 'v0.118.4',
  'rustdesk/rustdesk': 'v1.3.0',
  'laurent22/joplin': null,   // 无 release
};

(globalThis as unknown as { fetch: typeof fetch }).fetch = (async (input: string | URL | Request) => {
  fetchCalls++;
  const url = String(input);
  const m = url.match(/repos\/([^/]+\/[^/]+)\/releases\/latest/);
  const tag = m ? releases[m[1]] : undefined;
  if (tag === undefined || tag === null) {
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  }
  return {
    ok: true,
    status: 200,
    json: async () => ({ tag_name: tag, published_at: '2026-11-20T00:00:00Z', html_url: `https://github.com/${m![1]}/releases/tag/${tag}` }),
  } as Response;
}) as typeof fetch;

let pass = 0, fail = 0;
const fails: string[] = [];
function ok(name: string, cond: boolean, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; fails.push(name); console.log(`  ✗ ${name} ${extra}`); }
}

const all = uniqueApps();
const termux = all.find(a => a.fullName === 'termux/termux-app')!;
const rustdesk = all.find(a => a.fullName === 'rustdesk/rustdesk')!;
const joplin = all.find(a => a.fullName === 'laurent22/joplin')!;

console.log('\n=== 更新检查 ===');

// 场景 1：本地无版本记录 → 只要有 release 就提示（交给用户判断）
store.clear();
let list = await checkInstalledUpdates([termux, joplin], true);
ok('无本地版本时，有 release 的应用被列出', list.some(u => u.fullName === 'termux/termux-app'));
ok('无 release 的应用不列出', !list.some(u => u.fullName === 'laurent22/joplin'));

// 场景 2：本地版本 = 最新 → 不提示
clearUpdateCache();
store.clear();
recordInstalledVersion(rustdesk.id, '1.3.0');
list = await checkInstalledUpdates([rustdesk], true);
ok('版本相同不提示更新', list.length === 0, `实际 ${list.length}`);
ok('本地版本可读回', getInstalledVersion(rustdesk.id) === '1.3.0');

// 场景 3：本地版本旧 → 提示
clearUpdateCache();
recordInstalledVersion(rustdesk.id, '1.2.0');
list = await checkInstalledUpdates([rustdesk], true);
ok('旧版本提示更新', list.length === 1 && list[0].latestVersion === '1.3.0');
ok('返回当前版本', list[0]?.currentVersion === '1.2.0');
ok('返回发布时间', /^\d{4}-\d{2}-\d{2}$/.test(list[0]?.publishedAt || ''));

// 场景 4：缓存
clearUpdateCache();
const before = fetchCalls;
await checkInstalledUpdates([rustdesk], false);
const mid = fetchCalls;
await checkInstalledUpdates([rustdesk], false);
ok('缓存命中不重复请求', fetchCalls === mid, `第一次 +${mid - before}，第二次 +${fetchCalls - mid}`);

// 场景 5：空列表
ok('空已安装列表返回空', (await checkInstalledUpdates([], true)).length === 0);

console.log('\n' + '='.repeat(40));
if (fail === 0) { console.log(`ALL GREEN —— ${pass} 项通过`); process.exit(0); }
console.log(`FAILED —— ${fail} 失败`); fails.forEach(f => console.log('  ! ' + f)); process.exit(1);
