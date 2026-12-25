/* global React, LandsatDay */
/*
 * LandsatName: BHAVYA spelled in NASA Landsat letter photos, a different set
 * every day (see src/landsat-day.js for the rule). Self-contained so it can be
 * dropped anywhere on the page, including a future redesign.
 */
const { useState: useLandsatState, useEffect: useLandsatEffect } = React;

function LandsatName() {
  const [today, setToday] = useLandsatState(() => LandsatDay.pick(new Date()));
  const [active, setActive] = useLandsatState(null);

  // If the page stays open across midnight IST, swap to the new set.
  useLandsatEffect(() => {
    const id = setInterval(() => {
      const next = LandsatDay.pick(new Date());
      setToday((cur) => (cur.day === next.day ? cur : next));
    }, 60000);
    return () => clearInterval(id);
  }, []);

  const shown = active === null ? null : today.letters[active];
  const dateLabel = new Date(today.istDate + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  return (
    <div className="landsat" data-reveal>
      <div className="landsat-head">
        <span className="landsat-eyebrow">From orbit · {dateLabel}</span>
        <span className="landsat-count">Day {(((today.day % LandsatDay.TOTAL) + LandsatDay.TOTAL) % LandsatDay.TOTAL + 1).toLocaleString('en-US')} of {LandsatDay.TOTAL.toLocaleString('en-US')}</span>
      </div>

      <ol className="landsat-row" aria-label="BHAVYA spelled in satellite photos of rivers, lakes and ice">
        {today.letters.map((l, i) => (
          <li key={today.day + '-' + i} className="landsat-tile" style={{ '--i': i }}>
            <button
              type="button"
              className={'landsat-btn' + (active === i ? ' is-active' : '')}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setActive(i); }}
              onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(i)}
              aria-label={`${l.ch}: ${l.place}${l.note ? ', ' + l.note : ''}`}
            >
              <img src={l.src} alt="" loading="lazy" decoding="async" width="320" height="768" />
              <span className="landsat-ch" aria-hidden="true">{l.ch}</span>
            </button>
          </li>
        ))}
      </ol>

      <p className="landsat-caption" aria-live="polite">
        {shown ? (
          <>
            <strong>{shown.ch} · {shown.place}</strong>
            <span className="landsat-coords">{shown.coords}{shown.note ? ' · ' + shown.note : ''}</span>
          </>
        ) : (
          <>
            My name, spelled by rivers, lakes and ice as Landsat saw them. A new set every day, with no repeat
            until 2037. <span className="landsat-hint">Hover or tap a letter to see where it is.</span>
          </>
        )}
      </p>

      <p className="landsat-credit">
        Letter photos: <a href="https://science.nasa.gov/mission/landsat/outreach/your-name-in-landsat/" target="_blank" rel="noopener">Your Name in Landsat</a>,
        NASA. Landsat imagery courtesy of NASA and the U.S. Geological Survey; NASA lists NASA Earth Observatory, NASA Worldview,
        USGS EarthExplorer and ESA Sentinel Hub as its sources.
      </p>
    </div>
  );
}

window.LandsatName = LandsatName;
