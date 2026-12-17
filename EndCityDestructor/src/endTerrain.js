// End terrain generator, browser port of Project-Mirror (MIT, HTMonkeyG), whose End terrain
// generation is verified identical to Bedrock 1.20.0.01. The implementation follows the IDA
// decompilation of TheEndGenerator / PerlinNoise / ImprovedNoise / SimplexNoise / NoiseCellInterpolator.
import { MT19937, yFromHeightmap, heightSampleDir } from './engine.js';

const Mth = {
  clamp: (n, lo, hi) => Math.min(Math.max(n, lo), hi),
  lerp: (t, a, b) => a + t * (b - a),
  clampedLerp(t, a, b) { if (t < 0) return a; if (t > 1) return b; return a + t * (b - a); },
  lerp2: (t, u, a, b, c, d) => Mth.lerp(u, Mth.lerp(t, a, b), Mth.lerp(t, c, d)),
  lerp3: (t, u, v, a, b, c, d, e, f, g, h) => Mth.lerp(v, Mth.lerp2(t, u, a, b, c, d), Mth.lerp2(t, u, e, f, g, h)),
  smoothstep: (d) => d * d * d * (d * (d * 6 - 15) + 10),
};

class ImprovedNoise {
  static GRADIENT = [
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
    [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1], [1, 1, 0], [0, -1, 1], [-1, 1, 0], [0, -1, -1],
  ];
  static gradDot(n, d, d2, d3) {
    const g = ImprovedNoise.GRADIENT[n & 0xF];
    return g[0] * d + g[1] * d2 + g[2] * d3;
  }
  constructor(rng, opt) {
    this.xo = rng.nextDouble() * 256.0;
    this.yo = rng.nextDouble() * 256.0;
    this.zo = rng.nextDouble() * 256.0;
    this.p = new Uint8Array(256);
    for (let n = 0; n < 256; n++) this.p[n] = n;
    for (let n = 0; n < 256; n++) {
      const n2 = rng.nextInt(256 - n);
      const by = this.p[n];
      this.p[n] = this.p[n + n2];
      this.p[n + n2] = by;
    }
    this.a1 = !!(opt && opt.a1);
    this.a2 = !!(opt && opt.a2);
    this.b = !!(opt && opt.b);
    this.c = opt && opt.c ? opt.c : 0;
  }
  pf(n) { return this.p[n & 0xFF] & 0xFF; }
  sampleAndLerp(n, n2, n3, d, d2, d3, d4) {
    const n4 = this.pf(n), n5 = this.pf(n + 1);
    const n6 = this.pf(n4 + n2), n7 = this.pf(n4 + n2 + 1);
    const n8 = this.pf(n5 + n2), n9 = this.pf(n5 + n2 + 1);
    const d5 = ImprovedNoise.gradDot(this.pf(n6 + n3), d, d2, d3);
    const d6 = ImprovedNoise.gradDot(this.pf(n8 + n3), d - 1.0, d2, d3);
    const d7 = ImprovedNoise.gradDot(this.pf(n7 + n3), d, d2 - 1.0, d3);
    const d8 = ImprovedNoise.gradDot(this.pf(n9 + n3), d - 1.0, d2 - 1.0, d3);
    const d9 = ImprovedNoise.gradDot(this.pf(n6 + n3 + 1), d, d2, d3 - 1.0);
    const d10 = ImprovedNoise.gradDot(this.pf(n8 + n3 + 1), d - 1.0, d2, d3 - 1.0);
    const d11 = ImprovedNoise.gradDot(this.pf(n7 + n3 + 1), d, d2 - 1.0, d3 - 1.0);
    const d12 = ImprovedNoise.gradDot(this.pf(n9 + n3 + 1), d - 1.0, d2 - 1.0, d3 - 1.0);
    const d13 = Mth.smoothstep(d);
    const d14 = Mth.smoothstep(d4);
    const d15 = Mth.smoothstep(d3);
    return Mth.lerp3(d13, d14, d15, d5, d6, d7, d8, d9, d10, d11, d12);
  }
  _readArea(result, origin, xL, yL, zL, scale, amp) {
    let t2 = -1, i = 0, prev = null;
    const t1 = this.c * scale.y + this.yo;
    for (let xC = 0; xC < xL; xC++) {
      const d = (origin.x + xC) * scale.x;
      const n = Math.floor(d + this.xo);
      const d10 = d + this.xo - n;
      for (let zC = 0; zC < zL; zC++) {
        const d3 = (origin.z + zC) * scale.z;
        const n3 = Math.floor(d3 + this.zo);
        const d12 = d3 + this.zo - n3;
        for (let yC = 0; yC < yL; yC++) {
          const d2 = (origin.y + yC) * scale.y;
          const n2 = Math.floor(d2 + this.yo);
          let d11 = d2 + this.yo - n2;
          const d13 = d11;
          let nn = n, nn2 = n2, nn3 = n3, a10 = d10, a11 = d11, a12 = d12;
          if (!this.a1) {
            // no Y-blending bug adjustments
          } else if (this.a2 && Math.trunc(d2 + this.yo) === Math.trunc(t1)) {
            d11 = t1 - Math.trunc(t1);
            t2 = n2;
            a11 = d11;
          } else if (n2 !== t2) {
            d11 = d11 - Math.floor(d11 / scale.y) * scale.y;
            t2 = n2;
            a11 = d11;
          } else if (prev) {
            [nn, nn2, nn3, a10, a11, a12] = prev;
          }
          const d9 = this.sampleAndLerp(nn, nn2, nn3, a10, a11, a12, d13);
          prev = [nn, nn2, nn3, a10, a11, a12];
          result[i] = result[i] + d9 / amp;
          i++;
        }
      }
    }
  }
}

