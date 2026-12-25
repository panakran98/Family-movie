import { cloud, localStore, cloudStore, cloudAuth } from './store.js';

const $ = i => document.getElementById(i), FORMATS = ['DVD', 'Blu-ray', '4K Blu-ray', 'VHS', 'VCD', 'Digital file', 'Other'],
  GENRES = ['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'Greek cinema', 'Horror', 'Musical', 'Romance', 'Science fiction', 'Thriller', 'War', 'Western'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const norm = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h };
const col = new Intl.Collator(['el', 'en'], { numeric: true, sensitivity: 'base' }), wait = ms => new Promise(r => setTimeout(r, ms));
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(16).padStart(2, '0')).join('');
let db = null, auth = null, user = null, raw = null, places = null, movies = [], byId = new Map(), ready = false, dead = false;
let S = { view: 'shelf', lent: false, place: '', format: '', genre: '', sort: 'title' }, shown = 100, selecting = false, picked = new Set(), editing = null, busy = false, undoFn = null, tt;
let last = { place: '', spot: '', format: 'DVD' };
let gate = '', plan = null, spot = '', editMap = false, zoom = 1, drag = null, seek = false;
try { Object.assign(last, JSON.parse(localStorage.getItem('last') || '{}')); S.view = localStorage.getItem('view') || 'shelf' } catch { }
const plist = () => [...(places || new Map())].map(([id, p]) => ({ id, name: String(p.name || 'Unnamed'), p })).sort((a, b) => col.compare(a.name, b.name));
const pname = m => places?.get(m.place)?.name || '';
const where = m => [pname(m) || 'No place yet', m.spot].filter(Boolean).join(', ');

/* saving */
async function w(fn) { for (let i = 0; ; i++)try { return await fn() } catch (e) { if (i > 4 || !['resource-exhausted', 'unavailable'].includes(e?.code)) throw e; await wait(700 * 2 ** i + Math.random() * 400) } }
function why(e) { return { 'permission-denied': 'Not saved. This Google account is not allowed to change the collection.', 'resource-exhausted': 'Not saved. Today’s free limit is used up. Try again tomorrow.', 'local-full': 'Not saved. This browser has no more room.' }[e?.code] || 'Not saved. Check your connection and try again.' }
async function pool(items, fn) { const q = [...items], bad = []; let err; await Promise.all([1, 2, 3, 4].map(async () => { while (q.length) { const x = q.shift(); try { await w(() => fn(x)) } catch (e) { bad.push(x); err = e } } })); return { bad, err } }
function toast(t, undo) { clearTimeout(tt); $('tMsg').textContent = t; undoFn = undo || null; $('tUndo').hidden = !undo; const o = $('toast'); try { o.hidePopover() } catch { } try { o.showPopover() } catch { } tt = setTimeout(() => { try { o.hidePopover() } catch { } }, undo ? 9000 : 4500) }
$('tUndo').onclick = async () => { const f = undoFn; undoFn = null; if (f) try { await f(); toast('Restored.') } catch (e) { toast(why(e)) } };
async function getPlace(p) { const v = $(p + 'Place').value; if (v !== '+') return v; const name = $(p + 'New').value.trim(); if (!name) return ''; const old = plist().find(x => norm(x.name) === norm(name)); if (old) return old.id; const id = newId(); await w(() => db.set('places', id, { name })); return id }
async function removeMovies(list) { const keep = list.map(m => ({ id: m.id, d: m.d })); const r = await pool(keep, x => db.remove('movies', x.id)); const gone = keep.filter(x => !r.bad.includes(x)); if (r.err) toast(why(r.err)); else toast(gone.length === 1 ? 'Deleted “' + gone[0].d.title + '”.' : 'Deleted ' + gone.length + ' movies.', async () => { const u = await pool(gone, x => db.set('movies', x.id, x.d)); if (u.err) throw u.err }) }

/* reading */
function rebuild() {
  movies = raw || []; byId = new Map(movies.map(m => [m.id, m]));
  for (const m of movies) m.key = norm([m.title, m.alt, m.year, m.people, m.genre, m.notes, m.lent, m.club, m.spot, pname(m)].join(' '));
  for (const id of picked) if (!byId.has(id)) picked.delete(id);
  ready = places !== null && raw !== null;
}
let raf = 0; const paint = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; rebuild(); render() }) };
const opt = (v, t, s) => `<option value="${esc(v)}"${v === s ? ' selected' : ''}>${esc(t)}</option>`;
function fill(el, html) { if (el.dataset.h !== html) { const v = el.value; el.innerHTML = html; el.dataset.h = html; if ([...el.options].some(o => o.value === v)) el.value = v } }
function placeOpts(el) { fill(el, opt('', 'No place yet') + plist().map(p => opt(p.id, p.name)).join('') + (el.id === 'pickPlace' ? '' : opt('+', 'New place…'))) }
const uniq = k => [...new Set(movies.map(m => m[k]).filter(Boolean))].sort(col.compare);
function filtered() {
  const t = norm($('q').value).split(' ').filter(Boolean);
  const r = movies.filter(m => t.every(x => m.key.includes(x)) && (!S.lent || m.lent) && (!S.place || (S.place === '-' ? !pname(m) : m.place === S.place)) && (!S.format || m.format === S.format) && (!S.genre || m.genre === S.genre) && (!S.seen || (S.seen === 'yes') === Boolean(m[seenKey()])));
  const by = { title: (a, b) => col.compare(a.title, b.title), added: (a, b) => String(b.added || '').localeCompare(String(a.added || '')), year: (a, b) => (b.year || 0) - (a.year || 0) || col.compare(a.title, b.title) }[S.sort];
  if (t.length) { const s = t.join(' '), rk = m => norm(m.title).startsWith(s) || norm(m.alt).startsWith(s) ? 0 : (norm(m.title) + ' ' + norm(m.alt)).includes(s) ? 1 : 2; return r.sort((a, b) => rk(a) - rk(b) || by(a, b)) }
  return r.sort(by);
}
const spine = m => `<button class="spine c${hash(m.title) % 8} ${m.format === 'VHS' ? 'vhs' : /Blu/.test(m.format) ? 'blu' : ''} ${m.lent ? 'out' : ''}" data-m="${esc(m.id)}" title="${esc(m.title + (m.lent ? ' (lent to ' + m.lent + ')' : ''))}"><b>${esc(m.title)}</b></button>`;
const oneShelf = (id, name, a) => { a.sort((x, y) => col.compare(x.spot || '', y.spot || '') || col.compare(x.title, y.title)); return `<section class="shelf"><div class="sh"><h2>${esc(name)}</h2><span>${a.length}</span>${a.length ? `<button data-p="${esc(id)}">See list</button>` : ''}</div><div class="rack">${a.slice(0, 60).map(spineWithTag).join('') || '<p>Nothing here yet</p>'}${a.length > 60 ? `<button data-p="${esc(id)}" style="align-self:center;flex:none;margin-left:10px">${a.length - 60} more</button>` : ''}</div></section>` };
function shelves() {
  const g = new Map(plist().map(p => [p.id, []])), none = [];
  for (const m of movies) (g.get(m.place) || none).push(m);
  return (none.length ? oneShelf('-', 'No place yet', none) : '') + plist().map(p => oneShelf(p.id, p.name, g.get(p.id))).join('');
}
function list() {
  const a = filtered(); if (!a.length) return `<p>No movie matches. ${$('q').value.trim() ? '<button data-a="new">Add “' + esc($('q').value.trim()) + '”</button> ' : ''}<button data-a="clear">Clear search and filters</button></p>`;
  return `<p class="hint" style="margin-bottom:8px">${a.length} ${a.length === 1 ? 'movie' : 'movies'}</p><ul class="rows">` + a.slice(0, shown).map(m => `<li>${selecting ? `<input type="checkbox" data-c="${esc(m.id)}" aria-label="Select ${esc(m.title)}"${picked.has(m.id) ? ' checked' : ''}>` : ''}<button class="row" data-m="${esc(m.id)}"><span><strong>${esc(m.title)}</strong><small>${esc([m.alt, m.year, m.format, m.genre].filter(Boolean).join(' · '))}</small></span><span>${m.lent ? `<span class="lent">Lent to ${esc(m.lent)}</span>` : ''}<span class="at" style="display:block">${esc(pname(m) || 'No place yet')}</span><small>${esc(m.spot)}</small></span></button>${selecting ? '' : seenButton(m)}${imdbUrl(m.imdb) ? `<a class="imdb" href="${imdbUrl(m.imdb)}" target="_blank" rel="noopener">IMDb</a>` : ''}</li>`).join('') + `</ul>${a.length > shown ? '<button data-a="more">Show more</button>' : ''}`;
}
const emptyHtml = `<div class="empty"><div><h2>The shelves are empty</h2><p>Start with one shelf. Give the place a name, such as “Living room, TV cabinet”, then add what is on it.</p><div><button class="go" data-a="bulk">Add a whole shelf</button><button data-a="one">Add one movie</button></div></div><div class="rack" aria-hidden="true">${[2, 0, 4, 1, 3, 5, 7, 6].map((c, i) => `<span class="spine c${c} ${i % 3 === 1 ? 'vhs' : i % 4 === 2 ? 'blu' : ''}"></span>`).join('')}</div></div>`;
function render() {
  const any = movies.length > 0, filt = $('q').value.trim() || S.lent || S.place || S.format || S.genre || S.seen, asList = selecting || filt || S.view === 'list', onMap = S.view === 'map' && !selecting && !dead && ready;
  if (dead) $('sum').textContent = dead;
  else if (!ready && !any) $('sum').textContent = 'Opening the collection…';
  else { const l = movies.filter(m => m.lent).length; $('sum').textContent = movies.length + (movies.length === 1 ? ' movie' : ' movies') + ' in ' + (places?.size || 0) + (places?.size === 1 ? ' place' : ' places') + (l ? ', ' + l + ' lent out' : '') }
  $('bar').hidden = !ready || !!dead || (!any && !places.size && !plan && S.view !== 'map'); for (const i of ['fPlace', 'fFormat', 'fGenre', 'fSeen', 'lentBtn']) $(i).hidden = !any; $('foot').hidden = !user && (!ready || !!dead); $('csvBtn').hidden = $('placesBtn').hidden = !any && !places?.size; $('impBtn').hidden = !ready || !!dead; $('outBtn').hidden = !user; $('who').textContent = user ? 'Signed in as ' + user.email : cloud ? '' : 'Saved in this browser only';
  $('addBtn').disabled = $('bulkBtn').disabled = !db || dead;
  fill($('fPlace'), opt('', 'All places') + plist().map(p => opt(p.id, p.name)).join('') + opt('-', 'No place yet')); $('fPlace').value = S.place;
  fill($('fFormat'), opt('', 'All formats') + uniq('format').map(x => opt(x, x)).join('')); $('fFormat').value = S.format;
  fill($('fGenre'), opt('', 'All genres') + uniq('genre').map(x => opt(x, x)).join('')); $('fGenre').value = S.genre; $('fSeen').value = S.seen || ''; $('sort').value = S.sort;
  $('vMap').setAttribute('aria-pressed', onMap); $('vShelf').setAttribute('aria-pressed', !asList && !onMap); $('vList').setAttribute('aria-pressed', !!asList && !onMap); $('sort').hidden = !asList || !any;
  $('lentBtn').setAttribute('aria-pressed', S.lent); $('lentBtn').style.cssText = S.lent ? 'background:var(--ink);color:var(--bg)' : '';
  for (const i of ['mPlace', 'bPlace', 'pickPlace']) placeOpts($(i));
  fill($('genres'), [...new Set([...GENRES, ...uniq('genre')])].map(x => opt(x, '')).join('')); fill($('clubs'), uniq('club').map(x => opt(x, '')).join(''));
  drawMap(onMap, filt);
  const html = dead ? gate : onMap && !filt ? mapPanel() : any || (ready && places.size && !filt) ? (asList ? list() : shelves()) : ready ? emptyHtml : '';
  if ($('view').dataset.h !== html) { const sc = [...$('view').querySelectorAll('.rack')].map(r => r.scrollLeft), f = document.activeElement?.dataset?.m; $('view').innerHTML = html; $('view').dataset.h = html;[...$('view').querySelectorAll('.rack')].forEach((r, i) => r.scrollLeft = sc[i] || 0); if (f) $('view').querySelector(`[data-m="${CSS.escape(f)}"]`)?.focus({ preventScroll: true }) }
  $('pick').hidden = !selecting; $('pickN').textContent = picked.size + ' selected'; $('pickMove').disabled = $('pickDel').disabled = !picked.size || busy; $('selBtn').hidden = selecting || !any;
  if ($('pDlg').open) drawPlaces();
  if ($('bDlg').open) { count(); drawSpots('b'); }
  if ($('mDlg').open) drawSpots('m');
}

