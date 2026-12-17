// Quick little-endian Bedrock NBT reader used to inspect End City templates.
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

function readNBT(buf) {
  let p = 0;
  const rd = (n) => { const v = buf.subarray(p, p + n); p += n; return v; };
  const u8 = () => buf[p++];
  const i16 = () => { const v = buf.readInt16BE(p); p += 2; return v; };
  const i32 = () => { const v = buf.readInt32BE(p); p += 4; return v; };
  const i64 = () => { const v = buf.readBigInt64BE(p); p += 8; return v; };
  const f32 = () => { const v = buf.readFloatBE(p); p += 4; return v; };
  const f64 = () => { const v = buf.readDoubleBE(p); p += 8; return v; };
  const str = () => { const n = buf.readUInt16BE(p); p += 2; const s = buf.subarray(p, p + n).toString('utf8'); p += n; return s; };
  function payload(type) {
    switch (type) {
      case 1: return buf.readInt8(p++);
      case 2: return i16();
      case 3: return i32();
      case 4: return i64();
      case 5: return f32();
      case 6: return f64();
      case 7: { const n = i32(); return Buffer.from(rd(n)); }
      case 8: return str();
      case 9: { const et = u8(); const n = i32(); const a = []; for (let i = 0; i < n; i++) a.push(payload(et)); return a; }
      case 10: { const o = {}; for (;;) { const t = u8(); if (t === 0) break; const name = str(); o[name] = payload(t); } return o; }
      case 11: { const n = i32(); const a = []; for (let i = 0; i < n; i++) a.push(i32()); return a; }
      case 12: { const n = i32(); const a = []; for (let i = 0; i < n; i++) a.push(i64()); return a; }
      default: throw new Error('Unknown tag ' + type + ' at ' + p);
    }
  }
  const rootType = u8();
  if (rootType !== 10) throw new Error('root is not compound');
  const name = str();
  return { name, value: payload(10) };
}

if (require.main === module) {
  const dir = path.join(__dirname, '..', 'reference_templates');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.nbt')).sort()) {
    const raw = fs.readFileSync(path.join(dir, f));
    const data = zlib.gunzipSync(raw);
    const root = readNBT(data).value;
    const size = root.size;
    const pal = (root.palette || []).map(x => x.name);
    let count = 0;
    for (const blk of root.block_indices || []) count += (typeof blk === 'number' ? 1 : (blk.length || 1));
    console.log(f.padEnd(28), 'size=', JSON.stringify(size), 'palette=', pal.length, 'blocks=', count, 'entities=', (root.entities || []).length, 'keys=', Object.keys(root).join(','));
  }
}
module.exports = { readNBT };
