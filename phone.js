/* 夜栖 · 手机版
 * 手机里存一份数据（电脑关着也能看、能改）；和云（Supabase）同步：
 *   · 快照：电脑传上来的各页面内容；
 *   · 操作：手机上的修改，手机自己马上显示，电脑打开后照做一遍；
 *   · 故事 / 热点 / 截图复盘：手机自己调用 DeepSeek（谁先打开谁生成）。
 * app.js（和电脑上同一份）照常请求 /api/...，这里接管这些请求。 */
window.PHONE = true;
(() => {
'use strict';
const p2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const today = () => ymd(new Date());
const mmdd = ts => { const d = ts ? new Date(ts) : new Date(); return `${p2(d.getMonth() + 1)}/${p2(d.getDate())}`; };
const clone = x => (x === undefined || x === null) ? x : JSON.parse(JSON.stringify(x));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const newId = () => 9000000000000 + Math.floor(Math.random() * 999999999);  // 手机上新建的东西先用临时编号
const uniq = a => [...new Set(a.filter(Boolean))];
const realFetch = window.fetch.bind(window);
const LS = window.localStorage;
const WD = '一二三四五六日';

/* ============================== 手机里的数据 ============================== */
const M = {base: {}, ops: [], cfg: {}, since: {}, meta: {}};
const idb = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('yosumi', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const t = db.transaction('kv', mode); const q = fn(t.objectStore('kv'));
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error);
  }));
  return {get: k => run('readonly', s => s.get(k)), put: (k, v) => run('readwrite', s => s.put(v, k))};
})();
let saveT = 0;
function save() { clearTimeout(saveT); saveT = setTimeout(() => idb.put('state', M).catch(() => {}), 300); }
const ready = idb.get('state').then(s => { if (s) Object.assign(M, s); rebuild(); }).catch(() => rebuild());

/* 显示用的数据 = 云上的快照 + 还没被电脑处理的修改 */
let VIEW = {}, VER = 1;
const bump = () => { VER++; };
function V(k, dflt) {
  if (!(k in VIEW)) {
    if (M.base[k]) VIEW[k] = clone(M.base[k].data);
    else if (dflt !== undefined) VIEW[k] = dflt;
    else return null;
  }
  return VIEW[k];
}
function rebuild() { VIEW = {}; for (const op of M.ops.slice().sort((a, b) => a.ts - b.ts)) patch(op); bump(); }
const vkey = raw => '/api/viewer/' + encodeURIComponent(decodeURIComponent(raw));
const normKey = k => k.startsWith('/api/viewer/') ? vkey(k.slice(12)) : k;
const aiCfg = () => M.cfg.ai || {};

function record(path, body) {
  const op = {id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), ts: Date.now(), path, body, pushed: false};
  M.ops.push(op); patch(op); bump(); save(); syncSoon();
  return op;
}

/* ============================== 修改：手机上马上显示 ============================== */
function viewerByAsk(id) {
  const keys = uniq([...Object.keys(VIEW), ...Object.keys(M.base)]).filter(k => k.startsWith('/api/viewer/'));
  for (const k of keys) {
    const d = k in VIEW ? VIEW[k] : M.base[k] && M.base[k].data;
    if (d && (d.asks || []).some(a => String(a.id) === String(id))) return V(k);
  }
  return null;
}
function storyKeys(id) { return ['/api/story/' + id, '/api/story'].map(k => { const d = V(k); return d && d.story && String(d.story.id) === String(id) ? d.story : null; }).filter(Boolean); }
const PLAN_LABEL = [['add', '要加'], ['prepare', '要准备'], ['change', '要改']];
function planTexts(plan) {
  const out = [];
  for (const [k, label] of PLAN_LABEL) for (const t of (plan && plan[k]) || []) if (typeof t === 'string' && t.trim()) out.push(`${label}：${t.trim()}`);
  return out;
}
function menuItem(d) {
  return {name: (d.name || '').trim(), box: d.box, cat: d.cat === '吃的' ? '吃的' : '饮料', weird: d.weird || '正常',
    origin: d.origin === '中' ? '中' : '日', tip: d.tip || '', status: d.status || '上架'};
}

