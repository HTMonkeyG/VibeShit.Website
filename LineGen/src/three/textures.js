/**
 * Procedural 16x16 pixel textures so blocks read as Minecraft blocks while
 * staying crisp and deterministic (no external assets).
 */

import * as THREE from "three";
import { blockInfo } from "../core/blocks.js";

const cache = new Map();

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  const n = m ? parseInt(m[1], 16) : 0xb0b0b0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function getBlockTexture(blockId) {
  const cached = cache.get(blockId);
  if (cached) return cached;

  const info = blockInfo(blockId);
  const size = 16;
  const rng = mulberry32(hashString(info.id));
  const [br, bg, bb] = parseHex(info.color);

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let k = 1;
      switch (info.pattern) {
        case "ice": {
          k = 0.94 + rng() * 0.1;
          // Diagonal glints.
          if ((x + y * 2) % 11 === 0) k += 0.09;
          if ((x * 3 - y + 32) % 13 === 0) k += 0.05;
          break;
        }
        case "speckle": {
          k = 0.94 + rng() * 0.1;
          if (rng() > 0.86) k += 0.05;
          break;
        }
        case "stone": {
          k = 0.8 + rng() * 0.26;
          if ((x === 3 && y > 2 && y < 9) || (y === 11 && x > 6 && x < 13)) k -= 0.12;
          break;
        }
        case "planks": {
          k = 0.93 + rng() * 0.09;
          if (y % 4 === 3) k -= 0.14;
          if (x === (Math.floor(y / 4) * 7 + 5) % size) k -= 0.08;
          break;
        }
        case "solid": {
          k = 0.97 + rng() * 0.05;
          break;
        }
        default: {
          k = 0.95 + rng() * 0.09;
        }
      }
      // Slightly darker tile rim keeps individual blocks readable in masses.
      if (x === 0 || y === 0) k *= 0.97;
      if (x === size - 1 || y === size - 1) k *= 0.95;

      const i = (y * size + x) * 4;
      img.data[i] = clampByte(br * k);
      img.data[i + 1] = clampByte(bg * k);
      img.data[i + 2] = clampByte(bb * k);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  cache.set(blockId, tex);
  return tex;
}
