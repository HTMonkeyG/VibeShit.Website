// Core End City engine — ported 1:1 from bedrock_server.exe 1.20.0.01 (IDA Pro analysis).
// All arithmetic that is 32-bit in C++ is kept unsigned with >>> 0 / Math.imul.

export class MT19937 {
  constructor(seed = 0) {
    this.mt = new Uint32Array(624);
    this.mti = 624;
    this.setSeed(seed);
  }
  setSeed(seed) {
    seed >>>= 0;
    this.seed = seed;
    this.mt[0] = seed;
    for (let i = 1; i < 624; i++) {
      const p = this.mt[i - 1];
      this.mt[i] = (Math.imul(1812433253, p ^ (p >>> 30)) + i) >>> 0;
    }
    this.mti = 624;
  }
  nextRaw() {
    if (this.mti >= 624) {
      for (let k = 0; k < 624; k++) {
        const y = (this.mt[k] & 0x80000000) | (this.mt[(k + 1) % 624] & 0x7fffffff);
        let v = this.mt[(k + 397) % 624] ^ (y >>> 1);
        if (y & 1) v ^= 0x9908b0df;
        this.mt[k] = v >>> 0;
      }
      this.mti = 0;
    }
    let y = this.mt[this.mti++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }
  nextInt(bound) { return bound === 0 ? 0 : this.nextRaw() % bound; }
  nextIntV() { return this.nextRaw() >>> 1; }
  nextBoolean() { return (this.nextRaw() & 0x08000000) !== 0; }
  nextFloat() { return this.nextRaw() / 4294967296; }
}

export function parseSeed(input) {
  let s = String(input ?? '').trim().replace(/[_\s]/g, '');
  if (!s) throw new Error('种子不能为空');
  let neg = false;
  if (s[0] === '-') { neg = true; s = s.slice(1); }
  else if (s[0] === '+') s = s.slice(1);
  let v;
  if (/^0x[0-9a-f]+$/i.test(s)) v = BigInt(s);
  else if (/^\d+$/.test(s)) v = BigInt(s);
  else if (/^[0-9a-f]{1,16}$/i.test(s) && /[a-f]/i.test(s)) v = BigInt('0x' + s);
  else throw new Error('种子格式无效：请输入十进制整数或 0x 十六进制数');
  if (neg) v = -v;
  return BigInt.asIntN(64, v);
}
export function formatSeed(v) { return BigInt.asIntN(64, v).toString(); }

export const floorDiv = (a, b) => Math.floor(a / b);
export const floorMod = (a, b) => ((a % b) + b) % b;

export function rotVec(rot, x, y, z) {
  switch (rot & 3) {
    case 1: return [-z, y, x];
    case 2: return [-x, y, -z];
    case 3: return [z, y, -x];
    default: return [x, y, z];
  }
}
export function getRotated(a, b) { return ((a + b) & 3); }

export const PIECE_META = {
  base_floor:      { family: 'tower',  label: '塔基',       color: '#d9d9d9' },
  second_floor:    { family: 'tower',  label: '二层',       color: '#a7a7a7' },
  third_floor:     { family: 'tower',  label: '三层',       color: '#898989' },
  third_roof:      { family: 'tower',  label: '塔顶檐',     color: '#cccccc' },
  tower_base:      { family: 'tower',  label: '塔座',       color: '#76b900' },
  tower_piece:     { family: 'tower',  label: '塔身',       color: '#8ed000' },
  tower_floor:     { family: 'tower',  label: '塔层',       color: '#8ed000' },
  tower_top:       { family: 'tower',  label: '塔顶',       color: '#bff230' },
  bridge_piece:    { family: 'bridge', label: '廊桥',       color: '#bff230' },
  bridge_end:      { family: 'bridge', label: '桥端',       color: '#e6ff8a' },
  bridge_gentle_stairs: { family: 'bridge', label: '缓坡廊桥', color: '#9fdc00' },
  bridge_steep_stairs:  { family: 'bridge', label: '陡坡廊桥', color: '#d4f55a' },
  fat_tower_base:  { family: 'fat',    label: '胖塔基座',   color: '#00a3a3' },
  fat_tower_middle:{ family: 'fat',    label: '胖塔中段',   color: '#1fd1c9' },
  fat_tower_top:   { family: 'fat',    label: '胖塔顶',     color: '#7ff6ea' },
  base_roof:       { family: 'house',  label: '房间顶',     color: '#7a8cff' },
  second_floor_2:  { family: 'house',  label: '二层(2)',   color: '#5c6cff' },
  second_roof:     { family: 'house',  label: '二层顶',     color: '#9aa7ff' },
  third_floor_c:   { family: 'house',  label: '三层(宝箱)', color: '#8f5cff' },
  third_floor_b:   { family: 'house',  label: '三层(哨兵)', color: '#8f5cff' },
  ship:            { family: 'ship',   label: '末地船',     color: '#ef9100' },
};
export function pieceMeta(name) { return PIECE_META[name] || { family: 'other', label: name, color: '#a7a7a7' }; }

export const ROT_NAMES = ['0° (北)', '90° (东)', '180° (南)', '270° (西)'];

const TOWER_BRIDGES = [
  { rotAdd: 0, pos: [1, -1, 0] },
  { rotAdd: 1, pos: [1, -1, 1] },
  { rotAdd: 3, pos: [0, -1, 5] },
  { rotAdd: 2, pos: [5, -1, 6] },
];
const FAT_TOWER_BRIDGES = [
  { rotAdd: 0, pos: [4, -1, 0] },
  { rotAdd: 1, pos: [12, -1, 4] },
  { rotAdd: 3, pos: [0, -1, 8] },
  { rotAdd: 2, pos: [8, -1, 12] },
];

function rotatedSize(tpl, rot) {
  const [sx, sy, sz] = tpl.size;
  return (rot & 3) === 1 || (rot & 3) === 3 ? [sz, sy, sx] : [sx, sy, sz];
}
function bboxOf(tpl, origin, rot) {
  const [sx, sy, sz] = rotatedSize(tpl, rot);
  const p1 = [0, 0, 0];
  const p2 = [sx, sy - 1, sz];
  if (rot === 1) { p1[0] -= sx; p2[0] -= sx; }
  else if (rot === 2) { p1[0] -= sx; p1[2] -= sz; p2[0] -= sx; p2[2] -= sz; }
  else if (rot === 3) { p1[2] -= sz; p2[2] -= sz; }
  return {
    p1: [p1[0] + origin[0], p1[1] + origin[1], p1[2] + origin[2]],
    p2: [p2[0] + origin[0], p2[1] + origin[1], p2[2] + origin[2]],
  };
}
function intersects(a, b) {
  return a.p2[0] >= b.p1[0] && a.p1[0] <= b.p2[0] &&
         a.p2[2] >= b.p1[2] && a.p1[2] <= b.p2[2] &&
         a.p2[1] >= b.p1[1] && a.p1[1] <= b.p2[1];
}

/** Feature-placement seed for an End City region cell (32-bit, from setRandomSeedFor). */
export function featureSeedFor(low, cellX, cellZ) {
  return (low + 10387313 + Math.imul(-245998635, cellZ) + Math.imul(-1724254968, cellX)) >>> 0;
}

/** Returns the End City candidate chunk generated inside a 20x20-chunk region cell. */
export function candidateForCell(low, cellX, cellZ) {
  const rng = new MT19937(featureSeedFor(low, cellX, cellZ));
  const r0 = rng.nextInt(9), r1 = rng.nextInt(9), r2 = rng.nextInt(9), r3 = rng.nextInt(9);
  return {
    cellX, cellZ,
    chunkX: cellX * 20 + ((r0 + r1) >> 1),
    chunkZ: cellZ * 20 + ((r2 + r3) >> 1),
    rolls: [r0, r1, r2, r3],
    seed: featureSeedFor(low, cellX, cellZ),
  };
}

/** 4-point height sample direction for a candidate chunk (EndCityStart RNG). */
export function heightSampleDir(chunkX, chunkZ) {
  const rng = new MT19937((Math.imul(10387313, chunkZ) + chunkX) >>> 0);
  const g = rng.nextRaw() & 3;
  let D = 5, P = 5;
  if (g === 1) D = -5;
  else if (g === 2) { D = -5; P = -5; }
  else if (g === 3) P = -5;
  return { g, D, P };
}

/** Computes End City base Y from a 16x16 End heightmap (CB3PlusPlus formula, +1 for Bedrock). */
export function yFromHeightmap(hm, chunkX, chunkZ) {
  const { D, P } = heightSampleDir(chunkX, chunkZ);
  const at = (x, z) => hm[x * 16 + z];
  return Math.min(at(7, 7), at(7, 7 + P), at(7 + D, 7), at(7 + D, 7 + P)) + 1;
}

/** Root rotation: Core::Random(chunkX + 10387313 * chunkZ).genRandInt32() & 3. */
export function startDirection(chunkX, chunkZ) {
  const rng = new MT19937((chunkX + Math.imul(10387313, chunkZ)) >>> 0);
  return rng.nextRaw() & 3;
}

const NAME_CN = {
  diamond: '钻石', iron_ingot: '铁锭', gold_ingot: '金锭', emerald: '绿宝石', beetroot_seeds: '甜菜种子',
  saddle: '鞍', horsearmoriron: '铁马铠', horsearmorgold: '金马铠', horsearmordiamond: '钻石马铠',
  diamond_sword: '钻石剑', diamond_boots: '钻石靴子', diamond_chestplate: '钻石胸甲', diamond_leggings: '钻石护腿',
  diamond_helmet: '钻石头盔', diamond_pickaxe: '钻石镐', diamond_shovel: '钻石锹', iron_sword: '铁剑',
  iron_boots: '铁靴子', iron_chestplate: '铁胸甲', iron_leggings: '铁护腿', iron_helmet: '铁头盔',
  iron_pickaxe: '铁镐', iron_shovel: '铁锹', spire_armor_trim_smithing_template: '尖塔盔甲纹饰锻造模板',
};
export function itemName(id) { return NAME_CN[id] || id; }

export function uniformInt(min, max, rng) {
  const lo = Math.floor(min), hi = Math.floor(max);
  if (lo >= hi) return lo;
  return rng.nextInt(hi - lo + 1) + lo;
}

/** Bedrock chest loot draw (ChunkBase worker Qb port). Enchantment functions consume the
 *  level roll; the enchantment selection itself is summarized instead of itemized. */
export function rollChestLoot(loot, seed) {
  const rng = new MT19937(seed);
  const items = [];
  for (const pool of loot.pools) {
    const entries = pool.entries || [];
    let totalWeight = 0;
    for (const e of entries) totalWeight += e.weight ?? 1;
    if (totalWeight <= 0 || entries.length < 1) continue;
    rng.nextFloat(); // Bedrock consumes a float for every pool before rolls
    let rolls;
    if (typeof pool.rolls === 'number') {
      rng.nextIntV(); // Bedrock consumes one int when rolls is a fixed number
      rolls = pool.rolls;
    } else {
      rolls = uniformInt(pool.rolls.min, pool.rolls.max, rng);
    }
    for (let r = 0; r < rolls; r++) {
      let pick = rng.nextInt(totalWeight);
      let entry = null;
      for (const e of entries) {
        pick -= (e.weight ?? 1);
        if (pick < 0) { entry = e; break; }
      }
      if (!entry || entry.type !== 'item') continue;
      const item = {
        id: entry.name.replace(/^minecraft:/, ''),
        count: 1,
        enchanted: false,
        levelRoll: null,
      };
      for (const fn of entry.functions || []) {
        if (fn.function === 'set_count') {
          if (fn.count.min === fn.count.max) rng.nextInt(1);
          item.count = uniformInt(fn.count.min, fn.count.max, rng);
        } else if (fn.function === 'enchant_with_levels') {
          item.enchanted = true;
          // deterministic enchant_with_levels roll (20..39); enchantment selection itself uses
          // Random::getThreadLocal() in EnchantUtils::selectEnchantments and is NOT seed-derived
          item.levelRoll = uniformInt(fn.levels.min, fn.levels.max, rng);
        }
      }
      items.push(item);
    }
  }
  return items;
}

/**
 * Generates the complete End City piece tree + markers + chests.
 * @param {object} data {templates, loot} from src/data/endcity.json
 * @param {bigint} seed64 world seed (signed 64-bit)
 * @param {number} chunkX
 * @param {number} chunkZ
 * @param {number} startY
 */
export function generateEndCity(data, seed64, chunkX, chunkZ, startY) {
  const templates = data.templates;
  const low = Number(BigInt.asUintN(64, BigInt(seed64)) & 0xffffffffn) >>> 0;
  const cellX = floorDiv(chunkX, 20), cellZ = floorDiv(chunkZ, 20);
  const rng = new MT19937(0);
  const log = [];
  const pushLog = (kind, text, depth = 0, pieceRef = null) => {
    log.push({ kind, text, depth, pieceRef });
  };

  // isFeatureChunk: setRandomSeedFor + 4 x nextInt(9)
  const fSeed = featureSeedFor(low, cellX, cellZ);
  rng.setSeed(fSeed);
  const r0 = rng.nextInt(9), r1 = rng.nextInt(9), r2 = rng.nextInt(9), r3 = rng.nextInt(9);
  const chosenX = cellX * 20 + ((r0 + r1) >> 1);
  const chosenZ = cellZ * 20 + ((r2 + r3) >> 1);
  pushLog('seed', `setRandomSeedFor(cell ${cellX}, ${cellZ}) = 0x${fSeed.toString(16).padStart(8, '0')} (${fSeed})`, 0);
  pushLog('roll', `nextInt(9) × 4 → [${r0}, ${r1}, ${r2}, ${r3}] → 候选区块 (${chosenX}, ${chosenZ})`, 1);
  if (chosenX !== chunkX || chosenZ !== chunkZ) {
    return { valid: false, reason: 'not-candidate', chosenX, chosenZ, chunkX, chunkZ, log };
  }

  const direction = startDirection(chunkX, chunkZ);
  const dirRng = new MT19937((chunkX + Math.imul(10387313, chunkZ)) >>> 0);
  pushLog('seed', `EndCityStart 方向种子 ${chunkX} + 10387313×${chunkZ} = 0x${((chunkX + Math.imul(10387313, chunkZ)) >>> 0).toString(16)} → genRandInt32 & 3 = ${direction} (${ROT_NAMES[direction]})`, 0);
  void dirRng;

  const piecesAll = [];
  const hasShipState = { hasShip: false };
  const startOrigin = [16 * chunkX + 8, startY, 16 * chunkZ + 8];

  let tempId = 0;
  function makePiece(parent, origin, name, rot, overwrite) {
    const tpl = templates[name];
    if (!tpl) throw new Error('Missing template ' + name);
    const p = {
      tmpId: tempId++,
      name, rot: rot & 3, origin: origin.slice(), overwrite: !!overwrite,
      bbox: bboxOf(tpl, origin, rot), parentRef: parent || null, uid: 0,
      treeDepth: parent ? parent.treeDepth + 1 : 0,
    };
    return p;
  }
  function addPiece(local, p) { local.push(p); return p; }
  function createPiece(parent, offset, name, rot, overwrite) {
    const [dx, dy, dz] = rotVec(parent.rot, offset[0], offset[1], offset[2]);
    const origin = [parent.origin[0] + dx, parent.origin[1] + dy, parent.origin[2] + dz];
    return makePiece(parent, origin, name, rot, overwrite);
  }
  function findCollision(list, bbox) {
    for (const p of list) if (intersects(p.bbox, bbox)) return p;
    return null;
  }

  function recursiveChildren(type, depth, father, blockPos, local, genDepthLabel) {
    const typeLabel = ['TOWER_GENERATOR', 'FAT_TOWER_GENERATOR', 'TOWER_BRIDGE_GENERATOR', 'HOUSE_TOWER_GENERATOR'][type];
    if (depth > 8 || !father) {
      if (depth > 8) pushLog('stop', `${typeLabel} depth=${depth} > 8 → 返回 false`, depth, father);
      return false;
    }
    pushLog('call', `→ ${typeLabel} depth=${depth} @ ${father.name}`, depth, father);
    const batch = [];
    const ok = GENERATORS[type](depth, father, blockPos, batch);
    if (!ok) {
      pushLog('fail', `✕ ${typeLabel} depth=${depth} 返回 false，丢弃 ${batch.length} 个候选部件`, depth, father);
      return false;
    }
    const uid = rng.nextIntV();
    for (const p of batch) {
      p.uid = uid;
      const c = findCollision(local, p.bbox);
      if (c && c.uid !== father.uid) {
        pushLog('fail', `✕ 碰撞：${p.name} 与 ${c.name} (uid ${c.uid} ≠ father uid ${father.uid})，丢弃整批 ${batch.length} 个部件`, depth, p);
        return false;
      }
    }
    local.push(...batch);
    pushLog('ok', `✓ ${typeLabel} depth=${depth} 加入 ${batch.length} 个部件（uid=${uid}）`, depth, batch[0] || father);
    return true;
  }

  function add(parent, offset, name, rot, overwrite, local) {
    const p = createPiece(parent, offset, name, rot, overwrite);
    local.push(p);
    return p;
  }

  const GENERATORS = [
    // 0 — TOWER_GENERATOR
    function towerGen(depth, father, blockPos, local) {
      const rotation = father.rot;
      const ox = rng.nextInt(2) + 3;
      const oz = rng.nextInt(2);
      const towerBase = add(father, [ox, -3, oz + 3], 'tower_base', rotation, true, local);
      let current = add(towerBase, [0, 7, 0], 'tower_piece', rotation, true, local);
      let bridgeAnchor = rng.nextInt(3) === 0 ? current : null;
      const towerHeight = rng.nextInt(3) + 1;
      for (let i = 0; i < towerHeight; i++) {
        current = add(current, [0, 4, 0], 'tower_piece', rotation, true, local);
        if (i < towerHeight - 1 && rng.nextBoolean()) bridgeAnchor = current;
      }
      if (bridgeAnchor) {
        pushLog('branch', `  ↳ 塔身 ${towerHeight + 1} 段，桥锚点 @ ${bridgeAnchor.name}`, depth, bridgeAnchor);
        for (const tb of TOWER_BRIDGES) {
          if (rng.nextBoolean()) {
            const rot = getRotated(rotation, tb.rotAdd);
            const end = add(bridgeAnchor, tb.pos, 'bridge_end', rot, true, local);
            recursiveChildren(2, depth + 1, end, [0, 0, 0], local);
          }
        }
        add(current, [-1, 4, -1], 'tower_top', rotation, true, local);
        return true;
      }
      if (depth === 7) {
        add(current, [-1, 4, -1], 'tower_top', rotation, true, local);
        return true;
      }
      return recursiveChildren(1, depth + 1, current, [0, 0, 0], local);
    },
    // 1 — FAT_TOWER_GENERATOR
    function fatTowerGen(depth, father, blockPos, local) {
      const rotation = father.rot;
      const base = add(father, [-3, 4, -3], 'fat_tower_base', rotation, true, local);
      let current = add(base, [0, 4, 0], 'fat_tower_middle', rotation, true, local);
      for (let i = 0; i < 2; i++) {
        if (rng.nextInt(3) === 0) { pushLog('branch', `  ↳ 胖塔在第 ${i + 1} 段收束`, depth, base); break; }
        const mid = add(current, [0, 8, 0], 'fat_tower_middle', rotation, true, local);
        for (const tb of FAT_TOWER_BRIDGES) {
          if (rng.nextBoolean()) {
            const rot = getRotated(rotation, tb.rotAdd);
            const end = add(mid, tb.pos, 'bridge_end', rot, true, local);
            recursiveChildren(2, depth + 1, end, [0, 0, 0], local);
          }
        }
        current = mid;
      }
      add(current, [-2, 8, -2], 'fat_tower_top', rotation, true, local);
      return true;
    },
    // 2 — TOWER_BRIDGE_GENERATOR
    function towerBridgeGen(depth, father, blockPos, local) {
      const rotation = father.rot;
      const bridgeLength = rng.nextInt(4) + 1;
      let bridge = add(father, [0, 0, -4], 'bridge_piece', rotation, true, local);
      let heightOffset = 0;
      for (let i = 0; i < bridgeLength; i++) {
        if (!rng.nextBoolean()) {
          if (rng.nextBoolean()) {
            bridge = add(bridge, [0, heightOffset, -4], 'bridge_steep_stairs', rotation, true, local);
          } else {
            bridge = add(bridge, [0, heightOffset, -8], 'bridge_gentle_stairs', rotation, true, local);
          }
          heightOffset = 4;
        } else {
          bridge = add(bridge, [0, heightOffset, -4], 'bridge_piece', rotation, true, local);
          heightOffset = 0;
        }
      }
      if (hasShipState.hasShip || rng.nextInt(10 - depth) !== 0) {
        const housePos = [-3, heightOffset + 1, -11];
        if (!recursiveChildren(3, depth + 1, bridge, housePos, local)) return false;
      } else {
        const ox = rng.nextInt(8) - 8;
        const oz = rng.nextInt(10);
        const ship = add(bridge, [ox, heightOffset, oz - 70], 'ship', rotation, true, local);
        hasShipState.hasShip = true;
        pushLog('ship', `★ 末地船！偏移 (${ox}, ${heightOffset}, ${oz - 70})，父桥 @ ${bridge.name}`, depth, ship);
      }
      add(bridge, [4, heightOffset, 0], 'bridge_end', getRotated(rotation, 2), true, local);
      return true;
    },
    // 3 — HOUSE_TOWER_GENERATOR
    function houseTowerGen(depth, father, blockPos, local) {
      if (depth > 8) return false;
      const rotation = father.rot;
      const baseFloor = add(father, blockPos, 'base_floor', rotation, true, local);
      const type = rng.nextInt(3);
      if (type === 0) {
        add(baseFloor, [-1, 4, -1], 'base_roof', rotation, true, local);
        return true;
      }
      if (type === 1) {
        const second = add(baseFloor, [-1, 0, -1], 'second_floor_2', rotation, false, local);
        const roof = add(second, [-1, 8, -1], 'second_roof', rotation, false, local);
        recursiveChildren(0, depth + 1, roof, [0, 0, 0], local);
        return true;
      }
      // IDA HouseTowerGenerator case 2: second_floor_2 → third_floor_c → third_roof
      const second = add(baseFloor, [-1, 0, -1], 'second_floor_2', rotation, false, local);
      const third = add(second, [-1, 4, -1], 'third_floor_c', rotation, false, local);
      const roof = add(third, [-1, 8, -1], 'third_roof', rotation, true, local);
      recursiveChildren(0, depth + 1, roof, [0, 0, 0], local);
      return true;
    },
  ];

  // startHouseTower
  pushLog('start', `startHouseTower @ (${startOrigin.join(', ')})`, 0);
  const baseFloor = makePiece(null, startOrigin, 'base_floor', direction, true);
  piecesAll.push(baseFloor);
  const secondFloor = createPiece(baseFloor, [-1, 0, -1], 'second_floor', direction, false);
  piecesAll.push(secondFloor);
  const thirdFloor = createPiece(secondFloor, [-1, 4, -1], 'third_floor', direction, false);
  piecesAll.push(thirdFloor);
  const thirdRoof = createPiece(thirdFloor, [-1, 8, -1], 'third_roof', direction, true);
  piecesAll.push(thirdRoof);
  const startOk = recursiveChildren(0, 1, thirdRoof, [0, 0, 0], piecesAll);

  // ---- finalize kept pieces (stable indices and hierarchy) ----
  const indexOf = new Map(piecesAll.map((p, i) => [p, i]));
  const pieces = piecesAll.map((p, i) => {
    const tpl = templates[p.name];
    const meta = pieceMeta(p.name);
    return {
      id: i + 1,
      index: i,
      name: p.name,
      label: meta.label,
      family: meta.family,
      color: meta.color,
      rot: p.rot,
      origin: p.origin,
      bbox: p.bbox,
      overwrite: p.overwrite,
      uid: p.uid,
      treeDepth: p.treeDepth,
      parentIndex: p.parentRef ? indexOf.get(p.parentRef) : -1,
      children: [],
      size: rotatedSize(tpl, p.rot),
      rawSize: tpl.size.slice(),
    };
  });
  for (const p of pieces) if (p.parentIndex >= 0) pieces[p.parentIndex].children.push(p.index);

  // ---- markers, chests, elytra, sentries ----
  const markers = [];
  const chests = [];
  const elytra = [];
  const sentries = [];
  for (const p of pieces) {
    const tpl = templates[p.name];
    for (const m of tpl.markers) {
      const [dx, dy, dz] = rotVec(p.rot, m.p[0], m.p[1], m.p[2]);
      const pos = [p.origin[0] + dx, p.origin[1] + dy, p.origin[2] + dz];
      const rec = { pieceIndex: p.index, pieceName: p.name, kind: m.k, local: m.p, pos, rot: p.rot, rotOrder: m.p };
      markers.push(rec);
      if (m.k.startsWith('Chest')) {
        const chestPos = [pos[0], pos[1] - 1, pos[2]];
        rec.chestPos = chestPos;
        rec.chestId = chests.length;
        chests.push({
          id: chests.length,
          pieceIndex: p.index,
          pieceName: p.name,
          pieceLabel: pieceMeta(p.name).label,
          markerPos: pos,
          pos: chestPos,
          rot: p.rot,
          seed: null,
          items: [],
          chunkX: floorDiv(chestPos[0], 16),
          chunkZ: floorDiv(chestPos[2], 16),
          onShip: p.name === 'ship',
        });
      } else if (m.k.startsWith('Elytra')) {
        elytra.push({ pieceIndex: p.index, pos, pieceName: p.name });
      } else if (m.k.startsWith('Sentry')) {
        sentries.push({ pieceIndex: p.index, pos, pieceName: p.name });
      }
    }
  }

  // ---- Bedrock post-process simulation → chest LootTableSeed ----
  // TheEndGenerator::postProcess seeds MT19937 per chunk; postProcessStructureFeatures walks
  // EndCity pieces in creation order. placeInWorld assigns LootTableSeed to template chest block
  // entities (one nextIntV each), then _handleDataMarker("Chest…") overwrites it with another.
  let chestSeedExact = true;
  const chestChunks = [...new Set(chests.map(c => c.chunkX + ',' + c.chunkZ))];
  for (const key of chestChunks) {
    const [cx, cz] = key.split(',').map(Number);
    const cxMin = cx * 16, cxMax = cx * 16 + 15, czMin = cz * 16, czMax = cz * 16 + 15;
    const prng = new MT19937(low);
    const k1 = ((prng.nextRaw() >>> 1) & 0xfffffffe) + 1;
    const k2 = ((prng.nextRaw() >>> 1) & 0xfffffffe) + 1;
    const postSeed = (low ^ (Math.imul(k2, cz) + Math.imul(k1, cx))) >>> 0;
    prng.setSeed(postSeed);
    const inChunk = (pos) => pos[0] >= cxMin && pos[0] <= cxMax && pos[2] >= czMin && pos[2] <= czMax;
    const chunkBBox = { p1: [cxMin, -64, czMin], p2: [cxMax, 319, czMax] };
    for (const p of pieces) {
      if (!intersects(p.bbox, chunkBBox)) continue;
      const tpl = templates[p.name];
      // placeInWorld: block entities from the template's blocks list
      for (const cbp of tpl.chestBlocks) {
        const [dx, dy, dz] = rotVec(p.rot, cbp[0], cbp[1], cbp[2]);
        const wpos = [p.origin[0] + dx, p.origin[1] + dy, p.origin[2] + dz];
        if (inChunk(wpos)) prng.nextIntV();
      }
      // markers: getMarkers() iteration order matches template block order (validated against
      // real 1.20.0.01 server chest LootTableSeed values)
      for (let mi = 0; mi < tpl.markers.length; mi++) {
        const m = tpl.markers[mi];
        const [dx, dy, dz] = rotVec(p.rot, m.p[0], m.p[1], m.p[2]);
        const wpos = [p.origin[0] + dx, p.origin[1] + dy, p.origin[2] + dz];
        if (inChunk(wpos) && m.k.startsWith('Chest')) {
          const seed = prng.nextIntV();
          const found = chests.find(c => c.pieceIndex === p.index && c.markerPos[0] === wpos[0] && c.markerPos[1] === wpos[1] && c.markerPos[2] === wpos[2]);
          if (found) found.seed = seed;
        }
      }
    }
  }
  for (const c of chests) {
    if (c.seed == null) { c.seed = 0; chestSeedExact = false; }
    c.items = data.loot ? rollChestLoot(data.loot, c.seed) : [];
  }
  // informational: chunks holding more than one chest (seed sequence validated against the game)
  const multiChestChunks = chestChunks.filter(k => chests.filter(c => c.chunkX + ',' + c.chunkZ === k).length > 1);

  // ---- bounds & stats ----
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const p of pieces) {
    for (let a = 0; a < 3; a++) {
      bounds.min[a] = Math.min(bounds.min[a], p.bbox.p1[a]);
      bounds.max[a] = Math.max(bounds.max[a], p.bbox.p2[a]);
    }
  }
  const countsByName = {};
  const countsByFamily = {};
  for (const p of pieces) {
    countsByName[p.name] = (countsByName[p.name] || 0) + 1;
    countsByFamily[p.family] = (countsByFamily[p.family] || 0) + 1;
  }
  const summary = {
    pieces: pieces.length,
    maxTreeDepth: pieces.reduce((m, p) => Math.max(m, p.treeDepth), 0),
    chests: chests.length,
    shipChests: chests.filter(c => c.onShip).length,
    hasShip: pieces.some(p => p.name === 'ship'),
    ships: pieces.filter(p => p.name === 'ship').length,
    shipPieces: pieces.filter(p => p.name === 'ship').map(p => p.index),
    elytra: elytra.length,
    sentries: sentries.length,
    startOk,
    finalDepth: Math.max(...pieces.map(p => p.treeDepth)),
    countsByName,
    countsByFamily,
    bounds,
  };

  return {
    valid: true,
    seed: formatSeed(seed64),
    seedLow: low,
    chunk: { x: chunkX, z: chunkZ },
    cell: { x: cellX, z: cellZ },
    world: { x: startOrigin[0], y: startOrigin[1], z: startOrigin[2] },
    startOrigin, direction, featureSeed: fSeed,
    pieces, markers, chests, elytra, sentries, summary, bounds, log,
    chestSeedExact, multiChestChunks,
  };
}

/** Map a local template position of a piece to world block coordinates. */
export function pieceLocalToWorld(piece, localPos) {
  const [dx, dy, dz] = rotVec(piece.rot, localPos[0], localPos[1], localPos[2]);
  return [piece.origin[0] + dx, piece.origin[1] + dy, piece.origin[2] + dz];
}

/** Every marker/chest/sentry position: chunk coordinates helper. */
export function chunkOf(x, z) { return { x: floorDiv(x, 16), z: floorDiv(z, 16) }; }
