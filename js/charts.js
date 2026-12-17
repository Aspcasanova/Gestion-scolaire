/* Graphiques SVG interactifs — sans dépendance, hors ligne */
(function () {
  'use strict';

  let uidCounter = 0;
  const uid = () => 'cg' + (++uidCounter);

  function fcfaShort(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + ' M';
    if (n >= 1e3) return Math.round(n / 1e3) + ' k';
    return String(Math.round(n));
  }

  function niceMax(v) {
    if (v <= 0) return 100;
    const pow = Math.pow(10, Math.floor(Math.log10(v)));
    return Math.ceil(v / pow) * pow;
  }

  const PALETTE = ['#0b7a3e', '#d4af37', '#1f618d', '#7d3c98', '#c0392b', '#117864', '#b9770e', '#5d6d7e'];

  /* ---------- Courbe / aire ---------- */
  function area(opts) {
    const { labels, values, color = '#0b7a3e', height = 240, format = fcfaShort } = opts;
    const W = 640, H = height, padL = 46, padR = 14, padT = 16, padB = 30;
    const id = uid();
    const max = niceMax(Math.max(...values, 1));
    const iw = W - padL - padR, ih = H - padT - padB;
    const step = values.length > 1 ? iw / (values.length - 1) : 0;
    const pts = values.map((v, i) => [padL + i * step, padT + ih - (v / max) * ih]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const fill = line + ` L${(padL + iw).toFixed(1)} ${(padT + ih).toFixed(1)} L${padL} ${(padT + ih).toFixed(1)} Z`;

    const grid = [0.25, 0.5, 0.75, 1].map((f) => {
      const y = padT + ih - f * ih;
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e5e8e3" stroke-width="1"/>
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" class="chart-tick">${format(max * f)}</text>`;
    }).join('');

    const dots = pts.map((p, i) =>
      `<g class="chart-dot"><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="${color}" stroke="#fff" stroke-width="2"/>
        <title>${esc(labels[i])} : ${format(values[i])}</title></g>`).join('');

    const xlabels = labels.map((l, i) => {
      const x = values.length > 1 ? padL + i * step : padL + iw / 2;
      return `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" class="chart-tick">${esc(l)}</text>`;
    }).join('');

    return `<svg class="chart" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0.02"/>
      </linearGradient></defs>
      ${grid}
      <path d="${fill}" fill="url(#${id})"/>
      <path d="${line}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" pathLength="1000" class="chart-line"/>
      ${dots}${xlabels}
    </svg>`;
  }

  /* ---------- Barres ---------- */
  function bars(opts) {
    const { labels, values, color = '#0b7a3e', height = 240, format = String } = opts;
    const W = 640, H = height, padL = 40, padR = 14, padT = 16, padB = 30;
    const max = niceMax(Math.max(...values, 1));
    const iw = W - padL - padR, ih = H - padT - padB;
    const slot = iw / Math.max(labels.length, 1);
    const bw = Math.min(slot * 0.55, 56);

    const grid = [0.25, 0.5, 0.75, 1].map((f) => {
      const y = padT + ih - f * ih;
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e5e8e3" stroke-width="1"/>
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" class="chart-tick">${fcfaShort(max * f)}</text>`;
    }).join('');

    const rects = values.map((v, i) => {
      const h = (v / max) * ih;
      const x = padL + slot * i + (slot - bw) / 2;
      const y = padT + ih - h;
      return `<rect class="cbar" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(h, 2).toFixed(1)}" rx="7" fill="${color}" style="animation-delay:${i * 90}ms">
        <title>${esc(labels[i])} : ${format(v)}</title></rect>
      <text x="${(x + bw / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" class="chart-val">${fcfaShort(v)}</text>
      <text x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="chart-tick">${esc(labels[i])}</text>`;
    }).join('');

    return `<svg class="chart" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${grid}${rects}</svg>`;
  }

  /* ---------- Anneau ---------- */
  function donut(opts) {
    const { slices, size = 220, thickness = 26, centerLabel = '', centerValue = '' } = opts;
    const total = slices.reduce((a, s) => a + s.value, 0);
    const r = (size - thickness) / 2 - 6;
    const C = 2 * Math.PI * r;
    let offset = C * 0.25;
    const segs = slices.filter((s) => s.value > 0).map((s, i) => {
      const frac = total ? s.value / total : 0;
      const dash = `${(frac * C).toFixed(1)} ${(C - frac * C).toFixed(1)}`;
      const color = s.color || PALETTE[i % PALETTE.length];
      const rot = (offset / C) * 360;
      offset -= frac * C;
      return `<circle class="cseg" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}"
        stroke-width="${thickness}" stroke-dasharray="${dash}" stroke-dashoffset="0"
        transform="rotate(${rot.toFixed(2)} ${size / 2} ${size / 2})" style="animation-delay:${i * 120}ms">
        <title>${esc(s.label)} : ${s.value}</title></circle>`;
    }).join('');

    const legend = slices.map((s, i) => {
      const color = s.color || PALETTE[i % PALETTE.length];
      const pct = total ? Math.round((s.value / total) * 100) : 0;
      return `<span class="chart-legend-item"><i style="background:${color}"></i>${esc(s.label)} <b>${s.value}</b> <small>(${pct}%)</small></span>`;
    }).join('');

    return `<div class="donut-wrap">
      <svg class="chart" viewBox="0 0 ${size} ${size}" style="max-width:${size}px" xmlns="http://www.w3.org/2000/svg">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#eef1ee" stroke-width="${thickness}"/>
        ${segs}
        <text x="${size / 2}" y="${size / 2 - 4}" text-anchor="middle" class="donut-value">${esc(centerValue)}</text>
        <text x="${size / 2}" y="${size / 2 + 18}" text-anchor="middle" class="donut-label">${esc(centerLabel)}</text>
      </svg>
      <div class="chart-legend">${legend}</div>
    </div>`;
  }

  /* ---------- Compteurs animés ---------- */
  function animateCounters(root) {
    root.querySelectorAll('[data-count]').forEach((elm) => {
      const target = Number(elm.dataset.count) || 0;
      const prefix = elm.dataset.prefix || '';
      const suffix = elm.dataset.suffix || '';
      const dur = 900;
      const t0 = performance.now();
      function tick(t) {
        const p = Math.min((t - t0) / dur, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        elm.textContent = prefix + new Intl.NumberFormat('fr-FR').format(Math.round(target * eased)) + suffix;
        if (p < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  window.Charts = { area, bars, donut, animateCounters, fcfaShort, PALETTE };
})();
