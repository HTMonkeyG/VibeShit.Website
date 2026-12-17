// End City placement search + End terrain entry point.
// Terrain generation is implemented locally in endTerrain.js (IDA-derived, verified against the
// game-accurate Project-Mirror reference in tools/verify_terrain.mjs).
import { EndTerrain } from './endTerrain.js';
import { candidateForCell, startDirection, floorDiv } from './engine.js';

export class TerrainService {
  constructor(seedBig) {
    this.seedBig = BigInt(seedBig);
    const v = BigInt.asUintN(64, this.seedBig);
    this.low = Number(v & 0xffffffffn) >>> 0;
    this.terrain = new EndTerrain(this.low);
    this.heightCache = new Map();
  }

  /** End minHeight is 0 in Bedrock 1.20; preliminary surface check from EndCityFeature::isFeatureChunk. */
  preliminaryOk(cx, cz) {
    return Math.floor(this.terrain.getIslandHeightValue(cx, cz, 1, 1)) >= 0;
  }

  endCityY(cx, cz) {
    const key = cx + ',' + cz;
    if (this.heightCache.has(key)) return this.heightCache.get(key);
    const y = this.terrain.endCityY(cx, cz);
    this.heightCache.set(key, y);
    return y;
  }

  /**
   * Enumerates valid End Cities within `radiusChunks` chunks of the origin.
   * Candidate chunks: 20x20 region selection (4×nextInt(9) MT19937).
   * Valid when: outside central island, preliminary surface >= minHeight, Y >= 60.
   */
  findCities(radiusChunks = 480, limit = 80) {
    const R = radiusChunks;
    const cellMinX = floorDiv(-R, 20), cellMaxX = floorDiv(R, 20);
    const cellMinZ = floorDiv(-R, 20), cellMaxZ = floorDiv(R, 20);
    const out = [];
    let candidates = 0, rejectedY = 0, rejectedCentral = 0, rejectedSurface = 0;
    for (let cellZ = cellMinZ; cellZ <= cellMaxZ; cellZ++) {
      for (let cellX = cellMinX; cellX <= cellMaxX; cellX++) {
        const cand = candidateForCell(this.low, cellX, cellZ);
        const cx = cand.chunkX, cz = cand.chunkZ;
        if (cx < -R || cx > R || cz < -R || cz > R) continue;
        candidates++;
        const dist2 = cx * cx + cz * cz;
        if (dist2 <= 4096) { rejectedCentral++; continue; } // isOutsideCentralIslandArea
        if (!this.preliminaryOk(cx, cz)) { rejectedSurface++; continue; }
        const y = this.endCityY(cx, cz);
        if (y < 60) { rejectedY++; continue; }
        const dir = startDirection(cx, cz);
        out.push({
          chunkX: cx, chunkZ: cz,
          x: cx * 16 + 8, z: cz * 16 + 8, y,
          dist: Math.sqrt(dist2) * 16,
          distChunks: Math.sqrt(dist2),
          direction: dir,
          cellX, cellZ, rolls: cand.rolls,
        });
      }
    }
    out.sort((a, b) => a.distChunks - b.distChunks || a.chunkX - b.chunkX || a.chunkZ - b.chunkZ);
    return {
      cities: out.slice(0, limit),
      total: out.length,
      radius: R,
      truncated: out.length > limit,
      scanned: candidates,
      rejected: { central: rejectedCentral, surface: rejectedSurface, y: rejectedY },
    };
  }

  probeChunk(cx, cz) {
    const hm = this.terrain.heightmap(cx, cz);
    return { hm, y: this.endCityY(cx, cz), preliminary: this.preliminaryOk(cx, cz) };
  }
}
