import { useEffect, useRef, useState } from "react";
import { metrics } from "../metrics.js";
import { KOFI, SPONSORS, asked, mayAsk, mute } from "../support.js";

const Heart = () => <svg className="heart" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.3 2.8 4.5 6.4 4.5c2 0 3.5 1 4.3 2.4.6 1 2 1 2.6 0 .8-1.4 2.3-2.4 4.3-2.4 3.6 0 5.5 3.8 4 7.3C19.5 16.4 12 21 12 21z" fill="currentColor" /></svg>;
const file = (name) => `${import.meta.env.BASE_URL}support/${name}`;

/** Ways to give. What suits the player's language comes first. */
function SupportDialog({ L, close, source }) {
  const box = useRef(null), t = L.support; useEffect(() => { box.current.showModal(); metrics.track("support_open", { source }); }, []);
  const chose = (channel) => () => metrics.track("support_click", { channel, source });
  const bank = <section key="bank"><h3>{t.vietnam}</h3><img src={file("vietqr.jpg")} width="190" height="190" alt={t.bankAlt} /><p className="far">{t.bankNote}</p><p className="held">{t.bankPhone}</p><a href={file("vietqr.jpg")} download="stormfinal-vietqr.jpg" onClick={chose("vn_qr_save")}>{t.save}</a></section>;
  const world = <section key="world"><h3>{t.world}</h3><img className="kofi" src={file("kofi.png")} width="190" height="190" alt={t.kofiAlt} /><a className="give" href={KOFI} onClick={chose("kofi")} target="_blank" rel="noopener noreferrer">{t.kofi}</a><a href={SPONSORS} onClick={chose("github_sponsors")} target="_blank" rel="noopener noreferrer">GitHub Sponsors</a></section>;
  return (
    <dialog className="support" ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) box.current.close(); }} aria-labelledby="support-title">
      <div className="inside">
        <h2 id="support-title">{t.title}</h2><p>{t.text}</p>
        <div className="ways">{L.code === "vi" ? [bank, world] : [world, bank]}</div>
        <p className="fine">{t.free}</p><div className="row"><button onClick={() => box.current.close()}>{t.close}</button></div>
      </div>
    </dialog>
  );
}

/** The quiet button in the menu. */
export function SupportButton({ L }) {
  const [open, setOpen] = useState(false);
  return <><button className="support-open" aria-haspopup="dialog" aria-label={L.support.button} onClick={() => setOpen(true)}><Heart /><span>{L.support.button}</span></button>{open && <SupportDialog source="menu" L={L} close={() => setOpen(false)} />}</>;
}

/** One line under the result of a good flight. Nothing pops up by itself. */
export function SupportLine({ L, flight }) {
  const [shown, setShown] = useState(() => mayAsk(localStorageOrNone(), flight)), [open, setOpen] = useState(false), t = L.support;
  useEffect(() => { if (shown) { asked(localStorageOrNone()); metrics.track("support_prompt", { source: "result" }); } }, [shown]);
  if (!shown) return null;
  return <aside className="support-line"><p>{t.line}</p><div><button className="give" aria-haspopup="dialog" onClick={() => setOpen(true)}><Heart />{t.give}</button><button className="plain" onClick={() => { mute(localStorageOrNone()); metrics.track("support_prompt_mute", { source: "result" }); setShown(false); }}>{t.mute}</button></div>{open && <SupportDialog source="result" L={L} close={() => setOpen(false)} />}</aside>;
}
function localStorageOrNone() { try { return window.localStorage; } catch { return null; } }
