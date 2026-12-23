export function Stars({ n, L }) {
  return <span className="stars" role="img" aria-label={L.ui.starsOf(n, 3)}>{[1, 2, 3].map((i) => <span key={i} className={i <= n ? "on" : ""}>★</span>)}</span>;
}

export function Choice({ label, options, value, onChange }) {
  return (
    <fieldset className="choice"><legend>{label}</legend>
      <div>{options.map(([id, name, off = false]) => <label key={id} className={value === id ? "on" : off ? "off" : ""}><input type="radio" disabled={off} name={label} checked={value === id} onChange={() => onChange(id)} />{name}</label>)}</div>
    </fieldset>
  );
}

export function Controls({ L }) {
  const { keys: k, keyboard, gamepad, mouse, leftStick, rightStick } = L.ui;
  const rows = [["↑ ↓", leftStick, k.pitch], ["← →", leftStick, k.roll], ["Q E", "LB RB", k.rudder], ["W S", "RT LT", k.thrust], ["F V", "D-pad → ←", k.flaps], ["G", "Y", k.gear], ["B", "X", k.spoiler], ["R", "A", k.reverse], ["Space", "B", k.brake], ["T", "R3", k.toga], [mouse, rightStick, k.look], ["C", "", k.down], ["M", "", k.mute], ["Esc", "Start", k.pause]];
  return <table className="keys"><thead><tr><td /><th scope="col">{keyboard}</th><th scope="col">{gamepad}</th></tr></thead><tbody>{rows.map(([a, b, text]) => <tr key={text}><th scope="row">{text}</th><td><kbd>{a}</kbd></td><td>{b && <kbd>{b}</kbd>}</td></tr>)}</tbody></table>;
}

export const number = (L, v) => v.toLocaleString(L.code);
