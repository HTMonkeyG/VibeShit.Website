import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { BlockVolume } from "../src/core/blockVolume.js";
import { encodeMcstructure, sanitizeFileName } from "../src/core/mcstructure.js";
import { BLOCK_VERSION } from "../src/core/blocks.js";

const require = createRequire(import.meta.url);
const MCStructure = require("mcstructure-js");

function makeVolume() {
  const bv = new BlockVolume();
  bv.setBlock(-2, 3, -1, "minecraft:packed_ice");
  bv.setBlock(-1, 3, -1, "minecraft:packed_ice");
  bv.setBlock(-2, 3, 0, "minecraft:snow_block");
  bv.setBlock(-2, 4, 0, "minecraft:snow_block");
  bv.setBlock(0, 3, 0, "minecraft:stone");
  return bv;
}

test("encoded structure round-trips through mcstructure-js", () => {
  const bv = makeVolume();
  const bytes = encodeMcstructure(bv);
  assert.ok(bytes instanceof Uint8Array);
  // Little-endian nameless root compound: first byte is TAG_Compound, then empty name.
  assert.equal(bytes[0], 10);
  assert.equal(bytes[1], 0);
  assert.equal(bytes[2], 0);

  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const parsed = MCStructure.deserialize(ab);

  const size = bv.getSize();
  assert.equal(parsed.version, 1);
  assert.deepEqual(parsed.size, { xL: size.x, yL: size.y, zL: size.z });
  assert.deepEqual(parsed.origin, { x: 0, y: 0, z: 0 });

  // Palette order follows volume iteration order.
  const names = parsed.palette.block.map((b) => b.name);
  assert.deepEqual([...names].sort(), [
    "minecraft:packed_ice",
    "minecraft:snow_block",
    "minecraft:stone"
  ]);
  for (const entry of parsed.palette.block) {
    assert.equal(entry.version, BLOCK_VERSION);
    assert.deepEqual(Object.keys(entry.states), []);
  }

  const N = size.x * size.y * size.z;
  assert.equal(parsed.blockIndices.extron.length, N);
  assert.equal(parsed.blockIndices.intron.length, N);
  assert.ok(parsed.blockIndices.intron.every((v) => v === -1));

  bv.forEach((pos, block) => {
    const got = parsed.getBlock({
      x: pos.x - size.min.x,
      y: pos.y - size.min.y,
      z: pos.z - size.min.z
    });
    assert.equal(got.name, block);
  });

  // Empty cells stay -1 (structure void).
  const filled = new Set();
  bv.forEach((pos) => {
    const x = pos.x - size.min.x;
    const y = pos.y - size.min.y;
    const z = pos.z - size.min.z;
    filled.add((x * size.y + y) * size.z + z);
  });
  for (let i = 0; i < N; i++)
    assert.equal(parsed.blockIndices.extron[i] === -1, !filled.has(i));
});

test("block index formula is (x * Y + y) * Z + z", () => {
  // Size 2x2x2: local (1,1,1) -> index (1*2+1)*2+1 = 7? No: bounds are 0..1
  // with only (0,0,0), (1,0,0), (0,1,0), (0,0,1) and (1,1,1) present, so
  // size is 2x2x2 and (1,1,1) -> (1*2+1)*2+1 = 7.
  const clean = new BlockVolume();
  clean.setBlock(0, 0, 0, "minecraft:stone");
  clean.setBlock(1, 0, 0, "minecraft:stone");
  clean.setBlock(0, 1, 0, "minecraft:stone");
  clean.setBlock(0, 0, 1, "minecraft:stone");
  clean.setBlock(1, 1, 1, "minecraft:gold_block");
  const bytes = encodeMcstructure(clean);
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const parsed = MCStructure.deserialize(ab);
  assert.equal(parsed.size.xL, 2);
  assert.equal(parsed.palette.block[parsed.blockIndices.extron[0]].name, "minecraft:stone");
  assert.equal(parsed.palette.block[parsed.blockIndices.extron[2]].name, "minecraft:stone"); // (0,1,0)
  assert.equal(parsed.palette.block[parsed.blockIndices.extron[1]].name, "minecraft:stone"); // (0,0,1)
  assert.equal(parsed.palette.block[parsed.blockIndices.extron[7]].name, "minecraft:gold_block"); // (1,1,1)
  assert.equal(parsed.palette.block[parsed.blockIndices.extron[3]], undefined); // (1,0,0) void
});

test("empty volume cannot be exported", () => {
  assert.throws(() => encodeMcstructure(new BlockVolume()), /为空/);
});

test("sanitizeFileName strips path characters", () => {
  assert.equal(sanitizeFileName("环湖 冰道/v2"), "环湖_冰道_v2");
  assert.equal(sanitizeFileName("   "), "track");
  assert.equal(sanitizeFileName("a:b*c?"), "a_b_c");
});