/* map: the floor plan is one record among the places, so the same access rules cover it.
   Each place keeps its position as fractions of the plan (x, y, w, h from 0 to 1). */
const PLAN = '_plan', MAXPLAN = 700000;
const placed = p => !!p && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(p[k]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), round = v => Math.round(v * 1e4) / 1e4;
const inPlace = id => movies.filter(m => m.place === id);
function put(el, p) { for (const [k, c] of [['x', 'left'], ['y', 'top'], ['w', 'width'], ['h', 'height']]) el.style[c] = p[k] * 100 + '%' }
function label(el, p, n) {
  const W = $('plan').clientWidth, H = $('plan').clientHeight, bw = p.w * W, bh = p.h * H, tall = bh > bw * 1.3, long = Math.max(bw, bh), short = Math.min(bw, bh);
  const named = long > 74 && short > 19; el.classList.toggle('tall', tall && named); el.classList.toggle('num', !named); el.querySelector('span').textContent = named ? p.name + ' (' + n + ')' : n;
}
function drawMap(on, filt) {
  $('map').hidden = !on; if (!on) { editMap = false; return }
  const ok = typeof plan?.src === 'string' && plan.src.startsWith('data:image/');
  $('noPlan').hidden = ok; $('hasPlan').hidden = !ok;
  $('mapEdit').textContent = editMap ? 'Done' : 'Edit map'; $('mapEdit').setAttribute('aria-pressed', editMap); $('mapEdit').classList.toggle('go', editMap);
  $('planChange').hidden = $('npForm').hidden = $('mapHint').hidden = !editMap;
  $('zOut').disabled = zoom <= 1; $('zIn').disabled = zoom >= 3; $('plan').style.width = zoom * 100 + '%';
  const all = plist(), count = new Map(), hits = new Map(); for (const m of movies) count.set(m.place, (count.get(m.place) || 0) + 1);
  if (filt) for (const m of filtered()) hits.set(m.place, (hits.get(m.place) || 0) + 1);
  const num = id => (filt ? hits : count).get(id) || 0, cls = id => (id === spot ? ' sel' : '') + (filt ? (hits.has(id) ? ' hit' : ' dim') : '');
  if (ok) {
    if ($('planImg').src !== plan.src) $('planImg').src = plan.src;
    $('plan').style.aspectRatio = String(+plan.ratio || 1); $('spots').classList.toggle('edit', editMap);
    const have = new Map([...$('spots').children].map(e => [e.dataset.id, e]));
    for (const { id, name, p } of all) {
      let e = have.get(id); if (!placed(p)) continue; have.delete(id);
      if (!e) { e = document.createElement('button'); e.dataset.id = id; e.append(document.createElement('span'), document.createElement('i')); $('spots').append(e) }
      e.className = 'spot' + cls(id); if (drag?.id !== id) put(e, p); label(e, { ...(drag?.id === id ? drag.pos : p), name }, num(id)); e.title = name; e.setAttribute('aria-label', name + ', ' + num(id) + (num(id) === 1 ? ' movie' : ' movies')); e.setAttribute('aria-pressed', id === spot)
    }
    for (const e of have.values()) e.remove();
    if (seek) { seek = false;[...$('spots').children].find(e => e.dataset.id === spot)?.scrollIntoView({ block: 'center', inline: 'center' }) }
  }
  $('spotBar').hidden = !editMap || !spot; $('spotOff').hidden = !placed(places.get(spot));
  if ($('spotBar').dataset.id !== spot) { $('spotBar').dataset.id = spot; $('spotName').value = places.get(spot)?.name || '' }
  const chip = (x, add) => `<button data-id="${esc(x.id)}"${add ? ' data-add="1"' : ''} class="chip${cls(x.id)}">${add ? 'Place “' + esc(x.name) + '”' : esc(x.name)} <b>${num(x.id)}</b></button>`;
  const off = ok ? all.filter(x => !placed(x.p)) : [], inn = ok ? all.filter(x => placed(x.p)) : all;
  const h = (inn.length ? `<div>${inn.map(x => chip(x)).join('')}</div>` : '') + (off.length ? `<p class="hint">Not on the map yet</p><div>${off.map(x => chip(x, editMap)).join('')}</div>` : '');
  if ($('chips').dataset.h !== h) { $('chips').innerHTML = h; $('chips').dataset.h = h }
}
function mapPanel() {
  if (editMap) return ''; const p = places.get(spot);
  if (!p) return places.size ? '<p class="hint">Tap a place to see its movies, or search to see where a movie is.</p>' : plan ? '<p class="hint">Press “Edit map” to add your first place.</p>' : '';
  return oneShelf(spot, p.name, inPlace(spot)) + '<button class="go" data-a="here">Add movies here</button>';
}
const choose = id => { spot = spot === id && !editMap ? '' : id; if (S.place) S.place = ''; render() };
const savePos = async (id, pos) => { const d = {}; for (const k of ['x', 'y', 'w', 'h']) d[k] = pos[k] === null ? null : round(pos[k]); places.set(id, { ...places.get(id), ...d }); try { await w(() => db.update('places', id, d)) } catch (e) { toast(why(e)) } };
function middle() {
  const b = $('mapBox'), i = $('plan'), w = .16, h = .07, r = b.getBoundingClientRect(), top = clamp(-r.top, 0, r.height), bottom = clamp(innerHeight - r.top, 0, r.height), n = $('spots').children.length % 5 * .02;
  return { x: clamp((b.scrollLeft + b.clientWidth / 2) / i.clientWidth - w / 2 + n, 0, 1 - w), y: clamp((top + bottom) / 2 / i.clientHeight - h / 2 + n, 0, 1 - h), w, h }
}
$('mapEdit').onclick = () => { editMap = !editMap; render() };
$('zIn').onclick = () => { zoom = Math.min(3, zoom + .5); render() }; $('zOut').onclick = () => { zoom = Math.max(1, zoom - .5); render() };
$('chips').onclick = async e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.id; if (b.dataset.add) { spot = id; await savePos(id, middle()); render() } else { seek = true; choose(id) } };
$('spots').onclick = e => { const b = e.target.closest('.spot'); if (b && !editMap) choose(b.dataset.id) };
$('spots').onpointerdown = e => {
  const b = e.target.closest('.spot'); if (!editMap || !b || drag || e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); b.setPointerCapture(e.pointerId);
  const id = b.dataset.id, r = $('plan').getBoundingClientRect(), { x, y, w, h } = places.get(id); drag = { id, b, pid: e.pointerId, size: e.target.tagName === 'I', sx: e.clientX, sy: e.clientY, r, from: { x, y, w, h }, pos: { x, y, w, h } }; spot = id; render()
};
$('spots').onpointermove = e => {
  if (!drag || e.pointerId !== drag.pid) return; const dx = (e.clientX - drag.sx) / drag.r.width, dy = (e.clientY - drag.sy) / drag.r.height, f = drag.from;
  drag.pos = drag.size ? { ...f, w: clamp(f.w + dx, .02, 1 - f.x), h: clamp(f.h + dy, .02, 1 - f.y) } : { ...f, x: clamp(f.x + dx, 0, 1 - f.w), y: clamp(f.y + dy, 0, 1 - f.h) }; put(drag.b, drag.pos)
};
$('spots').onpointerup = $('spots').onpointercancel = e => { if (!drag || e.pointerId !== drag.pid) return; const { id, from, pos } = drag; drag = null; if (places.has(id) && ['x', 'y', 'w', 'h'].some(k => round(from[k]) !== round(pos[k]))) savePos(id, pos); render() };
let keyT; $('spots').onkeydown = e => {
  const id = e.target.dataset.id, d = { ArrowLeft: [-.01, 0], ArrowRight: [.01, 0], ArrowUp: [0, -.01], ArrowDown: [0, .01] }[e.key]; if (!editMap || !id || !d) return; e.preventDefault(); spot = id; const p = places.get(id);
  const n = e.shiftKey ? { ...p, w: clamp(p.w + d[0], .02, 1 - p.x), h: clamp(p.h + d[1], .02, 1 - p.y) } : { ...p, x: clamp(p.x + d[0], 0, 1 - p.w), y: clamp(p.y + d[1], 0, 1 - p.h) }; places.set(id, n); render(); clearTimeout(keyT); keyT = setTimeout(() => savePos(id, n), 500)
};
$('npForm').onsubmit = async e => {
  e.preventDefault(); const name = $('npName').value.trim(); if (!name) return; const old = plist().find(p => norm(p.name) === norm(name));
  if (old && placed(old.p)) { spot = old.id; toast('That place is already on the map.'); render(); return }
  const id = old?.id || newId(), d = middle(); for (const k in d) d[k] = round(d[k]);
  try { await w(() => old ? db.update('places', id, d) : db.set('places', id, { name, ...d })); $('npName').value = ''; spot = id; paint() } catch (x) { toast(why(x)) }
};
$('spotBar').onsubmit = async e => { e.preventDefault(); const id = spot, name = $('spotName').value.trim(); if (!name) return; if (plist().some(p => p.id !== id && norm(p.name) === norm(name))) { toast('Another place already has that name.'); return } try { await w(() => db.update('places', id, { name })); toast('Renamed.') } catch (x) { toast(why(x)) } };
$('spotOff').onclick = async () => { await savePos(spot, { x: null, y: null, w: null, h: null }); render() };
$('spotDel').onclick = () => removePlace(spot);
$('mMap').onclick = () => { const m = byId.get(editing); $('mDlg').close(); if (!m) return; clear(); spot = m.place; seek = true; selecting = false; picked.clear(); setView('map') };
$('planAdd').onclick = $('planChange').onclick = () => $('planFile').click();
new ResizeObserver(() => { if (!$('map').hidden && !drag) render() }).observe($('mapBox'));
async function readPlan(f) {
  if (f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)) {
    const doc = new DOMParser().parseFromString(await f.text(), 'image/svg+xml'), s = doc.documentElement; if (s.nodeName !== 'svg') throw 0;
    const v = (s.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number), W = v[2] || parseFloat(s.getAttribute('width')), H = v[3] || parseFloat(s.getAttribute('height')); if (!(W > 0 && H > 0)) throw 0;
    s.setAttribute('width', W); s.setAttribute('height', H);
    // A plan made for this app can carry a first set of places.
    let first = []; try { first = JSON.parse(doc.querySelector('metadata#places')?.textContent || '[]').filter(p => typeof p?.name === 'string' && p.name.trim() && placed(p)).slice(0, 50) } catch { }
    let bin = ''; for (const b of new TextEncoder().encode(new XMLSerializer().serializeToString(doc))) bin += String.fromCharCode(b);
    const src = 'data:image/svg+xml;base64,' + btoa(bin); if (src.length > MAXPLAN) throw { big: 1 }; return { src, ratio: W / H, first };
  }
  const u = URL.createObjectURL(f); try {
    const im = new Image(); im.src = u; await im.decode();
    for (const [size, q] of [[2000, .85], [1600, .8], [1200, .7], [900, .6]]) { const k = Math.min(1, size / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); const src = c.toDataURL('image/jpeg', q); if (src.length <= MAXPLAN) return { src, ratio: c.width / c.height, first: [] } }
    throw { big: 1 }
  } finally { URL.revokeObjectURL(u) }
}
$('planFile').onchange = async () => {
  const f = $('planFile').files[0]; $('planFile').value = ''; if (!f) return; let r;
  try { r = await readPlan(f) } catch (e) { toast(e?.big ? 'This file is too large. Try a smaller picture.' : 'This file can’t be opened. Try a PNG, JPEG or SVG.'); return }
  try {
    await w(() => db.set('places', PLAN, { src: r.src, ratio: r.ratio })); let n = 0;
    for (const q of r.first) { const name = q.name.trim().slice(0, 80), d = { x: clamp(q.x, 0, .98), y: clamp(q.y, 0, .98) }; d.w = clamp(q.w, .02, 1 - d.x); d.h = clamp(q.h, .02, 1 - d.y); const old = plist().find(p => norm(p.name) === norm(name)); if (old && placed(old.p)) continue; n++; const id = old?.id || newId(); await w(() => old ? db.update('places', id, d) : db.set('places', id, { name, ...d })) }
    toast('Floor plan saved' + (n ? ', with ' + n + (n === 1 ? ' place' : ' places') : '') + '.'); paint()
  } catch (e) { toast(why(e)) }
};

