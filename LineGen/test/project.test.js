import test from "node:test";
import assert from "node:assert/strict";
import { serializeProject, parseProject } from "../src/core/project.js";
import {
  createSampleTrack,
  normalizeTrack,
  addAutoCheckpoint,
  removeCheckpoint,
  suggestCheckpointT
} from "../src/core/trackModel.js";

test("project JSON round-trips", () => {
  const track = createSampleTrack();
  const text = serializeProject(track);
  const parsed = parseProject(text);
  assert.deepEqual(parsed, track);
});

test("parseProject rejects invalid input", () => {
  assert.throws(() => parseProject("not json"), /JSON/);
  assert.throws(() => parseProject("{}"), /缺少赛道数据/);
});

test("normalizeTrack clamps and repairs fields", () => {
  const track = normalizeTrack({
    name: "  测试  ",
    points: [
      { x: 1.4, z: -2.6, y: 10 },
      { x: 9999, z: 0 },
      { x: "bad", z: 1 }
    ],
    width: 999,
    subdivisions: 1,
    surface: "minecraft:diamond_block",
    kerb: "none",
    kerbWidth: -3,
    supportDepth: 100,
    markerBlock: "minecraft:unknown",
    checkpoints: [{ t: 1.5 }, { t: 0.2 }, "bad"]
  });
  assert.equal(track.name, "测试");
  assert.equal(track.points.length, 2);
  assert.deepEqual(track.points[0], { x: 1, y: 10, z: -3 });
  assert.equal(track.points[1].x, 512);
  assert.equal(track.width, 15);
  assert.equal(track.subdivisions, 4);
  assert.equal(track.surface, "minecraft:packed_ice");
  assert.equal(track.kerb, "none");
  assert.equal(track.kerbWidth, 0);
  assert.equal(track.supportDepth, 12);
  assert.equal(track.markerBlock, "minecraft:sea_lantern");
  assert.deepEqual(track.checkpoints.map((c) => c.t), [0.2, 0.995]);
});

test("invalid tracks fall back to blank defaults", () => {
  const track = normalizeTrack({ points: [] });
  assert.ok(track.points.length >= 2);
  assert.equal(track.name, "未命名赛道");
});

test("checkpoint suggestion fills the largest gap", () => {
  assert.equal(suggestCheckpointT([]), 0.5);
  const t = suggestCheckpointT([{ t: 0.2 }, { t: 0.3 }]);
  assert.ok(Math.abs(t - 0.65) < 1e-9);
  const added = addAutoCheckpoint({ checkpoints: [{ t: 0.2 }] });
  assert.equal(added.index, 1);
  assert.ok(Math.abs(added.track.checkpoints[1].t - 0.6) < 1e-9);
  const removed = removeCheckpoint(added.track, 0);
  assert.equal(removed.checkpoints.length, 1);
});
