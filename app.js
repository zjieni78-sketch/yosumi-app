/* 夜栖直播助手 · 主窗口 */
const $ = (s, el = document) => el.querySelector(s);
const arr = x => Array.isArray(x) ? x : (x === null || x === undefined || x === '' ? [] : [x]);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const WD_EN = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

/* 手机版（phone.js 会设置 window.PHONE）：用手机排版，没有开播 / 粗剪 */
const MOBILE = !!window.PHONE;
if (MOBILE) document.body.classList.add('mobile');
async function api(path, body, raw) {
  const opt = body === undefined ? {cache: 'no-store'} : raw ? {method: 'POST', body} :
    {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)};
  const r = await fetch(path, opt);
  let d = {};
  try { d = await r.json(); } catch (e) {}
  if (!r.ok || d.ok === false) throw new Error(d.error || ('请求失败 ' + r.status));
  return d;
}
let toastTimer;
function toast(msg, err) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = 'toast', 2600);
}
async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { toast(e.message, true); }
}
function modal(html) { $('#modal').innerHTML = html ? `<div class="modal-bg" data-act="modal-close-bg"><div class="modal">${html}</div></div>` : ''; }
function copy(text) { navigator.clipboard?.writeText(text).then(() => toast('已复制台词'), () => {}); }

const S = {page: 'today', arg: '', v: -1, home: null, jobs: {}, live: false, data: {}, storyTab: 'history', menuTab: '', viewerF: '全部', viewerQ: '', viewerSel: '', calM: '', calSel: '', editing: false};
/* 左边是大类，点进去页面顶上有小分类 */
const HIDE_ON_PHONE = ['live', 'clips', 'ledger', 'plan', 'assets', 'details', 'guards', 'bdays', 'blind', 'thanks'];  // 这些要用电脑上的数据或文件，手机上不显示
const GROUPS = [
  ['today', '今日', [['today', '今日'], ['live', '开播'], ['plan', '安排']]],
  ['prep', '准备', [['prep', '话题企划'], ['trends', '热点'], ['topics', '话题库'], ['memos', '小抄'], ['assets', '素材库']]],
  ['review', '复盘', [['review', '复盘'], ['clips', '粗剪'], ['calendar', '日历'], ['details', '明细']]],
  ['viewers', '观众', [['viewers', '观众'], ['guards', '舰长'], ['bdays', '生日'], ['blind', '盲盒'], ['thanks', '感谢单']]],
  ['shop', '店铺', [['menu', '菜单'], ['story', '故事'], ['lore', '设定集'], ['persona', '人设档案']]],
  ['ledger', '记账', [['ledger', '记账']]],
  ['settings', '设置', [['settings', '设置'], ['prefs', '偏好']]],
].map(([k, n, subs]) => [k, n, subs.filter(([p]) => !(MOBILE && HIDE_ON_PHONE.includes(p)))]).filter(g => g[2].length);
const NAV = GROUPS.flatMap(g => g[2]);
const GROUP_OF = {};
GROUPS.forEach(g => g[2].forEach(([p]) => GROUP_OF[p] = g[0]));
S.lastSub = (() => { try { return JSON.parse(localStorage.getItem('yq-lastsub') || '{}'); } catch (e) { return {}; } })();

function renderSide() {
  const h = S.home || {};
  const tr = h.trends || {};
  const newTrend = tr.ready && !tr.seen;
  const trJob = S.jobs.trends && !S.jobs.trends.done;
  const storyJob = S.jobs.story && !S.jobs.story.done;
  const newStory = h.story && !h.story_seen;
  $('#side').innerHTML = `
    <div class="brand"><div class="logo">栖</div><div><div class="t1">夜栖</div><div class="t2">little izakaya desk</div></div></div>
    ${GROUPS.map(([k, n, subs]) => {
      const here = GROUP_OF[S.page] === k;
      let extra = '', hot = false, label = n;
      if (k === 'today' && S.live) { extra = '<span class="dot"></span>'; label = '直播中'; hot = S.page !== 'live'; }
      if (k === 'prep' && newTrend) { extra = '<span class="badge">新</span>'; hot = S.page !== 'trends'; }
      else if (k === 'prep' && trJob) extra = '<span class="tiny dim">搜索中</span>';
      if (k === 'shop' && storyJob) extra = '<span class="tiny dim">写作中</span>';
      else if (k === 'shop' && newStory && S.page !== 'story') extra = '<span class="badge">新</span>';
      const to = subs.some(x => x[0] === S.lastSub[k]) ? S.lastSub[k] : subs[0][0];
      return `<button class="nav${here ? ' on' : ''}${hot && !here ? ' live' : ''}" data-go="${here ? S.page : to}">${label}${extra}</button>`;
    }).join('')}
    <div class="foot">华灯初上就开门</div>`;
}

/* 页面顶上的小分类 */
function subNav() {
  const g = GROUPS.find(x => x[0] === GROUP_OF[S.page]);
  if (!g || g[2].length < 2) return '';
  const h = S.home || {}, tr = h.trends || {};
  const mark = p => (p === 'trends' && tr.ready && !tr.seen) || (p === 'story' && h.story && !h.story_seen) ? '<span class="dot"></span>'
    : p === 'live' && S.live ? '<span class="dot"></span>' : p === 'story' && S.jobs.story && !S.jobs.story.done ? '<span class="wip">写作中</span>' : '';
  return `<nav class="subnav">${g[2].map(([p, n]) => `<a class="${p === S.page ? 'on' : ''}" data-go="${p}" href="#${p}">${p === 'live' && S.live ? '直播中' : n}${mark(p)}</a>`).join('')}</nav>`;
}

function go(p) { if (location.hash !== '#' + p) location.hash = p; else route(); }
window.addEventListener('hashchange', route);
async function route() {
  const [p, arg] = (location.hash.slice(1) || 'today').split('/');
  S.page = NAV.some(n => n[0] === p) ? p : 'today';
  S.lastSub[GROUP_OF[S.page]] = S.page;
  try { localStorage.setItem('yq-lastsub', JSON.stringify(S.lastSub)); } catch (e) {}
  S.arg = decodeURIComponent(arg || '');
  renderSide();
  await load(true);
}

async function load(scrollTop) {
  const fn = PAGES[S.page];
  try {
    const html = await fn();
    if (html !== null && html !== undefined) {
      $('#main').innerHTML = html;
      const sn = subNav(), head = $('#main > .page-h');  // 小分类放在大标题下面
      if (sn) head ? head.insertAdjacentHTML('afterend', sn) : $('#main').insertAdjacentHTML('afterbegin', sn);
    }
    if (scrollTop) $('#main').scrollTop = 0;
    AFTER[S.page]?.();
  } catch (e) {
    $('#main').innerHTML = subNav() + `<div class="card"><b>出错了</b><div class="small dim">${esc(e.message)}</div></div>`;
  }
}

function busy() {
  const a = document.activeElement;
  return S.editing || S.memoEdit || (S.page === 'ledger' && LG.editing) || ['plan', 'thanks', 'assets', 'details'].includes(S.page) || $('#modal').innerHTML || (a && $('#main').contains(a) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName));
}

async function poll() {
  try {
    const d = await api('/api/version');
    S.jobs = d.jobs || {};
    const liveChanged = d.live !== S.live;
    S.live = d.live;
    if (liveChanged && d.live && !MOBILE && S.page === 'today') { renderSide(); go('live'); return; }  // 开播了就切到直播面板
    if (d.v !== S.v) {
      S.v = d.v;
      S.home = await api('/api/home');
      renderSide();
      if (!busy() && (S.page !== 'live' || liveChanged)) await load(false);
    } else if (Object.values(S.jobs).some(j => !j.done)) {
      renderSide();
      if (!busy() && ['today', 'story', 'trends', 'review'].includes(S.page)) await load(false);
    }
  } catch (e) {}
}
setInterval(poll, 1500);
setInterval(() => { if (S.page === 'live' && S.live && !$('#modal').innerHTML) liveTick(); }, 1000);

function jobBox(j, title) {
  if (!j) return '';
  return `<div class="card sky" style="padding:14px 18px"><div class="row"><b>${esc(title || j.title)}</b>
    <span class="small dim">${j.done ? (j.error ? '失败' : '完成') : '进行中……'}</span></div>
    ${j.done ? '' : `<div class="prog" style="margin-top:8px"><div style="width:${Math.max(5, j.pct)}%"></div></div>`}
    ${j.error ? `<div class="small" style="color:var(--coral-d);margin-top:6px">${esc(j.error)}</div>` : ''}
    <div class="joblog">${esc((j.lines || []).slice(-5).join('\n'))}</div></div>`;
}
function dateHead(sub, title) {
  const d = new Date();
  return `<div><div class="script" style="font-size:20px;color:var(--dim)">${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()} · ${WD_EN[(d.getDay() + 6) % 7]}</div>
    <div class="big-title">${title}</div>${sub ? `<div class="sub" style="margin-top:6px">${sub}</div>` : ''}</div>`;
}

/* ============================== 今日 ============================== */
const PAGES = {}, AFTER = {};
PAGES.today = async () => {
  const h = S.home = await api('/api/home');
  renderSide();
  const tr = h.trends, b = h.brief || {};
  const sj = S.jobs.story, tj = S.jobs.trends;
  const storyCard = h.story ? `<div class="card peach" data-go="story" style="cursor:pointer"><div class="tape"></div>
      <div class="row" style="justify-content:space-between"><div class="label" style="margin:0">今日小故事${h.story.kind ? ' · ' + esc(h.story.kind) : ''}</div>${h.story_seen ? '' : '<span class="script" style="font-size:22px;color:var(--coral);font-weight:700">new!</span>'}</div>
      <div class="hand" style="font-size:36px;color:#5a4030">${esc(h.story.title)}</div>
      <p style="margin:8px 0 0;line-height:1.9">${esc(h.story.excerpt)}</p><a class="small">读完整篇 →</a></div>`
    : sj && !sj.done ? jobBox(sj, '老板娘正在写今天的故事……').replace('<div class="joblog">', '<div class="tiny dim" style="margin-top:6px">不用等，先做别的也行。写好了左边「店铺」旁边会亮。</div><div class="joblog">')
    : `<div class="card peach"><div class="tape"></div><div class="label">今日小故事</div>
        <div class="dim">${h.ai_ready ? '今天的故事还没写。' : '在「设置」里填好 DeepSeek 的密钥，就会每天自动写一则。'}</div>
        ${h.ai_ready ? '<button class="btn sm" style="margin-top:10px" data-act="story-new">写一则</button>' : ''}</div>`;
  const trendCard = tr.ready ? `<div class="card rose" data-go="trends" style="cursor:pointer">
      <div class="row" style="justify-content:space-between"><div class="label" style="margin:0">今日热点</div>${!tr.seen ? '<span class="script" style="font-size:22px;color:var(--coral);font-weight:700">new!</span>' : ''}</div>
      <div class="h2" style="margin-top:4px">补课 ${tr.count} 条 · 视频选题 ${tr.videos} 个</div>
      <div class="small dim">正热 ${tr.hot} · 上升中 ${tr.up}${tr.seen ? ' · 已经看过' : ' · 还没看过'}</div></div>`
    : tj && !tj.done ? jobBox(tj, '正在搜今天的热点……')
    : `<div class="card rose"><div class="label">今日热点</div><div class="dim small">${tj && tj.error ? '上次没搜成功：' + esc(tj.error) : '还没有今天的热点。'}</div>
        ${h.ai_ready ? '<button class="btn sm coral" style="margin-top:8px" data-act="trends-run">现在搜</button>' : ''}</div>`;
  const lr = h.last_review;
  const reviewCard = lr ? `<div class="card" data-go="review/${lr.id}" style="cursor:pointer"><div class="label">上一场 ${esc(lr.date)} 的复盘</div>
      ${[['小复盘', lr.quick], ['后台截图', lr.shots], ['大复盘 · 粗剪', lr.big]].map(([n, ok]) =>
        `<div class="row" style="margin-top:7px"><span class="mk ${ok ? 'on' : 'off'}">${ok ? '✓' : ''}</span>${n}${ok ? '' : '<span class="small dim">　还没做</span>'}</div>`).join('')}
      ${b.last && b.last.next ? `<div class="small" style="margin-top:10px;color:var(--navy)">下次要改：${esc(b.last.next)}</div>` : ''}</div>`
    : `<div class="card"><div class="label">复盘</div><div class="dim small">开播一次以后，这里会显示上一场的复盘。</div></div>`;
  const pr = await api('/api/prep').catch(() => null);
  const chosen = pr ? [...pr.topic.chosen.map(x => ['聊', x]), ...pr.act.chosen.map(x => ['玩', x])] : [];
  const prepCard = `<div class="card" data-go="prep" style="cursor:pointer"><div class="label">这场准备聊 / 玩什么</div>
      ${chosen.length ? chosen.map(([k, x]) => `<div class="row small" style="margin-top:4px"><span class="chip ${k === '聊' ? 'navy' : 'coral'}">${k}</span><span>${esc(x.title)}</span></div>`).join('')
        : '<div class="small dim">还没定。去「准备」页挑一个大话题、一个直播时可以做的事 →</div>'}</div>`;
  const sticky = `<div class="card sticky"><div class="label">提醒</div>
      ${h.unthanked.length ? `<div class="hand" style="font-size:22px">上次没来得及谢：</div>${h.unthanked.map(u =>
        `<div class="row small"><span>${esc(u.name)}<span class="dim">（${esc(u.what)}）</span></span><button class="chip green" data-act="unthanked-done" data-id="${u.id}">谢过了</button></div>`).join('')}<hr class="sep">` : ''}
      ${h.plans.length ? `<div class="small" style="font-weight:600">上次复盘的计划</div>${h.plans.map(p =>
        `<div class="row small"><span style="flex:1">${esc(p.text)}</span><button class="chip green" data-act="note-done" data-id="${p.id}">做到了</button></div>`).join('')}<hr class="sep">` : ''}
      <div class="small" style="font-weight:600">答应过客人的事</div>
      ${(b.notes || []).map(n => `<div class="row small"><span style="flex:1">${esc(n.text)} <span class="dim">${esc(n.date)}</span></span><button class="chip green" data-act="note-done" data-id="${n.id}">完成</button></div>`).join('') || '<div class="small dim">暂无</div>'}
      <div class="row" style="margin-top:8px"><input class="input" id="noteIn" placeholder="随手记：比如“下次教大家一句关西腔”"><button class="btn sm" data-act="note-add">记下</button></div></div>`;
  const likely = (b.likely || []).length ? b.likely.map(v => `<span class="chip ${v.tier === '常聊' ? 'navy' : 'coral'}">${esc(v.name)}</span>`).join(' ') : '<span class="small dim">暂无（播几场以后就会有）</span>';
  const dates = (b.dates || []).map(d => `<div class="small">${d.days === 0 ? '今天' : esc(d.date)}　<b>${esc(d.name)}</b>　${esc(d.what)}</div>`).join('') || '<div class="small dim">近 7 天没有</div>';
  const week = `<div class="card" style="padding:16px 20px"><div class="label">这一周</div><div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;text-align:center;font-size:12px;margin-top:6px">
      ${h.week.map(d => `<div style="${d.today ? 'font-weight:700;color:var(--navy)' : ''}">${d.w}<div style="margin-top:5px;height:30px;border-radius:7px;display:flex;align-items:center;justify-content:center;
        ${d.live ? 'background:var(--navy-l);color:#2f4366' : d.today ? 'border:2px solid var(--navy)' : d.open ? 'border:1px dashed #d9c9b3' : 'border:1px solid transparent'}">${d.live ? d.hours + 'h' : d.d}</div></div>`).join('')}</div></div>`;
  return `<div class="page-h">${dateHead(h.friday ? '周五 · 微醺夜，老板娘会陪客人喝一点' : h.is_open_day ? '今天是营业日' : '今天不是固定营业日，想播也可以开店', 'Tonight')}
      <div class="row wrap">${h.bili_ready ? '<span class="chip green">B站已设置</span>' : '<button class="chip coral" data-go="settings">B站还没设置</button>'}
      ${h.ai_ready ? '' : '<button class="chip coral" data-go="settings">AI 密钥没填</button>'}
      <span class="chip purple">没聊过的话题 ${h.topics_left.left} 个</span>${h.jars ? `<span class="chip coral">存罐客 ${h.jars}</span>` : ''}</div></div>
    ${h.warnings.length ? `<div class="card rose" style="margin-bottom:16px;padding:12px 18px"><b>菜单有问题：</b>${h.warnings.map(esc).join('；')}</div>` : ''}
    <div class="grid2"><div class="col">${storyCard}
      <div class="card sky"><div class="row" style="justify-content:space-between;align-items:flex-end">
        <div><div class="label" style="color:#7d8aa3">${S.live ? '正在营业' : '准备好了就开店'}</div><div style="font-size:30px;font-weight:700;color:var(--navy);letter-spacing:.1em">${S.live ? '直播中' : '开 播'}</div></div>
        <div class="row">${MOBILE ? `<span class="small dim">${S.live ? '电脑那边正在直播' : '开店请在电脑上点'}</span>` : S.live ? '<button class="btn" data-go="live">去直播面板</button>' : '<button class="btn big" data-act="live-start">开店</button><button class="btn ghost" data-act="live-test">测试模式</button>'}</div></div></div>
      <div class="card"><div class="label">今晚可能来的人</div><div class="row wrap">${likely}</div><hr class="sep"><div class="label">近 7 天的生日 / 纪念日</div>${dates}</div>
    </div><div class="col">${prepCard}${trendCard}${reviewCard}${sticky}${week}</div></div>`;
};

