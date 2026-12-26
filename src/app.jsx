/* global React, ReactDOM, useTweaks, TweaksPanel, TweakSection, TweakRadio,
   Nav, Work, Experience, Skills, Contact, useReveal */
const { useEffect, useRef } = React;

// The theme lives on <html data-theme> (set before first paint from a saved choice or the system)
// and is changed by the theme button in the nav. The stone at the top reads the same attribute.
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "density": "regular",
  "scrollStyle": "apple"
}/*EDITMODE-END*/;

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const lenisRef = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.density = t.density;
  }, [t.density]);

  // Lenis smooth scroll
  useEffect(() => {
    if (t.scrollStyle === 'native') {
      if (lenisRef.current) { lenisRef.current.destroy(); lenisRef.current = null; window.__lenis = null; }
      document.documentElement.classList.remove('lenis', 'lenis-smooth');
      return;
    }
    if (!window.Lenis) return;
    if (lenisRef.current) return;
    const lenis = new window.Lenis({
      duration: 1.2,
      easing: (x) => Math.min(1, 1.001 - Math.pow(2, -10 * x)),
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.5,
    });
    lenisRef.current = lenis;
    window.__lenis = lenis;
    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);
  }, [t.scrollStyle]);

  // Reveal observer
  useReveal();

  const navRoot = document.getElementById('nav-root');

  return (
    <>
      {navRoot ? ReactDOM.createPortal(<Nav />, navRoot) : <Nav />}
      <main className="stage">
        <Work />
        <Experience />
        <Skills />
        <Contact />
      </main>

      <TweaksPanel title="Tweaks">
        <TweakSection label="Layout" />
        <TweakRadio
          label="Density"
          value={t.density}
          options={['compact', 'regular', 'spacious']}
          onChange={(v) => setTweak('density', v)}
        />

        <TweakSection label="Motion" />
        <TweakRadio
          label="Scroll"
          value={t.scrollStyle}
          options={['apple', 'native']}
          onChange={(v) => setTweak('scrollStyle', v)}
        />
      </TweaksPanel>
    </>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
