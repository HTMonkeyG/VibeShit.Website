import test from "node:test";
import assert from "node:assert/strict";
import { sampleSpline } from "../src/core/spline.js";
import { rasterizeTrack } from "../src/core/rasterize.js";
import { volumeToFillCommands, commandsToText } from "../src/core/commands.js";
import { createSampleTrack } from "../src/core/trackModel.js";
import { BlockVolume } from "../src/core/blockVolume.js";

test("fill commands reconstruct the exact volume", () => {
  const track = createSampleTrack();
  const sampled = sampleSpline(track.points, track.closed, track.subdivisions);
  const { volume } = rasterizeTrack(track, sampled);
  const commands = volumeToFillCommands(volume);
  assert.ok(commands.length > 0);
  for (const cmd of commands)
    assert.match(cmd, /^\/fill ~\-?\d+ ~\-?\d+ ~\-?\d+ ~\-?\d+ ~\-?\d+ ~\-?\d+ minecraft:[a-z_]+$/);

  const size = volume.getSize();
  const rebuilt = new BlockVolume();
  for (const cmd of commands) {
    const m = cmd.match(/^\/fill ~(-?\d+) ~(-?\d+) ~(-?\d+) ~(-?\d+) ~(-?\d+) ~(-?\d+) (.+)$/);
    assert.ok(m, cmd);
    const nums = m.slice(1, 7).map(Number);
    const block = m[7];
    for (let x = nums[0]; x <= nums[3]; x++)
      for (let y = nums[1]; y <= nums[4]; y++)
        for (let z = nums[2]; z <= nums[5]; z++)
          rebuilt.setBlock(x + size.min.x, y + size.min.y, z + size.min.z, block);
  }
  assert.equal(rebuilt.count, volume.count);
  volume.forEach((pos, block) => {
    assert.equal(rebuilt.getBlock(pos.x, pos.y, pos.z), block);
  });
});

test("runs merge horizontally and split on block change", () => {
  const bv = new BlockVolume();
  bv.setBlock(0, 0, 0, "minecraft:packed_ice");
  bv.setBlock(1, 0, 0, "minecraft:packed_ice");
  bv.setBlock(2, 0, 0, "minecraft:packed_ice");
  bv.setBlock(3, 0, 0, "minecraft:snow_block");
  bv.setBlock(5, 0, 0, "minecraft:snow_block");
  const commands = volumeToFillCommands(bv);
  assert.deepEqual(commands, [
    "/fill ~0 ~0 ~0 ~2 ~0 ~0 minecraft:packed_ice",
    "/fill ~3 ~0 ~0 ~3 ~0 ~0 minecraft:snow_block",
    "/fill ~5 ~0 ~0 ~5 ~0 ~0 minecraft:snow_block"
  ]);
  assert.equal(commandsToText(commands).split("\n").length, 4);
});

test("empty volume produces no commands", () => {
  assert.deepEqual(volumeToFillCommands(new BlockVolume()), []);
});
