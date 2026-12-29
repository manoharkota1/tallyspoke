'use strict';

// A fixed noise seed keeps the finish stable across refreshes and pixel densities.
function paintGauge(canvas, fraction) {
  const size = 640;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(size, size);
  const tau = Math.PI * 2;
  const stop = Math.min(1, fraction) * tau;
  let seed = 439;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - size / 2;
      const dy = y - size / 2;
      const r = Math.hypot(dx, dy);
      if (r < 190 || r > 280) continue;
      const a = (Math.atan2(dx, -dy) + tau) % tau;
      if (stop > 0 && stop < tau && (Math.abs(a - stop) < 0.012 || Math.min(a, tau-a) < 0.012)) continue;
      const used = a < stop;
      const t = (r - 190) / 90;
      const light = Math.sin(a * 2 + 0.6) * 0.19 + 0.83;
      const bevel = Math.sin((t - 0.25) * Math.PI) * 0.24;
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const grain = (seed / 4294967296 - 0.5) * 101;
      const edge = t > 0.975 || t < 0.02 ? 57 : 0;
      const highlight = 56 * Math.exp(-Math.pow((t - 0.72) * 6, 2));
      const color = used ? [255, 46, 56] : [132, 67, 252];
      const offset = (y * size + x) * 4;
      for (let i = 0; i < 3; i++) {
        pixels.data[offset + i] = color[i] * (light + bevel) + grain + edge + highlight * 0.68;
      }
      pixels.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.translate(size / 2, size / 2);
  for (let i = 0; i < 100; i++) {
    ctx.fillStyle = i % 5 ? '#68686d' : '#c1c0bd';
    ctx.fillRect(-1, -295, i % 5 ? 1.7 : 3, i % 5 ? -8 : -17);
    ctx.rotate(tau / 100);
  }
}

function showContext(sample) {
  const panel = document.getElementById('context');
  panel.hidden = !sample;
  if (!sample) return;
  const { used, limit, caption } = sample;
  const canvas = document.getElementById('dial');
  const fraction = used / limit;
  if (canvas.dataset.fraction !== String(fraction)) {
    paintGauge(canvas, fraction);
    if (canvas.dataset.fraction && !document.body.classList.contains('still') &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      canvas.animate([{opacity:0.6}, {opacity:1}], {duration:260});
    }
    canvas.dataset.fraction = String(fraction);
  }
  document.getElementById('percent').textContent = Math.round(fraction * 100) + '%';
  document.getElementById('used').textContent = used.toLocaleString('en-US');
  document.getElementById('capacity').textContent = limit.toLocaleString('en-US');
  document.getElementById('remaining').textContent = Math.max(0, limit - used).toLocaleString('en-US') + ' tokens left';
  document.getElementById('caption').textContent = caption;
}
