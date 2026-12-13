import { play } from "./sound.js";

// Measure the target before its click handler can move or replace the button.
export function targetPoint(event) {
  if (event.detail || event.clientX || event.clientY)
    return { x: event.clientX, y: event.clientY };
  const box = event.target.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

export function trajectory(pivot, reach, target) {
  const dx = target.x - pivot.x, dy = target.y - pivot.y;
  const distance = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  // Foreshorten for clicks inside the barrel so the round never travels backward.
  const length = Math.min(reach, distance * 0.8);
  return {
    angle, length, distance: distance - length,
    x: pivot.x + Math.cos(angle) * length,
    y: pivot.y + Math.sin(angle) * length,
  };
}

let overlay;
function layer() {
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "menu-shots";
    overlay.setAttribute("aria-hidden", "true");
    overlay.inert = true;
    if (overlay.showPopover) overlay.popover = "manual";
    document.body.append(overlay);
  }
  // The click may just have opened a modal. Draw above it, without taking focus.
  if (overlay.showPopover) {
    if (overlay.matches(":popover-open")) overlay.hidePopover();
    overlay.showPopover();
  }
  return overlay;
}

function part(parent, name, x = 0, y = 0) {
  const el = document.createElement("span");
  el.className = name;
  el.style.left = x + "px";
  el.style.top = y + "px";
  parent.append(el);
  return el;
}

function impact(root, target, calm, button) {
  const burst = part(root, "impact", target.x, target.y);
  play("menuImpact");
  const flash = part(burst, "flash");
  flash.animate([{ opacity: 1 }, { opacity: 0 }], calm ? 100 : 180);
  if (calm) return;
  part(burst, "shock").animate([
    { transform: "scale(.18)", opacity: 1 },
    { transform: "scale(1.15)", opacity: 0 },
  ], { duration: 270, easing: "ease-out" });
  if (button?.isConnected && button.getClientRects().length)
    button.animate([{ boxShadow: "inset 0 0 22px #ffdc87" }, { boxShadow: "inset 0 0 0 transparent" }], 220);
  for (let i = 0; i < 22; i++) {
    const chip = i % 4 === 0;
    const a = (i + Math.random() * 0.85) * Math.PI / 11;
    const speed = (chip ? 85 : 150) + Math.random() * 175;
    const vx = speed * Math.cos(a), vy = speed * Math.sin(a) - (chip ? 125 : 45);
    const life = (chip ? 0.45 : 0.24) + Math.random() * 0.16;
    const piece = part(burst, chip ? "chip" : "spark");
    const frames = Array.from({ length: 9 }, (_, j) => {
      const t = life * j / 8;
      const angle = chip ? a + t * 15 : Math.atan2(vy + 850 * t, vx);
      return {
        transform: 'translate(' + vx * t + 'px,' + (vy * t + 425 * t * t) + 'px) rotate(' + angle + 'rad) scale(' + (1 - j / 11) + ')',
        opacity: Math.min(1, (8 - j) / 4),
      };
    });
    piece.animate(frames, { duration: life * 1000, fill: "forwards" });
  }
}

// Everything here is cosmetic. Menu handlers run immediately on the original click.
export function fireRound(path, target, event, calm) {
  const button = event.target.closest("button, .entry, select, input");
  requestAnimationFrame(async () => {
    const root = part(layer(), "salvo");
    if (!calm && path.distance > 1) {
      const shell = part(root, "shell", path.x, path.y);
      const rotation = 'rotate(' + path.angle + 'rad) ';
      const travel = shell.animate([
        { transform: rotation + "translateX(0)" },
        { transform: rotation + 'translateX(' + path.distance + 'px)' },
      ], { duration: Math.max(85, Math.min(420, path.distance / 2.4)), fill: "forwards" });
      await travel.finished;
      shell.remove();
    }
    impact(root, target, calm, button);
    setTimeout(() => {
      root.remove();
      if (!overlay.childElementCount && overlay.hidePopover && overlay.matches(":popover-open"))
        overlay.hidePopover();
    }, calm ? 110 : 650);
  });
}