/* list controls */
$('q').oninput = () => { shown = 100; render() };
for (const [i, k] of [['fPlace', 'place'], ['fFormat', 'format'], ['fGenre', 'genre'], ['fSeen', 'seen'], ['sort', 'sort']]) $(i).onchange = e => { S[k] = e.target.value; shown = 100; render() };
const clear = () => { $('q').value = ''; Object.assign(S, { lent: false, place: '', format: '', genre: '', seen: '' }); shown = 100 };
const setView = v => { S.view = v; if (v === 'shelf') { clear(); selecting = false; picked.clear() } try { localStorage.setItem('view', v) } catch { } render() };
$('vShelf').onclick = () => setView('shelf'); $('vList').onclick = () => setView('list'); $('vMap').onclick = () => setView('map');
$('lentBtn').onclick = () => { S.lent = !S.lent; render() };
$('selBtn').onclick = () => { selecting = true; render() }; $('pickEnd').onclick = () => { selecting = false; picked.clear(); render() };
$('view').onclick = e => {
  const b = e.target.closest('button,[data-c]'); if (!b) return; const d = b.dataset;
  if (d.c) { b.checked ? picked.add(d.c) : picked.delete(d.c); render(); return }
  if (d.m) { if (selecting) { picked.has(d.m) ? picked.delete(d.m) : picked.add(d.m); render() } else openMovie(byId.get(d.m)); return }
  if (d.p) { S.place = d.p; render(); scrollTo(0, 0); return }
  if (d.a === 'more') { shown += 100; render() } if (d.a === 'clear') { clear(); render() }
  if (d.a === 'new') { openMovie(); $('mTitle').value = $('q').value.trim(); dup() } if (d.a === 'one') openMovie(); if (d.a === 'bulk') openBulk(); if (d.a === 'in') signIn(); if (d.a === 'here') { openBulk(); setPlace('b', spot); $('bSpot').value = '' }
};
$('pickMove').onclick = async () => {
  const to = $('pickPlace').value, a = [...picked].map(i => byId.get(i)).filter(Boolean).map(m => ({ id: m.id, place: m.place || '', spot: m.spot || '' })); busy = true; render();
  const r = await pool(a, m => db.update('movies', m.id, { place: to, spot: m.place === to ? m.spot : '' })); busy = false;
  if (r.err) toast(why(r.err)); else { picked.clear(); selecting = false; toast('Moved ' + a.length + ' to ' + (places.get(to)?.name || 'No place yet') + '.', async () => { const u = await pool(a, m => db.update('movies', m.id, { place: m.place, spot: m.spot })); if (u.err) throw u.err }) } render()
};
$('pickDel').onclick = async () => { const a = [...picked].map(i => byId.get(i)).filter(Boolean); busy = true; render(); await removeMovies(a); busy = false; picked.clear(); selecting = false; render() };

