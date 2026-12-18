import { useRef } from "react";
import { Button, Icon } from "./ui.jsx";

export default function ExportPanel({
  track,
  stats,
  commandCount,
  onExportStructure,
  onCopyCommands,
  onDownloadCommands,
  onExportProject,
  onImportProject,
  onLoadSample
}) {
  const fileRef = useRef(null);
  const empty = stats.blockCount === 0;

  const handleFile = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) onImportProject(file);
    e.target.value = "";
  };

  return (
    <aside className="panel" aria-label="导出与项目">
      <header className="panel__head">
        <h2 className="panel__title">导出与项目</h2>
        <p className="panel__desc">导出 Minecraft Bedrock 结构文件、命令链，或保存工程文件以便继续编辑。</p>
      </header>

      <section className="panel__section">
        <div className="stat-grid">
          <div className="stat">
            <span className="stat__value">{Math.round(stats.length)}</span>
            <span className="stat__label">赛道全长 · 格</span>
          </div>
          <div className="stat">
            <span className="stat__value">{stats.blockCount.toLocaleString("zh-CN")}</span>
            <span className="stat__label">方块数量</span>
          </div>
          <div className="stat">
            <span className="stat__value">
              {stats.size.x}×{stats.size.y}×{stats.size.z}
            </span>
            <span className="stat__label">结构尺寸 X·Y·Z</span>
          </div>
        </div>
      </section>

      <section className="export-card">
        <h3 className="export-card__title">.mcstructure 结构文件</h3>
        <p className="export-card__desc">
          Bedrock 结构方块格式（format_version 1，小端 NBT）。在游戏内使用结构方块加载即可。
        </p>
        <div className="export-card__actions">
          <Button variant="primary" full disabled={empty} onClick={onExportStructure}>
            <Icon name="download" size={16} />
            下载 .mcstructure
          </Button>
        </div>
      </section>

      <section className="export-card">
        <h3 className="export-card__title">命令链</h3>
        <p className="export-card__desc">
          共 {commandCount.toLocaleString("zh-CN")} 条 /fill 指令，使用相对坐标，原点为结构最小角。
        </p>
        <div className="export-card__actions">
          <Button variant="secondary" size="sm" grow disabled={empty} onClick={onCopyCommands}>
            <Icon name="copy" size={16} />
            复制命令
          </Button>
          <Button variant="secondary" size="sm" grow disabled={empty} onClick={onDownloadCommands}>
            <Icon name="download" size={16} />
            下载 .txt
          </Button>
        </div>
      </section>

      <section className="export-card">
        <h3 className="export-card__title">工程文件</h3>
        <p className="export-card__desc">
          以 JSON 保存「{track.name}」的控制点、方块设置与检查点，便于备份或分享。
        </p>
        <div className="export-card__actions">
          <Button variant="secondary" size="sm" grow onClick={onExportProject}>
            <Icon name="download" size={16} />
            导出项目
          </Button>
          <Button variant="secondary" size="sm" grow onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={16} />
            导入项目
          </Button>
          <input
            ref={fileRef}
            className="file-input"
            type="file"
            accept=".json,application/json"
            onChange={handleFile}
          />
        </div>
        <div className="export-card__actions">
          <Button variant="ghost" size="sm" onClick={onLoadSample}>
            恢复示例赛道
          </Button>
        </div>
      </section>
    </aside>
  );
}
