function markerPath(shape, cx, cy, r = 7) {
  if (shape === 'star') {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 === 0 ? r * 1.25 : r * 0.52;
      pts.push(`${(cx + Math.cos(ang) * rad).toFixed(1)},${(cy + Math.sin(ang) * rad).toFixed(1)}`);
    }
    return `<polygon points="${pts.join(' ')}" />`;
  }
  if (shape === 'square') {
    const s = r * 1.45;
    return `<rect x="${(cx - s/2).toFixed(1)}" y="${(cy - s/2).toFixed(1)}" width="${s.toFixed(1)}" height="${s.toFixed(1)}" rx="1.5" />`;
  }
  if (shape === 'triangle') {
    return `<polygon points="${cx},${(cy - r*1.15).toFixed(1)} ${(cx - r*1.1).toFixed(1)},${(cy + r*0.9).toFixed(1)} ${(cx + r*1.1).toFixed(1)},${(cy + r*0.9).toFixed(1)}" />`;
  }
  if (shape === 'diamond') {
    return `<polygon points="${cx},${(cy - r*1.15).toFixed(1)} ${(cx + r*1.1).toFixed(1)},${cy} ${cx},${(cy + r*1.15).toFixed(1)} ${(cx - r*1.1).toFixed(1)},${cy}" />`;
  }
  const t = r * 0.38, l = r * 1.1;
  return `<path d="M${cx-t},${cy-l} h${2*t} v${l-t} h${l-t} v${2*t} h-${l-t} v${l-t} h-${2*t} v-${l-t} h-${l-t} v-${2*t} h${l-t} z" />`;
}

document.getElementById('plot-legend').innerHTML = SERIES.map(s => `
  <span class="inline-flex items-center gap-1.5">
    <svg width="14" height="14" viewBox="0 0 20 20" fill="${s.color}">${markerPath(s.shape, 10, 10, 6)}</svg>
    <span>${s.label}</span>
  </span>
`).join('');

const svg = document.getElementById('pareto-svg');
const tooltip = document.getElementById('tooltip');

const W = 860, H = 440;
const pad = { top: 30, right: 48, bottom: 60, left: 72 };
const pw = W - pad.left - pad.right;
const ph = H - pad.top - pad.bottom;

const xTicks = [0.7, 1, 2, 5, 15, 50, 180];
const xMin = Math.log10(xTicks[0]);
const xMax = Math.log10(xTicks[xTicks.length - 1]);
const yMin = 0, yMax = 106;

const sx = v => pad.left + ((Math.log10(Math.max(v, xTicks[0])) - xMin) / (xMax - xMin)) * pw;
const sy = v => pad.top + ph - ((v - yMin) / (yMax - yMin)) * ph;
const offsets = {velt:[15,4,'start'], minimal:[15,4,'start'], lite:[15,4,'start'],
  ghostery:[0,-16,'middle'], adguard:[-15,4,'end'], ddg:[0,24,'middle']}
const LABELS = {}
for (const {points} of SERIES) for (const p of points) {
  LABELS[p.id] = [...offsets[p.id], p.name+' ('+p.overall.toFixed(1)+'% · '+p.swRam.toFixed(2)+' MiB)']
}
const yTicks = [0, 20, 40, 60, 80, 100];
const gridLines = yTicks.map(y =>
  `<line x1="${pad.left}" y1="${sy(y).toFixed(1)}" x2="${W - pad.right}" y2="${sy(y).toFixed(1)}" stroke="currentColor" stroke-opacity="0.09" stroke-dasharray="3 4" />`
).join('');

const yAxisTicks = yTicks.map(y => `
  <line x1="${pad.left - 5}" y1="${sy(y).toFixed(1)}" x2="${pad.left}" y2="${sy(y).toFixed(1)}" stroke="currentColor" stroke-opacity="0.45" />
  <text x="${pad.left - 10}" y="${(sy(y) + 4).toFixed(1)}" text-anchor="end" fill="currentColor" fill-opacity="0.72" font-size="12">${y}%</text>
`).join('');

const xAxisTicks = xTicks.map(x => `
  <line x1="${sx(x).toFixed(1)}" y1="${H - pad.bottom}" x2="${sx(x).toFixed(1)}" y2="${H - pad.bottom + 5}" stroke="currentColor" stroke-opacity="0.45" />
  <text x="${sx(x).toFixed(1)}" y="${H - pad.bottom + 22}" text-anchor="middle" fill="currentColor" fill-opacity="0.72" font-size="12">${x} MiB</text>
`).join('');

const vgPts = SERIES[0].points.map(p => ({ x: sx(p.swRam), y: sy(p.overall) }));
const vgLine = `<polyline fill="none" stroke="#60a5fa" stroke-width="2.2" points="${vgPts.map(pt => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')}" />`;

