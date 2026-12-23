import "@fontsource/be-vietnam-pro/latin-400.css";
import "@fontsource/be-vietnam-pro/latin-600.css";
import "@fontsource/be-vietnam-pro/latin-800.css";
import "@fontsource/be-vietnam-pro/vietnamese-400.css";
import "@fontsource/be-vietnam-pro/vietnamese-600.css";
import "@fontsource/be-vietnam-pro/vietnamese-800.css";
import "@fontsource/b612-mono/latin-400.css";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { LANGS, chooseLang } from "./ui/lang/index.js";
import "./styles.css";

const hasWebGL = () => { try { return Boolean(document.createElement("canvas").getContext("webgl2")); } catch { return false; } };
document.fonts?.load("14px 'B612 Mono'");
createRoot(document.getElementById("root")).render(hasWebGL() ? <App /> : <main className="nogl"><h1>Stormfinal</h1><p>{LANGS[chooseLang(null, navigator.languages)].ui.noWebGL}</p></main>);
