/* FlowState charts: tiny dependency-free SVG/HTML chart helpers (all data comes from stored activity) */
(function (root) {
  const FS = (root.FS = root.FS || {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let n = 0;

  // data: [{label, value, tip}]
  function bars(data, o = {}) {
    const w = 340, h = o.h || 150, top = 16, bot = 22, id = 'bg' + n++;
    const max = Math.max(1, ...data.map((d) => d.value));
    const slot = w / Math.max(1, data.length), bw = Math.max(4, Math.min(28, slot * 0.62));
    const step = Math.ceil(data.length / 10);
    const c1 = o.c1 || '#00E5FF', c2 = o.c2 || '#A855F7';
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${esc(o.aria || 'Bar chart')}" style="display:block"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>`;
    [0, 0.5, 1].forEach((f) => { const y = top + (h - top - bot) * (1 - f); s += `<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="rgba(148,163,184,.12)"/>`; });
    data.forEach((d, i) => {
      const bh = (h - top - bot) * (d.value / max), x = i * slot + (slot - bw) / 2, y = h - bot - bh;
      s += `<g><title>${esc(d.tip || d.label + ': ' + d.value)}</title><rect x="${x}" y="${y}" width="${bw}" height="${Math.max(d.value > 0 ? 2 : 0, bh)}" rx="3" fill="url(#${id})"/>`;
      if (d.value > 0 && data.length <= 14) s += `<text x="${x + bw / 2}" y="${y - 4}" text-anchor="middle" font-size="9" fill="#94A3B8">${esc(d.show != null ? d.show : d.value)}</text>`;
      if (i % step === 0) s += `<text x="${x + bw / 2}" y="${h - 6}" text-anchor="middle" font-size="9" fill="#94A3B8">${esc(d.label)}</text>`;
      s += '</g>';
    });
    return s + '</svg>';
  }

  function line(data, o = {}) {
    const w = 340, h = o.h || 150, top = 14, bot = 22, id = 'lg' + n++, color = o.color || '#00E5FF';
    const max = Math.max(1, ...data.map((d) => d.value));
    const X = (i) => 10 + (w - 20) * (data.length < 2 ? 0.5 : i / (data.length - 1));
    const Y = (v) => top + (h - top - bot) * (1 - v / max);
    const pts = data.map((d, i) => `${X(i)},${Y(d.value)}`);
    const step = Math.ceil(data.length / 6);
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${esc(o.aria || 'Line chart')}" style="display:block"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>`;
    [0, 0.5, 1].forEach((f) => { const y = top + (h - top - bot) * (1 - f); s += `<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="rgba(148,163,184,.12)"/>`; });
    if (data.length > 1) s += `<polygon points="${X(0)},${h - bot} ${pts.join(' ')} ${X(data.length - 1)},${h - bot}" fill="url(#${id})"/>`;
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" style="filter:drop-shadow(0 0 4px ${color})"/>`;
    data.forEach((d, i) => {
      s += `<circle cx="${X(i)}" cy="${Y(d.value)}" r="${data.length > 40 ? 0 : 3}" fill="#080B14" stroke="${color}" stroke-width="1.5"><title>${esc(d.tip || d.label + ': ' + d.value)}</title></circle>`;
      if (i % step === 0) s += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle" font-size="9" fill="#94A3B8">${esc(d.label)}</text>`;
    });
    return s + '</svg>';
  }

  // items: [{label, value, color}]
  function donut(items, o = {}) {
    const size = o.size || 150, r = 52, C = 2 * Math.PI * r, total = items.reduce((a, b) => a + b.value, 0);
    let off = 0, s = `<svg viewBox="0 0 150 150" width="${size}" height="${size}" role="img" aria-label="${esc(o.aria || 'Donut chart')}"><circle cx="75" cy="75" r="${r}" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="16"/>`;
    if (total > 0) items.forEach((it) => {
      if (!it.value) return;
      const len = (it.value / total) * C;
      s += `<circle cx="75" cy="75" r="${r}" fill="none" stroke="${it.color}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 75 75)"><title>${esc(it.label)}: ${it.value}</title></circle>`;
      off += len;
    });
    s += `<text x="75" y="76" text-anchor="middle" font-size="24" font-weight="800" fill="#E6ECFA" font-family="ui-monospace,Menlo,monospace">${total}</text><text x="75" y="92" text-anchor="middle" font-size="9" fill="#94A3B8">${esc(o.center || 'total')}</text></svg>`;
    const legend = items.map((it) => `<div class="row" style="gap:8px;font-size:12px"><i style="width:10px;height:10px;border-radius:3px;background:${it.color};display:inline-block"></i><span class="sub" style="flex:1">${esc(it.label)}</span><b>${it.value}</b></div>`).join('');
    return `<div class="row" style="gap:18px;flex-wrap:wrap">${s}<div class="col" style="gap:6px;flex:1;min-width:120px">${legend}</div></div>`;
  }

  // cells: [{v: 0..4, tip}] column-major (7 rows); lead = empty cells before the first day
  function heat(cells, lead = 0) {
    const shade = ['rgba(255,255,255,.05)', 'rgba(0,229,255,.22)', 'rgba(0,229,255,.45)', 'rgba(67,139,255,.75)', 'rgba(168,85,247,.95)'];
    let s = '<div class="heat">';
    for (let i = 0; i < lead; i++) s += '<i style="visibility:hidden"></i>';
    cells.forEach((c) => { s += `<i style="background:${shade[c.v]}${c.v >= 3 ? ';box-shadow:0 0 6px ' + shade[c.v] : ''}" title="${esc(c.tip)}"></i>`; });
    return s + '</div>';
  }

  FS.charts = { bars, line, donut, heat, esc };
})(typeof window !== 'undefined' ? window : globalThis);
