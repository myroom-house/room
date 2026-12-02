// 할 일 + 루틴
(function (App) {
  const { t, esc, svg, uid, todayStr, addDays, parse, nowISO, fmt } = App;

  App.todayTodos = () => {
    const td = todayStr();
    return App.D.todos
      .filter((x) => x.date === td || (x.date && x.date < td && !x.done))
      .filter((x) => { const c = (App.D.todoCats || []).find((k) => k.id === x.cat) || (App.D.todoCats || [])[0]; return !c || c.home !== false; })
      .sort((a, b) => (a.done - b.done) || (a.createdAt || '').localeCompare(b.createdAt || ''));
  };
  App.scheduled = (r, d) => r.days.includes(parse(d).getDay());
  App.todayRoutines = () => App.D.routines.filter((r) => App.scheduled(r, todayStr()));
  App.streak = function (r) {
    const td = todayStr();
    const start = (r.createdAt || td).slice(0, 10);
    let n = r.done[td] ? 1 : 0;
    let d = addDays(td, -1);
    for (let i = 0; i < 1000 && d >= start; i++, d = addDays(d, -1)) {
      if (!App.scheduled(r, d)) continue;
      if (r.done[d]) n++; else break;
    }
    return n;
  };

  // 할 일 기한 → D-day 표시
  App.todoDue = function (x) {
    if (!x.due) return '';
    const n = Math.round((parse(x.due) - parse(todayStr())) / 864e5);
    const label = n === 0 ? 'D-day' : n > 0 ? `D-${n}` : `D+${-n}`;
    const cls = x.done ? 'done' : n < 0 ? 'over' : n <= 1 ? 'soon' : '';
    return `<span class="tm-due ${cls}" title="${t('tm.dueAt', { d: fmt(x.due, { month: 'long', day: 'numeric' }) })}">${label}</span>`;
  };
  App.todoItem = function (x) {
    const td = todayStr();
    let meta = '';
    if (x.date && x.date !== td) {
      const over = x.date < td && !x.done;
      meta = `<span class="meta ${over ? 'overdue' : ''}">${over ? t('task.overdue') + ' · ' : ''}${fmt(x.date, { month: 'short', day: 'numeric' })}</span>`;
    }
    return `<li class="item ${x.done ? 'done' : ''}">
      <input type="checkbox" class="check" data-change="todo-toggle" data-id="${x.id}" ${x.done ? 'checked' : ''} aria-label="${esc(x.text)}">
      <span class="txt" data-act="todo-edit" data-id="${x.id}">${esc(x.text)}</span>${App.todoDue(x)}${meta}
      ${!x.done ? `<button class="icon-btn hover-only to-tomorrow" data-act="todo-later" data-id="${x.id}" title="${t('task.later')}" aria-label="${t('task.later')}">${svg('later')}</button>` : ''}
      <button class="icon-btn hover-only" data-act="todo-del" data-id="${x.id}" aria-label="${t('c.delete')}">${svg('x')}</button>
    </li>`;
  };
  App.routineCheck = function (r) {
    const td = todayStr();
    const s = App.streak(r);
    return `<li class="item ${r.done[td] ? 'done' : ''}">
      <input type="checkbox" class="check" data-change="routine-toggle" data-id="${r.id}" data-date="${td}" ${r.done[td] ? 'checked' : ''} aria-label="${esc(r.text)}">
      <span class="txt">${esc(r.text)}</span>
      ${s > 1 ? `<span class="meta">${t('task.streak', { n: s })}</span>` : ''}
    </li>`;
  };
  App.addTodo = function (text, date) {
    text = (text || '').trim();
    if (!text) return;
    App.update((d) => d.todos.push({ id: uid(), text, done: false, date: date || '', createdAt: nowISO(), updatedAt: nowISO() }));
  };

  const ui = App.ui;
  ui.newDays = [0, 1, 2, 3, 4, 5, 6];
  ui.taskDate = null;     // 고른 날짜
  ui.taskMonth = null;    // 왼쪽 달력에 보이는 달 'YYYY-MM'
  ui.taskAdd = null;      // 할 일 넣는 중인 카테고리 id

  /* ---------- 할 일 카테고리 ---------- */
  const TCAT_COLORS = ['#5b7cfa', '#e46b92', '#2a9d7f', '#e89a1c', '#9467d8', '#3aa6c9', '#b8860b', '#7d8594'];
  const tcats = () => {
    const d = App.D;
    if (!Array.isArray(d.todoCats) || !d.todoCats.length) {
      if (!Array.isArray(d.todoCats)) d.todoCats = [];
      if (!d.todoCats.length) { d.todoCats.push({ id: 'tc-main', name: t('tm.defaultCat'), color: TCAT_COLORS[0], updatedAt: nowISO() }); App.silent(() => {}); }
    }
    return d.todoCats;
  };
  const catOfTodo = (x) => tcats().find((c) => c.id === x.cat) || tcats()[0];
  App.todoColor = (x) => App.safeColor(catOfTodo(x).color);
  const ymd = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  function monthCells(y, m) {
    const first = new Date(y, m, 1);
    const offset = (first.getDay() - App.D.settings.weekStart + 7) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    const rows = Math.ceil((offset + days) / 7);
    const out = [];
    for (let i = 0; i < rows * 7; i++) out.push(new Date(y, m, 1 - offset + i));
    return out;
  }
  const todosOn = (date) => App.D.todos.filter((x) => x.date === date);
  const sortTodos = (a, b) => (a.done - b.done) || (a.order || 0) - (b.order || 0) || (a.createdAt || '').localeCompare(b.createdAt || '');

  function dayBadge(date) {
    const list = todosOn(date);
    if (!list.length) return '<span class="tm-badge empty"></span>';
    const left = list.filter((x) => !x.done).length;
    if (!left) return '<span class="tm-badge all">✓</span>';
    return `<span class="tm-badge">${left}</span>`;
  }

  function todoRow(x, opts = {}) {
    const c = catOfTodo(x);
    const td = todayStr();
    const late = opts.late && x.date && x.date < td;
    return `<li class="tm-item ${x.done ? 'done' : ''}" data-tid="${x.id}" style="--c:${App.safeColor(c.color)}">
      <input type="checkbox" class="tm-check" data-change="todo-toggle" data-id="${x.id}" ${x.done ? 'checked' : ''} aria-label="${esc(x.text)}">
      <span class="txt tm-txt" data-act="todo-edit" data-id="${x.id}">${esc(x.text)}</span>${App.todoDue(x)}
      ${late ? `<span class="meta overdue">${fmt(x.date, { month: 'numeric', day: 'numeric' })}</span>` : opts.late ? `<span class="meta">${t('tm.noDate')}</span>` : ''}
      <span class="tm-acts">
        ${opts.late ? `<button class="icon-btn" data-act="tm-to-day" data-id="${x.id}" title="${t('tm.toThisDay')}">${svg('today')}</button>` : ''}
        ${!x.done ? `<button class="icon-btn" data-act="tm-later" data-id="${x.id}" title="${t('task.later')}" aria-label="${t('task.later')}">${svg('later')}</button>` : ''}
        <label class="icon-btn tm-date ${x.due ? 'on' : ''}" title="${x.due ? t('tm.dueEdit') : t('tm.dueSet')}">${svg('calendar')}<input type="date" value="${esc(x.due || '')}" data-change="tm-due" data-id="${x.id}" aria-label="${t('tm.dueSet')}"></label>
        <button class="icon-btn" data-act="todo-del" data-id="${x.id}" aria-label="${t('c.delete')}">${svg('trash')}</button>
      </span>
    </li>`;
  }

  App.VIEWS.tasks = function () {
    const D = App.D;
    const td = todayStr();
    const sel = ui.taskDate || td;
    ui.taskDate = sel;
    if (!ui.taskMonth) ui.taskMonth = sel.slice(0, 7);
    const [yy, mm] = ui.taskMonth.split('-').map(Number);
    const order = App.dayOrder();
    const cats = tcats();

    const cells = monthCells(yy, mm - 1).map((dt) => {
      const s = ymd(dt);
      const other = dt.getMonth() !== mm - 1;
      const dow = dt.getDay();
      return `<button type="button" class="tm-day ${other ? 'other' : ''} ${s === sel ? 'sel' : ''} ${s === td ? 'today' : ''} ${dow === 0 ? 'sun' : dow === 6 ? 'sat' : ''}" data-act="tm-pick" data-date="${s}" data-tdate="${s}">
        ${dayBadge(s)}<span class="n">${dt.getDate()}</span></button>`;
    }).join('');

    const dayList = todosOn(sel);
    const late = sel === td ? D.todos.filter((x) => !x.done && (!x.date || x.date < td)).sort((a, b) => (a.date || '').localeCompare(b.date || '')) : [];
    const groups = cats.map((c) => {
      const items = dayList.filter((x) => catOfTodo(x).id === c.id).sort(sortTodos);
      const adding = ui.taskAdd === c.id;
      return `<section class="tm-group" data-tcat="${c.id}" style="--c:${App.safeColor(c.color)}">
        <div class="tm-cat"><button type="button" class="tm-cat-pill" data-act="tm-add" data-cat="${c.id}" title="${t('tm.addHere')}"><i></i><b>${esc(c.name)}</b><span class="tm-plus">${svg('plus')}</span></button>
          ${items.length ? `<span class="muted small">${items.filter((x) => x.done).length}/${items.length}</span>` : ''}${c.home === false ? `<span class="tm-nohome" title="${t('tm.catHomeOffTip')}">${t('tm.catHomeOff')}</span>` : ''}</div>
        <ul class="tm-list">${items.map((x) => todoRow(x)).join('')}</ul>
        ${adding ? `<div class="tm-new"><span class="tm-check ghost"></span><input class="input" id="tmNew" data-enter="tm-add-go" data-keep="tm-new" placeholder="${esc(t('tm.newPh'))}" autocomplete="off"></div>` : ''}
      </section>`;
    }).join('');

    const routines = D.routines.filter((r) => App.scheduled(r, sel));
    const future = sel > td;
    const routineHTML = `<section class="tm-group tm-routines">
        <div class="tm-cat"><button type="button" class="tm-cat-pill" data-act="tm-routine-new" title="${t('tm.routineAdd')}"><i></i><b>${t('task.routine')}</b><span class="tm-plus">${svg('plus')}</span></button>
          ${D.routines.length ? `<button class="link-btn small" data-act="tm-routines">${t('tm.routineManage')}</button>` : ''}</div>
        ${routines.length ? `<ul class="tm-list">${routines.map((r) => {
          const s = App.streak(r);
          return `<li class="tm-item ${r.done[sel] ? 'done' : ''}"><input type="checkbox" class="tm-check" data-change="routine-toggle" data-id="${r.id}" data-date="${sel}" ${r.done[sel] ? 'checked' : ''} ${future ? 'disabled' : ''} aria-label="${esc(r.text)}">
            <span class="txt">${esc(r.text)}</span>${s > 1 && sel === td ? `<span class="meta">${t('task.streak', { n: s })}</span>` : ''}</li>`;
        }).join('')}</ul>` : `<p class="muted small tm-empty">${D.routines.length ? t('tm.noRoutineToday') : t('tm.noRoutine')}</p>`}
      </section>`;

    const leftCount = dayList.filter((x) => !x.done).length;
    return `
    <section class="view tm-view">
      <header class="view-head"><h2 class="view-title">${t('nav.tasks')}</h2>
        <button class="btn small" data-act="tm-cats">${svg('edit')}${t('tm.editCats')}</button></header>
      <div class="tm-wrap">
        <div class="card tm-cal">
          <div class="tm-cal-head">
            <b>${fmt(`${ui.taskMonth}-01`, { year: 'numeric', month: 'long' })}</b>
            <span class="row gap-xs"><button class="icon-btn" data-act="tm-month" data-d="-1" aria-label="${t('c.prev')}">${svg('left')}</button><button class="btn small ghost" data-act="tm-today">${t('c.today')}</button><button class="icon-btn" data-act="tm-month" data-d="1" aria-label="${t('c.next')}">${svg('right')}</button></span>
          </div>
          <div class="tm-week">${order.map((i) => `<span class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${esc(App.wdName(i, 'narrow'))}</span>`).join('')}</div>
          <div class="tm-grid">${cells}</div>
          <p class="hint tm-hint">${t('tm.dragHint')}</p>
        </div>
        <div class="tm-day-panel">
          <div class="tm-day-head">
            <button class="icon-btn" data-act="tm-step" data-d="-1" aria-label="${t('c.prev')}">${svg('left')}</button>
            <h3>${fmt(sel, { month: 'long', day: 'numeric', weekday: 'long' })}${sel === td ? ` <span class="tm-today-tag">${t('c.today')}</span>` : ''}</h3>
            <button class="icon-btn" data-act="tm-step" data-d="1" aria-label="${t('c.next')}">${svg('right')}</button>
            ${leftCount ? `<button class="btn ghost small tm-later-all" data-act="tm-later-all">${svg('later')}${t('tm.laterAll')}</button>` : ''}
          </div>
          ${late.length ? `<section class="tm-group tm-late"><div class="tm-cat"><span class="tm-cat-pill static"><i></i><b>${t('tm.lateTitle')}</b></span><button class="link-btn small" data-act="tm-late-all">${t('tm.lateAllToday')}</button></div><ul class="tm-list">${late.map((x) => todoRow(x, { late: true })).join('')}</ul></section>` : ''}
          ${groups}
          ${routineHTML}
        </div>
      </div>
    </section>`;
  };
  App.after.tasks = () => {
    const i = App.$('#tmNew'); if (!i) return;
    i.focus();
    i.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ui.taskAdd = null; App.renderMain(); } });
  };

  function addOn(date, cat, text) {
    text = (text || '').trim();
    if (!text) return;
    App.update((d) => d.todos.push({ id: uid(), text, done: false, date, cat, createdAt: nowISO(), updatedAt: nowISO() }));
  }
  const setDate = (id, date) => App.update((d) => { const x = d.todos.find((y) => y.id === id); if (x) { x.date = date; x.updatedAt = nowISO(); } });

  /* 할 일을 왼쪽 달력 날짜로 끌어서 옮기기 */
  let tdrag = null;
  document.addEventListener('pointerdown', (ev) => {
    if (App.ui.view !== 'tasks' || ev.button > 0) return;
    const li = ev.target.closest && ev.target.closest('.tm-item[data-tid]');
    if (!li || ev.target.closest('input, button, label')) return;
    tdrag = { id: li.dataset.tid, li, sx: ev.clientX, sy: ev.clientY, ghost: null, over: null };
  });
  document.addEventListener('pointermove', (ev) => {
    if (!tdrag) return;
    if (!tdrag.ghost) {
      if (Math.abs(ev.clientX - tdrag.sx) + Math.abs(ev.clientY - tdrag.sy) < 8) return;
      const g = document.createElement('div');
      g.className = 'tm-ghost'; g.textContent = tdrag.li.querySelector('.tm-txt').textContent;
      document.body.appendChild(g); tdrag.ghost = g; document.body.classList.add('tm-dragging');
    }
    ev.preventDefault();
    tdrag.ghost.style.transform = `translate(${ev.clientX + 10}px, ${ev.clientY + 8}px)`;
    const hit = document.elementFromPoint(ev.clientX, ev.clientY);
    const c = hit && hit.closest && hit.closest('[data-tdate], [data-tcat]');
    if (tdrag.over && tdrag.over !== c) tdrag.over.classList.remove('drop');
    if (c) c.classList.add('drop');
    tdrag.over = c;
  }, { passive: false });
  const tEnd = () => {
    if (!tdrag) return;
    const d = tdrag; tdrag = null;
    if (!d.ghost) return;
    d.ghost.remove(); document.body.classList.remove('tm-dragging');
    const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
    document.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', swallow, { capture: true }), 0);
    if (!d.over) return;
    d.over.classList.remove('drop');
    if (d.over.dataset.tcat) {
      // 다른 카테고리로 옮기기 (밀린 할 일이면 이 날짜로도 같이)
      const cat = d.over.dataset.tcat;
      const c = tcats().find((x) => x.id === cat);
      const sel = ui.taskDate || todayStr();
      App.update((data) => { const x = data.todos.find((y) => y.id === d.id); if (x) { x.cat = cat; if (x.date !== sel) x.date = sel; x.updatedAt = nowISO(); } });
      App.toast(t('tm.catMoved', { c: c ? c.name : '' }));
      return;
    }
    const to = d.over.dataset.tdate;
    setDate(d.id, to);
    App.toast(t('tm.moved', { d: fmt(to, { month: 'long', day: 'numeric' }) }));
  };
  document.addEventListener('pointerup', tEnd);
  document.addEventListener('pointercancel', tEnd);

  /* 카테고리 순서 바꾸기 — 목록의 카테고리 이름이나 편집 창의 ⋮⋮ 를 끌어요 */
  let cdrag = null;
  function saveCatOrder(ids) {
    App.update((d) => { d.todoCats.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); d.todoCats.forEach((c) => { c.updatedAt = nowISO(); }); });
  }
  document.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    const grip = ev.target.closest && ev.target.closest('.tm-cat-grip');
    const pill = !grip && App.ui.view === 'tasks' && ev.target.closest && ev.target.closest('.tm-group[data-tcat] .tm-cat-pill');
    if (!grip && !pill) return;
    const item = grip ? grip.closest('.tm-cat-row') : pill.closest('.tm-group');
    if (grip) ev.preventDefault();
    cdrag = { item, box: item.parentElement, sel: grip ? '.tm-cat-row' : '.tm-group[data-tcat]', sy: ev.clientY, on: !!grip, modal: !!grip };
    if (grip) item.classList.add('cat-lift');
  });
  document.addEventListener('pointermove', (ev) => {
    if (!cdrag) return;
    if (!cdrag.on) { if (Math.abs(ev.clientY - cdrag.sy) < 8) return; cdrag.on = true; cdrag.item.classList.add('cat-lift'); document.body.classList.add('tm-dragging'); }
    ev.preventDefault();
    const sibs = [...cdrag.box.querySelectorAll(':scope > ' + cdrag.sel)];
    const me = sibs.indexOf(cdrag.item);
    for (const b of sibs) {
      if (b === cdrag.item) continue;
      const r = b.getBoundingClientRect(), mid = r.top + r.height / 2, bi = sibs.indexOf(b);
      if (bi < me && ev.clientY < mid) { cdrag.box.insertBefore(cdrag.item, b); break; }
      if (bi > me && ev.clientY > mid) { cdrag.box.insertBefore(cdrag.item, b.nextSibling); break; }
    }
  }, { passive: false });
  const cEnd = () => {
    if (!cdrag) return;
    const d = cdrag; cdrag = null;
    d.item.classList.remove('cat-lift'); document.body.classList.remove('tm-dragging');
    if (!d.on) return;
    if (!d.modal) { const sw = (e) => { e.stopPropagation(); e.preventDefault(); }; document.addEventListener('click', sw, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', sw, { capture: true }), 0); }
    const ids = [...d.box.querySelectorAll(':scope > ' + d.sel)].map((x) => x.dataset.cid || x.dataset.tcat);
    saveCatOrder(ids);
    if (d.modal) catsModal();
  };
  document.addEventListener('pointerup', cEnd);
  document.addEventListener('pointercancel', cEnd);

  /* 카테고리 편집 창 */
  function catsModal() {
    const cats = tcats();
    App.openModal(`<h3 class="modal-title">${t('tm.editCats')}</h3>
      <p class="hint" style="margin:0 0 8px">${t('tm.catOrderHint')}</p>
      <div class="tm-cat-edit" id="tmCatEdit">${cats.map((c) => `<div class="tm-cat-row" data-cid="${c.id}"><span class="tm-cat-grip" title="${t('tm.catDrag')}" aria-label="${t('tm.catDrag')}">⋮⋮</span>
        <div class="color-row">${TCAT_COLORS.map((x) => `<button type="button" class="swatch ${c.color === x ? 'on' : ''}" style="--c:${x}" data-act="tm-cat-color" data-id="${c.id}" data-v="${x}" aria-label="${x}"></button>`).join('')}</div>
        <div class="row gap-xs"><input class="input" maxlength="20" value="${esc(c.name)}" data-input="tm-cat-name" data-id="${c.id}">
        ${cats.length > 1 ? `<button class="icon-btn" data-act="tm-cat-del" data-id="${c.id}" aria-label="${t('c.delete')}">${svg('trash')}</button>` : ''}</div>
        <label class="check-line"><input type="checkbox" data-change="tm-cat-home" data-id="${c.id}" ${c.home !== false ? 'checked' : ''}> <span>${t('tm.catHome')}</span></label>
      </div>`).join('')}</div>
      <button class="btn small" data-act="tm-cat-new" style="margin-top:10px">${svg('plus')}${t('tm.newCat')}</button>
      <div class="modal-actions"><span></span><button class="btn primary" data-act="modal-close">${t('bk.done')}</button></div>`, null, 'small');
  }
  function routinesModal() {
    const order = App.dayOrder();
    App.openModal(`<h3 class="modal-title">${t('task.routine')}</h3>
      <div class="add-row"><input class="input" id="routineText" data-enter="routine-add" data-keep="routine-add" placeholder="${esc(t('task.routinePh'))}"><button class="btn primary" data-act="routine-add">${t('c.add')}</button></div>
      <div class="row gap-s" style="margin-bottom:14px"><span class="label">${t('task.daysHint')}</span>
        <div class="days">${order.map((i) => `<button type="button" class="day-tog" data-act="day-tog" data-d="${i}" aria-pressed="${ui.newDays.includes(i)}">${esc(App.wdName(i, 'narrow'))}</button>`).join('')}</div></div>
      ${App.D.routines.length ? `<ul class="tm-rt-list">${App.D.routines.map((r) => `<li><span>${esc(r.text)}</span><span class="muted small">${r.days.length === 7 ? t('task.everyday') : order.filter((i) => r.days.includes(i)).map((i) => App.wdName(i, 'narrow')).join(' ')}${App.streak(r) ? ' · ' + t('task.streak', { n: App.streak(r) }) : ''}</span><button class="icon-btn" data-act="routine-del" data-id="${r.id}" aria-label="${t('c.delete')}">${svg('trash')}</button></li>`).join('')}</ul>` : ''}
      <div class="modal-actions"><span></span><button class="btn primary" data-act="modal-close">${t('bk.done')}</button></div>`, null, 'small');
    const i = App.$('#routineText'); if (i) i.focus();
  }
  App.I = App.I || {};
  App.I['tm-cat-name'] = (el) => App.silent((d) => { const c = (d.todoCats || []).find((x) => x.id === el.dataset.id); if (c) { c.name = el.value.trim() || c.name; c.updatedAt = nowISO(); } });
  Object.assign(App.C, {
    'tm-cat-home': (el) => App.update((d) => { const c = (d.todoCats || []).find((x) => x.id === el.dataset.id); if (c) { c.home = el.checked; c.updatedAt = nowISO(); } }),
    'tm-due': (el) => {
      const v = el.value;
      App.update((d) => { const x = d.todos.find((y) => y.id === el.dataset.id); if (x) { if (v) x.due = v; else delete x.due; x.updatedAt = nowISO(); } });
      App.toast(v ? t('tm.dueDone', { d: fmt(v, { month: 'long', day: 'numeric' }) }) : t('tm.dueCleared'));
    },
    'tm-date': (el) => { if (el.value) { setDate(el.dataset.id, el.value); App.toast(t('tm.moved', { d: fmt(el.value, { month: 'long', day: 'numeric' }) })); } }
  });
  Object.assign(App.K, {
    'tm-add-go': (el) => { addOn(ui.taskDate || todayStr(), ui.taskAdd, el.value); },
  });
  Object.assign(App.A, {
    'tm-pick': (el) => { ui.taskDate = el.dataset.date; ui.taskMonth = el.dataset.date.slice(0, 7); ui.taskAdd = null; App.renderMain(); },
    'tm-month': (el) => { const [y, m] = ui.taskMonth.split('-').map(Number); const d = new Date(y, m - 1 + Number(el.dataset.d), 1); ui.taskMonth = ymd(d).slice(0, 7); App.renderMain(); },
    'tm-today': () => { ui.taskDate = todayStr(); ui.taskMonth = ui.taskDate.slice(0, 7); App.renderMain(); },
    'tm-step': (el) => { ui.taskDate = addDays(ui.taskDate || todayStr(), Number(el.dataset.d)); ui.taskMonth = ui.taskDate.slice(0, 7); ui.taskAdd = null; App.renderMain(); },
    'tm-add': (el) => { ui.taskAdd = ui.taskAdd === el.dataset.cat ? null : el.dataset.cat; App.renderMain(); },
    'tm-later': (el) => { const x = App.D.todos.find((y) => y.id === el.dataset.id); if (!x) return; setDate(x.id, addDays(x.date && x.date >= todayStr() ? x.date : todayStr(), 1)); App.toast(t('task.laterDone', { n: 1 })); },
    'tm-later-all': () => {
      const sel = ui.taskDate || todayStr();
      const ids = todosOn(sel).filter((x) => !x.done).map((x) => x.id);
      if (!ids.length) return;
      const to = addDays(sel, 1);
      App.update((d) => { d.todos.forEach((x) => { if (ids.includes(x.id)) { x.date = to; x.updatedAt = nowISO(); } }); });
      App.toast(t('task.laterDone', { n: ids.length }));
    },
    'tm-to-day': (el) => { setDate(el.dataset.id, ui.taskDate || todayStr()); },
    'tm-late-all': () => {
      const td = todayStr();
      App.update((d) => { d.todos.forEach((x) => { if (!x.done && (!x.date || x.date < td)) { x.date = td; x.updatedAt = nowISO(); } }); });
    },
    'tm-cats': catsModal,
    'tm-cat-color': (el) => { App.silent((d) => { const c = (d.todoCats || []).find((x) => x.id === el.dataset.id); if (c) { c.color = el.dataset.v; c.updatedAt = nowISO(); } }); catsModal(); },
    'tm-cat-new': () => { const n = tcats().length; App.silent((d) => { d.todoCats.push({ id: uid(), name: t('tm.catN', { n: n + 1 }), color: TCAT_COLORS[n % TCAT_COLORS.length], updatedAt: nowISO() }); }); catsModal(); const ins = App.$$('[data-input="tm-cat-name"]'); const last = ins[ins.length - 1]; if (last) { last.focus(); last.select(); } },
    'tm-cat-del': async (el) => {
      const c = tcats().find((x) => x.id === el.dataset.id); if (!c) return;
      const n = App.D.todos.filter((x) => x.cat === c.id).length;
      if (!(await App.confirmBox(t('tm.catDelConfirm', { c: c.name, n })))) { catsModal(); return; }
      App.update((d) => { d.todoCats = d.todoCats.filter((x) => x.id !== c.id); const first = d.todoCats[0]; d.todos.forEach((x) => { if (x.cat === c.id) x.cat = first ? first.id : ''; }); });
      catsModal();
    },
    'tm-routine-new': routinesModal,
    'tm-routines': routinesModal,
  });

  const findTodo = (d, id) => d.todos.find((x) => x.id === id);
  Object.assign(App.A, {
    // 내일로 미루기 (하나 / 오늘 남은 것 전부)
    'todo-later': (el) => {
      const tm = addDays(todayStr(), 1);
      App.update((d) => { const x = d.todos.find((y) => y.id === el.dataset.id); if (x) x.date = tm; });
      App.toast(t('task.laterDone', { n: 1 }));
    },
    'todo-later-all': () => {
      const tm = addDays(todayStr(), 1);
      const ids = App.todayTodos().filter((x) => !x.done).map((x) => x.id);
      if (!ids.length) return;
      App.update((d) => { d.todos.forEach((x) => { if (ids.includes(x.id)) x.date = tm; }); });
      App.toast(t('task.laterDone', { n: ids.length }));
    },
    'todo-del': (el) => App.update((d) => { d.todos = d.todos.filter((x) => x.id !== el.dataset.id); }),
    'todo-edit': (el) => {
      const id = el.dataset.id;
      const x = App.D.todos.find((y) => y.id === id);
      if (!x) return;
      const inp = document.createElement('input');
      inp.className = 'input inline-edit';
      inp.value = x.text;
      el.replaceWith(inp);
      inp.focus();
      let cancelled = false;
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) inp.blur();
        if (e.key === 'Escape') { cancelled = true; e.stopPropagation(); inp.blur(); }
      });
      inp.addEventListener('blur', () => {
        const v = inp.value.trim();
        App.update((d) => { const y = findTodo(d, id); if (y && v && !cancelled) y.text = v; });
      }, { once: true });
    },
    'todo-add': () => App.addTodo(App.$('#todoText').value, App.$('#todoDate').value),
    'todo-clear': () => App.update((d) => { d.todos = d.todos.filter((x) => !x.done); }),
    'task-filter': (el) => { ui.taskFilter = el.dataset.f; App.renderMain(); },
    'day-tog': (el) => {
      const i = Number(el.dataset.d);
      ui.newDays = ui.newDays.includes(i) ? ui.newDays.filter((x) => x !== i) : [...ui.newDays, i];
      el.setAttribute('aria-pressed', ui.newDays.includes(i));
    },
    'routine-add': () => addRoutine(),
    'routine-del': async (el) => {
      const inModal = App.ui.view === 'tasks';
      if (await App.confirmBox(t('c.confirmDelete'))) App.update((d) => { d.routines = d.routines.filter((x) => x.id !== el.dataset.id); });
      if (inModal) routinesModal();
    }
  });
  function addRoutine() {
    const input = App.$('#routineText');
    const text = (input && input.value || '').trim();
    if (!text || !ui.newDays.length) return;
    App.update((d) => d.routines.push({ id: uid(), text, days: [...ui.newDays], done: {}, createdAt: nowISO() }));
    if (App.$('#modalLayer') && !App.$('#modalLayer').hidden && App.$('.tm-rt-list, #routineText')) routinesModal();
  }
  Object.assign(App.C, {
    'todo-toggle': (el) => App.update((d) => { const x = findTodo(d, el.dataset.id); if (x) { x.done = el.checked; x.doneAt = el.checked ? nowISO() : ''; } }),
    'routine-toggle': (el) => App.update((d) => {
      const r = d.routines.find((x) => x.id === el.dataset.id);
      if (!r) return;
      if (el.checked) r.done[el.dataset.date] = true; else delete r.done[el.dataset.date];
    })
  });
  Object.assign(App.K, {
    'todo-add': () => App.A['todo-add'](),
    'todo-add-today': (el) => App.addTodo(el.value, todayStr()),
    'routine-add': () => addRoutine()
  });
})(window.App);
