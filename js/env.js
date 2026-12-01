/* FlowState ambient focus environments: procedural canvas scenes + generated (opt-in) audio */
(function (root) {
  const FS = (root.FS = root.FS || {});
  const hsh = (n) => { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
  const LIST = [
    { id: 'none', name: 'None', desc: 'Clean, distraction-free.' },
    { id: 'rain-city', name: 'Rainy Cyberpunk City', desc: 'Neon skyline in the rain.' },
    { id: 'rooftop', name: 'Neon Rooftop', desc: 'Sunset haze over the grid.' },
    { id: 'library', name: 'Futuristic Library', desc: 'Warm stacks, floating motes.' },
    { id: 'station', name: 'Space Station', desc: 'Drifting stars and a slow orbit.' },
    { id: 'apartment', name: 'Midnight Apartment', desc: 'Rain on glass, lamp glow.' },
  ];
  const drops = Array.from({ length: 140 }, (_, i) => ({ x: hsh(i) , y: hsh(i + 999), s: 0.6 + hsh(i + 5) }));

  function skyline(ctx, W, H, t, seed, base, layers, neon) {
    for (let l = 0; l < layers; l++) {
      const k = (l + 1) / layers; ctx.fillStyle = `rgba(${10 + l * 8},${14 + l * 10},${30 + l * 14},${0.55 + 0.45 * k})`;
      let x = -((t / (60 - l * 12)) % 80);
      for (let i = 0; x < W; i++) {
        const w = 28 + hsh(seed + l * 100 + i) * 50, h = H * (0.22 + hsh(seed + l * 77 + i * 3) * 0.4) * (0.6 + k * 0.5);
        ctx.fillRect(x, H * base - h + (1 - k) * 40, w, h + H);
        if (l === layers - 1 && hsh(i + seed) > 0.55) { ctx.fillStyle = neon[i % neon.length]; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(t / 500 + i); ctx.fillRect(x + 4, H * base - h + 60 + (1 - k) * 40, w - 8, 3); ctx.globalAlpha = 1; ctx.fillStyle = `rgba(${10 + l * 8},${14 + l * 10},${30 + l * 14},1)`; }
        x += w + 4;
      }
    }
  }
  function rain(ctx, W, H, t, a) { ctx.strokeStyle = `rgba(160,190,255,${a})`; ctx.lineWidth = 1; ctx.beginPath(); drops.forEach((d) => { const y = ((d.y + t / 1000 * d.s * 0.9) % 1) * H, x = (d.x * W - y * 0.12 + W) % W; ctx.moveTo(x, y); ctx.lineTo(x + 2, y - 14 * d.s); }); ctx.stroke(); }
  const SCENES = {
    'rain-city': (ctx, W, H, t) => { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#060818'); g.addColorStop(1, '#1a0b30'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); skyline(ctx, W, H, t, 3, 0.95, 3, ['#00e5ff', '#ec4899', '#a855f7']); rain(ctx, W, H, t, 0.35); },
    rooftop: (ctx, W, H, t) => { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a1040'); g.addColorStop(0.55, '#ec4899'); g.addColorStop(1, '#0d1324'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.fillStyle = 'rgba(251,191,36,.8)'; ctx.beginPath(); ctx.arc(W * 0.7, H * 0.45, 40, 0, 7); ctx.fill(); skyline(ctx, W, H, t, 9, 1, 2, ['#00e5ff', '#fbbf24']); ctx.fillStyle = '#080b14'; ctx.fillRect(0, H * 0.86, W, H); ctx.fillStyle = `rgba(0,229,255,${0.5 + 0.4 * Math.sin(t / 700)})`; ctx.fillRect(W * 0.1, H * 0.84, W * 0.8, 2); },
    library: (ctx, W, H, t) => { ctx.fillStyle = '#140d0a'; ctx.fillRect(0, 0, W, H); const rows = 5; for (let r = 0; r < rows; r++) { const y = (r + 0.3) * H / rows; ctx.fillStyle = '#2a1a10'; ctx.fillRect(0, y + H / rows * 0.62, W, 6); for (let i = 0; i < W / 9; i++) { const h = 14 + hsh(r * 90 + i) * 30; ctx.fillStyle = `hsl(${(hsh(i + r * 7) * 60) | 0},45%,${22 + hsh(i) * 18}%)`; ctx.fillRect(i * 9 + 2, y + H / rows * 0.62 - h, 7, h); } } ctx.fillStyle = 'rgba(0,229,255,.12)'; ctx.fillRect(0, 0, W, 4); for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,220,160,${0.15 + 0.2 * hsh(i)})`; ctx.fillRect((hsh(i) * W + t / 40 * (0.2 + hsh(i + 3))) % W, (hsh(i + 50) * H - t / 60 * hsh(i + 8) + H * 3) % H, 2, 2); } const g = ctx.createRadialGradient(W / 2, H * 0.4, 20, W / 2, H * 0.4, H); g.addColorStop(0, 'rgba(255,170,80,.18)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); },
    station: (ctx, W, H, t) => { ctx.fillStyle = '#02030a'; ctx.fillRect(0, 0, W, H); for (let i = 0; i < 110; i++) { const s = 0.3 + hsh(i) * 1.2; ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.5 * hsh(i + 2)})`; ctx.fillRect(((hsh(i + 1) * W - t / 30 * s) % W + W) % W, hsh(i + 9) * H, s * 1.6, s * 1.6); } const g = ctx.createRadialGradient(W * 0.75, H * 1.25, H * 0.2, W * 0.75, H * 1.25, H * 0.8); g.addColorStop(0, '#1b4b8f'); g.addColorStop(0.85, '#2a8fd6'); g.addColorStop(1, 'rgba(0,229,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#0d1324'; ctx.fillRect(0, 0, W, 26); ctx.fillRect(0, H - 26, W, 26); for (let i = 0; i < W / 40; i++) { ctx.fillStyle = (i + ((t / 600) | 0)) % 7 ? 'rgba(0,229,255,.5)' : 'rgba(236,72,153,.9)'; ctx.fillRect(i * 40 + 10, 10, 6, 3); } },
    apartment: (ctx, W, H, t) => { ctx.fillStyle = '#0a0612'; ctx.fillRect(0, 0, W, H); const wx = W * 0.15, wy = H * 0.1, ww = W * 0.7, wh = H * 0.62; ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip(); const g = ctx.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, '#0d1030'); g.addColorStop(1, '#2a1048'); ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh); skyline(ctx, W, wy + wh + 40, t, 21, 0.96, 2, ['#ec4899', '#00e5ff']); rain(ctx, W, H, t, 0.25); ctx.restore(); ctx.strokeStyle = '#1b1530'; ctx.lineWidth = 8; ctx.strokeRect(wx, wy, ww, wh); ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.stroke(); const lg = ctx.createRadialGradient(W * 0.1, H * 0.7, 5, W * 0.1, H * 0.7, H * 0.6); lg.addColorStop(0, 'rgba(255,190,110,.35)'); lg.addColorStop(1, 'rgba(255,190,110,0)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#05030a'; ctx.fillRect(0, H * 0.88, W, H); },
  };

  // opt-in generated audio (never autoplays: started from a user click)
  const audio = { ctx: null, nodes: [], on: false, gain: null };
  function noiseBuf(ctx, type) { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; } return b; }
  audio.start = function (envId) {
    audio.stop(); const AC = root.AudioContext || root.webkitAudioContext; if (!AC || envId === 'none') return false;
    const c = audio.ctx || (audio.ctx = new AC()); c.resume && c.resume();
    const g = (audio.gain = c.createGain()); g.gain.value = FS.store.state.settings.muted ? 0 : FS.store.state.settings.volume; g.connect(c.destination);
    const add = (n) => audio.nodes.push(n);
    const noise = (type, filt, freq, q, level) => { const s = c.createBufferSource(); s.buffer = noiseBuf(c, type); s.loop = true; const f = c.createBiquadFilter(); f.type = filt; f.frequency.value = freq; f.Q.value = q || 0.7; const l = c.createGain(); l.gain.value = level; s.connect(f); f.connect(l); l.connect(g); s.start(); add(s); };
    const tone = (freq, level) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq; const l = c.createGain(); l.gain.value = level; o.connect(l); l.connect(g); o.start(); add(o); };
    if (envId === 'rain-city') { noise('white', 'highpass', 2500, 0.5, 0.35); noise('brown', 'lowpass', 400, 0.7, 0.5); }
    else if (envId === 'apartment') { noise('white', 'bandpass', 1800, 0.8, 0.28); tone(55, 0.06); }
    else if (envId === 'rooftop') { noise('brown', 'lowpass', 700, 0.7, 0.45); tone(110, 0.03); }
    else if (envId === 'library') { noise('brown', 'lowpass', 300, 0.7, 0.35); tone(220, 0.012); }
    else { tone(60, 0.1); tone(90.5, 0.05); noise('brown', 'lowpass', 200, 0.7, 0.3); }
    audio.on = true; return true;
  };
  audio.stop = function () { audio.nodes.forEach((n) => { try { n.stop(); n.disconnect(); } catch (e) { /* ignore */ } }); audio.nodes = []; audio.on = false; };
  audio.setVolume = function () { if (audio.gain) { const s = FS.store.state.settings; audio.gain.gain.value = s.muted ? 0 : s.volume; } };

  // little UI sfx (only after user interaction has happened)
  function beep(freqs) { try { const AC = root.AudioContext || root.webkitAudioContext; const c = audio.ctx || (audio.ctx = new AC()); const s = FS.store.state.settings; if (!s.sound || s.muted) return; freqs.forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, c.currentTime + i * 0.14); g.gain.exponentialRampToValueAtTime(0.18 * Math.max(0.2, s.volume), c.currentTime + i * 0.14 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + i * 0.14 + 0.35); o.connect(g); g.connect(c.destination); o.start(c.currentTime + i * 0.14); o.stop(c.currentTime + i * 0.14 + 0.4); }); } catch (e) { /* ignore */ } }

  class EnvView {
    constructor(canvas) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.id = 'none'; this.run = false; this.loop = this.loop.bind(this); this.ro = new ResizeObserver(() => requestAnimationFrame(() => this.resize())); this.ro.observe(canvas.parentElement); this.resize(); }
    resize() { const r = this.c.parentElement.getBoundingClientRect(); this.W = r.width; this.H = r.height; const d = Math.min(1.5, root.devicePixelRatio || 1); this.c.width = this.W * d; this.c.height = this.H * d; this.d = d; this.draw(performance.now()); }
    set(id) { this.id = id; this.c.style.display = id === 'none' ? 'none' : 'block'; if (id !== 'none') this.start(); else this.stop(); }
    start() { if (!this.run) { this.run = true; this.raf = requestAnimationFrame(this.loop); } }
    stop() { this.run = false; cancelAnimationFrame(this.raf); }
    destroy() { this.stop(); this.ro.disconnect(); }
    draw(now) { const s = SCENES[this.id]; if (!s) return; this.ctx.setTransform(this.d, 0, 0, this.d, 0, 0); s(this.ctx, this.W, this.H, now); }
    loop(now) { if (!this.run) return; this.raf = requestAnimationFrame(this.loop); if (document.hidden) return; const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; if (reduce || !FS.store.state.settings.ambience.animations) { if (!this.once) { this.draw(0); this.once = 1; } return; } if (now - (this.last || 0) < 40) return; this.last = now; this.draw(now); }
  }
  FS.env = { LIST, audio, EnvView, beep };
})(typeof window !== 'undefined' ? window : globalThis);
