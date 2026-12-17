import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { rotVec, pieceMeta } from '../engine.js';

const BLOCK_COLORS = {
  purpur_block: 0xb57edc,
  purpur_pillar: 0xa76ac7,
  purpur_stairs: 0xc08be6,
  purpur_slab: 0xba84de,
  end_bricks: 0xe7df9a,
  end_rod: 0xfff4d6,
  stained_glass: 0xc45ac9,
  stained_glass_pane: 0xc45ac9,
  chest: 0xdf8a1f,
  ender_chest: 0x1d8f7a,
  obsidian: 0x2c1b4a,
  brewing_stand: 0x8b8b8b,
  skull: 0xd8d2c0,
  wall_banner: 0x6b4c9a,
  ladder: 0xa77b4d,
  water: 0x2a6fdb,
  bedrock: 0x555555,
};
function blockColor(pal) {
  const n = pal.n;
  if (n === 'stained_glass') {
    const c = pal.p?.color;
    if (c === 'magenta') return 0xc45ac9;
    if (c === 'purple') return 0x8e44ad;
    if (c === 'white') return 0xe8e8e8;
  }
  return BLOCK_COLORS[n] ?? 0x999999;
}

/** Exact occupied envelope of a template under a rotation, relative to the piece origin. */
function hullBox(template, rot) {
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const b of template.blocks) {
    const [x, y, z] = rotVec(rot, b[0], b[1], b[2]);
    min[0] = Math.min(min[0], x); min[1] = Math.min(min[1], y); min[2] = Math.min(min[2], z);
    max[0] = Math.max(max[0], x); max[1] = Math.max(max[1], y); max[2] = Math.max(max[2], z);
  }
  for (let i = 0; i < 3; i++) max[i] += 1;
  return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], center: [0, 1, 2].map(i => (min[i] + max[i]) / 2) };
}

function disposeGroup(group) {
  if (!group) return;
  group.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.dispose();
    }
  });
}