/* one movie */
const F = { title: 'mTitle', alt: 'mAlt', year: 'mYear', format: 'mFormat', genre: 'mGenre', people: 'mPeople', spot: 'mSpot', club: 'mClub', lent: 'mLent', notes: 'mNotes' };
for (const i of ['mFormat', 'bFormat']) $(i).innerHTML = FORMATS.map(f => opt(f, f)).join('');
const showNew = p => { $(p + 'NewL').hidden = $(p + 'Place').value !== '+'; queueMicrotask(() => drawSpots(p)); };
for (const p of ['m', 'b']) $(p + 'Place').onchange = () => { showNew(p); $(p + 'Spot').value = ''; if (!$(p + 'NewL').hidden) $(p + 'New').focus() };
const setPlace = (p, v) => { placeOpts($(p + 'Place')); $(p + 'Place').value = v === '+' || places?.has(v) ? v : ''; $(p + 'New').value = ''; showNew(p) };
function openMovie(m) {
  aimSeen(); editing = m?.id || null; $('mH').textContent = m ? 'Movie details' : 'Add a movie';
  for (const k in F) $(F[k]).value = m?.[k] ?? (k === 'format' ? last.format : k === 'spot' && !m ? last.spot : '');
  if (!$('mFormat').value) $('mFormat').value = 'Other';
  setPlace('m', m ? m.place : last.place || (places?.size ? '' : '+'));
  $('mDel').hidden = !m; $('mMap').hidden = !m || !plan || !placed(places.get(m.place)); $('mSave').textContent = m ? 'Save' : 'Save and add another'; $('mHint').textContent = ''; dup();
  if (!$('mDlg').open) $('mDlg').showModal(); $('mDlg').scrollTop = 0; if (!m) $('mTitle').focus();
}
function dup() { const t = norm($('mTitle').value), d = t && movies.find(m => m.id !== editing && (norm(m.title) === t || norm(m.alt) === t)); $('mDup').hidden = !d; if (d) $('mDup').textContent = 'You already have “' + d.title + '”: ' + where(d) + ' (' + (d.format || 'no format') + ').' }
$('mTitle').oninput = dup;
$('mForm').onsubmit = async e => {
  e.preventDefault(); if ($('mSave').disabled) return; const title = $('mTitle').value.trim(); if (!title) { $('mTitle').focus(); return }
  $('mSave').disabled = true; $('mHint').textContent = 'Saving…';
  try {
    const d = {}; for (const k in F) d[k] = $(F[k]).value.trim(); d.year = d.year ? +d.year : null; const id = editing, orig = id ? byId.get(id) : null; d.place = await getPlace('m');
    if (id) { await w(() => db.update('movies', id, d)); $('mDlg').close(); toast('Saved “' + title + '”.') }
    else { const n = newId(); d.added = new Date().toISOString(); await w(() => db.set('movies', n, d)); remember(d); openMovie(); setPlace('m', d.place); $('mPlace').value = d.place; if ($('mPlace').value !== d.place) { fill($('mPlace'), $('mPlace').innerHTML + opt(d.place, 'Same new place')); $('mPlace').value = d.place } showNew('m'); $('mHint').textContent = 'Saved “' + title + '”. Type the next one, or close.' }
  } catch (err) { $('mHint').textContent = why(err) } $('mSave').disabled = false
};
function remember(d) { last = { place: d.place, spot: d.spot, format: d.format }; try { localStorage.setItem('last', JSON.stringify(last)) } catch { } }
$('mDel').onclick = () => { const m = byId.get(editing); $('mDlg').close(); if (m) removeMovies([m]) };
$('mClose').onclick = () => $('mDlg').close();

/* many movies */
function parse() {
  const seen = new Set(), have = new Set(movies.flatMap(m => [norm(m.title), norm(m.alt)])); let old = 0; const a = [];
  for (const raw of $('bText').value.split('\n')) { const l = raw.trim(); if (!l) continue; const y = l.match(/^(.+?)\s*[([]((?:18|19|20)\d\d)[)\]]$/), title = (y ? y[1] : l).slice(0, 200), k = norm(title) || title; const isOld = have.has(k) || seen.has(k); seen.add(k); if (isOld) old++; if (isOld && $('bSkip').checked) continue; a.push({ title, year: y ? +y[2] : null, raw: l }) } return { a, old }
}
function count() { if (busy) return; const { a, old } = parse(); $('bCount').textContent = old ? old + (old === 1 ? ' title is' : ' titles are') + ' already in the collection or repeated in this list.' : ''; $('bSave').textContent = a.length ? 'Add ' + a.length + (a.length === 1 ? ' movie' : ' movies') : 'Add movies'; $('bSave').disabled = !a.length }
function openBulk() { setPlace('b', last.place || (places?.size ? '' : '+')); $('bSpot').value = last.spot; $('bFormat').value = last.format; $('bDlg').showModal(); count() }
$('bText').oninput = count; $('bSkip').onchange = count;
$('bForm').onsubmit = async e => {
  e.preventDefault(); if (busy) return; const { a } = parse(); if (!a.length) return; busy = true; $('bSave').disabled = $('bText').disabled = true;
  try {
    const base = { place: await getPlace('b'), spot: $('bSpot').value.trim(), format: $('bFormat').value }; remember(base); let n = 0; const now = Date.now();
    a.forEach((x, i) => { x.id = newId(); x.added = new Date(now + i).toISOString() });
    const r = await pool(a, async x => { await db.set('movies', x.id, { title: x.title, year: x.year, alt: '', genre: '', people: '', club: '', lent: '', notes: '', ...base, added: x.added }); $('bSave').textContent = 'Adding ' + (++n) + ' of ' + a.length });
    busy = false; $('bText').value = r.bad.map(x => x.raw).join('\n');
    if (r.err) { count(); $('bCount').textContent = n + ' added. The titles still listed were not saved. ' + why(r.err) } else { $('bDlg').close(); toast('Added ' + n + (n === 1 ? ' movie.' : ' movies.')) }
  } catch (err) { busy = false; count(); $('bCount').textContent = why(err) } busy = false; $('bSave').disabled = $('bText').disabled = false; paint()
};
$('bClose').onclick = () => $('bDlg').close(); $('bDlg').addEventListener('cancel', e => { if (busy) e.preventDefault() });

/* places */
function drawPlaces() {
  const a = plist(), sig = a.map(p => p.id).join(); if ($('pList').dataset.s !== sig) { $('pList').dataset.s = sig; $('pList').innerHTML = a.map(p => `<div class="pl"><input id="p-${esc(p.id)}" data-id="${esc(p.id)}" maxlength="80" aria-label="Place name"><span></span><button type="button" data-id="${esc(p.id)}">Delete</button></div>`).join('') }
  for (const p of a) { const i = $('p-' + p.id); if (document.activeElement !== i) i.value = p.name; const n = movies.filter(m => m.place === p.id).length; i.nextElementSibling.textContent = n + (n === 1 ? ' movie' : ' movies') }
}
$('placesBtn').onclick = () => { $('pDlg').showModal(); drawPlaces() }; $('pClose').onclick = () => $('pDlg').close();
$('pList').onchange = async e => { const id = e.target.dataset.id, name = e.target.value.trim(); if (!name) { e.target.value = places.get(id)?.name || ''; return } try { await w(() => db.update('places', id, { name })); toast('Renamed.') } catch (x) { toast(why(x)) } };
$('pList').onclick = e => { const id = e.target.closest('button')?.dataset.id; if (id) removePlace(id) };
async function removePlace(id) { const d = { ...places.get(id) }; try { await w(() => db.remove('places', id)); if (S.place === id) S.place = ''; toast('Deleted “' + d.name + '”.', () => w(() => db.set('places', id, d))) } catch (x) { toast(why(x)) } }
$('pForm').onsubmit = async e => { e.preventDefault(); const name = $('pNew').value.trim(); if (!name) return; if (plist().some(p => norm(p.name) === norm(name))) { toast('That place already exists.'); return } try { await w(() => db.set('places', newId(), { name })); $('pNew').value = '' } catch (x) { toast(why(x)) } };

$('addBtn').onclick = () => openMovie(); $('bulkBtn').onclick = openBulk;