const PATCH = [
  [/^\/api\/viewer\/([^/]+)$/, (m, b, op) => {
    const oid = decodeURIComponent(m[1]), d = V(vkey(m[1])), L = V('/api/viewers');
    const li = L && (L.viewers || []).find(v => v.open_id === oid);
    if (!d) return;
    if ('call' in b) { d.call = (b.call || '').trim().slice(0, 20); if (li) li.call = d.call; }
    if ('no_name' in b) { d.no_name = !!b.no_name; if (li) li.no_name = d.no_name; }
    if ('age' in b) { const f = ['成年', '未成年'].includes(b.age) ? b.age : ''; d.age = f; d.age_src = '手动'; d.age_note = ''; if (li) li.age = f; }
    if ('birthday' in b) d.birthday = (b.birthday || '').trim();
    if (b.ask) { d.asks = d.asks || []; if (!d.asks.some(a => String(a.id) === String(b._tmp))) d.asks.unshift({id: b._tmp, text: b.ask.trim().slice(0, 80), created: mmdd(op.ts), done: ''}); }
    if (b.ask_delete) d.asks = (d.asks || []).filter(a => String(a.id) !== String(b.ask_delete));
    if (b.feature_delete) d.features = (d.features || []).filter(f => f.text !== b.feature_delete);
  }],
  [/^\/api\/viewer\/([^/]+)\/delete$/, m => {
    const oid = decodeURIComponent(m[1]); VIEW[vkey(m[1])] = null;
    const L = V('/api/viewers'); if (L) L.viewers = (L.viewers || []).filter(v => v.open_id !== oid);
  }],
  [/^\/api\/ask\/done$/, (m, b, op) => {
    const d = viewerByAsk(b.id); const a = d && d.asks.find(x => String(x.id) === String(b.id));
    if (a) a.done = b.undo ? '' : mmdd(op.ts);
  }],
  [/^\/api\/story$/, (m, b, op) => {
    const act = b.action;
    if (act === 'seen') { const h = V('/api/home'); if (h) h._seen_day = ymd(new Date(op.ts)); }
    if (act === 'save') {
      for (const s of storyKeys(b.id)) { if (!s.edited) s.original = s.body; s.title = b.title || s.title; s.body = b.body || ''; s.edited = true; }
      const L = V('/api/stories'); const it = L && L.stories.find(x => String(x.id) === String(b.id)); if (it) { it.title = b.title || it.title; it.edited = true; }
    }
    if (act === 'feedback') for (const s of storyKeys(b.id)) s.feedback = b.text || '';
    if (act === 'lore') {
      const st = V('/api/story'); if (st && st.lore_pending) st.lore_pending = b.status === '待确认' ? st.lore_pending : st.lore_pending.filter(x => String(x.id) !== String(b.id));
      const L = V('/api/stories');
      if (L && L.lore) {
        const it = L.lore.find(x => String(x.id) === String(b.id));
        if (it) { it.status = b.status || '已确认'; if (b.text && b.text.trim()) it.text = b.text.trim(); }
        if (b.status === '不要') L.lore = L.lore.filter(x => String(x.id) !== String(b.id));
      }
    }
    if (act === 'lore_add' && (b.text || '').trim()) { const L = V('/api/stories', {stories: [], lore: [], persona: ''}); L.lore = L.lore || []; L.lore.unshift({id: b._tmp, text: b.text.trim(), status: '已确认'}); }
    if (act === 'delete') {
      const L = V('/api/stories'); if (L) L.stories = L.stories.filter(x => String(x.id) !== String(b.id));
      const st = V('/api/story'); if (st && st.story && String(st.story.id) === String(b.id)) st.story = null;
      VIEW['/api/story/' + b.id] = null;
    }
  }],
  [/^\/api\/persona$/, (m, b) => { const L = V('/api/stories', {stories: [], lore: [], persona: ''}); L.persona = b.text || ''; }],
  [/^\/api\/trends\/done$/, (m, b) => {
    for (const k of ['/api/trends?day=' + b.day, '/api/trends']) {
      const t = V(k); const it = t && t.day === b.day && t.data && (t.data.items || [])[b.idx];
      if (it) { if (b.undo) delete it.done; else it.done = true; }
    }
  }],
  [/^\/api\/review\/(\d+)$/, (m, b) => {
    const sid = m[1], d = V('/api/review/' + sid);
    if (b.action === 'delete') { VIEW['/api/review/' + sid] = null; const L = V('/api/reviews'); if (L) L.sessions = L.sessions.filter(s => String(s.id) !== sid); return; }
    if (!d) return;
    if (b.action === 'plan_done') {
      const p = (d.plans || []).find(x => String(x.id) === String(b.id)); if (p) p.done = 1;
      const h = V('/api/home'); if (h && h.plans) h.plans = h.plans.filter(x => String(x.id) !== String(b.id));
    }
    if (b.action === 'edit') {
      const f = b.field || '', key = f.startsWith('big.') ? 'big' : 'quick', data = d[key];
      const sub = f.includes('.') ? f.split('.')[1] : f;
      if (data && (sub === 'three' || sub === 'good' || sub === 'bad')) data[sub] = b.value;
    }
  }],
  [/^\/api\/menu$/, (m, b) => {
    const mn = V('/api/menu'); if (!mn) return;
    if (b.action === 'item') {
      const it = menuItem(b.data || {}), key = b.old || it.name;
      const i = mn.items.findIndex(x => x.name === key);
      if (i >= 0) mn.items[i] = it; else if (!mn.items.some(x => x.name === it.name)) mn.items.push(it);
    }
    if (b.action === 'status') for (const x of mn.items) if (x.name === b.name) x.status = b.status;
    if (b.action === 'purge') mn.items = mn.items.filter(x => !(x.name === b.name && x.status === '下架'));
    if (b.action === 'section') {
      const v = b.value;
      if (b.sec === 'tiers') mn.tiers = v.filter(t => t.name).map(t => ({name: t.name.trim(), battery: parseFloat(t.battery) || 0, keys: t.keys || t.name.trim()}));
      if (b.sec === 'lines') mn.lines = Object.fromEntries(Object.entries(v).filter(([, x]) => x));
      if (b.sec === 'blind') mn.blind = v.filter(x => x.name).map(x => ({name: x.name, recipe: x.recipe || '', say: x.say || '', kind: x.kind === '难喝' ? '难喝' : '好喝'}));
      if (b.sec === 'jars') mn.jars = Object.fromEntries(Object.entries(v).map(([lv, j]) => [lv, {name: j.name || '', box: j.box || '', uses: (j.uses || '').split(/[、,，\n]/).map(s => s.trim()).filter(Boolean).join('、')}]));
      if (b.sec === 'topics') {
        mn.topics = v.map(s => s.trim()).filter(Boolean);
        const lib = mn.topic_lib; if (lib) {
          const known = new Set([...lib.fresh, ...lib.used].map(x => x.topic));
          lib.fresh = lib.fresh.filter(x => mn.topics.includes(x.topic)); lib.used = lib.used.filter(x => mn.topics.includes(x.topic));
          for (const t of mn.topics) if (!known.has(t)) lib.fresh.push({topic: t, used: false, skips: 0, today: false});
        }
      }
    }
  }],
  [/^\/api\/topic$/, (m, b, op) => {
    const mn = V('/api/menu'), lib = mn && mn.topic_lib; if (!lib) return;
    if (b.remove) { mn.topics = (mn.topics || []).filter(t => t !== b.remove); lib.fresh = lib.fresh.filter(x => x.topic !== b.remove); lib.used = lib.used.filter(x => x.topic !== b.remove); }
    else if (b.topic && b.undo) { const x = lib.used.find(x => x.topic === b.topic); if (x) { lib.used = lib.used.filter(y => y !== x); lib.fresh.unshift({topic: x.topic, used: false, skips: x.skips || 0, today: false}); } }
    else if (b.topic) { const x = lib.fresh.find(x => x.topic === b.topic); if (x) { lib.fresh = lib.fresh.filter(y => y !== x); lib.used.unshift({topic: x.topic, used: true, when: mmdd(op.ts), back: '', skips: x.skips || 0}); } }
    lib.left_today = lib.fresh.filter(x => !x.today).length;
  }],
  [/^\/api\/note$/, (m, b) => {
    const h = V('/api/home'); if (!h) return;
    if (b.done && h.plans) h.plans = h.plans.filter(x => String(x.id) !== String(b.done));
    if (b.unthanked && h.unthanked) h.unthanked = h.unthanked.filter(x => String(x.id) !== String(b.unthanked));
  }],
  [/^\/api\/cloud\/story_put$/, (m, b) => {
    const full = {id: b._tmp, day: b.day, title: b.title, body: b.body, edited: false, original: '', feedback: '', ...(b.extra || {})};
    const pend = (b.new_lore || []).map(x => ({id: x._tmp, text: x.text, status: '待确认'}));
    VIEW['/api/story/' + b._tmp] = {story: clone(full)};
    const st = V('/api/story', {story: null, lore_pending: []});
    if (!st.story || st.story.day <= b.day) st.story = full;
    st.lore_pending = [...pend, ...(st.lore_pending || [])];
    const L = V('/api/stories', {stories: [], lore: [], persona: ''});
    if (!L.stories.some(x => String(x.id) === String(b._tmp))) L.stories.unshift({id: b._tmp, day: b.day, title: b.title, edited: false, kind: (b.extra || {}).kind || ''});
    L.lore = [...clone(pend), ...(L.lore || [])];
  }],
  [/^\/api\/cloud\/trends_put$/, (m, b) => {
    const base = V('/api/trends') || {};
    const obj = {day: b.day, data: b.data, days: uniq([b.day, ...(base.days || [])]), latest: null, today: b.day};
    VIEW['/api/trends?day=' + b.day] = obj;
    if (!base.day || base.day <= b.day) VIEW['/api/trends'] = clone(obj);
  }],
  [/^\/api\/prep$/, (m, b, op) => {
    const p = V('/api/prep'); if (!p) return;
    const all = k => [...p[k].cands, ...p[k].chosen, ...p[k].done];
    const find = id => { for (const k of ['topic', 'act']) { const x = all(k).find(x => String(x.id) === String(id)); if (x) return [k, x]; } return [null, null]; };
    const [k, x] = b.id !== undefined ? find(b.id) : [null, null];
    const drop = (kk, xx) => { for (const s of ['cands', 'chosen', 'done']) p[kk][s] = p[kk][s].filter(y => y !== xx); };
    if (b.act === 'choose' && x) { drop(k, x); p[k].chosen.unshift(x); }
    if (b.act === 'unchoose' && x) { drop(k, x); p[k].cands.push(x); }
    if (b.act === 'delete' && x) drop(k, x);
    if (b.act === 'done' && x) { drop(k, x); p[k].done.unshift(x); }
    if (b.act === 'remove' && x) drop(k, x);
    if (b.act === 'add' && b.title && p[b.kind] && !all(b.kind).some(y => String(y.id) === String(b._tmp))) p[b.kind].chosen.unshift({id: b._tmp, title: b.title.trim().slice(0, 40), mine: true});
    if (b.act === 'refill' && b.all && p[b.kind]) p[b.kind].cands = [];
  }],
  [/^\/api\/cloud\/prep_put$/, (m, b) => {
    const p = V('/api/prep'); if (!p) return;
    for (const it of b.items || []) {
      const k = it.kind === 'act' ? 'act' : 'topic';
      if (!p[k].cands.some(y => String(y.id) === String(it._tmp))) p[k].cands.push({...it, id: it._tmp});
    }
  }],
  [/^\/api\/prefs$/, (m, b) => { const p = V('/api/prep'); if (p) p.prefs = {...p.prefs, ...b}; }],
  [/^\/api\/memos$/, (m, b, op) => {
    const d = V('/api/memos'); if (!d) return;
    const now = op.ts / 1000, mm = d.memos.find(x => String(x.id) === String(b.id));
    const cat = d.cats.includes(b.cat) ? b.cat : d.cats[d.cats.length - 1];
    if (b.act === 'add' && !d.memos.some(x => String(x.id) === String(b._tmp))) d.memos.unshift({id: b._tmp, text: (b.text || '').trim(), cat, pinned: 0, created: now, updated: now});
    if (b.act === 'edit' && mm) { mm.text = (b.text || '').trim(); mm.cat = cat; mm.updated = now; }
    if (b.act === 'pin' && mm) mm.pinned = mm.pinned ? 0 : 1;
    if (b.act === 'delete') d.memos = d.memos.filter(x => String(x.id) !== String(b.id));
    if (b.act === 'cat_add' && b.name && !d.cats.includes(b.name.trim())) d.cats.push(b.name.trim().slice(0, 8));
    if (b.act === 'cat_rename' && d.cats.includes(b.old) && b.name) { const n = b.name.trim().slice(0, 8); d.cats[d.cats.indexOf(b.old)] = n; d.memos.forEach(x => { if (x.cat === b.old) x.cat = n; }); }
    if (b.act === 'cat_delete' && d.cats.includes(b.old) && d.cats.length > 1) { d.cats = d.cats.filter(c => c !== b.old); const to = d.cats[d.cats.length - 1]; d.memos.forEach(x => { if (x.cat === b.old) x.cat = to; }); }
    if (b.act === 'cat_move' && d.cats.includes(b.old)) { const i = d.cats.indexOf(b.old), j = Math.max(0, Math.min(d.cats.length - 1, i + (b.step || 0))); d.cats.splice(j, 0, d.cats.splice(i, 1)[0]); }
    d.memos.sort((a, c) => (c.pinned - a.pinned) || (c.updated - a.updated));
  }],
  [/^\/api\/cloud\/seen$/, (m, b) => { const h = V('/api/home'); if (h && b.trends) h._trends_seen = b.trends; }],
  [/^\/api\/cloud\/review_put$/, (m, b) => {
    const sid = String(b.sid), d = V('/api/review/' + sid); if (!d) return;
    if (b.shots) d.shots = b.shots;
    if (b.interact_rate !== null && b.interact_rate !== undefined && d.stats) d.stats.interact_rate = b.interact_rate;
    let fresh = null;
    if (b.quick) {
      d.quick = b.quick;
      fresh = planTexts(b.quick.plan).map((text, i) => ({id: (b.plan_tmps || [])[i] || newId(), text, done: 0}));
      d.plans = [...(d.plans || []).filter(p => p.done), ...fresh];
    }
    const L = V('/api/reviews'); const it = L && L.sessions.find(s => String(s.id) === sid);
    if (it) { if (b.shots) it.shots = true; if (b.quick) it.quick = true; }
    const h = V('/api/home');
    if (h && h.last_review && String(h.last_review.id) === sid) { if (b.shots) h.last_review.shots = true; if (fresh) h.plans = fresh.slice(0, 6).map(p => ({id: p.id, text: p.text})); }
  }],
];
function patch(op) {
  for (const [re, fn] of PATCH) {
    const m = op.path.match(re);
    if (m) { try { fn(m, op.body || {}, op); } catch (e) { console.warn('patch', op.path, e); } return; }
  }
}