const CityViewer = forwardRef(function CityViewer({ city, data, mode, selection, onSelect, onHover, familyFilter, showLinks, showChests, showGrid }, ref) {
  const hostRef = useRef(null);
  const overlayRef = useRef(null);
  const stateRef = useRef(null);
  const contentRef = useRef(null);
  const highlightRef = useRef(null);
  const cameraAnimRef = useRef(null);
  const labelEls = useRef(new Map());
  const latest = useRef({ city, mode, selection, onSelect, onHover });
  latest.current = { city, mode, selection, onSelect, onHover };

  // ---------- one-time WebGL setup ----------
  useEffect(() => {
    const host = hostRef.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.0011);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 5000);
    camera.position.set(90, 80, 120);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.75;
    controls.zoomSpeed = 0.95;
    controls.panSpeed = 0.9;
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI * 0.98;
    controls.minDistance = 4;
    controls.maxDistance = 2500;

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(120, 220, 90);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9fd3ff, 0.55);
    fill.position.set(-140, 60, -100);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x76b900, 0.45);
    rim.position.set(0, -80, 160);
    scene.add(rim);

    const grid = new THREE.GridHelper(1000, 50, 0x2e2e2e, 0x1a1a1a);
    grid.material.transparent = true;
    grid.material.opacity = 0.65;
    grid.name = 'grid';
    scene.add(grid);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downXY = null;
    const onPointerDown = (ev) => { downXY = [ev.clientX, ev.clientY]; };
    const pick = (ev) => {
      const st = stateRef.current;
      if (!st || !st.pickables.length) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      let best = null;
      for (const pk of st.pickables) {
        const hits = raycaster.intersectObject(pk.mesh, false);
        if (hits.length) {
          const h = hits[0];
          const idx = pk.map[h.instanceId];
          if (idx != null && (!best || h.distance < best.distance)) best = { distance: h.distance, idx };
        }
      }
      return best ? best.idx : null;
    };
    let hoverRaf = 0;
    const onPointerMove = (ev) => {
      if (ev.buttons) return;
      if (hoverRaf) return;
      hoverRaf = requestAnimationFrame(() => {
        hoverRaf = 0;
        const idx = pick(ev);
        const cb = latest.current.onHover;
        if (cb) cb(idx);
        renderer.domElement.style.cursor = idx != null ? 'pointer' : 'grab';
      });
    };
    const onPointerUp = (ev) => {
      if (!downXY) return;
      const moved = Math.hypot(ev.clientX - downXY[0], ev.clientY - downXY[1]);
      downXY = null;
      if (moved > 5 || ev.button !== 0) return;
      const idx = pick(ev);
      const cb = latest.current.onSelect;
      if (cb && idx != null) cb(idx, { from3d: true });
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.style.cursor = 'grab';

    const resize = () => {
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    stateRef.current = { renderer, scene, camera, controls, grid, pickables: [], labelRefs: new Map() };
    let raf = 0;
    const v3 = new THREE.Vector3();
    const animate = (t) => {
      raf = requestAnimationFrame(animate);
      if (cameraAnimRef.current) {
        const a = cameraAnimRef.current;
        const k = Math.min(1, (t - a.start) / a.duration);
        const e = 1 - Math.pow(1 - k, 3);
        controls.target.lerpVectors(a.fromTarget, a.toTarget, e);
        camera.position.lerpVectors(a.fromPos, a.toPos, e);
        if (k >= 1) cameraAnimRef.current = null;
      }
      controls.update();
      renderer.render(scene, camera);
      // labels overlay projection
      const w = host.clientWidth, h = host.clientHeight;
      for (const [id, rec] of stateRef.current.labelRefs) {
        const el = labelEls.current.get(id);
        if (!el) continue;
        v3.set(rec.pos[0], rec.pos[1], rec.pos[2]).project(camera);
        const visible = v3.z < 1 && v3.z > -1;
        el.style.opacity = visible ? '1' : '0';
        el.style.transform = `translate(-50%, -100%) translate(${(v3.x * 0.5 + 0.5) * w}px, ${(-v3.y * 0.5 + 0.5) * h}px)`;
      }
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      disposeGroup(contentRef.current);
      if (highlightRef.current) disposeGroup(highlightRef.current);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      stateRef.current = null;
    };
  }, []);

  // helper: origin shift
  const originShift = (c) => c ? [c.world.x, c.world.y, c.world.z] : [0, 0, 0];

  // ---------- fit camera on city change ----------
  useEffect(() => {
    const st = stateRef.current;
    if (!st || !city) return;
    const ox = city.world.x, oy = city.world.y, oz = city.world.z;
    const b = city.bounds;
    const center = new THREE.Vector3((b.min[0] + b.max[0]) / 2 - ox, (b.min[1] + b.max[1]) / 2 - oy, (b.min[2] + b.max[2]) / 2 - oz);
    const size = new THREE.Vector3(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
    const radius = Math.max(size.length() * 0.5, 12);
    const dist = radius / Math.sin((st.camera.fov * Math.PI / 180) / 2) * 0.98;
    st.controls.target.copy(center);
    st.camera.position.copy(center).add(new THREE.Vector3(0.85, 0.62, 1.05).normalize().multiplyScalar(dist));
    st.camera.near = Math.max(0.5, dist / 600);
    st.camera.far = dist * 8 + 2000;
    st.camera.updateProjectionMatrix();
    st.controls.update();
    // place grid near the bottom of the city
    st.grid.position.set(center.x, b.min[1] - oy - 2.5, center.z);
    const gridSize = Math.max(120, Math.ceil(radius * 2.6 / 50) * 50);
    st.grid.scale.setScalar(gridSize / 1000);
    st.grid.material.opacity = 0.65;
    cameraAnimRef.current = null;
  }, [city]);

  // ---------- rebuild content ----------
  useEffect(() => {
    const st = stateRef.current;
    if (!st || !city) return;
    if (contentRef.current) {
      st.scene.remove(contentRef.current);
      disposeGroup(contentRef.current);
      contentRef.current = null;
    }
    if (highlightRef.current) {
      st.scene.remove(highlightRef.current);
      disposeGroup(highlightRef.current);
      highlightRef.current = null;
    }
    st.pickables = [];
    st.labelRefs = new Map();
    labelEls.current = new Map();

    const group = new THREE.Group();
    contentRef.current = group;
    st.scene.add(group);

    const ox = city.world.x, oy = city.world.y, oz = city.world.z;
    const passesFilter = (p) => !familyFilter || familyFilter === 'all' || p.family === familyFilter;
    const pieces = city.pieces;

    // --- base grid visibility
    st.grid.visible = showGrid !== false;

    // --- links (tree branches) ---
    if (showLinks !== false) {
      const pos = [];
      const col = [];
      const cParent = new THREE.Color(0x76b900);
      const cChild = new THREE.Color(0xffffff);
      const tmpA = new THREE.Color(), tmpB = new THREE.Color();
      for (const p of pieces) {
        if (p.parentIndex < 0) continue;
        const par = pieces[p.parentIndex];
        if (!passesFilter(p) && !passesFilter(par)) continue;
        const a = [par.origin[0] - ox + 0.5, par.origin[1] - oy + 0.5, par.origin[2] - oz + 0.5];
        const b = [p.origin[0] - ox + 0.5, p.origin[1] - oy + 0.5, p.origin[2] - oz + 0.5];
        pos.push(...a, ...b);
        tmpA.copy(cParent).lerp(cChild, 0.15 + 0.55 * (p.treeDepth / Math.max(1, city.summary.maxTreeDepth)));
        tmpB.copy(cParent).lerp(cChild, 0.35 + 0.55 * (p.treeDepth / Math.max(1, city.summary.maxTreeDepth)));
        col.push(tmpA.r, tmpA.g, tmpA.b, tmpB.r, tmpB.g, tmpB.b);
      }
      projectTreeSpine(city, pos, col);
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      lg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const lm = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
      const lines = new THREE.LineSegments(lg, lm);
      lines.renderOrder = 4;
      group.add(lines);
    }

    // --- voxel mode ---
    if (mode === 'voxel') {
      const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
      const positions = [];
      const colors = [];
      const pieceOf = [];
      const m4 = new THREE.Matrix4();
      for (const p of pieces) {
        if (!passesFilter(p)) continue;
        const tpl = data.templates[p.name];
        for (const b of tpl.blocks) {
          const [dx, dy, dz] = rotVec(p.rot, b[0], b[1], b[2]);
          positions.push(p.origin[0] + dx - ox + 0.5, p.origin[1] + dy - oy + 0.5, p.origin[2] + dz - oz + 0.5);
          const pal = tpl.palette[b[3]];
          const c = new THREE.Color(blockColor(pal));
          // slight vertical shading variation per block for a model-like read
          const shade = 0.86 + ((b[0] * 7 + b[1] * 13 + b[2] * 17) & 15) / 80;
          colors.push(c.r * shade, c.g * shade, c.b * shade);
          pieceOf.push(p.index);
        }
      }
      const count = positions.length;
      const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const mesh = new THREE.InstancedMesh(cubeGeo, mat, Math.max(count, 1));
      mesh.count = count;
      const tv = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        m4.makeTranslation(tv.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]));
        mesh.setMatrixAt(i, m4);
        mesh.setColorAt(i, new THREE.Color(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      // transparent glass & markers as glow instances are omitted; chests shown as separate beacons
      st.pickables.push({ mesh, map: pieceOf });
      // chest markers as gold cubes slightly above the physical chest
      if (showChests !== false) addChestBeacons(group, city, st, ox, oy, oz, 1.0);
    } else {
      // --- tree mode: hull boxes + anchor nodes ---
      const visiblePieces = pieces.filter(passesFilter);
      const hullGeo = new THREE.BoxGeometry(1, 1, 1);
      const hullMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.NormalBlending });
      const hullMesh = new THREE.InstancedMesh(hullGeo, hullMat, Math.max(visiblePieces.length, 1));
      hullMesh.count = visiblePieces.length;
      const matrix = new THREE.Matrix4();
      const quat = new THREE.Quaternion();
      const hullMap = [];
      const edgePos = [];
      const edgeCol = [];

      const nodeGeo = new THREE.BoxGeometry(1, 1, 1);
      const nodeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const nodeMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, Math.max(visiblePieces.length, 1));
      nodeMesh.count = visiblePieces.length;
      const nodeMap = [];
      const maxDepth = Math.max(1, city.summary.maxTreeDepth);

      for (const p of visiblePieces) {
        const tpl = data.templates[p.name];
        const hull = hullBox(tpl, p.rot);
        const cx = p.origin[0] - ox + hull.center[0];
        const cy = p.origin[1] - oy + hull.center[1];
        const cz = p.origin[2] - oz + hull.center[2];
        matrix.compose(new THREE.Vector3(cx, cy, cz), quat, new THREE.Vector3(hull.size[0] * 0.98, hull.size[1] * 0.98, hull.size[2] * 0.98));
        hullMesh.setMatrixAt(hullMap.length, matrix);
        const base = new THREE.Color(p.color);
        // depth gradient: deeper branches slightly darker, root bright
        const mul = 0.7 + 0.3 * (1 - p.treeDepth / (maxDepth + 1));
        hullMesh.setColorAt(hullMap.length, base.clone().multiplyScalar(mul));
        hullMap.push(p.index);
        // edges
        addBoxEdges(edgePos, edgeCol, hull.min[0] + p.origin[0] - ox, hull.min[1] + p.origin[1] - oy, hull.min[2] + p.origin[2] - oz,
          hull.size[0] * 0.98, hull.size[1] * 0.98, hull.size[2] * 0.98, base.clone().multiplyScalar(0.85 + 0.15 * mul));
        // node cube at piece anchor
        const ns = p.name === 'third_roof' || p.name === 'second_roof' || p.name === 'base_roof' ? 1.5 : 1.15;
        matrix.compose(new THREE.Vector3(p.origin[0] - ox + 0.5, p.origin[1] - oy + 0.5, p.origin[2] - oz + 0.5), quat, new THREE.Vector3(ns, ns, ns));
        nodeMesh.setMatrixAt(nodeMap.length, matrix);
        const nc = p.family === 'ship' ? new THREE.Color(0xef9100) : p.name.includes('roof') || p.name.includes('top') ? new THREE.Color(0xbff230) : base;
        nodeMesh.setColorAt(nodeMap.length, nc);
        nodeMap.push(p.index);
      }
      hullMesh.instanceMatrix.needsUpdate = true;
      if (hullMesh.instanceColor) hullMesh.instanceColor.needsUpdate = true;
      hullMesh.renderOrder = 1;
      hullMesh.frustumCulled = false;
      group.add(hullMesh);
      nodeMesh.instanceMatrix.needsUpdate = true;
      if (nodeMesh.instanceColor) nodeMesh.instanceColor.needsUpdate = true;
      nodeMesh.frustumCulled = false;
      nodeMesh.renderOrder = 5;
      group.add(nodeMesh);
      st.pickables.push({ mesh: hullMesh, map: hullMap });
      st.pickables.push({ mesh: nodeMesh, map: nodeMap });

      const eg = new THREE.BufferGeometry();
      eg.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
      eg.setAttribute('color', new THREE.Float32BufferAttribute(edgeCol, 3));
      const em = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72 });
      const edges = new THREE.LineSegments(eg, em);
      edges.renderOrder = 2;
      group.add(edges);

      if (showChests !== false) addChestBeacons(group, city, st, ox, oy, oz, 0.8);
    }

    // Always show ship beacons in tree mode for fast orientation
    // (ship piece colour already amber; no extra mesh needed)

    // labels data
    const sel = latest.current.selection;
    for (const p of pieces) {
      const isSel = sel === p.index;
      if (!isSel) continue;
      const tpl = data.templates[p.name];
      const hull = hullBox(tpl, p.rot);
      st.labelRefs.set('sel-' + p.index, { pos: [p.origin[0] - ox + hull.center[0], p.origin[1] - oy + hull.max[1] + 1.5, p.origin[2] - oz + hull.center[2]] });
    }
    for (const c of city.chests) {
      st.labelRefs.set('chest-' + c.id, { pos: [c.pos[0] - ox + 0.5, c.pos[1] - oy + 2.8, c.pos[2] - oz + 0.5] });
    }
    for (const p of pieces) {
      if (p.name === 'ship') {
        const h = hullBox(data.templates.ship, p.rot);
        st.labelRefs.set('ship-' + p.index, { pos: [p.origin[0] - ox + h.center[0], p.origin[1] - oy + h.max[1] + 2, p.origin[2] - oz + h.center[2]] });
      }
    }
  }, [city, mode, familyFilter, showLinks, showChests, showGrid]);

  // ---------- selection highlight ----------
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    if (highlightRef.current) {
      st.scene.remove(highlightRef.current);
      disposeGroup(highlightRef.current);
      highlightRef.current = null;
    }
    if (!city || selection == null) return;
    const p = city.pieces[selection];
    if (!p) return;
    const tpl = data.templates[p.name];
    const hull = hullBox(tpl, p.rot);
    const ox = city.world.x, oy = city.world.y, oz = city.world.z;
    const g = new THREE.Group();
    const cx = p.origin[0] - ox + hull.center[0], cy = p.origin[1] - oy + hull.center[1], cz = p.origin[2] - oz + hull.center[2];
    const box = new THREE.BoxGeometry(hull.size[0] + 0.5, hull.size[1] + 0.5, hull.size[2] + 0.5);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0xbff230, depthTest: false, transparent: true, opacity: 1 }));
    edges.position.set(cx, cy, cz);
    edges.renderOrder = 20;
    g.add(edges);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x76b900, transparent: true, opacity: 0.13, depthWrite: false, depthTest: false });
    const glow = new THREE.Mesh(box, glowMat);
    glow.position.set(cx, cy, cz);
    glow.renderOrder = 19;
    g.add(glow);
    box.dispose();
    highlightRef.current = g;
    st.scene.add(g);
    // refresh selected label position
    st.labelRefs.delete('sel-' + selection);
    st.labelRefs.set('sel-' + selection, { pos: [cx, cy + hull.size[1] / 2 + 1.5, cz] });
  }, [selection, city, mode, data]);

  // ---------- imperative focus ----------
  useImperativeHandle(ref, () => ({
    focusPiece(index) {
      const st = stateRef.current;
      if (!st || !city) return;
      const p = city.pieces[index];
      if (!p) return;
      const tpl = data.templates[p.name];
      const hull = hullBox(tpl, p.rot);
      const ox = city.world.x, oy = city.world.y, oz = city.world.z;
      const center = new THREE.Vector3(p.origin[0] - ox + hull.center[0], p.origin[1] - oy + hull.center[1], p.origin[2] - oz + hull.center[2]);
      const span = Math.max(hull.size[0], hull.size[1], hull.size[2], 10);
      const dir = st.camera.position.clone().sub(st.controls.target).normalize();
      const dist = Math.max(span * 3.4, 22);
      cameraAnimRef.current = {
        start: performance.now(), duration: 650,
        fromTarget: st.controls.target.clone(), toTarget: center,
        fromPos: st.camera.position.clone(), toPos: center.clone().add(dir.multiplyScalar(dist)),
      };
    },
    topView() {
      const st = stateRef.current;
      if (!st || !city) return;
      const b = city.bounds;
      const ox = city.world.x, oy = city.world.y, oz = city.world.z;
      const center = new THREE.Vector3((b.min[0] + b.max[0]) / 2 - ox, (b.min[1] + b.max[1]) / 2 - oy, (b.min[2] + b.max[2]) / 2 - oz);
      const radius = Math.max(Math.hypot(b.max[0] - b.min[0], b.max[2] - b.min[2]) * 0.5, 12);
      const dist = radius / Math.sin((st.camera.fov * Math.PI / 180) / 2) * 0.78;
      cameraAnimRef.current = {
        start: performance.now(), duration: 650,
        fromTarget: st.controls.target.clone(), toTarget: center,
        fromPos: st.camera.position.clone(), toPos: center.clone().add(new THREE.Vector3(0.001, 1, 0.002).normalize().multiplyScalar(dist)),
      };
    },
    frontView() {
      const st = stateRef.current;
      if (!st || !city) return;
      const b = city.bounds;
      const ox = city.world.x, oy = city.world.y, oz = city.world.z;
      const center = new THREE.Vector3((b.min[0] + b.max[0]) / 2 - ox, (b.min[1] + b.max[1]) / 2 - oy, (b.min[2] + b.max[2]) / 2 - oz);
      const radius = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) * 0.55;
      const dist = radius / Math.sin((st.camera.fov * Math.PI / 180) / 2) * 0.85;
      cameraAnimRef.current = {
        start: performance.now(), duration: 650,
        fromTarget: st.controls.target.clone(), toTarget: center,
        fromPos: st.camera.position.clone(), toPos: center.clone().add(new THREE.Vector3(0.25, 0.16, 1).normalize().multiplyScalar(dist)),
      };
    },
    reset() {
      const st = stateRef.current;
      if (!st || !city) return;
      const b = city.bounds;
      const ox = city.world.x, oy = city.world.y, oz = city.world.z;
      const center = new THREE.Vector3((b.min[0] + b.max[0]) / 2 - ox, (b.min[1] + b.max[1]) / 2 - oy, (b.min[2] + b.max[2]) / 2 - oz);
      const radius = Math.max(new THREE.Vector3(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]).length() * 0.5, 12);
      const dist = radius / Math.sin((st.camera.fov * Math.PI / 180) / 2) * 0.98;
      cameraAnimRef.current = {
        start: performance.now(), duration: 600,
        fromTarget: st.controls.target.clone(), toTarget: center,
        fromPos: st.camera.position.clone(), toPos: center.clone().add(new THREE.Vector3(0.85, 0.62, 1.05).normalize().multiplyScalar(dist)),
      };
    },
  }), [city, data]);

  if (!city) return null;
  const ox = city.world.x, oy = city.world.y, oz = city.world.z;
  const sel = selection != null ? city.pieces[selection] : null;
  // label list
  const labels = [];
  for (const c of city.chests) labels.push({ id: 'chest-' + c.id, cls: 'tag-chest', text: `箱子 #${c.id + 1}` });
  for (const p of city.pieces) if (p.name === 'ship') labels.push({ id: 'ship-' + p.index, cls: 'tag-ship', text: '末地船' });
  if (sel) labels.push({ id: 'sel-' + sel.index, cls: 'tag-sel', text: `#${sel.id} ${sel.label}` });

  return (
    <div className="viewer-shell">
      <div className="viewer-canvas" ref={hostRef} />
      <div className="viewer-overlay" ref={overlayRef}>
        {labels.map(l => (
          <div
            key={l.id}
            className={`viewer-tag ${l.cls}`}
            ref={(el) => { if (el) labelEls.current.set(l.id, el); else labelEls.current.delete(l.id); }}
          >
            {l.text}
          </div>
        ))}
      </div>
    </div>
  );
});

