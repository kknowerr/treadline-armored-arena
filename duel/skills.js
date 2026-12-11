// The row of ability buttons on desktop: key, icon, and how long until it is
// ready again. Phones use the touch buttons instead, with the same icons.
import { icon, captions } from "./touch.js";

const $ = (id) => document.getElementById(id);
function tile(spec) {
  const box = document.createElement("div"),
    face = document.createElement("div"),
    time = document.createElement("b"),
    badge = document.createElement("i"),
    key = document.createElement("kbd"),
    name = document.createElement("span");
  box.className = "skill " + spec.kind;
  face.className = "face";
  face.append(icon(spec.type), time, badge);
  name.textContent = captions[spec.type] || spec.name;
  box.append(face, key, name);
  return { box, time, badge, key, until: 0, total: 1, wasCooling: false };
}
const setText = (node, text) => {
  if (node.textContent !== String(text)) node.textContent = text;
};
let tiles = [],
  stamp = "";
// "specs" is the list the touch buttons get, plus "key" and "recharge".
export function showSkills(visible, specs, now) {
  const bar = $("skills");
  bar.hidden = !visible;
  if (!visible) return;
  const next = specs.map((s) => s.slot + s.type).join();
  if (next !== stamp) {
    stamp = next;
    tiles = specs.map(tile);
    bar.replaceChildren(...tiles.map((t) => t.box));
  }
  specs.forEach((spec, i) => {
    const t = tiles[i],
      left = Math.max(0, spec.until - now),
      cooling = left > 0;
    if (Math.abs(t.until - spec.until) > 50) {
      t.until = spec.until;
      t.total = Math.max(1, left);
    }
    // Tenths for the last moments, whole seconds before that.
    setText(
      t.time,
      !cooling ? "" : left < 1000 ? (left / 1000).toFixed(1) : Math.ceil(left / 1000),
    );
    setText(t.badge, spec.badge ?? "");
    setText(t.key, spec.key);
    t.box.classList.toggle("cooling", cooling);
    t.box.classList.toggle("active", !!spec.active);
    // A quick flash when it comes back.
    if (t.wasCooling && !cooling) {
      t.box.classList.remove("back");
      void t.box.offsetWidth;
      t.box.classList.add("back");
    }
    t.wasCooling = cooling;
    t.box.style.setProperty("--left", Math.round((360 * left) / t.total) + "deg");
  });
}
