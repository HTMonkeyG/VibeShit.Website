/**
 * Turn a track definition + sampled centerline into a block volume.
 *
 * Classification is done in the local frame of the nearest centerline
 * segment: the signed lateral offset decides surface / kerb bands, which
 * keeps even and odd track widths exact on axis-aligned straights.
 */

import { BlockVolume } from "./blockVolume.js";
import { START_BLOCK } from "./blocks.js";
import { frameAtDistance } from "./spline.js";

const EPS = 1e-9;

function refineCell(samples, closed, cx, cz, hint) {
  const n = samples.length;
  let best = null;

  const consider = (ia, ib) => {
    const a = samples[ia];
    const b = samples[ib];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    let u = 0;
    let cap = false;
    if (len2 > EPS) {
      const raw = ((cx - a.x) * dx + (cz - a.z) * dz) / len2;
      u = Math.max(0, Math.min(1, raw));
      if (!closed) {
        if (raw <= 0 && ia === 0) cap = true;
        if (raw >= 1 && ib === n - 1) cap = true;
      }
    }
    const qx = a.x + dx * u;
    const qz = a.z + dz * u;
    const ox = cx - qx;
    const oz = cz - qz;
    const d2 = ox * ox + oz * oz;
    if (best && d2 >= best.d2) return;
    const hlen = Math.sqrt(len2);
    let nx = 0;
    let nz = 0;
    if (hlen > EPS) {
      nx = -dz / hlen;
      nz = dx / hlen;
    }
    best = {
      d2,
      dist: Math.sqrt(d2),
      lateral: ox * nx + oz * nz,
      cap,
      y: a.y + (b.y - a.y) * u
    };
  };

  if (n === 1) {
    const p = samples[0];
    const ox = cx - p.x;
    const oz = cz - p.z;
    const d2 = ox * ox + oz * oz;
    return { d2, dist: Math.sqrt(d2), lateral: ox * p.nx + oz * p.nz, cap: true, y: p.y };
  }

  if (closed) {
    consider((hint - 1 + n) % n, hint);
    consider(hint, (hint + 1) % n);
  } else {
    if (hint > 0) consider(hint - 1, hint);
    if (hint < n - 1) consider(hint, hint + 1);
  }

  return best;
}

/**
 * @param {Object} track normalized track definition
 * @param {{samples: Array, length: number, closed: boolean}} sampled
 * @returns {{volume: BlockVolume, stats: Object}}
 */
