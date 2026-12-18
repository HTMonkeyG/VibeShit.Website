import { useEffect, useRef } from "react";
import { TrackScene } from "../three/TrackScene.js";

export default function Viewport({
  track,
  sampled,
  volumeResult,
  selectedPoint,
  selectedCheckpoint,
  addMode,
  preview,
  playing,
  speed,
  follow,
  apiRef,
  callbacks
}) {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  useEffect(() => {
    const scene = new TrackScene(containerRef.current, {
      onSelectPoint: (i) => callbacksRef.current.onSelectPoint?.(i),
      onSelectCheckpoint: (i) => callbacksRef.current.onSelectCheckpoint?.(i),
      onPointDragStart: (i) => callbacksRef.current.onPointDragStart?.(i),
      onPointMove: (i, x, z) => callbacksRef.current.onPointMove?.(i, x, z),
      onPointDragEnd: (i) => callbacksRef.current.onPointDragEnd?.(i),
      onAddPoint: (x, z) => callbacksRef.current.onAddPoint?.(x, z),
      onPlayback: (info) => callbacksRef.current.onPlayback?.(info)
    });
    sceneRef.current = scene;
    if (apiRef) apiRef.current = { resetCamera: () => scene.resetCamera() };
    return () => {
      sceneRef.current = null;
      if (apiRef) apiRef.current = null;
      scene.dispose();
    };
  }, [apiRef]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.sync({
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
    });
  }, [track, sampled, volumeResult, selectedPoint, selectedCheckpoint, addMode, preview, playing, speed, follow]);

  return <div ref={containerRef} className="viewport" aria-label="赛道三维视图" />;
}
