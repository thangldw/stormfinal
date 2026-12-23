import { useEffect, useRef } from "react";

const within = (v) => Math.min(Math.max(v, -1), 1);

/** On-screen stick, thrust lever and buttons. `api()` returns the current touch input. */
export default function Touch({ L, api, glow, sys, game }) {
  const knob = useRef(null), thumb = useRef(null), slide = useRef(null), { ui } = L, lit = (id) => (glow.includes(id) ? " glow" : "");
  useEffect(() => { game.current.onLever = (v) => { if (thumb.current) thumb.current.style.bottom = `${v * 100}%`; }; return () => { game.current.onLever = null; api().clear(); }; }, [api, game]);
  const drag = (move, end) => ({
    onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); move(e); },
    onPointerMove: (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }, onPointerUp: end, onPointerCancel: end, onContextMenu: (e) => e.preventDefault(),
  });
  const stick = drag((e) => {
    const b = e.currentTarget.getBoundingClientRect(), r = b.width / 2; let x = (e.clientX - b.left - r) / (r * 0.8), y = (e.clientY - b.top - r) / (r * 0.8); const m = Math.max(Math.hypot(x, y), 1); x /= m; y /= m;
    knob.current.style.transform = `translate(${x * r * 0.6}px, ${y * r * 0.6}px)`; api().set({ roll: Math.abs(x) < 0.08 ? 0 : x, pitch: Math.abs(y) < 0.08 ? 0 : -y });
  }, () => { knob.current.style.transform = ""; api().set({ roll: 0, pitch: 0 }); });
  const lever = drag((e) => { const b = e.currentTarget.getBoundingClientRect(), v = 1 - (e.clientY - b.top) / b.height; api().set({ lever: v < 0.05 ? 0 : v > 0.95 ? 1 : v }); }, () => {});
  const rudder = drag((e) => { const b = e.currentTarget.getBoundingClientRect(), v = within(((e.clientX - b.left) / b.width) * 2.4 - 1.2); slide.current.style.left = `${50 + v * 38}%`; api().set({ rudder: v }); }, () => { slide.current.style.left = ""; api().set({ rudder: 0 }); });
  const hold = drag(() => api().set({ brake: 1 }), () => api().set({ brake: 0 }));
  const button = (id, name, state, on) => <button key={id} aria-label={`${name} ${state ?? ""}`} className={`${on ? "on" : ""}${lit(id)}`} onPointerDown={(e) => { e.preventDefault(); api().press(id); }}>{name}{state && <small>{state}</small>}</button>;
  return (
    <div className="touch">
      <div className="left"><div className={`stick${lit("stick")}`} role="application" aria-label={ui.stick} {...stick}><i ref={knob} /></div><div className="rudder" role="application" aria-label={ui.rudder} {...rudder}><i ref={slide} /></div></div>
      <div className="right">
        <div className="pads">{button("flapsDown", "FLAPS +", sys.flaps)}{button("flapsUp", "FLAPS −")}{button("gear", "GEAR", sys.gear, sys.gear === "DOWN")}{button("spoiler", "SPLR", sys.spoiler, sys.spoiler !== "OFF")}{button("reverse", "REV", null, sys.reverse)}
          <button className={lit("brake")} aria-label="BRAKE" {...hold}>BRAKE</button><button className={`toga${lit("toga")}`} onPointerDown={(e) => { e.preventDefault(); api().press("toga"); }}>TOGA</button></div>
        <div className={`lever${lit("lever")}`} role="application" aria-label={ui.thrust} {...lever}><span><i ref={thumb} /></span></div>
      </div>
    </div>
  );
}
