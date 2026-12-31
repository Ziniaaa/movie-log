// 與 GitHub（儲存記錄）和 TMDB（查找電影）的連線
import { OWNER, DATA_REPO } from './config.js';

const KEYS = { gh: 'movielog.gh', tmdb: 'movielog.tmdb' };
export const keys = {
  get(k) { try { return localStorage.getItem(KEYS[k]) || '' } catch { return '' } },
  set(k, v) { v ? localStorage.setItem(KEYS[k], v) : localStorage.removeItem(KEYS[k]) },
};
const fail = (msg, code) => Object.assign(new Error(msg), { code, friendly: true });
async function call(url, opt, who) {
  try { return await fetch(url, opt) } catch { throw fail(`連不上 ${who}，請檢查網路後再試一次。`, 'net') }
}

// ---------- GitHub ----------
const BASE = `https://api.github.com/repos/${OWNER}/${DATA_REPO}`;
const gh = (path, opt = {}, token = keys.get('gh')) => call(BASE + path, {
  cache: 'no-store', ...opt,
  headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...opt.headers },
}, 'GitHub');
function ghError(r) {
  if (r.status === 401) return fail('GitHub 權杖無效或已過期，請到設定頁更新。', 'auth');
  if (r.status === 403 || r.status === 429) return fail('GitHub 拒絕了這次操作。請確認權杖有這個 repo 的 Contents 讀寫權限，或稍後再試。', 'auth');
  if (r.status === 404) return fail(`找不到 ${OWNER}/${DATA_REPO}，或權杖沒有它的權限。`, 'auth');
  return fail(`GitHub 回應異常（${r.status}），請稍後再試。`, 'gh');
}
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s) };
const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0));

export async function checkRepo(token) {
  const r = await gh('', {}, token);
  if (!r.ok) throw ghError(r);
  const j = await r.json();
  if (!j.private) throw fail(`${OWNER}/${DATA_REPO} 目前是公開的，任何人都看得到你的記錄。請先改成 Private。`, 'public');
}
const EMPTY = () => ({ version: 1, records: [], films: {} });
export async function loadData() {
  const r = await gh('/contents/data.json');
  if (r.status === 404) { await checkRepo(keys.get('gh')); return { data: EMPTY(), sha: null } }
  if (!r.ok) throw ghError(r);
  const j = await r.json();
  let text;
  if (j.content) text = new TextDecoder().decode(unb64(j.content));
  else { const raw = await gh('/contents/data.json', { headers: { Accept: 'application/vnd.github.raw+json' } }); if (!raw.ok) throw ghError(raw); text = await raw.text() }
  let data;
  try { data = JSON.parse(text) } catch { throw fail('記錄檔 data.json 的格式損壞。請到 GitHub 的修改歷史還原前一版，網站不會覆寫它。', 'bad') }
  if (!Array.isArray(data.records) || !data.films) throw fail('記錄檔 data.json 的內容不完整，網站不會覆寫它。', 'bad');
  return { data, sha: j.sha };
}
// change(data) 會套用在最新版本上；其他裝置剛好也存檔時，會重新讀取再試
export async function saveData(change, message) {
  for (let i = 0; i < 4; i++) {
    const { data, sha } = await loadData();
    change(data);
    const body = { message, content: b64(new TextEncoder().encode(JSON.stringify(data, null, 1))) };
    if (sha) body.sha = sha;
    const r = await gh('/contents/data.json', { method: 'PUT', body: JSON.stringify(body) });
    if (r.ok) return data;
    if (r.status !== 409 && r.status !== 422) throw ghError(r);
    await new Promise(k => setTimeout(k, 400 * (i + 1)));
  }
  throw fail('其他裝置正在同時存檔，請稍後再試一次。', 'busy');
}
export async function putPoster(name, blob) {
  const r = await gh(`/contents/posters/${name}`, { method: 'PUT', body: JSON.stringify({ message: '上傳海報', content: b64(new Uint8Array(await blob.arrayBuffer())) }) });
  if (!r.ok) throw ghError(r);
}
export async function getPoster(name) {
  const r = await gh(`/contents/posters/${name}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
  if (!r.ok) throw ghError(r);
  return new Blob([await r.arrayBuffer()], { type: 'image/jpeg' });
}

// ---------- TMDB ----------
async function tmdb(path, params = {}, key = keys.get('tmdb')) {
  const u = new URL('https://api.themoviedb.org/3' + path), headers = { Accept: 'application/json' };
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (/^[0-9a-f]{32}$/i.test(key)) u.searchParams.set('api_key', key); else headers.Authorization = `Bearer ${key}`;
  const r = await call(u, { headers }, 'TMDB');
  if (r.status === 401) throw fail('TMDB 金鑰無效，請到設定頁更新。', 'tmdb');
  if (r.status === 429) throw fail('TMDB 查詢太頻繁，請等幾秒再試。', 'tmdb');
  if (!r.ok) throw fail(`TMDB 回應異常（${r.status}），請稍後再試。`, 'tmdb');
  return r.json();
}
export const checkTmdb = key => tmdb('/configuration', {}, key);
const norm = s => (s || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
export async function searchFilm(title) {
  const j = await tmdb('/search/movie', { query: title, language: 'zh-TW', region: 'TW', include_adult: 'false' });
  const all = j.results.map(m => ({ id: m.id, title: m.title, original: m.original_title, year: (m.release_date || '').slice(0, 4), poster: m.poster_path }));
  return { exact: all.filter(m => norm(m.title) === norm(title)), all: all.slice(0, 10) };
}
export async function filmDetail(id) {
  const m = await tmdb(`/movie/${Number(id)}`, { language: 'zh-TW', append_to_response: 'credits' });
  const han = /[\u4e00-\u9fff\u3040-\u30ff]/;
  return {
    tmdb: m.id, title: m.title, original: m.original_title, year: (m.release_date || '').slice(0, 4),
    cast: (m.credits?.cast || []).slice(0, 5).map(c => han.test(c.name) ? c.name : han.test(c.original_name) ? c.original_name : c.name),
    poster: m.poster_path || '', backdrop: m.backdrop_path || '',
  };
}
export const tmdbImg = (path, size) => /^\/[\w.-]+$/.test(path || '') ? `https://image.tmdb.org/t/p/${size}${path}` : '';
