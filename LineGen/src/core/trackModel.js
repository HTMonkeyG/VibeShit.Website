/**
 * Track project schema, defaults, sample tracks and normalization.
 */

import { BLOCKS, SURFACE_BLOCKS, KERB_BLOCKS, SUPPORT_BLOCKS, MARKER_BLOCKS } from "./blocks.js";

export const DEFAULT_SETTINGS = {
  closed: true,
  width: 7,
  subdivisions: 24,
  surface: "minecraft:packed_ice",
  kerb: "minecraft:snow_block",
  kerbWidth: 1,
  kerbHeight: 1,
  support: "minecraft:stone",
  supportDepth: 3,
  markers: true,
  markerBlock: "minecraft:sea_lantern",
  markerHeight: 3
};

export const LIMITS = {
  x: [-512, 512],
  y: [-32, 128],
  width: [3, 15],
  subdivisions: [4, 64],
  kerbWidth: [0, 4],
  kerbHeight: [0, 3],
  supportDepth: [0, 12],
  markerHeight: [0, 8]
};

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function clampInt(v, [a, b], fallback) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return clamp(n, a, b);
}

function clampNum(v, [a, b], fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return clamp(n, a, b);
}

function pickBlock(value, list, fallback, allowNone = false) {
  if (allowNone && value === "none") return "none";
  if (list.includes(value)) return value;
  if (BLOCKS[value]) return value;
  return fallback;
}

export function createBlankTrack() {
  return {
    ...DEFAULT_SETTINGS,
    name: "未命名赛道",
    points: [
      { x: -20, y: 4, z: -16 },
      { x: 20, y: 4, z: -16 },
      { x: 20, y: 4, z: 16 },
      { x: -20, y: 4, z: 16 }
    ],
    checkpoints: []
  };
}

export function createSampleTrack() {
  return {
    name: "环湖冰道",
    points: [
      { x: -22, y: 4, z: -26 },
      { x: 12, y: 4, z: -28 },
      { x: 30, y: 4, z: -16 },
      { x: 32, y: 4, z: 6 },
      { x: 20, y: 4, z: 22 },
      { x: -4, y: 4, z: 28 },
      { x: -24, y: 4, z: 18 },
      { x: -32, y: 4, z: -4 }
    ],
    ...DEFAULT_SETTINGS,
    name: "环湖冰道",
    checkpoints: [{ t: 0.34 }, { t: 0.67 }]
  };
}

/**
 * Coerce arbitrary JSON into a valid track object.
 */
export function normalizeTrack(raw) {
  const base = createBlankTrack();
  if (!raw || typeof raw !== "object") return base;

  const points = [];
  if (Array.isArray(raw.points)) {
    for (const p of raw.points) {
      if (!p || typeof p !== "object") continue;
      const x = clampNum(Math.round(Number(p.x)), LIMITS.x, NaN);
      const z = clampNum(Math.round(Number(p.z)), LIMITS.x, NaN);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      const y = clampNum(Math.round(Number(p.y ?? 4)), LIMITS.y, 4);
      points.push({ x, y, z });
    }
  }

  const checkpoints = [];
  if (Array.isArray(raw.checkpoints)) {
    for (const c of raw.checkpoints) {
      const t = typeof c === "object" && c !== null ? Number(c.t) : Number(c);
      if (!Number.isFinite(t)) continue;
      checkpoints.push({ t: clamp(t, 0.005, 0.995) });
    }
    checkpoints.sort((a, b) => a.t - b.t);
  }

  return {
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 48) : base.name,
    points: points.length >= 2 ? points : base.points,
    closed: raw.closed !== false,
    width: clampInt(raw.width, LIMITS.width, DEFAULT_SETTINGS.width),
    subdivisions: clampInt(raw.subdivisions, LIMITS.subdivisions, DEFAULT_SETTINGS.subdivisions),
    surface: SURFACE_BLOCKS.includes(raw.surface) ? raw.surface : DEFAULT_SETTINGS.surface,
    kerb: pickBlock(raw.kerb, KERB_BLOCKS, DEFAULT_SETTINGS.kerb, true),
    kerbWidth: clampInt(raw.kerbWidth, LIMITS.kerbWidth, DEFAULT_SETTINGS.kerbWidth),
    kerbHeight: clampInt(raw.kerbHeight, LIMITS.kerbHeight, DEFAULT_SETTINGS.kerbHeight),
    support: pickBlock(raw.support, SUPPORT_BLOCKS, DEFAULT_SETTINGS.support, true),
    supportDepth: clampInt(raw.supportDepth, LIMITS.supportDepth, DEFAULT_SETTINGS.supportDepth),
    markers: raw.markers !== false,
    markerBlock: MARKER_BLOCKS.includes(raw.markerBlock) ? raw.markerBlock : DEFAULT_SETTINGS.markerBlock,
    markerHeight: clampInt(raw.markerHeight, LIMITS.markerHeight, DEFAULT_SETTINGS.markerHeight),
    checkpoints
  };
}

/**
 * Suggest a t for a new checkpoint at the middle of the largest gap.
 * Returns null when there is no usable gap left.
 */
export function suggestCheckpointT(checkpoints) {
  const ts = (checkpoints || []).map((c) => c.t).sort((a, b) => a - b);
  const stops = [0, ...ts, 1];
  let bestGap = 0;
  let bestT = null;
  for (let i = 0; i < stops.length - 1; i++) {
    const gap = stops[i + 1] - stops[i];
    if (gap > bestGap) {
      bestGap = gap;
      bestT = stops[i] + gap / 2;
    }
  }
  if (bestGap < 0.02) return null;
  return clamp(bestT, 0.005, 0.995);
}

export function addAutoCheckpoint(track) {
  const t = suggestCheckpointT(track.checkpoints);
  if (t === null) return { track, index: -1 };
  const checkpoints = [...track.checkpoints, { t }].sort((a, b) => a.t - b.t);
  return { track: { ...track, checkpoints }, index: checkpoints.findIndex((c) => c.t === t) };
}

export function removeCheckpoint(track, index) {
  return {
    ...track,
    checkpoints: track.checkpoints.filter((_, i) => i !== index)
  };
}
