import { useEffect, useRef } from "react";
import { PLACES, distance } from "../data/places.js";

/** Jumps over the cruise: a few seconds with the map while the next airport is put in place. */
export default function Cruise({ L, from, to, sky, done }) {
  const { ui } = L, end = useRef(done); end.current = done;
  useEffect(() => { const t = setTimeout(() => end.current(), 8000); return () => clearTimeout(t); }, []);
  const km = distance(from, to), hours = km / 880 + 0.35;
  // The map is drawn to fit the two airports; the higher one has its name above it
  const [p, q] = [PLACES[from], PLACES[to]], scale = Math.min(230 / Math.abs(p[1] - q[1]), 90 / Math.abs(p[0] - q[0])), at = ([lat, lon]) => [180 + (lon - (p[1] + q[1]) / 2) * scale, 98 - (lat - (p[0] + q[0]) / 2) * scale].map(Math.round), a = at(p), b = at(q);
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]), way = `M${a}Q${(a[0] + b[0]) / 2 + ((b[1] - a[1]) / long) * 26} ${(a[1] + b[1]) / 2 - Math.abs((b[0] - a[0]) / long) * 26} ${b}`;
  return (
    <section className="sheet cruise">
      <h2>{L.places[from]} → {L.places[to]}</h2>
      <svg viewBox="0 0 360 190" aria-hidden="true"><path className="way" d={way} /><path className="done" d={way} pathLength="1" />
        {[[from, a, b], [to, b, a]].map(([k, [x, y], other]) => <g key={k}><circle cx={x} cy={y} r="5" /><text x={x} y={y < other[1] ? y - 13 : y + 22} textAnchor="middle">{L.places[k]}</text></g>)}
      </svg>
      <p className="lead">{ui.cruise(Math.round(km / 10) * 10, Math.floor(hours), Math.round((hours % 1) * 6) * 10)}</p><p>{ui.ahead(sky)}</p>
      <button className="go" autoFocus onClick={() => end.current()}>{ui.descend} <kbd>Enter</kbd></button>
    </section>);
}
