export type Simulation = {
  size: number;
  phase: Float64Array;
  residual: Float64Array;
  mirror: Float64Array;
  sensor: number[];
  interaction: number[][];
  control: number[][];
  before: Float64Array;
  after: Float64Array;
  ideal: Float64Array;
  rmsBefore: number;
  rmsAfter: number;
  strehlBefore: number;
  strehlAfter: number;
  fwhmBefore: number;
  fwhmAfter: number;
};

const N = 64;
const LENS = 8;
const ACT = 8;
const IDX = (x: number, y: number, n = N) => y * n + x;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function gaussianBasis(x: number, y: number, ax: number, ay: number, sigma: number) {
  const dx = x - ax, dy = y - ay;
  return Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
}

// A finite random Fourier screen with a Kolmogorov-like k^(-11/3) power spectrum.
function makePhase(strength: number, seed: number): Float64Array {
  const out = new Float64Array(N * N);
  let state = seed >>> 0;
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const modes: { kx: number; ky: number; amp: number; phase: number }[] = [];
  for (let ky = -7; ky <= 7; ky++) {
    for (let kx = -7; kx <= 7; kx++) {
      const k2 = kx * kx + ky * ky;
      if (!k2 || k2 > 50 || (kx === 0 && ky === 0)) continue;
      const amp = Math.pow(k2, -11 / 12) * (random() * 0.8 + 0.2);
      modes.push({ kx, ky, amp, phase: random() * Math.PI * 2 });
    }
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const px = x / N, py = y / N;
      let value = 0;
      for (const m of modes) value += m.amp * Math.cos(2 * Math.PI * (m.kx * px + m.ky * py) + m.phase);
      out[IDX(x, y)] = value;
    }
  }
  const mean = out.reduce((a, b) => a + b, 0) / out.length;
  let variance = 0;
  for (let i = 0; i < out.length; i++) {
    out[i] -= mean;
    variance += out[i] * out[i];
  }
  const rms = Math.sqrt(variance / out.length) || 1;
  for (let i = 0; i < out.length; i++) out[i] = out[i] / rms * strength;
  return out;
}

function gradient(field: Float64Array, x: number, y: number) {
  const xm = Math.max(0, x - 1), xp = Math.min(N - 1, x + 1);
  const ym = Math.max(0, y - 1), yp = Math.min(N - 1, y + 1);
  return {
    x: (field[IDX(xp, y)] - field[IDX(xm, y)]) / Math.max(1, xp - xm),
    y: (field[IDX(x, yp)] - field[IDX(x, ym)]) / Math.max(1, yp - ym),
  };
}

function solveLinear(matrix: number[][], vector: number[]): number[] {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-10) continue;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const div = a[col][col];
    for (let j = col; j <= n; j++) a[col][j] /= div;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row, i) => Number.isFinite(row[n]) ? row[n] : 0);
}

function buildBasis() {
  const basis: Float64Array[] = [];
  const sigma = 0.105;
  for (let ay = 0; ay < ACT; ay++) for (let ax = 0; ax < ACT; ax++) {
    const b = new Float64Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      b[IDX(x, y)] = gaussianBasis(x / (N - 1), y / (N - 1), (ax + 0.5) / ACT, (ay + 0.5) / ACT, sigma);
    }
    basis.push(b);
  }
  return basis;
}

function sensorSlopes(field: Float64Array): number[] {
  const values: number[] = [];
  const step = N / LENS;
  for (let ly = 0; ly < LENS; ly++) for (let lx = 0; lx < LENS; lx++) {
    const cx = Math.round((lx + 0.5) * step);
    const cy = Math.round((ly + 0.5) * step);
    let sx = 0, sy = 0, count = 0;
    for (let y = Math.max(1, cy - 2); y < Math.min(N - 1, cy + 2); y++) {
      for (let x = Math.max(1, cx - 2); x < Math.min(N - 1, cx + 2); x++) {
        if (((x - N / 2) ** 2 + (y - N / 2) ** 2) < (N * 0.48) ** 2) {
          const g = gradient(field, x, y); sx += g.x; sy += g.y; count++;
        }
      }
    }
    values.push(count ? sx / count : 0, count ? sy / count : 0);
  }
  return values;
}

function makeInteraction(basis: Float64Array[]): number[][] {
  const cols = basis.length;
  const rows = LENS * LENS * 2;
  const A = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let j = 0; j < cols; j++) {
    const s = sensorSlopes(basis[j]);
    for (let i = 0; i < rows; i++) A[i][j] = s[i];
  }
  return A;
}

function makeControl(A: number[][], lambda = 0.0008): number[][] {
  const rows = A.length, cols = A[0]?.length ?? 0;
  const normal = Array.from({ length: cols }, () => Array(cols).fill(0));
  for (let i = 0; i < cols; i++) for (let j = 0; j < cols; j++) {
    let sum = 0;
    for (let k = 0; k < rows; k++) sum += A[k][i] * A[k][j];
    normal[i][j] = sum + (i === j ? lambda : 0);
  }
  const control = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    const rhs = Array(cols).fill(0);
    for (let i = 0; i < cols; i++) rhs[i] = A[r].reduce((sum, value, k) => sum + value * A[k][i], 0);
    const solved = solveLinear(normal, rhs);
    for (let i = 0; i < cols; i++) control[i][r] = solved[i];
  }
  return control;
}

