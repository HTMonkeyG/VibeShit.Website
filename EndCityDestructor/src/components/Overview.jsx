import React, { useMemo } from 'react';
import { itemName, ROT_NAMES, pieceMeta } from '../engine.js';

const FAMILY_LABEL = { tower: '主塔', bridge: '廊桥', fat: '胖塔', house: '房间', ship: '末地船', other: '其他' };

function ItemChip({ id, enchanted }) {
  const cls = enchanted ? 'item-chip enchanted' : 'item-chip';
  return <span className={cls} title={enchanted ? '附魔词条由游戏线程随机决定，无法由种子推导' : undefined}>{itemName(id)}{enchanted ? ' ✦' : ''}</span>;
}

export default function Overview({ city, seedText, onLocate }) {
  const s = city.summary;
  const loot = useMemo(() => {
    const map = new Map();
    for (const c of city.chests) for (const it of c.items) {
      const key = it.id + (it.enchanted ? '|e' : '');
      const rec = map.get(key) || { id: it.id, enchanted: it.enchanted, total: 0, count: 0, maxRoll: 0 };
      rec.total += it.count; rec.count++;
      rec.maxRoll = Math.max(rec.maxRoll, it.levelRoll || 0);
      map.set(key, rec);
    }
    return [...map.values()].sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));
  }, [city]);

  const ships = city.pieces.filter(p => p.name === 'ship');
  const totalItems = city.chests.reduce((a, c) => a + c.items.length, 0);
  const width = s.bounds.max[0] - s.bounds.min[0] + 1;
  const height = s.bounds.max[1] - s.bounds.min[1] + 1;
  const depth = s.bounds.max[2] - s.bounds.min[2] + 1;

  return (
    <div className="overview">
      <div className="kpi-grid">
        <div className="stat-card">
          <span className="corner-sq" />
          <div className="stat-num">{s.pieces}</div>
          <div className="stat-label">结构部件 / PIECES</div>
          <div className="stat-sub">最大树深 {s.maxTreeDepth} · 旋转 {ROT_NAMES[city.direction]}</div>
        </div>
        <div className="stat-card">
          <span className="corner-sq" />
          <div className="stat-num">{s.chests}</div>
          <div className="stat-label">宝箱总数 / CHESTS</div>
          <div className="stat-sub">末地船箱 {s.shipChests} · 模拟物品 {totalItems} 件</div>
        </div>
        <div className={`stat-card ${s.hasShip ? 'stat-accent' : ''}`}>
          <span className="corner-sq" />
          <div className="stat-num">{s.hasShip ? 'YES' : 'NO'}</div>
          <div className="stat-label">是否带船 / END SHIP</div>
          <div className="stat-sub">{s.hasShip ? `末地船 ${s.ships} 艘 · 残骸坐标见下方` : '本次生成未分配末地船'}</div>
        </div>
        <div className="stat-card">
          <span className="corner-sq" />
          <div className="stat-num">{s.elytra}</div>
          <div className="stat-label">鞘翅展示框 / ELYTRA</div>
          <div className="stat-sub">潜影贝哨兵 {s.sentries} · 船箱 {s.shipChests}</div>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="eyebrow dark">SHIP &amp; FOOTPRINT</div>
            <h2>末地船与占地</h2>
          </div>
          <span className="badge">{s.hasShip ? '带船' : '无船'}</span>
        </div>
        <div className="panel-body two-col">
          <div>
            <div className="kv-row"><span>结构原点（世界坐标）</span><strong>X {city.world.x} · Y {city.world.y} · Z {city.world.z}</strong></div>
            <div className="kv-row"><span>起始区块</span><strong>({city.chunk.x}, {city.chunk.z}) · 区域格 ({city.cell.x}, {city.cell.z})</strong></div>
            <div className="kv-row"><span>包围盒尺寸（含包围盒外扩）</span><strong>{width} × {height} × {depth}</strong></div>
            <div className="kv-row"><span>包围盒范围</span><strong className="mono">[{s.bounds.min.join(', ')}] → [{s.bounds.max.join(', ')}]</strong></div>
            <div className="kv-row"><span>世界种子</span><strong className="mono">{seedText}</strong></div>
          </div>
          <div>
            {ships.length === 0 ? (
              <div className="empty-panel">
                <div className="empty-title">本座末地城没有末地船</div>
                <p>生成树的全部 TOWER_BRIDGE_GENERATOR 分支都进入了 HOUSE_TOWER_GENERATOR，或在碰撞丢弃后未保留 ship 部件。</p>
              </div>
            ) : ships.map(p => {
              const shipChests = city.chests.filter(c => c.pieceIndex === p.index);
              return (
                <div className="ship-card" key={p.index}>
                  <span className="corner-sq" />
                  <div className="ship-head">
                    <div>
                      <div className="eyebrow dark">END SHIP · 部件 #{p.id}</div>
                      <h3>末地船 · {ROT_NAMES[p.rot]}</h3>
                    </div>
                    <button className="btn-outline small" onClick={() => onLocate(p.index)}>在 3D 中定位 →</button>
                  </div>
                  <div className="kv-row"><span>锚点原点</span><strong className="mono">{p.origin.join(', ')}</strong></div>
                  <div className="kv-row"><span>父级</span><strong>{p.parentIndex >= 0 ? `#${city.pieces[p.parentIndex].id} ${city.pieces[p.parentIndex].label}` : '—'}</strong></div>
                  {shipChests.length > 0 && (
                    <div className="ship-loot">
                      {shipChests.map(c => (
                        <div className="ship-chest" key={c.id}>
                          <div className="ship-chest-title">船载宝箱 #{c.id + 1} <span className="mono">({c.pos.join(', ')})</span></div>
                          <div className="chip-row">{c.items.map((it, i) => <ItemChip key={i} id={it.id} enchanted={it.enchanted} />)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="eyebrow dark">CHEST INVENTORY · {s.chests} CHESTS</div>
            <h2>宝箱与掉落物总览</h2>
          </div>
          <span className="badge">MT19937 · END_CITY_TREASURE</span>
        </div>
        {city.chests.length === 0 ? (
          <div className="empty-panel inline">
            <div className="empty-title">本座末地城没有宝箱</div>
            <p>宝箱只生成于胖塔顶（fat_tower_top）与带宝箱房间的三层（third_floor_c），以及末地船（ship）。当前生成树中没有包含这些带箱部件。</p>
          </div>
        ) : (
          <>
            <div className="chest-grid">
              {city.chests.map(c => (
                <article className={`chest-card ${c.onShip ? 'ship' : ''}`} key={c.id}>
                  <span className="corner-sq" />
                  <div className="chest-head">
                    <div>
                      <div className="chest-index">箱子 #{c.id + 1}</div>
                      <div className="chest-kind">{c.onShip ? '末地船箱' : c.pieceLabel} · 部件 #{city.pieces[c.pieceIndex].id}</div>
                    </div>
                    <span className={`tag ${c.onShip ? 'tag-ship' : ''}`}>{c.onShip ? 'SHIP' : 'RUIN'}</span>
                  </div>
                  <div className="chest-meta">
                    <span>X {c.pos[0]} · Y {c.pos[1]} · Z {c.pos[2]}</span>
                    <span>区块 ({c.chunkX}, {c.chunkZ})</span>
                  </div>
                  <div className="chest-seed">LootTableSeed <span className="mono">{c.seed} / 0x{(c.seed >>> 0).toString(16)}</span></div>
                  <ul className="loot-list">
                    {c.items.length === 0 && <li className="loot-empty">空箱</li>}
                    {c.items.map((it, i) => (
                      <li key={i}>
                        <span className={`item-dot ${it.enchanted ? 'ench' : ''}`} />
                        <span className="loot-name">{itemName(it.id)}</span>
                        {it.enchanted && <span className="enchant-tag" title={`enchant_with_levels 等级 roll = ${it.levelRoll}；具体附魔词条由线程随机生成`}>附魔装备 · 随机词条</span>}
                        <span className="loot-count">×{it.count}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <div className="loot-table-wrap">
              <div className="table-caption">掉落汇总 / AGGREGATE LOOT</div>
              <table className="data-table">
                <thead><tr><th>物品</th><th>类别</th><th className="num">出现次数</th><th className="num">总数量</th></tr></thead>
                <tbody>
                  {loot.map(r => (
                    <tr key={r.id + (r.enchanted ? 'e' : '')}>
                      <td>{itemName(r.id)} <span className="muted mono">{r.id}</span></td>
                      <td>{r.enchanted ? '附魔装备（词条随机）' : '普通物品'}</td>
                      <td className="num">{r.count}</td>
                      <td className="num">{r.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="note-strip">
          <strong>计算口径：</strong>宝箱的 LootTableSeed 由末地维度的区块后处理随机（MT19937，按区块坐标重置）推导，已用原版 1.20.0.01 服务端实测
          9 个宝箱逐箱核对一致（含同区块双箱的标记顺序）。掉落按 <code>end_city_treasure</code> 的池顺序、<code>bonusRolls</code> float、
          <code>rolls</code> 整数区间、权重抽取与 <code>set_count</code> / <code>enchant_with_levels</code> 等级 roll 展开，基础物品与数量已通过实机漏斗取物核对一致。
          附魔词条的选择在游戏内使用 <code>EnchantUtils::selectEnchantments → Random::getThreadLocal()</code>（由 <code>Random_device</code> 播种，不属于
          LootTableSeed 随机流），因此具体附魔无法由种子推导，本页只保留“附魔装备”标记。同种普通物品在箱内会被随机拆分 / 合并堆叠（<code>shuffleAndSplitItems</code>），本页按独立 roll 列出、合计数量不变。
        </div>
      </section>
    </div>
  );
}
