import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Viewport from "./components/Viewport.jsx";
import TopNav from "./components/TopNav.jsx";
import BottomBar, { formatTime } from "./components/BottomBar.jsx";
import EditPanel from "./components/EditPanel.jsx";
import TrackPanel from "./components/TrackPanel.jsx";
import CheckpointsPanel from "./components/CheckpointsPanel.jsx";
import ExportPanel from "./components/ExportPanel.jsx";
import { sampleSpline } from "./core/spline.js";
import { rasterizeTrack } from "./core/rasterize.js";
import {
  LIMITS,
  createSampleTrack,
  createBlankTrack,
  normalizeTrack,
  addAutoCheckpoint,
  removeCheckpoint
} from "./core/trackModel.js";
import { serializeProject, parseProject, downloadBlob } from "./core/project.js";
import { encodeMcstructure, sanitizeFileName } from "./core/mcstructure.js";
import { volumeToFillCommands, commandsToText } from "./core/commands.js";

const STORAGE_KEY = "linegen.project.v1";

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function loadInitialTrack() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      const t = data && data.track ? data.track : data;
      if (t && Array.isArray(t.points) && t.points.length >= 2) return normalizeTrack(t);
    }
  } catch {
    // Storage unavailable or corrupted: fall through to the sample track.
  }
  return createSampleTrack();
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand("copy");
  ta.remove();
  if (!ok) throw new Error("copy failed");
}

