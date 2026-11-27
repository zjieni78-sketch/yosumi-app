/* 夜栖 · 手机版：手机专用的「设置」页 */
(() => {
const ago = t => { if (!t) return '还没有'; const s = (Date.now() - t) / 1000; return s < 90 ? '刚刚' : s < 3600 ? Math.round(s / 60) + ' 分钟前' : s < 86400 ? Math.round(s / 3600) + ' 小时前' : Math.round(s / 86400) + ' 天前'; };
PAGES.settings = async () => {
  const Y = window.Y, pc = Y.pcSynced() * 1000, sess = JSON.parse(localStorage.getItem('ys_sess') || '{}');
  return `<div class="page-h"><div class="big-title">Settings</div></div>
    <div class="col">
      <div class="card sky"><div class="h2" style="margin-bottom:8px">云同步</div>
        <div class="kv small"><span>手机上次同步</span><span>${Y.SYNC.state || ago(Y.SYNC.at)}</span></div>
        <div class="kv small"><span>电脑上次同步</span><span>${ago(pc)}</span></div>
        <div class="kv small"><span>还没被电脑处理的修改</span><span>${Y.pending()} 个</span></div>
        ${Y.SYNC.err ? `<div class="small" style="color:#b0553f;margin-top:6px">${esc(Y.SYNC.err)}</div>` : ''}
        <div class="tiny dim" style="margin-top:8px">手机上的修改会马上存到云上；电脑开着（或下次打开）时会自动照做。电脑关着时，今天的故事和热点由手机来写。</div>
        <div class="row" style="margin-top:12px"><button class="btn sm" data-act="p-sync">现在同步</button></div></div>
      <div class="card"><div class="h2" style="margin-bottom:8px">账号</div>
        <div class="kv small"><span>邮箱</span><span>${esc(sess.email || '')}</span></div>
        <div class="kv small"><span>DeepSeek 密钥</span><span>${(Y.M.cfg.ai || {}).key ? '已从电脑同步' : '还没有（在电脑上填）'}</span></div>
        <div class="row wrap" style="margin-top:12px"><button class="btn sm ghost" data-act="p-reset">重新下载全部数据</button><button class="btn sm plain" data-act="p-logout">退出登录</button></div></div>
      <div class="card"><div class="small dim">其他设置（B站、营业日、悬浮面板……）请在电脑上改。</div></div>
    </div>`;
};
Object.assign(H, {
  'p-sync': async () => { toast('正在同步……'); const ok = await window.Y.sync(); toast(ok ? '同步好了' : '同步失败：' + window.Y.SYNC.err, !ok); load(false); },
  'p-reset': async () => { if (confirm('清掉手机上的数据，从云上重新下载？（还没传上去的修改会保留）')) await window.Y.reset(); },
  'p-logout': () => { if (confirm('退出登录？')) window.Y.logout(); },
});
})();
