import { OWNER, DATA_REPO } from './config.js';
import { keys, checkRepo, checkTmdb, loadData, saveData, putPoster, getPoster, searchFilm, filmDetail, tmdbImg } from './api.js';
import { TPL, cv, fd, fontsFor, blankPoster, cover, drawStory } from './story.js?v=5';

const $ = (s, r = document) => r.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const st = { data: null, q: '', from: '', to: '', tags: [], draft: null };
let run = 0;

// ---------- 小工具 ----------
const film = r => st.data.films[r.film] || { title: '（資料遺失）', original: '', year: '', cast: [] };
const sorted = () => [...st.data.records].sort((a, b) => b.date.localeCompare(a.date) || (b.created || '').localeCompare(a.created || ''));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => { const d = new Date; return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') };
const go = h => { if (location.hash === '#' + h) route(); else location.hash = h };
const split = t => [...new Set(String(t || '').split(/[、,，]/).map(s => s.trim()).filter(Boolean))];
const busy = t => { $('#busy').hidden = !t; $('#busyt').textContent = t || '' };
const ask = (msg, label, yes) => { $('#dmsg').textContent = msg; $('#dyes').textContent = label; $('#dlg').showModal(); $('#dyes').onclick = () => { $('#dlg').close(); yes() } };
const showErr = e => { if (!e.friendly) console.error(e); return e.friendly ? e.message : '發生未預期的問題，請重新整理後再試。' };
const load = src => new Promise((ok, no) => { const i = new Image; i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src });
const saveDraft = () => { try { st.draft ? localStorage.setItem('movielog.draft', JSON.stringify(st.draft)) : localStorage.removeItem('movielog.draft') } catch {} };
try { st.draft = JSON.parse(localStorage.getItem('movielog.draft')) } catch {}

const PA = 'M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.600z';
const SV = v => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PA}"/>${v ? `<svg width="${v * 24}" height="24" viewBox="0 0 ${v * 24} 24"><path class="on" d="${PA}"/></svg>` : ''}</svg>`;
const fillOf = (n, i) => Math.max(0, Math.min(1, n - i + 1));
const sv = n => [1, 2, 3, 4, 5].map(i => SV(fillOf(n, i))).join('');

// 圖片：TMDB 直接用網址；自己上傳的從私人 repo 讀取
const own = {};
const ownUrl = n => own[n] ||= getPoster(n).then(b => URL.createObjectURL(b)).catch(e => { delete own[n]; throw e });
const posterUrl = async (f, size) => tmdbImg(f.poster, size) || (f.file ? await ownUrl(f.file) : blankPoster(f.title));
const pic = (f, size, cls = '', alt = '', wide) => {
  const src = (wide && tmdbImg(f.backdrop, 'w1280')) || tmdbImg(f.poster, size) || (f.file ? '' : blankPoster(f.title));
  return `<img ${cls ? `class="${cls}"` : ''} crossorigin="anonymous" ${src ? `src="${esc(src)}"` : ''} ${!src ? `data-own="${esc(f.file)}"` : ''} data-t="${esc(f.title)}" alt="${esc(alt)}" ${wide ? '' : 'loading="lazy"'}>`;
};
const fillPics = () => app.querySelectorAll('img[data-own]').forEach(async i => { const n = i.dataset.own; i.removeAttribute('data-own'); try { i.src = await ownUrl(n) } catch { i.src = blankPoster(i.dataset.t) } });
app.addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && i.dataset.t && !i.dataset.bad) { i.dataset.bad = 1; i.src = blankPoster(i.dataset.t) } }, true);

async function commit(change, msg) { st.data = await saveData(change, msg) }
const prune = d => { const used = new Set(d.records.map(r => r.film)); for (const k in d.films) if (!used.has(k)) delete d.films[k] };