/* ============================== 准备：大话题 / 直播时可以做的事 ============================== */
PAGES.prep = async () => {
  const p = await api('/api/prep');
  const col = (kind, name, sub) => {
    const s = p[kind];
    const detail = x => kind === 'topic'
      ? `${x.hook ? `<div class="small" style="margin-top:6px;color:var(--navy)">开场：${esc(x.hook)}</div>` : ''}
         ${x.own ? `<div class="small" style="margin-top:4px">先讲自己的：${esc(x.own)}</div>` : ''}
         ${arr(x.questions).length ? `<div class="small" style="margin-top:4px">问观众：${arr(x.questions).map(esc).join(' / ')}</div>` : ''}
         ${x.angle ? `<div class="tiny dim" style="margin-top:4px">${esc(x.angle)}</div>` : ''}`
      : `<div class="row" style="margin-top:4px;gap:6px">${x.type ? `<span class="chip">${esc(x.type)}</span>` : ''}${x.load ? `<span class="chip ${x.load === '很轻' ? 'green' : x.load === '有点重' ? 'coral' : ''}">电脑压力：${esc(x.load)}</span>` : ''}</div>
         ${x.what ? `<div class="small" style="margin-top:6px">${esc(x.what)}</div>` : ''}
         ${x.setup ? `<div class="small" style="margin-top:4px;color:var(--navy)">准备：${esc(x.setup)}</div>` : ''}
         ${x.interact ? `<div class="small" style="margin-top:4px">观众怎么玩：${esc(x.interact)}</div>` : ''}
         ${arr(x.sources).length ? `<div class="tiny" style="margin-top:4px">${arr(x.sources).map(r => `<a href="${esc(r.url)}" target="_blank">${esc((r.site || r.title).slice(0, 14))}</a>`).join(' · ')}</div>` : ''}`;
    const chosen = s.chosen.map(x => `<div class="list-row" style="margin-bottom:6px;align-items:flex-start"><span class="mk on" style="margin-top:2px">✓</span>
        <div style="flex:1"><b>${esc(x.title)}</b>${x.mine ? '' : `<details><summary class="tiny dim" style="cursor:pointer">展开看看</summary>${detail(x)}</details>`}</div>
        <a class="tiny" data-act="prep" data-a="unchoose" data-id="${x.id}">不要了</a><a class="tiny" data-act="prep" data-a="done" data-id="${x.id}">${kind === 'topic' ? '聊完了' : '做完了'}</a></div>`).join('')
      || '<div class="small dim">还没定，从下面挑一个，或者自己写一个</div>';
    const cands = s.cands.map(x => `<div class="card" style="padding:14px 16px;margin-bottom:10px"><div style="font-weight:700;font-size:17px">${esc(x.title)}</div>${detail(x)}
        <div class="row" style="margin-top:10px;gap:10px"><button class="btn sm" data-act="prep" data-a="choose" data-id="${x.id}">${kind === 'topic' ? '就聊这个' : '就做这个'}</button>
        <button class="btn sm ghost" data-act="prep" data-a="delete" data-id="${x.id}">删掉，换一个新的</button></div></div>`).join('');
    return `<div class="col"><div class="card sky"><div class="h2" style="margin-bottom:4px">${name}</div><div class="tiny dim" style="margin-bottom:10px">${sub}</div>
        <div class="label">这场定下来的</div>${chosen}
        <div class="row" style="margin-top:10px"><input class="input" id="prepAdd_${kind}" placeholder="自己写一个，回车加进去"><button class="btn sm ghost" data-act="prep-add" data-kind="${kind}">加</button></div></div>
      <div class="row" style="justify-content:space-between"><div class="h2">候选</div>
        <button class="btn sm plain" data-act="prep" data-a="refill" data-kind="${kind}" data-all="1" ${s.busy ? 'disabled' : ''}>整批换掉</button></div>
      ${s.error ? `<div class="card rose small">没想好：${esc(s.error)}</div>` : ''}
      ${cands}${s.busy ? `<div class="card"><div class="empty">正在想新的……${kind === 'act' ? '（要先搜一下最近流行的玩法，大约 1 分钟）' : ''}</div></div>` : ''}
      ${!s.busy && s.cands.length < 3 ? `<button class="btn coral" data-act="prep" data-a="refill" data-kind="${kind}">${s.cands.length ? '补满 3 个' : '给我 3 个'}</button>` : ''}
      ${s.done.length ? `<details><summary class="small dim" style="cursor:pointer">最近${kind === 'topic' ? '聊过' : '做过'}的 ${s.done.length} 个</summary>
        ${s.done.map(x => `<div class="row small" style="margin-top:4px"><span style="flex:1">${esc(x.title)}</span><a class="tiny" data-act="prep" data-a="remove" data-id="${x.id}">删除</a></div>`).join('')}</details>` : ''}</div>`;
  };
  return `<div class="page-h">${dateHead('直播前定好这场聊什么、做什么。下播以后，定下来的会自动算「聊过 / 做过」，AI 下次会避开。', 'Prep')}
      <button class="btn ghost" data-go="prefs">改我的偏好</button></div>
    <div class="grid2">${col('topic', '大话题', '能和观众聊很久的题目，比如「小时候做过的最后悔的事」。不想要的删掉，会马上补一个新的。')}
      ${col('act', '直播时可以做的事', '不吃电脑性能的游戏、填表 / 测试、和观众一起玩的互动玩法……按「偏好」里写的设备情况来推荐。')}</div>`;
};

/* ============================== 偏好 ============================== */
PAGES.prefs = async () => {
  const p = await api('/api/prep');
  return `<div class="page-h">${dateHead('写写你最近喜欢什么、关注什么。热点、视频选题、大话题、直播企划都会照着这里来推荐。', 'Likes')}</div>
    <div class="card" style="max-width:860px">${p.fields.map(f => `<div style="margin-bottom:16px"><div style="font-weight:600;margin-bottom:4px">${esc(f.label)}</div>
        <textarea class="input" rows="2" data-pref="${f.key}" placeholder="${esc(f.default || f.help)}">${esc(p.prefs[f.key] || '')}</textarea>
        <div class="tiny dim" style="margin-top:3px">${esc(f.help)}</div></div>`).join('')}
      <button class="btn" data-act="prefs-save">保存</button>
      <div class="tiny dim" style="margin-top:8px">保存后：下一次搜热点、想大话题和直播企划时生效。想马上看效果，可以去「热点」点重新搜一次。</div></div>`;
};

/* ============================== 小抄 ============================== */
PAGES.memos = async () => {
  const d = await api('/api/memos');
  S.memoCat = S.memoCat || '全部';
  if (S.memoCat !== '全部' && !d.cats.includes(S.memoCat)) S.memoCat = '全部';
  if (!d.cats.includes(S.memoNewCat)) S.memoNewCat = d.cats[0];
  const q = (S.memoQ || '').trim();
  const counts = {'全部': d.memos.length};
  d.cats.forEach(c => counts[c] = 0);
  d.memos.forEach(m => counts[m.cat] = (counts[m.cat] || 0) + 1);
  const list = d.memos.filter(m => (S.memoCat === '全部' || m.cat === S.memoCat) && (!q || m.text.includes(q)));
  const ago = t => { const s = Date.now() / 1000 - t; if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' 分钟前'; if (s < 86400) return Math.round(s / 3600) + ' 小时前'; const x = new Date(t * 1000); return `${x.getMonth() + 1}/${x.getDate()}`; };
  const cards = list.map(m => S.memoEdit === m.id ? `<div class="card sky" style="padding:14px 16px">
      <textarea class="input" id="memoEdit" rows="5">${esc(m.text)}</textarea>
      <div class="row wrap" style="margin-top:8px;gap:6px">${d.cats.map(c => `<button class="chip ${c === S.memoEditCat ? 'on' : ''}" data-act="memo-editcat" data-c="${esc(c)}">${esc(c)}</button>`).join('')}
        <span style="flex:1"></span><button class="btn sm" data-act="memo-save" data-id="${m.id}">保存</button><button class="btn sm plain" data-act="memo-cancel">取消</button></div></div>`
    : `<div class="card${m.pinned ? ' sticky' : ''}" style="padding:14px 16px">
      <div class="row"><span class="chip navy">${esc(m.cat)}</span>${m.pinned ? '<span class="tiny dim">置顶</span>' : ''}<span class="tiny dim" style="margin-left:auto">${ago(m.updated)}</span></div>
      <div style="white-space:pre-wrap;margin-top:8px;line-height:1.8">${esc(m.text)}</div>
      <div class="row" style="margin-top:8px;gap:14px"><a class="tiny" data-act="memo" data-a="pin" data-id="${m.id}">${m.pinned ? '取消置顶' : '置顶'}</a>
        <a class="tiny" data-act="memo-edit" data-id="${m.id}" data-c="${esc(m.cat)}">编辑</a><a class="tiny" style="color:var(--coral-d)" data-act="memo-del" data-id="${m.id}">删除</a></div></div>`).join('');
  const catAdmin = S.memoCatEdit ? `<div class="card" style="padding:14px 16px;margin-bottom:12px"><div class="label">管理分类</div>
      ${d.cats.map((c, i) => `<div class="row" style="margin-top:6px;gap:8px"><input class="input" data-catname="${esc(c)}" value="${esc(c)}" style="width:150px">
        <button class="chip" data-act="memo-cat" data-a="cat_rename" data-old="${esc(c)}">改名</button>
        <button class="chip" data-act="memo-cat" data-a="cat_move" data-old="${esc(c)}" data-step="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="chip" data-act="memo-cat" data-a="cat_move" data-old="${esc(c)}" data-step="1" ${i === d.cats.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="chip coral" data-act="memo-cat" data-a="cat_delete" data-old="${esc(c)}">删除</button><span class="tiny dim">${counts[c] || 0} 条</span></div>`).join('')}
      <div class="row" style="margin-top:10px;gap:8px"><input class="input" id="catNew" placeholder="新分类名（8个字以内）" style="width:200px"><button class="btn sm" data-act="memo-cat" data-a="cat_add">加分类</button></div>
      <div class="tiny dim" style="margin-top:6px">删除分类时，里面的小抄会移到最后一个分类。</div></div>` : '';
  return `<div class="page-h">${dateHead('平时遇到能用的东西随手记：话题、梗、视频点子、想到的段子……分类可以自己加、改名、排序。手机上也能记。', 'Notes')}</div>
    <div class="card" style="padding:16px 18px">
      <textarea class="input" id="memoIn" rows="3" placeholder="${MOBILE ? '记点什么……' : '记点什么……（Ctrl + Enter 记下）'}"></textarea>
      <div class="row wrap" style="margin-top:10px;gap:6px">${d.cats.map(c => `<button class="chip ${c === S.memoNewCat ? 'on' : ''}" data-act="memo-newcat" data-c="${esc(c)}">${esc(c)}</button>`).join('')}
        <span style="flex:1"></span><button class="btn" data-act="memo-add">记下</button></div></div>
    <div class="row wrap" style="margin:18px 0 12px;gap:6px">${['全部', ...d.cats].map(c => `<span class="chip ${c === S.memoCat ? 'on' : ''}" data-act="memo-filter" data-c="${esc(c)}" style="cursor:pointer">${esc(c)} ${counts[c] || 0}</span>`).join('')}
      <a class="tiny" data-act="memo-catedit" style="margin-left:6px">${S.memoCatEdit ? '收起' : '管理分类'}</a>
      <input class="input" id="memoQ" placeholder="搜索小抄（回车）" value="${esc(q)}" style="width:200px;margin-left:auto"></div>
    ${catAdmin}
    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">${cards || '<div class="small dim">还没有内容</div>'}</div>`;
};

/* ============================== 记账 ============================== */
// 每一笔日元按付款那天的汇率折成人民币，记下后就固定（后台把「暂用」的换成当天正式的）
const LG = {t: 'out', cur: 'CNY', cat: '', editing: null, filter: '全部', month: '', f: {amt: '', note: '', d: '', manual: ''}, fx: {}, entries: []};
const lgYmd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const lgMd = s => s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : '';
const lgFmt = (n, cur) => { const k = cur === 'JPY' ? 1 : 100, v = Math.round(n * k) / k;
  return v.toLocaleString('zh-CN', {minimumFractionDigits: cur === 'JPY' ? 0 : 2, maximumFractionDigits: cur === 'JPY' ? 0 : 2}) + (cur === 'JPY' ? ' 円' : ' 元'); };
const lgCny = x => x.cur === 'JPY' ? (x.cny ?? 0) : x.amt;
function lgTotals(list) {
  const r = {in: 0, out: 0, inC: 0, inJ: 0, outC: 0, outJ: 0, miss: 0};
  for (const x of list) { r[x.t] += lgCny(x); r[x.t + (x.cur === 'JPY' ? 'J' : 'C')] += x.amt; if (x.cur === 'JPY' && x.cny == null) r.miss++; }
  return r;
}
const lgParts = (c, j) => [c ? lgFmt(c, 'CNY') : '', j ? lgFmt(j, 'JPY') : ''].filter(Boolean).join(' + ') || '还没有';
const lgSigned = n => (n < 0 ? '−' : '') + lgFmt(Math.abs(n), 'CNY');

PAGES.ledger = async () => {
  const d = await api('/api/ledger');
  LG.entries = d.entries; LG.cats = d.cats;
  if (!LG.month) LG.month = lgYmd(new Date()).slice(0, 7);
  if (!LG.f.d) LG.f.d = lgYmd(new Date());
  if (!d.cats[LG.t].includes(LG.cat)) LG.cat = d.cats[LG.t][0];
  const [y, m] = LG.month.split('-').map(Number);
  const mon = d.entries.filter(x => x.d.slice(0, 7) === LG.month);
  const t = lgTotals(mon), all = lgTotals(d.entries), net = t.in - t.out, an = all.in - all.out;
  const gift = d.gifts[LG.month] || 0;
  const bars = k => {
    const by = {}; mon.filter(x => x.t === k).forEach(x => by[x.cat] = (by[x.cat] || 0) + lgCny(x));
    const rows = Object.entries(by).filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]), max = rows.length ? rows[0][1] : 1;
    return rows.map(([c, v]) => `<div style="display:grid;grid-template-columns:6em minmax(0,1fr) auto;gap:10px;align-items:center;font-size:14px;margin-bottom:8px">
      <span>${esc(c)}</span><div style="height:10px;border-radius:5px;background:#f3ead9;overflow:hidden"><div style="height:100%;border-radius:5px;width:${Math.max(3, v / max * 100)}%;background:var(--${k === 'out' ? 'coral' : 'navy'})"></div></div>
      <b style="font-variant-numeric:tabular-nums">${esc(lgFmt(v, 'CNY'))}</b></div>`).join('') || '<div class="small dim">这个月还没有</div>';
  };
  const cats = ['全部', '收入', '支出', ...new Set(mon.map(x => x.cat))];
  if (!cats.includes(LG.filter)) LG.filter = '全部';
  const shown = mon.filter(x => LG.filter === '全部' || (LG.filter === '收入' ? x.t === 'in' : LG.filter === '支出' ? x.t === 'out' : x.cat === LG.filter))
    .sort((a, b) => b.d.localeCompare(a.d) || b.id - a.id);
  let list = '', day = '';
  for (const x of shown) {
    if (x.d !== day) {
      day = x.d; const dt = lgTotals(shown.filter(z => z.d === day));
      list += `<div class="row tiny dim" style="justify-content:space-between;margin:12px 2px 4px"><span>${+day.slice(5, 7)}月${+day.slice(8)}日 周${'日一二三四五六'[new Date(day + 'T12:00').getDay()]}</span>
        <span>${dt.in ? '收 ' + esc(lgFmt(dt.in, 'CNY')) : ''} ${dt.out ? '支 ' + esc(lgFmt(dt.out, 'CNY')) : ''}</span></div>`;
    }
    let conv = '';
    if (x.cur === 'JPY') {
      conv = x.cny == null ? '<span class="chip coral" style="font-size:11px">还没查到汇率</span>'
        : `≈ ${esc(lgFmt(x.cny, 'CNY'))}<br>${x.rate_manual ? '自填汇率' : esc(lgMd(x.rate_date)) + ' 汇率'} ${(+x.rate).toFixed(5)}${!x.rate_manual && !x.rate_final ? ' <span class="chip coral" style="font-size:11px;padding:0 6px">暂用</span>' : ''}`;
      conv = `<div class="tiny dim" style="text-align:right;line-height:1.45">${conv}</div>`;
    }
    list += `<div class="list-row${LG.editing === x.id ? ' sel' : ''}" data-act="lg-edit" data-id="${x.id}" style="cursor:pointer;margin-bottom:4px">
      <span class="chip ${x.t === 'out' ? 'coral' : 'navy'}">${esc(x.cat)}</span>
      <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.note) || '<span class="dim">—</span>'}</span>
      <div><div style="font-weight:700;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--${x.t === 'out' ? 'coral-d' : 'navy'})">${x.t === 'out' ? '−' : '+'}${esc(lgFmt(x.amt, x.cur))}</div>${conv}</div>
      <button class="btn sm plain" data-act="lg-del" data-id="${x.id}" title="连点两下删除" style="border:none">✕</button></div>`;
  }
  const f = LG.f;
  return `<div class="page-h">${dateHead('直播的开销和收入。人民币、日元都能记，日元按付款那天的汇率折成人民币。', 'Ledger')}
      <div class="row"><button class="btn plain" data-act="lg-month" data-n="-1">‹</button><b style="font-size:19px;min-width:7em;text-align:center">${y}年${m}月</b><button class="btn plain" data-act="lg-month" data-n="1">›</button></div></div>
    ${d.can_import ? `<div class="card peach" style="padding:12px 18px;margin-bottom:14px"><div class="row wrap"><span style="flex:1">找到了之前单独装的「直播记账本」里的记录，要搬到这里吗？（原来的不会删）</span>
      <button class="btn sm" data-act="lg-import">搬过来</button></div></div>` : ''}
    <div class="grid3" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:18px">
      <div class="card" style="padding:14px 18px"><div class="label">本月收入</div><div style="font-size:26px;font-weight:700;color:var(--navy)">${lgFmt(t.in, 'CNY')}</div><div class="tiny dim">${esc(lgParts(t.inC, t.inJ))}</div></div>
      <div class="card" style="padding:14px 18px"><div class="label">本月支出</div><div style="font-size:26px;font-weight:700;color:var(--coral-d)">${lgFmt(t.out, 'CNY')}</div><div class="tiny dim">${esc(lgParts(t.outC, t.outJ))}</div></div>
      <div class="card peach" style="padding:14px 18px"><div class="label">本月结余</div><div style="font-size:26px;font-weight:700;color:var(--${net < 0 ? 'coral-d' : 'navy'})">${lgSigned(net)}</div>
        <div class="tiny dim">${t.miss ? `有 ${t.miss} 笔日元还没查到汇率，暂时没算进去` : mon.length ? `这个月记了 ${mon.length} 笔` : '这个月还没记'}</div></div>
      <div class="card" style="padding:14px 18px"><div class="label">累计结余（全部月份）</div><div style="font-size:26px;font-weight:700;color:var(--${an < 0 ? 'coral-d' : 'navy'})">${lgSigned(an)}</div>
        <div class="tiny dim">收入 ${lgFmt(all.in, 'CNY')} · 支出 ${lgFmt(all.out, 'CNY')}</div></div></div>
    <div style="display:grid;grid-template-columns:minmax(0,370px) minmax(0,1fr);gap:18px;align-items:start">
      <div style="display:grid;gap:14px;position:sticky;top:0">
        <div class="card" style="padding:16px 18px">
          <div class="row" style="justify-content:space-between;margin-bottom:10px"><b style="font-size:17px">${LG.editing ? '改这一笔' : '记一笔'}</b>${LG.editing ? '<button class="btn sm plain" data-act="lg-cancel">取消编辑</button>' : ''}</div>
          <div class="tabs" style="margin-bottom:10px"><span class="chip ${LG.t === 'out' ? 'on' : ''}" data-act="lg-t" data-v="out">支出</span><span class="chip ${LG.t === 'in' ? 'on' : ''}" data-act="lg-t" data-v="in">收入</span></div>
          <div class="row"><input class="input" id="lgAmt" inputmode="decimal" placeholder="金额" value="${esc(f.amt)}" style="font-size:22px;font-weight:700">
            <button class="btn ghost" data-act="lg-cur" style="min-width:84px">${LG.cur === 'CNY' ? '人民币' : '日元'}</button></div>
          <div class="tiny dim" style="margin-top:3px">点「人民币」可以切换成日元</div>
          ${LG.cur === 'JPY' ? `<div class="card sky" style="padding:10px 12px;margin-top:10px;box-shadow:none;font-size:14px"><div id="lgFx">正在查汇率……</div>
            <div style="margin-top:8px">实际扣款汇率（可不填）</div><input class="input" id="lgManual" inputmode="decimal" placeholder="不填就用上面的汇率" value="${esc(f.manual)}">
            <div class="tiny dim" style="margin-top:3px">刷卡、PayPal 有自己的扣款汇率，想按账单算就填账单上的（1 日元 = ? 元）</div></div>` : ''}
          <div class="row wrap" style="gap:6px;margin-top:12px">${d.cats[LG.t].map(c => `<span class="chip ${c === LG.cat ? 'on' : ''}" data-act="lg-cat" data-c="${esc(c)}" style="cursor:pointer;padding:5px 12px;font-size:14px">${esc(c)}</span>`).join('')}</div>
          <div class="row" style="margin-top:12px"><input class="input" type="date" id="lgDate" value="${esc(f.d)}"><input class="input" id="lgNote" maxlength="80" placeholder="备注（可不写）" value="${esc(f.note)}"></div>
          <button class="btn" id="lgSave" data-act="lg-save" style="width:100%;margin-top:14px">${LG.editing ? '保存修改' : '记下'}</button></div>
        <div class="card" style="padding:14px 18px"><div class="label">日元怎么折成人民币</div>
          <div class="small" style="line-height:1.75">每一笔日元都按<b>付款那天</b>的汇率折算，记下后就固定，不会跟着以后的汇率变。<br>
          汇率是欧洲央行每天公布的参考价，当天的要到日本时间半夜 0 点左右才出。还没出时先用前一天的，标「暂用」，之后自动换成当天的；周末、节假日用前一个工作日的。</div>
          <button class="btn sm ghost" data-act="lg-refresh" style="margin-top:8px">现在更新汇率</button></div>
      </div>
      <div style="display:grid;gap:18px">
        <div class="grid2" style="grid-template-columns:1fr 1fr">
          <div class="card" style="padding:16px 18px"><div class="label">本月支出花在哪</div>${bars('out')}</div>
          <div class="card" style="padding:16px 18px"><div class="label">本月收入从哪来</div>${bars('in')}
            ${gift ? `<div class="tiny dim" style="margin-top:8px;border-top:1px dashed var(--line);padding-top:6px">参考：这个月直播间礼物流水 ${lgFmt(gift, 'CNY')}（助手自动统计的。实际到手要扣平台分成，按到账的金额记就好）</div>` : ''}</div></div>
        <div class="card" style="padding:16px 18px">
          <div class="row wrap" style="justify-content:space-between;gap:8px">
            <div class="tabs" style="margin:0">${cats.map(c => `<span class="chip ${c === LG.filter ? 'on' : ''}" data-act="lg-filter" data-c="${esc(c)}">${esc(c)}</span>`).join('')}</div>
            <div class="row"><button class="btn sm ghost" data-act="lg-copy">复制本月为表格</button><button class="btn sm ghost" data-act="lg-export">导出 Excel 表</button></div></div>
          ${list || `<div class="small dim" style="padding:22px 0;text-align:center">${mon.length ? '没有符合的记录' : '这个月还没有记录。左边填金额、选分类，点「记下」就好。'}</div>`}</div>
      </div></div>`;
};
AFTER.ledger = () => { if (LG.cur === 'JPY') lgPreview(); };

