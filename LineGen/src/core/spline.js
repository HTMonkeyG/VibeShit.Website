/**
 * Centripetal-free Catmull-Rom spline sampling.
 *
 * Point format: { x, y, z } where `y` is the surface elevation (the walkable
 * top face of the track) and x / z are grid coordinates. The horizontal
 * position of a control point is (x + 0.5, z + 0.5) so integer coordinates
 * land on block centres.
 */

const EPS = 1e-9;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

/**
 * Sample the spline through the control points.
 *
 * @param {Array<{x:number,y:number,z:number}>} points
 * @param {boolean} closed
 * @param {number} subdivisions samples per control segment
 * @returns {{samples: Array<Object>, length: number, closed: boolean, subdivisions: number}}
 */
export function sampleSpline(points, closed = false, subdivisions = 24) {
  const pts = Array.isArray(points) ? points : [];
  const sub = Math.max(2, Math.floor(Number(subdivisions) || 24));
  const isClosed = Boolean(closed) && pts.length >= 3;

  if (pts.length === 0)
    return { samples: [], length: 0, closed: isClosed, subdivisions: sub };

  if (pts.length === 1) {
    const p = { x: Number(pts[0].x) + 0.5, y: Number(pts[0].y) || 0, z: Number(pts[0].z) + 0.5 };
    return {
      samples: [{ ...p, s: 0, tx: 0, ty: 0, tz: 1, nx: -1, nz: 0 }],
      length: 0,
      closed: false,
      subdivisions: sub
    };
  }

  const n = pts.length;
  const raw = [];
  const segmentCount = isClosed ? n : n - 1;

  for (let seg = 0; seg < segmentCount; seg++) {
    const p1 = pts[seg];
    const p2 = pts[(seg + 1) % n];
    const p0 = isClosed ? pts[(seg - 1 + n) % n] : pts[Math.max(seg - 1, 0)];
    const p3 = isClosed ? pts[(seg + 2) % n] : pts[Math.min(seg + 2, n - 1)];

    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      raw.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t) + 0.5,
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t) + 0.5
      });
    }
  }

  if (!isClosed) {
    const last = pts[n - 1];
    raw.push({ x: last.x + 0.5, y: last.y, z: last.z + 0.5 });
  }

  const m = raw.length;
  const s = new Array(m).fill(0);
  for (let i = 1; i < m; i++) {
    const a = raw[i - 1];
    const b = raw[i];
    s[i] = s[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }

  let length = s[m - 1];
  if (isClosed) {
    const a = raw[m - 1];
    const b = raw[0];
    length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }

  const samples = raw.map((p, i) => {
    const prev = isClosed ? raw[(i - 1 + m) % m] : raw[Math.max(i - 1, 0)];
    const next = isClosed ? raw[(i + 1) % m] : raw[Math.min(i + 1, m - 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    let dz = next.z - prev.z;
    let len = Math.hypot(dx, dy, dz);
    if (len < EPS) {
      dx = 0;
      dy = 0;
      dz = 1;
      len = 1;
    }
    const tx = dx / len;
    const ty = dy / len;
    const tz = dz / len;
    const h = Math.hypot(tx, tz);
    const nx = h > EPS ? -tz / h : -1;
    const nz = h > EPS ? tx / h : 0;
    return { ...p, s: s[i], tx, ty, tz, nx, nz };
  });

  return { samples, length, closed: isClosed, subdivisions: sub };
}

/**
 * Interpolate a frame at an arc-length distance along the sampled track.
 * Wraps on closed tracks; clamps on open tracks.
 */
export function frameAtDistance(sampled, distance) {
  if (!sampled || !sampled.samples || sampled.samples.length === 0)
    return null;

  const samples = sampled.samples;
  const m = samples.length;
  const L = sampled.length;

  if (m === 1 || L <= EPS) {
    const p = samples[0];
    return { x: p.x, y: p.y, z: p.z, tx: p.tx, ty: p.ty, tz: p.tz, nx: p.nx, nz: p.nz, s: 0, index: 0 };
  }

  let d = distance;
  if (sampled.closed) {
    d = ((d % L) + L) % L;
  } else {
    d = Math.max(0, Math.min(L, d));
  }

  // Binary search for the segment containing d.
  let lo = 0;
  let hi = m - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= d) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const a = samples[i];
  const j = sampled.closed ? (i + 1) % m : Math.min(i + 1, m - 1);
  const b = samples[j];

  let segEnd;
  if (j > i) segEnd = b.s;
  else segEnd = L;
  const segLen = Math.max(segEnd - a.s, EPS);
  const u = Math.max(0, Math.min(1, (d - a.s) / segLen));

  const x = a.x + (b.x - a.x) * u;
  const y = a.y + (b.y - a.y) * u;
  const z = a.z + (b.z - a.z) * u;
  const dx = a.tx + (b.tx - a.tx) * u;
  const dy = a.ty + (b.ty - a.ty) * u;
  const dz = a.tz + (b.tz - a.tz) * u;
  const len = Math.hypot(dx, dy, dz) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const tz = dz / len;
  const h = Math.hypot(tx, tz);
  const nx = h > EPS ? -tz / h : a.nx;
  const nz = h > EPS ? tx / h : a.nz;

  return { x, y, z, tx, ty, tz, nx, nz, s: d, index: i };
}