// ---------- 列表 ----------
function list() {
  if (!st.data.records.length) {
    app.innerHTML = `<div class="empty"><h1>還沒有記錄</h1><p style="margin-top:12px">從最近看的一部電影開始吧。</p><button class="hot" id="first">新增第一筆記錄</button></div>`;
    app.onclick = e => { if (e.target.id === 'first') go('new') }; return;
  }
  app.innerHTML = `<div id="last"></div><div class="filters"><div class="find"><input id="q" type="search" placeholder="搜尋片名" aria-label="搜尋片名"><button class="ic" id="cal" aria-label="依觀影日期區間篩選" aria-expanded="false" aria-controls="dates"><svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="14" rx="3"/><path d="M4 11h16M8 3v4M16 3v4"/></svg></button></div><div class="dates" id="dates" hidden><input id="from" type="date" aria-label="觀影日期起"><span>至</span><input id="to" type="date" aria-label="觀影日期迄"></div><div class="seg" id="pre"></div><div class="tags" id="tg" role="group" aria-label="依標籤篩選"></div><p class="sub" id="cnt" aria-live="polite"></p></div><div id="res"></div>`;
  const recs = st.data.records, years = [...new Set(recs.map(r => r.date.slice(0, 4)))].sort().reverse().slice(0, 3);
  const pres = [['all', '全部', '', ''], ...years.map(y => ['y' + y, y, `${y}-01-01`, `${y}-12-31`])];
  const L0 = sorted()[0], y0 = L0.date.slice(0, 4);
  $('#last').innerHTML = `<button class="last" data-id="${esc(L0.id)}"><span><span>最近看的</span><strong>${esc(film(L0).title)}</strong><span>${esc(fd(L0.date))}</span></span><span class="num"><strong>${recs.filter(r => r.date.startsWith(y0)).length}</strong><span>${esc(y0)} 年記錄</span></span></button>`;
  let shown = 60;
  const draw = () => {
    const cnt = {}; recs.forEach(r => r.tags.forEach(t => cnt[t] = (cnt[t] || 0) + 1)); st.tags = st.tags.filter(t => cnt[t]);
    const bad = st.from && st.to && st.from > st.to, k = st.q.trim().toLowerCase();
    const L = sorted().filter(r => { const f = film(r); return (!k || (f.title + ' ' + f.original).toLowerCase().includes(k)) && (!st.from || r.date >= st.from) && (!st.to || r.date <= st.to) && (!st.tags.length || r.tags.some(t => st.tags.includes(t))) });
    $('#pre').innerHTML = pres.map(p => `<button data-p="${esc(p[0])}" aria-pressed="${st.from === p[2] && st.to === p[3]}">${esc(p[1])}</button>`).join('');
    const sl = $('#tg').scrollLeft;
    $('#tg').innerHTML = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a.localeCompare(b, 'zh-Hant')).map(t => `<button class="chip" data-g="${esc(t)}" aria-pressed="${st.tags.includes(t)}">${esc(t)}（${cnt[t]}）</button>`).join('');
    $('#tg').hidden = !Object.keys(cnt).length; $('#tg').scrollLeft = sl;
    const cus = (st.from || st.to) && !pres.some(p => p[2] === st.from && p[3] === st.to);
    $('#cal').classList.toggle('hot', !!cus); if (cus) { $('#dates').hidden = false; $('#cal').setAttribute('aria-expanded', true) }
    $('#cnt').textContent = bad ? '起始日期晚於結束日期，請調整區間' : `${L.length} 筆記錄${st.tags.length > 1 ? '，符合任一標籤' : ''}`;
    $('#res').innerHTML = L.length ? `<div class="grid">${L.slice(0, shown).map(r => { const f = film(r); return `<button class="card" data-id="${esc(r.id)}">${pic(f, 'w500', '', f.title + ' 海報')}<strong>${esc(f.title)}</strong><span class="sub">${esc(fd(r.date))}</span></button>` }).join('')}</div>${L.length > shown ? '<div class="empty" style="padding:24px 0"><button id="more">顯示更多</button></div>' : ''}` : `<div class="empty"><p>沒有符合條件的記錄</p><button id="clr">清除篩選</button></div>`;
    fillPics();
  };
  for (const i of ['q', 'from', 'to']) { $('#' + i).value = st[i]; $('#' + i).oninput = e => { st[i] = e.target.value; draw() } }
  app.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cal') { const h = $('#dates').hidden = !$('#dates').hidden; b.setAttribute('aria-expanded', !h); return }
    if (b.id === 'more') { shown += 60; return draw() }
    if (b.dataset.g) { const g = b.dataset.g; st.tags = st.tags.includes(g) ? st.tags.filter(t => t !== g) : [...st.tags, g]; return draw() }
    if (b.dataset.id) return go('m-' + b.dataset.id);
    if (b.dataset.p || b.id === 'clr') { const v = pres.find(x => x[0] === (b.dataset.p || 'all')); if (b.id === 'clr') { st.q = ''; st.tags = [] } st.from = v[2]; st.to = v[3]; for (const i of ['q', 'from', 'to']) $('#' + i).value = st[i]; draw() }
  };
  draw();
}

