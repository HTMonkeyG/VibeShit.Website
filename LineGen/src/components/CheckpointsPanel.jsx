import { Icon, Slider } from "./ui.jsx";
import { suggestCheckpointT } from "../core/trackModel.js";

export default function CheckpointsPanel({
  track,
  length,
  selectedCheckpoint,
  onSelectCheckpoint,
  onAddCheckpoint,
  onRemoveCheckpoint,
  onSetCheckpointT,
  onBeginTransient
}) {
  const checkpoints = track.checkpoints;
  const canAdd = suggestCheckpointT(checkpoints) !== null && track.points.length >= 2;

  return (
    <aside className="panel" aria-label="检查点">
      <header className="panel__head">
        <h2 className="panel__title">检查点</h2>
        <p className="panel__desc">起点 / 终点固定在赛道 0% 处，其余检查点按赛道进度定位，并在三维视图中显示为门架。</p>
      </header>

      <ul className="checkpoint-list">
        <li className={`checkpoint-item ${selectedCheckpoint === 0 ? "is-selected" : ""}`}>
          <div className="checkpoint-item__head">
            <span className="checkpoint-badge is-start" aria-hidden="true">
              起
            </span>
            <button
              type="button"
              className="checkpoint-item__select"
              onClick={() => onSelectCheckpoint(0)}
            >
              <span className="checkpoint-item__name">起点 / 终点</span>
              <span className="checkpoint-item__meta">0 格 · 0%</span>
            </button>
          </div>
        </li>

        {checkpoints.map((cp, i) => {
          const gateIndex = i + 1;
          const pct = cp.t * 100;
          return (
            <li key={i} className={`checkpoint-item ${selectedCheckpoint === gateIndex ? "is-selected" : ""}`}>
              <div className="checkpoint-item__head">
                <span className="checkpoint-badge" aria-hidden="true">
                  {i + 1}
                </span>
                <button
                  type="button"
                  className="checkpoint-item__select"
                  onClick={() => onSelectCheckpoint(gateIndex)}
                >
                  <span className="checkpoint-item__name">检查点 {i + 1}</span>
                  <span className="checkpoint-item__meta">
                    {Math.round(cp.t * length)} 格 · {pct.toFixed(1)}%
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`删除检查点 ${i + 1}`}
                  title="删除检查点"
                  onClick={() => onRemoveCheckpoint(i)}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
              <Slider
                className="checkpoint-item__slider"
                label="赛道进度"
                value={Math.round(pct * 2) / 2}
                min={0.5}
                max={99.5}
                step={0.5}
                display={`${pct.toFixed(1)}%`}
                onBegin={onBeginTransient}
                onChange={(v, transient) => onSetCheckpointT(i, v / 100, transient)}
              />
            </li>
          );
        })}
      </ul>

      {checkpoints.length === 0 ? (
        <p className="hint">还没有检查点。点击下方按钮，会在赛道最长的一段空白区间中插入检查点。</p>
      ) : null}

      <button
        type="button"
        className="btn btn--secondary btn--full"
        disabled={!canAdd}
        onClick={onAddCheckpoint}
      >
        <Icon name="plus" size={16} />
        添加检查点
      </button>
    </aside>
  );
}
