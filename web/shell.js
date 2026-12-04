// Shared behaviour for the shell (inlined by build-site.mjs on every page except the home page, which has
// its own script): sticky nav border, phone menu, reveal on scroll, copy buttons with a Copied state,
// spotlight cards, magnetic buttons and the live status dot in the footer.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Theme: the head script already applied the saved choice or the system setting. The toggle flips it, remembers
  // it, and switches without every element animating its colours; until someone picks, it follows the system.
  const root = document.documentElement;
  const apply = (t) => {
    root.classList.add('theme-swap');
    root.setAttribute('data-theme', t);
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-swap')));
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme-toggle]');
    if (!b) return;
    const t = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('qurren-theme', t); } catch {}
    if (document.startViewTransition && !reduce) document.startViewTransition(() => apply(t)); else apply(t);
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
    let saved = null;
    try { saved = localStorage.getItem('qurren-theme'); } catch {}
    if (!saved) apply(e.matches ? 'light' : 'dark');
  });
  // Prefetch internal pages: on mouse hover (after 80 ms, so passing over a link doesn't count) in every browser,
  // and on touch where Speculation Rules don't cover it (they prefetch on press in Chrome). Each page once.
  const done = new Set([location.pathname]);
  const pre = (a) => {
    if (!a || a.origin !== location.origin || a.pathname.startsWith('/api/') || done.has(a.pathname)) return;
    done.add(a.pathname);
    const l = document.createElement('link'); l.rel = 'prefetch'; l.href = a.pathname; document.head.append(l);
  };
  let hov;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const a = e.target.closest && e.target.closest('a[href]');
    clearTimeout(hov);
    if (a) hov = setTimeout(() => pre(a), 80);
  }, { passive: true });
  if (!(HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'))) {
    document.addEventListener('touchstart', (e) => pre(e.target.closest && e.target.closest('a[href]')), { passive: true });
  }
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
  // Home and /teams reveal with their own observer; the scroll sweep below backs them up on fast flings too.
  let pending = [...document.querySelectorAll('[data-r]')];
  const reveal = (el) => { el.classList.add('in'); pending = pending.filter((p) => p !== el); };
  const sweep = () => {
    const vh = innerHeight;
    for (const el of [...pending]) { const r = el.getBoundingClientRect(); if (r.top < vh * 0.96 && r.bottom > 0) reveal(el); }
  };
  if (full && (reduce || !('IntersectionObserver' in window))) pending.forEach(reveal);
  else if (!full) {
    let t = 0;
    addEventListener('scroll', () => { if (!t) t = setTimeout(() => { t = 0; sweep(); }, 120); }, { passive: true });
  } else {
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
  // Text pages: mark the section you are reading in the table of contents
  const toc = [...document.querySelectorAll('.doc-toc a')];
  if (toc.length && 'IntersectionObserver' in window) {
    const seen = new Map();
    const mark = () => {
      const top = [...seen].filter(([, v]) => v).map(([k]) => k).sort((a, b) => a.offsetTop - b.offsetTop)[0];
      if (top) toc.forEach((a) => a.classList.toggle('on', a.hash === '#' + top.id));
    };
    const io = new IntersectionObserver((es) => { es.forEach((e) => seen.set(e.target, e.isIntersecting)); mark(); }, { rootMargin: '-80px 0px -60% 0px' });
    toc.forEach((a) => { const h = document.getElementById(a.hash.slice(1)); if (h) io.observe(h); });
  }
})();
