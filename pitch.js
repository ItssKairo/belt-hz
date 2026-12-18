// Pitch of a plucked belt: YIN on a short, downsampled slice of audio.
function detectPitch(samples, rate, minHz = 30, maxHz = 500) {
  // Average blocks of samples down to about 8 kHz (also removes high-pitched hiss).
  const step = Math.max(1, Math.floor(rate / 8000));
  const sr = rate / step;
  const x = new Float32Array(Math.floor(samples.length / step));
  let mean = 0;
  for (let i = 0; i < x.length; i++) {
    let s = 0;
    for (let j = 0; j < step; j++) s += samples[i * step + j];
    x[i] = s / step;
    mean += x[i] / x.length;
  }
  for (let i = 0; i < x.length; i++) x[i] -= mean;

  const maxLag = Math.ceil(sr / minHz), minLag = Math.floor(sr / maxHz);
  const n = x.length - maxLag;
  if (n < maxLag) return null;

  const d = new Float32Array(maxLag + 1);
  d[0] = 1;
  let sum = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let v = 0;
    for (let i = 0; i < n; i++) { const e = x[i] - x[i + lag]; v += e * e; }
    sum += v;
    d[lag] = sum > 0 ? v * lag / sum : 1;
  }

  // First clear dip wins (avoids reporting an octave too low).
  let best = -1;
  for (let lag = minLag; lag < maxLag; lag++) {
    if (d[lag] < 0.15) {
      while (lag + 1 < maxLag && d[lag + 1] < d[lag]) lag++;
      best = lag;
      break;
    }
  }
  if (best < 0) {
    best = minLag;
    for (let lag = minLag + 1; lag < maxLag; lag++) if (d[lag] < d[best]) best = lag;
    if (d[best] > 0.35) return null; // too noisy to trust
  }
  const a = d[best - 1], b = d[best], c = d[best + 1];
  const den = a - 2 * b + c;
  const shift = den ? (a - c) / (2 * den) : 0;
  const hz = sr / (best + shift);
  if (hz < minHz || hz > maxHz) return null;
  return { hz, clarity: 1 - b };
}
// One number for a whole pluck. The twang at the start can read high or catch an
// overtone, so look at several slices of the ring and trust the later ones.
function readPluck(samples, rate, floor = 0) {
  const size = Math.round(rate * 0.25), found = [];
  const slice = at => {
    const part = samples.subarray(at, at + size);
    let sq = 0;
    for (const v of part) sq += v * v;
    if (Math.sqrt(sq / part.length) < Math.max(0.003, floor * 1.5)) return null; // died away
    const r = detectPitch(part, rate, 30, 600);
    return r && r.clarity > 0.7 ? r.hz : null;
  };
  for (let t = 0.12; Math.round(rate * t) + size <= samples.length; t += 0.08) {
    const hz = slice(Math.round(rate * t));
    if (hz) found.push(hz);
  }
  if (!found.length) return slice(Math.round(rate * 0.03)); // very short ring

  // Group slices that agree within 3%.
  const groups = [];
  for (const hz of found) {
    const g = groups.find(g => Math.abs(hz / g[0] - 1) < 0.03);
    if (g) g.push(hz); else groups.push([hz]);
  }
  let best = groups.reduce((a, b) => b.length >= a.length ? b : a);
  // If a note 2, 3 or 4 times lower also holds up, the higher one was an overtone.
  for (const g of groups) {
    const ratio = best[0] / g[0], n = Math.round(ratio);
    if (g.length >= 2 && n >= 2 && n <= 4 && Math.abs(ratio / n - 1) < 0.04) best = g;
  }
  const sorted = [...best].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
}
if (typeof module !== 'undefined') module.exports = { detectPitch, readPluck };
