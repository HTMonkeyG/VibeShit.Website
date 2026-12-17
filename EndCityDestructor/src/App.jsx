import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import data from './data/endcity.json';
import { parseSeed, formatSeed, generateEndCity, ROT_NAMES, pieceMeta, startDirection } from './engine.js';
import { TerrainService } from './terrain.js';
import CityViewer from './components/CityViewer.jsx';
import Overview from './components/Overview.jsx';

const FAMILY_LABEL = { tower: '主塔', bridge: '廊桥', fat: '胖塔', house: '房间', ship: '末地船', other: '其他' };
const FAMILY_ORDER = ['tower', 'bridge', 'fat', 'house', 'ship'];
const TABS = [
  { id: 'viewer', label: '3D 结构树' },
  { id: 'overview', label: '总览' },
  { id: 'parts', label: '部件清单' },
];
const QUICK_SEEDS = ['123456789', '0', '2021859376', '1063292310985219505'];

function fmtDist(v) { return v >= 1000 ? (v / 1000).toFixed(1) + 'k' : String(Math.round(v)); }

export default function App() {
  const [seedInput, setSeedInput] = useState('0');
  const [radius, setRadius] = useState(240);
  const [query, setQuery] = useState(null); // successful search summary
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [tab, setTab] = useState('viewer');
  const [selectedPiece, setSelectedPiece] = useState(null);
  const [hoveredPiece, setHoveredPiece] = useState(null);
  const [mode, setMode] = useState('tree');
  const [familyFilter, setFamilyFilter] = useState('all');
  const [showLinks, setShowLinks] = useState(true);
  const [showChests, setShowChests] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [limitVisible, setLimitVisible] = useState(12);
  const viewerRef = useRef(null);
  const cacheRef = useRef(new Map());
  const searchSeqRef = useRef(0);
  const resultRef = useRef(null);

  const runSearch = useCallback(async (rawSeed, rad) => {
    const seq = ++searchSeqRef.current;
    let seedBig;
    try {
      seedBig = parseSeed(rawSeed);
    } catch (e) {
      setError(e.message);
      setLoading(false);
      return;
    }
    const key = formatSeed(seedBig) + '|' + rad;
    const cached = cacheRef.current.get(key);
    if (cached) {
      if (seq === searchSeqRef.current) {
        setError('');
        setQuery(cached);
        setSelectedKey(cached.cities[0]?.key || '');
        const first = cached.cities[0]?.structure;
        setSelectedPiece(null);
        setLimitVisible(12);
        setLoading(false);
      }
      return;
    }
    setLoading(true); setError('');
    await new Promise(r => setTimeout(r, 30));
    if (seq !== searchSeqRef.current) return;
    const t0 = performance.now();
    try {
      const terrain = new TerrainService(seedBig);
      const found = terrain.findCities(rad, 96);
      const cities = found.cities.map(c => {
        const structure = generateEndCity(data, seedBig, c.chunkX, c.chunkZ, c.y);
        return {
          ...c,
          key: c.chunkX + ',' + c.chunkZ,
          structure,
          preview: {
            pieces: structure.summary.pieces,
            chests: structure.summary.chests,
            hasShip: structure.summary.hasShip,
          },
        };
      });
      const ms = Math.round(performance.now() - t0);
      const res = {
        seedText: formatSeed(seedBig),
        seedBig,
        radius: rad,
        cities,
        total: found.total,
        scanned: found.scanned,
        rejected: found.rejected,
        truncated: found.truncated,
        ms,
        low: Number(BigInt.asUintN(64, seedBig) & 0xffffffffn) >>> 0,
      };
      cacheRef.current.set(key, res);
      if (seq !== searchSeqRef.current) return;
      setQuery(res);
      setSelectedKey(res.cities[0]?.key || '');
      const first = res.cities[0]?.structure;
      setSelectedPiece(null);
      setTab('viewer');
      setLimitVisible(12);
      setLoading(false);
    } catch (e) {
      if (seq !== searchSeqRef.current) return;
      setError('解析失败：' + (e && e.message ? e.message : String(e)));
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    runSearch('0', 240);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedCity = useMemo(() => {
    if (!query) return null;
    return query.cities.find(c => c.key === selectedKey) || query.cities[0] || null;
  }, [query, selectedKey]);
  const city = selectedCity ? selectedCity.structure : null;
  resultRef.current = city;

  const onPickCity = (c) => {
    setSelectedKey(c.key);
    const st = c.structure;
    setSelectedPiece(null);
    setFamilyFilter('all');
  };

  const onLocate = (pieceIndex) => {
    setTab('viewer');
    setSelectedPiece(pieceIndex);
    setTimeout(() => viewerRef.current?.focusPiece(pieceIndex), 80);
  };

  const onSelectFromViewer = (idx) => {
    setSelectedPiece(idx);
  };

  const submit = (e) => {
    e.preventDefault();
    runSearch(seedInput, radius);
  };
  const changeRadius = (v) => {
    setRadius(v);
    if (seedInput.trim()) runSearch(seedInput, v);
  };

  const sel = city && selectedPiece != null ? city.pieces[selectedPiece] : null;
  const hov = city && hoveredPiece != null ? city.pieces[hoveredPiece] : null;
  const visibleCities = query ? query.cities.slice(0, limitVisible) : [];

  return (
    <div className="app">
      <header className="topbar">
        <div className="utility-bar">
          <span>MODULARIZED / ENDCITY DESTRUCTOR</span>
          <span className="utility-right">BEDROCK 1.20.0.01 · IDA-DERIVED STRUCTURE ENGINE</span>
        </div>
        <nav className="primary-nav">
          <div className="brand">
            <span className="brand-mark" />
            <span className="brand-name">ENDCITY<span>/</span>DESTRUCTOR</span>
          </div>
          <div className="nav-links">
            <a href="#workspace">结构视图</a>
            <a href="#overview" onClick={(e) => { e.preventDefault(); setTab('overview'); }}>总览</a>
            <a href="#parts" onClick={(e) => { e.preventDefault(); setTab('parts'); }}>部件清单</a>
          </div>
          <div className="nav-meta">3D TREE · LOOT · RNG TRACE</div>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-inner">
          <div className="hero-copy">
            <div className="eyebrow on-dark"><span className="eyebrow-bar" />END CITY STRUCTURE LABORATORY</div>
            <h1>末地城<br />解剖台</h1>
            <p className="hero-lead">
              以原版 <strong>Bedrock 1.20.0.01</strong> 二进制为准的末地城生成器。输入世界种子，定位附近真实生成的末地城，
              以 3D 树状图与方块模型检查每一个部件、旋转、连接与随机决策，并总览箱子、末地船与掉落物。
            </p>
            <form className="seed-form" onSubmit={submit}>
              <label htmlFor="seed-input">世界种子 / WORLD SEED</label>
              <div className="seed-row">
                <input id="seed-input" className="text-input seed-input" value={seedInput}
                  onChange={e => setSeedInput(e.target.value)} placeholder="十进制整数或 0x 十六进制" spellCheck={false} />
                <button className="btn-primary" type="submit" disabled={loading}>{loading ? '解析中…' : '解析种子'}</button>
              </div>
              <div className="seed-extras">
                <div className="quick-seeds">
                  <span>示例</span>
                  {QUICK_SEEDS.map(s => (
                    <button type="button" key={s} onClick={() => { setSeedInput(s); runSearch(s, radius); }}>{s}</button>
                  ))}
                </div>
                <label className="radius-select">
                  搜索半径
                  <select value={radius} onChange={e => changeRadius(Number(e.target.value))}>
                    <option value={120}>120 区块 · 1920 格</option>
                    <option value={240}>240 区块 · 3840 格</option>
                    <option value={400}>400 区块 · 6400 格</option>
                    <option value={600}>600 区块 · 9600 格</option>
                  </select>
                </label>
              </div>
            </form>
            {error && <div className="hero-error">{error}</div>}
          </div>

          <aside className="hero-panel">
            <span className="corner-sq large" />
            <div className="hero-panel-head">
              <span className="eyebrow on-dark">READOUT</span>
              <span className={`status-dot ${loading ? 'busy' : ''}`}>{loading ? 'COMPUTING' : 'READY'}</span>
            </div>
            <div className="hero-panel-seed mono">{query ? query.seedText : seedInput || '—'}</div>
            <div className="hero-panel-sub">
              {query ? `种子低 32 位 0x${(query.low >>> 0).toString(16).padStart(8, '0').toUpperCase()} · MT19937` : '等待输入种子'}
            </div>
            <div className="readout-grid">
              <div><div className="ro-num">{query ? query.total : '—'}</div><div className="ro-label">有效末地城</div></div>
              <div><div className="ro-num">{query ? query.scanned : '—'}</div><div className="ro-label">候选区块</div></div>
              <div><div className="ro-num">{query ? query.ms + ' ms' : '—'}</div><div className="ro-label">地形求解</div></div>
              <div><div className="ro-num">{query ? query.radius : '—'}</div><div className="ro-label">搜索半径/区块</div></div>
            </div>
            <div className="hero-panel-foot">
              <span>地形：TheEndGenerator · 密度格 3×33×3</span>
              <span>结构：EndCityPieces · 深度上限 8</span>
            </div>
          </aside>
        </div>
      </section>

      <div className="breadcrumb-bar">
        <span>末地 / THE END</span><span className="sep">›</span>
        <span>结构生成 / STRUCTURE</span><span className="sep">›</span>
        <span className="crumb-strong">{query ? `种子 ${query.seedText}` : '未解析'}</span>
        {query && <span className="crumb-right">有效末地城 {query.total} 座 · 附近区块内生成判定通过</span>}
      </div>

      <main className="page" id="workspace">
        <div className="workspace">
          <aside className="city-rail">
            <div className="rail-head">
              <div>
                <div className="eyebrow dark">NEARBY END CITIES</div>
                <h2>附近末地城</h2>
              </div>
              <span className="rail-count">{query ? query.total : 0}</span>
            </div>
            <div className="rail-sub">
              {query ? `按距原点排序 · 展示前 ${query.cities.length} 座 · 淘汰 中心岛/${query.rejected.central} 地表/${query.rejected.surface} 高度/${query.rejected.y}` : '等待解析…'}
            </div>
            <div className="city-list">
              {loading && !query && <div className="rail-empty">正在求解地形与候选区块…</div>}
              {visibleCities.map((c, i) => {
                const active = selectedCity && c.key === selectedCity.key;
                return (
                  <button key={c.key} className={`city-card ${active ? 'active' : ''}`} onClick={() => onPickCity(c)}>
                    <span className="corner-sq" />
                    <div className="city-card-top">
                      <span className="city-rank">#{String(i + 1).padStart(2, '0')}</span>
                      <span className="city-dist">{fmtDist(c.dist)} 格</span>
                    </div>
                    <div className="city-chunk">区块 ({c.chunkX}, {c.chunkZ})</div>
                    <div className="city-world mono">X {c.x} · Y {c.y} · Z {c.z}</div>
                    <div className="city-badges">
                      <span>{c.preview.pieces} 部件</span>
                      <span>{c.preview.chests} 箱</span>
                      {c.preview.hasShip ? <span className="b-ship">带船</span> : <span className="b-dim">无船</span>}
                      <span>{ROT_NAMES[c.direction].split(' ')[0]}</span>
                    </div>
                  </button>
                );
              })}
              {!loading && query && query.cities.length === 0 && (
                <div className="rail-empty">该半径内没有满足条件的末地城，请增大搜索半径或更换种子。</div>
              )}
            </div>
            {query && query.cities.length > limitVisible && (
              <button className="btn-outline rail-more" onClick={() => setLimitVisible(v => v + 16)}>
                显示更多（已显示 {limitVisible} / {query.cities.length}）
              </button>
            )}
          </aside>

          <section className="stage">
            <div className="stage-top">
              <div className="tabs" role="tablist">
                {TABS.map(t => (
                  <button key={t.id} role="tab" aria-selected={tab === t.id}
                    className={`pill-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
                    {t.label}
                  </button>
                ))}
              </div>
              {city && (
                <div className="stage-meta">
                  <span className="badge">{ROT_NAMES[city.direction]}</span>
                  <span className="badge">区块 ({city.chunk.x}, {city.chunk.z})</span>
                  <span className="badge">{city.pieces.length} 部件</span>
                  {city.summary.hasShip && <span className="badge badge-green">末地船</span>}
                </div>
              )}
            </div>

            {!city && loading && <div className="loading-card"><div className="spinner" /><div>正在生成地形密度格与候选末地城…</div></div>}
            {!city && !loading && (
              <div className="loading-card"><div>没有可展示的末地城。请尝试其他种子或增大搜索半径。</div></div>
            )}

            {city && tab === 'viewer' && (
              <>
                <div className="viewer-card">
                  <div className="viewer-toolbar">
                    <div className="segmented">
                      <button className={mode === 'tree' ? 'active' : ''} onClick={() => setMode('tree')}>3D 树状图</button>
                      <button className={mode === 'voxel' ? 'active' : ''} onClick={() => setMode('voxel')}>方块模型</button>
                    </div>
                    <div className="toolbar-group">
                      <label className="check"><input type="checkbox" checked={showLinks} onChange={e => setShowLinks(e.target.checked)} /> 连接线</label>
                      <label className="check"><input type="checkbox" checked={showChests} onChange={e => setShowChests(e.target.checked)} /> 宝箱</label>
                      <label className="check"><input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)} /> 网格</label>
                      <label className="filter-select">筛选
                        <select value={familyFilter} onChange={e => setFamilyFilter(e.target.value)}>
                          <option value="all">全部部件</option>
                          {FAMILY_ORDER.map(f => <option key={f} value={f}>{FAMILY_LABEL[f]}</option>)}
                        </select>
                      </label>
                    </div>
                    <div className="toolbar-group right">
                      <button className="tool-btn" onClick={() => viewerRef.current?.topView()}>顶视</button>
                      <button className="tool-btn" onClick={() => viewerRef.current?.frontView()}>正视</button>
                      <button className="tool-btn" onClick={() => viewerRef.current?.reset()}>重置</button>
                    </div>
                  </div>
                  <CityViewer
                    ref={viewerRef}
                    city={city}
                    data={data}
                    mode={mode}
                    selection={selectedPiece}
                    onSelect={onSelectFromViewer}
                    onHover={setHoveredPiece}
                    familyFilter={familyFilter}
                    showLinks={showLinks}
                    showChests={showChests}
                    showGrid={showGrid}
                  />
                  <div className="viewer-footer">
                    <div className="legend">
                      {FAMILY_ORDER.map(f => (
                        <span key={f}><i style={{ background: f === 'tower' ? '#76b900' : f === 'bridge' ? '#bff230' : f === 'fat' ? '#1fd1c9' : f === 'house' ? '#8f5cff' : '#ef9100' }} />{FAMILY_LABEL[f]}</span>
                      ))}
                      <span><i style={{ background: '#ef9100', borderRadius: 0, transform: 'rotate(45deg)' }} />宝箱标记</span>
                    </div>
                    <div className="viewer-hint">左键拖拽旋转 · 右键拖拽平移 · 滚轮缩放 · 点击部件选中</div>
                  </div>
                </div>

                <div className="selection-bar">
                  <div className="sel-main">
                    <div className="eyebrow dark">INSPECTOR</div>
                    {sel ? (
                      <>
                        <div className="sel-title"><span className="family-dot" style={{ background: sel.color }} />#{sel.id} {sel.label} <span className="mono">{sel.name}</span></div>
                        <div className="sel-meta">
                          <span>旋转 {ROT_NAMES[sel.rot]}</span>
                          <span>原点 ({sel.origin.join(', ')})</span>
                          <span>包围盒 [{sel.bbox.p1.join(', ')}] → [{sel.bbox.p2.join(', ')}]</span>
                          <span>{sel.overwrite ? '覆盖写入' : '仅填充空气'}</span>
                          <span>父级 {sel.parentIndex >= 0 ? '#' + city.pieces[sel.parentIndex].id + ' ' + city.pieces[sel.parentIndex].label : '根节点'}</span>
                          <span>子级 {sel.children.length} 个</span>
                        </div>
                      </>
                    ) : (
                      <div className="sel-title muted">{hov ? `悬停：#${hov.id} ${hov.label} · ${hov.name}` : '在 3D 视图中点击任意部件，或在“部件清单”中选择'}</div>
                    )}
                  </div>
                  {sel && (
                    <div className="sel-actions">
                      <button className="btn-outline small" onClick={() => viewerRef.current?.focusPiece(sel.index)}>聚焦选中</button>
                      <button className="btn-ghost small" onClick={() => setSelectedPiece(null)}>取消选中</button>
                    </div>
                  )}
                </div>
              </>
            )}

            {city && tab === 'overview' && (
              <div id="overview"><Overview city={city} seedText={query.seedText} onLocate={onLocate} /></div>
            )}

            {city && tab === 'parts' && (
              <div id="parts" className="parts-wrap">
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="eyebrow dark">PIECE HIERARCHY · {city.pieces.length} PIECES</div>
                      <h2>部件清单与生成树</h2>
                    </div>
                    <div className="family-chips">
                      {FAMILY_ORDER.map(f => city.summary.countsByFamily[f] ? (
                        <button key={f} className={`family-chip ${familyFilter === f ? 'active' : ''}`} onClick={() => setFamilyFilter(familyFilter === f ? 'all' : f)}>
                          {FAMILY_LABEL[f]} {city.summary.countsByFamily[f]}
                        </button>
                      ) : null)}
                    </div>
                  </div>
                  <div className="table-scroll">
                    <table className="data-table parts-table">
                      <thead>
                        <tr><th>部件（树状层级）</th><th>旋转</th><th>原点</th><th>包围盒</th><th>写入</th><th>子级</th><th></th></tr>
                      </thead>
                      <tbody>
                        {city.pieces.map(p => (
                          <tr key={p.index} className={`${selectedPiece === p.index ? 'row-selected' : ''} ${familyFilter !== 'all' && p.family !== familyFilter ? 'row-dim' : ''}`}
                            onClick={() => setSelectedPiece(p.index)}>
                            <td>
                              <div className="piece-cell" style={{ paddingLeft: p.treeDepth * 18 }}>
                                {p.treeDepth > 0 && <span className="tree-elbow">└</span>}
                                <span className="family-dot" style={{ background: p.color }} />
                                <span className="piece-id">#{p.id}</span>
                                <span className="piece-label">{p.label}</span>
                                <span className="mono muted">{p.name}</span>
                              </div>
                            </td>
                            <td>{ROT_NAMES[p.rot].split(' ')[0]}</td>
                            <td className="mono">{p.origin.join(', ')}</td>
                            <td className="mono">{p.bbox.p1.join(',')} → {p.bbox.p2.join(',')}</td>
                            <td>{p.overwrite ? <span className="tag">覆盖</span> : <span className="tag tag-soft">填充</span>}</td>
                            <td className="num">{p.children.length}</td>
                            <td><button className="link-btn" onClick={(e) => { e.stopPropagation(); onLocate(p.index); }}>3D 定位 →</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="eyebrow dark">GENERATION TRACE</div>
                      <h2>随机决策日志</h2>
                    </div>
                    <span className="badge">{city.log.length} 条</span>
                  </div>
                  <div className="log-box">
                    {city.log.map((ev, i) => (
                      <div key={i} className={`log-line log-${ev.kind}`} style={{ paddingLeft: 8 + Math.min(ev.depth, 12) * 16 }}>
                        <span className="log-idx">{String(i + 1).padStart(3, '0')}</span>
                        <span className="log-text">{ev.text}</span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="eyebrow dark">PIECE FREQUENCY</div>
                      <h2>部件模板统计</h2>
                    </div>
                  </div>
                  <div className="freq-grid">
                    {Object.entries(city.summary.countsByName).sort((a, b) => b[1] - a[1]).map(([name, n]) => {
                      const meta = pieceMeta(name);
                      return (
                        <div className="freq-item" key={name}>
                          <span className="family-dot" style={{ background: meta.color }} />
                          <span className="freq-name">{meta.label} <span className="mono muted">{name}</span></span>
                          <span className="freq-num">{n}</span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <div className="footer-col footer-brand">
            <div className="brand"><span className="brand-mark" /><span className="brand-name">ENDCITY<span>/</span>DESTRUCTOR</span></div>
            <p>基于 bedrock_server.exe 1.20.0.01 逆向的末地城结构与地形求解器。项目内自带全部算法与模板数据，不依赖外部服务。</p>
          </div>
          <div className="footer-col">
            <h4>结构生成</h4>
            <span>区域选择 20×20 · 盐 10387313</span>
            <span>EndCityPieces 递归深度 8</span>
            <span>模板 NBT 取自原版资源包</span>
          </div>
          <div className="footer-col">
            <h4>地形判定</h4>
            <span>TheEndGenerator 密度格 3×33×3</span>
            <span>四点高度采样 ±5</span>
            <span>Y ≥ 60 生成门槛</span>
          </div>
          <div className="footer-col">
            <h4>总览</h4>
            <span>宝箱 LootTableSeed</span>
            <span>末地船 / 鞘翅 / 潜影贝哨兵</span>
            <span>掉落池 MT19937 展开</span>
          </div>
        </div>
        <div className="footer-fine">
          <span>NOT AN OFFICIAL MINECRAFT PRODUCT · 数据与算法来自二进制逆向分析</span>
          <span>BEDROCK 1.20.0.01 / REACT + VITE + THREE.JS</span>
        </div>
      </footer>
    </div>
  );
}