class PerlinNoise {
  constructor(rng, n, opt) {
    this.n = n;
    this.noiseLevels = [];
    for (let i = 0; i < n; i++) this.noiseLevels.push(new ImprovedNoise(rng, opt));
    this.k = (2 ** n) - 1;
  }
  getRegion3D(origin, xL, yL, zL, scale) {
    const result = new Float32Array(xL * yL * zL);
    let d7 = 1;
    for (const noise of this.noiseLevels) {
      noise._readArea(result, origin, xL, yL, zL, { x: scale.x * d7, y: scale.y * d7, z: scale.z * d7 }, d7);
      d7 /= 2.0;
    }
    return result;
  }
}

class SimplexNoise {
  static SQRT_3 = Math.sqrt(3.0);
  static F2 = 0.5 * (SimplexNoise.SQRT_3 - 1.0);
  static G2 = (3.0 - SimplexNoise.SQRT_3) / 6.0;
  constructor(rng) {
    this.p = new Array(256);
    this.xo = rng.nextDouble() * 256.0;
    this.yo = rng.nextDouble() * 256.0;
    this.zo = rng.nextDouble() * 256.0;
    for (let n = 0; n < 256; n++) this.p[n] = n;
    for (let n = 0; n < 256; n++) {
      const n2 = rng.nextInt(256 - n);
      const n3 = this.p[n];
      this.p[n] = this.p[n2 + n];
      this.p[n2 + n] = n3;
    }
  }
  pf(n) { return this.p[n & 0xFF]; }
  getCornerNoise3D(n, d, d2, d3, d4) {
    let d6 = d4 - d * d - d2 * d2 - d3 * d3;
    if (d6 < 0) return 0;
    d6 *= d6;
    return d6 * d6 * ImprovedNoise.gradDot(n, d, d2, d3);
  }
  getValue(d, d2) {
    const d6 = (d + d2) * SimplexNoise.F2;
    const n4 = Math.floor(d + d6);
    const n2 = Math.floor(d2 + d6);
    const d4 = (n4 + n2) * SimplexNoise.G2;
    const d7 = n4 - d4;
    const d8 = d - d7;
    const d3 = n2 - d4;
    const d5 = d2 - d3;
    let n3, n;
    if (d8 > d5) { n3 = 1; n = 0; } else { n3 = 0; n = 1; }
    const d9 = d8 - n3 + SimplexNoise.G2;
    const d10 = d5 - n + SimplexNoise.G2;
    const d11 = d8 - 1.0 + 2.0 * SimplexNoise.G2;
    const d12 = d5 - 1.0 + 2.0 * SimplexNoise.G2;
    const n5 = n4 & 0xFF, n6 = n2 & 0xFF;
    const n7 = this.pf(n5 + this.pf(n6)) % 12;
    const n8 = this.pf(n5 + n3 + this.pf(n6 + n)) % 12;
    const n9 = this.pf(n5 + 1 + this.pf(n6 + 1)) % 12;
    const d13 = this.getCornerNoise3D(n7, d8, d5, 0, 0.5);
    const d14 = this.getCornerNoise3D(n8, d9, d10, 0, 0.5);
    const d15 = this.getCornerNoise3D(n9, d11, d12, 0, 0.5);
    return 70.0 * (d13 + d14 + d15);
  }
}

export class EndTerrain {
  constructor(levelSeedLow) {
    const rng = new MT19937(levelSeedLow >>> 0);
    rng.nextDouble = function () { return this.nextRaw() / 4294967296; };
    this.seed = levelSeedLow >>> 0;
    const opt = { a1: true, a2: true, b: true, c: 0 };
    this.pNoise1 = new PerlinNoise(rng, 16, opt);
    this.pNoise2 = new PerlinNoise(rng, 16, opt);
    this.pNoise3 = new PerlinNoise(rng, 8, opt);
    this.sNoise1 = new SimplexNoise(rng);
  }

