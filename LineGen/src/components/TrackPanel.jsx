import { Button, SelectField, Slider, TextField, Toggle } from "./ui.jsx";
import { BLOCKS, SURFACE_BLOCKS, KERB_BLOCKS, SUPPORT_BLOCKS, MARKER_BLOCKS } from "../core/blocks.js";
import { LIMITS } from "../core/trackModel.js";

const labelOf = (id) => (BLOCKS[id] ? BLOCKS[id].label : id);

export default function TrackPanel({
  track,
  onSetting,
  onBeginTransient,
  onLoadSample,
  onNewTrack
}) {
  const closedDisabled = track.points.length < 3;

  return (
    <aside className="panel" aria-label="赛道设置">
      <header className="panel__head">
        <h2 className="panel__title">赛道设置</h2>
        <p className="panel__desc">调整宽度、方块材质与底座结构，三维视图与导出结果会实时更新。</p>
      </header>

      <section className="panel__section">
        <TextField
          label="赛道名称"
          value={track.name}
          placeholder="输入赛道名称"
          onChange={(v) => onSetting("name", v, false)}
        />
        <Toggle
          label="闭合赛道"
          description={closedDisabled ? "至少需要 3 个控制点才能闭合" : "首尾相连形成环形赛道"}
          checked={track.closed && !closedDisabled}
          disabled={closedDisabled}
          onChange={(v) => onSetting("closed", v, false)}
        />
        <Slider
          label="赛道宽度"
          value={track.width}
          min={LIMITS.width[0]}
          max={LIMITS.width[1]}
          step={1}
          display={`${track.width} 格`}
          onBegin={onBeginTransient}
          onChange={(v, transient) => onSetting("width", v, transient)}
        />
        <Slider
          label="曲线精度"
          value={track.subdivisions}
          min={LIMITS.subdivisions[0]}
          max={LIMITS.subdivisions[1]}
          step={2}
          display={`每段 ${track.subdivisions} 个采样`}
          onBegin={onBeginTransient}
          onChange={(v, transient) => onSetting("subdivisions", v, transient)}
        />
      </section>

      <section className="panel__section">
        <h3 className="panel__subtitle">方块材质</h3>
        <SelectField
          label="表面方块"
          value={track.surface}
          options={SURFACE_BLOCKS.map((id) => ({ value: id, label: labelOf(id) }))}
          onChange={(v) => onSetting("surface", v, false)}
        />
        <SelectField
          label="护栏方块"
          value={track.kerb}
          options={[
            { value: "none", label: "无护栏" },
            ...KERB_BLOCKS.map((id) => ({ value: id, label: labelOf(id) }))
          ]}
          onChange={(v) => onSetting("kerb", v, false)}
        />
        <Slider
          label="护栏宽度"
          value={track.kerbWidth}
          min={LIMITS.kerbWidth[0]}
          max={LIMITS.kerbWidth[1]}
          step={1}
          display={`${track.kerbWidth} 格`}
          onBegin={onBeginTransient}
          onChange={(v, transient) => onSetting("kerbWidth", v, transient)}
        />
        <Slider
          label="护栏高度"
          value={track.kerbHeight}
          min={LIMITS.kerbHeight[0]}
          max={LIMITS.kerbHeight[1]}
          step={1}
          display={`${track.kerbHeight} 格`}
          onBegin={onBeginTransient}
          onChange={(v, transient) => onSetting("kerbHeight", v, transient)}
        />
        <SelectField
          label="底座方块"
          value={track.support}
          options={[
            { value: "none", label: "无底座" },
            ...SUPPORT_BLOCKS.map((id) => ({ value: id, label: labelOf(id) }))
          ]}
          onChange={(v) => onSetting("support", v, false)}
        />
        <Slider
          label="底座深度"
          value={track.supportDepth}
          min={LIMITS.supportDepth[0]}
          max={LIMITS.supportDepth[1]}
          step={1}
          display={`${track.supportDepth} 格`}
          onBegin={onBeginTransient}
          onChange={(v, transient) => onSetting("supportDepth", v, transient)}
        />
      </section>

      <section className="panel__section">
        <h3 className="panel__subtitle">检查点标记</h3>
        <Toggle
          label="导出标记灯柱"
          description="在赛道两侧生成灯柱方块，起点使用金块"
          checked={track.markers}
          onChange={(v) => onSetting("markers", v, false)}
        />
        <SelectField
          label="检查点方块"
          value={track.markerBlock}
          options={MARKER_BLOCKS.map((id) => ({ value: id, label: labelOf(id) }))}
          onChange={(v) => onSetting("markerBlock", v, false)}
        />
        <Slider
          label="灯柱高度"
          value={track.markerHeight}
          min={LIMITS.markerHeight[0]}
          max={LIMITS.markerHeight[1]}
          step={1}
          display={`${track.markerHeight} 格`}
          onBegin={onBeginTransient}
          onChange={(v, transient) => onSetting("markerHeight", v, transient)}
        />
      </section>

      <section className="panel__section">
        <h3 className="panel__subtitle">快速开始</h3>
        <div className="btn-row">
          <Button variant="secondary" size="sm" onClick={onLoadSample}>
            载入示例赛道
          </Button>
          <Button variant="secondary" size="sm" onClick={onNewTrack}>
            新建空白赛道
          </Button>
        </div>
      </section>
    </aside>
  );
}