/* ============================== 读：各页面要的内容 ============================== */
function storyToday() { const d = V('/api/story'); return d && d.story && d.story.day === today() ? d.story : null; }
function trendsToday() {
  const t = today(), a = V('/api/trends?day=' + t), b = V('/api/trends');
  return (a && a.data) ? a.data : (b && b.day === t && b.data) ? b.data : null;
}
function brief(s) {
  if (!s) return null;
  const body = s.body || '';
  return {id: s.id, title: s.title, excerpt: body.replace(/\n/g, '').slice(0, 90) + (body.length > 90 ? '……' : ''), kind: s.kind || ''};
}
function homeView() {
  const h = clone(V('/api/home')) || {warnings: [], week: [], brief: {likely: [], dates: []}, unthanked: [], plans: [], topics_left: {left: 0}, jars: 0, trends: {}};
  const t = today(), same = h.today === t, wd = (new Date().getDay() + 6) % 7;
  h.today = t; h.weekday = WD[wd]; h.friday = wd === 4;
  if (aiCfg().open_days) h.is_open_day = aiCfg().open_days.includes(wd);
  const s = storyToday(); h.story = brief(s);
  h.story_seen = !!s && ((same && h.story_seen) || h._seen_day === t);
  const td = trendsToday(), items = (td && td.items) || [];
  h.trends = {ready: !!td, count: items.length, videos: ((td && td.videos) || []).length,
    seen: !!td && ((same && (h.trends || {}).seen) || h._trends_seen === t), job: JOBS.trends || null,
    hot: items.filter(x => x.status === '正热').length, up: items.filter(x => x.status === '上升中').length};
  h.story_job = JOBS.story || null; h.live = false; h.ai_ready = !!aiCfg().key;
  return h;
}
function trendsView(day) {
  const t = today(), base = V('/api/trends') || {days: []};
  if (!day) {
    const data = trendsToday();
    const days = uniq([...(data ? [t] : []), ...(base.days || [])]).sort().reverse();
    if (data && homeView().trends.seen === false && M.meta.seenSent !== t) { M.meta.seenSent = t; setTimeout(() => record('/api/cloud/seen', {trends: t}), 0); }
    return {day: t, data, days, job: JOBS.trends || null, latest: data ? null : days[0] || null, today: t};
  }
  const d = V('/api/trends?day=' + day) || (base.day === day ? base : null);
  return {day, data: d ? d.data : null, days: uniq([...(base.days || []), day]).sort().reverse(), job: JOBS.trends || null, latest: null, today: t};
}
function viewersView(q, f) {
  const all = ((V('/api/viewers') || {}).viewers) || [];
  const counts = {'全部': 0, '存罐客': 0, '常聊': 0, '路人': 0, '不念名字': 0}, out = [];
  for (const v of all) {
    if (q && !((v.name || '').includes(q) || (v.call || '').includes(q))) continue;
    const j = !!v.jar, cats = ['全部'];
    if (j) cats.push('存罐客');
    if (v.tier !== '路人' && !j) cats.push('常聊');
    if (v.tier === '路人' && !j) cats.push('路人');
    if (v.no_name) cats.push('不念名字');
    cats.forEach(c => counts[c]++);
    if (cats.includes(f)) out.push(v);
  }
  return {viewers: out.slice(0, 200), counts};
}
const ERR = (error, status = 400) => ({__status: status, ok: false, error});
function getRoute(path, q) {
  let m;
  if (path === '/api/version') return {v: VER, live: false, jobs: JOBS};
  if (path === '/api/home') return homeView();
  if (path === '/api/live') return {live: false, v: VER};
  if (path === '/api/story') { const d = V('/api/story') || {}; return {story: storyToday(), lore_pending: d.lore_pending || [], job: JOBS.story || null}; }
  if ((m = path.match(/^\/api\/story\/(\d+)$/))) return V('/api/story/' + m[1]) || ERR('手机上没有这个故事（电脑还没同步过来）', 404);
  if (path === '/api/stories') return V('/api/stories') || {stories: [], lore: [], persona: ''};
  if (path === '/api/reviews') return V('/api/reviews') || {sessions: []};
  if ((m = path.match(/^\/api\/review\/(\d+)$/))) {
    const d = V('/api/review/' + m[1]);
    if (!d) return ERR('手机上没有这一场（太早了，或者电脑还没同步过来）', 404);
    return {...d, jobs: {quick: JOBS['quick' + m[1]] || null, shots: JOBS['shots' + m[1]] || null, big: null}};
  }
  if (path === '/api/trends') return trendsView(q.get('day'));
  if (path === '/api/calendar') { const k = '/api/calendar?m=' + q.get('m'); return V(k) || ERR('这个月份电脑还没同步过来', 404); }
  if (path === '/api/viewers') return viewersView((q.get('q') || '').trim(), q.get('f') || '全部');
  if ((m = path.match(/^\/api\/viewer\/([^/]+)$/))) return V(vkey(m[1])) || ERR('找不到这位客人', 404);
  if (path === '/api/menu') return V('/api/menu') || ERR('菜单还没从电脑同步过来', 404);
  if (path === '/api/prep') {
    const p = clone(V('/api/prep')); if (!p) return ERR('还没从电脑同步过来', 404);
    for (const k of ['topic', 'act']) { const j = JOBS['prep_' + k]; p[k].busy = busyJob('prep_' + k); p[k].error = j && j.done ? j.error : ''; }
    return p;
  }
  if (path === '/api/memos') return V('/api/memos') || {cats: ['话题', '灵感', '视频', '梗', '待办', '其他'], memos: []};
  if (path === '/api/recordings') return {folder: '', exists: false, files: []};
  if (path === '/api/settings') return {items: [], logs: [], base: ''};
  return ERR('手机上没有这个功能', 404);
}