  getIslandHeightValue(x, z, xC, zC) {
    let v9 = 100.0 - Math.sqrt((zC + 2 * z) ** 2 + (xC + 2 * x) ** 2) * 8.0;
    v9 = Mth.clamp(v9, -100, 80);
    for (let v25 = 25, v11 = x - 12, v28 = xC + 24; v25; v25--, v11++, v28 -= 2) {
      for (let v18 = 25, v16 = z - 12, v17 = zC + 24; v18; v18--, v16++, v17 -= 2) {
        if (v11 * v11 + v16 * v16 > 4096) {
          if (this.sNoise1.getValue(v11, v16) < -0.89999998) {
            let v20 = 100.0 - (Math.hypot(v17, v28) * ((147 * Math.abs(v16) + 3439 * Math.abs(v11)) % 13 + 9));
            v20 = Mth.clamp(v20, -100, 80);
            v9 = Math.max(v20, v9);
          }
        }
      }
    }
    return v9;
  }

  getPreliminarySurfaceLevel(blockX, blockZ) {
    return Math.floor(this.getIslandHeightValue(blockX >> 4, blockZ >> 4, 1, 1));
  }

  generateDensityCellsForChunk(cx, cz) {
    const result = new Float32Array(3 * 33 * 3);
    const origin = { x: cx * 2, y: 0, z: cz * 2 };
    const n1 = this.pNoise1.getRegion3D(origin, 3, 33, 3, { x: 1368.824, y: 684.41199, z: 1368.824 });
    const n2 = this.pNoise2.getRegion3D(origin, 3, 33, 3, { x: 1368.824, y: 684.41199, z: 1368.824 });
    const n3 = this.pNoise3.getRegion3D(origin, 3, 33, 3, { x: 17.1103, y: 4.277575, z: 17.1103 });
    for (let xC = 0; xC < 3; xC++) {
      for (let zC = 0; zC < 3; zC++) {
        const hV = this.getIslandHeightValue(cx, cz, xC, zC);
        for (let yC = 0, v23 = 7; yC < 33; yC += 3, v23 -= 3) {
          const ind = yC + 33 * (zC + 3 * xC);
          // three y cells written per pass; the shaping vectors differ at yC<9 / yC>=14
          for (let k = 0; k < 3; k++) {
            const idx = ind + k;
            const t = n3[idx] / 20 + 0.5;
            const a = n1[idx] / 512;
            const b = n2[idx] / 512;
            const base = Mth.clampedLerp(t, a, b) + (hV - 8);
            let val;
            if (yC < 14) {
              if (yC < 9) {
                const q = (v23 + 1 - k) * 0.14285715;
                val = (1 - q) * base - q * 30;
              } else {
                val = base;
              }
            } else {
              const u = Mth.clamp((yC + k - 14) * 0.015625, 0, 1);
              val = (1 - u) * base - u * 3000;
            }
            result[idx] = val;
          }
        }
      }
    }
    return result;
  }

  /** Trilinear interpolation matching NoiseCellInterpolator + prepareHeights loop (Float32 steps). */
  topSolid(cells, lx, lz) {
    const xCH = lx >> 3, xCL = lx & 7, zCH = lz >> 3, zCL = lz & 7;
    const a1 = new Float32Array(15);
    const xzL = 1 / 8, yL = 1 / 4;
    for (let yCH = 31; yCH >= 0; yCH--) {
      const base = 33 * (zCH + 3 * xCH) + yCH;
      a1[0] = cells[base]; a1[1] = cells[base + 99]; a1[2] = cells[base + 33]; a1[3] = cells[base + 132];
      a1[4] = cells[base + 1]; a1[5] = cells[base + 100]; a1[6] = cells[base + 34]; a1[7] = cells[base + 133];
      const vz = zCL * xzL;
      a1[8] = Mth.lerp(vz, a1[0], a1[2]);
      a1[9] = Mth.lerp(vz, a1[1], a1[3]);
      a1[10] = Mth.lerp(vz, a1[4], a1[6]);
      a1[11] = Mth.lerp(vz, a1[5], a1[7]);
      const vx = xCL * xzL;
      a1[12] = Mth.lerp(vx, a1[8], a1[9]);
      a1[13] = Mth.lerp(vx, a1[10], a1[11]);
      for (let yCL = 3; yCL >= 0; yCL--) {
        a1[14] = Mth.lerp(yCL * yL, a1[12], a1[13]);
        if (a1[14] > 0.0) return yCH * 4 + yCL;
      }
    }
    return -1;
  }

  /** The exact EndCityStart::getYPositionForFeature value: 4 height samples at ±5 offsets. */
  endCityY(cx, cz) {
    const cells = this.generateDensityCellsForChunk(cx, cz);
    const { D, P } = heightSampleDir(cx, cz);
    const col = (x, z) => { const t = this.topSolid(cells, x, z); return t < 0 ? 0 : t + 1; };
    return Math.min(col(7, 7), col(7, 7 + P), col(7 + D, 7), col(7 + D, 7 + P));
  }

  /** Full 16×16 top-solid heightmap (column index = x*16 + z), matching TheEnd heightmaps. */
  heightmap(cx, cz) {
    const cells = this.generateDensityCellsForChunk(cx, cz);
    const out = new Int32Array(256);
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      const t = this.topSolid(cells, x, z);
      out[x * 16 + z] = Math.max(0, t + 1); // first air Y above the topmost end stone
    }
    return out;
  }
}
