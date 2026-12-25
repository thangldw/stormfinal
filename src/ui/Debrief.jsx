import { FT } from "../sim/units.js";

const W = 340, SIDE = 92, TOP = 60, SLOPE = Math.tan((3 * Math.PI) / 180);

/** The way down from the side and from above, against the path it should have been. */
export default function Debrief({ L, look }) {
  const { path, issue } = look, words = L.debrief, far = Math.min(Math.max(path[0][0], 2500), 9200), high = far * SLOPE * 1.25;
  const x = (d) => W - 14 - (Math.max(d, -600) / far) * (W - 34), up = (h) => SIDE - 8 - (h / high) * (SIDE - 16), across = (y) => TOP / 2 + Math.max(-1, Math.min(1, y / 120)) * (TOP / 2 - 6);
  const line = (put) => path.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)} ${put(p).toFixed(1)}`).join(""), spot = issue && path[Math.max(issue.at, 0)], sideways = issue && (issue.key === "left" || issue.key === "right");
  const size = issue && (["high", "low"].includes(issue.key) ? Math.round(issue.size / FT / 10) * 10 : Math.round(issue.size));
  return (
    <div className="debrief">
      <p>{issue ? words[issue.key](size, issue.ft) : words.none}</p>
      <details><summary>{words.title}</summary>
        <figure><figcaption>{words.side}</figcaption><svg viewBox={`0 0 ${W} ${SIDE}`} role="img" aria-label={words.side}><path className="ground" d={`M0 ${up(0)}H${W}`} /><path className="ideal" d={`M${x(far)} ${up(far * SLOPE)}L${x(0)} ${up(0)}`} /><path className="flown" d={line((p) => up(p[1]))} />{spot && !sideways && <circle cx={x(spot[0])} cy={up(spot[1])} r="5" />}</svg></figure>
        <figure><figcaption>{words.above}</figcaption><svg viewBox={`0 0 ${W} ${TOP}`} role="img" aria-label={words.above}><path className="ideal" d={`M0 ${TOP / 2}H${W}`} /><path className="flown" d={line((p) => across(p[2]))} />{spot && sideways && <circle cx={x(spot[0])} cy={across(spot[2])} r="5" />}</svg></figure>
        <p className="key"><i className="ideal" />{words.ideal}<i className="flown" />{words.flown}</p>
      </details>
    </div>);
}
