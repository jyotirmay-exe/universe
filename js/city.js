/* FlowState city renderer - 2D top-down Canvas map: roads, plots, buildings, traffic, weather, day/night */
(function (root) {
  const FS = (root.FS = root.FS || {});
  const E = FS.engine, L = E.layout, P = L.PITCH;
  const T = 40; // px per tile at zoom 1
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hsh = (n) => { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
  const _c = {};
  const rgb = (hex) => _c[hex] || (_c[hex] = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);
  const rgba = (hex, a) => { const c = rgb(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
  const shade = (hex, t) => { const c = rgb(hex); const f = t > 0 ? 255 : 0, k = Math.abs(t); return `rgb(${(c[0] + (f - c[0]) * k) | 0},${(c[1] + (f - c[1]) * k) | 0},${(c[2] + (f - c[2]) * k) | 0})`; };
  const RC = { common: '#94A3B8', rare: '#438BFF', epic: '#A855F7', legendary: '#FBBF24' };

  /* ---------- day / night ---------- */
  function lightAt(mode, now) {
    let h;
    if (mode === 'real') { const d = new Date(); h = d.getHours() + d.getMinutes() / 60; }
    else if (mode === 'sim') h = ((now / 1000) / 240 * 24) % 24;
    else h = { day: 13, dusk: 18.6, night: 1 }[mode] != null ? { day: 13, dusk: 18.6, night: 1 }[mode] : 1;
    const pts = [[0, 1], [5, 0.95], [6.5, 0.5], [8, 0.05], [17, 0.05], [18.5, 0.45], [20, 0.85], [22, 1], [24, 1]];
    let dark = 1;
    for (let i = 0; i < pts.length - 1; i++) if (h >= pts[i][0] && h <= pts[i + 1][0]) { dark = lerp(pts[i][1], pts[i + 1][1], (h - pts[i][0]) / (pts[i + 1][0] - pts[i][0])); break; }
    const warm = Math.max(0, 1 - Math.abs(h - 18.4) / 1.8, 1 - Math.abs(h - 6.9) / 1.4);
    return { h, dark, warm };
  }

  /* ---------- building drawing (also used for reward + collection previews) ---------- */
  function lights(ctx, x, y, w, h, seed, o, col, step, dens) {
    const nx = Math.max(1, Math.floor(w / step)), ny = Math.max(1, Math.floor(h / step));
    const sw = w / nx, sh = h / ny, tk = (o.t / 900) | 0;
    ctx.fillStyle = rgba(col, 0.3 + 0.65 * o.N);
    for (let gx = 0; gx < nx; gx++) for (let gy = 0; gy < ny; gy++) {
      const v = hsh(seed + gx * 73856 + gy * 19349);
      if (v > dens) continue;
      if (o.flick && ((v * 977) | 0) % 29 === (tk % 29)) continue;
      ctx.fillRect(x + gx * sw + sw * 0.28, y + gy * sh + sh * 0.28, sw * 0.44, sh * 0.44);
    }
  }
  function drawBuilding(ctx, b, px, py, pw, ph, o) {
    const d = E.design(b.design) || E.DESIGNS[0];
    const [base, ac, ac2] = d.pal;
    const m = Math.max(1.5, pw * 0.03) + (o.pad || 0);
    const x = px + m, y = py + m, w = pw - 2 * m, h = ph - 2 * m;
    const cx = x + w / 2, cy = y + h / 2, mn = Math.min(w, h), t = o.t, seed = b.seed | 0;
    const N = o.N; const oo = Object.assign({}, o);
    // cast shadow (longer for taller buildings, weaker at night)
    const sl = d.h * 2.4 * (pw / T);
    ctx.fillStyle = `rgba(0,0,0,${0.34 - o.dark * 0.14})`;
    ctx.fillRect(x + sl, y + sl, w, h);
    ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
    const tier = (n, f) => { const i = mn * f * n; ctx.fillStyle = shade(base, 0.05 + 0.05 * n); ctx.fillRect(x + i, y + i, w - 2 * i, h - 2 * i); return i; };
    const s = d.style;
    if (s === 'block' || s === 'arcology') {
      const i = tier(1, 0.1); const n = s === 'arcology' ? 2 : 1;
      if (s === 'arcology') { tier(2, 0.1); ctx.fillStyle = rgba('#34d399', 0.55); for (let k = 0; k < 7; k++) ctx.fillRect(x + hsh(seed + k) * (w - 8), y + hsh(seed + k * 9) * (h - 8), mn * 0.14, mn * 0.1); }
      if (o.detail) lights(ctx, x + i, y + i, w - 2 * i, h - 2 * i, seed, oo, ac2, mn / 7, 0.55);
      ctx.fillStyle = rgba(ac, 0.5 + 0.5 * N); ctx.fillRect(x, y, w, 3);
      ctx.fillStyle = '#0a1020'; ctx.fillRect(x + w * 0.62, y + h * 0.6, mn * 0.14 * n, mn * 0.14);
    } else if (s === 'capsule') {
      const nx = Math.max(2, Math.round(w / 13)), ny = Math.max(1, Math.round(h / 13)), cw = w / nx, ch = h / ny;
      for (let a = 0; a < nx; a++) for (let c = 0; c < ny; c++) {
        ctx.fillStyle = shade(base, 0.1); ctx.fillRect(x + a * cw + 1.5, y + c * ch + 1.5, cw - 3, ch - 3);
        if (hsh(seed + a * 31 + c * 7) < 0.6 && (!o.flick || (((t / 1100) | 0) + a + c) % 13)) { ctx.fillStyle = rgba(a % 2 ? ac : ac2, 0.4 + 0.6 * N); ctx.fillRect(x + a * cw + cw * 0.3, y + c * ch + ch * 0.3, cw * 0.4, ch * 0.35); }
      }
    } else if (s === 'arcade') {
      const sw = Math.max(4, mn * 0.12);
      for (let k = 0; k * sw < w; k++) { ctx.fillStyle = k % 2 ? rgba(ac, 0.7) : rgba(ac2, 0.5); ctx.fillRect(x + k * sw, y, Math.min(sw, w - k * sw), h * 0.45); }
      ctx.fillStyle = shade(base, 0.08); ctx.fillRect(x, y + h * 0.45, w, h * 0.55);
      const on = !o.flick || (((t / 500) | 0) + (seed % 7)) % 9 !== 0;
      ctx.fillStyle = rgba(ac2, on ? 0.45 + 0.55 * N : 0.15); ctx.fillRect(x + w * 0.2, y + h * 0.58, w * 0.6, h * 0.22);
      if (o.detail) lights(ctx, x, y + h * 0.45, w, h * 0.12, seed, oo, ac, 5, 0.7);
    } else if (s === 'substation') {
      tier(1, 0.08);
      for (let k = 0; k < 2; k++) { const r = mn * 0.2; ctx.beginPath(); ctx.arc(x + w * (0.3 + k * 0.4), cy, r, 0, 7); ctx.fillStyle = '#0a1020'; ctx.fill(); ctx.strokeStyle = rgba(ac, 0.6 + 0.4 * N * Math.sin(t / 260 + k)); ctx.lineWidth = 2; ctx.stroke(); }
      ctx.fillStyle = rgba('#fbbf24', 0.6); for (let k = 0; k < w; k += 6) ctx.fillRect(x + k, y + h - 3, 3, 3);
    } else if (s === 'transit') {
      ctx.fillStyle = shade(base, 0.08); ctx.fillRect(x + 2, y + h * 0.25, w - 4, h * 0.5);
      ctx.strokeStyle = rgba(ac, 0.5 + 0.4 * N); ctx.lineWidth = 1.5;
      const long = w >= h;
      for (let k = 0; k < 2; k++) { ctx.beginPath(); if (long) { ctx.moveTo(x, cy + (k - 0.5) * h * 0.2); ctx.lineTo(x + w, cy + (k - 0.5) * h * 0.2); } else { ctx.moveTo(cx + (k - 0.5) * w * 0.2, y); ctx.lineTo(cx + (k - 0.5) * w * 0.2, y + h); } ctx.stroke(); }
      const pp = ((t / 2400) % 1); ctx.fillStyle = rgba(ac2, 0.9); if (long) ctx.fillRect(x + pp * (w - 10), cy - 3, 10, 6); else ctx.fillRect(cx - 3, y + pp * (h - 10), 6, 10);
    } else if (s === 'tower') {
      tier(1, 0.07); tier(2, 0.07); const i = tier(3, 0.07);
      if (o.detail) lights(ctx, x + 3, y + 3, w - 6, h - 6, seed, oo, ac2, mn / 8, 0.35);
      ctx.beginPath(); ctx.arc(cx, cy, mn * 0.22, 0, 7); ctx.fillStyle = shade(base, 0.2); ctx.fill(); ctx.strokeStyle = rgba(ac, 0.7 + 0.3 * N); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = rgba(ac2, 0.9); ctx.fillRect(cx - 1, cy - mn * 0.12, 2, mn * 0.24); ctx.fillRect(cx - mn * 0.07, cy - 1, mn * 0.14, 2);
      if (((t / 700) | 0) % 2) { ctx.fillStyle = '#ff3355'; ctx.fillRect(x + i, y + i, 3, 3); }
    } else if (s === 'lab') {
      ctx.beginPath(); ctx.arc(cx, cy, mn * 0.4, 0, 7); const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, mn * 0.4); g.addColorStop(0, rgba(ac, 0.55 + 0.3 * N)); g.addColorStop(1, shade(base, 0.12)); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(ac2, 0.8); ctx.lineWidth = 1.4;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(cx, cy, mn * 0.36, mn * 0.12, t / 1800 + k * 1.05, 0, 7); ctx.stroke(); }
      if (o.detail) lights(ctx, x, y, w, 6, seed, oo, ac, 6, 0.8);
    } else if (s === 'club') {
      const n = 4, cw = w / n, ch = h / n;
      for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) { const k = (a + c + ((t / 350) | 0)) % 3; ctx.fillStyle = rgba(k === 0 ? ac : k === 1 ? ac2 : '#00e5ff', (0.25 + 0.5 * N) * (o.flick ? 1 : 0.7)); ctx.fillRect(x + a * cw + 1, y + c * ch + 1, cw - 2, ch - 2); }
      ctx.strokeStyle = rgba('#fff', 0.5); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, mn * (0.18 + 0.1 * Math.sin(t / 300)), 0, 7); ctx.stroke();
    } else if (s === 'spire') {
      const c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(c[k][0], c[k][1]); ctx.lineTo(c[(k + 1) % 4][0], c[(k + 1) % 4][1]); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fillStyle = shade(base, 0.05 + k * 0.08); ctx.fill(); ctx.strokeStyle = rgba(ac, 0.4 + 0.4 * N); ctx.lineWidth = 1; ctx.stroke(); }
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, mn * 0.3); g.addColorStop(0, rgba(ac2, 0.9 * (0.5 + 0.5 * N))); g.addColorStop(1, rgba(ac2, 0)); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    } else if (s === 'mall') {
      tier(1, 0.06); const ix = x + w * 0.12, iy = y + h * 0.18, iw = w * 0.76, ih = h * 0.64;
      ctx.fillStyle = rgba('#00e5ff', 0.14 + 0.2 * N); ctx.fillRect(ix, iy, iw, ih);
      ctx.strokeStyle = rgba('#00e5ff', 0.35); ctx.lineWidth = 1; ctx.beginPath(); for (let k = 1; k < 6; k++) { ctx.moveTo(ix + iw * k / 6, iy); ctx.lineTo(ix + iw * k / 6, iy + ih); } ctx.stroke();
      ctx.fillStyle = rgba(ac2, 0.4 + 0.5 * N * (0.6 + 0.4 * Math.sin(t / 400))); ctx.fillRect(ix, y + 2, iw, 3);
    } else if (s === 'plant') {
      for (let k = 0; k < 2; k++) {
        const tx = x + w * (0.3 + k * 0.4), r = mn * 0.2;
        ctx.beginPath(); ctx.arc(tx, cy, r, 0, 7); ctx.fillStyle = '#0a1020'; ctx.fill(); ctx.strokeStyle = rgba(ac2, 0.7); ctx.lineWidth = 2; ctx.stroke();
        for (let q = 0; q < 3; q++) { const ph = ((t / 2600) + q / 3 + k * 0.3) % 1; ctx.beginPath(); ctx.arc(tx + ph * 6, cy - ph * 6, r * (0.5 + ph * 0.7), 0, 7); ctx.fillStyle = rgba('#e2e8f0', 0.28 * (1 - ph)); ctx.fill(); }
      }
      ctx.fillStyle = rgba(ac, 0.5 + 0.4 * N); ctx.fillRect(x, y + h - 3, w, 3);
    } else if (s === 'colosseum') {
      ctx.beginPath(); ctx.arc(cx, cy, mn * 0.48, 0, 7); ctx.fillStyle = shade(base, 0.1); ctx.fill(); ctx.strokeStyle = rgba(ac, 0.6 + 0.4 * N); ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, mn * 0.28, 0, 7); const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, mn * 0.28); g.addColorStop(0, rgba(ac2, 0.95)); g.addColorStop(1, rgba(ac, 0.3 + 0.3 * N)); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba('#fff', 0.2); ctx.lineWidth = 1; ctx.beginPath(); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283 + t / 5000; ctx.moveTo(cx + Math.cos(a) * mn * 0.29, cy + Math.sin(a) * mn * 0.29); ctx.lineTo(cx + Math.cos(a) * mn * 0.47, cy + Math.sin(a) * mn * 0.47); } ctx.stroke();
    } else if (s === 'array') {
      const n = 4;
      for (let k = 0; k < n; k++) { const dx = x + w * (0.25 + (k % 2) * 0.5), dy = y + h * (0.28 + (k >> 1) * 0.44), r = mn * 0.2; ctx.beginPath(); ctx.arc(dx, dy, r, 0, 7); ctx.fillStyle = shade(base, 0.18); ctx.fill(); ctx.strokeStyle = rgba(ac, 0.8); ctx.lineWidth = 1.4; ctx.stroke(); const a = t / 1500 + k * 1.7; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx + Math.cos(a) * r * 0.95, dy + Math.sin(a) * r * 0.95); ctx.strokeStyle = rgba(ac2, 0.9); ctx.stroke(); }
    } else if (s === 'elevator') {
      ctx.beginPath(); ctx.arc(cx, cy, mn * 0.48, 0, 7); ctx.fillStyle = shade(base, 0.08); ctx.fill(); ctx.strokeStyle = rgba(ac, 0.8); ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = rgba(ac, 0.45); ctx.lineWidth = 1.5; ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * mn * 0.46, cy + Math.sin(a) * mn * 0.46); } ctx.stroke();
      ctx.setLineDash([6, 8]); ctx.lineDashOffset = -t / 60; ctx.strokeStyle = rgba(ac2, 0.9); ctx.beginPath(); ctx.arc(cx, cy, mn * 0.34, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, mn * 0.18); g.addColorStop(0, '#fff'); g.addColorStop(1, rgba(ac2, 0.2 + 0.5 * N)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, mn * 0.18, 0, 7); ctx.fill();
    } else if (s === 'singularity') {
      ctx.beginPath(); ctx.arc(cx, cy, mn * 0.49, 0, 7); ctx.fillStyle = '#05030c'; ctx.fill();
      const g = ctx.createRadialGradient(cx, cy, mn * 0.12, cx, cy, mn * 0.48); g.addColorStop(0, '#000'); g.addColorStop(0.35, rgba('#fbbf24', 0.95)); g.addColorStop(0.65, rgba('#a855f7', 0.7)); g.addColorStop(1, rgba('#a855f7', 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, mn * 0.48, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, mn * 0.14, 0, 7); ctx.fillStyle = '#000'; ctx.fill();
      ctx.strokeStyle = rgba('#fff', 0.8); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, mn * 0.3, t / 700, t / 700 + 1.2); ctx.stroke();
    } else if (s === 'gate') {
      tier(1, 0.05); ctx.fillStyle = rgba('#fbbf24', 0.5 + 0.4 * N); for (let k = 0; k < 8; k++) { ctx.fillRect(x + 4 + k * (w - 8) / 8, y + h - 5, 3, 3); ctx.fillRect(x + 4 + k * (w - 8) / 8, y + 3, 3, 3); }
      ctx.fillStyle = shade(ac, -0.2); ctx.fillRect(x + w * 0.16, y + h * 0.2, w * 0.12, h * 0.6); ctx.fillRect(x + w * 0.72, y + h * 0.2, w * 0.12, h * 0.6);
      ctx.fillStyle = rgba(ac, 0.9); ctx.fillRect(x + w * 0.08, y + h * 0.3, w * 0.84, h * 0.12); ctx.fillStyle = rgba(ac2, 0.9); ctx.fillRect(x + w * 0.14, y + h * 0.5, w * 0.72, h * 0.06);
      ctx.strokeStyle = rgba(ac2, 0.7 + 0.3 * N); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 0; k <= 20; k++) { const px2 = x + w * k / 20, py2 = cy + h * 0.16 + Math.sin(k * 0.9 + t / 400) * h * 0.06; k ? ctx.lineTo(px2, py2) : ctx.moveTo(px2, py2); } ctx.stroke();
    } else if (s === 'cathedral') {
      ctx.fillStyle = shade(base, 0.1); ctx.fillRect(cx - w * 0.16, y + 3, w * 0.32, h - 6); ctx.fillRect(x + 3, cy - h * 0.16, w - 6, h * 0.32);
      ctx.strokeStyle = rgba(ac, 0.7 + 0.3 * N); ctx.lineWidth = 1.5; ctx.strokeRect(cx - w * 0.16, y + 3, w * 0.32, h - 6); ctx.strokeRect(x + 3, cy - h * 0.16, w - 6, h * 0.32);
      [[cx, y + 5], [cx, y + h - 5], [x + 5, cy], [x + w - 5, cy]].forEach((p, k) => { const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], mn * 0.14); g.addColorStop(0, rgba(k % 2 ? ac2 : ac, 0.95)); g.addColorStop(1, rgba(ac, 0)); ctx.fillStyle = g; ctx.fillRect(p[0] - mn * 0.15, p[1] - mn * 0.15, mn * 0.3, mn * 0.3); });
      const hue = (t / 12) % 360; ctx.beginPath(); ctx.arc(cx, cy, mn * 0.13, 0, 7); ctx.fillStyle = `hsla(${hue},90%,65%,${0.5 + 0.4 * N})`; ctx.fill();
    }
    // neon edge + rarity treatment
    ctx.strokeStyle = rgba(ac, 0.5 + 0.5 * N); ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    rarityFx(ctx, b.rarity || d.rar, x, y, w, h, t, o.detail);
  }
  function rarityFx(ctx, rar, x, y, w, h, t, detail) {
    if (rar === 'common') return;
    const col = RC[rar]; const pulse = 0.5 + 0.5 * Math.sin(t / 420);
    ctx.lineWidth = 1.5;
    if (rar === 'rare') {
      ctx.strokeStyle = rgba(col, 0.9); ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
    } else if (rar === 'epic') {
      ctx.strokeStyle = rgba(col, 0.5 + 0.5 * pulse); ctx.lineWidth = 2; ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
      ctx.strokeStyle = rgba(col, 0.25 * pulse); ctx.lineWidth = 4; ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
    } else {
      ctx.strokeStyle = rgba('#fbbf24', 0.6 + 0.4 * pulse); ctx.lineWidth = 2; ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
      ctx.strokeStyle = rgba('#ec4899', 0.3 + 0.3 * (1 - pulse)); ctx.lineWidth = 3; ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);
      if (detail) {
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        const sx = x + ((t / 1800) % 1.6 - 0.3) * (w + h); const g = ctx.createLinearGradient(sx - 20, y, sx + 20, y + h * 0.6);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,240,180,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); ctx.restore();
        const ph = (t / 2200) % 1; ctx.strokeStyle = rgba('#fbbf24', 0.5 * (1 - ph)); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, Math.max(w, h) * (0.6 + ph * 0.9), 0, 7); ctx.stroke();
      }
    }
    if (detail) { // corner brackets
      ctx.strokeStyle = rgba(col, 1); ctx.lineWidth = 2; const k = Math.min(w, h) * 0.22;
      [[x - 2, y - 2, 1, 1], [x + w + 2, y - 2, -1, 1], [x - 2, y + h + 2, 1, -1], [x + w + 2, y + h + 2, -1, -1]].forEach((c) => { ctx.beginPath(); ctx.moveTo(c[0] + c[2] * k, c[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + c[3] * k); ctx.stroke(); });
    }
  }
  // small standalone preview of a design (reward reveal, collection)
  function drawPreview(canvas, designKey, rarity, size) {
    const dpr = Math.min(2, root.devicePixelRatio || 1), d = E.design(designKey); if (!d) return;
    const [fw, fh] = d.fp[0]; const px = size || 120;
    canvas.width = canvas.height = px * dpr; canvas.style.width = canvas.style.height = px + 'px';
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const u = (px * 0.8) / Math.max(fw, fh);
    ctx.fillStyle = '#0d1324'; ctx.fillRect(0, 0, px, px);
    ctx.strokeStyle = 'rgba(0,229,255,.12)'; for (let k = 0; k < px; k += 10) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k, px); ctx.moveTo(0, k); ctx.lineTo(px, k); ctx.stroke(); }
    const bw = u * fw, bh = u * fh;
    const render = (t) => { ctx.save(); ctx.translate((px - bw) / 2, (px - bh) / 2); drawBuilding(ctx, { design: designKey, rarity, seed: 4242 }, 0, 0, bw, bh, { t, N: 1, dark: 0.6, detail: true, flick: false }); ctx.restore(); };
    render(1000);
    return render;
  }

  /* ---------- the map view ---------- */
  class CityView {
    constructor(canvas, opts) {
      this.c = canvas; this.ctx = canvas.getContext('2d');
      this.o = Object.assign({ interactive: true, onSelect: null, maxFit: 1.5 }, opts);
      this.cam = { x: 0, y: 0, z: 1 }; this.goal = { x: 0, y: 0, z: 1 };
      this.veh = []; this.fly = []; this.rain = []; this.parts = [];
      this.selected = null; this.cons = null; this.dirty = true; this.running = false; this.last = 0;
      this.W = 300; this.H = 200; this.flash = 0; this.nextFly = 2; this.nextBolt = 6; this.tileKey = '';
      this.ptrs = new Map(); this.moved = 0; this.fitted = false;
      this.loop = this.loop.bind(this);
      this.ro = new ResizeObserver(() => requestAnimationFrame(() => this.resize())); this.ro.observe(canvas.parentElement || canvas);
      if (this.o.interactive) this.bind();
      this.resize();
    }
    st() { return FS.store.state; }
    anim() { const a = this.st().settings.ambience; return a.animations && !(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    start() { if (this.running) return; this.running = true; this.dirty = true; this.raf = requestAnimationFrame(this.loop); }
    stop() { this.running = false; cancelAnimationFrame(this.raf); }
    destroy() { this.stop(); this.ro.disconnect(); }
    resize() {
      const r = (this.c.parentElement || this.c).getBoundingClientRect();
      this.W = Math.max(50, r.width); this.H = Math.max(50, r.height); this.dpr = Math.min(2, root.devicePixelRatio || 1);
      this.c.width = this.W * this.dpr; this.c.height = this.H * this.dpr; this.c.style.width = this.W + 'px'; this.c.style.height = this.H + 'px';
      if (!this.fitted || !this.o.interactive) this.fit(true); this.dirty = true;
    }
    geo() {
      const S = this.st(); if (this.gk === S.city.unlocked) return this.g;
      this.gk = S.city.unlocked; const b = L.cityBounds(S);
      this.g = { ...b, x0: b.minBx * P, x1: (b.maxBx + 1) * P + 1, y0: b.minBy * P, y1: (b.maxBy + 1) * P + 1, blocks: L.SPIRAL.slice(0, S.city.unlocked) };
      return this.g;
    }
    fit(snap) {
      const g = this.geo(); const bw = (g.x1 - g.x0 + 2) * T, bh = (g.y1 - g.y0 + 2) * T;
      const z = clamp(Math.min(this.W / bw, this.H / bh) * 0.92, 0.12, this.o.maxFit);
      this.goal = { x: (g.x0 + g.x1) / 2 * T, y: (g.y0 + g.y1) / 2 * T, z }; if (snap || !this.anim()) this.cam = { ...this.goal }; this.fitted = true; this.dirty = true;
    }
    flyTo(tx, ty, z) { this.goal = { x: tx * T, y: ty * T, z: clamp(z || this.goal.z, 0.12, 3) }; if (!this.anim()) this.cam = { ...this.goal }; this.dirty = true; }
    focusBlock(i) { const [bx, by] = L.SPIRAL[i]; this.flyTo(bx * P + 3.5, by * P + 3.5, Math.max(this.goal.z, 1)); }
    zoomBy(f, sx, sy) {
      const z0 = this.goal.z, z1 = clamp(z0 * f, 0.12, 3);
      if (sx != null) { const wx = (sx - this.W / 2) / z0 + this.goal.x; const wy = (sy - this.H / 2) / z0 + this.goal.y; this.goal.x = wx - (sx - this.W / 2) / z1; this.goal.y = wy - (sy - this.H / 2) / z1; }
      this.goal.z = z1; if (!this.anim()) this.cam = { ...this.goal }; this.dirty = true;
    }
    select(b) { this.selected = b ? b.id : null; this.dirty = true; if (this.o.onSelect) this.o.onSelect(b || null); }
    construct(b, done) {
      this.cons = { b, start: performance.now(), done, dur: this.anim() ? 4200 : 600 };
      this.flyTo(b.x + b.w / 2, b.y + b.h / 2, 1.7); this.dirty = true;
    }
    bind() {
      const c = this.c;
      c.style.touchAction = 'none';
      c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); this.ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); this.moved = 0; this.pd = this.ptrs.size === 1 ? { x: e.offsetX, y: e.offsetY } : null; });
      c.addEventListener('pointermove', (e) => {
        const p = this.ptrs.get(e.pointerId);
        if (!p) { const b = this.hit(e.offsetX, e.offsetY); c.style.cursor = b ? 'pointer' : 'grab'; return; }
        if (this.ptrs.size === 2) {
          const [a, b2] = [...this.ptrs.values()]; const d0 = Math.hypot(a.x - b2.x, a.y - b2.y);
          p.x = e.offsetX; p.y = e.offsetY; const [a1, b1] = [...this.ptrs.values()]; const d1 = Math.hypot(a1.x - b1.x, a1.y - b1.y);
          if (d0 > 0) this.zoomBy(d1 / d0, (a1.x + b1.x) / 2, (a1.y + b1.y) / 2); this.moved = 99; return;
        }
        const dx = e.offsetX - p.x, dy = e.offsetY - p.y; p.x = e.offsetX; p.y = e.offsetY; this.moved += Math.abs(dx) + Math.abs(dy);
        this.goal.x -= dx / this.goal.z; this.goal.y -= dy / this.goal.z; this.cam.x = this.goal.x; this.cam.y = this.goal.y; this.dirty = true; c.style.cursor = 'grabbing';
      });
      const up = (e) => {
        const wasTap = this.ptrs.size === 1 && this.moved < 6 && e.type === 'pointerup';
        this.ptrs.delete(e.pointerId);
        if (wasTap) this.select(this.hit(e.offsetX, e.offsetY));
      };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
    }
    hit(sx, sy) {
      const S = this.st(); const k = S.buildings.length + ':' + (S.buildings.length ? S.buildings[S.buildings.length - 1].id : '');
      if (k !== this.tileKey) { this.tiles = new Map(); S.buildings.forEach((b) => L.cellsOf(b).forEach((c) => this.tiles.set(c, b))); this.tileKey = k; }
      const wx = (sx - this.W / 2) / this.cam.z + this.cam.x, wy = (sy - this.H / 2) / this.cam.z + this.cam.y;
      return this.tiles.get(`${Math.floor(wx / T)},${Math.floor(wy / T)}`) || null;
    }
    /* ---- simulation ---- */
    rb(g) { return { xa: g.x0 + 0.5, xb: g.x1 - 0.5, ya: g.y0 + 0.5, yb: g.y1 - 0.5 }; }
    spawnVeh(g) {
      const h = Math.random() < 0.5; const cols = ['#00e5ff', '#ec4899', '#fbbf24', '#a855f7', '#34d399', '#e2e8f0'];
      const idx = h ? g.minBy + Math.floor(Math.random() * (g.maxBy - g.minBy + 2)) : g.minBx + Math.floor(Math.random() * (g.maxBx - g.minBx + 2));
      const r = this.rb(g);
      return { h, line: idx, pos: h ? lerp(r.xa, r.xb, Math.random()) : lerp(r.ya, r.yb, Math.random()), dir: Math.random() < 0.5 ? 1 : -1, spd: 1.4 + Math.random() * 2.2, col: cols[(Math.random() * cols.length) | 0] };
    }
    update(dt, now) {
      const S = this.st(), A = S.ambience || S.settings.ambience, g = this.geo(), z = this.cam.z;
      const r = this.rb(g);
      // camera easing
      const k = Math.min(1, dt * 5), c = this.cam, t = this.goal;
      c.x += (t.x - c.x) * k; c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * k;
      if (Math.abs(t.x - c.x) + Math.abs(t.y - c.y) > 0.4 || Math.abs(t.z - c.z) > 0.002) this.dirty = true;
      if (A.traffic) {
        const want = Math.min(44, 3 + S.city.unlocked * 3);
        while (this.veh.length < want) this.veh.push(this.spawnVeh(g));
        while (this.veh.length > want) this.veh.pop();
        for (const v of this.veh) {
          const prev = v.pos; v.pos += v.dir * v.spd * dt;
          const lo = v.h ? r.xa : r.ya, hi = v.h ? r.xb : r.yb;
          if (v.pos < lo || v.pos > hi) { v.pos = clamp(v.pos, lo, hi); v.dir *= -1; continue; }
          const cr = Math.floor(v.pos / P + 0.5 - 0.0001) * P + 0.5; // nearest intersection centre
          if ((prev - cr) * (v.pos - cr) < 0 && Math.abs(cr - v.pos) < 1 && Math.random() < 0.3) {
            const j = Math.round((cr - 0.5) / P); const maxIdx = v.h ? g.maxBx + 1 : g.maxBy + 1, minIdx = v.h ? g.minBx : g.minBy;
            if (j >= minIdx && j <= maxIdx) { const nl = v.line * P + 0.5; v.h = !v.h; v.line = j; v.pos = nl; const lim = v.h ? [r.xa, r.xb] : [r.ya, r.yb]; v.dir = nl <= lim[0] + 0.1 ? 1 : nl >= lim[1] - 0.1 ? -1 : Math.random() < 0.5 ? 1 : -1; }
          }
        }
      } else this.veh.length = 0;
      if (A.flying) {
        this.nextFly -= dt;
        if (this.nextFly <= 0 && this.fly.length < 3) {
          this.nextFly = 4 + Math.random() * 6; const cx = (g.x0 + g.x1) / 2 * T, cy = (g.y0 + g.y1) / 2 * T, R = Math.max(g.x1 - g.x0, g.y1 - g.y0) * T * 0.5 + 700;
          const a = Math.random() * 6.283, off = (Math.random() - 0.5) * R * 0.8, sp = 240 + Math.random() * 160;
          this.fly.push({ x: cx - Math.cos(a) * R - Math.sin(a) * off, y: cy - Math.sin(a) * R + Math.cos(a) * off, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: (2 * R) / sp, col: ['#00e5ff', '#ec4899', '#fbbf24'][(Math.random() * 3) | 0] });
        }
        for (const f of this.fly) { f.x += f.vx * dt; f.y += f.vy * dt; f.life -= dt; }
        this.fly = this.fly.filter((f) => f.life > 0);
      } else this.fly.length = 0;
      const wx = A.weather;
      if (wx === 'rain' || wx === 'storm') {
        while (this.rain.length < 150) this.rain.push({ x: Math.random() * this.W, y: Math.random() * this.H, l: 8 + Math.random() * 12, s: 520 + Math.random() * 300 });
        for (const d of this.rain) { d.y += d.s * dt; d.x -= d.s * 0.12 * dt; if (d.y > this.H) { d.y = -20; d.x = Math.random() * (this.W + 80); } }
      } else this.rain.length = 0;
      if (wx === 'storm') { this.nextBolt -= dt; if (this.nextBolt <= 0) { this.flash = 1; this.nextBolt = 5 + Math.random() * 9; } }
      this.flash = Math.max(0, this.flash - dt * 2.2);
      this.parts = this.parts.filter((p) => (p.life -= dt) > 0); this.parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; });
    }
    /* ---- drawing ---- */
    draw(now) {
      const S = this.st(), A = S.settings.ambience, g = this.geo(), ctx = this.ctx, z = this.cam.z, W = this.W, H = this.H;
      const anim = this.anim(); const tt = anim ? now : 0;
      const lt = lightAt(A.daynight, now); const dark = lt.dark;
      const N = A.lights ? 0.3 + 0.7 * dark : 0.2; const detail = z > 0.42;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = '#05070e'; ctx.fillRect(0, 0, W, H);
      ctx.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * (W / 2 - this.cam.x * z), this.dpr * (H / 2 - this.cam.y * z));
      const vx0 = this.cam.x - W / 2 / z, vy0 = this.cam.y - H / 2 / z, vx1 = this.cam.x + W / 2 / z, vy1 = this.cam.y + H / 2 / z;
      // frontier + ground
      ctx.fillStyle = '#080c18'; ctx.fillRect((g.x0 - 7) * T, (g.y0 - 7) * T, (g.x1 - g.x0 + 14) * T, (g.y1 - g.y0 + 14) * T);
      ctx.strokeStyle = 'rgba(0,229,255,0.10)'; ctx.setLineDash([10, 14]); ctx.lineWidth = 2; ctx.strokeRect((g.x0 - 7) * T, (g.y0 - 7) * T, (g.x1 - g.x0 + 14) * T, (g.y1 - g.y0 + 14) * T); ctx.setLineDash([]);
      ctx.fillStyle = '#0b1020'; ctx.fillRect(g.x0 * T, g.y0 * T, (g.x1 - g.x0) * T, (g.y1 - g.y0) * T);
      // blocks
      const open = new Set(g.blocks.map((b) => b[0] + ',' + b[1]));
      for (let bx = g.minBx; bx <= g.maxBx; bx++) for (let by = g.minBy; by <= g.maxBy; by++) {
        const x = (bx * P + 1) * T, y = (by * P + 1) * T, s = L.INNER * T;
        if (x > vx1 || y > vy1 || x + s < vx0 || y + s < vy0) continue;
        if (open.has(bx + ',' + by)) {
          ctx.fillStyle = '#101a32'; ctx.fillRect(x, y, s, s);
          if (detail) { ctx.strokeStyle = 'rgba(80,140,255,0.10)'; ctx.lineWidth = 1; ctx.beginPath(); for (let k = 1; k < L.INNER; k++) { ctx.moveTo(x + k * T, y); ctx.lineTo(x + k * T, y + s); ctx.moveTo(x, y + k * T); ctx.lineTo(x + s, y + k * T); } ctx.stroke(); }
          ctx.strokeStyle = 'rgba(0,229,255,0.22)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
          if (z > 0.3 && z < 1.3) { ctx.fillStyle = 'rgba(0,229,255,0.5)'; ctx.font = '700 11px system-ui,sans-serif'; ctx.fillText(L.districtName(L.blockIndex(bx, by)).toUpperCase(), x + 6, y + 15); }
        } else {
          ctx.fillStyle = '#070a14'; ctx.fillRect(x, y, s, s); ctx.strokeStyle = 'rgba(148,163,184,0.12)'; ctx.setLineDash([6, 8]); ctx.lineWidth = 1.5; ctx.strokeRect(x + 4, y + 4, s - 8, s - 8); ctx.setLineDash([]);
          if (z > 0.5) { ctx.fillStyle = 'rgba(148,163,184,0.28)'; ctx.font = '600 11px system-ui,sans-serif'; ctx.fillText('UNCLAIMED SECTOR', x + 10, y + s / 2); }
        }
      }
      // roads
      const roadV = (j) => { const x = j * P * T; if (x > vx1 || x + T < vx0) return; ctx.fillStyle = '#070a13'; ctx.fillRect(x, g.y0 * T, T, (g.y1 - g.y0) * T); ctx.fillStyle = 'rgba(0,229,255,0.28)'; ctx.fillRect(x, g.y0 * T, 2, (g.y1 - g.y0) * T); ctx.fillRect(x + T - 2, g.y0 * T, 2, (g.y1 - g.y0) * T); };
      const roadH = (j) => { const y = j * P * T; if (y > vy1 || y + T < vy0) return; ctx.fillStyle = '#070a13'; ctx.fillRect(g.x0 * T, y, (g.x1 - g.x0) * T, T); ctx.fillStyle = 'rgba(0,229,255,0.28)'; ctx.fillRect(g.x0 * T, y, (g.x1 - g.x0) * T, 2); ctx.fillRect(g.x0 * T, y + T - 2, (g.x1 - g.x0) * T, 2); };
      for (let j = g.minBx; j <= g.maxBx + 1; j++) roadV(j);
      for (let j = g.minBy; j <= g.maxBy + 1; j++) roadH(j);
      if (detail) { // dashed centre lines + crosswalk pads
        ctx.strokeStyle = 'rgba(251,191,36,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([10, 12]); ctx.beginPath();
        for (let j = g.minBx; j <= g.maxBx + 1; j++) { const x = (j * P + 0.5) * T; if (x < vx0 || x > vx1) continue; ctx.moveTo(x, g.y0 * T); ctx.lineTo(x, g.y1 * T); }
        for (let j = g.minBy; j <= g.maxBy + 1; j++) { const y = (j * P + 0.5) * T; if (y < vy0 || y > vy1) continue; ctx.moveTo(g.x0 * T, y); ctx.lineTo(g.x1 * T, y); }
        ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(226,232,240,0.10)';
        for (let i = g.minBx; i <= g.maxBx + 1; i++) for (let j = g.minBy; j <= g.maxBy + 1; j++) { const x = i * P * T, y = j * P * T; if (x > vx1 || y > vy1 || x + T < vx0 || y + T < vy0) continue; for (let k = 0; k < 5; k++) { ctx.fillRect(x + 4 + k * 7, y - 6, 3, 5); ctx.fillRect(x + 4 + k * 7, y + T + 1, 3, 5); } }
      }
      // buildings (sorted by y so shadows layer naturally)
      const list = S.buildings.slice().sort((a, b) => a.y - b.y || a.x - b.x);
      const cons = this.cons; let consDraw = null;
      const o = { t: tt, N, dark, detail, flick: anim && A.lights, lit: 1 };
      for (const b of list) {
        const x = b.x * T, y = b.y * T, w = b.w * T, h = b.h * T;
        if (x > vx1 || y > vy1 || x + w < vx0 || y + h < vy0) continue;
        if (cons && cons.b.id === b.id) { consDraw = b; continue; }
        drawBuilding(ctx, b, x, y, w, h, o);
      }
      if (cons && consDraw) this.drawConstruction(ctx, consDraw, cons, now, o, N);
      else if (cons) this.cons = null;
      // selection
      if (this.selected) { const b = S.buildings.find((q) => q.id === this.selected); if (b) { const p = 0.5 + 0.5 * Math.sin(now / 250); ctx.strokeStyle = `rgba(0,229,255,${0.6 + 0.4 * p})`; ctx.lineWidth = 3 / z * 1.2; ctx.setLineDash([10, 6]); ctx.strokeRect(b.x * T - 4, b.y * T - 4, b.w * T + 8, b.h * T + 8); ctx.setLineDash([]); } }
      // ground traffic
      if (detail || z > 0.25) for (const v of this.veh) {
        const lane = (v.dir > 0 ? 0.2 : -0.2); const cx = v.h ? v.pos * T : (v.line * P + 0.5 + lane) * T, cy = v.h ? (v.line * P + 0.5 + lane) * T : v.pos * T;
        if (cx < vx0 - 30 || cx > vx1 + 30 || cy < vy0 - 30 || cy > vy1 + 30) continue;
        const lw = T * 0.44, sw = T * 0.2, w = v.h ? lw : sw, h = v.h ? sw : lw;
        ctx.fillStyle = v.col; ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; const hx = v.h ? cx + v.dir * lw * 0.35 : cx, hy = v.h ? cy : cy + v.dir * lw * 0.35; ctx.fillRect(hx - 2, hy - 2, 4, 4);
        if (N > 0.4) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(v.col, 0.18 * N); ctx.fillRect(cx - w, cy - h, w * 2, h * 2); ctx.globalCompositeOperation = 'source-over'; }
      }
      // flying vehicles + shadows + trails
      for (const f of this.fly) {
        const a = Math.atan2(f.vy, f.vx); ctx.save(); ctx.translate(f.x + 40, f.y + 55); ctx.rotate(a); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(-14, -5, 28, 10); ctx.restore();
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(a);
        const tg = ctx.createLinearGradient(-110, 0, 0, 0); tg.addColorStop(0, rgba(f.col, 0)); tg.addColorStop(1, rgba(f.col, 0.75)); ctx.fillStyle = tg; ctx.fillRect(-110, -2, 110, 4);
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(-12, -6, 24, 12); ctx.fillStyle = f.col; ctx.fillRect(-12, -6, 6, 12); ctx.fillRect(6, -2, 6, 4); ctx.restore();
      }
      // night glow pass
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (dark > 0.02) { ctx.fillStyle = `rgba(3,5,18,${0.58 * dark})`; ctx.fillRect(0, 0, W, H); }
      if (lt.warm > 0) { ctx.fillStyle = `rgba(255,120,50,${0.11 * lt.warm})`; ctx.fillRect(0, 0, W, H); }
      if (dark < 0.4) { ctx.fillStyle = `rgba(110,170,255,${0.05 * (1 - dark)})`; ctx.fillRect(0, 0, W, H); }
      if (dark > 0.1 && A.lights && detail) {
        ctx.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * (W / 2 - this.cam.x * z), this.dpr * (H / 2 - this.cam.y * z));
        ctx.globalCompositeOperation = 'lighter';
        for (const b of list) { const x = b.x * T, y = b.y * T, w = b.w * T, h = b.h * T; if (x > vx1 || y > vy1 || x + w < vx0 || y + h < vy0) continue; const d = E.design(b.design); if (!d) continue; ctx.fillStyle = rgba(d.pal[1], 0.07 * dark * (b.rarity === 'legendary' ? 2.2 : 1)); ctx.fillRect(x - 8, y - 8, w + 16, h + 16); }
        for (let i = g.minBx; i <= g.maxBx + 1; i++) for (let j = g.minBy; j <= g.maxBy + 1; j++) { const x = i * P * T, y = j * P * T; if (x > vx1 || y > vy1 || x + T < vx0 || y + T < vy0) continue; ctx.fillStyle = `rgba(0,229,255,${0.06 * dark})`; ctx.fillRect(x - T * 0.8, y - T * 0.8, T * 2.6, T * 2.6); }
        ctx.globalCompositeOperation = 'source-over';
      }
      // particles (construction sparkles)
      if (this.parts.length) { ctx.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * (W / 2 - this.cam.x * z), this.dpr * (H / 2 - this.cam.y * z)); ctx.globalCompositeOperation = 'lighter'; this.parts.forEach((p) => { ctx.fillStyle = rgba(p.c, clamp(p.life, 0, 1)); ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }); ctx.globalCompositeOperation = 'source-over'; }
      // weather (screen space)
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const wx = A.weather;
      if (wx === 'fog' || wx === 'storm') { const g2 = ctx.createLinearGradient(0, 0, 0, H); g2.addColorStop(0, 'rgba(120,140,190,0.10)'); g2.addColorStop(1, 'rgba(120,140,190,0.24)'); ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H); }
      if (this.rain.length) { ctx.strokeStyle = 'rgba(170,200,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); for (const d of this.rain) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.12, d.y - d.l); } ctx.stroke(); }
      if (this.flash > 0) { ctx.fillStyle = `rgba(200,220,255,${0.45 * this.flash})`; ctx.fillRect(0, 0, W, H); }
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }
    drawConstruction(ctx, b, cons, now, o, N) {
      const x = b.x * T, y = b.y * T, w = b.w * T, h = b.h * T; const p = clamp((now - cons.start) / cons.dur, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(now / 120);
      ctx.save();
      if (p < 0.22) { // plot highlight
        ctx.fillStyle = rgba('#00e5ff', 0.10 + 0.14 * pulse); ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = rgba('#00e5ff', 0.9); ctx.lineWidth = 3; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -now / 30; ctx.strokeRect(x - 3, y - 3, w + 6, h + 6); ctx.setLineDash([]);
        ctx.fillStyle = rgba('#00e5ff', 0.35 * (1 - p / 0.22)); ctx.fillRect(x + w / 2 - 2, y - 600, 4, 600 + h / 2); // descending beam
      } else if (p < 0.82) { // rise from the ground
        const q = (p - 0.22) / 0.6; const ch = h * q;
        ctx.save(); ctx.beginPath(); ctx.rect(x - 8, y + h - ch - 8, w + 16, ch + 16); ctx.clip();
        drawBuilding(ctx, b, x, y, w, h, Object.assign({}, o, { N: N * 0.2, flick: false }));
        ctx.restore();
        ctx.strokeStyle = rgba('#00e5ff', 0.7); ctx.lineWidth = 1; ctx.beginPath(); for (let k = 0; k < w + ch; k += 10) { ctx.moveTo(x + Math.min(k, w), y + h - Math.max(0, k - w)); ctx.lineTo(x + Math.max(0, k - ch), y + h - Math.min(k, ch)); } ctx.stroke();
        ctx.fillStyle = rgba('#ffffff', 0.85); ctx.fillRect(x - 6, y + h - ch - 1.5, w + 12, 3); // scan line
        if (this.anim() && Math.random() < 0.5) this.parts.push({ x: x + Math.random() * w, y: y + h - ch, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, life: 0.7, c: '#00e5ff' });
      } else { // lights switch on
        const q = (p - 0.82) / 0.18;
        drawBuilding(ctx, b, x, y, w, h, Object.assign({}, o, { N: N * (0.2 + 0.8 * q) }));
        ctx.fillStyle = rgba('#ffffff', 0.6 * (1 - q)); ctx.fillRect(x, y, w, h);
        if (!cons.burst) { cons.burst = true; for (let k = 0; k < 28; k++) { const a = k / 28 * 6.283; this.parts.push({ x: x + w / 2, y: y + h / 2, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: 1, c: k % 2 ? '#00e5ff' : '#ec4899' }); } }
      }
      ctx.restore();
      if (p >= 1) { const d = cons.done; this.cons = null; if (d) d(b); }
    }
    loop(now) {
      if (!this.running) return;
      this.raf = requestAnimationFrame(this.loop);
      if (document.hidden) return;
      const anim = this.anim();
      if (anim) { if (now - this.last < 32) return; } else if (!this.dirty && !this.cons) return;
      const dt = Math.min(0.1, (now - this.last) / 1000 || 0.03); this.last = now;
      if (anim) this.update(dt, now); else this.update(0.0001, now);
      this.draw(now); this.dirty = false;
    }
  }

  FS.CityView = CityView; FS.drawPreview = drawPreview; FS.drawBuilding = drawBuilding; FS.lightAt = lightAt; FS.RC = RC;
})(typeof window !== 'undefined' ? window : globalThis);
