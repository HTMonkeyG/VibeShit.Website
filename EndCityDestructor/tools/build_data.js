// Build data.js (browser global window.ENDCITY_DATA) from the extracted Bedrock 1.20.0.01
// End City NBT templates and the end_city_treasure loot table.
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const { readNBT } = require('./nbt_dump.js');

const root = path.join(__dirname, '..');
const tplDir = path.join(root, 'reference_templates');
const templates = {};
for (const f of fs.readdirSync(tplDir).filter(x => x.endsWith('.nbt')).sort()) {
  const name = f.replace(/\.nbt$/, '');
  const rootNbt = readNBT(zlib.gunzipSync(fs.readFileSync(path.join(tplDir, f)))).value;
  const palette = rootNbt.palette.map(p => ({ n: p.Name.replace(/^minecraft:/, ''), p: p.Properties || null }));
  const blocks = [];
  const markers = [];
  const chestBlocks = [];
  for (const b of rootNbt.blocks) {
    const entry = palette[b.state];
    if (!entry) continue;
    if (entry.n === 'air') continue;
    if (entry.n === 'structure_block' && b.nbt && b.nbt.mode === 'DATA') {
      const meta = String(b.nbt.metadata || '');
      markers.push({ p: b.pos, k: meta });
      continue;
    }
    const flag = (entry.n === 'chest' && b.nbt && String(b.nbt.id) === 'Chest') ? 1 : 0;
    if (flag) chestBlocks.push(b.pos);
    blocks.push([b.pos[0], b.pos[1], b.pos[2], b.state, flag]);
  }
  templates[name] = {
    size: rootNbt.size,
    palette,
    blocks,
    markers,
    chestBlocks,
  };
}

const loot = JSON.parse(fs.readFileSync(path.join(tplDir, 'loot', 'end_city_treasure.json'), 'utf8'));
const out = JSON.stringify({ templates, loot });
const outDir = path.join(root, 'src', 'data');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'endcity.json'), out, 'utf8');
const totalBlocks = Object.values(templates).reduce((a, t) => a + t.blocks.length, 0);
console.log('wrote src/data/endcity.json', (out.length / 1024).toFixed(1) + ' KB', 'templates', Object.keys(templates).length, 'non-air blocks', totalBlocks);