export default function App() {
  const [history, setHistory] = useState(() => ({
    past: [],
    present: loadInitialTrack(),
    future: []
  }));
  const track = history.present;

  const [tab, setTab] = useState("edit");
  const [selectedPoint, setSelectedPoint] = useState(null);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState(null);
  const [addMode, setAddMode] = useState(false);

  const [preview, setPreview] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(14);
  const [follow, setFollow] = useState(true);
  const [lapInfo, setLapInfo] = useState({ time: 0, lap: 1, progress: 0 });

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const apiRef = useRef(null);
  const pendingSnapshot = useRef(false);

  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  /* ----------------------------- History ----------------------------- */

  const commit = useCallback((updater) => {
    pendingSnapshot.current = false;
    setHistory((h) => {
      const next = typeof updater === "function" ? updater(h.present) : updater;
      if (!next || next === h.present) return h;
      return { past: [...h.past.slice(-49), h.present], present: next, future: [] };
    });
  }, []);

  const beginTransient = useCallback(() => {
    pendingSnapshot.current = true;
  }, []);

  const updateTransient = useCallback((updater) => {
    const takeSnapshot = pendingSnapshot.current;
    pendingSnapshot.current = false;
    setHistory((h) => {
      const next = typeof updater === "function" ? updater(h.present) : updater;
      if (!next || next === h.present) return h;
      if (takeSnapshot)
        return { past: [...h.past.slice(-49), h.present], present: next, future: [] };
      return { ...h, present: next };
    });
  }, []);

  const undo = useCallback(() => {
    pendingSnapshot.current = false;
    setHistory((h) => {
      if (h.past.length === 0) return h;
      return {
        past: h.past.slice(0, -1),
        present: h.past[h.past.length - 1],
        future: [h.present, ...h.future].slice(0, 50)
      };
    });
  }, []);

  const redo = useCallback(() => {
    pendingSnapshot.current = false;
    setHistory((h) => {
      if (h.future.length === 0) return h;
      return {
        past: [...h.past.slice(-49), h.present],
        present: h.future[0],
        future: h.future.slice(1)
      };
    });
  }, []);

  /* --------------------------- Derived data -------------------------- */

  const sampled = useMemo(
    () => sampleSpline(track.points, track.closed, track.subdivisions),
    [track.points, track.closed, track.subdivisions]
  );

  const volumeResult = useMemo(() => rasterizeTrack(track, sampled), [track, sampled]);

  const commands = useMemo(() => volumeToFillCommands(volumeResult.volume), [volumeResult]);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ track }));
      } catch {
        // Ignore quota / privacy mode errors.
      }
    }, 300);
    return () => clearTimeout(id);
  }, [track]);

  useEffect(() => {
    if (selectedPoint !== null && selectedPoint >= track.points.length) setSelectedPoint(null);
    if (selectedCheckpoint !== null && selectedCheckpoint > track.checkpoints.length)
      setSelectedCheckpoint(null);
  }, [track.points.length, track.checkpoints.length, selectedPoint, selectedCheckpoint]);

  /* --------------------------- Point editing ------------------------- */

  const handleSelectPoint = useCallback((index) => {
    setSelectedPoint(index);
    if (index !== null) setSelectedCheckpoint(null);
  }, []);

  const handleSelectCheckpoint = useCallback((gateIndex) => {
    setSelectedCheckpoint(gateIndex);
    if (gateIndex !== null) setSelectedPoint(null);
  }, []);

  const updatePoint = useCallback(
    (index, patch, transient) => {
      const apply = (cur) => {
        const p = cur.points[index];
        if (!p) return cur;
        const next = { ...p };
        if (patch.x !== undefined) next.x = clamp(Math.round(Number(patch.x)), LIMITS.x[0], LIMITS.x[1]);
        if (patch.z !== undefined) next.z = clamp(Math.round(Number(patch.z)), LIMITS.x[0], LIMITS.x[1]);
        if (patch.y !== undefined) {
          const y = Number(patch.y);
          if (Number.isFinite(y)) next.y = clamp(Math.round(y * 2) / 2, LIMITS.y[0], LIMITS.y[1]);
        }
        if (!Number.isFinite(next.x) || !Number.isFinite(next.y) || !Number.isFinite(next.z)) return cur;
        if (next.x === p.x && next.y === p.y && next.z === p.z) return cur;
        const points = cur.points.slice();
        points[index] = next;
        return { ...cur, points };
      };
      if (transient) updateTransient(apply);
      else commit(apply);
    },
    [commit, updateTransient]
  );

  const handlePointMove = useCallback(
    (index, x, z) => updatePoint(index, { x, z }, true),
    [updatePoint]
  );

  const handlePointDragEnd = useCallback(() => {
    pendingSnapshot.current = false;
  }, []);

  const handleAddPoint = useCallback(
    (x, z) => {
      const y = track.points.length > 0 ? track.points[track.points.length - 1].y : 4;
      const newIndex = track.points.length;
      const nx = clamp(Math.round(x), LIMITS.x[0], LIMITS.x[1]);
      const nz = clamp(Math.round(z), LIMITS.x[0], LIMITS.x[1]);
      commit((cur) => ({ ...cur, points: [...cur.points, { x: nx, y, z: nz }] }));
      setSelectedPoint(newIndex);
      setSelectedCheckpoint(null);
    },
    [track.points, commit]
  );

  const handleDeletePoint = useCallback(() => {
    if (selectedPoint === null) return;
    if (track.points.length <= 2) {
      showToast("赛道至少需要保留 2 个控制点");
      return;
    }
    const index = selectedPoint;
    commit((cur) => ({ ...cur, points: cur.points.filter((_, i) => i !== index) }));
    setSelectedPoint(null);
  }, [selectedPoint, track.points.length, commit, showToast]);

  const handleInsertMidpoint = useCallback(() => {
    if (selectedPoint === null) return;
    const pts = track.points;
    const n = pts.length;
    const i = selectedPoint;
    let j;
    if (i + 1 < n) j = i + 1;
    else if (track.closed && n >= 3) j = 0;
    else return;
    const a = pts[i];
    const b = pts[j];
    const np = {
      x: Math.round((a.x + b.x) / 2),
      y: Math.round(a.y + b.y) / 2,
      z: Math.round((a.z + b.z) / 2)
    };
    commit((cur) => ({ ...cur, points: [...cur.points.slice(0, i + 1), np, ...cur.points.slice(i + 1)] }));
    setSelectedPoint(i + 1);
  }, [selectedPoint, track.points, track.closed, commit]);

  /* --------------------------- Track settings ------------------------ */

  const setSetting = useCallback(
    (key, value, transient) => {
      const apply = (cur) => (cur[key] === value ? cur : { ...cur, [key]: value });
      if (transient) updateTransient(apply);
      else commit(apply);
    },
    [commit, updateTransient]
  );

  const handleLoadSample = useCallback(() => {
    commit(createSampleTrack());
    setSelectedPoint(null);
    setSelectedCheckpoint(null);
    setAddMode(false);
    showToast("已载入示例赛道");
  }, [commit, showToast]);

  const handleNewTrack = useCallback(() => {
    if (preview) {
      setPreview(false);
      setPlaying(false);
      setImmersive(false);
    }
    commit(createBlankTrack());
    setSelectedPoint(null);
    setSelectedCheckpoint(null);
    setAddMode(false);
    setTab("edit");
    showToast("已新建空白赛道");
  }, [preview, commit, showToast]);

  /* ---------------------------- Checkpoints -------------------------- */

  const handleAddCheckpoint = useCallback(() => {
    const result = addAutoCheckpoint(track);
    if (result.index < 0) {
      showToast("没有足够的空间添加更多检查点");
      return;
    }
    commit((cur) => ({ ...cur, checkpoints: result.track.checkpoints }));
    setSelectedCheckpoint(result.index + 1);
    setSelectedPoint(null);
  }, [track, commit, showToast]);

  const handleRemoveCheckpoint = useCallback(
    (index) => {
      commit((cur) => removeCheckpoint(cur, index));
      setSelectedCheckpoint((sel) => {
        if (sel === null) return null;
        const gate = index + 1;
        if (sel === gate) return null;
        if (sel > gate) return sel - 1;
        return sel;
      });
    },
    [commit]
  );

  const handleSetCheckpointT = useCallback(
    (index, value, transient) => {
      const t = clamp(Math.round(value * 1000) / 1000, 0.005, 0.995);
      const build = (cur) => {
        if (!cur.checkpoints[index] || cur.checkpoints[index].t === t) return cur;
        const checkpoints = cur.checkpoints
          .map((c, k) => (k === index ? { t } : c))
          .sort((a, b) => a.t - b.t);
        return { ...cur, checkpoints };
      };
      if (transient) updateTransient(build);
      else commit(build);

      const sorted = track.checkpoints
        .map((c, k) => (k === index ? { t } : c))
        .sort((a, b) => a.t - b.t);
      const ni = sorted.findIndex((c) => c.t === t);
      if (ni >= 0) setSelectedCheckpoint(ni + 1);
    },
    [track.checkpoints, commit, updateTransient]
  );

  /* ------------------------------ Preview ---------------------------- */

  const exitPreview = useCallback(() => {
    setPreview(false);
    setPlaying(false);
    setImmersive(false);
    setLapInfo({ time: 0, lap: 1, progress: 0 });
  }, []);

  const togglePlay = useCallback(() => {
    if (preview) {
      setPlaying((p) => !p);
    } else {
      setAddMode(false);
      setSelectedPoint(null);
      setSelectedCheckpoint(null);
      setLapInfo({ time: 0, lap: 1, progress: 0 });
      setPreview(true);
      setPlaying(true);
    }
  }, [preview]);

  const handlePlayback = useCallback((info) => {
    setLapInfo(info);
  }, []);

  const handleTab = useCallback(
    (nextTab) => {
      if (preview) exitPreview();
      setTab(nextTab);
    },
    [preview, exitPreview]
  );

  /* ------------------------------ Export ----------------------------- */

  const baseName = sanitizeFileName(track.name, "track");

  const handleExportStructure = useCallback(() => {
    try {
      const bytes = encodeMcstructure(volumeResult.volume);
      downloadBlob(
        new Blob([bytes], { type: "application/octet-stream" }),
        `${baseName}.mcstructure`
      );
      showToast("已导出 .mcstructure 结构文件");
    } catch (err) {
      showToast(err.message || "导出失败");
    }
  }, [volumeResult, baseName, showToast]);

  const handleCopyCommands = useCallback(async () => {
    if (commands.length === 0) {
      showToast("当前没有可导出的方块");
      return;
    }
    try {
      await copyText(commandsToText(commands).trimEnd());
      showToast(`已复制 ${commands.length} 条命令`);
    } catch {
      showToast("复制失败，请检查剪贴板权限");
    }
  }, [commands, showToast]);

  const handleDownloadCommands = useCallback(() => {
    if (commands.length === 0) {
      showToast("当前没有可导出的方块");
      return;
    }
    downloadBlob(
      new Blob([commandsToText(commands)], { type: "text/plain;charset=utf-8" }),
      `${baseName}_commands.txt`
    );
    showToast("已下载命令链文件");
  }, [commands, baseName, showToast]);

  const handleExportProject = useCallback(() => {
    downloadBlob(
      new Blob([serializeProject(track)], { type: "application/json;charset=utf-8" }),
      `${baseName}.linegen.json`
    );
    showToast("已导出项目文件");
  }, [track, baseName, showToast]);

  const handleImportProject = useCallback(
    async (file) => {
      try {
        const text = await file.text();
        const imported = parseProject(text);
        commit(imported);
        setSelectedPoint(null);
        setSelectedCheckpoint(null);
        setAddMode(false);
        showToast(`已导入项目：${imported.name}`);
      } catch (err) {
        showToast(err.message || "导入失败");
      }
    },
    [commit, showToast]
  );

  /* --------------------------- Keyboard ------------------------------ */

  const actionsRef = useRef({});
  actionsRef.current = {
    undo,
    redo,
    selectedPoint,
    addMode,
    preview,
    immersive,
    setSelectedPoint,
    setSelectedCheckpoint,
    setAddMode,
    exitPreview,
    setImmersive,
    togglePlay,
    handleDeletePoint
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      const el = e.target;
      const tag = (el && el.tagName) || "";
      const editing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el && el.isContentEditable);
      const a = actionsRef.current;
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === "z") {
        if (editing) return;
        e.preventDefault();
        if (e.shiftKey) a.redo();
        else a.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        if (editing) return;
        e.preventDefault();
        a.redo();
        return;
      }
      if (editing) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        if (a.selectedPoint !== null && !a.preview) {
          e.preventDefault();
          a.handleDeletePoint();
        }
        return;
      }
      if (e.key === "Escape") {
        if (a.preview) {
          if (a.immersive) a.setImmersive(false);
          else a.exitPreview();
        } else if (a.addMode) {
          a.setAddMode(false);
        } else {
          a.setSelectedPoint(null);
          a.setSelectedCheckpoint(null);
        }
        return;
      }
      if (e.key === " " && tag !== "BUTTON" && !mod) {
        e.preventDefault();
        a.togglePlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  /* ------------------------------ Render ----------------------------- */

  const callbacks = {
    onSelectPoint: handleSelectPoint,
    onSelectCheckpoint: handleSelectCheckpoint,
    onPointDragStart: beginTransient,
    onPointMove: handlePointMove,
    onPointDragEnd: handlePointDragEnd,
    onAddPoint: handleAddPoint,
    onPlayback: handlePlayback
  };

  const stats = volumeResult.stats;

  return (
    <div className={`app ${preview && immersive ? "is-immersive" : ""}`}>
      <Viewport
        track={track}
        sampled={sampled}
        volumeResult={volumeResult}
        selectedPoint={selectedPoint}
        selectedCheckpoint={selectedCheckpoint}
        addMode={addMode && !preview}
        preview={preview}
        playing={playing}
        speed={speed}
        follow={follow}
        apiRef={apiRef}
        callbacks={callbacks}
      />

      <TopNav
        tab={tab}
        onTab={handleTab}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={undo}
        onRedo={redo}
        onResetView={() => apiRef.current?.resetCamera()}
        onNew={handleNewTrack}
        preview={preview}
        immersive={immersive}
        onToggleImmersive={() => setImmersive((v) => !v)}
        onExitPreview={exitPreview}
      />

      {preview ? (
        <header className="hero">
          <h1 className="hero__title">{track.name}</h1>
          <p className="hero__subtitle">
            冰船赛道 · 第 {lapInfo.lap} 圈 · 全长 {Math.round(stats.length)} 格
          </p>
          <p className="hero__promo">圈速 {formatTime(lapInfo.time)}</p>
        </header>
      ) : null}

      {!preview && tab === "edit" ? (
        <EditPanel
          track={track}
          selectedPoint={selectedPoint}
          addMode={addMode}
          onSetAddMode={setAddMode}
          onSelectPoint={handleSelectPoint}
          onUpdatePoint={updatePoint}
          onBeginTransient={beginTransient}
          onDeletePoint={handleDeletePoint}
          onInsertMidpoint={handleInsertMidpoint}
        />
      ) : null}

      {!preview && tab === "track" ? (
        <TrackPanel
          track={track}
          onSetting={setSetting}
          onBeginTransient={beginTransient}
          onLoadSample={handleLoadSample}
          onNewTrack={handleNewTrack}
        />
      ) : null}

      {!preview && tab === "checkpoints" ? (
        <CheckpointsPanel
          track={track}
          length={sampled.length}
          selectedCheckpoint={selectedCheckpoint}
          onSelectCheckpoint={handleSelectCheckpoint}
          onAddCheckpoint={handleAddCheckpoint}
          onRemoveCheckpoint={handleRemoveCheckpoint}
          onSetCheckpointT={handleSetCheckpointT}
          onBeginTransient={beginTransient}
        />
      ) : null}

      {!preview && tab === "export" ? (
        <ExportPanel
          track={track}
          stats={stats}
          commandCount={commands.length}
          onExportStructure={handleExportStructure}
          onCopyCommands={handleCopyCommands}
          onDownloadCommands={handleDownloadCommands}
          onExportProject={handleExportProject}
          onImportProject={handleImportProject}
          onLoadSample={handleLoadSample}
        />
      ) : null}

      <BottomBar
        preview={preview}
        playing={playing}
        lapTime={preview ? lapInfo.time : 0}
        speed={speed}
        onSpeedChange={setSpeed}
        onTogglePlay={togglePlay}
        follow={follow}
        onToggleFollow={() => setFollow((v) => !v)}
        onExitPreview={exitPreview}
        stats={stats}
        onCopyCommands={handleCopyCommands}
        onExportStructure={handleExportStructure}
      />

      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