/* ============================== 写：手机上的操作 ============================== */
function menuCheck(b) {
  const mn = V('/api/menu'); if (!mn) return '菜单还没从电脑同步过来';
  if (b.action === 'item') {
    const it = menuItem(b.data || {}), key = b.old || it.name;
    if (!it.name) return '名称不能为空';
    if (!mn.tiers.some(t => t.name === it.tier)) return '档位不对';
    if (it.name !== key && mn.items.some(x => x.name === it.name)) return `「${it.name}」已经有了`;
    if (!mn.items.some(x => x.name === key) && mn.items.some(x => x.name === it.name)) return `「${it.name}」已经有了`;
  }
  if (b.action === 'section' && b.sec === 'tiers' && !(b.value || []).some(t => t.name)) return '至少要有一个档位';
  return '';
}
const busyJob = k => JOBS[k] && !JOBS[k].done;
async function post(path, body, raw) {
  let m;
  if (/^\/api\/(live|test|thank|reroll|open|apps|read|phone)/.test(path)) return ERR('这个功能只能在电脑上用');
  if (path === '/api/story' && body.action === 'new') { if (!busyJob('story')) genStory(true); return {ok: true}; }
  if (path === '/api/story' && body.action === 'lore_add') body._tmp = newId();
  if (path === '/api/trends/run') { if (!busyJob('trends')) genTrends(); return {ok: true}; }
  if ((m = path.match(/^\/api\/review\/(\d+)\/shots$/))) {
    const files = raw ? raw.getAll('file').filter(f => f && f.size) : [];
    if (!files.length) return ERR('没有收到图片');
    if (!aiCfg().key) return ERR('电脑那边还没有填 DeepSeek 的密钥');
    shotsJob(m[1], files); return {ok: true};
  }
  if ((m = path.match(/^\/api\/review\/(\d+)$/))) {
    if (body.action === 'big') return ERR('大复盘要用电脑上的录像，请在电脑上做');
    if (body.action === 'quick') { if (!busyJob('quick' + m[1])) runJob('quick' + m[1], '小复盘', (j, log) => quickFor(m[1], (V('/api/review/' + m[1]) || {}).shots || {}, log, j)); return {ok: true}; }
  }
  if (path === '/api/menu') {
    if (body.action === 'try') return ERR('「试一下」要在电脑上用');
    const e = menuCheck(body); if (e) return ERR(e);
  }
  if (/^\/api\/viewer\/[^/]+$/.test(path) && body.ask) body._tmp = newId();
  if (path === '/api/topic' && body.next) return {ok: true};
  if (path === '/api/prep') {
    const p = V('/api/prep'); if (!p) return ERR('还没从电脑同步过来');
    if (body.act === 'add') { if (!(body.title || '').trim()) return ERR('写点什么再加吧'); body._tmp = newId(); }
    let kind = body.kind;
    if (body.id !== undefined) for (const k of ['topic', 'act']) if ([...p[k].cands, ...p[k].chosen, ...p[k].done].some(x => String(x.id) === String(body.id))) kind = k;
    body.noregen = true;  // 补新的由手机自己来写，电脑那边只照做修改
    if (body.act === 'delete' && body.id !== undefined) { const x = [...p.topic.cands, ...p.act.cands].find(x => String(x.id) === String(body.id)); if (x) body.title = x.title; }
    record(path, body);
    if (['choose', 'delete', 'refill'].includes(body.act) && (kind === 'topic' || kind === 'act')) {
      if (!aiCfg().key) return {ok: true, msg: '电脑那边还没有填 DeepSeek 的密钥，新的候选要等电脑来写'};
      genPrep(kind);
    }
    return {ok: true};
  }
  if (path === '/api/memos') {
    const d = V('/api/memos') || {cats: [], memos: []};
    if (body.act === 'add') { if (!(body.text || '').trim()) return ERR('写点什么再记吧'); body._tmp = newId(); }
    if (body.act === 'edit' && !(body.text || '').trim()) return ERR('内容不能为空');
    if (body.act === 'cat_add') { const n = (body.name || '').trim(); if (!n) return ERR('分类名不能为空'); if (d.cats.includes(n)) return ERR('已经有这个分类了'); }
    if (body.act === 'cat_rename') { const n = (body.name || '').trim(); if (!n) return ERR('分类名不对'); if (n !== body.old && d.cats.includes(n)) return ERR('已经有这个分类了'); }
    if (body.act === 'cat_delete' && d.cats.length <= 1) return ERR('至少要留一个分类');
  }
  record(path, body);
  if (path === '/api/topic' && body.generate) return {ok: true, msg: '电脑开着的时候会生成新话题'};
  if (path === '/api/menu') return {ok: true, menu: V('/api/menu')};
  return {ok: true};
}