// ---------- 詳細頁 ----------
function detail(r) {
  const f = film(r), same = sorted().filter(x => x.film === r.film).reverse(), nth = same.indexOf(r) + 1;
  app.innerHTML = `${pic(f, 'w780', 'hero', f.title + ' 主視覺', 1)}<div class="head"><p class="sub">${esc(fd(r.date))}</p><h1>${esc(f.title)}</h1><p class="sub">${esc(f.original)}</p><div class="pills"><span class="k">${esc(r.kind)}</span>${r.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div></div>
 <h2 class="tab">我的記錄</h2><div class="box"><dl><div><dt>觀影日期</dt><dd>${esc(fd(r.date))}${same.length > 1 ? `，第 ${nth} 次看` : ''}</dd></div><div><dt>觀影地點</dt><dd>${esc(r.kind)}${r.place ? '，' + esc(r.place) : ''}</dd></div><div><dt>評分</dt><dd>${r.rate ? `<span class="stars" role="img" aria-label="${+r.rate} 顆星">${sv(+r.rate)}</span> ${+r.rate}` : '未評分'}</dd></div>${r.who ? `<div><dt>一起看的人</dt><dd>${esc(r.who)}</dd></div>` : ''}</dl></div>
 <h2 class="tab">觀影心得</h2><div class="box"><p class="words">${esc(r.note || '還沒有寫心得')}</p></div>
 <h2 class="tab">電影資料</h2><div class="box film">${pic(f, 'w342', '', f.title + ' 海報')}<dl><div><dt>主要演員</dt><dd>${esc((f.cast || []).join('、') || '未填')}</dd></div><div><dt>上映年份</dt><dd>${esc(f.year || '未填')}</dd></div></dl></div>
 <p class="err" id="err" role="alert" style="margin-top:16px" hidden></p>
 <div class="row act"><button class="hot" id="st">製作限動圖</button><button id="ed">編輯</button><button class="plain warn" id="del">刪除</button></div>`;
  fillPics();
  app.onclick = e => {
    const i = e.target.id;
    if (i === 'st') go('story-' + r.id);
    if (i === 'ed') go('edit-' + r.id);
    if (i === 'del') {
      ask(`要刪除「${f.title}」${fd(r.date)} 的記錄嗎？`, '刪除', async () => {
        busy('正在刪除');
        try { await commit(d => { d.records = d.records.filter(x => x.id !== r.id); prune(d) }, `刪除：${f.title}`); go('list') }
        catch (x) { $('#err').textContent = showErr(x); $('#err').hidden = false }
        busy();
      });
    }
  };
}

// 串流平台的快速選項，依顯示順序
const PLATFORMS = ['Netflix', 'Disney+', 'Apple TV+', 'friDay影音', 'MOD'];

