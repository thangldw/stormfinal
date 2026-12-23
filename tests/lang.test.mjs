import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MISSIONS } from "../src/data/missions.js";
import { LANGS, chooseLang } from "../src/ui/lang/index.js";
import { KEY, PAD, TOUCH } from "../src/ui/keys.js";
import { landingSummary, takeoffSummary } from "../src/ui/result.js";
import { RANK_STARS } from "../src/rules/career.js";

const shape = (v, path = "") => (v && typeof v === "object" ? Object.keys(v).sort().flatMap((k) => shape(v[k], `${path}.${k}`)) : [`${path}:${typeof v}${typeof v === "function" ? v.length : ""}`]);
test("all languages have exactly the same texts, none empty", () => {
  for (const L of Object.values(LANGS)) { assert.deepEqual(shape(L), shape(LANGS.vi), L.code); JSON.stringify(L, (k, v) => { if (typeof v === "string") assert.ok(v.trim(), `${L.code} ${k}`); return v; }); }
});
test("every mission, rank and prompt is covered", () => {
  for (const L of Object.values(LANGS)) { assert.deepEqual(Object.keys(L.missions).sort(), MISSIONS.map((m) => m.id).sort()); assert.equal(L.ranks.length, RANK_STARS.length); }
  const prompts = [...new Set([...readFileSync("src/sim/guidance.js", "utf8").matchAll(/(?:return|\?|:) (?:[^"\n]*\? )?"([a-z]\w+)"/g)].map((m) => m[1]))].filter((k) => k !== "takeoff" && k !== "landing"); assert.ok(prompts.length > 20);
  for (const k of prompts) assert.ok(LANGS.vi.actions[k], k);
  for (const table of [KEY, PAD, TOUCH]) for (const k of Object.keys(table)) assert.ok(LANGS.vi.actions[k], k); assert.deepEqual(Object.keys(KEY).sort(), Object.keys(PAD).sort()); assert.deepEqual(Object.keys(KEY).sort(), Object.keys(TOUCH).sort());
});
test("no Vietnamese is left in the English and Japanese texts", () => { for (const c of ["en", "ja"]) assert.doesNotMatch(JSON.stringify({ ...LANGS[c], name: "" }), /[ăđơưạảấầậắằặẹẽếềệịọốồộớờợụủứừựỳỹ]/i); });
test("results read in every language", () => { for (const L of Object.values(LANGS)) for (const reason of Object.keys(L.crash)) assert.ok(landingSummary({ ok: false, reason }, L).tip && takeoffSummary({ ok: false, reason }, L).tip); });
test("the language follows the saved choice, then the browser, then English", () => {
  assert.equal(chooseLang("ja", ["vi-VN"]), "ja"); assert.equal(chooseLang(undefined, ["fr", "vi-VN", "en"]), "vi"); assert.equal(chooseLang("toString", ["ko"]), "en"); assert.equal(chooseLang(null, []), "en");
});