/* ============================== 接管 /api/ 请求 ============================== */
const resp = (obj) => new Response(JSON.stringify(obj), {status: obj && obj.__status || 200, headers: {'Content-Type': 'application/json'}});
window.fetch = async (input, opt = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  if (!url.startsWith('/api/')) return realFetch(input, opt);
  await ready;
  const u = new URL(url, location.origin);
  try {
    if ((opt.method || 'GET').toUpperCase() === 'GET') return resp(getRoute(u.pathname, u.searchParams));
    const raw = (typeof FormData !== 'undefined' && opt.body instanceof FormData) ? opt.body : null;
    const body = raw ? {} : JSON.parse(opt.body || '{}');
    return resp(await post(u.pathname, body, raw));
  } catch (e) { console.error(e); return resp(ERR(e.message || String(e), 500)); }
};

/* ============================== 云同步 ============================== */
let CLOUD = null;
async function cloudCfg() {
  if (CLOUD) return CLOUD;
  try { const r = await realFetch('cloud.json', {cache: 'no-cache'}); if (r.ok) { CLOUD = await r.json(); LS.setItem('ys_cloud', JSON.stringify(CLOUD)); } } catch (e) {}
  if (!CLOUD) try { CLOUD = JSON.parse(LS.getItem('ys_cloud') || 'null'); } catch (e) {}
  if (!CLOUD || !CLOUD.url || !CLOUD.key) throw new Error('电脑上还没有设置云同步（或者手机网页还没更新）');
  return CLOUD;
}
const sess = () => { try { return JSON.parse(LS.getItem('ys_sess') || 'null'); } catch (e) { return null; } };
function keepSess(d) { LS.setItem('ys_sess', JSON.stringify({access: d.access_token, refresh: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, email: (d.user && d.user.email) || (sess() || {}).email})); }
async function authCall(params, body) {
  const c = await cloudCfg();
  const r = await realFetch(c.url + '/auth/v1/token?' + params, {method: 'POST', headers: {apikey: c.key, 'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error_description || d.msg || d.message || ('登录失败 ' + r.status)), {status: r.status});
  keepSess(d); return d;
}
async function token() {
  const s = sess(); if (!s) throw Object.assign(new Error('还没登录'), {login: true});
  if (Date.now() < s.exp - 60000) return s.access;
  try { return (await authCall('grant_type=refresh_token', {refresh_token: s.refresh})).access_token; }
  catch (e) { if (e.status === 400 || e.status === 401) { LS.removeItem('ys_sess'); throw Object.assign(new Error('登录过期了，请重新登录'), {login: true}); } throw e; }
}
async function rest(method, path, body) {
  const c = await cloudCfg(), tk = await token();
  const r = await realFetch(c.url + path, {method, headers: {apikey: c.key, Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body)});
  if (!r.ok) throw new Error('云端返回 ' + r.status + '：' + (await r.text()).slice(0, 150));
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function pull(kind) {
  let since = M.since[kind], out = [];
  if (since) since = new Date(new Date(since).getTime() - 10000).toISOString();  // 往回多拿 10 秒，不漏
  for (;;) {
    const q = new URLSearchParams({select: 'kind,id,data,updated,deleted,synced', kind: 'eq.' + kind, order: 'synced.asc', limit: '1000'});
    if (since) q.set('synced', 'gt.' + since);
    const rows = await rest('GET', '/rest/v1/docs?' + q) || [];
    out = out.concat(rows);
    if (rows.length) { since = rows[rows.length - 1].synced; M.since[kind] = since; }
    if (rows.length < 1000) return out;
  }
}
const putDocs = items => rest('POST', '/rest/v1/rpc/put_docs', {items});
async function claim(job) { try { return !!(await rest('POST', '/rest/v1/rpc/claim', {job, who: 'phone', ttl: 900})); } catch (e) { return false; } }
async function finish(job) { try { await putDocs([{kind: 'lock', id: job, data: {who: 'phone', done: 1}, updated: Date.now() + 60000}]); } catch (e) {} }

let syncing = null, syncT = 0;
const SYNC = {state: '', at: 0, err: ''};
function syncSoon() { clearTimeout(syncT); syncT = setTimeout(sync, 1500); }
async function sync() {
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      SYNC.state = '同步中……';
      const up = M.ops.filter(o => !o.pushed);
      if (up.length) { await putDocs(up.map(o => ({kind: 'op', id: o.id, data: {path: o.path, body: o.body, ts: o.ts}, updated: o.ts}))); up.forEach(o => o.pushed = true); }
      for (const r of await pull('snap')) {
        const k = normKey(r.id);
        if (r.deleted) delete M.base[k];
        else if (!M.base[k] || r.updated >= M.base[k].updated) M.base[k] = {data: r.data, updated: r.updated};
      }
      for (const r of await pull('cfg')) M.cfg[r.id] = r.data;
      for (const r of await pull('op')) {
        const i = M.ops.findIndex(o => o.id === r.id);
        if (r.deleted) { if (i >= 0) M.ops.splice(i, 1); }          // 电脑已经照做了
        else if (i < 0 && r.data && r.data.path) M.ops.push({id: r.id, ts: r.data.ts, path: r.data.path, body: r.data.body, pushed: true});
      }
      rebuild(); save();
      SYNC.at = Date.now(); SYNC.err = ''; SYNC.state = '';
      return true;
    } catch (e) {
      SYNC.err = e.message || String(e); SYNC.state = '';
      if (e.login) showLogin(e.message);
      return false;
    } finally { syncing = null; bump(); }
  })();
  return syncing;
}

/* ============================== AI（手机自己做） ============================== */
const JOBS = {};
async function runJob(key, title, fn) {
  const j = JOBS[key] = {kind: key, title, lines: [], pct: 3, done: false, error: ''};
  bump();
  const log = s => { j.lines.push(s); bump(); };
  try { await fn(j, log); j.pct = 100; }
  catch (e) { j.error = e.message || String(e); log('出错了：' + j.error); }
  finally { j.done = true; bump(); }
}
function parseJSON(text) {
  text = (text || '').trim();
  try { return JSON.parse(text); } catch (e) { const m = text.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]); throw new Error('AI 返回的不是完整的 JSON'); }
}
/* 请求看门狗：iPhone 切到后台 / 锁屏时，正在进行的请求常常被系统悄悄掐断，计时器也会暂停，
   以前会一直卡在「正在想……」。现在按真实时间检查，超时就中断；从后台回来时，后台期间的请求直接中断重来。 */