// ---------- 新增／編輯 ----------
let editing = null; // 編輯中尚未儲存的內容，查找電影後返回時沿用
function form(r, msg) {
  let d;
  if (r) { if (editing?.id !== r.id) editing = { ...r, title: film(r).title, tags: [...r.tags] }; d = editing }
  else d = st.draft ||= { title: '', date: today(), kind: '影院', place: '', rate: 0, who: '', tags: [], note: '' };
  const pool = [...new Set([...sorted().flatMap(x => x.tags), ...d.tags])];
  const keep = () => { if (!r) saveDraft() };
  const addTags = () => { for (const t of split($('#tags').value)) { if (!pool.includes(t)) pool.push(t); if (!d.tags.includes(t)) d.tags.push(t) } $('#tags').value = ''; keep() };
  app.innerHTML = `<form id="fm" novalidate>
 <div class="box"><label for="title">中文片名</label><input id="title" placeholder="輸入完整中文片名" autocomplete="off">${r ? '<p class="sub hint">選錯電影時，可以改片名後重新查找。</p><button type="button" id="refind" style="margin-top:10px">重新查找電影</button>' : ''}</div>
 <div class="box"><label for="date">觀影日期</label><input id="date" type="date"></div>
 <div class="box"><span class="lab">觀影地點</span><div class="two"><button type="button" class="chip" data-k="影院">影院</button><button type="button" class="chip" data-k="串流">串流</button></div><input id="place" style="margin-top:8px" aria-label="戲院或平台名稱"><div class="row" id="plat" role="group" aria-label="常見串流平台" style="margin-top:12px" hidden></div></div>
 <div class="box"><span class="lab">評分 <span class="opt">選填，點星星左半邊是半顆</span></span><div class="row rate" id="rate"></div></div>
 <div class="box"><label for="note">觀影心得 <span class="opt">選填</span></label><textarea id="note"></textarea></div>
 <div class="box"><label for="who">一起看的人 <span class="opt">選填</span></label><input id="who"></div>
 <div class="box"><label for="tags">標籤 <span class="opt">選填</span></label><div class="add"><input id="tags" placeholder="輸入新標籤" autocomplete="off"><button type="button" id="addtag">新增</button></div><p class="sub" style="margin:18px 0 10px" id="tl">點選既有標籤</p><div class="row" id="have" role="group" aria-labelledby="tl"></div></div>
 <p class="err" id="err" role="alert" hidden></p>
 <div class="row act" style="margin-top:4px"><button class="hot">${r ? '儲存變更' : '儲存並查找電影'}</button><button type="button" id="cancel">取消</button></div></form>`;
  const err = m => { $('#err').hidden = !m; $('#err').textContent = m || ''; if (m) $('#err').scrollIntoView({ block: 'center' }) };
  let openPlat = false; // 點過輸入框後才展開，之後保持展開，避免版面跳動
  const sync = () => {
    $('#have').innerHTML = pool.map((t, i) => `<button type="button" class="chip" data-h="${i}" aria-pressed="${d.tags.includes(t)}">${esc(t)}</button>`).join(''); $('#tl').hidden = !pool.length;
    app.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === d.kind));
    $('#place').placeholder = d.kind === '影院' ? '戲院名稱，例如 信義威秀（選填）' : '平台名稱，例如 Netflix（選填）';
    $('#plat').hidden = d.kind !== '串流' || !openPlat;
    $('#plat').innerHTML = PLATFORMS.map((p, i) => `<button type="button" class="chip" data-pl="${i}" aria-pressed="${d.place.trim() === p}">${esc(p)}</button>`).join('');
    $('#rate').innerHTML = [1, 2, 3, 4, 5].map(i => `<span class="s">${SV(fillOf(d.rate, i))}${[i - .5, i].map(v => `<button type="button" data-r="${v}" aria-label="${v} 顆星" aria-pressed="${v === d.rate}"></button>`).join('')}</span>`).join('') + `<output>${d.rate ? d.rate + ' 顆星' : '未評分'}</output>${d.rate ? '<button type="button" class="plain" data-r="0">清除</button>' : ''}`;
    keep();
  };
  for (const i of ['title', 'date', 'place', 'note', 'who']) { $('#' + i).value = d[i] || ''; $('#' + i).oninput = e => { d[i] = e.target.value; keep() } }
  $('#place').onfocus = () => { if (d.kind === '串流' && !openPlat) { openPlat = true; sync() } };
  $('#place').addEventListener('input', () => { if (openPlat) sync() });
  $('#tags').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); addTags(); sync() } };
  sync(); if (msg) err(msg);
  const values = () => ({ date: d.date, kind: d.kind, place: d.place.trim(), rate: d.rate, who: d.who.trim(), note: d.note.trim(), tags: [...d.tags] });
  const valid = () => { const m = !d.title.trim() ? '請輸入中文片名' : !d.date ? '請選擇觀影日期' : ''; err(m); if (!m) addTags(); return !m };
  app.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'addtag') { addTags(); sync(); $('#tags').focus() }
    if (b.dataset.h) { const t = pool[b.dataset.h]; d.tags = d.tags.includes(t) ? d.tags.filter(x => x !== t) : [...d.tags, t]; sync(); $(`[data-h="${b.dataset.h}"]`).focus({ preventScroll: true }) }
    if (b.dataset.pl) { const p = PLATFORMS[b.dataset.pl]; d.place = d.place.trim() === p ? '' : p; $('#place').value = d.place; $('#place').blur(); sync() }
    if (b.dataset.k) { d.kind = b.dataset.k; sync() }
    if (b.dataset.r) { d.rate = +b.dataset.r; sync(); $('#rate [aria-pressed=true]')?.focus({ preventScroll: true }) }
    if (b.id === 'refind' && valid()) find(d.title.trim(), values(), r, true);
    if (b.id === 'cancel') { if (r) { editing = null; go('m-' + r.id) } else { st.draft = null; saveDraft(); go('list') } }
  };
  $('#fm').onsubmit = async e => {
    e.preventDefault(); if (!valid()) return;
    if (!r || d.title.trim() !== film(r).title) return find(d.title.trim(), values(), r);
    store(r, r.film, null, values());
  };
}
// 寫入記錄；newFilm 為 null 時沿用既有電影資料
async function store(r, key, newFilm, v, file) {
  const id = r?.id || uid('r'), title = newFilm?.title || film({ film: key }).title;
  busy('正在存到 GitHub');
  try {
    if (file) await putPoster(newFilm.file, file);
    await commit(d => {
      if (newFilm) d.films[key] = newFilm;
      const x = d.records.find(x => x.id === id);
      if (x) Object.assign(x, v, { film: key }); else d.records.push({ id, film: key, ...v, created: new Date().toISOString() });
      prune(d);
    }, `${r ? '修改' : '新增'}：${title}`);
    if (r) editing = null; else { st.draft = null; saveDraft() }
    busy(); go('m-' + id);
  } catch (x) { busy(); form(r, showErr(x) + ' 你填的內容都還在。') }
}
async function pick(r, id, v) {
  busy('正在補齊電影資料');
  let f; try { f = await filmDetail(id) } catch (x) { busy(); return form(r, showErr(x) + ' 你填的內容都還在。') }
  await store(r, 't' + f.tmdb, f, v);
}
async function find(t, v, r, choose) {
  const me = ++run; busy(`正在查找「${t}」`);
  let res; try { res = await searchFilm(t) } catch (x) { busy(); if (me === run) form(r, showErr(x) + ' 你填的內容都還在。'); return }
  busy(); if (me !== run) return;
  if (res.exact.length === 1 && !choose) return pick(r, res.exact[0].id, v);
  const L = choose || !res.exact.length ? res.all : res.exact;
  if (!L.length) return manual(t, v, r, 1);
  scrollTo(0, 0);
  app.innerHTML = `<h1>你看的是哪一部？</h1><p class="sub" style="margin-top:8px">${res.exact.length > 1 && !choose ? `找到 ${L.length} 部同名電影` : res.exact.length ? `找到 ${L.length} 部相關的電影` : '沒有片名完全相同的電影，這些比較接近'}，選一部後就會建檔。</p>${L.map(m => `<button class="pick" data-f="${+m.id}">${pic(m, 'w185')}<span><strong>${esc(m.title)}${m.year ? `（${esc(m.year)}）` : ''}</strong><br><span class="sub">${esc(m.original)}</span></span></button>`).join('')}<div class="row act"><button id="man">都不是，手動填寫</button><button id="back">返回修改</button></div>`;
  app.onclick = e => { const b = e.target.closest('button'); if (b?.dataset.f) pick(r, b.dataset.f, v); if (b?.id === 'man') manual(t, v, r); if (b?.id === 'back') form(r) };
}
function manual(t, v, r, none) {
  scrollTo(0, 0);
  app.innerHTML = `<h1>${none ? '查不到這部電影' : '手動填寫電影資料'}</h1><p class="sub" style="margin-top:8px">你可以自己填寫，或返回檢查片名。你的觀影心得等內容都有保留。</p><form id="mf" style="margin-top:16px"><div class="box"><label for="mt">中文片名</label><input id="mt" value="${esc(t)}"></div><div class="box"><label for="mo">原文片名 <span class="opt">選填</span></label><input id="mo"></div><div class="box"><label for="mc">主要演員 <span class="opt">選填，用頓號分隔</span></label><input id="mc"></div><div class="box"><label for="my">上映年份 <span class="opt">選填</span></label><input id="my" inputmode="numeric" maxlength="4"></div><div class="box"><label for="mi">海報圖片 <span class="opt">選填</span></label><input id="mi" type="file" accept="image/*"></div><p class="err" id="err" role="alert" hidden></p><div class="row act"><button class="hot">建立記錄</button><button type="button" id="back">返回修改片名</button></div></form>`;
  app.onclick = e => { if (e.target.id === 'back') form(r) };
  $('#mf').onsubmit = async e => {
    e.preventDefault();
    const key = uid('c'), f = { title: $('#mt').value.trim() || t, original: $('#mo').value.trim(), year: $('#my').value.trim(), cast: split($('#mc').value), poster: '', backdrop: '' }, up = $('#mi').files[0];
    let blob;
    if (up) try {
      const u = URL.createObjectURL(up), i = await load(u), c = cv(800, 1200); cover(c.getContext('2d'), i, 0, 0, 800, 1200); URL.revokeObjectURL(u);
      blob = await new Promise(k => c.toBlob(k, 'image/jpeg', .88)); f.file = key + '.jpg';
    } catch { $('#err').textContent = '這張圖片讀不出來，請改用 JPG 或 PNG。'; $('#err').hidden = false; return }
    store(r, key, f, v, blob);
  };
}

