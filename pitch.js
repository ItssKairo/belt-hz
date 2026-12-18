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
if (typeof module !== 'undefined') module.exports = detectPitch;
