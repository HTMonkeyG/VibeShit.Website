import { Icon } from "./ui.jsx";

export function formatTime(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(s / 60);
  const secs = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${secs.toFixed(1).padStart(4, "0")}`;
}

export default function BottomBar({
  preview,
  playing,
  lapTime,
  speed,
  onSpeedChange,
  onTogglePlay,
  follow,
  onToggleFollow,
  onExitPreview,
  stats,
  onCopyCommands,
  onExportStructure
}) {
  const empty = stats.blockCount === 0;

  return (
    <footer className="bottombar" aria-label="预览与导出">
      <div className="bottombar__left">
        <button
          type="button"
          className="play-btn"
          aria-label={playing ? "暂停预览" : "播放预览"}
          title={playing ? "暂停预览" : "播放预览"}
          onClick={onTogglePlay}
        >
          <Icon name={playing ? "pause" : "play"} size={18} />
        </button>

        <div className="bottombar__playinfo">
          <span className="bottombar__mode">{preview ? (playing ? "预览中" : "已暂停") : "冰船预览"}</span>
          <span className="bottombar__time">{formatTime(lapTime)}</span>
        </div>

        <label className="bottombar__speed">
          <span className="visually-hidden">预览速度</span>
          <input
            type="range"
            className="slider"
            min={6}
            max={30}
            step={1}
            value={speed}
            aria-label="预览速度"
            onChange={(e) => onSpeedChange(Number(e.target.value))}
          />
          <span className="bottombar__speedval">{speed} 格/秒</span>
        </label>

        {preview ? (
          <>
            <button type="button" className="btn btn--ghost btn--sm" onClick={onToggleFollow}>
              {follow ? "跟随视角：开" : "跟随视角：关"}
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={onExitPreview}>
              退出预览
            </button>
          </>
        ) : null}
      </div>

      <div className="bottombar__right">
        <span className="bottombar__stats">
          全长 {Math.round(stats.length)} 格 · {stats.blockCount.toLocaleString("zh-CN")} 方块
        </span>
        <button
          type="button"
          className="btn btn--secondary bottombar__btn"
          disabled={empty}
          onClick={onCopyCommands}
        >
          <Icon name="copy" size={16} />
          复制命令
        </button>
        <button
          type="button"
          className="btn btn--primary bottombar__btn"
          disabled={empty}
          onClick={onExportStructure}
        >
          <Icon name="download" size={16} />
          导出结构
        </button>
      </div>
    </footer>
  );
}
