/** 收藏：localStorage 持久化，按 fullName 去重 */
const KEY = 'toolark-favorites';

export function getFavorites(): string[] {
  try {
    const s = localStorage.getItem(KEY);
    if (!s) return [];
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
  } catch { return []; }
}

export function isFavorite(fullName: string): boolean {
  return getFavorites().includes(fullName);
}

export function toggleFavorite(fullName: string): boolean {
  const list = getFavorites();
  const i = list.indexOf(fullName);
  if (i >= 0) list.splice(i, 1);
  else list.push(fullName);
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* 忽略 */ }
  return i < 0; // 返回新状态：true=已收藏
}