// ---------- 限動圖 ----------
function storyView(r) {
  const f = film(r), o = { text: r.note.split('\n')[0], rate: true, place: true, who: false }; let n = 0, tm, all = [], post, turn = 0;
  const canShare = (() => { try { return navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }) && matchMedia('(pointer:coarse)').matches } catch { return false } })();
  app.innerHTML = `<div class="story"><img id="big" alt="限動圖預覽"><div class="panel"><div class="box"><span class="lab">模板</span><div class="tpl">${TPL.map((t, i) => `<button data-n="${i}" aria-pressed="${!i}"><img alt="">${t}</button>`).join('')}</div></div><div class="box"><label for="tx">限動上的文字</label><textarea id="tx"></textarea><p class="sub hint">這裡的修改只影響圖片，不會改到原本的心得。電影票根模板不放心得。</p></div><div class="box"><span class="lab">顯示項目</span><div class="row">${[['rate', '評分'], ['place', '地點'], ['who', '一起看的人']].map(([k, t]) => `<button class="chip" data-o="${k}" aria-pressed="${o[k]}">${t}</button>`).join('')}</div></div><p class="err" id="err" role="alert" hidden></p><div class="row act" style="margin-top:4px">${canShare ? '<button class="hot" id="share">分享或存到相簿</button>' : ''}<button class="${canShare ? '' : 'hot'}" id="dl">下載圖片</button></div></div></div>`;
  $('#tx').value = o.text; const me = ++run;
  const draw = async () => {
    const mine = ++turn;
    if (!post) { try { post = await load(await posterUrl(f, 'w780')) } catch { post = await load(blankPoster(f.title)); if (me === run) { $('#err').textContent = '海報載入失敗，先用文字底圖代替。重新整理後可以再試。'; $('#err').hidden = false } } }
    await fontsFor(f.title + f.original + r.place + r.who + o.text);
    if (me !== run || mine !== turn) return;
    all = TPL.map((_, i) => drawStory(r, f, post, i, o)); show();
  };
  const show = () => { if (!all.length) return; $('#big').src = all[n].toDataURL('image/jpeg', .92); app.querySelectorAll('.tpl button').forEach((b, i) => { $('img', b).src = all[i].toDataURL('image/jpeg', .6); b.setAttribute('aria-pressed', i === n) }) };
  // 先備好檔案：iPhone 的分享必須在點擊當下立刻呼叫
  const file = () => { const s = atob(all[n].toDataURL('image/jpeg', .92).split(',')[1]); return new File([Uint8Array.from(s, c => c.charCodeAt(0))], `${f.title.replace(/[\\/:*?"<>|]/g, '')}-${r.date}.jpg`, { type: 'image/jpeg' }) };
  $('#tx').oninput = e => { o.text = e.target.value.trim(); clearTimeout(tm); tm = setTimeout(draw, 250) };
  app.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.n) { n = +b.dataset.n; show() }
    if (b.dataset.o) { o[b.dataset.o] = !o[b.dataset.o]; b.setAttribute('aria-pressed', o[b.dataset.o]); draw() }
    if (b.id === 'dl' && all.length) { const x = file(), a = document.createElement('a'); a.href = URL.createObjectURL(x); a.download = x.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) }
    if (b.id === 'share' && all.length) navigator.share({ files: [file()] }).catch(x => { if (x.name !== 'AbortError') { $('#err').textContent = '無法開啟分享，請改用「下載圖片」。'; $('#err').hidden = false } });
  };
  draw();
}

