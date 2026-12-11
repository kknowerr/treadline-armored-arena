// Short sound effects made with Web Audio, so there are no files to load.
let audio = null,
  master = null,
  volume = 0,
  lastHit = 0;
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
    }
    if (audio.state !== "running") audio.resume().catch(() => {});
  } catch {}
}
for (const type of ["pointerdown", "pointerup", "keydown"])
  addEventListener(type, unlock, true);

function envelope(at, length, loud) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(loud, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(master);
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
export function play(name) {
  if (!volume || audio?.state !== "running") return;
  if (name === "hit" || name === "hurt") {
    // Fast guns would otherwise blur into a buzz.
    if (performance.now() - lastHit < 70) return;
    lastHit = performance.now();
  }
  sounds[name]();
}
