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

// Every sound starts with a short soft attack instead of a click, then fades.
function envelope(at, length, loud, attack = 0.006) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(loud, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(out);
  return gain;
}
// A pitched body. A lowpass cutoff takes the edge off brighter waves.
function tone(wait, length, from, to, loud, type = "sine", cutoff = 0, attack) {
  const at = audio.currentTime + wait,
    source = audio.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(from, at);
  source.frequency.exponentialRampToValueAtTime(to, at + length);
  const env = envelope(at, length, loud, attack);
  if (cutoff) {
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    source.connect(filter);
    filter.connect(env);
  } else source.connect(env);
  source.start(at);
  source.stop(at + length + 0.02);
}
// Filtered noise: thumps, rumble and grit. The filter sweeps from one
// frequency to another over the sound.
function noise(wait, length, from, to, loud, kind = "lowpass", q = 0.7, attack) {
  const at = audio.currentTime + wait,
    size = Math.ceil(audio.sampleRate * length),
    buffer = audio.createBuffer(1, size, audio.sampleRate),
    data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource(),
    filter = audio.createBiquadFilter();
  source.buffer = buffer;
  filter.type = kind;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  source.connect(filter);
  filter.connect(envelope(at, length, loud, attack));
  source.start(at);
}
// Struck steel: a few out-of-tune partials that die fast, like armor plate.
function clank(wait, pitch, loud, length = 0.12) {
  [1, 2.76, 5.4].forEach((ratio, i) =>
    tone(wait, length / (1 + i * 0.6), pitch * ratio, pitch * ratio * 0.985, loud / (1 + i), "sine", 0, 0.002));
  noise(wait, 0.03, pitch * 6, pitch * 3, loud * 0.6, "bandpass", 2, 0.001);
}
// Soft saturation gives booms weight without more volume. Heavy sounds route
// through it. UI sounds stay clean and never use it.
let drive = null;
function heavy(make) {
  if (!drive) {
    drive = audio.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(1.8 * (i / 511.5 - 1)) / Math.tanh(1.8);
    drive.curve = curve;
    drive.connect(master);
  }
  const was = out;
  out = drive;
  try {
    make();
  } finally {
    out = was;
  }
}
// A big explosion: a sub drop, a lowpassed body and a long rumble tail.
const blast = () =>
  heavy(() => {
    tone(0, 0.75, 78, 26, 0.85, "sine", 0, 0.004);
    noise(0, 0.9, 1300, 55, 0.75, "lowpass", 0.7, 0.003);
    noise(0.05, 1.3, 320, 40, 0.3, "lowpass", 0.7, 0.05);
  });
const sounds = {
  // Your round lands: a dull ring off enemy armor.
  hit: () => clank(0, 260, 0.12, 0.1),
  // You take a hit: a heavy thud through the hull.
  hurt: () =>
    heavy(() => {
      noise(0, 0.16, 650, 110, 0.32);
      tone(0, 0.18, 88, 52, 0.3);
    }),
  // An explosion, then a low two-note confirm when it is your kill.
  kill() {
    blast();
    tone(0.08, 0.35, 98, 98, 0.2, "triangle", 700, 0.02);
    tone(0.17, 0.5, 147, 147, 0.2, "triangle", 700, 0.02);
  },
  // An explosion with the hull groaning down as it gives way.
  death() {
    blast();
    tone(0.1, 0.8, 120, 38, 0.24, "triangle", 420, 0.03);
  },
  // Round won: a low stacked chord, entering one note at a time.
  win: () =>
    [98, 147, 196, 247].forEach((f, i) =>
      tone(0.55 + i * 0.14, i === 3 ? 1.1 : 0.7 + i * 0.1, f, f, 0.2, "triangle", 900, 0.04),
    ),
  // Round lost: a slow low fall.
  lose: () =>
    [147, 131, 110].forEach((f, i) =>
      tone(0.55 + i * 0.22, i === 2 ? 1 : 0.4, f, f * 0.98, 0.22, "triangle", 650, 0.04),
    ),
};
sounds.storm = () => {
  noise(0, 1.5, 180, 650, 0.3, "lowpass", 1, 0.2);
  tone(0, 1.3, 52, 78, 0.22, "sine", 0, 0.2);
};
sounds.thunder = () => {
  noise(0, 1.8, 230, 45, 0.48);
  tone(0.08, 1.45, 68, 32, 0.09, "sine");
  noise(0.39, 2.1, 115, 35, 0.26);
};
// A wall gives way: falling rubble over a low thud.
sounds.crumble = () => {
  noise(0, 0.45, 420, 70, 0.3);
  tone(0, 0.22, 72, 40, 0.2);
  noise(0.05, 0.3, 700, 300, 0.07, "bandpass", 1.5);
};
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