let lgSeq = 0;
async function lgPreview() {
  const box = $('#lgFx'); if (!box) return;
  const d = LG.f.d || lgYmd(new Date()), seq = ++lgSeq;
  const amt = parseFloat((LG.f.amt || '').replace(/[,，\s]/g, '')), man = parseFloat(LG.f.manual);
  const show = r => {
    const b = $('#lgFx'); if (!b || seq !== lgSeq) return;
    if (man > 0) { b.innerHTML = `按你填的汇率：1 日元 = ${man} 元${amt > 0 ? `<br><b>≈ ${esc(lgFmt(amt * man, 'CNY'))}</b>` : ''}`; return; }
    if (!r) { b.innerHTML = `<span style="color:var(--coral-d)">现在查不到 ${esc(lgMd(d))} 的汇率（可能没联网）。照样可以记下，联网后会自动补上。</span>`; return; }
    const note = r.src_date === d ? '' : r.final ? `（这天没有公布，用 ${esc(lgMd(r.src_date))} 的）` : `（这天的还没出，先用 ${esc(lgMd(r.src_date))} 的，出了会自动换）`;
    b.innerHTML = `${esc(lgMd(d))} 的汇率：1 日元 = ${r.rate.toFixed(5)} 元${note}${r.final ? '' : ' <span class="chip coral" style="font-size:11px;padding:0 6px">暂用</span>'}${amt > 0 ? `<br><b>≈ ${esc(lgFmt(amt * r.rate, 'CNY'))}</b>` : ''}`;
  };
  if (LG.fx[d]) return show(LG.fx[d]);
  try { const r = (await api('/api/ledger', {act: 'rate', day: d})).rate; if (r && r.final) LG.fx[d] = r; show(r); } catch (e) { show(null); }
}
document.addEventListener('input', e => {
  const k = {lgAmt: 'amt', lgNote: 'note', lgDate: 'd', lgManual: 'manual'}[e.target.id];
  if (!k) return;
  LG.f[k] = e.target.value;
  if (LG.cur === 'JPY' && k !== 'note') lgPreview();
});
function lgReset() { LG.editing = null; LG.f = {amt: '', note: '', d: lgYmd(new Date()), manual: ''}; }

/* ============================== 故事 ============================== */
PAGES.story = async () => {
  const welcome = false;
  const viewId = /^\d+$/.test(S.arg) ? S.arg : '';
  const d = viewId ? await api('/api/story/' + viewId) : await api('/api/story');
  const s = d.story;
  const j = viewId ? null : d.job || S.jobs.story;
  let main;
  if (!s) {
    main = j && !j.done ? `<div class="card peach" style="text-align:center;padding:50px 30px"><div class="hand" style="font-size:40px;color:#5a4030">老板娘正在想今天的事……</div>
        <div class="prog" style="margin:18px auto 0;max-width:320px"><div style="width:${Math.max(8, j.pct)}%"></div></div><div class="small dim" style="margin-top:8px">${esc((j.lines || []).slice(-1)[0] || '')}</div></div>`
      : `<div class="card peach"><div class="hand" style="font-size:34px;color:#5a4030">今天的故事还没写</div>
        <div class="dim" style="margin-top:8px">${j && j.error ? '没写成功：' + esc(j.error) : '需要先在「设置」里填 DeepSeek 的密钥。'}</div>
        <div class="row" style="margin-top:14px"><button class="btn" data-act="story-new">再试一次</button>${welcome ? '<button class="btn plain" data-act="story-enter">先进店</button>' : ''}</div></div>`;
  } else if (S.editing) {
    main = `<div class="card peach"><div class="label">编辑故事（AI 写的原版会保留一份）</div>
      <input class="input" id="stTitle" value="${esc(s.title)}" style="font-size:20px;margin-top:6px">
      <textarea class="input" id="stBody" rows="14" style="margin-top:10px">${esc(s.body)}</textarea>
      <div class="row" style="margin-top:12px"><button class="btn" data-act="story-save" data-id="${s.id}">保存</button><button class="btn plain" data-act="story-cancel">取消</button></div></div>`;
  } else {
    main = `<div class="card peach" style="padding:36px 42px 30px"><div class="tape"></div><div class="tape b"></div>
      <div class="row" style="justify-content:space-between"><div class="script" style="font-size:20px;color:var(--dim)">${esc(s.day)}${s.edited ? ' · 你改过' : ''}</div><div class="small dim">${esc(s.kind || '')}</div></div>
      <div class="hl-title" style="margin-top:8px">${esc(s.title)}</div>
      <div class="story-body" style="margin-top:16px">${s.body.split('\n').filter(x => x.trim()).map(p => `<p>${esc(p)}</p>`).join('')}</div>
      <div class="row wrap" style="margin-top:18px">${welcome ? '<button class="btn big" data-act="story-enter">进店</button>' : ''}
        <button class="btn plain" data-act="story-edit">编辑</button><button class="btn plain" data-act="story-fb" data-id="${s.id}">这里不对</button>
        ${viewId ? '' : '<button class="btn plain" data-act="story-new">换一个</button>'}</div>
      ${s.feedback ? `<div class="small dim" style="margin-top:10px">你的反馈：${esc(s.feedback)}</div>` : ''}</div>`;
  }
  const side = s ? `${arr(s.beats).length ? `<div class="card sticky"><div class="label">直播时怎么讲${s.feel ? ' · ' + esc(s.feel) : ''}</div>${arr(s.beats).map((b, i) => `<div style="margin-top:4px">${i + 1}. ${esc(b)}</div>`).join('')}</div>` : ''}
      <div class="card"><div class="label">开口可以这么说</div><div>${esc(s.opener || '—')}</div></div>
      <div class="card sky"><div class="label" style="color:#7d8aa3">抛给弹幕</div>${arr(s.asks).map(a => `<div>${esc(a)}</div>`).join('') || '—'}</div>
      ${s.recommend ? `<div class="card mint"><div class="label" style="color:#6f8a66">顺手推荐</div><b>${esc(s.recommend)}</b></div>` : ''}` : '';
  const lore = (d.lore_pending || []).map(l => `<div class="card sticky" style="padding:14px 18px"><div class="label">新设定，记进设定集吗？</div>
      <div>${esc(l.text)}</div><div class="row" style="margin-top:8px"><button class="chip green" data-act="lore" data-id="${l.id}" data-s="已确认">记下</button>
      <button class="chip" data-act="lore" data-id="${l.id}" data-s="不要">不要</button></div></div>`).join('');
  if (welcome) return `<div style="max-width:1100px;margin:10px auto;display:flex;gap:28px;align-items:flex-start"><div style="flex:1;min-width:0">${main}</div><div class="col" style="width:320px">${side}${lore}</div></div>`;
  if (s && !viewId && S.home && !S.home.story_seen) {  // 看到了就算看过（不再强制进店前看完）
    api('/api/story', {action: 'seen'}).then(() => { S.home.story_seen = true; renderSide(); }).catch(() => {});
  }
  const all = await api('/api/stories');
  const tab = all.stories.length ? all.stories.map(x => `<div class="list-row ${String(x.id) === viewId ? 'sel' : ''}" data-go="story/${x.id}" style="cursor:pointer;margin-bottom:6px">
      <span class="small dim" style="width:84px">${esc(x.day)}</span><b style="flex:1">${esc(x.title)}</b><span class="chip">${esc(x.kind)}</span>${x.edited ? '<span class="chip navy">改过</span>' : ''}</div>`).join('') : '<div class="empty">还没有</div>';
  return `<div class="page-h">${dateHead('', 'Story')}${viewId ? '<button class="btn ghost" data-go="story">回到今天的故事</button>' : ''}</div>
    <div style="display:flex;gap:24px;align-items:flex-start"><div style="flex:1;min-width:0">${main}</div><div class="col" style="width:300px">${side}${lore}</div></div>
    <div class="card" style="margin-top:22px"><div class="label">往期故事</div>${tab}</div>`;
};
PAGES.lore = async () => {
  const all = await api('/api/stories');
  return `<div class="page-h">${dateHead('', 'Lore')}</div><div class="card" style="max-width:900px">
    <div class="small dim" style="margin-bottom:8px">AI 写故事时会遵守这里的设定。故事里出现新设定时，会先问你要不要记下。</div>
    ${all.lore.map(l => `<div class="list-row" style="margin-bottom:6px"><span style="flex:1">${esc(l.text)}</span><span class="chip ${l.status === '已确认' ? 'green' : ''}">${esc(l.status)}</span>
      <button class="chip" data-act="lore" data-id="${l.id}" data-s="不要">删掉</button></div>`).join('') || '<div class="small dim">还没有</div>'}
    <div class="row" style="margin-top:10px"><input class="input" id="loreIn" placeholder="手动加一条设定，比如“店里的猫叫年糕”"><button class="btn sm" data-act="lore-add">加上</button></div></div>`;
};
PAGES.persona = async () => {
  const all = await api('/api/stories');
  return `<div class="page-h">${dateHead('', 'Persona')}</div><div class="card" style="max-width:900px">
    <div class="small dim" style="margin-bottom:8px">AI 每次写故事都会先读这份档案。改完点保存，下一则就会按新的写。</div>
    <textarea class="input" id="persona" rows="24">${esc(all.persona)}</textarea><div style="margin-top:10px"><button class="btn" data-act="persona-save">保存</button></div></div>`;
};

/* ============================== 开播 / 直播面板 ============================== */
/* ============================== 开播 ============================== */
// 开店前：选这次要开的软件（可以存成组合），点「开店」一起打开。开店后：弹幕 | 重点互动 | 话题和提醒，点名字看这个人
const AP = {conf: null, sel: null, combo: '', inited: false};
const apStateCls = t => /已打开|已经开着/.test(t || '') ? 'green' : /没|找不到|失败/.test(t || '') ? 'coral' : '';
function apComboOf(id) { return (AP.conf?.combos || []).find(c => c.id === id); }
function apDirty() { const c = apComboOf(AP.combo); return !c || c.apps.slice().sort().join() !== [...AP.sel].sort().join(); }
async function apLoad() {
  AP.conf = await api('/api/apps');
  if (!AP.inited) {
    AP.inited = true;
    const def = apComboOf(AP.conf.default_combo);
    if (def) { AP.combo = def.id; AP.sel = new Set(def.apps); }
    else { AP.combo = AP.conf.combo || ''; AP.sel = new Set(AP.conf.checked || []); }
  }
  AP.sel = new Set([...AP.sel].filter(i => AP.conf.apps.some(a => a.id === i)));
}
const apSave = () => api('/api/apps', {act: 'check', ids: [...AP.sel], combo: AP.combo}).catch(() => {});

function apPanel() {
  const c = AP.conf;
  const rows = c.groups.map(g => {
    const list = c.apps.filter(a => a.group === g);
    if (!list.length) return '';
    return `<div class="tiny dim" style="margin:12px 0 4px">${esc(g)}</div>` + list.map(a => {
      const on = AP.sel.has(a.id), ls = c.launch_state?.[a.id];
      return `<div class="aprow ${on ? 'on' : ''}">
        <label class="row" style="flex:1;min-width:0;cursor:pointer;gap:10px"><input type="checkbox" data-act="ap-check" data-id="${a.id}" ${on ? 'checked' : ''}>
          <span style="min-width:0"><b style="font-weight:600">${esc(a.name)}</b><div class="tiny dim" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.shown_path || '没找到程序，点「改」选一下')}</div></span></label>
        ${ls ? `<span class="chip ${apStateCls(ls)}">${esc(ls)}</span>` : a.running ? '<span class="chip green">● 运行中</span>' : a.found ? '<span class="tiny dim">没开</span>' : '<span class="chip coral">找不到</span>'}
        <button class="btn sm plain" data-act="ap-edit" data-id="${a.id}">改</button>
        ${a.builtin ? '' : `<button class="btn sm plain" data-act="ap-del" data-id="${a.id}" title="连点两下删除">✕</button>`}</div>`;
    }).join('');
  }).join('');
  return `<div class="card"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">这次要开的软件</div>
      <button class="btn sm ghost" data-act="ap-add">＋ 添加软件</button></div>
    <div class="tiny dim" style="margin-top:4px">开店时按「虚拟形象 → 画面特效 → 声音 → 直播推流」的顺序一个一个打开，已经开着的跳过。</div>
    ${rows}</div>`;
}
function apHero() {
  const c = AP.conf, cur = apComboOf(AP.combo);
  const names = c.apps.filter(a => AP.sel.has(a.id)).map(a => a.name);
  return `<div class="card sky" style="padding:22px 26px">
    <div style="display:flex;gap:24px;align-items:center;flex-wrap:wrap">
      <div style="flex:1;min-width:280px"><div class="tiny dim">这次用哪个组合</div>
        <div class="row wrap" style="gap:8px;margin-top:8px">${c.combos.map(x => `<span class="chip ${x.id === AP.combo ? 'navy on' : ''}" data-act="ap-combo" data-id="${x.id}" style="cursor:pointer;font-size:14px;padding:4px 14px">${x.id === c.default_combo ? '★ ' : ''}${esc(x.name)}</span>`).join('')}
          <span class="chip" data-act="ap-combo-new" style="cursor:pointer;border-style:dashed;font-size:14px;padding:4px 14px">＋ 新组合</span>
          ${c.combos.length ? '<a class="small" data-act="ap-combo-manage" style="margin-left:4px">管理</a>' : ''}</div>
        <div class="small" style="margin-top:10px">${names.length ? `会打开：${names.map(esc).join('、')}（${names.length} 个）` : '<span class="dim">一个软件都没勾：开店时只连B站，不打开软件</span>'}</div>
        ${cur && apDirty() ? `<div class="row small" style="margin-top:6px;gap:8px"><span class="dim">和「${esc(cur.name)}」不一样了：</span><a data-act="ap-combo-update">更新这个组合</a><a data-act="ap-combo-new">存成新组合</a></div>`
          : !cur && names.length && c.combos.length ? '<div class="small" style="margin-top:6px"><a data-act="ap-combo-new">把这次的勾选存成组合</a></div>' : ''}</div>
      <div class="col" style="gap:8px;align-items:flex-end">
        <button class="btn big" data-act="live-start">开 店</button>
        <div class="row"><button class="btn sm ghost" data-act="apps-open">只开软件，先不开播</button><button class="btn sm ghost" data-act="live-test">测试模式</button></div></div></div></div>`;
}
function apCheck(h) {
  const tr = h.trends || {};
  return `<div class="card"><div class="label">开店前看一眼</div>
    <div class="kv"><span>B站开放平台</span>${h.bili_ready ? '<span style="color:var(--green)">已设置</span>' : '<a data-go="settings">去设置</a>'}</div>
    <div class="kv"><span>DeepSeek 密钥</span>${h.ai_ready ? '<span style="color:var(--green)">已设置</span>' : '<a data-go="settings">去设置（不填也能直播）</a>'}</div>
    <div class="kv"><span>菜单</span>${(h.warnings || []).length ? `<a data-go="menu" style="color:var(--coral-d)">${h.warnings.length} 个问题</a>` : '<span style="color:var(--green)">正常</span>'}</div>
    <div class="kv"><span>今晚聊什么</span>${(h.plans || []).length ? `<span>${esc(h.plans.map(p => p.title).join('、'))}</span>` : '<a data-go="prep">还没定</a>'}</div>
    <div class="kv"><span>话题库</span><span>${(h.topics_left || {}).left ?? '—'} 个没聊过</span></div>
    <div class="kv"><span>今日故事</span>${h.story ? (h.story_seen ? '<span style="color:var(--green)">看过了</span>' : '<a data-go="story">写好了，还没看</a>') : '<span class="dim">还没有</span>'}</div>
    ${AP.guards && AP.guards.soon ? `<div class="kv"><span>舰长快到期</span><a data-go="guards" style="color:var(--coral-d)">${AP.guards.current.filter(x => x.left <= 7).map(x => esc(x.call) + (x.left ? `（${x.left}天）` : '（今天）')).join('、')}</a></div>` : ''}
    ${(h.unthanked || []).length ? `<div class="kv"><span>上次没谢到的</span><a data-go="today" style="color:var(--coral-d)">${h.unthanked.length} 位</a></div>` : ''}</div>`;
}

let LV = {sid: 0, after: 0, sigCards: '', sigSide: '', drawer: null, userScrollAt: 0, unseen: 0};
const lvCardHtml = c => `<div class="gcard ${c.done ? 'done' : ''} k-${/SC/.test(c.scene) ? 'sc' : /舰|存罐/.test(c.scene) ? 'gd' : 'gf'}">
    <div class="row" style="justify-content:space-between"><div><b class="who" data-act="who" data-oid="${esc(c.open_id)}">${esc(c.call)}</b>${c.call !== c.name ? `<span class="sumi">（${esc(c.name)}）</span>` : ''}
      ${c.age ? `<span class="tiny dim">${esc(c.age)}</span>` : ''}${c.test ? '<span class="chip" style="font-size:10px;padding:0 6px;margin-left:4px">测试</span>' : ''}</div>
      <span class="small dim">${esc(c.time)} · ${esc(c.label)}${c.yuan ? ' · ¥' + c.yuan : ''}${c.combo ? ' · 连击中' : ''}</span></div>
    ${c.message ? `<div class="small" style="margin-top:4px">“${esc(c.message)}”</div>` : ''}
    ${c.done ? '' : c.options.map((o, i) => `<button class="opt ${c.sel === i ? 'sel' : ''}" data-act="thank" data-card="${c.id}" data-idx="${i}">
      ${esc(o.label)}${o.jp ? `<span class="sumi">${esc(o.jp)}</span>` : ''}${o.say ? `<div class="tiny dim">${esc(o.say)}</div>` : ''}${o.recipe ? `<div class="tiny dim">${esc(o.recipe)}</div>` : ''}</button>`).join('')}
    ${c.done ? '' : `<div class="line" data-act="copy" data-text="${esc((c.options[c.sel ?? 0] || {}).line)}">${esc((c.options[c.sel ?? 0] || {}).line)}</div>`}
    <div class="row" style="margin-top:6px;justify-content:flex-end">${c.done ? `<span class="small" style="color:var(--green)">済 · ${esc((c.options[c.sel] || {}).label || '已感谢')}</span><button class="chip" data-act="unthank" data-card="${c.id}">撤销</button>`
      : `<button class="chip" data-act="reroll" data-card="${c.id}">换一批</button>`}</div></div>`;