let markers = '';
SERIES.forEach((s, si) => {
  s.points.forEach(p => {
    const cx = sx(p.swRam);
    const cy = sy(p.overall);
    const [dx, dy, anchor, text] = LABELS[p.id];
    markers += `
      <g class="pt-node cursor-pointer" data-name="${p.name}" data-overall="${p.overall.toFixed(1)}" data-ads="${p.ads[0]}/${p.ads[1]}" data-tr="${p.trackers[0]}/${p.trackers[1]}" data-thr="${p.threats[0]}/${p.threats[1]}" data-cos="${p.cosmetics[0]}/${p.cosmetics[1]}" data-prv="${p.privacy[0]}/${p.privacy[1]}" data-cpu="${p.avgCpu}" data-load="${p.load}" data-ram="${p.swRam.toFixed(2)}" data-zip="${p.zip}" data-start="${p.startup}">
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="16" fill="transparent" />
        <g fill="${s.color}">${markerPath(s.shape, cx, cy, si === 0 ? 7.5 : 6.5)}</g>
        <text x="${(cx + dx).toFixed(1)}" y="${(cy + dy).toFixed(1)}" text-anchor="${anchor}" fill="currentColor" fill-opacity="${p.id === 'velt' ? '0.98' : '0.84'}" font-size="12" font-weight="${p.id === 'velt' ? '700' : '500'}">${text}</text>
      </g>
    `;
  });
});

svg.innerHTML = `
  ${gridLines}
  <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${H - pad.bottom}" stroke="currentColor" stroke-opacity="0.55" />
  <line x1="${pad.left}" y1="${H - pad.bottom}" x2="${W - pad.right}" y2="${H - pad.bottom}" stroke="currentColor" stroke-opacity="0.55" />
  ${yAxisTicks}
  ${xAxisTicks}
  <text x="18" y="${(pad.top + ph / 2).toFixed(1)}" text-anchor="middle" transform="rotate(-90 18 ${(pad.top + ph / 2).toFixed(1)})" fill="currentColor" fill-opacity="0.85" font-size="13" font-weight="600">Composite Protection Score (%)</text>
  <text x="${(pad.left + pw / 2).toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="currentColor" fill-opacity="0.85" font-size="13" font-weight="600">Background Service Worker Memory (MiB, log scale)</text>
  ${vgLine}
  ${markers}
`;

for (const g of svg.querySelectorAll('.pt-node')) {
  g.addEventListener('mouseenter', () => {
    const d = g.dataset;
    tooltip.innerHTML = `
      <div class="font-bold text-[var(--foreground)] mb-1">${d.name}</div>
      <div class="grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[var(--muted-foreground)]">
        <span>Protection (172):</span><strong class="text-[var(--foreground)] text-right">${d.overall}%</strong>
        <span>Ads / Trackers:</span><span class="text-right">${d.ads} · ${d.tr}</span>
        <span>Threats / Cos:</span><span class="text-right">${d.thr} · ${d.cos}</span>
        <span>Privacy:</span><span class="text-right">${d.prv}</span>
        <span>CPU avg / Load:</span><span class="text-right">${d.cpu} ms · ${d.load} ms</span>
        <span>Heap / Archive:</span><span class="text-right">${d.ram} MiB · ${d.zip} MiB</span>
        <span>Worker discovery:</span><span class="text-right">${d.start} ms</span>
      </div>
    `;
    tooltip.style.opacity = '1';
  });
  g.addEventListener('mousemove', e => {
    tooltip.style.left = Math.min(Math.max(8, window.innerWidth - 282), e.clientX + 14) + 'px';
    tooltip.style.top = Math.max(12, Math.min(window.innerHeight-tooltip.offsetHeight-10,e.clientY-10)) + 'px';
  });
  g.addEventListener('mouseleave', () => { tooltip.style.opacity = '0'; });
}

function buildExportSvg() {
  const clone = svg.cloneNode(true);
  clone.setAttribute('font-family', 'system-ui, sans-serif');
  clone.setAttribute('width', '860');
  clone.setAttribute('height', '440');
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('rx', '12');
  bg.setAttribute('fill', '#131316');
  clone.insertBefore(bg, clone.firstChild);
  clone.setAttribute('color', '#fafafa');
  return new XMLSerializer().serializeToString(clone);
}

document.getElementById('download-svg').addEventListener('click', () => {
  const blob = new Blob([buildExportSvg()], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'veltguard-benchmark-frontier.svg'; a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('download-png').addEventListener('click', () => {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([buildExportSvg()], { type: 'image/svg+xml;charset=utf-8' }));
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = 1720; c.height = 880;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    c.toBlob(blob => {
      const pUrl = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = pUrl; a.download = 'veltguard-benchmark-frontier-2x.png'; a.click();
      URL.revokeObjectURL(pUrl);
    }, 'image/png');
  };
  img.src = url;
});
