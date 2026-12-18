import { Icon, NumberField, Segmented, Slider } from "./ui.jsx";
import { LIMITS } from "../core/trackModel.js";

export default function EditPanel({
  track,
  selectedPoint,
  addMode,
  onSetAddMode,
  onSelectPoint,
  onUpdatePoint,
  onBeginTransient,
  onDeletePoint,
  onInsertMidpoint
}) {
  const points = track.points;
  const selected = selectedPoint !== null ? points[selectedPoint] : null;

  return (
    <aside className="panel" aria-label="轨道编辑">
      <header className="panel__head">
        <h2 className="panel__title">轨道编辑</h2>
        <p className="panel__desc">拖动圆点调整赛道走向；切换到添加模式后，点击地面延伸路径。</p>
      </header>

      <Segmented
        ariaLabel="编辑工具"
        value={addMode ? "add" : "select"}
        onChange={(v) => onSetAddMode(v === "add")}
        options={[
          { value: "select", label: "选择 / 移动", icon: "cursor" },
          { value: "add", label: "添加控制点", icon: "plus" }
        ]}
      />

      {addMode ? (
        <p className="hint">点击地面添加控制点，新点沿用上一个点的高度。按 Esc 退出添加模式。</p>
      ) : null}

      {selected ? (
        <section className="panel__section">
          <div className="panel__row-head">
            <h3 className="panel__subtitle">控制点 #{selectedPoint + 1}</h3>
            <button type="button" className="link-btn" onClick={() => onSelectPoint(null)}>
              取消选择
            </button>
          </div>

          <div className="grid-3">
            <NumberField
              label="X"
              value={selected.x}
              min={LIMITS.x[0]}
              max={LIMITS.x[1]}
              onChange={(v) => onUpdatePoint(selectedPoint, { x: v }, false)}
            />
            <NumberField
              label="高度"
              value={selected.y}
              min={LIMITS.y[0]}
              max={LIMITS.y[1]}
              step={0.5}
              onChange={(v) => onUpdatePoint(selectedPoint, { y: v }, false)}
            />
            <NumberField
              label="Z"
              value={selected.z}
              min={LIMITS.x[0]}
              max={LIMITS.x[1]}
              onChange={(v) => onUpdatePoint(selectedPoint, { z: v }, false)}
            />
          </div>

          <Slider
            label="高度微调"
            value={selected.y}
            min={-8}
            max={32}
            step={0.5}
            display={`${selected.y} 格`}
            onBegin={onBeginTransient}
            onChange={(v, transient) => onUpdatePoint(selectedPoint, { y: v }, transient)}
          />

          <div className="btn-row">
            <button type="button" className="btn btn--secondary btn--sm" onClick={onInsertMidpoint}>
              <Icon name="plus" size={16} />
              插入中点
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={onDeletePoint}>
              <Icon name="trash" size={16} />
              删除控制点
            </button>
          </div>
        </section>
      ) : (
        <p className="hint">选择三维视图中的白色圆点，或从下方列表中选择一个控制点。</p>
      )}

      <section className="panel__section">
        <h3 className="panel__subtitle">
          控制点 <span className="panel__count">{points.length}</span>
        </h3>
        <ul className="point-list">
          {points.map((p, i) => (
            <li key={i}>
              <button
                type="button"
                className={`point-row ${selectedPoint === i ? "is-selected" : ""}`}
                onClick={() => onSelectPoint(i)}
              >
                <span className="point-row__index">{String(i + 1).padStart(2, "0")}</span>
                <span className="point-row__coords">
                  X {p.x} · Z {p.z}
                </span>
                <span className="point-row__y">Y {p.y}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
