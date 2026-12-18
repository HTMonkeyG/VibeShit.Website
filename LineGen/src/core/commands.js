/**
 * Bedrock command-chain export: greedy /fill runs along the X axis.
 * Coordinates are relative to the structure's minimum corner so the chain can
 * be pasted in-game relative to the player's position.
 */

const MAX_FILL = 32768;

export function volumeToFillCommands(volume) {
  if (!volume || volume.count === 0) return [];

  const size = volume.getSize();
  const rows = new Map();

  volume.forEach((pos, block) => {
    const key = pos.y + "|" + pos.z;
    let row = rows.get(key);
    if (!row) {
      row = [];
      rows.set(key, row);
    }
    row.push([pos.x, block]);
  });

  const keys = [...rows.keys()]
    .map((k) => k.split("|").map(Number))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const commands = [];
  for (const [y, z] of keys) {
    const cells = rows.get(y + "|" + z).sort((a, b) => a[0] - b[0]);
    let start = 0;
    for (let i = 1; i <= cells.length; i++) {
      const ended = i === cells.length ||
        cells[i][1] !== cells[start][1] ||
        cells[i][0] !== cells[i - 1][0] + 1 ||
        i - start >= MAX_FILL;
      if (!ended) continue;
      const x1 = cells[start][0] - size.min.x;
      const x2 = cells[i - 1][0] - size.min.x;
      const ry = y - size.min.y;
      const rz = z - size.min.z;
      commands.push(`/fill ~${x1} ~${ry} ~${rz} ~${x2} ~${ry} ~${rz} ${cells[start][1]}`);
      start = i;
    }
  }
  return commands;
}

export function commandsToText(commands) {
  return commands.join("\n") + (commands.length ? "\n" : "");
}