function lvCards(d) {
  const cards = d.cards || [];
  const open = cards.filter(c => !c.done), done = cards.filter(c => c.done);
  return `<div class="label">重点互动 · 礼物、醒目留言、上舰（点一个感谢 = 谢过了）</div>
    <div class="col" style="gap:10px">${open.map(lvCardHtml).join('') || '<div class="empty">现在没有要谢的</div>'}</div>
    ${done.length ? `<details style="margin-top:12px"><summary class="small dim" style="cursor:pointer">已经谢过的 ${done.length} 个</summary><div class="col" style="gap:8px;margin-top:8px">${done.map(lvCardHtml).join('')}</div></details>` : ''}`;
}
function lvSide(d) {
  const rem = (d.reminders || []).map(r => `<div class="list-row" style="flex-direction:column;align-items:stretch;margin-bottom:6px">
      <div class="row"><span class="tiny dim">${esc(r.time)}</span><span style="flex:1">${r.open_id ? `<b class="who" data-act="who" data-oid="${esc(r.open_id)}">${esc(r.name)}</b> ` : ''}${esc(r.text)}</span></div>
      ${r.hint ? `<div class="tiny dim">${esc(r.hint)}</div>` : ''}${(r.features || []).length ? `<div class="tiny dim">${r.features.map(esc).join(' · ')}</div>` : ''}
      ${(r.asks || []).map(a => `<div class="row small" style="color:var(--navy)">下次问：${esc(a.text)}${a.id ? `<button class="chip green" data-act="ask-done" data-id="${a.id}">问过了</button>` : ''}</div>`).join('')}</div>`).join('') || '<div class="small dim">还没有提醒</div>';
  const testPanel = d.test ? `<div class="card mint"><div class="label" style="color:#6f8a66">测试（不会记进观众档案）</div>
      <div class="row"><input class="input" id="tName" value="${esc(S.tName || '阿猫')}" style="width:100px"><span>¥</span><input class="input" id="tAmt" value="${esc(S.tAmt || '30')}" style="width:70px"><button class="btn sm" data-act="t" data-t="gift">送礼</button></div>
      <div class="row wrap" style="margin-top:8px">${[['free', '免费礼物'], ['blind1', '盲盒×1'], ['blind5', '盲盒×5'], ['sc', 'SC'], ['g3', '上舰·舰长'], ['g2', '上舰·提督'], ['g1', '上舰·总督'], ['visit', '存罐客回店'], ['enter', '老客进店'], ['cold', '冷场']].map(([k, n]) => `<button class="chip navy" data-act="t" data-t="${k}">${n}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><input class="input" id="tDm" placeholder="发一条弹幕（比如：我初二）"><button class="btn sm ghost" data-act="t" data-t="danmaku">发送</button></div></div>` : '';
  return `<div class="card sky"><div class="label" style="color:#7d8aa3">话题</div><div class="h2" style="font-size:19px">${esc(d.topic || '话题库空了')}</div>
      <div class="row" style="margin-top:8px">${d.topic ? ((d.topics_used || []).includes(d.topic) ? '<span class="chip green">✓ 正在聊</span>' : `<button class="btn sm" data-act="topic-use" data-t="${esc(d.topic)}">就聊这个</button>`) : ''}<button class="btn sm ghost" data-act="topic-next">换一个</button></div>
      ${(d.topics_used || []).length ? `<div class="small dim" style="margin-top:8px">今天聊过：${d.topics_used.map(t => `${esc(t)} <a data-act="topic-undo" data-t="${esc(t)}">撤销</a>`).join('、')}</div>` : ''}</div>
    <div class="card"><div class="label">提醒</div>${rem}</div>${testPanel}`;
}
function lvHead(d) {
  const dur = Math.floor((Date.now() / 1000 - d.start) / 60);
  const pending = (d.cards || []).filter(c => !c.done).length;
  return `<div><div class="script" style="font-size:20px;color:var(--dim)">${d.test ? 'test mode' : 'open'} · ${esc(d.start_txt)} 开店 · 已经 ${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')}</div>
      <div class="big-title">${d.test ? 'Testing' : 'On Air'}</div><div class="sub" style="margin-top:6px">${esc(d.status)}</div></div>
    <div class="row"><span class="chip coral">待谢 ${pending}</span><button class="btn coral" data-act="live-stop">${d.test ? '结束测试' : '下播'}</button></div>`;
}

PAGES.live = async () => {
  const d = await api('/api/live');
  if (!d.live) {
    const [h, gd] = await Promise.all([S.home ? Promise.resolve(S.home) : api('/api/home'), api('/api/x/guards').catch(() => null), apLoad()]);
    AP.guards = gd;
    return `<div class="page-h">${dateHead('选好这次要开的软件，点「开店」就一起打开，同时连上B站直播间、打开悬浮面板', 'Open')}</div>
      ${apHero()}
      <div style="display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:22px;margin-top:22px;align-items:start">${apPanel()}<div class="col">${apCheck(h)}<div id="ovBox"></div></div></div>
      <div id="ovUrls" style="margin-top:22px"></div>`;
  }
  LV.sigCards = LV.sigSide = '';
  return `<div class="page-h" id="lvHead">${lvHead(d)}</div>
    <div id="lvLaunch"></div>
    <div class="live3">
      <div class="card feedcard"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">弹幕</div><span class="tiny dim">点名字可以看这个人</span></div>
        <div id="lvFeed" class="feed"><div class="sp"></div></div><button class="newbtn" id="lvNew" data-act="lv-bottom">↓ 新弹幕</button></div>
      <div class="card" id="lvCards">${lvCards(d)}</div>
      <div class="col"><div class="col" id="lvSide">${lvSide(d)}</div><div id="ovBox"></div></div>
    </div>
    <div id="lvDrawer" class="drawer"></div>`;
};
AFTER.live = () => {
  ovMount();
  if (!$('#lvFeed')) return;
  LV.sid = 0; LV.after = 0; LV.unseen = 0;
  const f = $('#lvFeed');
  f.addEventListener('scroll', () => { if (lvAtBottom()) { LV.unseen = 0; $('#lvNew').style.display = 'none'; } else LV.userScrollAt = Date.now(); });
  f.addEventListener('wheel', () => { LV.userScrollAt = Date.now(); });
  lvPull(); lvLaunchBar();
  if (LV.drawer) lvOpenWho(LV.drawer);
};
const lvAtBottom = () => { const f = $('#lvFeed'); return !f || f.scrollTop + f.clientHeight >= f.scrollHeight - 24; };
function lvLine(x) {
  const who = `<b class="who" data-act="who" data-oid="${esc(x.open_id)}">${esc(x.call || x.name)}</b>`;
  const tag = (x.guard ? '<span class="dmtag gd">舰</span>' : '') + (x.test ? '<span class="dmtag">测</span>' : '');
  const tm = `<span class="tm">${esc(x.time)}</span>`;
  switch (x.kind) {
    case 'enter': return `<div class="dm enter">${tm}<span>${esc(x.name)} 进店了</span></div>`;
    case 'free': return `<div class="dm enter">${tm}<span>${esc(x.name)} 送出 ${esc(x.text)}</span></div>`;
    case 'gift': return `<div class="dm gift">${tm}<span>🎁 ${who} 送出 ${esc(x.text)}${x.yuan ? ' · ¥' + x.yuan : ''}</span></div>`;
    case 'sc': return `<div class="dm sc">${tm}<span>◆ 醒目留言 ¥${x.yuan} ${who}：${esc(x.text)}</span></div>`;
    case 'guard': return `<div class="dm guard">${tm}<span>⚓ ${who} 上舰了 · ${esc(x.text)}</span></div>`;
    default: return `<div class="dm">${tm}<span>${tag}${who}：${esc(x.text)}</span></div>`;
  }
}
async function lvPull() {
  const f = $('#lvFeed'); if (!f) return;
  let d;
  try { d = await api(`/api/live/feed?sid=${LV.sid}&after=${LV.after}`); } catch (e) { return; }
  if (!d.live || !$('#lvFeed')) return;
  if (d.sid !== LV.sid) { LV.sid = d.sid; LV.after = 0; f.innerHTML = '<div class="sp"></div>'; }
  if (!d.items.length) return;
  const stick = lvAtBottom() || Date.now() - LV.userScrollAt > 6000;
  f.insertAdjacentHTML('beforeend', d.items.map(lvLine).join(''));
  LV.after = d.items[d.items.length - 1].id;
  while (f.children.length > 600) f.children[1].remove();
  if (stick) { f.scrollTop = f.scrollHeight; LV.unseen = 0; } else LV.unseen += d.items.length;
  $('#lvNew').style.display = LV.unseen ? 'block' : 'none';
  $('#lvNew').textContent = `↓ 新弹幕 ${LV.unseen}`;
  if (LV.drawer && d.items.some(x => x.open_id === LV.drawer)) lvOpenWho(LV.drawer, true);
}
async function lvLaunchBar() {
  const box = $('#lvLaunch'); if (!box) return;
  let c;
  try { c = await api('/api/apps'); } catch (e) { return; }
  const ent = Object.entries(c.launch_state || {});
  const names = Object.fromEntries(c.apps.map(a => [a.id, a.name]));
  box.innerHTML = ent.length ? `<div class="row wrap" style="gap:8px;margin:-6px 0 14px"><span class="tiny dim">这次开的软件：</span>${ent.map(([i, t]) => `<span class="chip ${apStateCls(t)}">${esc(names[i] || i)} · ${esc(t)}</span>`).join('')}</div>` : '';
}
async function liveTick(force) {
  if (S.page !== 'live') return;
  if (!$('#lvFeed')) return load(false);
  let d;
  try { d = await api('/api/live'); } catch (e) { return; }
  if (!d.live) return load(false);
  $('#lvHead').innerHTML = lvHead(d);
  const sc = JSON.stringify((d.cards || []).map(c => [c.id, c.done, c.sel, c.options.map(o => o.label), c.combo, c.yuan, c.label]));
  if (sc !== LV.sigCards || force) { LV.sigCards = sc; $('#lvCards').innerHTML = lvCards(d); }
  const ss = JSON.stringify([d.reminders, d.topic, d.topics_used, d.test]);
  const inSide = document.activeElement && $('#lvSide').contains(document.activeElement);
  if ((ss !== LV.sigSide || force) && !inSide) { LV.sigSide = ss; $('#lvSide').innerHTML = lvSide(d); }
  lvPull();
  if (++LV.n % 4 === 0) lvLaunchBar();
}
LV.n = 0;
const relive = () => S.page === 'live' && $('#lvFeed') ? liveTick(true) : load(false);

/* 点名字：右边滑出这个人这场说过的话和档案 */
async function lvOpenWho(oid, quiet) {
  LV.drawer = oid;
  const box = $('#lvDrawer'); if (!box) return;
  let d;
  try { d = await api('/api/live/person?open_id=' + encodeURIComponent(oid)); } catch (e) { return; }
  const i = d.info || {};
  const keep = quiet && box.querySelector('#whoNote') ? box.querySelector('#whoNote').value : '';
  box.innerHTML = `<div class="row" style="justify-content:space-between"><div><div class="h2" style="font-size:20px">${esc(d.call || d.name)}</div>
      ${d.call && d.call !== d.name ? `<div class="tiny dim">${esc(d.name)}</div>` : ''}</div><button class="btn sm plain" data-act="who-close">关闭</button></div>
    ${d.test ? '<div class="small dim" style="margin-top:6px">测试客人，没有档案</div>' : `<div class="row wrap tiny dim" style="gap:10px;margin-top:6px">
      ${i.sessions ? `<span>来过 ${i.sessions} 场</span>` : '<span>第一次来</span>'}${i.danmaku ? `<span>弹幕 ${i.danmaku} 条</span>` : ''}${i.spent ? `<span>累计 ¥${Math.round(i.spent * 100) / 100}</span>` : ''}${i.guard_until && i.guard_until >= new Date().toISOString().slice(0, 10) ? `<span class="chip navy" style="font-size:11px">舰长 · 到 ${esc(i.guard_until)}</span>` : ''}</div>
      ${(i.features || []).length ? `<div class="label" style="margin-top:14px">记过的</div>${i.features.map(t => `<div class="small">· ${esc(t)}</div>`).join('')}` : ''}
      ${(i.asks || []).length ? `<div class="label" style="margin-top:14px">想问 TA 的</div>${i.asks.map(a => `<div class="row small">· ${esc(a.text)}<button class="chip green" data-act="ask-done" data-id="${a.id}">问过了</button></div>`).join('')}` : ''}
      <div class="row" style="margin-top:12px"><input class="input" id="whoNote" placeholder="当场记一句，比如：养了一只橘猫" value="${esc(keep)}"><button class="btn sm" data-act="who-note" data-oid="${esc(oid)}">记下</button></div>
      <div class="small" style="margin-top:6px"><a data-act="who-profile" data-oid="${esc(oid)}">打开完整档案</a></div>`}
    <div class="label" style="margin-top:16px">这场说过的（${d.items.length}）</div>
    <div class="col" style="gap:4px">${d.items.slice().reverse().map(x => `<div class="small"><span class="tiny dim">${esc(x.time)}</span> ${x.kind === 'dm' ? esc(x.text) : `<span style="color:var(--coral-d)">${{gift: '送出', free: '送出', sc: '醒目留言', guard: '上舰'}[x.kind] || ''} ${esc(x.text)}${x.yuan ? ' ¥' + x.yuan : ''}</span>`}</div>`).join('') || '<div class="small dim">这场还没说话</div>'}</div>`;
  box.classList.add('open');
}

/* ============================== 复盘 ============================== */
const fmtList = a => arr(a).map(x => `<div>· ${esc(typeof x === 'string' ? x : (x.time ? x.time + ' ' : '') + (x.name ? x.name + '：' : '') + (x.question || x.text || ''))}</div>`).join('');
PAGES.review = async () => {
  const list = (await api('/api/reviews')).sessions;
  if (!list.length) return `<div class="page-h">${dateHead('', 'Review')}</div><div class="card"><div class="empty">还没有直播记录。开播一次（不是测试模式）以后，下播就会自动做小复盘。</div></div>`;
  const sid = S.arg || list[0].id;
  const d = await api('/api/review/' + sid);
  const q = d.quick || {}, st = d.stats || {}, sh = d.shots || {}, bg = d.big;
  const src = bg && (bg.good || []).length ? bg : q;
  const three = src.three || {};
  const jobs = d.jobs || {};
  const rate = st.interact_rate != null ? st.interact_rate + '%' : (st.entered ? Math.round(st.dm_users / st.entered * 100) + '%*' : '—');
  const stat = (n, v, s) => `<div class="stat"><div class="tiny dim">${n}</div>${v === null || v === undefined || v === '' ? '<div class="n ph">补传后台截图后显示</div>' : `<div class="n">${v}</div>`}${s ? `<div class="tiny dim">${s}</div>` : ''}</div>`;
  const heat = st.heat || [];
  const max = Math.max(1, ...heat);
  const pk = heat.indexOf(Math.max(...heat, 0));
  const recs = S.recs || null;
  const leftList = list.map(x => `<div class="list-row ${String(x.id) === String(sid) ? 'sel' : ''}" data-go="review/${x.id}" style="cursor:pointer;flex-direction:column;align-items:flex-start;gap:0;margin-bottom:6px">
      <b>${esc(x.date)} 周${esc(x.weekday)}</b><span class="tiny dim">${esc(x.start)} · ${esc(x.dur)}</span>
      <div class="row" style="gap:3px;margin-top:3px"><span class="mk ${x.quick ? 'on' : 'off'}">小</span><span class="mk ${x.shots ? 'on' : 'off'}">图</span><span class="mk ${x.big ? 'on' : 'off'}">大</span></div></div>`).join('');
  const bigPart = bg ? `<div class="card sky"><div class="label" style="color:#7d8aa3">大复盘 · 粗剪</div><div>${esc(bg.summary || '')}</div>
      <div class="small" style="margin-top:8px">${(bg.clips || []).length} 个切片 · <a data-go="clips/${sid}">去看切片</a> · <a data-act="open" data-p="${esc(bg.folder)}">打开文件夹</a></div>
      ${(bg.topics || []).length ? `<hr class="sep"><div class="label">话题段</div>${bg.topics.map(t => `<div class="small"><span class="dim">${esc(t.start)}</span> <b>${esc(t.title)}</b> <span class="chip ${t.heat === '高' ? 'coral' : t.heat === '低' ? '' : 'navy'}">${esc(t.heat || '')}</span> <span class="dim">${esc(t.comment || '')}</span></div>`).join('')}` : ''}
      ${(bg.lines || []).length ? `<hr class="sep"><div class="label">值得复用的句子</div>${fmtList(bg.lines)}` : ''}</div>`
    : `<div class="card sky"><div class="label" style="color:#7d8aa3">大复盘 · 粗剪（需要录像）</div>
      ${jobs.big && !jobs.big.done ? '' : recs ? (recs.exists ? `<select class="input" id="recSel">${recs.files.map(f => `<option value="${esc(f.path)}" ${f.session == sid ? 'selected' : ''}>${f.session == sid ? '★ ' : ''}${esc(f.name)}（${f.size}GB）</option>`).join('')}</select>
          <div class="tiny dim" style="margin-top:4px">★ = 时间和这一场对得上。文件夹：${esc(recs.folder)}</div><button class="btn" style="margin-top:10px" data-act="big-start" data-sid="${sid}">开始大复盘</button>`
          : `<div class="small">找不到录像文件夹：${esc(recs.folder)}<br>在「设置」里改成 OBS 的录像文件夹。</div>`)
        : '<button class="btn ghost" data-act="recs">选录像</button>'}
      <div class="tiny dim" style="margin-top:8px">语音转文字比较久（3 小时约 20～40 分钟），可以最小化去做别的事，但不要关掉程序。</div></div>`;
  return `<div class="page-h">${dateHead('', 'Review')}</div>
    <div style="display:flex;gap:22px;align-items:flex-start"><div style="width:180px;flex:none">${leftList}</div>
    <div class="col" style="flex:1;min-width:0">
      <div class="card"><div class="row" style="justify-content:space-between"><div><span class="h2">${esc(d.date)} 周${esc(d.weekday)}</span><span class="small dim" style="margin-left:10px">${esc(d.start)} 开店 · ${esc(d.dur)}</span></div>
        <div class="row">${d.shots ? '<span class="chip green">后台截图已读取</span>' : ''}<button class="chip" data-act="quick-redo" data-sid="${sid}">重新生成小复盘</button></div></div>
        ${['quick', 'shots', 'big'].map(k => jobs[k] && !jobs[k].done ? jobBox(jobs[k]) : '').join('')}
        <div class="grid3" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-top:12px">${stat('平均停留', sh.avg_watch)}${stat('新增关注', sh.followers)}${stat('互动率', rate, st.interact_rate != null ? '弹幕人数 / 观众人数' : '*发言人数 / 进店人数（补截图更准）')}${stat('礼物收入', st.income != null ? '¥' + st.income : '—', st.orders != null ? st.orders + ' 单' : '')}</div>
        <div class="row wrap small dim" style="margin-top:10px"><span>弹幕 ${st.dm ?? '—'} 条</span><span>发言 ${st.dm_users ?? '—'} 人</span><span>进店 ${st.entered ?? '—'} 人</span><span>新客 ${st.new ?? '—'}</span>${sh.viewers ? `<span>观众人数 ${sh.viewers}</span>` : ''}</div>
        ${(st.better || []).length ? `<div class="row wrap" style="margin-top:10px">${st.better.map(b => `<span class="chip green">${esc(b)}</span>`).join('')}</div>` : ''}
        ${heat.length ? `<div class="label" style="margin-top:14px">每 5 分钟弹幕热度${st.peak ? ' · 最热 ' + esc(st.peak) : ''}</div><div class="bars">${heat.map((n, i) => `<div class="${i === pk ? 'peak' : ''}" style="height:${Math.max(2, n / max * 100)}%" title="${i * 5} 分钟：${n} 条"></div>`).join('')}</div>` : ''}
        ${(st.colds || []).length ? `<div class="small dim" style="margin-top:6px">冷场：${st.colds.map(c => esc(c.at) + ' 起 ' + c.min + ' 分钟').join('；')}</div>` : ''}</div>
      ${q.ai_error ? `<div class="card rose small">${esc(q.ai_error)}</div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
        <div class="card mint"><div class="label" style="color:#6f8a66">亮点 · 下次放大</div>${fmtList(src.good) || '<span class="dim small">—</span>'}</div>
        <div class="card rose"><div class="label" style="color:#b07a68">可以改进 · 下次避开</div>${fmtList(src.bad) || '<span class="dim small">—</span>'}</div></div>
      <div class="card"><div class="row" style="justify-content:space-between"><div class="label" style="color:#7d8aa3">三句话总结${bg && (bg.good || []).length ? '（大复盘）' : '（AI 起草，可以改）'}</div><a class="small" data-act="three-edit">编辑</a></div>
        ${S.editing === 'three' ? `<div class="col" style="gap:6px">${[['good', '做得好'], ['bad', '不太好'], ['next', '下次改']].map(([k, n]) => `<div class="row"><span class="small" style="width:56px">${n}</span><input class="input" id="th_${k}" value="${esc(three[k] || '')}"></div>`).join('')}
          <div class="row"><button class="btn sm" data-act="three-save" data-sid="${sid}" data-f="${bg && (bg.good || []).length ? 'big.three' : 'three'}">保存</button><button class="btn sm plain" data-act="three-cancel">取消</button></div></div>`
          : `<div>做得好：${esc(three.good || '—')}<br>不太好：${esc(three.bad || '—')}<br>下次改：${esc(three.next || '—')}</div>`}</div>
      <div class="card sticky"><div class="label">明日计划 → 下一场的小抄里会提醒</div>${(d.plans || []).map(p => `<div class="row small"><span style="flex:1;${p.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(p.text)}</span>${p.done ? '' : `<button class="chip green" data-act="plan-done" data-sid="${sid}" data-id="${p.id}">做到了</button>`}</div>`).join('') || '<div class="small dim">—</div>'}</div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
        <div class="card"><div class="label">可能漏掉的提问</div>${fmtList(bg && bg.questions ? bg.questions : q.questions) || '<span class="small dim">—</span>'}</div>
        <div class="card"><div class="label">没来得及谢的 / 档案更新</div>${(st.unthanked || []).map(u => `<div class="small">· ${esc(u.name)}（${esc(u.what)}）</div>`).join('') || ''}
          ${(q.changes || []).map(c => `<div class="small">· ${esc(c.name)}：${(c.new || []).map(esc).join('；')}</div>`).join('') || ((st.unthanked || []).length ? '' : '<span class="small dim">—</span>')}</div></div>
      <div class="row" style="justify-content:flex-end"><button class="chip" data-act="review-del" data-sid="${sid}">删除这一场的复盘</button></div>
    </div>
    <div class="col" style="width:300px;flex:none">
      <div class="drop" id="shotDrop" data-sid="${sid}"><b>补传B站后台截图</b><div class="small dim" style="margin-top:4px">拖进来，或者点这里选图（可以多张）<br>停留、涨粉、互动率会自动补上</div><input type="file" id="shotFile" accept="image/*" multiple style="display:none"></div>
      ${d.shots ? `<div class="card"><div class="label">后台数据</div>${[['观众人数', sh.viewers], ['平均观看', sh.avg_watch], ['净增粉丝', sh.followers], ['弹幕人数', sh.dm_users], ['送礼人数', sh.gifters], ['收益', sh.income]].filter(x => x[1] != null).map(([k, v]) => `<div class="kv small"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}
        ${sh.radar ? `<div class="small" style="margin-top:8px">${esc(sh.radar)}</div>` : ''}${sh.curve ? `<div class="small dim" style="margin-top:6px">${esc(sh.curve)}</div>` : ''}
        ${(sh.top_watch || []).length ? `<div class="small" style="margin-top:6px">看得最久：${sh.top_watch.slice(0, 6).map(esc).join('、')}</div>` : ''}</div>` : ''}
      ${bigPart}</div></div>`;
};
AFTER.review = () => {
  const drop = $('#shotDrop');
  if (!drop) return;
  const send = async files => {
    const fd = new FormData();
    [...files].filter(f => f.type.startsWith('image/')).forEach(f => fd.append('file', f));
    if (!fd.has('file')) return toast('请选择图片', true);
    await act(() => api(`/api/review/${drop.dataset.sid}/shots`, fd, true), '已上传，正在读取……');
    poll();
  };
  drop.onclick = () => $('#shotFile').click();
  $('#shotFile').onchange = e => send(e.target.files);
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); send(e.dataTransfer.files); };
};

