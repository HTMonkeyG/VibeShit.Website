// Regression test against real bedrock_server.exe 1.20.0.01 output.
// Ground truth was captured from a seed-0 world: chest block entities (LootTableSeed) and
// hopper-extracted loot for the 9 End City chests of chunks (65,-19) and (-54,-55).
// Run: npx esbuild tools/verify_loot.mjs --bundle --platform=node --format=cjs --outfile=tools/_vl.cjs && node tools/_vl.cjs
import data from '../src/data/endcity.json';
import { generateEndCity, parseSeed, rollChestLoot } from '../src/engine.js';

const GT = {
  'default': [
    // city (65,-19), y=60
    { chunk: [65, -19], y: 60, pos: [1028, 133, -295], seed: 771983017, stacks: { iron_pickaxe: 1, diamond_chestplate: 1, iron_leggings: 1 } },
    { chunk: [65, -19], y: 60, pos: [1030, 133, -297], seed: 1294497117, stacks: { iron_chestplate: 2 } },
    { chunk: [65, -19], y: 60, pos: [1105, 127, -302], seed: 943659603, stacks: { beetroot_seeds: 7, gold_ingot: 3, iron_shovel: 1 } },
    { chunk: [65, -19], y: 60, pos: [1105, 127, -300], seed: 1692205533, stacks: { iron_ingot: 4, gold_ingot: 3, diamond: 3, iron_helmet: 1, diamond_leggings: 1 } },
    // city (-54,-55), y=62
    { chunk: [-54, -55], y: 62, pos: [-830, 123, -882], seed: 1893014492, stacks: { iron_ingot: 12, gold_ingot: 4, diamond_shovel: 1, diamond_pickaxe: 1 } },
    { chunk: [-54, -55], y: 62, pos: [-832, 123, -880], seed: 646479025, stacks: { diamond_chestplate: 1, iron_sword: 1 } },
    { chunk: [-54, -55], y: 62, pos: [-823, 87, -876], seed: 268067112, stacks: { iron_ingot: 7, gold_ingot: 5 } },
    { chunk: [-54, -55], y: 62, pos: [-780, 137, -825], seed: 931373852, stacks: { gold_ingot: 2, iron_shovel: 1 } },
    { chunk: [-54, -55], y: 62, pos: [-780, 137, -823], seed: 1379533293, stacks: { gold_ingot: 5, horsearmordiamond: 1 } },
  ],
};

const seed = parseSeed('0');
let pass = 0, fail = 0;
const cityCache = new Map();
function getCity(chunk, y) {
  const key = chunk.join(',');
  if (!cityCache.has(key)) cityCache.set(key, generateEndCity(data, seed, chunk[0], chunk[1], y));
  return cityCache.get(key);
}
function addStacks(acc, items) {
  for (const it of items) acc[it.id] = (acc[it.id] || 0) + it.count;
  return acc;
}
for (const tc of GT.default) {
  const city = getCity(tc.chunk, tc.y);
  const chest = city.chests.find(c => c.pos[0] === tc.pos[0] && c.pos[1] === tc.pos[1] && c.pos[2] === tc.pos[2]);
  if (!chest) { console.log('FAIL missing chest', tc.pos); fail++; continue; }
  const seedOk = chest.seed === tc.seed;
  const mine = addStacks({}, rollChestLoot(data.loot, tc.seed));
  const mineActualSeed = addStacks({}, chest.items);
  const exp = tc.stacks;
  const itemsOk = Object.keys(exp).length === Object.keys(mine).length && Object.keys(exp).every(k => exp[k] === mine[k]);
  const mineOk = Object.keys(exp).length === Object.keys(mineActualSeed).length && Object.keys(exp).every(k => exp[k] === mineActualSeed[k]);
  const ok = seedOk && itemsOk && mineOk;
  console.log(ok ? 'PASS' : 'FAIL', 'chest', tc.pos.join(','), 'seed', chest.seed, seedOk ? '==' : '!=', tc.seed, 'items', itemsOk ? '==' : '!=', JSON.stringify(mine), 'cityItemsOk', mineOk);
  if (ok) pass++; else fail++;
}
console.log({ pass, fail });
if (fail) process.exit(1);