// ---------- 管理標籤 ----------
function tagsView(edit, msg, val) {
  const cnt = {}; st.data.records.forEach(r => r.tags.forEach(t => cnt[t] = (cnt[t] || 0) + 1));
  const L = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a.localeCompare(b, 'zh-Hant'));
  app.innerHTML = (msg ? `<p class="err" role="alert">${esc(msg)}</p>` : '') + (L.length ? `<p class="sub" style="margin-bottom:16px">修改會套用到所有用到這個標籤的記錄。改成已有的名稱，兩個標籤就會合併。</p><div class="box taglist">${L.map((t, i) => t === edit
    ? `<form id="tf"><label for="tn">「${esc(t)}」改成</label><input id="tn" autocomplete="off"><p class="err" id="err" role="alert" hidden></p><div class="row"><button class="hot">儲存</button><button type="button" id="tc">取消</button></div></form>`
    : `<div class="tagrow"><span><strong>${esc(t)}</strong><span class="sub">${cnt[t]} 筆記錄</span></span><button data-e="${i}" aria-label="修改標籤 ${esc(t)}">改名</button><button class="plain warn" data-d="${i}" aria-label="刪除標籤 ${esc(t)}">刪除</button></div>`).join('')}</div>` : '<div class="empty"><p>還沒有標籤。新增或編輯記錄時可以加上標籤。</p></div>');
  // to 為 null 代表刪除
  const apply = async (from, to) => {
    const swap = a => [...new Set(a.flatMap(t => t === from ? (to === null ? [] : [to]) : [t]))], me = run;
    busy(to === null ? '正在刪除標籤' : '正在更新標籤');
    try {
      await commit(d => d.records.forEach(r => r.tags = swap(r.tags)), to === null ? `刪除標籤：${from}` : `標籤改名：${from} → ${to}`);
      st.tags = swap(st.tags); if (st.draft?.tags) { st.draft.tags = swap(st.draft.tags); saveDraft() }
      busy(); if (me === run) tagsView();
    } catch (x) { busy(); if (me === run) tagsView(to === null ? null : from, showErr(x) + ' 標籤沒有變動。', to) }
  };
  app.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.e) tagsView(L[b.dataset.e]);
    if (b.id === 'tc') tagsView();
    if (b.dataset.d) { const t = L[b.dataset.d]; ask(`要刪除標籤「${t}」嗎？會從 ${cnt[t]} 筆記錄上移除，記錄本身會保留。`, '刪除', () => apply(t, null)) }
  };
  if ($('#tf')) {
    $('#tn').value = val || edit; $('#tn').focus();
    $('#tf').onsubmit = e => {
      e.preventDefault(); const to = $('#tn').value.trim();
      const m = !to ? '請輸入標籤名稱。' : /[、,，]/.test(to) ? '標籤名稱不能有頓號或逗號。' : '';
      if (m) { $('#err').textContent = m; $('#err').hidden = false; return }
      if (to === edit) return tagsView();
      if (cnt[to]) return ask(`已經有「${to}」這個標籤了。要把「${edit}」併入「${to}」嗎？合併後無法自動分開。`, '合併', () => apply(edit, to));
      apply(edit, to);
    };
  }
}

