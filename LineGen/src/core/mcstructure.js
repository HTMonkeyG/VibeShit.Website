/**
 * Minimal Bedrock .mcstructure (little-endian NBT, format_version 1) writer.
 *
 * Layout:
 *   root compound {
 *     format_version: int = 1
 *     size: list<int>[x, y, z]
 *     structure: compound {
 *       block_indices: list<list<int>>[primary, secondary]
 *       entities: list<compound>[]
 *       palette: compound { default: compound {
 *         block_palette: list<compound>[{ name, states, version }]
 *         block_position_data: compound {}
 *       }}
 *     }
 *     structure_world_origin: list<int>[x, y, z]
 *   }
 *
 * Block index = (x * sizeY + y) * sizeZ + z  (z changes fastest).
 */

import { BLOCK_VERSION } from "./blocks.js";

const TAG = {
  END: 0,
  INT: 3,
  STRING: 8,
  LIST: 9,
  COMPOUND: 10
};

const ENCODER = new TextEncoder();

class NbtWriter {
  constructor(capacity = 1024) {
    this.buf = new Uint8Array(capacity);
    this.len = 0;
    this.view = new DataView(this.buf.buffer);
  }

  ensure(n) {
    if (this.len + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.len + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
    this.view = new DataView(this.buf.buffer);
  }

  u8(v) {
    this.ensure(1);
    this.buf[this.len++] = v & 0xff;
  }

  i16(v) {
    this.ensure(2);
    this.view.setInt16(this.len, v, true);
    this.len += 2;
  }

  i32(v) {
    this.ensure(4);
    this.view.setInt32(this.len, v | 0, true);
    this.len += 4;
  }

  str(s) {
    const bytes = ENCODER.encode(String(s));
    this.i16(bytes.length);
    this.ensure(bytes.length);
    this.buf.set(bytes, this.len);
    this.len += bytes.length;
  }

  tag(type, name) {
    this.u8(type);
    this.str(name);
  }

  listHeader(elemType, length) {
    this.u8(elemType);
    this.i32(length);
  }

  end() {
    this.u8(TAG.END);
  }

  bytes() {
    return this.buf.slice(0, this.len);
  }
}

/**
 * Encode a BlockVolume as an uncompressed .mcstructure file.
 *
 * @param {import("./blockVolume.js").BlockVolume} volume
 * @returns {Uint8Array}
 */
export function encodeMcstructure(volume) {
  if (!volume || volume.count === 0)
    throw new Error("区块体积为空，无法导出结构。");

  const size = volume.getSize();
  const N = size.x * size.y * size.z;
  const primary = new Int32Array(N).fill(-1);
  const secondary = new Int32Array(N).fill(-1);
  const palette = [];
  const paletteIndex = new Map();

  volume.forEach((pos, block) => {
    let pi = paletteIndex.get(block);
    if (pi === undefined) {
      pi = palette.length;
      paletteIndex.set(block, pi);
      palette.push(block);
    }
    const x = pos.x - size.min.x;
    const y = pos.y - size.min.y;
    const z = pos.z - size.min.z;
    primary[(x * size.y + y) * size.z + z] = pi;
  });

  const w = new NbtWriter();
  w.tag(TAG.COMPOUND, "");

  w.tag(TAG.INT, "format_version");
  w.i32(1);

  w.tag(TAG.LIST, "size");
  w.listHeader(TAG.INT, 3);
  w.i32(size.x);
  w.i32(size.y);
  w.i32(size.z);

  w.tag(TAG.COMPOUND, "structure");

  w.tag(TAG.LIST, "block_indices");
  w.listHeader(TAG.LIST, 2);
  w.listHeader(TAG.INT, N);
  for (let i = 0; i < N; i++) w.i32(primary[i]);
  w.listHeader(TAG.INT, N);
  for (let i = 0; i < N; i++) w.i32(secondary[i]);

  w.tag(TAG.LIST, "entities");
  w.listHeader(TAG.COMPOUND, 0);

  w.tag(TAG.COMPOUND, "palette");
  w.tag(TAG.COMPOUND, "default");

  w.tag(TAG.LIST, "block_palette");
  w.listHeader(TAG.COMPOUND, palette.length);
  for (const id of palette) {
    // List elements carry only the payload of their tag (no type/name header).
    w.tag(TAG.STRING, "name");
    w.str(id);
    w.tag(TAG.COMPOUND, "states");
    w.end();
    w.tag(TAG.INT, "version");
    w.i32(BLOCK_VERSION);
    w.end();
  }

  w.tag(TAG.COMPOUND, "block_position_data");
  w.end();

  w.end(); // default
  w.end(); // palette
  w.end(); // structure

  w.tag(TAG.LIST, "structure_world_origin");
  w.listHeader(TAG.INT, 3);
  w.i32(0);
  w.i32(0);
  w.i32(0);

  w.end(); // root
  return w.bytes();
}

/**
 * Sanitize a track name for use as a file name.
 */
export function sanitizeFileName(name, fallback = "track") {
  const s = String(name || "").trim().replace(/[\\/:*?"<>|\s]+/g, "_").replace(/^_+|_+$/g, "");
  return s || fallback;
}
