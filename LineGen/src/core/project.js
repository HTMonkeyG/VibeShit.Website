/**
 * Project JSON (de)serialization.
 */

import { normalizeTrack } from "./trackModel.js";

export const PROJECT_FORMAT = "linegen-project";
export const PROJECT_VERSION = 1;

export function serializeProject(track) {
  return JSON.stringify(
    {
      format: PROJECT_FORMAT,
      version: PROJECT_VERSION,
      track
    },
    null,
    2
  );
}

export function parseProject(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("项目文件不是有效的 JSON。");
  }
  const raw = data && typeof data === "object" && data.track ? data.track : data;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.points))
    throw new Error("项目文件缺少赛道数据。");
  return normalizeTrack(raw);
}

export function downloadBlob(data, filename, mime = "application/octet-stream") {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Keep the blob URL alive long enough for slow disk flushes to finish.
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
