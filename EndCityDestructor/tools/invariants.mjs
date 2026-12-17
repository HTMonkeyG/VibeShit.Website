import data from '../src/data/endcity.json';
import { generateEndCity, parseSeed, candidateForCell, startDirection } from '../src/engine.js';
import { EndTerrain } from '../src/endTerrain.js';
let checked = 0, bad = 0, maxPieces = 0, ships = 0, chestsTotal = 0;
for (const s of ['0','1','12345','2021859376','-1','-9223372036854775808','9223372036854775807']) {
  const seed = parseSeed(s); const low = Number(BigInt.asUintN(64, seed) & 0xffffffffn) >>> 0; const et = new EndTerrain(low);
  const R = 120;
  for (let cz = -6; cz <= 6; cz++) for (let cx = -6; cx <= 6; cx++) {
    const c = candidateForCell(low, cx, cz);
    if (Math.abs(c.chunkX) > R || Math.abs(c.chunkZ) > R) continue;
    if (c.chunkX*c.chunkX + c.chunkZ*c.chunkZ <= 4096) continue;
    if (Math.floor(et.getIslandHeightValue(c.chunkX, c.chunkZ, 1, 1)) < 0) continue;
    const y = et.endCityY(c.chunkX, c.chunkZ); if (y < 60) continue;
    const r = generateEndCity(data, seed, c.chunkX, c.chunkZ, y);
    checked++; maxPieces = Math.max(maxPieces, r.pieces.length); if (r.summary.hasShip) ships++; chestsTotal += r.chests.length;
    if (!r.valid) { bad++; console.log('bad', s, c, y); continue; }
    for (const p of r.pieces) {
      if (p.parentIndex >= p.index) { bad++; console.log('parent order issue', s, p.id); }
      if (p.parentIndex >= 0 && !r.pieces[p.parentIndex].children.includes(p.index)) { bad++; console.log('child missing'); }
      if (!data.templates[p.name]) { bad++; console.log('missing tpl', p.name); }
    }
    const hasShipPiece = r.pieces.some(p => p.name === 'ship');
    if (hasShipPiece !== r.summary.hasShip) { bad++; console.log('ship mismatch'); }
    if (r.chests.some(c => c.seed == null)) { bad++; console.log('seed null'); }
  }
}
console.log({ checked, bad, maxPieces, ships, chestsTotal });
