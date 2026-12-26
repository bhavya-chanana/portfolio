# Bhavya Chanana, portfolio

My personal site: selected work, experience, stack and how to reach me. React 18 compiled in the browser by Babel, Lenis for smooth scrolling, and no bundler. GitHub Pages builds and deploys it on every push to `main`.

## The stone at the top

The page opens on a block of marble with my name cut into it. Move across it (or swipe on a phone) and the stone comes away under your hand, chips and dust falling; by night the only light is a candle that follows the pointer. The theme button switches between morning and night for the whole page. It's plain WebGL2 in `src/stone/` (no libraries), drawn only while the stone is on screen. Without WebGL2, or with reduced motion, the name and the page are still all there.

A note before reading the source: it spoils a few small things on the page.

## Run it locally

```bash
npm run serve        # http://localhost:5173/Portfolio.html (dev, loads each .jsx file)
npm run build        # writes index.html with every .jsx file inlined
```

## My name from orbit

Near the bottom of the page, BHAVYA is spelled in satellite photos of rivers, lakes, glaciers and farmland, taken from NASA's [Your Name in Landsat](https://science.nasa.gov/mission/landsat/outreach/your-name-in-landsat/). Every day shows a different set of photos. Hover over or tap a letter to see where on Earth it is.

**How it picks a set.** The logic is in [`src/landsat-day.js`](src/landsat-day.js), one plain JavaScript file with no dependencies, so a browser and Node can both run it.

- A day is a calendar day in India (IST, UTC+05:30). Everyone sees the same letters wherever they are, and the set changes at midnight IST.
- Day 0 is 25 December 2026. Each day after it gets a number, and the day number picks the combination: `combo = (day × 2243) mod 3888`. 2243 shares no factor with 3888, so the formula visits every combination exactly once before any of them comes back. It also changes at least 5 of the 6 photos from one day to the next.
- The combination is read one digit per letter. The two A's are always different photos.

**How long it lasts.** The site uses 20 photos: 2 B, 3 H, 9 A, 3 V and 3 Y. That gives 2 × 3 × 9 × 3 × 3 × 8 = **3,888** different BHAVYAs, one per day, which is about **10.6 years**: every day from 25 December 2026 to 16 August 2037 is different. After that the cycle starts again. To check that no day repeats, this walks the whole cycle:

```bash
node -e "const L=require('./src/landsat-day.js');const s=new Set();for(let d=0;d<L.TOTAL;d++)s.add(L.pick(new Date(L.EPOCH+d*864e5)).letters.map(l=>l.src).join());console.log(s.size,'unique days of',L.TOTAL)"
```

The photos are in `assets/landsat/` as 320 × 768 WebP files, resized from NASA's PNG downloads. Three of the A's are false-colour versions (near infrared or shortwave infrared) of the same place.

**Credit.** Letter photos from [Your Name in Landsat](https://science.nasa.gov/mission/landsat/outreach/your-name-in-landsat/), NASA, developed by Ross Walter, Allison Nussbaum and Ginger Butcher of the Landsat Project Science Support Team. Landsat imagery courtesy of NASA and the U.S. Geological Survey. NASA lists NASA Earth Observatory, NASA Worldview, USGS EarthExplorer and ESA Sentinel Hub as the sources of the photos. NASA does not endorse this site.