/* ============================== 粗剪 ============================== */
PAGES.clips = async () => {
  const list = (await api('/api/reviews')).sessions.filter(x => x.big);
  if (!list.length) return `<div class="page-h">${dateHead('', 'Clips')}</div><div class="card"><div class="empty">还没有切片。在「复盘」里选一场，选好录像，点「开始大复盘」。</div></div>`;
  const sid = S.arg || list[0].id;
  const d = await api('/api/review/' + sid);
  const clips = (d.big && d.big.clips) || [];
  return `<div class="page-h">${dateHead('AI 粗剪的片段，按精彩程度排序；跨时间的会有合并版和分段', 'Clips')}${d.big ? `<button class="btn ghost" data-act="open" data-p="${esc(d.big.folder)}">打开文件夹</button>` : ''}</div>
    <div style="display:flex;gap:22px;align-items:flex-start"><div style="width:170px;flex:none">${list.map(x => `<div class="list-row ${String(x.id) === String(sid) ? 'sel' : ''}" data-go="clips/${x.id}" style="cursor:pointer;margin-bottom:6px"><b>${esc(x.date)}</b><span class="tiny dim">${esc(x.dur)}</span></div>`).join('')}</div>
    <div style="flex:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">${clips.map((c, i) => `<div class="card">
      <div class="row" style="justify-content:space-between"><b>${esc(c.title)}</b><span class="chip ${c.kind === '跨时间' ? 'purple' : 'navy'}">${esc(c.kind || '单段')}</span></div>
      <div class="small dim" style="margin-top:4px">${esc(c.reason || '')}</div>
      <div class="tiny dim" style="margin-top:4px">${(c.segs || []).map(s => esc(s[0]) + '–' + esc(s[1])).join(' ＋ ')}${c.score ? ' · ' + '★'.repeat(c.score) : ''}</div>
      <div id="pv${i}" style="margin-top:8px"></div>
      <div class="row" style="margin-top:8px"><button class="chip navy" data-act="preview" data-i="${i}" data-p="${esc(c.path)}">预览</button><button class="chip" data-act="open" data-p="${esc(c.path)}" data-select="1">在文件夹里显示</button></div></div>`).join('') || '<div class="empty">这一场没有切片</div>'}</div></div>`;
};

/* ============================== 热点 ============================== */
PAGES.trends = async () => {
  const d = await api('/api/trends' + (S.arg ? '?day=' + S.arg : ''));
  const data = d.data, j = d.job || S.jobs.trends;
  S.trendDay = d.day;
  const hot = 'coral', up = 'green';
  const items = data ? data.items.map((it, i) => `<div class="card" style="padding:16px 18px;${it.done ? 'opacity:.55' : ''}">
      <div class="row wrap"><span class="small dim">${String(i + 1).padStart(2, '0')}</span><b style="flex:1">${esc(it.title)}</b><span class="chip ${it.status === '正热' ? hot : up}">${esc(it.status)}</span><span class="chip purple">${esc(it.category)}</span>${it.repeat ? '<span class="chip">上次也有</span>' : ''}</div>
      ${it.update ? '<div class="small" style="color:var(--coral-d)">有新进展</div>' : ''}<div style="margin-top:6px">${esc(it.what)}</div>${it.why ? `<div class="small dim">${esc(it.why)}</div>` : ''}
      <div class="small" style="color:var(--navy);margin-top:4px">直播：${esc(it.stream || '')}</div>${it.video ? `<div class="small" style="color:var(--purple)">视频：${esc(it.video)}</div>` : ''}
      <div class="small dim" style="margin-top:6px">补课：${esc(it.study || '')}</div>
      <div class="row small" style="justify-content:space-between;margin-top:8px"><span>${arr(it.sources).map(s => `<a href="${esc(s.url)}" target="_blank">${esc((s.site || s.title).slice(0, 10))}</a>`).join(' ')}</span>
        ${it.done ? `<button class="chip green" data-act="trend-done" data-i="${i}" data-undo="1">✓ 补完了</button>` : `<button class="chip navy" data-act="trend-done" data-i="${i}">标记补完了</button>`}</div></div>`).join('') : '';
  const vids = data ? (data.videos || []).map(v => `<div class="card peach" style="padding:14px 16px">
      <div class="row"><b style="flex:1">${esc(v.title)}</b><span class="chip ${v.urgency === '尽快拍' ? hot : 'navy'}">${esc(v.urgency || '')}</span></div>
      <div class="tiny dim" style="margin-top:3px">${esc(v.type || '')} · 约 ${esc(v.minutes || '1')} 分钟 · ${esc(v.status || '')}</div>
      <div class="small" style="margin-top:4px">${esc(v.origin || '')}</div>
      ${v.fit ? `<div class="tiny" style="margin-top:4px;color:#6f8a66">${esc(v.fit)}</div>` : ''}
      <div class="small" style="margin-top:4px;color:var(--navy)">${esc(v.idea || '')}</div>
      ${arr(v.lines).length ? `<div class="small hand" style="font-size:20px;margin-top:4px">${arr(v.lines).map(esc).join('<br>')}</div>` : ''}
      ${arr(v.more).length ? `<div class="tiny" style="margin-top:6px"><b>还能这么拍：</b>${arr(v.more).map(esc).join('；')}</div>` : ''}
      ${v.copyright ? `<div class="tiny" style="color:var(--coral-d);margin-top:4px">版权提醒：${esc(v.copyright)}</div>` : ''}
      <div class="tiny" style="margin-top:4px">${arr(v.sources).map(s => `<a href="${esc(s.url)}" target="_blank">${esc((s.site || s.title).slice(0, 10))}</a>`).join(' ')}</div></div>`).join('') : '';
  return `<div class="page-h">${dateHead(data ? esc(data.note || '') : '', 'Trends')}<button class="btn ghost" data-act="trends-run">重新搜一次（约 0.1 元）</button></div>
    ${j && !j.done ? jobBox(j) : ''}
    ${d.days.length ? `<div class="daystrip">${d.days.slice(0, 10).map((x, i) => `<button class="${x === d.day ? 'on' : ''}" data-go="trends/${x}">${i === 0 && x === new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) ? '今天' : `${+x.slice(5, 7)}/${+x.slice(8)}`}</button>`).join('')}
      ${d.days.length > 10 ? `<select class="input" onchange="if(this.value)go('trends/'+this.value)" style="width:auto;flex:none;padding:4px 8px"><option value="">更早……</option>${d.days.slice(10).map(x => `<option value="${x}" ${x === d.day ? 'selected' : ''}>${x}</option>`).join('')}</select>` : ''}</div>` : ''}
    <div style="display:flex;gap:20px;align-items:flex-start">
    <div style="flex:1;min-width:0">${data ? `<div class="h2" style="margin-bottom:4px">补课清单 · ${data.items.length} 条</div><div class="small dim" style="margin-bottom:10px">补完的点「标记补完了」，以后搜热点时，没有大变化就不会再出现</div><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">${items}</div>` : `<div class="card"><div class="empty">${j && !j.done ? '正在搜……' : j && j.error ? '没搜成功：' + esc(j.error) : '今天的热点还没搜'}
        ${!(j && !j.done) ? '<div style="margin-top:12px"><button class="btn coral" data-act="trends-run">现在搜</button></div>' : ''}${d.latest ? `<div class="small" style="margin-top:10px"><a data-go="trends/${d.latest}">先看 ${esc(d.latest.slice(5))} 的</a></div>` : ''}</div></div>`}</div>
    ${data ? `<div class="col" style="width:300px;flex:none;gap:12px"><div class="h2">视频选题 · ${(data.videos || []).length} 个</div>${vids || '<div class="small dim">这次没有</div>'}</div>` : ''}</div>`;
};

/* ============================== 日历 ============================== */
PAGES.calendar = async () => {
  if (!S.calM) { const t = new Date(); S.calM = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; }
  const d = await api('/api/calendar?m=' + S.calM);
  const [y, m] = S.calM.split('-').map(Number);
  const cells = Array(d.first_weekday).fill('<div></div>').join('') + d.days.map(x => {
    const cls = ['daycell', x.today ? 'today' : x.live ? 'live' : x.open && !x.future ? 'open' : x.open ? 'open' : '', S.calSel === x.date ? 'sel' : ''].join(' ');
    return `<div class="${cls}" ${x.live ? `data-act="cal-sel" data-date="${x.date}"` : ''} style="${x.future ? 'opacity:.6' : ''}">
      <div class="row" style="justify-content:space-between"><span style="${x.today ? 'font-weight:700;color:var(--navy)' : ''}">${x.d}</span><span class="tiny" style="color:#c0684f">${x.w === 4 ? '微醺夜' : x.today ? '今天' : ''}</span></div>
      ${x.live ? `<div class="tiny" style="background:var(--navy-l);color:#2f4366;border-radius:6px;padding:1px 6px;margin-top:3px">直播 ${esc(x.dur)}</div>
        <div class="row" style="gap:3px;margin-top:4px"><span class="mk ${x.trends ? 'on' : 'off'}">热</span><span class="mk ${x.quick ? 'on' : 'off'}">小</span><span class="mk ${x.big ? 'on' : 'off'}">大</span></div>` : x.trends ? '<div class="row" style="margin-top:4px"><span class="mk on">热</span></div>' : ''}
      ${x.stones.map(s => `<div class="sticker">${esc(s)}</div>`).join('')}</div>`;
  }).join('');
  const sm = d.summary, ch = d.cheer;
  const sel = d.days.find(x => x.date === S.calSel);
  return `<div class="page-h"><div class="row" style="align-items:baseline;gap:14px"><div class="big-title">${MONTHS[m - 1]}</div><span class="sub">${y} · ${m} 月</span></div>
      <div class="row"><button class="btn sm ghost" data-act="cal-m" data-d="-1">上个月</button><button class="btn sm ghost" data-act="cal-m" data-d="1">下个月</button></div></div>
    <div style="display:flex;gap:22px;align-items:flex-start"><div class="card" style="flex:1;min-width:0">
      <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;text-align:center;font-size:13px;color:var(--dim);margin-bottom:6px">${'一二三四五六日'.split('').map((w, i) => `<div style="${i === 4 ? 'color:#c0684f' : ''}">${w}</div>`).join('')}</div>
      <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-rows:minmax(92px,auto);gap:6px">${cells}</div>
      <div class="row wrap small dim" style="margin-top:12px"><span class="mk on">热</span>看过热点 <span class="mk on">小</span>小复盘 <span class="mk on">大</span>大复盘（空心 = 还没做）　虚线框 = 营业日</div></div>
    <div class="col" style="width:320px;flex:none">
      <div class="card peach"><div class="label">这个月的小结</div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:6px">
          <div class="stat"><div class="tiny dim">播了</div><div class="n">${sm.sessions} 场</div></div><div class="stat"><div class="tiny dim">一共</div><div class="n">${sm.hours} 小时</div></div>
          <div class="stat"><div class="tiny dim">最长的一场</div><div style="font-weight:700">${esc(sm.longest)}</div></div><div class="stat"><div class="tiny dim">连续营业</div><div class="n">${sm.streak} 周</div></div></div>
        <div class="small" style="margin-top:10px">收到 ${sm.orders} 份点单 · 熟客 ${sm.regulars} 位 · 复盘 ${sm.reviewed}/${sm.sessions}${sm.big ? ' · 大复盘 ' + sm.big : ''}</div>
        ${sm.better.length ? `<div class="row wrap" style="margin-top:8px">${sm.better.map(b => `<span class="chip green">${esc(b)}</span>`).join('')}</div>` : ''}
        ${sm.milestones.length ? `<div style="margin-top:8px">${sm.milestones.map(s => `<span class="sticker" style="font-size:12px;margin-right:4px">${esc(s)}</span>`).join('')}</div>` : ''}</div>
      <div class="card sticky"><div class="label">${esc(ch.who)} 说</div><div class="hand" style="font-size:23px;line-height:1.45;color:#5a4030">${esc(ch.text)}</div></div>
      ${sel ? `<div class="card sky"><div class="label" style="color:#7d8aa3">${esc(sel.date)}</div><div class="h2">直播 ${esc(sel.dur)}${sel.count > 1 ? '（' + sel.count + ' 场）' : ''}</div>
        <div class="kv small"><span>今日热点</span><span>${sel.trends ? '看过' : '没看'}</span></div><div class="kv small"><span>小复盘</span><span>${sel.quick ? '做了' : '还没做'}</span></div><div class="kv small"><span>大复盘</span><span>${sel.big ? '做了' : '还没做'}</span></div>
        <div class="row" style="margin-top:10px"><button class="btn sm" data-go="review/${sel.sid}">打开这一场</button>${sel.story ? `<button class="btn sm ghost" data-act="cal-story" data-date="${sel.date}">那天的故事</button>` : ''}<button class="btn sm ghost" data-go="trends/${sel.date}">那天的热点</button></div></div>` : ''}
    </div></div>`;
};