// ---------- 設定 ----------
function settings(msg) {
  const has = keys.get('gh') && keys.get('tmdb');
  app.innerHTML = `${msg ? `<p class="err" role="alert">${esc(msg)}</p>` : ''}<div class="box"><p>${has ? '這台裝置已經設定好了。要更換時，在下面貼上新的，留空就沿用原本的。' : '每台裝置只需設定一次。內容只存在這台裝置的瀏覽器，請不要在共用電腦上設定。'}</p><form id="sf" style="margin-top:20px" autocomplete="off"><div><label for="s1">GitHub 權杖</label><input id="s1" type="password" autocomplete="off" placeholder="${keys.get('gh') ? '已設定' : 'github_pat_ 開頭'}"><p class="sub hint">只需要 ${esc(OWNER)}/${esc(DATA_REPO)} 這個 repo 的 Contents 讀寫權限。</p></div><div><label for="s2">TMDB 金鑰</label><input id="s2" type="password" autocomplete="off" placeholder="${keys.get('tmdb') ? '已設定' : 'API 金鑰或讀取權杖都可以'}"></div><p class="err" id="err" role="alert" hidden></p><div class="row act" style="margin-top:4px"><button class="hot">檢查並儲存</button></div></form></div>
 ${has ? '<h2 class="tab">標籤</h2><div class="box"><p>修改標籤文字、合併或刪除標籤。</p><button id="gotags" style="margin-top:16px">管理標籤</button></div>' : ''}
 ${keys.get('gh') || keys.get('tmdb') ? '<h2 class="tab">清除這台裝置的設定</h2><div class="box"><p>只會移除這個瀏覽器裡的權杖、金鑰和草稿，GitHub 上的記錄不受影響。</p><button id="wipe" style="margin-top:16px">清除設定</button></div>' : ''}
 <h2 class="tab">電影資料來源</h2><div class="box credit"><img src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB"><p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p><p class="sub">本網站使用 TMDB API，但未經 TMDB 認可或認證。</p></div>`;
  $('#sf').onsubmit = async e => {
    e.preventDefault(); const a = $('#s1').value.trim() || keys.get('gh'), b = $('#s2').value.trim() || keys.get('tmdb');
    const err = m => { $('#err').textContent = m; $('#err').hidden = !m };
    if (!a || !b) return err('兩個欄位都要填寫。');
    err(''); busy('正在檢查連線');
    try { await checkRepo(a); await checkTmdb(b); keys.set('gh', a); keys.set('tmdb', b); st.data = (await loadData()).data; busy(); go('list') }
    catch (x) { busy(); err(showErr(x)) }
  };
  app.onclick = e => { if (e.target.id === 'gotags') go('tags'); if (e.target.id === 'wipe') { keys.set('gh', ''); keys.set('tmdb', ''); st.draft = null; saveDraft(); st.data = null; go('setup') } };
}

