/**
 * 冒烟测试：覆盖数据完整性、版本比较、搜索、名称匹配、下载队列等核心逻辑。
 * 运行：npx tsx scripts/smoke-test.mts
 * 退出码 0 表示全部通过。
 */
import { APPS, CATEGORIES, searchApps, uniqueApps, appsOf } from '../src/data/apps';
import { compareVersion } from '../src/lib/updater';
import { pinyinInitials } from '../src/lib/pinyin';
import { normName } from '../src/lib/installed';

let pass = 0;
let fail = 0;
const fails: string[] = [];

function ok(name: string, cond: boolean, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; fails.push(name + (extra ? ` (${extra})` : '')); console.log(`  ✗ ${name} ${extra}`); }
}

console.log('\n=== 1. 数据完整性 ===');
const uniq = uniqueApps();
ok('唯一应用数 = 200', uniq.length === 200, `实际 ${uniq.length}`);
ok('分类数 = 14', CATEGORIES.length === 14, `实际 ${CATEGORIES.length}`);
ok('无重复 fullName', new Set(APPS.map(a => a.fullName)).size === APPS.length);
ok('每个应用只属于一个分类', APPS.length === uniq.length, `${APPS.length} vs ${uniq.length}`);
ok('所有应用有名称', uniq.every(a => a.name && a.name.trim()));
ok('所有应用有描述', uniq.every(a => a.description && a.description.length > 0));
ok('所有应用有历史更新日期', uniq.every(a => /^\d{4}-\d{2}-\d{2}$/.test(a.lastUpdate || '')), 
  uniq.find(a => !/^\d{4}-\d{2}-\d{2}$/.test(a.lastUpdate || ''))?.fullName || '');
ok('所有应用归类有效', uniq.every(a => CATEGORIES.some(c => c.id === a.category)));
ok('每个分类非空', CATEGORIES.every(c => appsOf(c.id).length > 0));
const withIcon = uniq.filter(a => a.iconUrl).length;
ok('图标覆盖率 ≥ 80%', withIcon / uniq.length >= 0.8, `${withIcon}/${uniq.length}`);

console.log('\n=== 2. 版本比较 ===');
ok('1.0.0 < 1.0.1', compareVersion('1.0.1', '1.0.0') > 0);
ok('1.10.0 > 1.9.0', compareVersion('1.10.0', '1.9.0') > 0);
ok('v1.2.3 == 1.2.3', compareVersion('v1.2.3', '1.2.3') === 0);
ok('2.0 == 2.0.0', compareVersion('2.0', '2.0.0') === 0);
ok('非数字段按 0 处理', compareVersion('1.x.0', '1.0.0') === 0);

console.log('\n=== 3. 拼音首字母 ===');
ok('终端 → zd', pinyinInitials('终端') === 'zd');
ok('文件管理 → wjgl', pinyinInitials('文件管理') === 'wjgl');
ok('蓝牙耳机管理 → lyejgl', pinyinInitials('蓝牙耳机管理') === 'lyejgl');
ok('英文被忽略', pinyinInitials('Termux 终端') === 'zd');

console.log('\n=== 4. 搜索 ===');
ok('中文名命中', searchApps('终端').some(a => a.name.includes('终端')));
ok('英文名命中', searchApps('termux').some(a => /termux/i.test(a.nameEn + a.fullName)));
ok('拼音 zd 命中终端类', searchApps('zd').length > 0, `命中 ${searchApps('zd').length}`);
ok('分类名可搜', searchApps('远程互联').length > 0, `命中 ${searchApps('远程互联').length}`);
ok('空查询返回空', searchApps('').length === 0);
ok('无结果查询返回空', searchApps('zzzqqqxxx不存在').length === 0);

console.log('\n=== 5. 名称归一化（已安装匹配）===');
ok('去括号', normName('Joplin (Beta)') === 'joplin');
ok('去空格标点', normName('Material Files') === 'materialfiles');
ok('保留中文', normName('Termux 终端') === 'termux终端');
ok('空串安全', normName('') === '');

console.log('\n=== 6. 数据分布合理性 ===');
const counts = CATEGORIES.map(c => ({ id: c.id, n: appsOf(c.id).length }));
ok('没有超大类（>45）', counts.every(c => c.n <= 45), counts.filter(c => c.n > 45).map(c => `${c.id}:${c.n}`).join(','));
ok('没有过小类（<3）', counts.every(c => c.n >= 3), counts.filter(c => c.n < 3).map(c => `${c.id}:${c.n}`).join(','));
ok('星标排序有效', uniq[0].stars >= uniq[uniq.length - 1].stars);

console.log('\n' + '='.repeat(40));
if (fail === 0) {
  console.log(`ALL GREEN —— ${pass} 项全部通过`);
  process.exit(0);
} else {
  console.log(`FAILED —— ${pass} 通过 / ${fail} 失败`);
  fails.forEach(f => console.log(`  ! ${f}`));
  process.exit(1);
}
