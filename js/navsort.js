// 왼쪽 메뉴 순서 바꾸기 — 메뉴를 꾹 누르고 끌어서 옮겨요 (같은 묶음 안에서)
(function (App) {
  const { t } = App;
  const HOLD = 380;
  let st = null, timer = null, swallowClick = false;

  const horizontal = () => window.innerWidth <= 760; // 폰에서는 메뉴가 가로로 놓여요
  function begin() {
    const { btn } = st;
    st.on = true;
    st.group = btn.parentElement;
    btn.classList.add('nav-lift');
    document.body.classList.add('nav-sorting');
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* 무시 */ }
  }
  document.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    const btn = ev.target.closest && ev.target.closest('#nav .nav-group > button[data-view]');
    if (!btn) return;
    st = { btn, sx: ev.clientX, sy: ev.clientY, on: false, pid: ev.pointerId };
    clearTimeout(timer);
    timer = setTimeout(() => { if (st && !st.on) begin(); }, HOLD);
  });
  document.addEventListener('pointermove', (ev) => {
    if (!st) return;
    if (!st.on) {
      // 꾹 누르기 전에 움직이면 그냥 스크롤
      if (Math.abs(ev.clientX - st.sx) + Math.abs(ev.clientY - st.sy) > 8) { clearTimeout(timer); st = null; }
      return;
    }
    ev.preventDefault();
    const sibs = [...st.group.querySelectorAll(':scope > button[data-view]')];
    const hz = horizontal();
    const pos = hz ? ev.clientX : ev.clientY;
    for (const b of sibs) {
      if (b === st.btn) continue;
      const r = b.getBoundingClientRect();
      const mid = hz ? r.left + r.width / 2 : r.top + r.height / 2;
      const myIdx = sibs.indexOf(st.btn), bIdx = sibs.indexOf(b);
      if (bIdx < myIdx && pos < mid) { st.group.insertBefore(st.btn, b); break; }
      if (bIdx > myIdx && pos > mid) { st.group.insertBefore(st.btn, b.nextSibling); break; }
    }
  }, { passive: false });
  // 꾹 누른 채로 끌 때 폰 화면이 같이 스크롤되지 않게
  document.addEventListener('touchmove', (ev) => { if (st && st.on) ev.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (ev) => { if (st && ev.target.closest && ev.target.closest('#nav')) ev.preventDefault(); });
  const end = () => {
    clearTimeout(timer);
    if (!st) return;
    const s = st; st = null;
    if (!s.on) return;
    s.btn.classList.remove('nav-lift');
    document.body.classList.remove('nav-sorting');
    swallowClick = true; setTimeout(() => { swallowClick = false; }, 50);
    const order = [...document.querySelectorAll('#nav .nav-group > button[data-view]')].map((b) => b.dataset.view);
    const prev = App.D.settings.navOrder || [];
    // 꺼둔 메뉴 순서도 잃지 않게 뒤에 붙여두기
    const merged = [...order, ...prev.filter((v) => !order.includes(v))];
    App.silent((d) => { d.settings.navOrder = merged; });
    App.toast(t('nav.sorted'));
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener('click', (ev) => { if (swallowClick && ev.target.closest && ev.target.closest('#nav')) { ev.stopPropagation(); ev.preventDefault(); } }, true);
})(window.App);
