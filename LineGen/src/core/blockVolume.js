/**
 * Sparse block volume keyed by integer block coordinates.
 */
export class BlockVolume {
  static packIndex(x, y, z) {
    return (Number(x) | 0) + "/" + (Number(y) | 0) + "/" + (Number(z) | 0);
  }

  static unpackIndex(s) {
    const p = s.split("/");
    return {
      x: Number(p[0]) | 0,
      y: Number(p[1]) | 0,
      z: Number(p[2]) | 0
    };
  }

  constructor() {
    this.blocks = new Map();
  }

  setBlock(x, y, z, block) {
    this.blocks.set(BlockVolume.packIndex(x, y, z), block);
    return this;
  }

  getBlock(x, y, z) {
    return this.blocks.get(BlockVolume.packIndex(x, y, z));
  }

  hasBlock(x, y, z) {
    return this.blocks.has(BlockVolume.packIndex(x, y, z));
  }

  deleteBlock(x, y, z) {
    this.blocks.delete(BlockVolume.packIndex(x, y, z));
    return this;
  }

  get count() {
    return this.blocks.size;
  }

  forEach(fn) {
    for (const [key, block] of this.blocks)
      fn(BlockVolume.unpackIndex(key), block);
  }

  getMin() {
    const r = { x: Infinity, y: Infinity, z: Infinity };
    for (const key of this.blocks.keys()) {
      const pos = BlockVolume.unpackIndex(key);
      r.x = Math.min(r.x, pos.x);
      r.y = Math.min(r.y, pos.y);
      r.z = Math.min(r.z, pos.z);
    }
    return r;
  }

  getMax() {
    const r = { x: -Infinity, y: -Infinity, z: -Infinity };
    for (const key of this.blocks.keys()) {
      const pos = BlockVolume.unpackIndex(key);
      r.x = Math.max(r.x, pos.x);
      r.y = Math.max(r.y, pos.y);
      r.z = Math.max(r.z, pos.z);
    }
    return r;
  }

  getSize() {
    if (this.blocks.size === 0)
      return { x: 0, y: 0, z: 0, min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } };
    const min = this.getMin();
    const max = this.getMax();
    return {
      x: max.x - min.x + 1,
      y: max.y - min.y + 1,
      z: max.z - min.z + 1,
      min,
      max
    };
  }
}