/* list as a file: backup, Excel, and moving between copies of the app */
const COLS = [['Title', 'title'], ['Other title', 'alt'], ['Year', 'year'], ['Format', 'format'], ['Genre', 'genre'], ['Director and actors', 'people'], ['Place', null], ['Spot', 'spot'], ['Lent to', 'lent'], ['Bought from', 'club'], ['Notes', 'notes'], ['Added', 'added']];
$('csvBtn').onclick = () => {
  // A leading = + or @ would run as a formula in Excel, so it gets an apostrophe.
  const cell = v => '"' + String(v ?? '').replace(/^(?=[=+@])/, "'").replace(/"/g, '""') + '"';
  const rows = [...movies].sort((a, b) => col.compare(a.title, b.title)).map(m => COLS.map(([, k]) => k ? m[k] : pname(m)));
  const url = URL.createObjectURL(new Blob(['\ufeff' + [COLS.map(c => c[0]), ...rows].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = 'movies-' + new Date().toLocaleDateString('sv') + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
};
function parseCsv(t) {
  t = t.replace(/^\ufeff/, ''); const head = t.split(/\r?\n/)[0], sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = []; let row = [], v = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++ } else q = false } else v += c }
    else if (c === '"') q = true; else if (c === sep) { row.push(v); v = '' } else if (c === '\n') { row.push(v); rows.push(row); row = []; v = '' } else if (c !== '\r') v += c
  }
  if (v || row.length) { row.push(v); rows.push(row) } return rows.filter(r => r.some(x => x.trim()));
}
$('impBtn').onclick = () => $('impFile').click();
$('impFile').onchange = async () => {
  const f = $('impFile').files[0]; $('impFile').value = ''; if (!f || busy) return;
  const buf = await f.arrayBuffer(); let text;
  // Older Excel versions save Greek text in Windows-1253 instead of UTF-8.
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch { text = new TextDecoder('windows-1253').decode(buf) }
  const [head, ...rows] = parseCsv(text), at = Object.fromEntries(COLS.map(([h]) => [h, (head || []).findIndex(x => norm(x) === norm(h))]));
  if (at.Title < 0) { toast('This file has no “Title” column.'); return }
  busy = true; $('impBtn').disabled = true;
  try {
    const ids = new Map(plist().map(p => [norm(p.name), p.id])), same = m => [norm(m.title), m.year || '', m.format, m.p, norm(m.spot)].join('|'), have = new Set(movies.map(m => same({ ...m, p: norm(pname(m)) })));
    const add = [], newPlaces = []; let skipped = 0;
    for (const r of rows) {
      const g = h => at[h] < 0 ? '' : (r[at[h]] || '').trim().replace(/^'(?=[=+@])/, ''), d = {};
      for (const [h, k] of COLS) if (k) d[k] = g(h).slice(0, 1000);
      if (!d.title) continue; d.year = /^\d{4}$/.test(d.year) ? +d.year : null; if (isNaN(Date.parse(d.added))) d.added = new Date().toISOString();
      const name = g('Place').slice(0, 80), n = norm(name), key = same({ ...d, p: n }); if (have.has(key)) { skipped++; continue } have.add(key);
      if (n && !ids.has(n)) { const id = newId(); ids.set(n, id); newPlaces.push({ id, name }) }
      d.place = ids.get(n) || ''; add.push({ id: newId(), d })
    }
    let r = await pool(newPlaces, p => db.set('places', p.id, { name: p.name }));
    if (!r.err) { let n = 0; r = await pool(add, async x => { await db.set('movies', x.id, x.d); $('impBtn').textContent = 'Importing ' + (++n) + ' of ' + add.length }) }
    toast(r.err ? 'The import stopped early. Import the same file again to finish: movies already added are skipped. ' + why(r.err) : 'Imported ' + add.length + (add.length === 1 ? ' movie' : ' movies') + (skipped ? ', skipped ' + skipped + ' already here' : '') + '.');
  } finally { busy = false; $('impBtn').disabled = false; $('impBtn').textContent = 'Import list (CSV)'; render() }
};

/* start */
const say = t => { $('note').hidden = !t; $('note').textContent = t || '' };
const gateHtml = (h, p) => `<div class="signin"><h2>${h}</h2><p>${p}</p><button class="go" data-a="in">Sign in with Google</button></div>`;
let stops = [], slow;
async function signIn() {
  try { await auth.signIn() } catch (e) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e?.code)) return;
    say({ 'auth/unauthorized-domain': 'This web address is not allowed yet. In Firebase, open Authentication, Settings, Authorized domains, and add ' + location.hostname + '.', 'auth/operation-not-allowed': 'Google sign-in is not switched on. In Firebase, open Authentication, Sign-in method, and enable Google.', 'auth/popup-blocked': 'The browser blocked the sign-in window. Allow pop-ups for this page and try again.', 'auth/network-request-failed': 'No connection. Try again when you are online.' }[e?.code] || 'Sign-in failed (' + (e?.code || 'unknown error') + ').');
  }
}
$('outBtn').onclick = () => auth.signOut();
function close() { stops.forEach(f => f()); stops = []; clearTimeout(slow); raw = places = plan = null; spot = ''; editMap = false; picked.clear(); selecting = false; for (const d of document.querySelectorAll('dialog[open]')) d.close() }
function open() {
  const fresh = new Set(), got = (k, ok) => { if (ok) { fresh.add(k); if (fresh.size === 2) { clearTimeout(slow); say('') } } };
  const bad = e => {
    close(); gate = ''; dead = 'The collection can’t be opened.';
    if (e?.code === 'permission-denied') { gate = gateHtml('This account has no access', 'Add its email address to the Firestore rules, or choose another Google account.'); say('') }
    else say(e?.code === 'resource-exhausted' ? 'Today’s free limit is used up. The collection opens again tomorrow.' : 'The connection to the collection was lost (' + (e?.code || 'unknown error') + '). Reload the page to try again.');
    paint()
  };
  if (cloud) slow = setTimeout(() => say(navigator.onLine ? 'The collection is taking a while to load. What you see may be out of date.' : 'You are offline. Changes are kept on this device and sent when you are back online.'), 6000);
  // An empty answer that the server has not confirmed does not mean that the collection is empty.
  stops = [db.watch('places', (rows, ok) => { got('p', ok); if (ok || rows.length) { plan = rows.find(x => x.id === PLAN)?.data || null; places = new Map(rows.filter(x => x.id !== PLAN).map(x => [x.id, x.data])); if (!places.has(spot)) spot = ''; paint() } }, bad),
  db.watch('movies', (rows, ok) => { got('m', ok); if (ok || rows.length) { places ??= new Map(); raw = rows.map(({ id, data: d }) => ({ ...d, id, title: String(d.title || 'Untitled'), d })); paint() } }, bad), watchPhotos()];
}
async function start() {
  render();
  if (!cloud) { db = localStore(); open(); render(); return }
  try {
    db = await cloudStore(e => toast(why(e)));
    auth = await cloudAuth(u => {
      close(); user = u; say('');
      if (u) { dead = false; gate = ''; open() } else { dead = 'Sign in to see the collection.'; gate = gateHtml('Whose shelves are these?', 'Sign in with a Google account that belongs to the family.') }
      paint()
    });
  } catch (e) { dead = 'The collection can’t be opened.'; say('Something in config.js looks wrong (' + (e?.code || e?.message || 'unknown error') + '). Check it against the values in Firebase.'); render() }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
start();


/* exact spots: buttons for the spots already used in a place, plus the next number */
function spineWithTag(m, i, a) {
  const label = m.spot || '';
  const isNew = label !== (a[i - 1]?.spot || '');
  return (isNew ? `<span class="tag">${esc(label)}</span>` : '') + spine(m);
}
function spotChoices(p) {
  const place = $(p + 'Place').value;
  if (!place) return [];
  const count = new Map();
  if (place !== '+') for (const m of inPlace(place)) {
    const s = String(m.spot || '').trim();
    if (s) count.set(s, (count.get(s) || 0) + 1);
  }
  const used = [...count.keys()].sort(col.compare);
  const placeName = place === '+' ? $(p + 'New').value : pname({ place });
  const words = /[α-ω]/.test(norm(placeName)) ? ['Ράφι', 'Στοίβα'] : ['Shelf', 'Stack'];
  const highest = new Map();
  for (const s of used) {
    const m = s.match(/^(\D+?)\s*(\d{1,3})$/);
    if (!m) continue;
    const key = norm(m[1]), n = Number(m[2]);
    if (n > (highest.get(key)?.n || 0)) highest.set(key, { word: m[1], n });
  }
  const next = [...highest.values()].map(x => x.word + ' ' + (x.n + 1));
  for (const word of words) if (!highest.has(norm(word))) {
    next.push(word + ' 1');
    if (!highest.size) next.push(word + ' 2', word + ' 3');
  }
  return [...used.map(text => ({ text, n: count.get(text) })), ...next.map(text => ({ text, n: 0 }))];
}
function drawSpots(p) {
  const now = norm($(p + 'Spot').value);
  const html = spotChoices(p).map(({ text, n }) => {
    const on = norm(text) === now;
    return `<button type="button" class="chip${on ? ' sel' : ''}" data-t="${esc(text)}" aria-pressed="${on}">${n ? '' : '+ '}${esc(text)}${n ? ` <b>${n}</b>` : ''}</button>`;
  }).join('');
  const box = $(p + 'Spots');
  if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
}
for (const p of ['m', 'b']) {
  $(p + 'Spot').closest('label').insertAdjacentHTML('afterend', `<div class="w spots" id="${p}Spots" role="group" aria-label="Choose a spot"></div>`);
  $(p + 'Spots').onclick = e => {
    const text = e.target.closest('button')?.dataset.t;
    if (!text) return;
    $(p + 'Spot').value = norm($(p + 'Spot').value) === norm(text) ? '' : text;
    drawSpots(p);
  };
  $(p + 'Spot').oninput = $(p + 'New').oninput = () => drawSpots(p);
}



// ML

/* shelf photos: any device can send them to a waiting list in the database;
   a computer that runs Ollama reads the titles and then deletes the photos */
const OLLAMA = 'http://127.0.0.1:11434';
const PHONE = /iPhone|iPad|Android/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const ASK = 'This photo shows film cases (DVD, Blu-ray or VHS), as spines or covers. Some text may be sideways. '
  + 'List the title of every film you can read, from left to right and top to bottom. '
  + 'Copy each title in the language printed on it, Greek or English. '
  + 'Leave out studio names, actors, taglines and words such as DVD or VIDEO. Do not guess titles you cannot read.';
let waiting = [], reading = null, sending = false, fromList = [];

$('bText').closest('label').insertAdjacentHTML('beforebegin', `<div class="w">
  <button type="button" id="phRead"${PHONE ? ' hidden' : ''}>Read photos on this computer</button>
  <button type="button" id="phSend"${cloud ? '' : ' hidden'}>Send photos to the waiting list</button>
  <input id="phReadFile" type="file" accept="image/*" multiple hidden><input id="phSendFile" type="file" accept="image/*" multiple hidden>
  <p class="hint" id="phMsg" role="status"></p></div>`);
$('note').insertAdjacentHTML('afterend', '<section id="phList" aria-label="Photos waiting to be read" hidden></section>');
const tell = t => { $('phMsg').textContent = t; };
const photos = n => n + (n === 1 ? ' photo' : ' photos');
const HELP = 'First choose the place, spot and format above. Then photograph that one shelf.';
tell(HELP);

/* the waiting list: photos/ID says where the shelf is, photos/ID/image/jpg holds the picture */
function watchPhotos() {
  if (!cloud) return () => { };
  return db.watch('photos', rows => { waiting = rows.map(x => ({ id: x.id, ...x.data })); drawWaiting(); }, e => {
    waiting = []; drawWaiting();
    if (e?.code === 'permission-denied' && user) tell('The waiting list needs the new “photos” line in your Firestore rules.');
  });
}
function shelvesWaiting() {
  const g = new Map();
  for (const p of [...waiting].sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
    const k = [p.place, norm(p.spot), p.format].join('|');
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(p);
  }
  return [...g.values()];
}
function drawWaiting() {
  $('phList').hidden = !waiting.length || !user;
  if (!ready) { if (waiting.length) setTimeout(drawWaiting, 400); return; }
  $('phList').innerHTML = `<h2 style="font-size:24px;margin:16px 0 4px">${photos(waiting.length)} waiting to be read</h2>`
    + (PHONE ? '<p class="hint">Open the app on the computer with Ollama to read them.</p>' : '')
    + '<ul class="rows" style="margin-top:8px">' + shelvesWaiting().map((g, i) => `<li><span style="flex:1;padding:10px 4px"><strong>${esc(where(g[0]))}</strong><small style="display:block;color:var(--soft)">${photos(g.length)} · ${esc(g[0].format)} · sent by ${esc(g[0].by)}</small></span>`
      + (PHONE ? '' : `<button class="go" data-read="${i}">Read</button>&nbsp;`) + `<button data-drop="${i}">Delete</button></li>`).join('') + '</ul>';
}
async function dropPhoto(id) {
  await w(() => db.remove('photos/' + id + '/image', 'jpg'));
  await w(() => db.remove('photos', id));
}
function getPhoto(id) {
  return new Promise((ok, no) => {
    let stop = () => { }, over = false;
    const end = (f, v) => { if (over) return; over = true; clearTimeout(t); f(v); setTimeout(() => stop(), 0); };
    const t = setTimeout(() => end(no, { code: 'missing' }), 30000);
    stop = db.watch('photos/' + id + '/image', (rows, sure) => {
      const src = rows[0]?.data?.src;
      if (typeof src === 'string') end(ok, src.split(',')[1]); else if (sure) end(no, { code: 'missing' });
    }, e => end(no, e));
  });
}
$('phList').onclick = async e => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  const g = shelvesWaiting()[+(d.read ?? d.drop)]; if (!g) return;
  if (d.drop !== undefined) {
    if (e.target.dataset.sure === undefined) { e.target.dataset.sure = ''; e.target.textContent = 'Delete ' + photos(g.length) + '?'; return; }
    try { for (const p of g) await dropPhoto(p.id); toast('Deleted ' + photos(g.length) + '.'); } catch (x) { toast(why(x)); }
    return;
  }
  if ($('bText').value.trim()) { openBulk(); tell('Add or clear these titles first. Then press Read again.'); return; }
  openBulk(); setPlace('b', g[0].place); $('bSpot').value = g[0].spot; $('bFormat').value = g[0].format; drawSpots('b');
  const got = await read(g.map(p => ({ id: p.id, name: 'a waiting photo', get: () => getPhoto(p.id) })));
  if ($('bDlg').open) fromList = got;
};
$('phSend').onclick = () => $('phSendFile').click();
$('phSendFile').onchange = async () => {
  const files = [...$('phSendFile').files]; $('phSendFile').value = '';
  if (!files.length || sending) return;
  sending = true; $('phSend').disabled = true;
  const skipped = []; let sent = 0, slow = !navigator.onLine;
  try {
    const place = await getPlace('b'), about = { place, spot: $('bSpot').value.trim(), format: $('bFormat').value, by: user?.email || '' };
    if (!place) { tell('Choose where these movies are first.'); return; }
    remember(about);
    for (const f of files) {
      tell('Sending photo ' + (sent + skipped.length + 1) + ' of ' + files.length + '…');
      let src; try { src = await toJpeg(f); } catch { skipped.push(f.name); continue; }
      const id = newId(), t = Date.now();
      await w(() => db.set('photos/' + id + '/image', 'jpg', { src }));
      await w(() => db.set('photos', id, { ...about, at: new Date().toISOString() }));
      if (Date.now() - t > 3900) slow = true;
      sent++;
    }
    if (places?.has(place)) setPlace('b', place);
    tell((slow ? photos(sent) + ' saved on this device. Keep the app open with a connection until they are sent.' : photos(sent) + ' sent.')
      + ' You can choose the next shelf now.' + (skipped.length ? ' Could not open: ' + skipped.join(', ') + '.' : ''));
  } catch (e) { tell(e?.code === 'permission-denied' ? 'Not sent. Add the new “photos” line to your Firestore rules.' : why(e)); }
  finally { sending = false; $('phSend').disabled = false; }
};

