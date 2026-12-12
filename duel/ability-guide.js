const picker = document.getElementById("tank");
const entries = document.getElementById("abilities");
for (const id of Object.keys(DuelKit.classes))
  picker.add(new Option(id[0].toUpperCase() + id.slice(1), id));

function showAbilities() {
  const id = picker.value;
  const kit = DuelKit.classes[id];
  entries.replaceChildren();
  for (const [name, type, cooldown] of new Set(Object.values(kit.abilities))) {
    const term = document.createElement("dt");
    const ultimate = type === DuelKit.ultimates[id][1];
    term.textContent = name + (ultimate ? " · Ultimate" : "");
    const effect = document.createElement("dd");
    effect.textContent = DuelKit.describe[type];
    if (cooldown) {
      const timing = type === "launch" ? "Charge recharge" : "Base cooldown";
      effect.append(" · " + timing + " " + cooldown / 1000 + "s");
    }
    entries.append(term, effect);
  }
}
picker.addEventListener("change", showAbilities);
showAbilities();
