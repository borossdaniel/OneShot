// Shared behaviour for the shell (inlined by build-site.mjs on every page except the home page, which has
// its own script): sticky nav border, phone menu, reveal on scroll, copy buttons with a Copied state,
// spotlight cards, magnetic buttons and the live status dot in the footer.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The home page and /teams have their own script for the nav border, reveal, copy and magnetic buttons;
  // the new pages (<body data-shell="full">) get them from here.
  const full = document.body.dataset.shell === 'full';
  const nav = document.getElementById('nav');
  if (nav && full) {
    const onScroll = () => nav.classList.toggle('stuck', scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  // Phone menu
  const mb = document.querySelector('.menu-btn');
  const mn = document.getElementById('mnav');
  if (mb && mn) {
    const set = (on) => {
      mb.setAttribute('aria-expanded', String(on));
      mn.classList.toggle('on', on);
      mn.inert = !on;
    };
    set(false);
    mb.addEventListener('click', () => set(mb.getAttribute('aria-expanded') !== 'true'));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
    mn.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    matchMedia('(min-width: 901px)').addEventListener('change', () => set(false));
  }
  // Reveal once, top to bottom
  // Whatever is on screen at load shows at once (with its stagger); the rest as it scrolls in. A scroll
  // check backs up the observer, so nothing can stay hidden if the observer is slow or throttled.
  let pending = full ? [...document.querySelectorAll('[data-r]')] : [];
  const reveal = (el) => { el.classList.add('in'); pending = pending.filter((p) => p !== el); };
  const sweep = () => {
    const vh = innerHeight;
    for (const el of [...pending]) { const r = el.getBoundingClientRect(); if (r.top < vh * 0.96 && r.bottom > 0) reveal(el); }
  };
  if (reduce || !('IntersectionObserver' in window)) pending.forEach(reveal);
  else {
    requestAnimationFrame(sweep);
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); } }), { rootMargin: '0px 0px -4% 0px' });
    pending.forEach((r) => io.observe(r));
    let t = 0;
    addEventListener('scroll', () => { if (!t) t = setTimeout(() => { t = 0; sweep(); }, 120); }, { passive: true });
    addEventListener('load', sweep);
  }
  // Copy buttons: data-copy="text" or data-copy-from="#id"
  if (full) document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy], [data-copy-from]');
    if (!b) return;
    const src = b.dataset.copyFrom ? document.querySelector(b.dataset.copyFrom) : null;
    const text = src ? src.innerText.replace(/\n$/, '') : b.dataset.copy;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = document.createElement('textarea');
      t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
    }
    const lbl = b.querySelector('.lbl');
    const was = lbl && lbl.textContent;
    b.classList.add('done');
    if (lbl) lbl.textContent = 'Copied';
    clearTimeout(b._t);
    b._t = setTimeout(() => { b.classList.remove('done'); if (lbl) lbl.textContent = was; }, 1600);
  });
  // Spotlight: pointer position for .card::before
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest && e.target.closest('.card');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', `${e.clientX - r.left}px`);
    c.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
  // Magnetic buttons
  if (full && !reduce && matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('[data-mag]').forEach((m) => {
      m.addEventListener('pointermove', (e) => {
        const r = m.getBoundingClientRect();
        m.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.28}px)`;
      });
      m.addEventListener('pointerleave', () => { m.style.transform = ''; });
    });
  }
  // Footer status dot: one cached request, after the page has settled
  const st = document.querySelector('.ft-status');
  if (st) {
    const go = () => fetch('/api/status?lite=1').then((r) => r.json()).then((j) => {
      st.dataset.s = j.overall;
      st.querySelector('span').textContent = j.overall === 'up' ? 'All systems normal' : j.overall === 'degraded' ? 'Partly degraded' : 'Outage';
    }).catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2500 });
    else setTimeout(go, 1200);
  }
})();
