# Stormfinal

A browser simulation of airliner takeoffs and landings. You fly the A350-1000 by hand at Haneda 34L and Nội Bài 11R.
Entertainment only: not for flight training and not affiliated with Airbus.

**Status:** stage 4. Twelve scored missions with ranks and unlocks, a daily challenge (same flight for everyone, by UTC
date), replays from three cameras, a logbook with export and import, and free flight. Keyboard, touch and gamepad;
Vietnamese, English and Japanese. Not published yet.

```sh
npm ci
npm run dev                    # play locally
npm test                       # flight model, controls, guidance
npm run build && npm run smoke # flies the built game in Chrome, screenshots in work/
npm run smoke -- phone career  # only some of the browser checks
```

`src/sim` is the flight model: plain JavaScript, 120 fixed steps per second, no DOM or Three.js. `src/render` and
`src/App.jsx` only read its state. `src/rules` scores a landing or a takeoff by watching it.
All text is in `src/ui/lang`; a test keeps the languages complete. Progress stays in `localStorage`, replays in IndexedDB.
Aircraft numbers are in `src/data/a350.js`, marked as sourced or game value.

The scenery in `public/scenery` is real: satellite and aerial photos, ground heights, buildings and roads from open data.
`scripts/scenery/download.py` and `bake.py` make it again (Python with numpy, pillow, scipy, rasterio, pyproj, shapely,
duckdb; about 200 MB of downloads in `work/geo`). The game only loads its own files, about 11 MB per airport.

Apache License 2.0 for the code, other terms for the scenery; see `LICENSE` and `NOTICE`.
