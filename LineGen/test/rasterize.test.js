import test from "node:test";
import assert from "node:assert/strict";
import { sampleSpline } from "../src/core/spline.js";
import { rasterizeTrack } from "../src/core/rasterize.js";
import { DEFAULT_SETTINGS, createBlankTrack, createSampleTrack } from "../src/core/trackModel.js";

function straightTrack(overrides = {}) {
  return {
    ...DEFAULT_SETTINGS,
    ...createBlankTrack(),
    points: [
      { x: 0, y: 4, z: 0 },
      { x: 20, y: 4, z: 0 }
    ],
    closed: false,
    kerb: "none",
    kerbWidth: 0,
    kerbHeight: 0,
    support: "none",
    supportDepth: 0,
    markers: false,
    checkpoints: [],
    ...overrides
  };
}

function run(track) {
  const sampled = sampleSpline(track.points, track.closed, track.subdivisions);
  return { sampled, ...rasterizeTrack(track, sampled) };
}

test("straight track with odd width rasterizes to exact column counts", () => {
  const { volume, stats } = run(straightTrack({ width: 7 }));
  // Interior columns x=0..20: 7 cells across (z=-3..3) at surface block Y=3.
  // Both ends get a rounded cap reaching 3 cells past the endpoints.
  assert.equal(volume.count, 21 * 7 + 2 * (3 + 5 + 7));
  assert.equal(stats.size.x, 27); // x = -3..23
  assert.equal(stats.size.y, 1);
  assert.equal(stats.size.z, 7);
  assert.equal(stats.min.y, 3);
  for (let x = 0; x <= 20; x++) {
    for (let z = -3; z <= 3; z++)
      assert.equal(volume.getBlock(x, 3, z), "minecraft:packed_ice");
    assert.equal(volume.getBlock(x, 3, -4), undefined);
    assert.equal(volume.getBlock(x, 3, 4), undefined);
  }
  // Cap geometry: furthest cells sit at x = -3 and x = 23 with |dz| <= 1.
  assert.equal(volume.getBlock(-3, 3, 0), "minecraft:packed_ice");
  assert.equal(volume.getBlock(-3, 3, 1), "minecraft:packed_ice");
  assert.equal(volume.getBlock(-3, 3, 2), undefined);
  assert.equal(volume.getBlock(-4, 3, 0), undefined);
  assert.equal(volume.getBlock(23, 3, 0), "minecraft:packed_ice");
  assert.equal(volume.getBlock(24, 3, 0), undefined);
});

test("even widths are exact on aligned straight tracks", () => {
  const { volume } = run(straightTrack({ width: 6 }));
  // Endpoint columns are classified by the radial cap (7 cells), interior
  // columns keep the 6-wide lateral band, and each cap extends 3 cells out.
  assert.equal(volume.count, 19 * 6 + 2 * 7 + 2 * (5 + 5 + 1));
  for (let x = 1; x <= 19; x++) {
    let count = 0;
    for (let z = -5; z <= 5; z++)
      if (volume.getBlock(x, 3, z)) count++;
    assert.equal(count, 6);
  }
});

test("kerb forms a one-block band on both sides and supports are filled below", () => {
  const { volume } = run(
    straightTrack({
      width: 7,
      kerb: "minecraft:snow_block",
      kerbWidth: 1,
      kerbHeight: 1,
      support: "minecraft:stone",
      supportDepth: 2
    })
  );
  // Per interior column: 7 surface (1 + 2 support blocks) and 2 kerb columns
  // (2 kerb blocks + 2 support blocks).
  const interior = 21 * (7 * 3 + 2 * 4);
  assert.ok(volume.count > interior);
  for (let x = 0; x <= 20; x++) {
    for (let z = -3; z <= 3; z++) {
      assert.equal(volume.getBlock(x, 3, z), "minecraft:packed_ice");
      assert.equal(volume.getBlock(x, 2, z), "minecraft:stone");
      assert.equal(volume.getBlock(x, 1, z), "minecraft:stone");
      assert.equal(volume.getBlock(x, 0, z), undefined);
    }
    for (const z of [-4, 4]) {
      assert.equal(volume.getBlock(x, 3, z), "minecraft:snow_block");
      assert.equal(volume.getBlock(x, 4, z), "minecraft:snow_block");
      assert.equal(volume.getBlock(x, 2, z), "minecraft:stone");
      assert.equal(volume.getBlock(x, 1, z), "minecraft:stone");
    }
    assert.equal(volume.getBlock(x, 3, -5), undefined);
    assert.equal(volume.getBlock(x, 3, 5), undefined);
  }
});

