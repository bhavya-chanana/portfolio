/*
 * landsat-day.js: picks today's BHAVYA from NASA's "Your Name in Landsat" letters.
 *
 * Plain JavaScript with no dependencies, so the same file runs in the browser
 * (window.LandsatDay) and in Node (require('./landsat-day.js')), for example in
 * a GitHub Action that has to show the same letters on the same day.
 *
 * The rule:
 *   1. A day is a calendar day in India (Asia/Kolkata, UTC+05:30). Everyone
 *      sees the same letters, wherever they are, and the set changes at
 *      midnight IST.
 *   2. Day 0 is 25 December 2026 (IST). Each day after it gets dayNumber = 1, 2, ...
 *   3. combo = (dayNumber * STEP) mod TOTAL. STEP shares no factor with TOTAL,
 *      so this visits every one of the TOTAL combinations exactly once before
 *      any of them comes back.
 *   4. combo is read as a mixed-radix number, one digit per letter. The two A's
 *      are always different photos.
 *
 * TOTAL = 2 (B) x 3 (H) x 3 (V) x 3 (Y) x 9 (first A) x 8 (second A) = 3,888 days,
 * which is about 10.6 years: every day from 25 Dec 2026 to 16 Aug 2037 is different.
 */
(function (root) {
  const BASE = 'assets/landsat/';
  const P = (file, place, coords, note) => ({ src: BASE + file + '.webp', place, coords, note: note || '' });

  const LETTERS = {
    B: [
      P('b-holla-bend', 'Holla Bend, Arkansas, United States', "35°08'41.1\"N 93°03'16.5\"W"),
      P('b-humaita', 'Madeira River, Brazil', "7°37'00.1\"S 62°55'17.0\"W"),
    ],
    H: [
      P('h-khorinsky', 'Khorinsky District, Russia', "52°02'50.4\"N 109°46'51.2\"E"),
      P('h-kyrgyzstan', 'Southwestern Kyrgyzstan', "40°14'03.6\"N 71°14'22.8\"E"),
      P('h-brunswick', 'Brunswick, Maryland, United States', "39°19'00.0\"N 77°36'31.2\"W"),
    ],
    A: [
      P('a-hickman', 'Hickman, Kentucky, United States', "36°35'20.8\"N 89°20'26.9\"W"),
      P('a-farm-island', 'Farm Island, Maine, United States', "45°43'43.8\"N 69°46'08.9\"W"),
      P('a-guakhmaz', 'Lake Guakhmaz, Azerbaijan', "40°39'50.8\"N 47°06'36.2\"E"),
      P('a-yukon-delta', 'Yukon Delta, Alaska, United States', "62°33'17.7\"N 164°56'10.3\"W"),
      P('a-mjosa', 'Lake Mjøsa, Norway', "60°45'52.7\"N 10°56'43.2\"E"),
      P('a-amazon', 'Amazon River, Peru', "4°36'00.9\"S 74°27'33.3\"W"),
      P('a-hickman-infrared', 'Hickman, Kentucky, United States', "36°35'20.8\"N 89°20'26.9\"W", 'false colour, near infrared'),
      P('a-amazon-infrared', 'Amazon River, Peru', "4°36'00.9\"S 74°27'33.3\"W", 'false colour, near infrared'),
      P('a-amazon-shortwave', 'Amazon River, Peru', "4°36'00.9\"S 74°27'33.3\"W", 'false colour, shortwave infrared'),
    ],
    V: [
      P('v-mapleton', 'Mapleton, Maine, United States', "46°32'40.5\"N 68°15'06.4\"W"),
      P('v-new-south-wales', 'New South Wales, Australia', "34°17'11.2\"S 150°49'32.4\"E"),
      P('v-cellina-meduna', 'Cellina and Meduna Rivers, Italy', "46°06'41.4\"N 12°45'26.6\"E"),
    ],
    Y: [
      P('y-tasman-glacier', 'Tasman Glacier, New Zealand', "43°31'19.4\"S 170°49'53.7\"E"),
      P('y-virrila', 'Estuario de Virrila, Peru', "5°51'53.4\"S 80°43'51.6\"W"),
      P('y-biobio', 'Bíobío River, Chile', "37°16'02.4\"S 72°43'42.9\"W"),
    ],
  };

  const IST_OFFSET_MS = 330 * 60 * 1000;
  const DAY_MS = 86400000;
  const EPOCH = Date.UTC(2026, 11, 25); // 25 Dec 2026, as an IST calendar day
  const RADIX = [LETTERS.B.length, LETTERS.H.length, LETTERS.V.length, LETTERS.A.length, LETTERS.A.length - 1, LETTERS.Y.length];
  const TOTAL = RADIX.reduce((a, b) => a * b, 1); // 3888
  const STEP = 2243; // coprime with 3888; chosen so at least 5 of the 6 letters change every day

  function dayNumber(date) {
    const t = (date instanceof Date ? date.getTime() : Date.now()) + IST_OFFSET_MS;
    return Math.floor((t - EPOCH) / DAY_MS);
  }

  function comboFor(day) {
    return (((day * STEP) % TOTAL) + TOTAL) % TOTAL;
  }

  function pick(date) {
    const day = dayNumber(date);
    let n = comboFor(day);
    const d = RADIX.map((r) => { const v = n % r; n = Math.floor(n / r); return v; });
    const a1 = d[3];
    const a2 = d[4] < a1 ? d[4] : d[4] + 1;
    const istDate = new Date(EPOCH + day * DAY_MS).toISOString().slice(0, 10);
    return {
      day, istDate, combo: comboFor(day),
      letters: [
        { ch: 'B', ...LETTERS.B[d[0]] },
        { ch: 'H', ...LETTERS.H[d[1]] },
        { ch: 'A', ...LETTERS.A[a1] },
        { ch: 'V', ...LETTERS.V[d[2]] },
        { ch: 'Y', ...LETTERS.Y[d[5]] },
        { ch: 'A', ...LETTERS.A[a2] },
      ],
    };
  }

  const api = { LETTERS, TOTAL, STEP, EPOCH, dayNumber, comboFor, pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LandsatDay = api;
})(typeof window !== 'undefined' ? window : globalThis);