const FLIGHT = new Set();
let hiddenAt = 0;
function track(ctl, timeout) { const f = {ctl, start: Date.now(), timeout, why: ''}; FLIGHT.add(f); return f; }
setInterval(() => { const now = Date.now(); for (const f of FLIGHT) if (now - f.start > f.timeout) { f.why = 'timeout'; f.ctl.abort(); } }, 3000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  const away = Date.now() - hiddenAt;
  for (const f of FLIGHT) {
    if (Date.now() - f.start > f.timeout) { f.why = 'timeout'; f.ctl.abort(); }
    else if (hiddenAt && f.start < hiddenAt && away > 15000) { f.why = 'background'; f.ctl.abort(); }
  }
});
async function chat(system, user, {max_tokens = 8000, temperature = 0.4, images = [], timeout = 300000} = {}) {
  const A = aiCfg(); if (!A.key) throw new Error('电脑那边还没有填 DeepSeek 的密钥');
  const content = images.length ? [{type: 'text', text: user}, ...images.map(u => ({type: 'image_url', image_url: {url: u}}))] : user;
  let last;
  for (let i = 0; i < 2; i++) {
    const ctl = new AbortController(), fl = track(ctl, timeout), tm = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await realFetch(A.chat_url || 'https://api.deepseek.com/chat/completions', {method: 'POST', signal: ctl.signal,
        headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + A.key},
        body: JSON.stringify({model: A.model || 'deepseek-flash', messages: [{role: 'system', content: system}, {role: 'user', content}],
          response_format: {type: 'json_object'}, max_tokens, temperature})});
      if (!r.ok) {
        const t = await r.text();
        const e = new Error('DeepSeek 返回错误 ' + r.status + '：' + ({401: 'API密钥不对', 402: '账户余额不足', 429: '请求太频繁'}[r.status] || t.slice(0, 150)));
        if (r.status === 401 || r.status === 402 || r.status === 400) throw Object.assign(e, {fatal: true});
        throw e;
      }
      const d = await r.json();
      return parseJSON(((d.choices || [])[0] || {}).message ? d.choices[0].message.content : '');
    } catch (e) {
      last = e.name === 'AbortError' ? new Error(fl.why === 'background' ? '被中断了，点「换一个」再试一次' : 'DeepSeek 太久没回应，点「换一个」再试一次') : e;
      if (e.fatal) throw last;
      await sleep(fl.why === 'background' ? 300 : 3000);
    } finally { clearTimeout(tm); FLIGHT.delete(fl); }
  }
  throw last;
}
async function search(query, count = 8) {
  const A = aiCfg();
  const ctl = new AbortController(), fl = track(ctl, 40000);
  let r;
  try {
    r = await realFetch(A.search_url || 'https://api.deepseek.com/v1/tools/search', {method: 'POST', signal: ctl.signal,
      headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + A.key},
      body: JSON.stringify({query: query.slice(0, 128), count, need_content: false})});
  } catch (e) { throw new Error(e.name === 'AbortError' ? '搜索太久没回应' : '搜索连不上：' + e.message); }
  finally { FLIGHT.delete(fl); }
  if (!r.ok) throw new Error('搜索失败 ' + r.status + ({401: '：API密钥不对', 402: '：DeepSeek 余额不足', 429: '：请求太频繁'}[r.status] || ''));
  return (await r.json()).results || [];
}
const daysAgo = n => ymd(new Date(Date.now() - n * 86400000));
const blocked = t => ((aiCfg().trends || {}).block || []).some(w => t.includes(w));
const pick = a => a[Math.floor(Math.random() * a.length)];

async function genStory(again) {
  const t = today();
  await runJob('story', '今日小故事', async (j, log) => {
    const A = aiCfg().story; if (!A) throw new Error('还没从电脑同步过写故事要用的资料');
    const now = new Date(), wd = (now.getDay() + 6) % 7;
    const L = V('/api/stories') || {stories: [], lore: []};
    const kinds = A.kinds.filter(k => !(A.recent_kinds || []).includes(k));
    const kind = pick(kinds.length ? kinds : A.kinds);
    let jp = [];
    if (A.online) {
      log('正在看看日本最近的生活话题……');
      const after = daysAgo(14);
      for (const q of [`最近 話題 暮らし 季節 lang:ja after:${after}`, `居酒屋 最近 話題 lang:ja after:${after}`]) {
        try { for (const r of await search(q, 6)) { const ti = (r.title || '').trim(); if (ti && !blocked(ti)) jp.push(`${ti}｜${(r.summary || r.snippet || '').slice(0, 100)}`); } } catch (e) {}
      }
      jp = jp.slice(0, 8);
    }
    const lore = (L.lore || []).filter(x => x.status === '已确认').map(x => x.text).slice(0, 40);
    const recent = uniq([...(L.stories || []).map(s => s.title), ...(A.recent_titles || [])]).slice(0, 12);
    const user = `今天是 ${now.getFullYear()}年${p2(now.getMonth() + 1)}月${p2(now.getDate())}日 星期${WD[wd]}。季节：${(A.seasons || {})[now.getMonth() + 1] || ''}。`
      + (wd === 4 ? '今天是周五「微醺夜」，可以和喝酒有关。' : '')
      + `\n今天的类型：${kind}\n\n## 人设档案\n${L.persona || A.persona}\n\n## 已确认的设定\n` + (lore.length ? lore : A.lore_ok || []).join('\n')
      + '\n\n## 最近写过的故事（不要重复）\n' + (recent.join('\n') || '无')
      + '\n\n## 要避免的问题（主播反馈）\n' + ((A.feedbacks || []).join('\n') || '无')
      + '\n\n## 最近的日本生活话题\n' + (jp.join('\n') || '无')
      + '\n\n## 菜单\n' + (A.menu || []).join('、');
    log('老板娘正在想今天的事……'); j.pct = 30;
    const res = await chat(A.system, user, {max_tokens: 8000, temperature: 0.9, timeout: 240000});
    const title = (res.title || '今天的小事').trim(), body = (res.body || '').trim();
    if (!body) throw new Error('AI 没写出故事，点「换一个」再试一次');
    const rec = res.recommend || '';
    const extra = {kind: res.kind || kind, feel: res.feel || '', beats: res.beats || [], opener: res.opener || '', asks: res.asks || [], recommend: (A.menu || []).includes(rec) ? rec : ''};
    const nl = (res.new_lore || []).filter(x => typeof x === 'string' && x.trim()).map(x => ({_tmp: newId(), text: x.trim()}));
    record('/api/cloud/story_put', {_tmp: newId(), day: t, title, body, extra, new_lore: nl});
    log('写好了：' + title);
    if (!again) { await sync(); await finish('story:' + t); }
  });
}

