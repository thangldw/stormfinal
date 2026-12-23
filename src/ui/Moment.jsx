import { useEffect, useRef, useState } from "react";
import { poster } from "./poster.js";

const TYPES = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
const hand = (blob, name) => { const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000); };
const canShare = (file) => { try { return Boolean(navigator.canShare?.({ files: [file] })); } catch { return false; } };

/** The best second of the flight, repeated from beside the runway, as a picture or a short clip to keep. */
export default function Moment({ L, info, api, close }) {
  const { ui } = L, [clip, setClip] = useState(null), [busy, setBusy] = useState(false), [still, setStill] = useState(null), live = useRef(null);
  const type = typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream ? null : TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  const paint = (g, view, w, h) => poster(g, view, w, h, { L, ...info, home: `${location.host}${location.pathname}`.replace(/\/$/, "") });
  useEffect(() => {
    let gone = false; const c = document.createElement("canvas"); c.width = 1600; c.height = 900; const t = setTimeout(() => { api.photo(1600, 900, (view) => paint(c.getContext("2d"), view, 1600, 900)); c.toBlob((b) => { if (!gone && b) setStill(new File([b], "stormfinal.jpg", { type: "image/jpeg" })); }, "image/jpeg", 0.92); }, 350);
    return () => { gone = true; clearTimeout(t); live.current?.(); };
  }, []);
  const film = () => {
    const c = document.createElement("canvas"); c.width = 1280; c.height = 720; const g = c.getContext("2d"), stream = c.captureStream(30), sound = api.sound(), parts = []; sound?.getAudioTracks().forEach((t) => stream.addTrack(t));
    let keep = true; const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9e6 }); rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => { stream.getVideoTracks().forEach((t) => t.stop()); live.current = null; if (!keep) return; setBusy(false); const base = type.split(";")[0]; setClip(new File(parts, `stormfinal.${base === "video/mp4" ? "mp4" : "webm"}`, { type: base })); };
    live.current = () => { keep = false; api.film(null); if (rec.state !== "inactive") rec.stop(); }; setBusy(true); setClip(null);
    api.film({ start: () => rec.start(), frame: (view) => paint(g, view, 1280, 720), end: () => rec.stop() });
  };
  const share = async (file) => { try { await navigator.share({ files: [file], title: "Stormfinal" }); } catch { /* closed by the player */ } };
  const save = (file, text) => file && <button onClick={() => hand(file, file.name)}>{text}</button>;
  return (
    <section className="moment" aria-label={ui.moment}>
      <h2>{ui.momentTitle}</h2>
      {busy ? <p role="status" className="live">{ui.recording}</p> : <div className="row">{save(still, ui.saveImage)}{still && canShare(still) && <button onClick={() => share(clip ?? still)}>{ui.share}</button>}{clip ? <button className="done" onClick={() => hand(clip, clip.name)}>{ui.saveClip}</button> : type && <button onClick={film}>{ui.makeClip}</button>}<button onClick={close}>{ui.close}</button></div>}
      {!type && <p className="note">{ui.noClip}</p>}
    </section>
  );
}