// ---------- 切換畫面 ----------
async function route() {
  const me = ++run; app.onclick = null; if ($('#dlg').open) $('#dlg').close();
  const h = location.hash.slice(1), ready = keys.get('gh') && keys.get('tmdb');
  const head = (v, t) => { document.body.dataset.v = v; $('#ttl').textContent = t; $('#back0').style.visibility = '' };
  scrollTo(0, 0);
  if (!ready || h === 'setup') { head('setup', ready ? '設定' : "Z's Movie Log"); if (!ready) $('#back0').style.visibility = 'hidden'; $('#back0').onclick = () => go('list'); return settings() }
  if (!st.data) {
    head('list', "Z's Movie Log"); app.innerHTML = `<div class="empty" role="status"><div class="spin"></div><p>正在讀取記錄</p></div>`;
    try { const x = await loadData(); if (me !== run) return; st.data = x.data }
    catch (x) { if (me !== run) return; app.innerHTML = `<p class="err" role="alert">${esc(showErr(x))}</p><div class="row"><button id="again">再試一次</button><button id="gs">前往設定</button></div>`; app.onclick = e => { if (e.target.id === 'again') route(); if (e.target.id === 'gs') go('setup') }; return }
  }
  const m = h.match(/^(m|edit|story)-(\w+)$/), r = m && st.data.records.find(x => x.id === m[2]), v = r ? m[1] : h === 'new' || h === 'tags' ? h : 'list';
  head(v, { list: "Z's Movie Log", m: '', edit: '編輯記錄', story: '製作限動圖', new: '新增記錄', tags: '管理標籤' }[v]);
  if (v !== 'edit') editing = null;
  $('#back0').onclick = () => go(v === 'edit' || v === 'story' ? 'm-' + r.id : v === 'tags' ? 'setup' : 'list');
  if (v === 'm') detail(r); else if (v === 'edit') form(r); else if (v === 'story') storyView(r); else if (v === 'new') form(); else if (v === 'tags') tagsView(); else list();
}
$('#tonew').onclick = () => go('new'); $('#toset').onclick = () => go('setup'); $('#dno').onclick = () => $('#dlg').close();
addEventListener('hashchange', route);
// 從背景回來時同步其他裝置的新記錄
let seen = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { seen = Date.now(); return }
  if (!st.data || Date.now() - seen < 60000 || document.body.dataset.v !== 'list') return;
  try { const x = await loadData(); if (document.body.dataset.v === 'list' && JSON.stringify(x.data) !== JSON.stringify(st.data)) { st.data = x.data; const y = scrollY; list(); scrollTo(0, y) } } catch {}
});
route();