/* reading */
async function toJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    for (const [size, q] of [[1800, .88], [1800, .75], [1600, .7], [1300, .65]]) {
      const k = Math.min(1, size / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const src = c.toDataURL('image/jpeg', q);
      if (src.length < 900000) return src;
    }
    throw 0;
  } finally { URL.revokeObjectURL(url); }
}
async function findModel(signal) {
  const r = await fetch(OLLAMA + '/api/tags', { signal });
  if (!r.ok) throw { code: 'refused' };
  const names = ((await r.json()).models || []).map(m => m.name);
  const model = names.find(n => /qwen.*vl.*instruct/i.test(n)) || names.find(n => /vl|vision|gemma/i.test(n));
  if (!model) throw { code: 'no-model' };
  return model;
}
async function readTitles(model, image, signal, progress) {
  const r = await fetch(OLLAMA + '/api/chat', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model, think: false, options: { temperature: 0, num_ctx: 8192, num_predict: 2000 },
      format: { type: 'object', properties: { titles: { type: 'array', items: { type: 'string' } } }, required: ['titles'] },
      messages: [{ role: 'user', content: ASK, images: [image] }]
    })
  });
  if (!r.ok) throw { code: 'model', text: (await r.text()).slice(0, 200) };
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '', out = '';
  for (; ;) {
    const { value, done } = await reader.read();
    rest += value || '';
    const lines = rest.split('\n'); rest = done ? '' : lines.pop();
    for (const line of lines) if (line.trim()) {
      const part = JSON.parse(line);
      if (part.error) throw { code: 'model', text: String(part.error).slice(0, 200) };
      out += part.message?.content || '';
    }
    if (done) break;
    progress(Math.max(0, Math.floor((out.match(/"/g) || []).length / 2) - 1));
  }
  let titles;
  try { titles = JSON.parse(out).titles; }
  catch { titles = [...out.replace(/^[^[]*\[/, '').matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => JSON.parse('"' + m[1] + '"')); }
  return [...new Set((titles || []).map(t => String(t).replace(/\s+/g, ' ').trim()).filter(Boolean))];
}
async function read(jobs) {
  if (reading) return [];
  const job = reading = new AbortController(), skipped = [], done = [];
  let found = 0;
  $('phRead').textContent = 'Stop reading'; $('phSend').disabled = true;
  try {
    tell('Looking for the model on this computer…');
    const model = await findModel(job.signal);
    for (const [i, x] of jobs.entries()) {
      const at = jobs.length > 1 ? 'photo ' + (i + 1) + ' of ' + jobs.length : 'the photo';
      tell('Reading ' + at + '. The first one takes longest…');
      let image; try { image = await x.get(); } catch { skipped.push(x.name); continue; }
      const titles = await readTitles(model, image, job.signal, n => { if (n) tell('Reading ' + at + ': ' + n + (n === 1 ? ' title' : ' titles') + ' so far…'); });
      if (job.signal.aborted) break;
      found += titles.length; if (x.id && titles.length) done.push(x.id);
      $('bText').value = [$('bText').value.trim(), ...titles].filter(Boolean).join('\n');
      count();
    }
    tell('Found ' + found + (found === 1 ? ' title' : ' titles') + '. Compare them with the shelf before you add them.'
      + (skipped.length ? ' Could not open: ' + skipped.join(', ') + '.' : ''));
  } catch (e) {
    if (job.signal.aborted) tell('Stopped after ' + found + (found === 1 ? ' title.' : ' titles.'));
    else if (e?.code === 'no-model') tell('Ollama is running, but it has no model that can see. In Git Bash, run: ollama pull qwen3-vl:4b-instruct');
    else if (e?.code === 'model') tell('The model stopped with an error: ' + e.text);
    else tell('Can’t reach Ollama. Check that it is running, that OLLAMA_ORIGINS allows ' + location.origin + ', and that the browser may use the local network.');
  } finally { reading = null; $('phRead').textContent = 'Read photos on this computer'; $('phSend').disabled = false; }
  return done;
}
$('phRead').onclick = () => { if (reading) reading.abort(); else $('phReadFile').click(); };
$('phReadFile').onchange = () => {
  const files = [...$('phReadFile').files]; $('phReadFile').value = '';
  if (files.length) read(files.map(f => ({ name: f.name, get: async () => (await toJpeg(f)).split(',')[1] })));
};

/* waiting photos are deleted only after their titles have been saved */
const saveMany = $('bForm').onsubmit;
$('bForm').onsubmit = async e => {
  if (reading) { e.preventDefault(); tell('Wait until the photos are read, or press Stop reading.'); return; }
  const ids = fromList;
  await saveMany(e);
  if ($('bDlg').open || $('bText').value) return;
  fromList = [];
  try { for (const id of ids) await dropPhoto(id); } catch (x) { toast('The movies were added, but the photos are still waiting. ' + why(x)); }
};
$('bDlg').addEventListener('close', () => {
  reading?.abort();
  if (fromList.length) { fromList = []; if (!busy) $('bText').value = ''; }
  tell(HELP);
});



// TMDB


/* film details from TMDB (themoviedb.org): fills only the boxes that are empty.
   The key is typed in the app and kept in the private database, never in this file. */
const TMDB = 'https://api.themoviedb.org/3', KEYS = 'photos/_settings/keys';
let tmdbKey = null, looking = false, unsure = [], filled = [];
const isGreek = s => /[α-ω]/.test(norm(s));
const yearOf = f => Number(String(f.release_date || '').slice(0, 4)) || null;
const nameOf = f => f.title + (yearOf(f) ? ' (' + yearOf(f) + ')' : '');

$('mSave').insertAdjacentHTML('afterend', '<button type="button" id="mFill">Fill in details</button>');
$('mDup').insertAdjacentHTML('afterend', '<div class="w spots" id="mPick" role="group" aria-label="Choose the right film"></div>');
$('impBtn').insertAdjacentHTML('beforebegin', '<button id="dtBtn">Fill in missing details</button>');
$('pDlg').insertAdjacentHTML('afterend', `<dialog id="dtDlg" aria-labelledby="dtH"><form id="dtForm">
  <h2 id="dtH">Film details</h2>
  <div id="dtKeyBox"><label><span>TMDB API key</span><input id="dtKey" autocomplete="off" spellcheck="false" maxlength="600"></label>
  <p class="hint">Get a free key at themoviedb.org, under Settings, API. It is saved in your private database.</p></div>
  <p id="dtMsg" role="status"></p><ul class="rows" id="dtList"></ul>
  <p class="hint">Film data from <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
  <div class="act"><button class="go" id="dtGo"></button><button type="button" id="dtNew">Change key</button><button type="button" id="dtClose">Close</button></div></form></dialog>`);

function getKey() {
  if (tmdbKey) return Promise.resolve(tmdbKey);
  return new Promise(ok => {
    let stop = null, over = false;
    const end = v => { if (over) return; over = true; clearTimeout(t); tmdbKey = v; ok(v); setTimeout(() => stop?.(), 0); };
    const t = setTimeout(() => end(''), 8000);
    stop = db.watch(KEYS, (rows, sure) => { const k = rows.find(x => x.id === 'tmdb')?.data.key; if (k || sure) end(k || ''); }, () => end(''));
  });
}
async function tmdb(path, params = {}, key = tmdbKey) {
  const u = new URL(TMDB + path), token = key.length > 40;
  for (const k in params) u.searchParams.set(k, params[k]);
  if (!token) u.searchParams.set('api_key', key);
  const r = await fetch(u, token ? { headers: { Authorization: 'Bearer ' + key } } : {});
  if (!r.ok) throw { code: r.status === 401 ? 'tmdb-key' : 'tmdb' };
  return r.json();
}
const whyNot = e => e?.code === 'tmdb-key' ? 'TMDB did not accept the key. Check it and try again.'
  : e?.code === 'tmdb' || e instanceof TypeError ? 'TMDB can’t be reached. Try again in a while.' : why(e);

/* returns the films it could be; sure is true when only one fits */
async function findFilm(title, year) {
  const ask = { query: title, include_adult: 'false', language: isGreek(title) ? 'el-GR' : 'en-US' };
  let found = year ? (await tmdb('/search/movie', { ...ask, year })).results : [];
  if (!found?.length) found = (await tmdb('/search/movie', ask)).results || [];
  const t = norm(title), votes = f => f.vote_count || 0;
  let same = found.filter(f => norm(f.title) === t || norm(f.original_title) === t);
  if (year && same.some(f => Math.abs(yearOf(f) - year) <= 1)) same = same.filter(f => Math.abs(yearOf(f) - year) <= 1);
  else if (year) return { sure: false, films: (same.length ? same : found).slice(0, 6) };
  same.sort((a, b) => votes(b) - votes(a));
  const known = same.filter(f => votes(f) >= votes(same[0]) / 100);
  return { sure: known.length === 1, films: (known.length ? known : found).slice(0, 6) };
}
async function filmDetails(id, title) {
  const f = await tmdb('/movie/' + id, { language: 'en-US', append_to_response: 'credits,translations' });
  const directors = (f.credits?.crew || []).filter(p => p.job === 'Director').map(p => p.name);
  const cast = (f.credits?.cast || []).slice(0, 5).map(p => p.name);
  const greek = (f.translations?.translations || []).find(x => x.iso_639_1 === 'el')?.data?.title || (f.original_language === 'el' ? f.original_title : '');
  const genre = (f.genres || []).map(g => ({ 'Science Fiction': 'Science fiction', Music: 'Musical' })[g.name] || g.name).find(g => g !== 'TV Movie');
  const alt = isGreek(title) ? f.title : greek || f.original_title;
  return {
    official: isGreek(title) ? greek : f.title, year: yearOf(f), genre: genre || '',
    imdb: imdbUrl(f.imdb_id), people: [...new Set([...directors, ...cast])].join(', ').slice(0, 300), alt: alt && norm(alt) !== norm(title) ? alt.slice(0, 200) : ''
  };
}
async function saveDetails(m, film) {
  const f = await filmDetails(film.id, m.title), now = byId.get(m.id), patch = {};
  if (!now) return;
  for (const k of ['year', 'genre', 'people', 'alt', 'imdb']) if (!now[k] && f[k]) patch[k] = f[k];
  // TROY becomes Troy
  if (now.title === now.title.toUpperCase() && f.official && norm(f.official) === norm(now.title)) patch.title = f.official;
  if (Object.keys(patch).length) await w(() => db.update('movies', m.id, patch));
}

/* one movie */
$('mFill').onclick = async () => {
  const title = $('mTitle').value.trim(); if (!title) { $('mTitle').focus(); return; }
  if (!await getKey()) { $('mDlg').close(); openDetails(); return; }
  $('mFill').disabled = true; $('mPick').innerHTML = ''; $('mHint').textContent = 'Searching TMDB…';
  try {
    const { sure, films } = await findFilm(title, Number($('mYear').value) || null);
    if ($('mTitle').value.trim() !== title) return;
    if (sure) await fillForm(films[0].id, title);
    else if (!films.length) $('mHint').textContent = 'TMDB has no film with this title. Check the spelling.';
    else {
      $('mPick').innerHTML = films.map(f => `<button type="button" class="chip" data-id="${esc(f.id)}">${esc(nameOf(f))}</button>`).join('');
      $('mHint').textContent = 'Several films could match. Choose yours under the title.'; $('mPick').scrollIntoView({ block: 'center' });
    }
  } catch (e) { $('mHint').textContent = whyNot(e); } finally { $('mFill').disabled = false; }
};
async function fillForm(id, title) {
  const f = await filmDetails(id, title); let n = 0;
  if ($('mTitle').value.trim() !== title) return;
  for (const k of ['year', 'genre', 'people', 'alt', 'imdb']) if (f[k] && !$(F[k]).value.trim()) { $(F[k]).value = f[k]; n++; }
  if (title === title.toUpperCase() && f.official && norm(f.official) === norm(title)) $('mTitle').value = f.official;
  $('mPick').innerHTML = '';
  $('mHint').textContent = n ? 'Filled in from TMDB: ' + (f.official || title) + (f.year ? ' (' + f.year + ')' : '') + '. Check it, then save.' : 'Nothing was missing.';
}
$('mPick').onclick = async e => {
  const id = e.target.closest('button')?.dataset.id; if (!id) return;
  try { await fillForm(id, $('mTitle').value.trim()); } catch (x) { $('mHint').textContent = whyNot(x); }
};
for (const [el, ev] of [['mDlg', 'close'], ['mForm', 'submit'], ['mTitle', 'input']]) $(el).addEventListener(ev, () => { $('mPick').innerHTML = ''; });

/* all movies without details */
const incomplete = () => movies.filter(m => !m.people || !m.imdb);
async function lookUp(list, progress = () => { }) {
  let n = 0, ok = 0; const missing = [];
  const r = await pool(list, async m => {
    const { sure, films } = await findFilm(m.title, m.year);
    if (sure) { await saveDetails(m, films[0]); ok++; filled.unshift(m.title + ' → ' + nameOf(films[0])); }
    else if (films.length) unsure.push({ m, films });
    else missing.push(m.title);
    progress(++n);
  });
  if (r.err) throw r.err;
  return { ok, missing };
}
function drawDetails(missing = []) {
  $('dtList').innerHTML = unsure.map((u, i) => `<li style="display:block;padding:10px 0"><strong>${esc(u.m.title)}</strong> <small>${esc(where(u.m))}</small>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px">${u.films.map(f => `<button type="button" class="chip" data-u="${i}" data-id="${esc(f.id)}">${esc(nameOf(f))}</button>`).join('')}</div></li>`).join('')
    + missing.map(t => `<li style="padding:10px 0"><span><strong>${esc(t)}</strong><br><small>Not found. Check the spelling.</small></span></li>`).join('')
    + filled.slice(0, 200).map(t => `<li style="padding:8px 0"><small>${esc(t)}</small></li>`).join('');
}
async function openDetails(newKey) {
  if (!$('dtDlg').open) $('dtDlg').showModal();
  if (looking) return;
  unsure = []; filled = []; drawDetails(); $('dtMsg').textContent = '';
  const key = await getKey(), ask = newKey === true || !key, n = incomplete().length;
  $('dtKeyBox').hidden = !ask; $('dtNew').hidden = ask; $('dtKey').value = '';
  $('dtGo').textContent = ask ? 'Save key' : 'Look up ' + n + (n === 1 ? ' movie' : ' movies'); $('dtGo').disabled = !ask && !n;
  if (!ask) $('dtMsg').textContent = n ? n + (n === 1 ? ' movie has' : ' movies have') + ' missing details.' : 'Every movie has its details.';
}
$('dtBtn').onclick = () => openDetails(); $('dtNew').onclick = () => openDetails(true); $('dtClose').onclick = () => $('dtDlg').close();
$('dtForm').onsubmit = async e => {
  e.preventDefault(); if (looking) return;
  looking = true; $('dtGo').disabled = true; let next = null;
  try {
    if (!$('dtKeyBox').hidden) {
      const key = $('dtKey').value.trim(); if (!key) return;
      $('dtMsg').textContent = 'Checking the key…';
      await tmdb('/configuration', {}, key);
      await w(() => db.set(KEYS, 'tmdb', { key })); tmdbKey = key; next = openDetails;
    } else {
      const list = incomplete(); unsure = []; filled = [];
      const r = await lookUp(list, n => { $('dtMsg').textContent = 'Looking up ' + n + ' of ' + list.length + '…'; });
      drawDetails(r.missing);
      $('dtMsg').textContent = 'Filled in ' + r.ok + ' of ' + list.length + '.' + (unsure.length ? ' Choose the right film for the others.' : '');
    }
  } catch (x) { drawDetails(); $('dtMsg').textContent = whyNot(x); }
  finally { looking = false; $('dtGo').disabled = false; if (next) next(); }
};
$('dtList').onclick = async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const u = unsure[+b.dataset.u], film = u?.films.find(f => String(f.id) === b.dataset.id); if (!film) return;
  b.disabled = true;
  try { await saveDetails(u.m, film); unsure = unsure.filter(x => x !== u); filled.unshift(u.m.title + ' → ' + nameOf(film)); drawDetails(); }
  catch (x) { b.disabled = false; $('dtMsg').textContent = whyNot(x); }
};

/* after “Add many”, look up the new movies by itself */
const saveAndRead = $('bForm').onsubmit;
$('bForm').onsubmit = async e => {
  const before = new Set(byId.keys());
  await saveAndRead(e);
  if ($('bDlg').open || looking || !await getKey()) return;
  await wait(800);
  const fresh = incomplete().filter(m => !before.has(m.id)); if (!fresh.length) return;
  looking = true; unsure = []; filled = [];
  try {
    const r = await lookUp(fresh), left = fresh.length - r.ok;
    toast('Details filled in for ' + r.ok + ' of ' + fresh.length + '.' + (left ? ' Press “Fill in missing details” for the rest.' : ''));
  } catch (x) { toast('The movies are saved, but without details. ' + whyNot(x)); } finally { looking = false; }
};


/* IMDb link: kept as a full address, and opened only if it holds a real IMDb code */
const imdbUrl = v => { const id = String(v || '').match(/tt\d{7,}/)?.[0]; return id ? 'https://www.imdb.com/title/' + id + '/' : ''; };
F.imdb = 'mImdb';
COLS.push(['IMDb', 'imdb']);
$('mNotes').closest('label').insertAdjacentHTML('beforebegin', `<label class="w"><span>IMDb link</span><input id="mImdb" maxlength="300" autocomplete="off" inputmode="url"
  pattern=".*tt[0-9]{7,}.*" title="Paste the film’s IMDb address" placeholder="https://www.imdb.com/title/tt0332452/"></label>
  <p class="w" style="margin:0"><a class="imdb" id="mImdbGo" href="https://www.imdb.com/" target="_blank" rel="noopener">Open on IMDb</a></p>`);
// With no link yet, it searches IMDb for the title, so that the right address can be copied from there.
const aimImdb = () => { $('mImdbGo').href = imdbUrl($('mImdb').value) || 'https://www.imdb.com/find/?s=tt&q=' + encodeURIComponent($('mTitle').value.trim()); };
for (const ev of ['pointerdown', 'focus', 'click']) $('mImdbGo').addEventListener(ev, aimImdb);
const saveOne = $('mForm').onsubmit;
$('mForm').onsubmit = e => { $('mImdb').value = imdbUrl($('mImdb').value); return saveOne(e); };


/* seen or not: each account keeps its own answer on the film, in a field named after it */
function seenKey() { return 'seen_' + (user?.email ? hash(user.email.toLowerCase()) : 'me'); }
function aimSeen() {
  for (const k in F) if (k.startsWith('seen_')) delete F[k];
  F[seenKey()] = 'mSeen';
}
function seenButton(m) {
  const on = Boolean(m[seenKey()]);
  return `<button type="button" class="seen" data-seen="${esc(m.id)}" aria-pressed="${on}">${on ? 'Seen' : 'Not seen'}</button>`;
}
COLS.push(['Seen', { toString: seenKey }]);
$('mSpots').insertAdjacentHTML('afterend', '<label><span>Have I seen it?</span><select id="mSeen"><option value="">Not seen</option><option value="yes">Seen</option></select></label>');
$('view').addEventListener('click', async e => {
  const b = e.target.closest('[data-seen]'), m = b && byId.get(b.dataset.seen); if (!m) return;
  b.disabled = true;
  try { await w(() => db.update('movies', m.id, { [seenKey()]: m[seenKey()] ? '' : 'yes' })); } catch (x) { toast(why(x)); }
  b.disabled = false;
});