import test from "node:test";
import assert from "node:assert/strict";
import { sampleSpline, frameAtDistance } from "../src/core/spline.js";

test("straight open spline has the right length and endpoints", () => {
  const sampled = sampleSpline(
    [
      { x: 0, y: 4, z: 0 },
      { x: 10, y: 4, z: 0 }
    ],
    false,
    8
  );
  assert.equal(sampled.closed, false);
  assert.ok(Math.abs(sampled.length - 10) < 1e-6);
  const first = sampled.samples[0];
  const last = sampled.samples[sampled.samples.length - 1];
  assert.equal(first.x, 0.5);
  assert.equal(first.z, 0.5);
  assert.equal(last.x, 10.5);
  assert.equal(last.z, 0.5);
  // Tangent points along +X, normal is perpendicular in XZ.
  assert.ok(Math.abs(first.tx - 1) < 1e-6);
  assert.ok(Math.abs(first.tz) < 1e-6);
  assert.ok(Math.abs(first.nx) < 1e-6);
  assert.ok(Math.abs(Math.abs(first.nz) - 1) < 1e-6);
});

test("closed loop wraps around and keeps continuity", () => {
  const points = [
    { x: -10, y: 4, z: -10 },
    { x: 10, y: 4, z: -10 },
    { x: 10, y: 4, z: 10 },
    { x: -10, y: 4, z: 10 }
  ];
  const sampled = sampleSpline(points, true, 12);
  assert.equal(sampled.closed, true);
  assert.equal(sampled.samples.length, 4 * 12);
  assert.ok(sampled.length > 70 && sampled.length < 90);

  const f0 = frameAtDistance(sampled, 0);
  const fL = frameAtDistance(sampled, sampled.length);
  const fWrap = frameAtDistance(sampled, sampled.length + 3);
  const f3 = frameAtDistance(sampled, 3);
  assert.ok(Math.abs(f0.x - fL.x) < 1e-6 && Math.abs(f0.z - fL.z) < 1e-6);
  assert.ok(Math.abs(fWrap.x - f3.x) < 1e-6 && Math.abs(fWrap.z - f3.z) < 1e-6);
});

test("frameAtDistance clamps on open tracks and interpolates smoothly", () => {
  const sampled = sampleSpline(
    [
      { x: 0, y: 4, z: 0 },
      { x: 6, y: 6, z: 0 },
      { x: 12, y: 4, z: 0 }
    ],
    false,
    8
  );
  const start = frameAtDistance(sampled, -5);
  assert.ok(Math.abs(start.x - 0.5) < 1e-6);
  const end = frameAtDistance(sampled, 9999);
  assert.ok(Math.abs(end.x - 12.5) < 1e-6);

  const mid = frameAtDistance(sampled, sampled.length / 2);
  assert.ok(Math.abs(mid.x - 6.5) < 0.8);
  // Tangent is normalized.
  assert.ok(Math.abs(Math.hypot(mid.tx, mid.ty, mid.tz) - 1) < 1e-6);
  // Normal is perpendicular to the horizontal tangent.
  assert.ok(Math.abs(mid.tx * mid.nx + mid.tz * mid.nz) < 1e-6);
});

test("degenerate inputs are handled", () => {
  const empty = sampleSpline([], true, 8);
  assert.deepEqual(empty.samples, []);
  assert.equal(empty.length, 0);
  assert.equal(frameAtDistance(empty, 1), null);

  const one = sampleSpline([{ x: 2, y: 5, z: 3 }], true, 8);
  assert.equal(one.samples.length, 1);
  assert.equal(one.closed, false);
  assert.equal(frameAtDistance(one, 1).x, 2.5);

  // Closed with only two points degrades to an open spline.
  const two = sampleSpline(
    [
      { x: 0, y: 4, z: 0 },
      { x: 4, y: 4, z: 0 }
    ],
    true,
    4
  );
  assert.equal(two.closed, false);
});
