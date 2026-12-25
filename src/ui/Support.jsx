import { useEffect, useRef, useState } from "react";
import { metrics } from "../metrics.js";
import { KOFI, asked, mayAsk, mute } from "../support.js";

const Cup = () => <svg className="cup" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 11.5h1.5a2.7 2.7 0 0 1 0 5.5H17" /><path d="M8.5 7c-1.2-1.4 1.2-2.4 0-4M12.5 7c-1.2-1.4 1.2-2.4 0-4" /></svg>;
const file = (name) => `${import.meta.env.BASE_URL}support/${name}`;

/** One way to give at a time, starting with the one that suits the player's language: the same dialog as on the author's site. */
function SupportDialog({ L, close, source }) {
  const box = useRef(null), t = L.support, [way, setWay] = useState(L.code === "vi" ? "vietnam" : "world"); useEffect(() => { box.current.showModal(); metrics.track("support_open", { source }); }, []);
  const chose = (channel) => () => metrics.track("support_click", { channel, source });
  return (
    <dialog className="support" ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) box.current.close(); }} aria-labelledby="support-title">
      <div className="inside">
        <button className="shut" aria-label={t.close} onClick={() => box.current.close()}>×</button>
        <h2 id="support-title">{t.title}</h2><p>{t.text}</p>
        <div className="ways" role="group" aria-label={t.title}>{["vietnam", "world"].map((w) => <button key={w} aria-pressed={way === w} onClick={() => setWay(w)}>{t[w]}</button>)}</div>
        <section hidden={way !== "vietnam"}><img src={file("vietqr.jpg")} width="200" height="200" alt={t.bankAlt} /><p className="far">{t.bankNote}</p><p className="held">{t.bankPhone}</p><a className="give" href={file("vietqr.jpg")} download="stormfinal-vietqr.jpg" onClick={chose("vn_qr_save")}>{t.save}</a></section>
        <section hidden={way !== "world"}><img className="kofi" src={file("kofi.png")} width="200" height="200" alt={t.kofiAlt} /><p>{t.kofiNote}</p><a className="give" href={KOFI} onClick={chose("kofi")} target="_blank" rel="noopener noreferrer">{t.kofi}</a></section>
        <p className="thanks">{t.thanks}</p>
      </div>
    </dialog>
  );
}

/** The quiet button in the menu. */
export function SupportButton({ L }) {
  const [open, setOpen] = useState(false);
  return <><button className="support-open" aria-haspopup="dialog" aria-label={L.support.title} title={L.support.title} onClick={() => setOpen(true)}><Cup /></button>{open && <SupportDialog source="menu" L={L} close={() => setOpen(false)} />}</>;
}

/** One line under the result of a good flight. Nothing pops up by itself. */
export function SupportLine({ L, flight }) {
  const [shown, setShown] = useState(() => mayAsk(localStorageOrNone(), flight)), [open, setOpen] = useState(false), t = L.support;
  useEffect(() => { if (shown) { asked(localStorageOrNone()); metrics.track("support_prompt", { source: "result" }); } }, [shown]);
  if (!shown) return null;
  return <aside className="support-line"><p>{t.line}</p><div><button className="give" aria-haspopup="dialog" onClick={() => setOpen(true)}><Cup />{t.give}</button><button className="plain" onClick={() => { mute(localStorageOrNone()); metrics.track("support_prompt_mute", { source: "result" }); setShown(false); }}>{t.mute}</button></div>{open && <SupportDialog source="result" L={L} close={() => setOpen(false)} />}</aside>;
}
function localStorageOrNone() { try { return window.localStorage; } catch { return null; } }