function addChestBeacons(group, city, st, ox, oy, oz, scale = 1) {
  if (!city.chests.length) return;
  const geo = new THREE.BoxGeometry(0.9 * scale, 0.9 * scale, 0.9 * scale);
  const mat = new THREE.MeshBasicMaterial({ color: 0xef9100, transparent: true, opacity: 0.95 });
  const mesh = new THREE.InstancedMesh(geo, mat, city.chests.length);
  const m4 = new THREE.Matrix4();
  const map = [];
  const tv = new THREE.Vector3();
  city.chests.forEach((c, i) => {
    m4.makeTranslation(tv.set(c.pos[0] - ox + 0.5, c.pos[1] - oy + 1.55, c.pos[2] - oz + 0.5));
    mesh.setMatrixAt(i, m4);
    map.push(c.pieceIndex);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  group.add(mesh);
  st.pickables.push({ mesh, map });
}

function addBoxEdges(pos, col, x, y, z, sx, sy, sz, color) {
  const x0 = x, y0 = y, z0 = z, x1 = x + sx, y1 = y + sy, z1 = z + sz;
  const P = [
    [x0, y0, z0, x1, y0, z0], [x1, y0, z0, x1, y0, z1], [x1, y0, z1, x0, y0, z1], [x0, y0, z1, x0, y0, z0],
    [x0, y1, z0, x1, y1, z0], [x1, y1, z0, x1, y1, z1], [x1, y1, z1, x0, y1, z1], [x0, y1, z1, x0, y1, z0],
    [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0], [x1, y0, z1, x1, y1, z1], [x0, y0, z1, x0, y1, z1],
  ];
  for (const e of P) {
    pos.push(e[0], e[1], e[2], e[3], e[4], e[5]);
    col.push(color.r, color.g, color.b, color.r, color.g, color.b);
  }
}

/** Adds a subtle vertical "trunk" polyline from the start tower up to the highest piece anchor. */
function projectTreeSpine(city, pos, col) {
  // no-op placeholder: the actual parent→child links already encode the tree.
}

export default CityViewer;
