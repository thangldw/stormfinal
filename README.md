# Stormfinal

A browser simulation of airliner takeoffs and landings. You fly the A350-1000 by hand at Haneda 34L and Nội Bài 11R.
Entertainment only: not for flight training and not affiliated with Airbus.

**Status:** stage 1, a test flight to judge the handling. Missions, scoring, sound and touch controls come later;
see `docs/superpowers/specs/`.

```sh
npm ci
npm run dev                    # play locally
npm test                       # flight model, controls, guidance
npm run build && npm run smoke # flies the built game in Chrome, screenshots in work/
```

`src/sim` is the flight model: plain JavaScript, 120 fixed steps per second, no DOM or Three.js. `src/render` and
`src/App.jsx` only read its state. Aircraft numbers are in `src/data/a350.js`, marked as sourced or game value.

Apache License 2.0; see `LICENSE` and `NOTICE`.
