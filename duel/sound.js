// Short sound effects made with Web Audio, so there are no files to load.
let audio = null,
  master = null,
  out = null,
  volume = 0,
  lastHit = 0,
  lastInput = -Infinity;
export function setVolume(percent) {
  volume = percent / 100;
  if (master) master.gain.value = volume;
}
// Browsers only allow sound after a click, tap or key press.
function unlock() {
  try {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      master = audio.createGain();
      master.gain.value = volume;
      master.connect(audio.destination);
      out = master;
    }
    if (audio.state !== "running") audio.resume().catch(() => {});
  } catch {}
}
// When the player last pressed, tapped or typed. Menus that open or close on
// their own, such as at round end, stay quiet.
export const recentInput = (ms = 500) => performance.now() - lastInput < ms;
addEventListener("pointerdown", () => (lastInput = performance.now()), true);
addEventListener("keydown", () => (lastInput = performance.now()), true);
for (const type of ["pointerdown", "pointerup", "keydown"])
  addEventListener(type, unlock, true);

function envelope(at, length, loud) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(loud, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(out);
  return gain;
}
function tone(wait, length, from, to, loud, type = "triangle") {
  const at = audio.currentTime + wait,
    source = audio.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(from, at);
  source.frequency.exponentialRampToValueAtTime(to, at + length);
  source.connect(envelope(at, length, loud));
  source.start(at);
  source.stop(at + length);
}
function noise(wait, length, from, to, loud) {
  const at = audio.currentTime + wait,
    size = Math.ceil(audio.sampleRate * length),
    buffer = audio.createBuffer(1, size, audio.sampleRate),
    data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource(),
    filter = audio.createBiquadFilter();
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  source.connect(filter);
  filter.connect(envelope(at, length, loud));
  source.start(at);
}
const blast = () => {
  noise(0, 0.7, 2600, 90, 0.8);
  tone(0, 0.5, 130, 34, 0.8, "sine");
};
const sounds = {
  hit: () => tone(0, 0.06, 1150, 760, 0.16),
  hurt: () => tone(0, 0.1, 220, 110, 0.28),
  // An explosion, with a bright two-note chime when it is your kill.
  kill() {
    blast();
    tone(0.06, 0.18, 880, 880, 0.35);
    tone(0.17, 0.4, 1320, 1320, 0.35);
  },
  death() {
    blast();
    tone(0.1, 0.6, 330, 82, 0.3, "sawtooth");
  },
  win: () =>
    [523, 659, 784, 1047].forEach((f, i) =>
      tone(0.55 + i * 0.12, i === 3 ? 0.6 : 0.2, f, f, 0.32),
    ),
  lose: () =>
    [392, 330, 262].forEach((f, i) =>
      tone(0.55 + i * 0.18, i === 2 ? 0.7 : 0.25, f, f * 0.97, 0.32),
    ),
};
sounds.storm = () => {
  tone(0, 1.1, 180, 360, 0.3, "sawtooth");
  noise(0, 1.4, 300, 1400, 0.3);
};
sounds.thunder = () => {
  noise(0, 1.8, 230, 45, 0.48);
  tone(0.08, 1.45, 68, 32, 0.09, "sine");
  noise(0.39, 2.1, 115, 35, 0.26);
};
sounds.crumble = () => noise(0, 0.35, 500, 120, 0.3);
// The UI palette plays one sound at a time. Each UI sound gets its own gain
// stage, and the next UI sound fades the last one out. A quieter, more general
// sound never cuts a more specific one that just started: a press yields to
// the open, close, success or failure it caused, and hover yields to all.
export const UI_RANK = { hover: 0, menu: 1, chassis: 1, open: 2, close: 2, success: 3, failure: 3 };
const YIELD_MS = { 0: 250, 1: 60, 2: 60, 3: 60 };
let ui = null;
export function cutsLast(rank, last, now) {
  if (!last) return true;
  return rank >= last.rank || now - last.at >= YIELD_MS[rank];
}
function uiSound(rank, make) {
  const now = performance.now();
  if (!cutsLast(rank, ui, now)) return;
  if (ui) {
    const old = ui.bus;
    old.gain.setTargetAtTime(0, audio.currentTime, 0.008);
    setTimeout(() => old.disconnect(), 80);
  }
  const bus = audio.createGain();
  bus.connect(master);
  ui = { bus, rank, at: now };
  out = bus;
  try {
    make();
  } finally {
    out = master;
  }
}
export function play(name) {
  if (!volume || audio?.state !== "running") return;
  if (name in UI_RANK) return uiSound(UI_RANK[name], sounds[name]);
  if (name === "hit" || name === "hurt") {
    // Fast guns would otherwise blur into a buzz.
    if (performance.now() - lastHit < 70) return;
    lastHit = performance.now();
  }
  sounds[name]();
}

sounds.matchReveal = () => { tone(0, .64, 120, 37, .17, "sine"); tone(.04, .2, 330, 90, .055); };
sounds.matchTick = () => { tone(0, .2, 520, 480, .055, "sine"); tone(0, .25, 112, 52, .13, "sine"); };
sounds.menu = () => tone(0,.065,340,560,.10);
// Hover is the faintest UI sound: one soft tick, well under a press.
sounds.hover = () => tone(0,.03,1250,1350,.025,"sine");
// Open rises and close falls, so a panel's two sounds mirror each other.
sounds.open = () => { tone(0,.06,420,560,.07); tone(.05,.09,560,840,.06,"sine"); };
sounds.close = () => { tone(0,.06,700,520,.06); tone(.05,.09,500,330,.055,"sine"); };
// A refused action: two short falling notes, quieter than a hit.
sounds.failure = () => { tone(0,.08,300,240,.09,"square"); tone(.09,.13,220,150,.09,"square"); };
sounds.chassis = () => { noise(0,.09,840,220,.17); tone(.05,.11,270,405,.15); };
sounds.ability = () => { tone(0,.12,180,480,.13); tone(.07,.12,480,640,.12); };
sounds.cannon = () => { noise(0,.09,1700,180,.18); tone(0,.10,108,46,.21); };
// A purchase is the shop's success sound, so it takes the UI slot too.
export function purchaseSound(price) {
  if (!volume || audio?.state !== "running") return;
  uiSound(UI_RANK.success, () => purchaseNotes(price));
}
function purchaseNotes(price) {
  const notes = [392,494,587,740,880,1175,1480];
  const count = Math.min(notes.length,2 + Math.floor(price / 2));
  noise(0,.08,1800,320,.22);
  for (let i=0;i<count;i++) tone(i*.058,.16 + i*.022,notes[i],notes[i],.16);
  if (price >= 7) tone(.03,.4,98,196,.18,"sine");
}
