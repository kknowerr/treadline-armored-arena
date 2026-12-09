// Tank artwork and animation curves from the multiplayer health-bars demo.
function tankArtwork(ctx, camera) {
    const { clamp } = Arena, ease = q => q * q * (3 - 2 * q), easeOut = q => 1 - (1 - q) ** 3;
    const MISSILE_COOLDOWN = 1100, SHIELD_DEPLOY = 220, SHIELD_HOLD = 1500, SHIELD_RETRACT = 220;
    const CUT_PREP = 320, CUT_HOLD = 120, CUT_STRIKE = 180, CUT_LENGTH = 108;
    function drawTreads(p, isMe, t, alpha = 1) { const x = p.x - camera.x, y = p.y - camera.y, angle = p.base, scroll = p.phase; ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(angle); for (const yy of [-30, 13]) {
        ctx.beginPath();
        ctx.roundRect(-33, yy, 66, 17, 8.5);
        ctx.fillStyle = isMe ? "#2aa7df" : "#d95f59";
        ctx.fill();
        ctx.strokeStyle = isMe ? "#187ba7" : "#a94440";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(-29, yy + 4, 58, 9, 4.5);
        ctx.fillStyle = isMe ? "#218fbd" : "#c94e49";
        ctx.fill();
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-31, yy + 2, 62, 13, 6);
        ctx.clip();
        const phase = ((scroll % 13) + 13) % 13;
        for (let xx = -31 + phase; xx <= 31; xx += 13) {
            ctx.strokeStyle = isMe ? "rgba(16,103,145,.72)" : "rgba(130,45,42,.72)";
            ctx.lineWidth = 3;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(xx, yy + 3.5);
            ctx.lineTo(xx, yy + 13.5);
            ctx.stroke();
        }
        ctx.restore();
    } ctx.beginPath(); ctx.roundRect(-21, -18, 42, 36, 11); ctx.fillStyle = isMe ? "#2498c9" : "#c94e49"; ctx.fill(); ctx.strokeStyle = isMe ? "#187ba7" : "#a94440"; ctx.lineWidth = 4; ctx.stroke(); ctx.restore(); }
    function drawMissileSpriteLocal(x = 0, y = 0, scale = 1) { ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.globalAlpha *= 0.22; ctx.fillStyle = "#6b6b6b"; ctx.beginPath(); ctx.moveTo(-18, -4); ctx.lineTo(-28, 0); ctx.lineTo(-18, 4); ctx.closePath(); ctx.fill(); ctx.globalAlpha /= 0.22; ctx.fillStyle = "#777"; ctx.strokeStyle = "#555"; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-13, -7, 25, 14, 6); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#d9a52f"; ctx.beginPath(); ctx.moveTo(12, -7); ctx.lineTo(21, 0); ctx.lineTo(12, 7); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "#a66f18"; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); }
    function drawCanister(p, isMe, t) { const x = p.x - camera.x, y = p.y - camera.y, a = p.angle; ctx.save(); ctx.translate(x, y); ctx.rotate(a); const cy = -40, rear = -18, front = 26, h = 18; ctx.fillStyle = "#4f5960"; ctx.beginPath(); ctx.roundRect(-10, cy + 7, 16, 13, 5); ctx.fill(); ctx.fillStyle = isMe ? "#187ba7" : "#a94440"; ctx.beginPath(); ctx.roundRect(rear, cy - h / 2, front - rear, h, 7); ctx.fill(); ctx.fillStyle = "#35454c"; ctx.beginPath(); ctx.roundRect(rear + 4, cy - 6, front - rear - 7, 12, 5); ctx.fill(); const lm = p.lastMissile, prog = clamp((t - lm) / MISSILE_COOLDOWN, 0, 1); if (prog > 0.08) {
        const rt = clamp((prog - 0.08) / 0.92, 0, 1), rx = ease(rt), al = clamp((rt - 0.03) / 0.25, 0, 1);
        ctx.save();
        ctx.globalAlpha *= al;
        drawMissileSpriteLocal(-18 + 26 * rx, cy, 1);
        ctx.restore();
    } ctx.fillStyle = isMe ? "#2aa7df" : "#d95f59"; ctx.beginPath(); ctx.roundRect(rear + 1, cy - h / 2 + 1, front - rear - 3, 4, 3); ctx.fill(); ctx.beginPath(); ctx.roundRect(rear + 1, cy + h / 2 - 5, front - rear - 3, 4, 3); ctx.fill(); ctx.restore(); }
    function drawTank(p, isMe, t, alpha = 1) { drawTreads(p, isMe, t, alpha); const x = p.x - camera.x, y = p.y - camera.y, a = p.angle; ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(a); let recoil = 0; const shot = p.shotAt; if (t - shot < 210)
        recoil = Math.max(0, Math.sin(((t - shot) / 210) * Math.PI)) * 5; ctx.fillStyle = "#777"; ctx.fillRect(-recoil, -11, 55, 22); ctx.strokeStyle = "#555"; ctx.lineWidth = 3; ctx.strokeRect(-recoil, -11, 55, 22); ctx.restore(); ctx.save(); ctx.globalAlpha *= alpha; drawCanister(p, isMe, t); ctx.restore(); ctx.save(); ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fillStyle = isMe ? "#2aa7df" : "#d95f59"; ctx.fill(); ctx.strokeStyle = isMe ? "#187ba7" : "#a94440"; ctx.lineWidth = 4; ctx.stroke(); ctx.restore(); if (alpha < 1)
        return; ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(x - 35, y - 49, 70, 7); ctx.fillStyle = "#63b96b"; ctx.fillRect(x - 35, y - 49, 70 * (p.hp / Arena.maxHP(p)), 7); }
    function drawAegis(p, t, isMe) { if (t >= p.rEnd)
        return; const x = p.x - camera.x, y = p.y - camera.y, a = p.angle; const elapsed = t - (p.rEnd - 1940); let rise = 1, sa = 1; if (elapsed < SHIELD_DEPLOY) {
        const q = clamp(elapsed / SHIELD_DEPLOY, 0, 1);
        rise = ease(q);
        sa = clamp((q - 0.48) / 0.52, 0, 1);
    }
    else if (elapsed > SHIELD_DEPLOY + SHIELD_HOLD) {
        const q = clamp((elapsed - SHIELD_DEPLOY - SHIELD_HOLD) / SHIELD_RETRACT, 0, 1);
        rise = 1 - ease(q);
        sa = 1 - q;
    } ctx.save(); ctx.translate(x, y); ctx.rotate(a); const hx = -6, hy = -4, hs = 22, open = ease(clamp(rise / 0.42, 0, 1)), gap = 12 * open; ctx.globalAlpha = clamp(rise / 0.16, 0, 1); ctx.fillStyle = "#263a43"; ctx.strokeStyle = "#105d82"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(hx - hs / 2, hy - hs / 2, hs, hs, 3); ctx.fill(); ctx.stroke(); ctx.fillStyle = isMe ? "#2aa7df" : "#d95f59"; ctx.beginPath(); ctx.roundRect(hx - hs / 2 - gap, hy - hs / 2, hs / 2, hs, 3); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.roundRect(hx + gap, hy - hs / 2, hs / 2, hs, 3); ctx.fill(); ctx.stroke(); const pr = clamp((rise - 0.18) / 0.82, 0, 1), px = hx + 15 * pr, sc = 0.14 + 0.62 * ease(pr); ctx.save(); ctx.translate(px, hy); ctx.scale(sc, sc); ctx.globalAlpha = clamp(pr * 1.35, 0, 1); ctx.fillStyle = "#59656a"; ctx.strokeStyle = "#3f484c"; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-15, -11, 18, 22, 6); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#68777e"; ctx.strokeStyle = "#4f5960"; ctx.beginPath(); ctx.roundRect(-4, -18, 31, 36, 9); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(23, 0, 8, 0, Math.PI * 2); ctx.fillStyle = "#35454c"; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(24, 0, 4.5, 0, Math.PI * 2); ctx.fillStyle = "#79d6ee"; ctx.fill(); ctx.restore(); if (sa > 0) {
        const emitter = px + 29 * sc, sx = 96, hh = 57;
        ctx.globalAlpha = sa * 0.14;
        ctx.fillStyle = "#6ed0ec";
        ctx.beginPath();
        ctx.moveTo(emitter, hy);
        ctx.lineTo(sx, -hh + 7);
        ctx.lineTo(sx, hh - 7);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = sa * 0.7;
        ctx.fillStyle = "rgba(42,167,223,.66)";
        ctx.strokeStyle = "rgba(24,123,167,.95)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(sx, -hh, 14, hh * 2, 5);
        ctx.fill();
        ctx.stroke();
        ctx.globalAlpha = sa * 0.88;
        ctx.strokeStyle = "rgba(205,242,255,.88)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx + 7, -hh + 9);
        ctx.lineTo(sx + 7, hh - 9);
        ctx.stroke();
    } ctx.restore(); }
    function drawCut(p, t) { const age = t - (p.eEnd - 760), x = p.x - camera.x, y = p.y - camera.y; if (age < CUT_PREP) {
        const q = age / CUT_PREP, a = p.cutAngle + Math.PI * ease(q);
        drawSword(x, y, a, 0.12 + 0.28 * q);
    }
    else if (age < CUT_PREP + CUT_HOLD) {
        drawSword(x, y, p.cutAngle + Math.PI, 0.68);
    }
    else if (age < CUT_PREP + CUT_HOLD + CUT_STRIKE) {
        const q = (age - CUT_PREP - CUT_HOLD) / CUT_STRIKE, a = p.cutAngle + Math.PI - Math.PI * easeOut(q);
        drawSword(x, y, a, 1);
        ctx.save();
        ctx.globalAlpha = 0.55 * (1 - q);
        ctx.strokeStyle = "#2aa7df";
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.arc(x, y, CUT_LENGTH + 18, p.cutAngle - Math.PI / 2, p.cutAngle + Math.PI / 2);
        ctx.stroke();
        ctx.restore();
    } }
    function drawSword(x, y, a, alpha) { ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = "#68777e"; ctx.fillRect(24, -7, 25, 14); ctx.strokeStyle = "#4f5960"; ctx.lineWidth = 3; ctx.strokeRect(24, -7, 25, 14); ctx.fillStyle = "#2aa7df"; ctx.fillRect(43, -15, 8, 30); ctx.strokeStyle = "#187ba7"; ctx.strokeRect(43, -15, 8, 30); ctx.globalAlpha *= 0.72; ctx.beginPath(); ctx.moveTo(49, -8); ctx.lineTo(108, -7); ctx.lineTo(130, 0); ctx.lineTo(108, 7); ctx.lineTo(49, 8); ctx.closePath(); ctx.fillStyle = "#2aa7df"; ctx.fill(); ctx.stroke(); ctx.restore(); }
    return { drawTank, drawAegis, drawCut, drawMissileSpriteLocal };
}