async function genTrends() {
  const t = today();
  await runJob('trends', '今日热点', async (j, log) => {
    const A = aiCfg().trends; if (!A) throw new Error('还没从电脑同步过搜热点要用的资料');
    log('正在搜索国内 / 日本 / 中日 / 短视频的热点……（请先别关掉这个页面）');
    const after = daysAgo(A.days || 12), seenU = new Set(), seenT = new Set(), results = [];
    let errors = 0;
    const QS = [...A.queries, ...prefQueries(V('/api/prep'))];
    for (let i = 0; i < QS.length; i++) {
      const [cat, q] = QS[i];
      let res;
      try { res = await search(q.replace('{after}', after), A.count || 8); }
      catch (e) { errors++; log('　⚠ ' + e.message); if (errors >= 3 || /密钥|余额/.test(e.message)) throw e; continue; }
      for (const r of res) {
        const title = (r.title || '').trim(), url = r.url || '', tk = title.slice(0, 18);
        if (!title || seenU.has(url) || seenT.has(tk) || blocked(title)) continue;
        seenU.add(url); seenT.add(tk);
        results.push({cat, title, url, site: r.site_name || '', date: (r.date || '').slice(0, 10), text: (r.summary || r.snippet || '').replace(/\n/g, ' ').slice(0, 220)});
      }
      j.pct = Math.round(5 + 50 * (i + 1) / QS.length); bump();
      if ((i + 1) % 6 === 0) log(`　已搜 ${i + 1}/${QS.length} 组，收集到 ${results.length} 条`);
    }
    if (!results.length) throw new Error('一条搜索结果都没拿到');
    log(`共 ${results.length} 条，交给 AI 筛选排序……`); j.pct = 60;
    const lines = results.map((r, i) => `[${i}] (${r.cat}) ${r.title} ｜${r.site} ${r.date}｜${r.text}`);
    let user = `今天是 ${t}。\n\n## 主播自己写的偏好（挑选补课和视频选题时优先照顾这些，但不要因此硬塞不热的内容）\n${prefsText(V('/api/prep'))}\n\n## 搜索结果\n` + lines.join('\n');
    if ((A.prev || []).length) user += '\n\n## 上次补课清单的标题\n' + A.prev.join('\n');
    const done = A.done || [], doneT = new Set(done.map(d => d.title));
    if (done.length) user += '\n\n## 已经补完的\n' + done.map(d => `${d.title}：${d.what || ''}`).join('\n');
    const res = await chat(A.system, user, {max_tokens: 16000, timeout: 600000});
    const src = nums => (Array.isArray(nums) ? nums : []).map(n => results[parseInt(n, 10)]).filter(Boolean).slice(0, 4).map(r => ({title: r.title, url: r.url, site: r.site, date: r.date}));
    const items = (res.items || []).filter(it => it && it.title && !blocked(it.title + (it.what || '')) && !(doneT.has(it.title) && !it.update))
      .map(it => ({...it, sources: src(it.sources)})).sort((a, b) => (b.importance || 0) - (a.importance || 0));
    const videos = (res.videos || []).filter(v => v && v.title && !blocked(String(v.title) + String(v.idea || ''))).map(v => ({...v,
      lines: typeof v.lines === 'string' ? v.lines.split('\n').filter(x => x.trim()) : v.lines, sources: src(v.sources)}));
    const data = {date: t, items: items.slice(0, 10), note: res.note || '', videos: videos.slice(0, 8), count: results.length, created: Date.now() / 1000};
    record('/api/cloud/trends_put', {day: t, data});
    log(`挑出了 ${data.items.length} 条热点、${data.videos.length} 个视频选题`);
    await sync(); await finish('trends:' + t);
  });
}

function prefsText(p) {
  if (!p) return '（没写）';
  return (p.fields || []).filter(f => f.key !== 'keywords').map(f => `- ${f.label}：${(p.prefs || {})[f.key] || '（没写）'}`).join('\n');
}
function prefQueries(p) {
  return (((p && p.prefs) || {}).keywords || '').replace(/[，、]/g, ',').split(',').map(s => s.trim()).filter(Boolean).slice(0, 8)
    .map(kw => [kw.slice(0, 10), `${kw.slice(0, 30)} 最新 热门 after:{after}`]);
}
function genPrep(kind) {
  const key = 'prep_' + kind;
  if (busyJob(key)) return;
  return runJob(key, kind === 'topic' ? '想大话题' : '想直播时可以做的事', async (j, log) => {
    const A = aiCfg().prep; if (!A) throw new Error('还没从电脑同步过需要的资料');
    const p = V('/api/prep'); const s = p[kind];
    const n = 3 - s.cands.length; if (n <= 0) return;
    const titles = arr => arr.map(x => x.title);
    const user = `## 主播的人设\n${A.persona}\n\n## 主播写的偏好\n${prefsText(p)}`
      + '\n\n## 已经有的候选（不要重复）\n' + (titles([...s.cands, ...s.chosen]).join('\n') || '没有')
      + '\n\n## 最近删掉的（说明不想要这种）\n' + (M.ops.filter(o => o.path === '/api/prep' && o.body.act === 'delete').map(o => o.body.title || '').filter(Boolean).join('\n') || '没有')
      + '\n\n## 最近已经聊过 / 做过的\n' + (titles(s.done).join('\n') || '没有')
      + `\n\n请想 ${n} 个新的${kind === 'topic' ? '大话题' : '直播时可以做的事'}。`;
    let res, results = [];
    if (kind === 'topic') {
      log('正在想……'); res = await chat(A.topic_system.replace('%d', n), user, {max_tokens: 3000, timeout: 180000});
    } else {
      log('正在搜最近流行的直播玩法……');
      const after = daysAgo(60);
      for (const q of A.act_queries) {
        try { for (const r of await search(q.replace('{after}', after), 6)) if ((r.title || '').trim()) results.push({title: r.title.trim(), url: r.url || '', site: r.site_name || '', text: (r.summary || r.snippet || '').replace(/\n/g, ' ').slice(0, 160)}); } catch (e) {}
      }
      log('正在想……');
      res = await chat(A.act_system.replace('%d', n), user + '\n\n## 搜索结果\n' + (results.map((r, i) => `[${i}] ${r.title}｜${r.site}｜${r.text}`).join('\n') || '没有'), {max_tokens: 4000, timeout: 240000});
    }
    const items = (res.items || []).filter(it => it && it.title).slice(0, n).map(it => {
      if (kind === 'act') it.sources = (it.sources || []).map(x => results[parseInt(x, 10)]).filter(Boolean).slice(0, 3).map(r => ({title: r.title, url: r.url, site: r.site}));
      return {...it, kind, _tmp: newId()};
    });
    if (!items.length) throw new Error('AI 没给出内容，再点一次试试');
    record('/api/cloud/prep_put', {items});
    log(`想好了 ${items.length} 个`);
  });
}