// The match is about to start: one deep boom.
sounds.matchReveal = () => heavy(() => { tone(0, .9, 64, 28, .3, "sine", 0, .01); noise(0, .6, 280, 50, .14); });
// Countdown: a low clock tick, felt more than heard.
sounds.matchTick = () => { noise(0, .03, 600, 350, .07, "bandpass", 3, .001); tone(0, .14, 92, 64, .14); };
// Press: a short mechanical switch click.
sounds.menu = () => { noise(0, .025, 1300, 850, .18, "bandpass", 3, .001); tone(0, .05, 150, 95, .08); };
// Hover is the faintest UI sound: one soft, low tick, well under a press.
sounds.hover = () => { noise(0, .02, 950, 700, .2, "bandpass", 3, .001); tone(0, .03, 190, 150, .03); };
// Open lifts a latch with a small low rise; close sets it back down.
sounds.open = () => { noise(0, .035, 1400, 700, .05, "bandpass", 3, .001); tone(.01, .12, 105, 140, .09, "triangle", 500, .01); };
sounds.close = () => { noise(0, .035, 1100, 600, .05, "bandpass", 3, .001); tone(.01, .12, 140, 98, .09, "triangle", 500, .01); };
// Success: a low, confirming thunk.
sounds.success = () => { clank(0, 160, .06, .1); tone(.02, .28, 98, 98, .12, "triangle", 600, .01); tone(.02, .28, 147, 147, .09, "triangle", 600, .01); };
// A refused action: a dull, denied double buzz, quieter than a hit.
sounds.failure = () => { tone(0,.1,82,78,.1,"square",320,.005); tone(.13,.14,78,72,.1,"square",320,.005); };
// Tank picked or locked: a heavy latch dropping into place.
// It is a UI sound, so it stays off the saturation stage and inside the UI slot.
sounds.chassis = () => { noise(0,.12,800,150,.16); clank(.01,180,.07,.12); tone(.02,.16,70,48,.14); };
// An ability fires: a short low servo whine under a burst of air.
sounds.ability = () => { noise(0,.18,300,800,.09,"bandpass",1.2,.01); tone(0,.18,110,165,.1,"triangle",600,.01); };
// Your gun: a deep, short report.
sounds.cannon = () => heavy(() => { noise(0,.14,1100,110,.22,"lowpass",.7,.002); tone(0,.16,72,36,.22,"sine",0,.002); });
// A purchase is the shop's success sound, so it takes the UI slot too.
export function purchaseSound(price) {
  if (!volume || audio?.state !== "running") return;
  uiSound(UI_RANK.success, () => purchaseNotes(price));
}
// A ratchet of mechanical clicks, one per step of price, then a low confirm.
// Dearer items get more clicks and a sub-bass weight under the confirm.
function purchaseNotes(price) {
  const count = Math.min(7, 2 + Math.floor(price / 2));
  for (let i = 0; i < count; i++) {
    noise(i * .05, .025, 1700, 1000, .06, "bandpass", 4, .001);
    tone(i * .05, .05, 130 + i * 6, 90, .06);
  }
  const at = count * .05;
  clank(at, 150, .07, .12);
  tone(at, .35, 98, 98, .13, "triangle", 650, .015);
  tone(at, .35, 147, 147, .1, "triangle", 650, .015);
  if (price >= 7) tone(at, .5, 41, 55, .18, "sine", 0, .02);
}