test("checkpoint pillars are placed on both kerb outer edges", () => {
  const { volume } = run(
    straightTrack({
      width: 7,
      kerb: "minecraft:snow_block",
      kerbWidth: 1,
      kerbHeight: 1,
      markers: true,
      markerBlock: "minecraft:sea_lantern",
      markerHeight: 3,
      checkpoints: [{ t: 0.5 }]
    })
  );
  // Start gate at x = 0.5, checkpoint at mid-length x = 10.5.
  for (const z of [-4, 4])
    for (let y = 5; y <= 7; y++)
      assert.equal(volume.getBlock(0, y, z), "minecraft:gold_block");
  for (const z of [-4, 4])
    for (let y = 5; y <= 7; y++)
      assert.equal(volume.getBlock(10, y, z), "minecraft:sea_lantern");
  // Pillars sit one block above the kerb top (kerb occupies y=3,4 here).
  assert.equal(volume.getBlock(10, 4, 4), "minecraft:snow_block");
  assert.equal(volume.getBlock(10, 8, 4), undefined);
});

test("closed sample track rasterizes into a contiguous loop", () => {
  const track = createSampleTrack();
  const sampled = sampleSpline(track.points, track.closed, track.subdivisions);
  const { volume, stats } = rasterizeTrack(track, sampled);
  assert.equal(sampled.closed, true);
  assert.ok(sampled.length > 180);
  assert.ok(stats.blockCount > 2000);
  assert.ok(stats.size.x > 60 && stats.size.z > 50);
  assert.equal(stats.min.y, 0); // surface y=3, support depth 3 -> bottom y=0
  // Every sample center must rest on a surface or kerb block at its height.
  for (const p of sampled.samples) {
    const y = Math.round(p.y) - 1;
    const block = volume.getBlock(Math.floor(p.x), y, Math.floor(p.z));
    assert.ok(block, `missing block under sample at ${p.x},${p.z}`);
    assert.ok(block === "minecraft:packed_ice" || block === "minecraft:snow_block");
  }
});

test("multi-level crossing keeps both layers when supports would collide", () => {
  // A low straight and a high straight crossing in plan view.
  const track = straightTrack({
    points: [
      { x: 0, y: 4, z: 0 },
      { x: 20, y: 4, z: 0 }
    ],
    support: "minecraft:stone",
    supportDepth: 4
  });
  const sampled = sampleSpline(track.points, track.closed, track.subdivisions);
  const { volume } = rasterizeTrack(track, sampled);
  // Manually add a second pass at y=10 crossing over x=10.
  const upper = sampleSpline(
    [
      { x: 10, y: 10, z: -8 },
      { x: 10, y: 10, z: 8 }
    ],
    false,
    16
  );
  const upperTrack = { ...track, points: [{ x: 10, y: 10, z: -8 }, { x: 10, y: 10, z: 8 }] };
  const res = rasterizeTrack(upperTrack, upper);
  // Merge upper result into lower volume (as a layered rasterizer would).
  res.volume.forEach((pos, block) => {
    if (!volume.hasBlock(pos.x, pos.y, pos.z)) volume.setBlock(pos.x, pos.y, pos.z, block);
  });
  assert.equal(volume.getBlock(10, 3, 0), "minecraft:packed_ice"); // lower surface intact
  assert.equal(volume.getBlock(10, 9, 0), "minecraft:packed_ice"); // upper surface intact
  assert.equal(volume.getBlock(10, 5, 0), "minecraft:stone"); // support of upper layer
});