export function rasterizeTrack(track, sampled) {
  const volume = new BlockVolume();
  const samples = (sampled && sampled.samples) || [];
  const length = sampled ? sampled.length : 0;

  if (samples.length === 0) {
    return {
      volume,
      stats: {
        length: 0,
        blockCount: 0,
        size: { x: 0, y: 0, z: 0 },
        min: { x: 0, y: 0, z: 0 },
        max: { x: 0, y: 0, z: 0 },
        gates: []
      }
    };
  }

  const surfaceBlock = track.surface || "minecraft:packed_ice";
  const width = Math.max(1, Number(track.width) || 7);
  const hasKerb = Boolean(track.kerb && track.kerb !== "none" && Number(track.kerbWidth) > 0);
  const kerbWidth = hasKerb ? Math.max(0, Number(track.kerbWidth) || 0) : 0;
  const kerbHeight = hasKerb ? Math.max(0, Math.floor(Number(track.kerbHeight) || 0)) : 0;
  const hasSupport = Boolean(track.support && track.support !== "none" && Number(track.supportDepth) > 0);
  const supportDepth = hasSupport ? Math.max(0, Math.floor(Number(track.supportDepth) || 0)) : 0;
  const half = width / 2;
  const outer = half + kerbWidth;
  const reach = Math.ceil(outer + 0.5);

  // Nearest-sample field, one layer per surface block level so multi-level
  // tracks (overpasses) do not collapse into each other.
  const field = new Map();
  const coarse2 = (reach + 0.75) * (reach + 0.75);

  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const surfaceY = Math.round(p.y) - 1;
    const bx0 = Math.floor(p.x - reach);
    const bx1 = Math.floor(p.x + reach);
    const bz0 = Math.floor(p.z - reach);
    const bz1 = Math.floor(p.z + reach);
    for (let bx = bx0; bx <= bx1; bx++) {
      for (let bz = bz0; bz <= bz1; bz++) {
        const dx = bx + 0.5 - p.x;
        const dz = bz + 0.5 - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > coarse2) continue;
        const key = bx + "|" + surfaceY + "|" + bz;
        const cur = field.get(key);
        if (!cur || d2 < cur.d2) field.set(key, { i, d2 });
      }
    }
  }

  const supportSeeds = [];

  for (const [key, best] of field) {
    const parts = key.split("|");
    const bx = Number(parts[0]);
    const sy = Number(parts[1]);
    const bz = Number(parts[2]);
    const cell = refineCell(samples, sampled.closed, bx + 0.5, bz + 0.5, best.i);
    const lat = cell.lateral;

    let kind = null;
    if (cell.cap) {
      // Rounded end cap for open tracks.
      if (cell.dist <= half + EPS) kind = "surface";
      else if (hasKerb && cell.dist <= outer + EPS) kind = "kerb";
    } else if (lat >= -half && lat < half) {
      kind = "surface";
    } else if (hasKerb && lat >= half && lat < half + kerbWidth) {
      kind = "kerb";
    } else if (hasKerb && lat >= -half - kerbWidth && lat < -half) {
      kind = "kerb";
    }

    if (kind === "surface") {
      volume.setBlock(bx, sy, bz, surfaceBlock);
      supportSeeds.push(bx, sy, bz);
    } else if (kind === "kerb") {
      for (let h = 0; h <= kerbHeight; h++)
        volume.setBlock(bx, sy + h, bz, track.kerb);
      supportSeeds.push(bx, sy, bz);
    }
  }

  // Support pillars under the track; never overwrite existing track blocks so
  // a lower pass is not clobbered by the support of an upper one.
  if (hasSupport) {
    for (let k = 0; k < supportSeeds.length; k += 3) {
      const bx = supportSeeds[k];
      const sy = supportSeeds[k + 1];
      const bz = supportSeeds[k + 2];
      for (let d = 1; d <= supportDepth; d++) {
        const y = sy - d;
        if (!volume.hasBlock(bx, y, bz))
          volume.setBlock(bx, y, bz, track.support);
      }
    }
  }

  // Checkpoint / start marker pillars.
  const gates = [];
  if (track.markers !== false && Number(track.markerHeight) > 0) {
    const markerHeight = Math.max(1, Math.floor(Number(track.markerHeight) || 3));
    const checkpointList = Array.isArray(track.checkpoints) ? track.checkpoints : [];
    const gateDefs = [{ t: 0, block: START_BLOCK, kind: "start" }];
    for (let i = 0; i < checkpointList.length; i++)
      gateDefs.push({ t: checkpointList[i].t, block: track.markerBlock || "minecraft:sea_lantern", kind: "checkpoint" });

    for (const def of gateDefs) {
      const frame = frameAtDistance(sampled, def.t * length);
      if (!frame) continue;
      gates.push({ ...def, frame });
      if (length <= EPS) continue;
      const lateral = outer > 0 ? outer - 0.5 : 0.5;
      const startY = Math.round(frame.y) + kerbHeight;
      const sides = [1, -1];
      for (const side of sides) {
        const wx = frame.x + frame.nx * lateral * side;
        const wz = frame.z + frame.nz * lateral * side;
        const bx = Math.floor(wx);
        const bz = Math.floor(wz);
        for (let h = 0; h < markerHeight; h++)
          volume.setBlock(bx, startY + h, bz, def.block);
      }
    }
  }

  const size = volume.getSize();
  return {
    volume,
    stats: {
      length,
      blockCount: volume.count,
      size: { x: size.x, y: size.y, z: size.z },
      min: size.min,
      max: size.max,
      gates
    }
  };
}
