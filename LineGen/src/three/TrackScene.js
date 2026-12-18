/**
 * Three.js studio scene for the ice boat track editor.
 *
 * The React layer owns the track data and passes derived products (sampled
 * spline, block volume, selection state) through sync(). Pointer interactions
 * on handles / gates / ground are reported back through callbacks.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { frameAtDistance } from "../core/spline.js";
import { blockInfo } from "../core/blocks.js";
import { PALETTE, FONT_STACK } from "./palette.js";
import { getBlockTexture } from "./textures.js";

const CLICK_TOLERANCE = 4;

function makeLabelSprite(text, blue) {
  const long = String(text).length > 1;
  const w = long ? 192 : 128;
  const h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const pad = 8;
  const r = 12;
  const x0 = pad;
  const y0 = 10;
  const x1 = w - pad;
  const y1 = h - 10;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.lineTo(x1 - r, y0);
  ctx.quadraticCurveTo(x1, y0, x1, y0 + r);
  ctx.lineTo(x1, y1 - r);
  ctx.quadraticCurveTo(x1, y1, x1 - r, y1);
  ctx.lineTo(x0 + r, y1);
  ctx.quadraticCurveTo(x0, y1, x0, y1 - r);
  ctx.lineTo(x0, y0 + r);
  ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  ctx.closePath();
  ctx.fillStyle = blue ? "#3e6ae1" : "#171a20";
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = `500 26px ${FONT_STACK}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(text), w / 2, h / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set((w / 64) * 0.78, (h / 64) * 0.78, 1);
  sprite.renderOrder = 20;
  return { sprite, material: mat, texture: tex };
}

function addBox(group, material, sx, sy, sz, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function createBoat() {
  const group = new THREE.Group();
  group.rotation.order = "YXZ";

  const oak = new THREE.MeshStandardMaterial({ color: 0xb0824c, roughness: 0.72, metalness: 0 });
  const oakDark = new THREE.MeshStandardMaterial({ color: 0x8a6238, roughness: 0.8, metalness: 0 });
  const trim = new THREE.MeshStandardMaterial({ color: PALETTE.blue, roughness: 0.35, metalness: 0.1 });

  // Hull: blocky Minecraft boat facing +Z.
  addBox(group, oak, 1.15, 0.22, 2.3, 0, 0.16, 0);
  addBox(group, oak, 0.16, 0.42, 2.35, 0.58, 0.42, -0.02);
  addBox(group, oak, 0.16, 0.42, 2.35, -0.58, 0.42, -0.02);
  addBox(group, oak, 1.16, 0.42, 0.16, 0, 0.42, 1.1);
  addBox(group, oak, 1.16, 0.42, 0.16, 0, 0.42, -1.1);
  addBox(group, oak, 0.72, 0.3, 0.32, 0, 0.3, 1.32);
  addBox(group, oakDark, 1.0, 0.06, 2.0, 0, 0.29, 0);
  addBox(group, oakDark, 1.08, 0.1, 0.3, 0, 0.55, 0.58);
  addBox(group, oakDark, 1.08, 0.1, 0.3, 0, 0.55, -0.58);
  addBox(group, trim, 0.035, 0.1, 1.7, 0.675, 0.45, -0.05);
  addBox(group, trim, 0.035, 0.1, 1.7, -0.675, 0.45, -0.05);

  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}

export class TrackScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.domElement = this.renderer.domElement;
    this.domElement.style.display = "block";
    this.domElement.style.width = "100%";
    this.domElement.style.height = "100%";
    this.domElement.style.touchAction = "none";
    container.appendChild(this.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.ash);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 3000);
    this._resize();

    // Studio reflections.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();

    this.hemi = new THREE.HemisphereLight(0xffffff, 0xd9dde3, 1.15);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffffff, 2.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.fill = new THREE.DirectionalLight(0xffffff, 0.5);
    this.fill.position.set(-40, 30, -30);
    this.scene.add(this.fill);

    // Groups.
    this.worldGroup = new THREE.Group();
    this.blocksGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.gatesGroup = new THREE.Group();
    this.scene.add(this.worldGroup, this.blocksGroup, this.overlayGroup, this.gatesGroup);

    // Floor & grid (rebuilt when bounds change).
    this.floorMat = new THREE.MeshStandardMaterial({ color: PALETTE.ash, roughness: 0.95, metalness: 0 });
    this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);
    this.grid = null;
    this._worldKey = "";

    // Shared block resources.
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.materials = new Map();

    // Handle resources.
    this.handleGeo = new THREE.SphereGeometry(0.52, 20, 14);
    this.hitGeo = new THREE.SphereGeometry(1.15, 8, 6);
    this.handleMat = new THREE.MeshStandardMaterial({ color: PALETTE.white, roughness: 0.25, metalness: 0.05 });
    this.handleSelectedMat = new THREE.MeshStandardMaterial({
      color: PALETTE.blue,
      roughness: 0.3,
      metalness: 0.05,
      emissive: new THREE.Color(PALETTE.blue),
      emissiveIntensity: 0.3
    });
    this.hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.planeGeo = new THREE.PlaneGeometry(1, 1);

    // Ghost marker for add mode.
    this.ghost = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.07, 8, 32),
      new THREE.MeshBasicMaterial({ color: PALETTE.blue, transparent: true, opacity: 0.9, depthWrite: false })
    );
    this.ghost.rotation.x = -Math.PI / 2;
    this.ghost.visible = false;
    this.ghost.renderOrder = 5;
    this.scene.add(this.ghost);

    // Boat preview.
    this.boat = createBoat();
    this.boat.visible = false;
    this.scene.add(this.boat);

    // Controls.
    this.controls = new OrbitControls(this.camera, this.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 900;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.screenSpacePanning = false;
    this._needsRender = true;
    this.controls.addEventListener("change", () => {
      this._needsRender = true;
    });

    // Interaction state.
    this.raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._planeHit = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this.drag = null;
    this._downInfo = null;
    this._lastDragCell = null;

    // Scene state (set from React via sync()).
    this.track = null;
    this.points = [];
    this.sampled = null;
    this.volumeResult = null;
    this.selectedPoint = undefined;
    this.selectedCheckpoint = undefined;
    this.addMode = false;
    this.preview = false;
    this.playing = false;
    this.speed = 14;
    this.follow = true;

    // Overlay resources.
    this._overlayDisposables = [];
    this.handles = [];
    this.hitHandles = [];
    this.gatePickables = [];
    this._gateResources = [];
    this._gateLabels = [];
    this._hasFitted = false;
    this._center = new THREE.Vector3(0, 4, 0);
    this._radius = 30;
    this._savedCam = null;

    // Playback state.
    this.distance = 0;
    this.lap = 1;
    this.lapTime = 0;
    this._clock = 0;
    this._bank = 0;
    this._lastEmit = 0;

    // Events.
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);
    this._tick = this._tick.bind(this);

    // Capture on the container so handles / add clicks can pre-empt OrbitControls.
    this.container.addEventListener("pointerdown", this._onPointerDown, true);
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
    window.addEventListener("pointercancel", this._onPointerUp);
    this.domElement.addEventListener("pointerleave", this._onPointerLeave);

    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(container);

    this._lastTime = performance.now();
    this._raf = requestAnimationFrame(this._tick);
  }

  /* ------------------------------------------------------------------ */
  /* Public API                                                          */
  /* ------------------------------------------------------------------ */

  sync(state) {
    const {
      track,
      sampled,
      volumeResult,
      selectedPoint,
      selectedCheckpoint,
      addMode,
      preview,
      playing,
      speed,
      follow
    } = state;

    const trackChanged = this.track !== track;
    const sampledChanged = this.sampled !== sampled;
    const volumeChanged = this.volumeResult !== volumeResult;
    const checkpointChanged = this.selectedCheckpoint !== selectedCheckpoint;

    this.addMode = Boolean(addMode);
    this.playing = Boolean(playing);
    this.speed = Math.max(1, Number(speed) || 14);
    this.follow = follow !== false;

    if (volumeChanged) {
      this.volumeResult = volumeResult;
      this._rebuildBlocks(volumeResult.volume);
      this._updateWorld(volumeResult.stats);
    }

    if (trackChanged || sampledChanged) {
      this.track = track;
      this.points = track ? track.points : [];
      this.sampled = sampled;
      this._rebuildOverlays();
      this._applyHandleSelection();
    }

    if (selectedPoint !== this.selectedPoint) {
      this.selectedPoint = selectedPoint;
      this._applyHandleSelection();
    }

    if (trackChanged || sampledChanged || checkpointChanged) {
      this.selectedCheckpoint = selectedCheckpoint;
      this._rebuildGates();
    }

    if (preview && !this.preview) {
      this.preview = true;
      this._enterPreview();
    } else if (!preview && this.preview) {
      this.preview = false;
      this._exitPreview();
    } else if (preview) {
      this.preview = true;
    }

    this.controls.enabled = !this.drag && (!this.preview || !this.follow);
    this.overlayGroup.visible = !this.preview;
    if (!this.addMode || this.preview) this.ghost.visible = false;
    if (!this.preview) {
      this.domElement.style.cursor = this.addMode ? "crosshair" : "default";
    }
    this._needsRender = true;
  }

  resetCamera() {
    this._fitCamera(this._center, this._radius);
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this._resizeObserver.disconnect();
    this.container.removeEventListener("pointerdown", this._onPointerDown, true);
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    window.removeEventListener("pointercancel", this._onPointerUp);
    this.domElement.removeEventListener("pointerleave", this._onPointerLeave);
    this.controls.dispose();

    this._clearBlocks();
    this._clearOverlays();
    this._clearGates();
    if (this.grid) {
      this.scene.remove(this.grid);
      this.grid.geometry.dispose();
      this.grid.material.dispose();
    }
    this.scene.remove(this.floorMesh);
    this.floorMesh.geometry.dispose();
    this.floorMat.dispose();
    this.boxGeo.dispose();
    this.handleGeo.dispose();
    this.hitGeo.dispose();
    this.planeGeo.dispose();
    this.hitMat.dispose();
    this.handleMat.dispose();
    this.handleSelectedMat.dispose();
    this.scene.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.dispose();
      if (o.isMesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m && m !== this.hitMat && m !== this.handleMat && m !== this.handleSelectedMat && m !== this.floorMat)
            m.dispose();
        }
      }
    });
    for (const mat of this.materials.values()) mat.dispose();
    this.materials.clear();
    if (this.envRT) this.envRT.dispose();
    this.renderer.dispose();
    if (this.domElement.parentNode === this.container)
      this.container.removeChild(this.domElement);
  }

  /* ------------------------------------------------------------------ */
  /* Scene building                                                      */
  /* ------------------------------------------------------------------ */

  _getMaterial(blockId) {
    let mat = this.materials.get(blockId);
    if (mat) return mat;
    const info = blockInfo(blockId);
    const tex = getBlockTexture(blockId);
    mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: info.roughness,
      metalness: info.metalness,
      emissive: info.emissive ? new THREE.Color(info.color) : new THREE.Color(0x000000),
      emissiveIntensity: info.emissive || 0,
      emissiveMap: info.emissive ? tex : null
    });
    this.materials.set(blockId, mat);
    return mat;
  }

  _clearBlocks() {
    for (const child of [...this.blocksGroup.children]) {
      this.blocksGroup.remove(child);
      if (child.isInstancedMesh) {
        child.dispose();
      }
    }
  }

  _rebuildBlocks(volume) {
    this._clearBlocks();
    if (!volume || volume.count === 0) return;

    const groups = new Map();
    volume.forEach((pos, block) => {
      let arr = groups.get(block);
      if (!arr) {
        arr = [];
        groups.set(block, arr);
      }
      arr.push(pos);
    });

    const matrix = new THREE.Matrix4();
    for (const [block, positions] of groups) {
      const mesh = new THREE.InstancedMesh(this.boxGeo, this._getMaterial(block), positions.length);
      for (let i = 0; i < positions.length; i++) {
        const p = positions[i];
        matrix.makeTranslation(p.x + 0.5, p.y + 0.5, p.z + 0.5);
        mesh.setMatrixAt(i, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.blocksGroup.add(mesh);
    }
  }

  _updateWorld(stats) {
    const empty = !stats || stats.blockCount === 0;
    const center = empty
      ? { x: 0, y: 4, z: 0 }
      : {
          x: (stats.min.x + stats.max.x + 1) / 2,
          y: (stats.min.y + stats.max.y + 1) / 2,
          z: (stats.min.z + stats.max.z + 1) / 2
        };
    const radius = empty ? 24 : Math.max(Math.hypot(stats.size.x, stats.size.z) / 2, 8);

    this._center.set(center.x, center.y, center.z);
    this._radius = radius;

    const key = `${center.x.toFixed(1)},${center.y.toFixed(1)},${center.z.toFixed(1)},${radius.toFixed(1)}`;
    if (this._worldKey !== key) {
      this._worldKey = key;
      const span = Math.max(stats.size.x, stats.size.z, 24);
      const floorSize = Math.max(320, span * 4.5);
      const floorY = empty ? -0.02 : Math.min(0, stats.min.y) - 0.02;

      this.floorMesh.position.set(center.x, floorY, center.z);
      this.floorMesh.scale.set(floorSize, floorSize, 1);

      if (this.grid) {
        this.scene.remove(this.grid);
        this.grid.geometry.dispose();
        this.grid.material.dispose();
      }
      const gridSize = Math.ceil((span * 1.9) / 8) * 8;
      const divisions = Math.max(4, Math.round(gridSize / 4));
      this.grid = new THREE.GridHelper(gridSize, divisions, 0xdedfe1, 0xe9e9eb);
      this.grid.position.set(center.x, floorY + 0.012, center.z);
      this.grid.material.transparent = true;
      this.grid.material.opacity = 0.85;
      this.grid.material.depthWrite = false;
      this.scene.add(this.grid);

      // Light rig follows the bounds.
      const r = Math.max(radius, 16);
      this.sun.position.set(center.x + r * 1.1, center.y + r * 2.1, center.z + r * 0.9);
      this.sun.target.position.set(center.x, center.y, center.z);
      this.sun.target.updateMatrixWorld();
      const cam = this.sun.shadow.camera;
      const ext = r * 1.2 + 10;
      cam.left = -ext;
      cam.right = ext;
      cam.top = ext;
      cam.bottom = -ext;
      cam.near = 1;
      cam.far = r * 8 + 120;
      cam.updateProjectionMatrix();
      this.fill.position.set(center.x - r * 1.4, center.y + r * 1.2, center.z - r * 1.2);

      if (!this._hasFitted && !empty) {
        this._hasFitted = true;
        this._fitCamera(this._center, this._radius);
      }
    }
  }

  _fitCamera(center, radius) {
    const dist = Math.max(radius * 2.15, 24);
    const dir = new THREE.Vector3(0.72, 0.68, 1.0).normalize();
    this.camera.position.copy(center).addScaledVector(dir, dist);
    this.camera.near = Math.max(0.2, dist / 500);
    this.camera.far = dist * 12 + 500;
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(center);
    this.controls.update();
  }

  _clearOverlays() {
    for (const d of this._overlayDisposables) {
      if (d && typeof d.dispose === "function") d.dispose();
    }
    this._overlayDisposables = [];
    for (const child of [...this.overlayGroup.children]) this.overlayGroup.remove(child);
    this.handles = [];
    this.hitHandles = [];
  }

  _rebuildOverlays() {
    this._clearOverlays();
    const sampled = this.sampled;
    const points = this.points || [];
    if (!sampled || sampled.samples.length === 0 || points.length === 0) return;

    const samples = sampled.samples;
    const n = samples.length;

    // Centerline ribbon.
    if (n >= 2) {
      const halfW = 0.13;
      const count = sampled.closed ? n + 1 : n;
      const positions = new Float32Array(count * 2 * 3);
      const indices = [];
      for (let k = 0; k < count; k++) {
        const p = samples[k % n];
        const o = k * 6;
        positions[o] = p.x + p.nx * halfW;
        positions[o + 1] = p.y + 0.06;
        positions[o + 2] = p.z + p.nz * halfW;
        positions[o + 3] = p.x - p.nx * halfW;
        positions[o + 4] = p.y + 0.06;
        positions[o + 5] = p.z - p.nz * halfW;
      }
      for (let k = 0; k < count - 1; k++) {
        const a = k * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setIndex(indices);
      const mat = new THREE.MeshBasicMaterial({
        color: PALETTE.blue,
        side: THREE.DoubleSide,
        depthWrite: false,
        transparent: true,
        opacity: 0.95
      });
      const ribbon = new THREE.Mesh(geo, mat);
      ribbon.renderOrder = 3;
      this.overlayGroup.add(ribbon);
      this._overlayDisposables.push(geo, mat);
    }

    // Control polygon (dashed).
    {
      const pts = [];
      for (const p of points) pts.push(p.x + 0.5, p.y + 0.07, p.z + 0.5);
      if (sampled.closed && points.length >= 3)
        pts.push(points[0].x + 0.5, points[0].y + 0.07, points[0].z + 0.5);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const mat = new THREE.LineDashedMaterial({
        color: PALETTE.pewter,
        dashSize: 0.9,
        gapSize: 0.7,
        transparent: true,
        opacity: 0.75,
        depthWrite: false
      });
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      line.renderOrder = 2;
      this.overlayGroup.add(line);
      this._overlayDisposables.push(geo, mat);
    }

    // Control point handles + larger invisible hit spheres.
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const x = p.x + 0.5;
      const y = p.y + 0.45;
      const z = p.z + 0.5;

      const handle = new THREE.Mesh(this.handleGeo, this.handleMat);
      handle.position.set(x, y, z);
      handle.renderOrder = 4;
      this.overlayGroup.add(handle);
      this.handles.push(handle);

      const hit = new THREE.Mesh(this.hitGeo, this.hitMat);
      hit.position.set(x, y, z);
      hit.userData.index = i;
      this.overlayGroup.add(hit);
      this.hitHandles.push(hit);
    }
  }

  _applyHandleSelection() {
    for (let i = 0; i < this.handles.length; i++)
      this.handles[i].material = i === this.selectedPoint ? this.handleSelectedMat : this.handleMat;
  }

  _clearGates() {
    for (const r of this._gateResources) {
      if (r && typeof r.dispose === "function") r.dispose();
    }
    this._gateResources = [];
    for (const child of [...this.gatesGroup.children]) this.gatesGroup.remove(child);
    this.gatePickables = [];
    this._gateLabels = [];
  }

  _rebuildGates() {
    this._clearGates();
    if (!this.sampled || !this.sampled.samples.length || !this.track) return;
    const sampled = this.sampled;
    const track = this.track;
    const length = sampled.length;
    const width = Math.max(1, Number(track.width) || 7);
    const hasKerb = Boolean(track.kerb && track.kerb !== "none" && Number(track.kerbWidth) > 0);
    const kerbWidth = hasKerb ? Math.max(0, Number(track.kerbWidth) || 0) : 0;
    const postLat = width / 2 + kerbWidth + 0.35;
    const height = 3.3;

    const defs = [{ t: 0, label: "起点", index: 0, start: true }];
    const cps = Array.isArray(track.checkpoints) ? track.checkpoints : [];
    for (let i = 0; i < cps.length; i++)
      defs.push({ t: cps[i].t, label: String(i + 1), index: i + 1, start: false });

    for (const def of defs) {
      const frame = frameAtDistance(sampled, def.t * length);
      if (!frame) continue;
      const blue = def.start || this.selectedCheckpoint === def.index;
      const color = blue ? PALETTE.blue : PALETTE.carbon;

      const group = new THREE.Group();
      group.position.set(frame.x, frame.y, frame.z);
      group.rotation.y = Math.atan2(-frame.nz, frame.nx);

      const barMat = new THREE.MeshBasicMaterial({ color });
      this._gateResources.push(barMat);

      const postGeo = this.boxGeo;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, barMat);
        post.position.set(side * postLat, height / 2, 0);
        post.scale.set(0.15, height, 0.15);
        post.userData.gateIndex = def.index;
        group.add(post);
        this.gatePickables.push(post);
      }
      const bar = new THREE.Mesh(postGeo, barMat);
      bar.position.set(0, height, 0);
      bar.scale.set(postLat * 2 + 0.15, 0.15, 0.15);
      bar.userData.gateIndex = def.index;
      group.add(bar);
      this.gatePickables.push(bar);

      const planeMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: blue ? 0.13 : 0.06,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      this._gateResources.push(planeMat);
      const gatePlane = new THREE.Mesh(this.planeGeo, planeMat);
      gatePlane.position.set(0, height / 2, 0);
      gatePlane.scale.set(postLat * 2, height, 1);
      gatePlane.userData.gateIndex = def.index;
      gatePlane.renderOrder = 1;
      group.add(gatePlane);
      this.gatePickables.push(gatePlane);

      const label = makeLabelSprite(def.label, blue);
      label.sprite.position.set(0, height + 0.95, 0);
      label.sprite.visible = !this.preview;
      group.add(label.sprite);
      this._gateLabels.push(label.sprite);
      this._gateResources.push(label.material, label.texture);

      this.gatesGroup.add(group);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Preview playback                                                    */
  /* ------------------------------------------------------------------ */

  _enterPreview() {
    this._needsRender = true;
    this._savedCam = {
      pos: this.camera.position.clone(),
      target: this.controls.target.clone(),
      near: this.camera.near,
      far: this.camera.far
    };
    this.distance = 0;
    this.lap = 1;
    this.lapTime = 0;
    this._bank = 0;
    this._clock = 0;
    this.boat.visible = true;
    for (const label of this._gateLabels) label.visible = false;
    this.controls.enabled = !this.follow;
    this._updateBoat(0, true);
    if (this.follow && this.sampled && this.sampled.samples.length)
      this._updateFollowCamera(0, true);
    this._emitPlayback(performance.now(), true);
  }

  _exitPreview() {
    this._needsRender = true;
    if (this._savedCam) {
      this.camera.position.copy(this._savedCam.pos);
      this.controls.target.copy(this._savedCam.target);
      this.camera.near = this._savedCam.near;
      this.camera.far = this._savedCam.far;
      this.camera.updateProjectionMatrix();
      this._savedCam = null;
    }
    this.controls.enabled = true;
    this.controls.update();
    for (const label of this._gateLabels) label.visible = true;
    this.boat.visible = false;
    this.distance = 0;
    this.lap = 1;
    this.lapTime = 0;
    this._bank = 0;
  }

  _updateBoat(dt, snap = false) {
    if (!this.sampled || this.sampled.samples.length === 0) {
      this.boat.visible = false;
      return;
    }
    const frame = frameAtDistance(this.sampled, this.distance);
    if (!frame) {
      this.boat.visible = false;
      return;
    }

    let bankTarget = 0;
    if (this.sampled.length > 0) {
      const a = frameAtDistance(this.sampled, this.distance - 1.6);
      const b = frameAtDistance(this.sampled, this.distance + 1.6);
      if (a && b) {
        const cross = a.tx * b.tz - a.tz * b.tx;
        const dot = a.tx * b.tx + a.tz * b.tz;
        bankTarget = THREE.MathUtils.clamp(-Math.atan2(cross, dot) * 0.85, -0.32, 0.32);
      }
    }
    const k = snap ? 1 : 1 - Math.exp(-dt * 6);
    this._bank += (bankTarget - this._bank) * k;

    const bob = this.playing ? Math.sin(this._clock * 2.6) * 0.025 : 0;
    this.boat.position.set(frame.x, frame.y + 0.02 + bob, frame.z);
    this.boat.rotation.set(0, Math.atan2(frame.tx, frame.tz), this._bank);
  }

  _updateFollowCamera(dt, snap = false) {
    if (!this.sampled || this.sampled.samples.length === 0) return;
    const frame = frameAtDistance(this.sampled, this.distance);
    if (!frame) return;
    const h = Math.hypot(frame.tx, frame.tz) || 1;
    const fx = frame.tx / h;
    const fz = frame.tz / h;

    const desiredX = frame.x - fx * 12;
    const desiredY = frame.y + 4.6;
    const desiredZ = frame.z - fz * 12;
    const lookX = frame.x + fx * 5.5;
    const lookY = frame.y + 1.0;
    const lookZ = frame.z + fz * 5.5;

    if (snap) {
      this.camera.position.set(desiredX, desiredY, desiredZ);
      this._lookTarget.set(lookX, lookY, lookZ);
    } else {
      const k = 1 - Math.exp(-dt * 4.2);
      this.camera.position.x += (desiredX - this.camera.position.x) * k;
      this.camera.position.y += (desiredY - this.camera.position.y) * k;
      this.camera.position.z += (desiredZ - this.camera.position.z) * k;
      this._lookTarget.x += (lookX - this._lookTarget.x) * k;
      this._lookTarget.y += (lookY - this._lookTarget.y) * k;
      this._lookTarget.z += (lookZ - this._lookTarget.z) * k;
    }
    this.camera.lookAt(this._lookTarget);
    this._needsRender = true;
  }

  _emitPlayback(now, force = false) {
    if (!force && now - this._lastEmit < 100) return;
    this._lastEmit = now;
    const L = this.sampled ? this.sampled.length : 0;
    this.callbacks.onPlayback?.({
      time: this.lapTime,
      lap: this.lap,
      progress: L > 0 ? this.distance / L : 0
    });
  }

  _tick(now) {
    this._raf = requestAnimationFrame(this._tick);
    const dt = Math.min(Math.max((now - this._lastTime) / 1000, 0), 0.05);
    this._lastTime = now;

    if (this.preview) {
      this._clock += dt;
      if (this.playing && this.sampled && this.sampled.length > 0) {
        this.distance += this.speed * dt;
        this.lapTime += dt;
        if (this.distance >= this.sampled.length) {
          this.distance -= this.sampled.length;
          this.lap += 1;
          this.lapTime = 0;
          this._emitPlayback(now, true);
        } else {
          this._emitPlayback(now);
        }
        this._updateBoat(dt);
        this._needsRender = true;
      }
      if (this.follow && this.controls.enabled === false)
        this._updateFollowCamera(dt);
    }

    if (this.controls.enabled) this.controls.update();
    if (this._needsRender) {
      this._needsRender = false;
      this.renderer.render(this.scene, this.camera);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Pointer interaction                                                 */
  /* ------------------------------------------------------------------ */

  _resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._needsRender = true;
  }

  _setPointer(event) {
    const rect = this.domElement.getBoundingClientRect();
    this._pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this._pointer, this.camera);
  }

  _pick(event) {
    this._setPointer(event);
    const handleHits = this.raycaster.intersectObjects(this.hitHandles, false);
    if (handleHits.length > 0)
      return { type: "handle", index: handleHits[0].object.userData.index };
    const gateHits = this.raycaster.intersectObjects(this.gatePickables, false);
    if (gateHits.length > 0)
      return { type: "gate", index: gateHits[0].object.userData.gateIndex };
    return null;
  }

  _raycastPlane(event, plane) {
    this._setPointer(event);
    const hit = this.raycaster.ray.intersectPlane(plane, this._planeHit);
    return hit ? { x: hit.x, y: hit.y, z: hit.z } : null;
  }

  _groundCell(event) {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = this._raycastPlane(event, plane);
    if (!hit || !Number.isFinite(hit.x) || !Number.isFinite(hit.z)) return null;
    if (Math.abs(hit.x) > 2000 || Math.abs(hit.z) > 2000) return null;
    return { x: Math.floor(hit.x), z: Math.floor(hit.z) };
  }

  _onPointerDown(event) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    if (this.preview || this.drag) return;

    const pick = this._pick(event);

    if (pick && pick.type === "handle") {
      const pt = this.points[pick.index];
      if (!pt) return;
      event.stopPropagation();
      event.preventDefault();

      this.controls.enabled = false;
      this._dragPlane.set(new THREE.Vector3(0, 1, 0), -pt.y);
      const hit = this._raycastPlane(event, this._dragPlane);
      this.drag = {
        index: pick.index,
        offsetX: hit ? pt.x - hit.x : 0,
        offsetZ: hit ? pt.z - hit.z : 0
      };
      this._lastDragCell = { x: pt.x, z: pt.z };
      this.domElement.style.cursor = "grabbing";
      this.ghost.visible = false;
      this.callbacks.onSelectPoint?.(pick.index);
      this.callbacks.onPointDragStart?.(pick.index);
      return;
    }

    if (this.addMode && !pick) {
      const cell = this._groundCell(event);
      if (cell) {
        event.stopPropagation();
        event.preventDefault();
        this.callbacks.onAddPoint?.(cell.x, cell.z);
        return;
      }
    }

    this._downInfo = {
      x: event.clientX,
      y: event.clientY,
      gate: pick && pick.type === "gate" ? pick.index : null
    };
  }

  _onPointerMove(event) {
    if (this.drag) {
      const hit = this._raycastPlane(event, this._dragPlane);
      if (!hit) return;
      const nx = Math.round(hit.x + this.drag.offsetX);
      const nz = Math.round(hit.z + this.drag.offsetZ);
      const last = this._lastDragCell;
      if (last && (nx !== last.x || nz !== last.z)) {
        last.x = nx;
        last.z = nz;
        this.callbacks.onPointMove?.(this.drag.index, nx, nz);
      }
      return;
    }

    if (this.preview) return;

    const hideGhost = () => {
      if (this.ghost.visible) {
        this.ghost.visible = false;
        this._needsRender = true;
      }
    };

    const pick = this._pick(event);
    if (pick && pick.type === "handle") {
      this.domElement.style.cursor = "grab";
      hideGhost();
      return;
    }
    if (pick && pick.type === "gate") {
      this.domElement.style.cursor = "pointer";
      hideGhost();
      return;
    }
    if (this.addMode) {
      this.domElement.style.cursor = "crosshair";
      const cell = this._groundCell(event);
      if (cell) {
        const gx = cell.x + 0.5;
        const gz = cell.z + 0.5;
        if (!this.ghost.visible || this.ghost.position.x !== gx || this.ghost.position.z !== gz) {
          this.ghost.visible = true;
          this.ghost.position.set(gx, 0.12, gz);
          this._needsRender = true;
        }
      } else {
        hideGhost();
      }
    } else {
      this.domElement.style.cursor = "default";
      hideGhost();
    }
  }

  _onPointerUp(event) {
    if (this.drag) {
      const drag = this.drag;
      this.drag = null;
      this.controls.enabled = !this.preview || !this.follow;
      this.overlayGroup.visible = !this.preview;
      this.domElement.style.cursor = this.addMode ? "crosshair" : "default";
      this.callbacks.onPointDragEnd?.(drag.index);
      return;
    }

    const info = this._downInfo;
    this._downInfo = null;
    if (!info || this.preview || event.type === "pointercancel") return;
    if (Math.hypot(event.clientX - info.x, event.clientY - info.y) > CLICK_TOLERANCE) return;

    if (info.gate !== null) {
      this.callbacks.onSelectPoint?.(null);
      this.callbacks.onSelectCheckpoint?.(info.gate);
      return;
    }
    if (!this.addMode) {
      const pick = this._pick(event);
      if (!pick) {
        this.callbacks.onSelectPoint?.(null);
        this.callbacks.onSelectCheckpoint?.(null);
      }
    }
  }

  _onPointerLeave() {
    if (this.ghost.visible) {
      this.ghost.visible = false;
      this._needsRender = true;
    }
  }
}