async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
function shotsJob(sid, files) {
  return runJob('shots' + sid, '读取后台截图', async (j, log) => {
    const imgs = []; for (const f of files) imgs.push(await shrink(f));
    log(`正在读 ${imgs.length} 张截图……`);
    const res = await chat(aiCfg().shot_system, '请读出截图里的数据。', {max_tokens: 2000, images: imgs});
    const old = (V('/api/review/' + sid) || {}).shots || {}, merged = {...old};
    for (const [k, v] of Object.entries(res || {})) if (v !== null && v !== '' && !(Array.isArray(v) && !v.length)) merged[k] = v;
    j.pct = 50; log('读好了，正在把后台数据加进复盘……');
    await quickFor(sid, merged, log, j);
  });
}
async function quickFor(sid, shots, log) {
  const d = V('/api/review/' + sid) || {}, ctx = d.quick_ctx;
  const rate = shots && shots.viewers && shots.dm_users ? Math.round(shots.dm_users / Math.max(1, shots.viewers) * 1000) / 10 : null;
  let quick = null, tmps = [];
  if (ctx) {
    let user = ctx;
    const nz = Object.fromEntries(Object.entries(shots || {}).filter(([, v]) => v));
    if (Object.keys(nz).length) user += '\n\n## B站后台数据\n' + JSON.stringify(nz);
    if (rate !== null) user += `\n互动率（弹幕人数/观众人数）：${rate}%`;
    log('AI 正在写复盘……');
    const res = await chat(aiCfg().quick_system, user, {max_tokens: 3000});
    quick = {created: Date.now() / 1000, changes: (d.quick && d.quick.changes) || []};
    for (const k of ['good', 'bad', 'three', 'plan', 'questions']) quick[k] = res[k] || ((k === 'three' || k === 'plan') ? {} : []);
    tmps = planTexts(quick.plan).map(() => newId());
  } else log('这一场的复盘是旧版本做的，手机上只能先存后台数据；复盘文字可以在电脑上点「重新生成」');
  record('/api/cloud/review_put', {sid: +sid, shots, quick, interact_rate: rate, plan_tmps: tmps});
  log('小复盘完成');
}

/* 谁先打开谁生成：今天的故事和热点 */
async function autoGen() {
  const A = aiCfg(), t = today();
  if (!A.key) return;
  const pending = p => M.ops.some(o => o.path === p && (o.body || {}).day === t);
  if (!storyToday() && !pending('/api/cloud/story_put') && !busyJob('story') && await claim('story:' + t)) await genStory(false);
  if ((A.trends || {}).auto && !trendsToday() && !pending('/api/cloud/trends_put') && !busyJob('trends') && await claim('trends:' + t)) await genTrends();
}

/* ============================== 登录 ============================== */
function showLogin(msg) {
  const el = document.getElementById('login'); if (!el) return;
  const s = sess() || {};
  el.innerHTML = `<div style="position:fixed;inset:0;z-index:100;background:#fbf4e6;display:flex;align-items:center;justify-content:center;padding:24px">
    <div class="card" style="width:100%;max-width:380px"><div class="big-title" style="font-size:40px">Yosumi</div>
      <div class="sub" style="margin:8px 0 16px">用电脑「设置 → 云同步」里的邮箱和密码登录（只需要一次）</div>
      ${msg ? `<div class="small" style="color:#b0553f;margin-bottom:10px">${msg}</div>` : ''}
      <input class="input" id="lgE" type="email" placeholder="邮箱" value="${s.email || ''}" autocomplete="username" style="margin-bottom:10px">
      <input class="input" id="lgP" type="password" placeholder="密码" autocomplete="current-password">
      <button class="btn" id="lgB" style="width:100%;margin-top:16px">登录</button>
      <div class="tiny dim" id="lgS" style="margin-top:10px"></div></div></div>`;
  document.getElementById('lgB').onclick = async () => {
    const st = document.getElementById('lgS'); st.textContent = '正在登录……';
    try {
      await authCall('grant_type=password', {email: document.getElementById('lgE').value.trim(), password: document.getElementById('lgP').value});
      const s2 = sess(); s2.email = document.getElementById('lgE').value.trim(); LS.setItem('ys_sess', JSON.stringify(s2));
      st.textContent = '登录成功，正在从云上拿数据……（第一次会久一点）';
      if (await sync()) { el.innerHTML = ''; location.reload(); } else st.textContent = '同步失败：' + SYNC.err;
    } catch (e) { st.textContent = '登录失败：' + (/Invalid login/i.test(e.message) ? '邮箱或密码不对' : e.message); }
  };
}

/* ============================== 启动 ============================== */
window.Y = {sync, SYNC, M, JOBS, logout: () => { LS.removeItem('ys_sess'); location.reload(); },
  reset: async () => { await idb.put('state', {base: {}, ops: M.ops.filter(o => !o.pushed), cfg: {}, since: {}, meta: {}}); location.reload(); },
  pending: () => M.ops.length, pcSynced: () => (M.cfg.status || {}).pc_synced || 0};
ready.then(async () => {
  if (!sess()) { document.addEventListener('DOMContentLoaded', () => showLogin('')); if (document.readyState !== 'loading') showLogin(''); return; }
  if (await sync()) autoGen().catch(() => {});
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync().then(ok => ok && autoGen().catch(() => {})); });
});
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // 电脑上更新了手机网页：新版装好后自动刷新一次，不用自己关掉重开
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}
})();