function fft1(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (inverse ? 2 : -2) * Math.PI / len;
    const wlenR = Math.cos(angle), wlenI = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      for (let j = 0; j < len / 2; j++) {
        const uR = re[i + j], uI = im[i + j];
        const vR = re[i + j + len / 2] * wr - im[i + j + len / 2] * wi;
        const vI = re[i + j + len / 2] * wi + im[i + j + len / 2] * wr;
        re[i + j] = uR + vR; im[i + j] = uI + vI;
        re[i + j + len / 2] = uR - vR; im[i + j + len / 2] = uI - vI;
        const nextR = wr * wlenR - wi * wlenI;
        wi = wr * wlenI + wi * wlenR; wr = nextR;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

const CACHED_BASIS = buildBasis();
const CACHED_INTERACTION = makeInteraction(CACHED_BASIS);
const CACHED_CONTROL = makeControl(CACHED_INTERACTION);

function fft2Intensity(phase: Float64Array): Float64Array {
  const re = new Float64Array(N * N), im = new Float64Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const inside = (x - N / 2) ** 2 + (y - N / 2) ** 2 <= (N * 0.47) ** 2;
    if (inside) { re[IDX(x, y)] = Math.cos(phase[IDX(x, y)]); im[IDX(x, y)] = Math.sin(phase[IDX(x, y)]); }
  }
  const rr = new Float64Array(N), ii = new Float64Array(N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) { rr[x] = re[IDX(x, y)]; ii[x] = im[IDX(x, y)]; }
    fft1(rr, ii);
    for (let x = 0; x < N; x++) { re[IDX(x, y)] = rr[x]; im[IDX(x, y)] = ii[x]; }
  }
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) { rr[y] = re[IDX(x, y)]; ii[y] = im[IDX(x, y)]; }
    fft1(rr, ii);
    for (let y = 0; y < N; y++) { re[IDX(x, y)] = rr[y]; im[IDX(x, y)] = ii[y]; }
  }
  const raw = new Float64Array(N * N);
  for (let i = 0; i < raw.length; i++) raw[i] = re[i] * re[i] + im[i] * im[i];
  // Center the zero spatial frequency for display and FWHM measurement.
  const shifted = new Float64Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    shifted[IDX(x, y)] = raw[IDX((x + N / 2) % N, (y + N / 2) % N)];
  }
  return shifted;
}

function fwhm(image: Float64Array): number {
  const center = N / 2;
  const peak = image[IDX(center, center)];
  let count = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (image[IDX(x, y)] >= peak / 2) count++;
  return 2 * Math.sqrt(count / Math.PI);
}

function rms(field: Float64Array): number {
  let sum = 0, count = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if ((x - N / 2) ** 2 + (y - N / 2) ** 2 <= (N * 0.47) ** 2) { sum += field[IDX(x, y)] ** 2; count++; }
  }
  return Math.sqrt(sum / Math.max(1, count));
}

export function runSimulation(strength: number, seed: number, wavelengthNm: number): Simulation {
  const phase = makePhase(clamp(strength, 0, 3), seed);
  const basis = CACHED_BASIS;
  const interaction = CACHED_INTERACTION;
  const control = CACHED_CONTROL;
  const sensor = sensorSlopes(phase);
  const commands = control.map(row => row.reduce((sum, value, i) => sum + value * sensor[i], 0));
  const residual = new Float64Array(N * N);
  const mirror = new Float64Array(N * N);
  for (let i = 0; i < residual.length; i++) {
    let correction = 0;
    for (let j = 0; j < basis.length; j++) correction += commands[j] * basis[j][i];
    residual[i] = phase[i] - correction;
    // Reflective DM: phase shift = 4*pi*h/lambda.
    mirror[i] = -correction * wavelengthNm / (4 * Math.PI);
  }
  const zero = new Float64Array(N * N);
  const before = fft2Intensity(phase);
  const after = fft2Intensity(residual);
  const ideal = fft2Intensity(zero);
  const idealPeak = Math.max(...ideal);
  const peakBefore = Math.max(...before);
  const peakAfter = Math.max(...after);
  return {
    size: N, phase, residual, mirror, sensor, interaction, control,
    before, after, ideal,
    rmsBefore: rms(phase), rmsAfter: rms(residual),
    strehlBefore: peakBefore / Math.max(1e-12, idealPeak),
    strehlAfter: peakAfter / Math.max(1e-12, idealPeak),
    fwhmBefore: fwhm(before), fwhmAfter: fwhm(after),
  };
}

export function drawPsf(canvas: HTMLCanvasElement | null, values: Float64Array) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const n = N, image = ctx.createImageData(n, n);
  let peak = 0;
  for (let i = 0; i < values.length; i++) peak = Math.max(peak, values[i]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = Math.pow(clamp(values[IDX(x, y)] / Math.max(peak, 1e-12), 0, 1), 0.42);
    const p = (y * n + x) * 4;
    image.data[p] = Math.round(20 + 90 * v);
    image.data[p + 1] = Math.round(45 + 170 * v);
    image.data[p + 2] = Math.round(75 + 180 * v);
    image.data[p + 3] = 255;
  }
  const temp = document.createElement('canvas');
  temp.width = n; temp.height = n;
  temp.getContext('2d')?.putImageData(image, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(temp, 0, 0, canvas.width, canvas.height);
}

export function matrixPreview(matrix: number[][], rows = 8, cols = 8): string[][] {
  return matrix.slice(0, rows).map(row => row.slice(0, cols).map(v => Number.isFinite(v) ? v.toFixed(3) : '0.000'));
}