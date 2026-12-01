// 홈
(function (App) {
  const { t, esc, svg, todayStr, fmt } = App;

  /* ---------- 위젯 배치 (끌어서 위치 바꾸기) ---------- */
  const ui = App.ui;
  ui.homeArrange = false;
  const DEF_LAYOUT = [['tasks', 'memo', 'diary'], ['dday', 'focus', 'calendar']];
  function layout() {
    const saved = App.D.settings.homeLayout;
    const cols = Array.isArray(saved) && saved.length === 2 ? saved.map((c) => [...c]) : DEF_LAYOUT.map((c) => [...c]);
    // 새로 생긴 위젯은 원래 자리에 붙이기
    DEF_LAYOUT.forEach((c, ci) => c.forEach((k) => { if (!cols[0].includes(k) && !cols[1].includes(k)) cols[ci].push(k); }));
    return cols;
  }
  const wrap = (k, html) => html.replace(/^<div class="card/, `<div data-widget="${k}" class="card`);
  let wd = null;
  document.addEventListener('pointerdown', (ev) => {
    if (!ui.homeArrange || App.ui.view !== 'home' || ev.button > 0) return;
    const card = ev.target.closest && ev.target.closest('#homeGrid [data-widget]');
    if (!card) return;
    ev.preventDefault();
    const r = card.getBoundingClientRect();
    const ph = document.createElement('div');
    ph.className = 'widget-ph'; ph.style.height = r.height + 'px';
    card.parentElement.insertBefore(ph, card);
    card.classList.add('widget-lift');
    card.style.width = r.width + 'px'; card.style.left = r.left + 'px'; card.style.top = r.top + 'px';
    wd = { card, ph, dx: ev.clientX - r.left, dy: ev.clientY - r.top };
  });
  document.addEventListener('pointermove', (ev) => {
    if (!wd) return;
    ev.preventDefault();
    wd.card.style.left = ev.clientX - wd.dx + 'px'; wd.card.style.top = ev.clientY - wd.dy + 'px';
    const stacks = [...document.querySelectorAll('#homeGrid .stack')];
    let col = stacks.find((st) => { const r = st.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right; });
    if (!col) col = stacks.reduce((best, st) => { const r = st.getBoundingClientRect(); const d = Math.abs(ev.clientX - (r.left + r.width / 2)); return !best || d < best.d ? { st, d } : best; }, null).st;
    const others = [...col.querySelectorAll(':scope > [data-widget]:not(.widget-lift)')];
    const before = others.find((c) => { const r = c.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
    if (before) { if (wd.ph.nextSibling !== before) col.insertBefore(wd.ph, before); } else if (col.lastElementChild !== wd.ph) col.appendChild(wd.ph);
  }, { passive: false });
  const wEnd = () => {
    if (!wd) return;
    const { card, ph } = wd; wd = null;
    ph.parentElement.insertBefore(card, ph); ph.remove();
    card.classList.remove('widget-lift'); card.style.cssText = '';
    const cols = [...document.querySelectorAll('#homeGrid .stack')].map((st) => [...st.querySelectorAll(':scope > [data-widget]')].map((c) => c.dataset.widget));
    // 지금 꺼져 있어서 안 보이는 위젯도 원래 순서 자리 지키기
    const old = layout();
    old.forEach((c, ci) => c.forEach((k) => { if (!cols[0].includes(k) && !cols[1].includes(k)) cols[ci].push(k); }));
    App.silent((d) => { d.settings.homeLayout = cols; });
  };
  document.addEventListener('pointerup', wEnd);
  document.addEventListener('pointercancel', wEnd);
  App.A['home-arrange'] = () => { ui.homeArrange = !ui.homeArrange; if (!ui.homeArrange) App.toast(t('c.saved')); App.renderMain(); };
  App.onLeave = App.onLeave || {};
  App.onLeave.home = () => { ui.homeArrange = false; };

  App.VIEWS.home = function () {
    const D = App.D;
    const on = App.on;
    const td = todayStr();
    const h = new Date().getHours();
    const g = h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : h < 22 ? 'evening' : 'night';
    const name = D.profile.name;
    const now = new Date();

    const cards = {}; // 위젯 key → html

    if (on('tasks')) {
      const todos = App.todayTodos();
      const routines = App.todayRoutines();
      const total = todos.length + routines.length;
      const done = todos.filter((x) => x.done).length + routines.filter((r) => r.done[td]).length;
      cards.tasks = (`<div class="card">
        <div class="card-head"><h3>${t('home.today')}</h3><span class="row gap-xs">${todos.some((x) => !x.done) ? `<button class="link-btn small" data-act="todo-later-all" title="${t('task.laterAll')}">${t('task.laterShort')}</button>` : ''}${total ? `<span class="muted small">${t('home.progress', { done, total })}</span>` : ''}</span></div>
        ${total ? `<div class="progress"><i style="width:${Math.round((done / total) * 100)}%"></i></div>` : ''}
        ${todos.length ? `<ul class="item-list">${todos.map(App.todoItem).join('')}</ul>` : ''}
        <input class="input quick" data-enter="todo-add-today" data-keep="home-todo" placeholder="${esc(t('task.todoPh'))}">
        ${routines.length ? `<div class="sub-head">${t('home.todayRoutines')}</div><ul class="item-list">${routines.map(App.routineCheck).join('')}</ul>` : ''}
      </div>`);
    }
    if (on('memo')) {
      const memos = [...D.memos].sort((a, b) => (b.pinned - a.pinned) || (b.createdAt || b.updatedAt || '').localeCompare(a.createdAt || a.updatedAt || '')).slice(0, 4);
      const preview = (m) => m.kind === 'check' ? `☑ ${esc((m.items || []).map((i) => i.text).join(', '))}` : esc((m.title ? m.title + ' ' : '') + m.body);
      cards.memo = (`<div class="card">
        <div class="card-head"><h3>${t('nav.memo')}</h3><button class="link-btn" data-act="nav" data-view="memo">${t('c.more')}</button></div>
        <textarea class="input quick home-capture" rows="1" data-enter="memo-add-home" data-keep="home-memo" placeholder="${esc(t('memo.capturePh'))}"></textarea>
        ${memos.length ? `<ul class="memo-mini">${memos.map((m) => `<li>${m.pinned ? '<span class="pin-dot" aria-hidden="true"></span>' : ''}<span class="mm-text">${preview(m)}</span>${App.dueBadge(m)}</li>`).join('')}</ul>` : ''}
      </div>`);
    }
    if (on('diary')) {
      const lastDiary = [...D.diary].sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];
      const peek = lastDiary ? (lastDiary.title || (lastDiary.items || []).filter((i) => i.type === 'text').map((i) => i.text).join(' ') || lastDiary.body || '') : '';
      cards.diary = (`<div class="card">
        <div class="card-head"><h3>${t('home.recentDiary')}</h3><button class="link-btn" data-act="diary-new" data-date="${td}">${t('diary.new')}</button></div>
        ${lastDiary ? `<button class="diary-peek" data-act="diary-open" data-id="${lastDiary.id}">
            <span class="muted small">${fmt(lastDiary.date, { month: 'long', day: 'numeric', weekday: 'short' })} ${esc(lastDiary.mood || '')} ${esc(lastDiary.weather || '')}</span>
            <span class="clamp-3">${esc(peek)}</span></button>` : `<p class="empty">${t('home.noDiary')}</p>`}
      </div>`);
    }

    if (on('dday') && !D.settings.themeOff) {
      const ddays = App.sortedDdays().filter(({ x }) => x.pinned);
      if (ddays.length) cards.dday = (`<div class="card">
        <div class="card-head"><h3>${t('nav.dday')}</h3><button class="link-btn" data-act="nav" data-view="dday">${t('c.more')}</button></div>
        <div class="dday-home">${ddays.map(({ x, info }) => `
          <button type="button" class="dh-card sz-${x.img || x.size !== 'fit' ? (x.size || 'm') : 'm'} ${x.img ? 'has-img' : ''}" style="--c:${App.safeColor(x.color)}" data-act="nav" data-view="dday">
            ${x.img ? `<img data-asset="${esc(x.img)}" alt="">` : ''}
            <span class="dh-title">${esc(x.title)}</span><b>${esc(info.label)}</b>
          </button>`).join('')}</div>
      </div>`);
    }
    if (on('focus')) {
      const focus = App.focusToday();
      cards.focus = (`<div class="card focus-mini">
        <div class="card-head"><h3>${t('nav.focus')}</h3><span class="muted small">${t('focus.todayShort', { n: focus.sessions, m: focus.minutes })}</span></div>
        <button class="btn primary block" data-act="home-pomo">${svg('play')}${t('focus.startPomo')}</button>
      </div>`);
    }
    if (on('calendar')) {
      const upcoming = D.events.filter((e) => (e.end && e.end > e.date ? e.end : e.date) >= td).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
      cards.calendar = (`<div class="card">
        <div class="card-head"><h3>${fmt(td, { year: 'numeric', month: 'long' })}</h3></div>
        ${App.miniCal(now.getFullYear(), now.getMonth())}
        ${upcoming.length ? `<ul class="up-list">${upcoming.map((e) => `<li><span class="when">${App.evRange(e) ? App.evRange(e) : e.date === td ? t('c.today') : fmt(e.date, { month: 'short', day: 'numeric' })}</span><span class="dot" style="background:${App.eventColor(e)}"></span><span>${esc(e.title)}</span></li>`).join('')}</ul>` : ''}
      </div>`);
    }

    return `
    <section class="view home">
      ${App.homeStickerBar && !D.settings.themeOff ? App.homeStickerBar() : ''}
      <div class="home-body">
      <header class="hello">
        <p class="muted">${fmt(td, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</p>
        ${ui.homeArrange ? `<span class="row gap-xs"><span class="muted small">${t('home.arrangeHint')}</span><button class="btn small primary" data-act="home-arrange">${t('home.arrangeDone')}</button></span>`
          : `<button class="link-btn small home-arrange-btn" data-act="home-arrange">${svg('grid')}${t('home.arrange')}</button>`}
      </header>
      <div class="home-grid ${ui.homeArrange ? 'arranging' : ''}" id="homeGrid">
        ${layout().map((col, ci) => `<div class="stack" data-col="${ci}">${col.filter((k) => cards[k]).map((k) => wrap(k, cards[k])).join('')}</div>`).join('')}
      </div>
      ${App.homeStickerLayer && !D.settings.themeOff ? App.homeStickerLayer() : ''}
      </div>
    </section>`;
  };

  App.after.home = function () { const l = App.$('#homeStk'); if (l) App.hydrateAssets(l); };

  App.A['home-pomo'] = () => {
    App.focusState.tab = 'pomo';
    App.go('focus');
    if (!App.focusState.pomo.running) App.A['focus-toggle']();
  };
  App.K['memo-add-home'] = (el) => { if (App.addMemo(el.value)) App.toast(t('c.saved')); };
})(window.App);