/* ============================== 观众 ============================== */
PAGES.viewers = async () => {
  const d = await api(`/api/viewers?q=${encodeURIComponent(S.viewerQ)}&f=${encodeURIComponent(S.viewerF)}`);
  const sel = S.viewerSel ? await api('/api/viewer/' + encodeURIComponent(S.viewerSel)).catch(() => null) : null;
  const tierChip = t => `<span class="chip ${t === '常聊' ? 'navy' : t === '路人' ? '' : 'coral'}">${esc(t)}</span>`;
  const rows = d.viewers.map(v => `<tr data-act="viewer" data-id="${esc(v.open_id)}" style="cursor:pointer" class="${v.open_id === S.viewerSel ? 'sel' : ''}">
      <td><b>${esc(v.call || v.name)}</b>${v.call ? `<span class="sumi">${esc(v.name)}</span>` : ''} ${v.age ? `<span class="tiny dim">${esc(v.age)}</span>` : ''}${v.no_name ? ' <span class="tiny dim">不念名字</span>' : ''}</td>
      <td>${tierChip(v.tier)} <span class="tiny dim">${esc(v.jar)}</span></td><td class="small">${esc(v.last)}</td><td class="small">${v.sessions}</td></tr>`).join('');
  let detail = '<div class="card"><div class="empty">点左边的一位客人看详情</div></div>';
  if (sel) {
    detail = `<div class="card peach"><div class="row wrap"><b style="font-size:20px">${esc(sel.name)}</b>${tierChip(sel.tier)}${sel.age ? `<span class="tiny dim">${esc(sel.age)}</span>` : ''}</div>
      <div class="small dim" style="margin-top:4px">来过 ${sel.sessions} 场 · 第一次 ${esc(sel.first)} · 最近 ${esc(sel.last)}${sel.habit ? ' · ' + esc(sel.habit) : ''}</div>
      ${sel.jar ? `<div class="small" style="margin-top:8px;background:rgba(255,255,255,.7);border-radius:8px;padding:6px 10px">${esc(sel.jar.name)} · 第 ${sel.jar.count} 罐 · ${sel.jar.active ? '有效到 ' + esc(sel.jar.until) : '已到期（罐子留着）'}</div>` : ''}</div>
    <div class="card"><div class="label">怎么称呼</div><div class="row"><input class="input" id="vCall" value="${esc(sel.call)}" placeholder="比如：咕咕鸽、阿猫（念台词时用这个）"><button class="btn sm" data-act="v-save" data-k="call">保存</button></div>
      <div class="row" style="margin-top:8px;justify-content:space-between"><span class="small">不念名字（台词里说“这位客人”）</span><button class="chip ${sel.no_name ? 'on' : ''}" data-act="v-noname" data-v="${sel.no_name ? 0 : 1}">${sel.no_name ? '开' : '关'}</button></div></div>
    <div class="card sky"><div class="label" style="color:#7d8aa3">下次要问的事（进店时会提醒）</div>
      ${sel.asks.map(a => `<div class="row small" style="margin-bottom:4px"><span style="flex:1;${a.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(a.text)} <span class="dim">${esc(a.created)}</span></span>
        ${a.done ? `<button class="chip" data-act="ask-undo" data-id="${a.id}">恢复</button>` : `<button class="chip green" data-act="ask-done" data-id="${a.id}">问过了</button>`}<button class="chip" data-act="ask-del" data-id="${a.id}">删</button></div>`).join('')}
      <div class="row" style="margin-top:6px"><input class="input" id="vAsk" placeholder="比如：上次说下周面试，问问结果"><button class="btn sm" data-act="v-ask">加上</button></div></div>
    <div class="card"><div class="label">AI 记下的特征</div><div class="row wrap">${sel.features.map(f => `<span class="chip navy">${esc(f.text)} <a data-act="v-feat-del" data-t="${esc(f.text)}" style="color:#999">×</a></span>`).join('') || '<span class="small dim">还没有</span>'}</div>
      <div class="row" style="margin-top:10px"><span class="small" style="width:40px">生日</span><input class="input" id="vBday" value="${esc(sel.birthday)}" placeholder="MM-DD，比如 03-14" style="width:140px"><button class="btn sm ghost" data-act="v-save" data-k="birthday">保存</button></div>
      <div class="row" style="margin-top:8px"><span class="small" style="width:40px">年龄</span>${['成年', '未成年', '不知道'].map(a => `<button class="chip ${(sel.age || '不知道') === a ? 'on' : ''}" data-act="v-age" data-v="${a}">${a}</button>`).join('')}
        <span class="tiny dim">${sel.age_src ? '（' + esc(sel.age_src) + (sel.age_note ? '：' + esc(sel.age_note) : '') + '）' : ''}</span></div>
      <div style="text-align:right;margin-top:10px"><a class="small" data-act="v-del" style="color:#b0553f">删除这位客人的记录</a></div></div>`;
  }
  return `<div class="page-h"><div class="row" style="gap:14px;flex:1"><div class="big-title">Guests</div><input class="input" id="vQ" placeholder="搜昵称或称呼" value="${esc(S.viewerQ)}" style="max-width:320px"></div></div>
    <div class="tabs">${Object.entries(d.counts).map(([k, n]) => `<span class="chip ${S.viewerF === k ? 'on' : ''}" data-act="v-filter" data-k="${k}">${k} ${n}</span>`).join('')}</div>
    <div style="display:flex;gap:22px;align-items:flex-start"><div class="card" style="flex:1;min-width:0;padding:12px 14px">
      <table class="t"><tr><th>昵称</th><th>等级 / 存罐</th><th>最近来</th><th>场数</th></tr>${rows || '<tr><td colspan="4" class="dim">没有</td></tr>'}</table>
      <div class="tiny dim" style="margin-top:6px">清理规则：路人 30 天或连续 3 场没来，常聊 150 天，舰长半年，提督 1 年，总督 1 年半（存罐有效期内不会清理）</div></div>
    <div class="col" style="width:350px;flex:none">${detail}</div></div>`;
};
AFTER.viewers = () => {
  const q = $('#vQ');
  if (q) q.oninput = () => { clearTimeout(S.vqT); S.vqT = setTimeout(() => { S.viewerQ = q.value.trim(); load(false).then(() => { const n = $('#vQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 350); };
};

/* ============================== 菜单 ============================== */
PAGES.menu = async () => {
  const m = S.data.menu = await api('/api/menu');
  const topicsOnly = S.page === 'topics';
  const tabs = [...m.tiers.map(t => t.name), '盲盒', '存罐', '台词', '档位', '下架区'];
  if (!tabs.includes(S.menuTab)) S.menuTab = tabs[0];
  const t = topicsOnly ? '话题库' : S.menuTab;
  let body = '';
  const items = m.items.filter(x => (t === '下架区' ? x.status === '下架' : x.tier === t && x.status !== '下架'));
  if (m.tiers.some(x => x.name === t) || t === '下架区') {
    const tier = m.tiers.find(x => x.name === t);
    body = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><div><b style="font-size:17px">${esc(t)}</b><span class="small dim" style="margin-left:8px">${tier ? `${tier.min} 元起 · 每次出：${esc(tier.combo)} · ${items.length} 样` : '下架的东西不会被抽到，可以恢复'}</span></div>
        ${tier ? `<button class="btn sm" data-act="m-new">＋ 加一样</button>` : ''}</div>
      <div class="mgrid">
      ${items.map(x => `<div class="mcard"><div class="tiny dim">${esc([x.cat, x.origin, x.unit || m.units[x.cat] || ''].filter(Boolean).join(' · '))}</div>
          <div class="mname">${esc(x.name)}</div>${x.jp ? `<div class="small dim">${esc(x.jp)}</div>` : ''}
        ${x.recipe ? `<div class="tiny" style="color:var(--sub);margin-top:3px">${esc(x.recipe)}</div>` : ''}${x.say ? `<div class="tiny" style="color:var(--navy);margin-top:2px">${esc(x.say)}</div>` : ''}
        <div class="mbtns">${t === '下架区' ? `<button class="chip green" data-act="m-status" data-n="${esc(x.name)}" data-s="上架">恢复</button><button class="chip" data-act="m-purge" data-n="${esc(x.name)}">彻底删除</button>`
          : `<button class="chip navy" data-act="m-edit" data-n="${esc(x.name)}">改</button><button class="chip" data-act="m-status" data-n="${esc(x.name)}" data-s="下架">下架</button>`}</div></div>`).join('') || '<div class="small dim">这里还是空的</div>'}</div>`;
  } else if (t === '盲盒') {
    body = `<div class="small dim" style="margin-bottom:8px">送 1 个盲盒出 1 杯特调；送多个出 1 杯特调 + 一样按总价值挑的菜。“好喝”大约六成，“难喝”大约四成。</div>
      <div id="blindRows">${m.blind.map(b => blindRow(b)).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn sm ghost" data-act="blind-add">＋ 加一杯</button><button class="btn sm" data-act="blind-save">保存盲盒</button></div>`;
  } else if (t === '存罐') {
    body = `<div class="small dim" style="margin-bottom:8px">上舰的客人存一罐，每个营业日第一次进店随机出一种吃法。吃法要写成能接在“今天给你……吧”后面的样子，用顿号隔开。</div>
      ${['舰长', '提督', '总督'].map(lv => { const j = m.jars[lv] || {}; return `<div class="card" style="margin-bottom:10px;padding:14px 16px"><b>${lv}</b>
        <div class="row" style="margin-top:6px"><input class="input" id="jar_${lv}_name" value="${esc(j.name)}" placeholder="罐子"><input class="input" id="jar_${lv}_box" value="${esc(j.box)}" placeholder="容器"></div>
        <textarea class="input" id="jar_${lv}_uses" rows="2" style="margin-top:6px">${esc(j.uses)}</textarea></div>`; }).join('')}
      <button class="btn sm" data-act="jars-save">保存存罐</button>`;
  } else if (t === '台词') {
    body = `<div class="small dim" style="margin-bottom:8px">可以用：{名字} {菜} {一份}（会变成“一杯”“一碟”……） {说法} {菜2} {罐子} {吃法}</div>
      ${Object.entries(m.lines).map(([k, v]) => `<div style="margin-bottom:10px"><div class="row"><b class="small">${esc(k)}</b><span class="tiny dim">${esc(m.line_help[k] || '')}</span></div>
        <textarea class="input" data-line="${esc(k)}" rows="2">${esc(v)}</textarea></div>`).join('')}<button class="btn sm" data-act="lines-save">保存台词</button>`;
  } else if (t === '话题库') {
    const L = m.topic_lib;
    const j = L.job;
    body = `<div class="row" style="justify-content:space-between;margin-bottom:8px"><div class="small dim">没聊过 ${L.fresh.length} 个 · 今天还能随机 ${L.left_today} 个 · 剩 3 个时会自动再生成 3 个<br>点「就聊这个」的话题会沉到最下面，120 天后重新出现；被「换一个」跳过 3 次的会自动删掉</div>
        <button class="btn sm" data-act="topics-gen">现在生成 3 个</button></div>
      ${j && !j.done ? jobBox(j) : j && j.error ? `<div class="small" style="color:var(--coral-d)">${esc(j.error)}</div>` : ''}
      <div class="col" style="gap:6px">${L.fresh.map(x => `<div class="list-row"><span style="flex:1">${esc(x.topic)}</span>${x.today ? '<span class="chip">今天出现过</span>' : ''}${x.skips ? `<span class="chip coral">跳过 ${x.skips} 次</span>` : ''}<button class="chip" data-act="topic-del" data-t="${esc(x.topic)}">删</button></div>`).join('') || '<div class="small dim">没有没聊过的话题了，点右上角生成</div>'}</div>
      ${L.used.length ? `<div class="label" style="margin-top:16px">聊过的</div><div class="col" style="gap:6px">${L.used.map(x => `<div class="list-row" style="opacity:.6"><span class="mk on">✓</span><span style="flex:1;text-decoration:line-through">${esc(x.topic)}</span><span class="small dim">${esc(x.when)} 聊过 · ${esc(x.back)} 回来</span><button class="chip" data-act="topic-del" data-t="${esc(x.topic)}">删</button></div>`).join('')}</div>` : ''}
      <div class="row" style="margin-top:14px"><input class="input" id="topicAdd" placeholder="想自己加也可以：写一个话题，按回车"><button class="btn sm ghost" data-act="topic-add">加上</button></div>`;
  } else if (t === '档位') {
    body = `<div class="small dim" style="margin-bottom:8px">起始金额是“含”：比如小菜 1，就是 1 元（含）以上进小菜档。每次出的候选按类别写，用逗号隔开。</div>
      <div id="tierRows">${m.tiers.map(x => tierRow(x)).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn sm ghost" data-act="tier-add">＋ 加一档</button><button class="btn sm" data-act="tiers-save">保存档位</button></div>`;
  }
  return `<div class="page-h"><div class="row" style="align-items:baseline;gap:14px"><div class="big-title">${topicsOnly ? 'Topics' : 'Menu'}</div><span class="sub">${topicsOnly ? '直播时点「换一个」从这里随机挑。' : ''}菜单.xlsx · 这里改和用 Excel 改都可以</span></div><button class="btn ghost" data-act="open" data-p="菜单.xlsx">用 Excel 打开</button></div>
    ${m.warnings.length ? `<div class="card rose small" style="margin-bottom:12px">${m.warnings.map(esc).join('<br>')}</div>` : ''}
    ${topicsOnly ? '' : `<div class="tabs">${tabs.map(x => `<span class="chip ${x === t ? 'on' : ''}" data-act="m-tab" data-k="${esc(x)}">${esc(x)}</span>`).join('')}</div>`}
    ${topicsOnly ? `<div class="card" style="max-width:980px">${body}</div>` : ''}<div style="display:${topicsOnly ? 'none' : 'flex'};gap:22px;align-items:flex-start"><div class="card" style="flex:1;min-width:0">${topicsOnly ? '' : body}</div>
    <div class="col sticky-side" style="width:300px;flex:none"><div class="card sky"><div class="label" style="color:#7d8aa3">试一下</div>
      <div class="row"><span>¥</span><input class="input" id="tryAmt" value="${esc(S.tryAmt || '66')}"><button class="btn sm" data-act="try" data-k="gift">模拟送礼</button></div>
      <div class="row wrap" style="margin-top:8px">${[['blind1', '盲盒×1'], ['blind5', '盲盒×5'], ['guard', '上舰'], ['renew', '续舰'], ['visit', '存罐客回店']].map(([k, n]) => `<button class="chip navy" data-act="try" data-k="${k}">${n}</button>`).join('')}</div>
      <div id="tryOut" style="margin-top:10px">${S.tryOut || ''}</div></div></div></div>`;
};
PAGES.topics = () => PAGES.menu();
function apEditModal(a) {
  const c = AP.conf, isNew = !a, g = a ? a.group : '其他';
  modal(`<div class="h2">${isNew ? '添加软件' : '改「' + esc(a.name) + '」'}</div>
    <div class="small dim" style="margin:6px 0 10px">${a && a.builtin ? '自带的软件：路径不填就自动找（VTube Studio 没填会通过 Steam 打开）。' : '选它的 .exe（也可以选桌面上的快捷方式）。'}</div>
    <div class="label">名字</div><input class="input" id="apName" value="${esc(a ? a.name : '')}" placeholder="比如 Shoost" ${a && a.builtin ? 'disabled' : ''}>
    <div class="label" style="margin-top:10px">程序位置</div><div class="row"><input class="input" id="apPath" value="${esc(a ? a.path || '' : '')}" placeholder="D:\\...\\xxx.exe"><button class="btn sm ghost" data-act="ap-pick">选择…</button></div>
    <div class="label" style="margin-top:10px">放进哪一组</div><div class="row"><select class="input" id="apGroup" onchange="document.getElementById('apGroupNew').style.display=this.value==='__new'?'':'none'">
      ${c.groups.map(x => `<option ${x === g ? 'selected' : ''}>${esc(x)}</option>`).join('')}<option value="__new">＋ 新的一组……</option></select>
      <input class="input" id="apGroupNew" placeholder="新组的名字" style="display:none" maxlength="12"></div>
    <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn ghost" data-act="modal-close">取消</button><button class="btn" data-act="ap-save" data-id="${a ? a.id : ''}">存下</button></div>`);
}
async function apAskClose() {  // 下播后：问要不要把这次开的软件一起关掉（夜栖助手自己不在列表里）
  let c;
  try { c = await api('/api/apps'); } catch (e) { return; }
  const running = c.apps.filter(a => a.running);
  if (!running.length) return;
  const launched = new Set(c.launched || []);
  modal(`<div class="h2">要把软件一起关掉吗？</div><div class="small dim" style="margin:6px 0 10px">勾上的会像点右上角「×」一样关掉。开店前就开着的默认不勾；OBS 还在录像的话会照常问你。</div>
    ${running.map(a => `<label class="row" style="padding:6px 0;border-bottom:1px dashed var(--line);cursor:pointer"><input type="checkbox" data-close="${a.id}" ${launched.has(a.id) ? 'checked' : ''}><span style="flex:1">${esc(a.name)}</span><span class="tiny dim">${launched.has(a.id) ? '这次开店时打开的' : '开店前就开着'}</span></label>`).join('')}
    <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn ghost" data-act="modal-close">都不关</button><button class="btn" data-act="ap-close">关掉勾上的</button></div>`);
}
const blindRow = b => `<div class="row blind-row" style="margin-bottom:6px"><input class="input" data-f="name" value="${esc(b.name)}" placeholder="名称" style="width:150px"><input class="input" data-f="recipe" value="${esc(b.recipe)}" placeholder="配方"><input class="input" data-f="say" value="${esc(b.say)}" placeholder="老板娘的说法">
  <select class="input" data-f="kind" style="width:84px"><option ${b.kind !== '难喝' ? 'selected' : ''}>好喝</option><option ${b.kind === '难喝' ? 'selected' : ''}>难喝</option></select><button class="chip" data-act="row-del">删</button></div>`;
const tierRow = x => `<div class="row tier-row" style="margin-bottom:6px"><input class="input" data-f="name" value="${esc(x.name)}" style="width:130px"><input class="input" data-f="min" value="${esc(x.min)}" style="width:80px"><input class="input" data-f="combo" value="${esc(x.combo)}"><button class="chip" data-act="row-del">删</button></div>`;
function itemModal(x) {
  const m = S.data.menu;
  x = x || {name: '', jp: '', tier: S.menuTab, cat: '', origin: '', unit: '', recipe: '', say: ''};
  const cats = [...new Set(m.items.map(i => i.cat).concat(Object.keys(m.units)))];
  modal(`<div class="h2">${x.name ? '修改' : '加一样'}</div>
    <div class="col" style="gap:8px;margin-top:12px">
    <div class="row"><input class="input" id="fi_name" value="${esc(x.name)}" placeholder="名称（必填）"><input class="input" id="fi_jp" value="${esc(x.jp)}" placeholder="日文名（可空）"></div>
    <div class="row"><select class="input" id="fi_tier">${m.tiers.map(t => `<option ${t.name === x.tier ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      <input class="input" id="fi_cat" list="catList" value="${esc(x.cat)}" placeholder="类别"><datalist id="catList">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="row"><select class="input" id="fi_origin"><option value="" ${!x.origin ? 'selected' : ''}>中/日：不分</option><option ${x.origin === '中' ? 'selected' : ''}>中</option><option ${x.origin === '日' ? 'selected' : ''}>日</option></select>
      <input class="input" id="fi_unit" value="${esc(x.unit)}" placeholder="量词（空 = 按类别默认）"></div>
    <input class="input" id="fi_recipe" value="${esc(x.recipe)}" placeholder="配方 / 说明（可空）">
    <input class="input" id="fi_say" value="${esc(x.say)}" placeholder="说法（念完名字后可以接的一句，可空）">
    <div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn plain" data-act="modal-close">取消</button><button class="btn" data-act="m-save" data-old="${esc(x.name)}">保存</button></div></div>`);
}

/* ============================== 设置 ============================== */
PAGES.settings = async () => {
  const d = await api('/api/settings');
  const groups = {};
  d.items.forEach(it => (groups[it.sec] = groups[it.sec] || []).push(it));
  const NAMES = {'开店': '开店时自动打开', '云同步': '云同步（Supabase）', '手机网页': '手机网页（GitHub Pages）', 'B站开放平台': 'B站开放平台（直播间连接）', 'DeepSeek': 'DeepSeek（故事、热点、复盘）', '设置': '常用', '悬浮窗': '悬浮面板', '菜单': '点单', '提醒': '提醒', '热点': '热点'};
  const HELP = {'身份码': '直播姬 / 开播设置里能看到。不要发给别人。', 'API密钥': 'platform.deepseek.com → API keys。不要发给别人。', '模型': '一般不用改', '录像文件夹': 'OBS 的录像保存位置',
    '营业日': '用逗号隔开，比如 一,二,五,日', '面板不透明度': '0.2～1：越小背景越透明（只有底色变淡，字不变）。保存后悬浮窗马上跟着变', '字号': '悬浮面板的字多大（默认 15，可以填 12～22）。面板上的 小 / 中 / 大 只改框的大小，字不变；改完点保存，面板会自动换过来', '只有背景透明': '是 = 只有背景透明、字不变淡（重启助手后生效）；如果面板点不动或显示不对，改成“否”，就回到整个面板一起透明', '直播画面里隐藏': '是 = 直播画面和录像里看不到悬浮面板', '免费礼物': '“1分钟一次” 或 “只记录”', '语音模型': 'large-v3-turbo（显卡）',
    'OBS路径': '空着 = 自动找（一般装在 C:\\Program Files\\obs-studio）。找不到时填 obs64.exe 的完整位置', 'VTS路径': '空着 = 通过 Steam 打开。不是 Steam 版就填 VTube Studio.exe 的完整位置',
    '地址': 'Supabase → Project Settings → API → Project URL', '公开密钥': 'Supabase → Project Settings → API Keys → publishable（或 anon public）', '邮箱': '在 Supabase → Authentication 里建的那个用户', 'GitHub仓库': '比如 yosumi/yosumi-app', 'GitHub令牌': 'GitHub → Settings → Developer settings → Fine-grained tokens，只选这个仓库，Contents 选 Read and write'};
  let phone = '';
  if (!MOBILE) {
    const c = await api('/api/cloud').catch(() => ({}));
    phone = `<div class="card sky" style="grid-column:1/-1"><div class="h2" style="margin-bottom:6px">云同步和手机</div>
      <div class="row wrap" style="gap:26px;align-items:flex-start"><div style="flex:1;min-width:280px">
        <div class="kv small"><span>云同步</span><span>${c.ready ? esc(c.status || '') : '还没设置（填下面「云同步」那几项，然后点右上角保存）'}</span></div>
        <div class="kv small"><span>手机网页</span><span>${c.page ? `<a href="${esc(c.page)}" target="_blank">${esc(c.page)}</a>` : '还没设置（填下面「手机网页」那两项）'}</span></div>
        ${c.deploy ? `<div class="kv small"><span>手机网页更新</span><span>${esc(c.deploy)}</span></div>` : ''}
        <div class="row" style="margin-top:10px"><button class="btn sm" data-act="cloud-sync" ${c.ready ? '' : 'disabled'}>现在同步</button>
          <button class="btn sm ghost" data-act="cloud-deploy" ${c.repo ? '' : 'disabled'}>更新手机网页</button></div>
        <div class="tiny dim" style="margin-top:10px">第一次设置的步骤在「云同步设置说明.txt」里。手机用相机扫右边的二维码 → 在 Safari 里打开 → 输入云同步的密码 → 「分享」→「添加到主屏幕」。</div></div>
      ${c.qr ? `<div style="text-align:center"><div style="background:#fff;padding:8px;border-radius:10px;display:inline-block">${c.qr}</div><div class="tiny dim">用手机相机扫</div></div>` : ''}</div></div>`;
  }
  return `<div class="page-h"><div class="big-title">Settings</div><button class="btn" data-act="settings-save">保存</button></div>
    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px">${phone}${Object.entries(groups).map(([sec, its]) => `<div class="card"><div class="h2" style="margin-bottom:8px">${esc(NAMES[sec] || sec)}</div>
      ${its.map(it => `<div style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><span class="small">${esc(it.key)}</span>${it.kind === 'secret' ? `<span class="tiny ${it.filled ? '' : 'dim'}" style="${it.filled ? 'color:var(--green)' : ''}">${it.filled ? '已填 ' + esc(it.value) : '还没填'}</span>` : ''}</div>
        ${it.kind === 'bool' ? `<select class="input set" data-sec="${esc(sec)}" data-key="${esc(it.key)}"><option ${it.value === '是' ? 'selected' : ''}>是</option><option ${it.value !== '是' ? 'selected' : ''}>否</option></select>`
          : `<input class="input set" data-sec="${esc(sec)}" data-key="${esc(it.key)}" ${it.kind === 'secret' ? `type="password" placeholder="${it.filled ? '不改就留空' : '粘贴到这里'}" value=""` : `value="${esc(it.value)}"`}>`}
        ${HELP[it.key] ? `<div class="tiny dim">${esc(HELP[it.key])}</div>` : ''}</div>`).join('')}</div>`).join('')}
      <div class="card pc-only"><div class="h2" style="margin-bottom:8px">文件夹</div><div class="small dim">${esc(d.base)}</div>
        <div class="row wrap" style="margin-top:10px">${[['数据', '数据'], ['下播报告', '下播报告（切片）'], ['人设档案.txt', '人设档案'], ['菜单.xlsx', '菜单.xlsx']].map(([p, n]) => `<button class="btn sm ghost" data-act="open" data-p="${esc(p)}">${n}</button>`).join('')}</div></div>
      <div class="card" style="grid-column:1/-1"><div class="h2" style="margin-bottom:8px">运行记录</div><div class="joblog" style="max-height:260px;font-family:monospace">${esc(d.logs.join('\n')) || '—'}</div></div></div>`;
};

/* ============================== 点击 ============================== */
const H = {
  'lg-t': el => { LG.t = el.dataset.v; load(false); },
  'lg-cur': () => { LG.cur = LG.cur === 'CNY' ? 'JPY' : 'CNY'; load(false); },
  'lg-cat': el => { LG.cat = el.dataset.c; load(false); },
  'lg-filter': el => { LG.filter = el.dataset.c; load(false); },
  'lg-cancel': () => { lgReset(); load(false); },
  'lg-month': el => { const [y, m] = LG.month.split('-').map(Number); LG.month = lgYmd(new Date(y, m - 1 + +el.dataset.n, 1)).slice(0, 7); load(true); },
  'lg-save': async el => {
    const amt = parseFloat((LG.f.amt || '').replace(/[,，\s]/g, ''));
    if (!(amt > 0)) { $('#lgAmt')?.focus(); return toast('请填一个大于 0 的金额', true); }
    const man = LG.cur === 'JPY' ? (LG.f.manual || '').trim() : '';
    if (man && !(parseFloat(man) > 0)) return toast('实际扣款汇率填得不对，不用的话就空着', true);
    const d = LG.f.d || lgYmd(new Date());
    el.disabled = true; el.textContent = LG.cur === 'JPY' && !man ? '查汇率中……' : '保存中……';
    const r = await act(() => api('/api/ledger', {act: 'save', entry: {id: LG.editing, d, t: LG.t, amt, cur: LG.cur, cat: LG.cat, note: (LG.f.note || '').trim(), manual_rate: man}}), LG.editing ? '改好了' : '记下了');
    el.disabled = false;
    if (!r) { el.textContent = LG.editing ? '保存修改' : '记下'; return; }
    LG.month = d.slice(0, 7); lgReset(); await load(false);
    const x = LG.entries.find(z => z.id === r.id);
    if (x && x.cur === 'JPY' && x.rate == null) toast('记下了。现在查不到汇率，联网后会自动折算。');
    $('#lgAmt')?.focus();
  },
  'lg-edit': (el, e) => {
    if (e && e.target.closest('[data-act="lg-del"]')) return;
    const x = LG.entries.find(z => z.id === +el.dataset.id); if (!x) return;
    LG.editing = x.id; LG.t = x.t; LG.cur = x.cur; LG.cat = x.cat;
    LG.f = {amt: String(x.amt), note: x.note || '', d: x.d, manual: x.rate_manual ? String(x.rate) : ''};
    load(false).then(() => $('#lgAmt')?.focus());
  },
  'lg-del': async el => {  // 连点两下才删，防止手滑
    if (!el.dataset.sure) {
      el.dataset.sure = '1'; el.textContent = '删?'; el.style.color = 'var(--coral-d)';
      setTimeout(() => { if (el.isConnected) { delete el.dataset.sure; el.textContent = '✕'; el.style.color = ''; } }, 2500);
      return;
    }
    const id = +el.dataset.id;
    if (await act(() => api('/api/ledger', {act: 'delete', id}), '删掉了')) { if (LG.editing === id) lgReset(); load(false); }
  },
  'lg-refresh': async el => {
    el.disabled = true; el.textContent = '更新中……';
    const r = await act(() => api('/api/ledger', {act: 'refresh'}));
    el.disabled = false; el.textContent = '现在更新汇率';
    if (r) { toast(r.updated ? `更新了 ${r.updated} 笔的汇率` : '没有需要更新的（或者现在还连不上）'); load(false); }
  },
  'lg-copy': async () => {
    const mon = LG.entries.filter(x => x.d.slice(0, 7) === LG.month).sort((a, b) => a.d.localeCompare(b.d) || a.id - b.id);
    if (!mon.length) return toast('这个月还没有记录', true);
    const tsv = ['日期\t收支\t分类\t金额\t币种\t汇率（1日元=人民币）\t折合人民币\t备注', ...mon.map(x => [x.d, x.t === 'in' ? '收入' : '支出', x.cat, x.amt, x.cur === 'JPY' ? '日元' : '人民币',
      x.cur === 'JPY' ? (x.rate ?? '') : '', x.cur === 'JPY' ? (x.cny ?? '') : x.amt.toFixed(2), (x.note || '').replace(/\s+/g, ' ')].join('\t'))].join('\n');
    try { await navigator.clipboard.writeText(tsv); toast('复制好了，可以直接粘贴到 Excel / WPS 表格'); } catch (e) { toast('复制没成功，请再点一次', true); }
  },
  'lg-export': async () => { const r = await act(() => api('/api/ledger', {act: 'export', month: LG.month})); if (r) toast('导出好了：导出\\' + r.path.split(/[\\/]/).pop()); },
  'lg-import': async () => { const r = await act(() => api('/api/ledger', {act: 'import'})); if (r) { toast(`搬过来 ${r.imported} 笔`); load(false); } },
  prep: async el => {
    const a = el.dataset.a;
    if (a === 'remove' && !confirm('从记录里删掉？')) return;
    const body = {act: a, id: el.dataset.id, kind: el.dataset.kind, all: !!el.dataset.all};
    await act(() => api('/api/prep', body), {choose: '定下来了', delete: '删掉了，正在想新的……', refill: '正在想新的……', done: '记下了'}[a]);
    load(false);
  },
  'prep-add': async el => {
    const k = el.dataset.kind, inp = $('#prepAdd_' + k), t = inp.value.trim();
    if (!t) return toast('写点什么再加吧', true);
    if (await act(() => api('/api/prep', {act: 'add', kind: k, title: t}), '加进去了')) { inp.value = ''; load(false); }
  },
  'prefs-save': async () => {
    const d = {}; document.querySelectorAll('[data-pref]').forEach(t => d[t.dataset.pref] = t.value);
    await act(() => api('/api/prefs', d), '保存好了');
  },
  'memo-add': async () => {
    const t = $('#memoIn').value.trim(); if (!t) return toast('写点什么再记吧', true);
    if (await act(() => api('/api/memos', {act: 'add', text: t, cat: S.memoNewCat}), '记下了')) { $('#memoIn').value = ''; $('#memoIn').blur(); load(false); }
  },
  'memo-newcat': el => { S.memoNewCat = el.dataset.c; document.querySelectorAll('[data-act="memo-newcat"]').forEach(b => b.classList.toggle('on', b.dataset.c === S.memoNewCat)); },
  'memo-editcat': el => { S.memoEditCat = el.dataset.c; document.querySelectorAll('[data-act="memo-editcat"]').forEach(b => b.classList.toggle('on', b.dataset.c === S.memoEditCat)); },
  'memo-filter': el => { S.memoCat = el.dataset.c; load(false); },
  'memo-catedit': () => { S.memoCatEdit = !S.memoCatEdit; load(false); },
  memo: async el => { await act(() => api('/api/memos', {act: el.dataset.a, id: el.dataset.id})); load(false); },
  'memo-edit': el => { S.memoEdit = +el.dataset.id; S.memoEditCat = el.dataset.c; load(false); },
  'memo-cancel': () => { S.memoEdit = 0; load(false); },
  'memo-save': async el => { if (await act(() => api('/api/memos', {act: 'edit', id: el.dataset.id, text: $('#memoEdit').value, cat: S.memoEditCat}), '已保存')) { S.memoEdit = 0; load(false); } },
  'memo-del': async el => { if (!confirm('删除这条小抄？')) return; await act(() => api('/api/memos', {act: 'delete', id: el.dataset.id})); load(false); },
  'memo-cat': async el => {
    const a = el.dataset.a, body = {act: a, old: el.dataset.old, step: +(el.dataset.step || 0)};
    if (a === 'cat_add') body.name = $('#catNew').value;
    if (a === 'cat_rename') body.name = document.querySelector(`[data-catname="${CSS.escape(el.dataset.old)}"]`).value;
    if (a === 'cat_delete' && !confirm(`删除分类「${el.dataset.old}」？里面的小抄会移到最后一个分类。`)) return;
    if (await act(() => api('/api/memos', body))) load(false);
  },
  'modal-close': () => modal(''),
  'modal-close-bg': (el, e) => { if (e.target === el) modal(''); },
  'copy': el => copy(el.dataset.text),
  'apps-open': async () => {
    if (!AP.sel || !AP.sel.size) return toast('先勾上要开的软件', true);
    const r = await act(() => api('/api/apps/open', {ids: [...AP.sel]}));
    if (r) { toast(r.msg); setTimeout(() => S.page === 'live' && !S.live && load(false), 4000); }
  },
  'cloud-sync': async () => { await act(() => api('/api/cloud/sync', {}), '正在同步……'); setTimeout(() => load(false), 4000); },
  'cloud-deploy': async () => {
    await act(() => api('/api/cloud/deploy', {}), '正在更新手机网页……');
    const t = setInterval(async () => {  // 传完之前每 3 秒刷新一下进度
      if (S.page !== 'settings') return clearInterval(t);
      const c = await api('/api/cloud').catch(() => ({}));
      if (!busy()) load(false);
      if (!c.deploy_busy) clearInterval(t);
    }, 3000);
  },
  'live-start': async () => {
    toast('正在开店：打开软件、连接B站……');
    if (await act(() => api('/api/live/start', {test: false, apps: AP.sel ? [...AP.sel] : null, combo: AP.combo}))) { S.live = true; go('live'); }
  },
  'live-test': async () => { if (await act(() => api('/api/live/start', {test: true}))) { S.live = true; go('live'); } },
  'live-stop': async () => {
    if (!confirm('确定要下播吗？会结束这一场，开始小复盘。')) return;
    const wasTest = $('#lvHead')?.textContent.includes('Testing');
    const r = await act(() => api('/api/live/stop', {}));
    if (!r) return;
    S.live = false; LV.drawer = null; toast('已下播'); go('today');
    if (!wasTest) apAskClose();
  },
  'ap-check': el => { el.checked ? AP.sel.add(el.dataset.id) : AP.sel.delete(el.dataset.id); apSave(); load(false); },
  'ap-combo': el => { const c = apComboOf(el.dataset.id); if (!c) return; AP.combo = c.id; AP.sel = new Set(c.apps); apSave(); load(false); },
  'ap-combo-new': () => modal(`<div class="h2">存成新组合</div><div class="small dim" style="margin:6px 0 10px">把现在勾的 ${AP.sel.size} 个软件存成一个组合，比如「杂谈」「Switch」「歌回」。</div>
    <input class="input" id="cbName" maxlength="12" placeholder="组合名字"><div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn ghost" data-act="modal-close">取消</button><button class="btn" data-act="ap-combo-save">存下</button></div>`),
  'ap-combo-save': async () => {
    const name = $('#cbName').value.trim(); if (!name) return toast('给组合起个名字', true);
    if (await act(() => api('/api/apps', {act: 'save_combo', name, ids: [...AP.sel]}), '存好了')) { modal(''); AP.inited = false; await apLoad(); AP.combo = AP.conf.combo; load(false); }
  },
  'ap-combo-update': async () => { if (await act(() => api('/api/apps', {act: 'save_combo', id: AP.combo, ids: [...AP.sel]}), '组合更新好了')) load(false); },
  'ap-combo-manage': () => {
    const c = AP.conf;
    modal(`<div class="h2">管理组合</div><div class="small dim" style="margin:6px 0 10px">★ 是默认组合：打开开播页时自动选它。</div>
      ${c.combos.map(x => `<div class="row" style="margin-bottom:8px"><input class="input" data-cb="${x.id}" value="${esc(x.name)}" maxlength="12" style="flex:1">
        <button class="chip ${x.id === c.default_combo ? 'navy on' : ''}" data-act="ap-combo-def" data-id="${x.id}">${x.id === c.default_combo ? '★ 默认' : '设为默认'}</button>
        <button class="btn sm plain" data-act="ap-combo-del" data-id="${x.id}" title="连点两下删除">删</button></div>`).join('')}
      <div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn ghost" data-act="modal-close">关闭</button><button class="btn" data-act="ap-combo-rename">保存名字</button></div>`);
  },
  'ap-combo-rename': async () => {
    for (const el of document.querySelectorAll('[data-cb]')) {
      const c = apComboOf(el.dataset.cb);
      if (c && el.value.trim() && el.value.trim() !== c.name) await api('/api/apps', {act: 'save_combo', id: c.id, name: el.value.trim(), ids: c.apps});
    }
    modal(''); AP.inited = false; await apLoad(); load(false); toast('改好了');
  },
  'ap-combo-def': async el => { await api('/api/apps', {act: 'default_combo', id: el.dataset.id}); await apLoad(); H['ap-combo-manage'](); },
  'ap-combo-del': async el => {
    if (!el.dataset.sure) { el.dataset.sure = '1'; el.textContent = '确定?'; setTimeout(() => { if (el.isConnected) { delete el.dataset.sure; el.textContent = '删'; } }, 2500); return; }
    await api('/api/apps', {act: 'del_combo', id: el.dataset.id}); if (AP.combo === el.dataset.id) AP.combo = ''; await apLoad(); H['ap-combo-manage'](); load(false);
  },
  'ap-add': () => apEditModal(null),
  'ap-edit': el => apEditModal(AP.conf.apps.find(a => a.id === el.dataset.id)),
  'ap-pick': async () => {
    const r = await act(() => api('/api/apps', {act: 'pick'}));
    if (r && r.path) { $('#apPath').value = r.path; if (!$('#apName').value.trim()) $('#apName').value = r.path.split(/[\\/]/).pop().replace(/\.exe$/i, ''); }
  },
  'ap-save': async el => {
    const g = $('#apGroup').value === '__new' ? $('#apGroupNew').value.trim() : $('#apGroup').value;
    const app = {id: el.dataset.id || null, name: $('#apName').value.trim(), path: $('#apPath').value.trim(), group: g || '其他'};
    if (await act(() => api('/api/apps', {act: 'save_app', app}), '存好了')) { modal(''); if (!app.id) AP.inited = false; await apLoad(); load(false); }
  },
  'ap-del': async el => {
    if (!el.dataset.sure) { el.dataset.sure = '1'; el.textContent = '删?'; el.style.color = 'var(--coral-d)'; setTimeout(() => { if (el.isConnected) { delete el.dataset.sure; el.textContent = '✕'; el.style.color = ''; } }, 2500); return; }
    if (await act(() => api('/api/apps', {act: 'del_app', id: el.dataset.id}), '删掉了')) { AP.sel.delete(el.dataset.id); load(false); }
  },
  'ap-close': async () => {
    const ids = [...document.querySelectorAll('[data-close]')].filter(x => x.checked).map(x => x.dataset.close);
    modal('');
    if (!ids.length) return;
    const r = await act(() => api('/api/apps', {act: 'close', ids}));
    if (r) toast(r.msg);
  },
  'who': el => { if (S.page === 'live') lvOpenWho(el.dataset.oid); },
  'who-close': () => { LV.drawer = null; $('#lvDrawer')?.classList.remove('open'); },
  'who-note': async el => {
    const text = $('#whoNote').value.trim(); if (!text) return;
    if (await act(() => api('/api/live/person_note', {open_id: el.dataset.oid, text}), '记下了')) { $('#whoNote').value = ''; lvOpenWho(el.dataset.oid); }
  },
  'who-profile': el => { S.viewerSel = el.dataset.oid; go('viewers'); },
  'lv-bottom': () => { const f = $('#lvFeed'); f.scrollTop = f.scrollHeight; LV.unseen = 0; $('#lvNew').style.display = 'none'; },
  'thank': async el => { await act(() => api('/api/thank', {card: +el.dataset.card, idx: +el.dataset.idx})); relive(); },
  'unthank': async el => { await act(() => api('/api/thank', {card: +el.dataset.card, undo: true})); relive(); },
  'reroll': async el => { await act(() => api('/api/reroll', {card: +el.dataset.card})); relive(); },
  'topic-use': async el => { await act(() => api('/api/topic', {topic: el.dataset.t}), '记下了，以后不会再提示这个话题'); relive(); },
  'topic-undo': async el => { await act(() => api('/api/topic', {topic: el.dataset.t, undo: true})); relive(); },
  'topic-next': async () => { await act(() => api('/api/topic', {next: true})); relive(); },
  'ask-done': async el => { await act(() => api('/api/ask/done', {id: +el.dataset.id})); relive(); },
  'ask-undo': async el => { await act(() => api('/api/ask/done', {id: +el.dataset.id, undo: true})); load(false); },
  't': async el => {
    const name = $('#tName')?.value || '测试客人', amount = $('#tAmt')?.value || '0';
    S.tName = name; S.tAmt = amount;
    const k = el.dataset.t;
    const body = {name, amount};
    if (k === 'gift') body.type = 'gift';
    else if (k.startsWith('blind')) Object.assign(body, {type: 'blind', num: +k.slice(5), amount: 1.5});
    else if (/^g\d$/.test(k)) Object.assign(body, {type: 'guard', level: +k[1]});
    else if (k === 'danmaku') Object.assign(body, {type: 'danmaku', message: $('#tDm').value});
    else body.type = k;
    await act(() => api('/api/test', body)); relive();
  },
  'story-new': async () => { await act(() => api('/api/story', {action: 'new'}), '在写了，大约半分钟'); poll(); load(false); },
  'story-enter': async () => { await act(() => api('/api/story', {action: 'seen'})); S.skipWelcome = true; go('today'); },
  'story-edit': () => { S.editing = true; load(false); },
  'story-cancel': () => { S.editing = false; load(false); },
  'story-save': async el => { await act(() => api('/api/story', {action: 'save', id: +el.dataset.id, title: $('#stTitle').value, body: $('#stBody').value}), '保存了'); S.editing = false; load(false); },
  'story-fb': el => modal(`<div class="h2">哪里不对？</div><div class="small dim" style="margin:6px 0 10px">写一句就行，比如“大将不会这么说话”“日本没有这种习俗”。以后写故事会避开。</div>
      <textarea class="input" id="fbText" rows="3"></textarea><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn plain" data-act="modal-close">取消</button><button class="btn" data-act="fb-save" data-id="${el.dataset.id}">记下</button></div>`),
  'fb-save': async el => { await act(() => api('/api/story', {action: 'feedback', id: +el.dataset.id, text: $('#fbText').value}), '记下了'); modal(''); load(false); },
  'lore': async el => { await act(() => api('/api/story', {action: 'lore', id: +el.dataset.id, status: el.dataset.s})); load(false); },
  'lore-add': async () => { await act(() => api('/api/story', {action: 'lore_add', text: $('#loreIn').value}), '加上了'); load(false); },
  'story-tab': el => { S.storyTab = el.dataset.k; load(false); },
  'persona-save': async () => { await act(() => api('/api/persona', {text: $('#persona').value}), '人设档案已保存'); },
  'trend-done': async el => { await act(() => api('/api/trends/done', {day: S.trendDay, idx: +el.dataset.i, undo: !!el.dataset.undo}), el.dataset.undo ? '' : '记下了，补完了'); load(false); },
  'trends-run': async () => { await act(() => api('/api/trends/run', {}), '开始搜了，大约 1～2 分钟'); poll(); },
  'note-add': async () => { const t = $('#noteIn').value.trim(); if (!t) return; await act(() => api('/api/note', {text: t}), '记下了'); load(false); },
  'note-done': async el => { await act(() => api('/api/note', {done: +el.dataset.id})); load(false); },
  'unthanked-done': async el => { await act(() => api('/api/note', {unthanked: +el.dataset.id})); load(false); },
  'recs': async () => { S.recs = await api('/api/recordings'); load(false); },
  'big-start': async el => { const v = $('#recSel')?.value; if (!v) return; await act(() => api('/api/review/' + el.dataset.sid, {action: 'big', video: v}), '开始了，可以最小化窗口'); poll(); },
  'quick-redo': async el => { await act(() => api('/api/review/' + el.dataset.sid, {action: 'quick'}), '重新生成中'); poll(); },
  'review-del': async el => { if (!confirm('删除这一场的复盘？（直播数据和切片文件不会删）')) return; await act(() => api('/api/review/' + el.dataset.sid, {action: 'delete'})); S.arg = ''; go('review'); },
  'plan-done': async el => { await act(() => api('/api/review/' + el.dataset.sid, {action: 'plan_done', id: +el.dataset.id})); load(false); },
  'three-edit': () => { S.editing = 'three'; load(false); },
  'three-cancel': () => { S.editing = false; load(false); },
  'three-save': async el => { const v = {good: $('#th_good').value, bad: $('#th_bad').value, next: $('#th_next').value}; await act(() => api('/api/review/' + el.dataset.sid, {action: 'edit', field: el.dataset.f, value: v}), '保存了'); S.editing = false; load(false); },
  'open': async el => { await act(() => api('/api/open', {p: el.dataset.p.match(/^[A-Za-z]:|^\//) ? el.dataset.p : (S.base || '') + el.dataset.p, select: !!el.dataset.select})); },
  'preview': el => { const box = $('#pv' + el.dataset.i); box.innerHTML = box.innerHTML ? '' : `<video controls autoplay src="/media?p=${encodeURIComponent(el.dataset.p)}"></video>`; },
  'cal-m': el => { const [y, m] = S.calM.split('-').map(Number); const d = new Date(y, m - 1 + +el.dataset.d, 1); S.calM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; S.calSel = ''; load(false); },
  'cal-sel': el => { S.calSel = el.dataset.date; load(false); },
  'cal-story': async el => { const all = await api('/api/stories'); const s = all.stories.find(x => x.day === el.dataset.date); if (s) go('story/' + s.id); },
  'viewer': el => { S.viewerSel = el.dataset.id; load(false); },
  'v-filter': el => { S.viewerF = el.dataset.k; load(false); },
  'v-save': async el => { const k = el.dataset.k; const v = k === 'call' ? $('#vCall').value : $('#vBday').value; await act(() => api('/api/viewer/' + encodeURIComponent(S.viewerSel), {[k]: v}), '保存了'); load(false); },
  'v-noname': async el => { await act(() => api('/api/viewer/' + encodeURIComponent(S.viewerSel), {no_name: el.dataset.v === '1'})); load(false); },
  'v-age': async el => { await act(() => api('/api/viewer/' + encodeURIComponent(S.viewerSel), {age: el.dataset.v})); load(false); },
  'v-ask': async () => { const t = $('#vAsk').value.trim(); if (!t) return; await act(() => api('/api/viewer/' + encodeURIComponent(S.viewerSel), {ask: t}), '加上了，他下次进店会提醒你'); load(false); },
  'ask-del': async el => { await act(() => api('/api/viewer/' + encodeURIComponent(S.viewerSel), {ask_delete: +el.dataset.id})); load(false); },
  'v-feat-del': async el => { await act(() => api('/api/viewer/' + encodeURIComponent(S.viewerSel), {feature_delete: el.dataset.t})); load(false); },
  'v-del': async () => { if (!confirm('删除这位客人的所有记录？')) return; await act(() => api('/api/viewer/' + encodeURIComponent(S.viewerSel) + '/delete', {})); S.viewerSel = ''; load(false); },
  'm-tab': el => { S.menuTab = el.dataset.k; load(false); },
  'm-new': () => itemModal(null),
  'm-edit': el => itemModal(S.data.menu.items.find(x => x.name === el.dataset.n)),
  'm-save': async el => {
    const g = k => $('#fi_' + k).value.trim();
    const data = {name: g('name'), jp: g('jp'), tier: g('tier'), cat: g('cat'), origin: g('origin'), unit: g('unit'), recipe: g('recipe'), say: g('say'), status: '上架'};
    if (await act(() => api('/api/menu', {action: 'item', data, old: el.dataset.old || null}), '保存了')) { modal(''); load(false); }
  },
  'm-status': async el => { await act(() => api('/api/menu', {action: 'status', name: el.dataset.n, status: el.dataset.s}), el.dataset.s === '下架' ? '已下架（在“下架区”能恢复）' : '已恢复'); load(false); },
  'm-purge': async el => { if (!confirm('彻底删除「' + el.dataset.n + '」？')) return; await act(() => api('/api/menu', {action: 'purge', name: el.dataset.n})); load(false); },
  'row-del': el => el.closest('.row').remove(),
  'blind-add': () => $('#blindRows').insertAdjacentHTML('beforeend', blindRow({name: '', recipe: '', say: '', kind: '好喝'})),
  'tier-add': () => $('#tierRows').insertAdjacentHTML('beforeend', tierRow({name: '', min: '', combo: ''})),
  'blind-save': async () => { const v = [...document.querySelectorAll('.blind-row')].map(r => Object.fromEntries([...r.querySelectorAll('[data-f]')].map(i => [i.dataset.f, i.value.trim()]))); await act(() => api('/api/menu', {action: 'section', sec: 'blind', value: v}), '盲盒已保存'); load(false); },
  'tiers-save': async () => { const v = [...document.querySelectorAll('.tier-row')].map(r => Object.fromEntries([...r.querySelectorAll('[data-f]')].map(i => [i.dataset.f, i.value.trim()]))); await act(() => api('/api/menu', {action: 'section', sec: 'tiers', value: v}), '档位已保存'); load(false); },
  'jars-save': async () => { const v = {}; ['舰长', '提督', '总督'].forEach(lv => v[lv] = {name: $(`#jar_${lv}_name`).value, box: $(`#jar_${lv}_box`).value, uses: $(`#jar_${lv}_uses`).value}); await act(() => api('/api/menu', {action: 'section', sec: 'jars', value: v}), '存罐已保存'); load(false); },
  'lines-save': async () => { const v = {}; document.querySelectorAll('[data-line]').forEach(t => v[t.dataset.line] = t.value); await act(() => api('/api/menu', {action: 'section', sec: 'lines', value: v}), '台词已保存'); load(false); },
  'topics-gen': async () => { await act(() => api('/api/topic', {generate: true, n: 3}), '在想新话题了'); poll(); setTimeout(() => load(false), 800); },
  'topic-del': async el => { if (!confirm('从话题库删掉「' + el.dataset.t + '」？')) return; await act(() => api('/api/topic', {remove: el.dataset.t})); load(false); },
  'topic-add': async () => { const t = $('#topicAdd').value.trim(); if (!t) return; await act(() => api('/api/menu', {action: 'section', sec: 'topics', value: [...S.data.menu.topics, t]}), '加上了'); load(false); },
  'try': async el => {
    const k = el.dataset.k; S.tryAmt = $('#tryAmt').value;
    const body = {action: 'try', amount: S.tryAmt};
    if (k.startsWith('blind')) Object.assign(body, {kind: 'blind', num: +k.slice(5), amount: 1.5});
    else if (k !== 'gift') Object.assign(body, {kind: k, level: 3});
    const r = await act(() => api('/api/menu', body));
    if (r) { S.tryOut = `<div class="small dim">${esc(r.tier)}</div>` + r.options.map(o => `<div class="gcard" style="margin-top:6px"><b>${esc(o.label)}</b>${o.say ? `<div class="tiny dim">${esc(o.say)}</div>` : ''}<div class="line">${esc(o.line)}</div></div>`).join(''); $('#tryOut').innerHTML = S.tryOut; }
  },
  'settings-save': async () => {
    const items = [...document.querySelectorAll('.set')].map(i => ({sec: i.dataset.sec, key: i.dataset.key, value: i.value}));
    if (await act(() => api('/api/settings', {items}), '设置已保存')) load(false);
  },
};
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); S.editing = false; go(g.dataset.go); return; }
  const a = e.target.closest('[data-act]');
  if (a && H[a.dataset.act]) { if (a.tagName === 'A') e.preventDefault(); H[a.dataset.act](a, e); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing) return;
  const id = e.target.id;
  const map = {noteIn: 'note-add', vAsk: 'v-ask', loreIn: 'lore-add', tDm: 't', topicAdd: 'topic-add'};
  if (map[id]) { e.preventDefault(); const fake = id === 'tDm' ? {dataset: {t: 'danmaku'}} : {dataset: {}}; H[map[id]](fake); }
  if (id === 'vCall') H['v-save']({dataset: {k: 'call'}});
  if (id === 'whoNote') { e.preventDefault(); const b = document.querySelector('[data-act="who-note"]'); if (b) H['who-note'](b); }
  if (id === 'cbName') { e.preventDefault(); H['ap-combo-save'](); }
  if (id === 'memoIn' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); H['memo-add'](); }
  if (['lgAmt', 'lgNote', 'lgManual'].includes(id)) { e.preventDefault(); const b = $('#lgSave'); if (b && !b.disabled) H['lg-save'](b); }
  if (id === 'memoQ') { S.memoQ = e.target.value; load(false); }
  if (id.startsWith('prepAdd_')) { e.preventDefault(); H['prep-add']({dataset: {kind: id.slice(8)}}); }
});

(async () => {
  try { const st = await api('/api/settings'); S.base = st.base.replace(/[\\/]?$/, st.base.includes('\\') ? '\\' : '/'); } catch (e) {}
  try { S.home = await api('/api/home'); const v = await api('/api/version'); S.v = v.v; S.live = v.live; S.jobs = v.jobs || {}; } catch (e) {}
  route();
})();

/* ============================== 直播间展示图片 / 本场榜（OBS 浏览器源） ============================== */
const OV = {};
async function ovUpload(files) {
  const imgs = [...files].filter(f => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name));
  if (!imgs.length) return toast('拖进来的不是图片', true);
  const fd = new FormData(); fd.append('file', imgs[0], imgs[0].name || '粘贴的图片.png');
  try {
    const j = await (await fetch('/api/ov/upload', {method: 'POST', body: fd})).json();
    if (!j.ok) throw new Error(j.error);
    toast('已经显示在直播画面上'); ovMount();
  } catch (e) { toast('没显示成功：' + e.message, true); }
}
async function ovMount() {
  const box = $('#ovBox'); if (!box) return;
  let d;
  try { d = await api('/api/ov/list'); } catch (e) { return; }
  OV.d = d;
  const c = d.show_cfg, s = d.show, rc = d.rank_cfg;
  const posBtns = (cur, key, list) => list.map(([k, n]) => `<span class="chip ${cur === k ? 'on' : ''}" data-act="ov-cfg" data-k="${key}" data-v="${k}" style="cursor:pointer">${n}</span>`).join('');
  box.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">直播间展示图片</div>
      ${s.visible ? '<button class="btn sm coral" data-act="ov-hide">收起</button>' : '<span class="tiny dim">现在没在展示</span>'}</div>
    <label class="drop" id="ovDrop" style="display:block;cursor:pointer;margin-top:10px">把图片拖到这里（微信里的图也行），或者复制图片后在这页按 Ctrl+V<input type="file" accept="image/*" id="ovFile" style="display:none"></label>
    ${d.files.length ? `<div class="tplstrip">${d.files.slice(0, 12).map(f => `<div class="tplthumb ${s.visible && s.name === f ? 'on' : ''}" data-act="ov-show" data-name="${esc(f)}" title="点一下再展示">
      <img src="/api/ov/img?name=${encodeURIComponent(f)}" loading="lazy"><button class="tpldel" data-act="ov-del" data-name="${esc(f)}" title="删掉">✕</button></div>`).join('')}</div>` : ''}
    <div class="row wrap" style="gap:6px;margin-top:12px"><span class="small dim">位置</span>${posBtns(c.pos, 'pos', [['lt', '左上'], ['rt', '右上'], ['lb', '左下'], ['rb', '右下'], ['c', '中间']])}</div>
    <div class="row wrap" style="gap:10px;margin-top:8px"><span class="small dim">大小</span><input type="range" min="12" max="70" value="${c.size}" data-ovsize style="width:130px"><span class="small" id="ovSizeV">${c.size}%</span>
      <label class="small row" style="gap:4px"><input type="checkbox" data-ovframe ${c.frame ? 'checked' : ''}>白边相框</label>
      <select class="input" data-ovauto style="width:auto;padding:3px 8px">${[[0, '不自动收起'], [10, '10 秒后收起'], [20, '20 秒后收起'], [30, '30 秒后收起'], [60, '1 分钟后收起']].map(([v, n]) => `<option value="${v}" ${+c.auto === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>`;
  const dz = $('#ovDrop');
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('on'); }));
  dz.addEventListener('dragleave', () => dz.classList.remove('on'));
  dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('on'); ovUpload(e.dataTransfer.files); });
  $('#ovFile').addEventListener('change', e => ovUpload(e.target.files));
  const urls = $('#ovUrls');
  if (urls) {
    const base = `http://127.0.0.1:${d.port}`;
    urls.innerHTML = `<div class="card"><div class="label">OBS 浏览器源</div>
      <div class="small dim" style="margin-bottom:10px">在 OBS 的「来源」里点 ＋ → 浏览器，把下面的地址贴进「URL」，宽度 1920、高度 1080，其他不用改。背景是透明的，助手开着就会显示。</div>
      <div class="kv"><span>直播间展示图片</span><span class="row"><code class="small">${base}/overlay/show</code><button class="btn sm ghost" data-act="copy" data-text="${base}/overlay/show">复制</button></span></div>
      <div class="kv"><span>本场榜（这一场谁送得最多）</span><span class="row"><code class="small">${base}/overlay/rank</code><button class="btn sm ghost" data-act="copy" data-text="${base}/overlay/rank">复制</button></span></div>
      <div class="row wrap" style="gap:8px;margin-top:10px"><span class="small dim">本场榜：</span><input class="input" data-rk="title" value="${esc(rc.title)}" style="width:120px" placeholder="标题">
        <select class="input" data-rk="n" style="width:auto">${[3, 5, 8, 10].map(n => `<option value="${n}" ${+rc.n === n ? 'selected' : ''}>前 ${n} 名</option>`).join('')}</select>
        <label class="small row" style="gap:4px"><input type="checkbox" data-rk="money" ${rc.money ? 'checked' : ''}>显示金额</label>
        ${posBtns(rc.theme, 'r_theme', [['dark', '深色'], ['light', '浅色']])}${posBtns(rc.pos, 'r_pos', [['lt', '左上'], ['rt', '右上'], ['lb', '左下'], ['rb', '右下']])}</div>
      <div class="tiny dim" style="margin-top:6px">还没人送礼的时候本场榜不显示。测试模式送的测试礼物也会上榜，方便你在 OBS 里看效果。</div></div>`;
  }
}
const ovSet = (kind, cfg) => api('/api/ov', {act: kind, cfg}).then(ovMount).catch(() => {});
Object.assign(H, {
  'ov-hide': async () => { await api('/api/ov', {act: 'hide'}); ovMount(); },
  'ov-show': async (el, e) => { if (e && e.target.closest('.tpldel')) return; await api('/api/ov', {act: 'show', name: el.dataset.name}); toast('已经显示在直播画面上'); ovMount(); },
  'ov-del': async el => { await api('/api/ov', {act: 'delete', name: el.dataset.name}); ovMount(); },
  'ov-cfg': el => {
    const k = el.dataset.k, v = el.dataset.v;
    if (k.startsWith('r_')) ovSet('rank_cfg', {[k.slice(2)]: v}); else ovSet('show_cfg', {[k]: v});
  },
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.ovsize !== undefined) ovSet('show_cfg', {size: +t.value});
  if (t.dataset.ovframe !== undefined) ovSet('show_cfg', {frame: t.checked});
  if (t.dataset.ovauto !== undefined) ovSet('show_cfg', {auto: +t.value});
  if (t.dataset.rk) ovSet('rank_cfg', {[t.dataset.rk]: t.type === 'checkbox' ? t.checked : t.dataset.rk === 'n' ? +t.value : t.value});
});
document.addEventListener('input', e => { if (e.target.dataset.ovsize !== undefined && $('#ovSizeV')) $('#ovSizeV').textContent = e.target.value + '%'; });
document.addEventListener('paste', e => {  // 开播页：复制了图片，按 Ctrl+V 就展示
  if (S.page !== 'live' || !$('#ovBox')) return;
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); ovUpload(files); }
});
