import data from '../src/data/endcity.json';
import { generateEndCity, parseSeed, startDirection, candidateForCell } from '../src/engine.js';
import { EndTerrain } from '../src/endTerrain.js';

const seeds = ['2021859376', '-8595437323302755047', '123456789', '0', '1063292310985219505'];
for (const s of seeds) {
  const seed = parseSeed(s);
  const v = BigInt.asUintN(64, seed);
  const low = Number(v & 0xffffffffn) >>> 0;
  const t0 = Date.now();
  const et = new EndTerrain(low);
  const R = 240;
  const cities = [];
  let scanned = 0;
  for (let cz = Math.floor(-R / 20); cz <= Math.floor(R / 20); cz++) {
    for (let cx = Math.floor(-R / 20); cx <= Math.floor(R / 20); cx++) {
      const cand = candidateForCell(low, cx, cz);
      const x = cand.chunkX, z = cand.chunkZ;
      if (x < -R || x > R || z < -R || z > R) continue;
      scanned++;
      if (x * x + z * z <= 4096) continue;
      if (Math.floor(et.getIslandHeightValue(x, z, 1, 1)) < 0) continue;
      const y = et.endCityY(x, z);
      if (y >= 60) cities.push({ x, z, y, dist: x * x + z * z });
    }
  }
  cities.sort((a, b) => a.dist - b.dist);
  const ms = Date.now() - t0;
  console.log('seed', s, 'scanned', scanned, 'cities', cities.length, 'ms', ms, 'nearest', cities.slice(0, 3));
  if (cities.length) {
    const c = cities[0];
    const res = generateEndCity(data, seed, c.x, c.z, c.y);
    console.log('  pieces', res.pieces.length, 'ship', res.summary.hasShip, 'chests', res.summary.chests, 'dir', res.direction, 'ok', res.valid, 'startOk', res.startOk);
    console.log('  chest seeds', res.chests.map(ch => ch.seed), 'items[0]', res.chests[0]?.items);
  }
}
