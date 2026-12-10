// Practice controls and damage readout. Shown only in training rooms.
const $ = (id) => document.getElementById(id);
const title = (id) => id[0].toUpperCase() + id.slice(1);
let buttons = [];
export function setupTraining(send) {
  const panel = $("training");
  // Keep keyboard focus on the game so Space still dashes.
  panel.onmousedown = $("trainingToggle").onmousedown = (e) =>
    e.preventDefault();
  const command = (m) => send({ type: "training", ...m });
  function add(parent, label, pressed, message, disabled = () => false) {
    const b = document.createElement("button");
    b.append(label);
    b.onclick = () => command(message(b.getAttribute("aria-pressed") !== "true"));
    $(parent).append(b);
    buttons.push({ b, pressed, disabled });
    return b;
  }
  for (const id of Object.keys(DuelKit.classes)) {
    add("trainTank", title(id), (s) => s.self.classId === id, () => ({
      tank: id,
    })).dataset.trainTank = id;
    add("trainTarget", title(id), (s) => s.target.classId === id, () => ({
      target: id,
    })).dataset.trainTarget = id;
  }
  for (const [key, label] of [
    ["moves", "Target moves"],
    ["fires", "Target fires back"],
    ["noCooldowns", "No cooldowns"],
  ])
    add("trainOptions", label, (s) => s.view[key], (on) => ({ [key]: on }))
      .dataset.trainOption = key;
  for (const category of ["Utility", "Sustain", "Munitions", "Ability"]) {
    const heading = document.createElement("h4");
    heading.textContent = category;
    $("trainItems").append(heading);
    for (const [id, item] of Object.entries(DuelKit.store)) {
      if (item[4] !== category) continue;
      const b = add(
        "trainItems",
        item[0],
        (s) => s.self.items.includes(id),
        () => ({ item: id }),
        (s) => !DuelKit.fits(s.self.classId, id),
      );
      const text = document.createElement("small");
      text.textContent = item[3];
      b.append(text);
      b.dataset.trainItem = id;
    }
  }
  $("trainReset").onclick = () => command({ reset: true });
  $("trainClear").onclick = () => command({ clearItems: true });
  $("trainClose").onclick = $("trainingToggle").onclick = toggleTraining;
}
export function toggleTraining() {
  $("training").hidden = !$("training").hidden;
  if (!$("training").hidden && document.pointerLockElement)
    document.exitPointerLock();
}
const seconds = (ms) => (ms / 1000).toFixed(1) + "s";
function burst(label, m) {
  if (!m.hits) return label + " 0";
  const time = m.last - m.first;
  return (
    label +
    " " +
    m.total +
    " in " +
    seconds(time) +
    // The first hit starts the clock, so it does not count toward the rate.
    (time >= 500
      ? " · " + Math.round(((m.total - m.opening) * 1000) / time) + " DPS"
      : "")
  );
}
export function updateTraining(state, self, target) {
  const view = state.training;
  $("meter").hidden = $("trainingToggle").hidden = !view;
  if (!view) {
    $("training").hidden = true;
    return;
  }
  $("meter").textContent = [
    burst("Dealt", view.dealt),
    ...(view.taken.hits ? [burst("Taken", view.taken)] : []),
    "Destroyed " +
      view.destroyed +
      (view.killTime ? " · last took " + seconds(view.killTime) : ""),
  ].join("\n");
  for (const { b, pressed, disabled } of buttons) {
    const s = { self, target, view };
    b.setAttribute("aria-pressed", !!pressed(s));
    b.disabled = disabled(s);
  }
}
