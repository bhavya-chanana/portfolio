/* global React */
const { useEffect, useRef, useState } = React;

// ---------- Scroll subscription (Lenis-aware, with polling) ----------
function subscribeScroll(cb) {
  let attached = null;
  let cancelled = false;
  if (window.__lenis) {
    window.__lenis.on('scroll', cb);
    attached = 'lenis';
  } else {
    window.addEventListener('scroll', cb, { passive: true });
    attached = 'native';
    const start = Date.now();
    const poll = () => {
      if (cancelled || attached === 'lenis') return;
      if (window.__lenis) {
        window.removeEventListener('scroll', cb);
        window.__lenis.on('scroll', cb);
        attached = 'lenis';
        cb();
      } else if (Date.now() - start < 1500) {
        setTimeout(poll, 50);
      }
    };
    setTimeout(poll, 50);
  }
  return () => {
    cancelled = true;
    if (attached === 'lenis' && window.__lenis) window.__lenis.off('scroll', cb);
    if (attached === 'native') window.removeEventListener('scroll', cb);
  };
}

// ---------- Hooks ----------
function useReveal() {
  useEffect(() => {
    const sel = '[data-reveal], [data-stagger], .word-reveal';
    document.documentElement.classList.add('js-reveals');

    const check = () => {
      const vh = window.innerHeight;
      document.querySelectorAll(sel).forEach((el) => {
        if (el.classList.contains('is-visible')) return;
        const r = el.getBoundingClientRect();
        if (r.top < vh * 0.88 && r.bottom > 0) el.classList.add('is-visible');
      });
      // the groove at the top of each section is cut as it comes into view
      document.querySelectorAll('.section, .contact, .landsat').forEach((el) => {
        if (el.classList.contains('is-in')) return;
        if (el.getBoundingClientRect().top < vh * 0.92) el.classList.add('is-in');
      });
    };

    check();
    const raf = requestAnimationFrame(check);
    const t = setTimeout(check, 200);
    const unsub = subscribeScroll(check);
    window.addEventListener('resize', check, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      unsub();
      window.removeEventListener('resize', check);
    };
  }, []);
}

function useScrollSpy(ids) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const handler = () => {
      const y = window.scrollY + window.innerHeight * 0.35;
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top + window.scrollY <= y) current = id;
      }
      setActive(current);
    };
    handler();
    const unsub = subscribeScroll(handler);
    return () => unsub();
  }, [ids.join('|')]);
  return active;
}

// ---------- Theme ----------
const THEME_KEY = 'bc-theme';
function useTheme() {
  const [theme, setThemeState] = useState(() => document.documentElement.dataset.theme || 'light');
  useEffect(() => {
    const html = document.documentElement;
    const mo = new MutationObserver(() => setThemeState(html.dataset.theme));
    mo.observe(html, { attributes: true, attributeFilter: ['data-theme'] });
    // with no saved choice, follow the system
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSys = (e) => {
      let saved = null;
      try { saved = localStorage.getItem(THEME_KEY); } catch (err) {}
      if (!saved) html.dataset.theme = e.matches ? 'dark' : 'light';
    };
    mq.addEventListener ? mq.addEventListener('change', onSys) : mq.addListener(onSys);
    return () => { mo.disconnect(); mq.removeEventListener ? mq.removeEventListener('change', onSys) : mq.removeListener(onSys); };
  }, []);
  const setTheme = (t) => {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(THEME_KEY, t); } catch (err) {}
  };
  return [theme, setTheme];
}

function ThemeButton() {
  const [theme, setTheme] = useTheme();
  const night = theme === 'dark';
  const onKey = (e) => {
    const step = e.shiftKey ? 0.12 : 0.04;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d || !window.CarvedStone) return;
    // only while the stone is in view; otherwise the arrows scroll as usual
    if (window.CarvedStone.nudge(d[0], d[1])) e.preventDefault();
  };
  return (
    <>
      <button
        type="button"
        className="theme-btn"
        onClick={() => setTheme(night ? 'light' : 'dark')}
        onKeyDown={onKey}
        aria-label={night ? 'Switch to morning light' : 'Switch to night light'}
        aria-describedby="theme-help"
      >
        <span className="theme-glyph" aria-hidden="true"></span>
        <span className="theme-label">{night ? 'Morning' : 'Night'}</span>
      </button>
      <span id="theme-help" className="sr">Switches the whole page between morning and night. On the stone, the arrow keys move the light.</span>
    </>
  );
}

// ---------- Nav ----------
function useFloating() {
  const [floating, setFloating] = useState(false);
  useEffect(() => {
    const check = () => setFloating(window.scrollY > 24);
    check();
    const unsub = subscribeScroll(check);
    return () => unsub();
  }, []);
  return floating;
}

function Nav() {
  const active = useScrollSpy(['top', 'work', 'experience', 'skills', 'contact']);
  const floating = useFloating();
  const items = [
    ['work', 'Work'],
    ['experience', 'Experience'],
    ['skills', 'Stack'],
    ['contact', 'Contact'],
  ];
  const go = (id) => (e) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;
    if (window.__lenis) window.__lenis.scrollTo(id === 'top' ? 0 : el, { offset: 0, duration: 1.4 });
    else if (id === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    else el.scrollIntoView({ behavior: 'smooth' });
  };
  return (
    <nav className={'nav' + (floating ? ' is-floating' : '')} aria-label="Primary">
      <a href="#top" className="nav-mark" onClick={go('top')}>BC</a>
      <span className="nav-sep" aria-hidden="true"></span>
      {items.map(([id, label]) => (
        <a key={id} href={`#${id}`} className={active === id ? 'active' : ''} onClick={go(id)} aria-current={active === id ? 'true' : undefined}>
          {label}
        </a>
      ))}
      <span className="nav-sep" aria-hidden="true"></span>
      <ThemeButton />
    </nav>
  );
}

// ---------- Social links (shared: hero + contact) ----------
const SocialIcon = {
  github: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.17c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.21.08 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.31-.54-1.53.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.25 2.87.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 24 12c0-6.63-5.37-12-12-12z"/>
    </svg>
  ),
  linkedin: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .78 0 1.73v20.54C0 23.22.79 24 1.77 24h20.45c.98 0 1.78-.78 1.78-1.73V1.73C24 .78 23.2 0 22.22 0z"/>
    </svg>
  ),
  resume: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="8" y1="13" x2="16" y2="13"/>
      <line x1="8" y1="17" x2="13" y2="17"/>
    </svg>
  ),
  mail: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="2"/>
      <path d="m22 7-10 6L2 7"/>
    </svg>
  ),
};

const SOCIALS = [
  { id: 'github', label: 'GitHub', href: 'https://github.com/bhavya-chanana' },
  { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/bhavya-chanana' },
  { id: 'resume', label: 'R\u00e9sum\u00e9', href: 'https://drive.google.com/file/d/1-zahpYZq3lLP9SCJrXxjII31JkrImE86/view?usp=drive_link' },
  { id: 'mail', label: 'Email', href: 'mailto:bhavyachann@gmail.com' },
];

function SocialLinks() {
  return (
    <div className="contact-links">
      {SOCIALS.map((s) => (
        <a key={s.id} className="contact-link" href={s.href} target={s.id === 'mail' ? undefined : '_blank'} rel="noopener noreferrer">
          {SocialIcon[s.id]} {s.label}
        </a>
      ))}
    </div>
  );
}

window.Nav = Nav;
window.ThemeButton = ThemeButton;
window.SocialLinks = SocialLinks;
window.useReveal = useReveal;
