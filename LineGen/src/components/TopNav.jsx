import { Icon, IconButton } from "./ui.jsx";

const TABS = [
  { id: "edit", label: "编辑" },
  { id: "track", label: "赛道" },
  { id: "checkpoints", label: "检查点" },
  { id: "export", label: "导出" }
];

export default function TopNav({
  tab,
  onTab,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onResetView,
  onNew,
  preview,
  immersive,
  onToggleImmersive,
  onExitPreview
}) {
  return (
    <nav className="nav" aria-label="主导航">
      <div className="nav__brand">
        <span className="nav__brand-mark" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M4 17c4-11 12-11 16 0" />
          </svg>
        </span>
        <span className="nav__brand-text">LineGen</span>
      </div>

      {!immersive ? (
        <div className="nav__tabs" role="tablist" aria-label="工作区">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id && !preview}
              className={`nav__tab ${tab === t.id && !preview ? "is-active" : ""}`}
              onClick={() => onTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      ) : <div className="nav__tabs-placeholder" />}

      {preview ? (
        <div className="nav__actions">
          <IconButton
            label={immersive ? "退出沉浸预览" : "沉浸预览"}
            onClick={onToggleImmersive}
          >
            <Icon name={immersive ? "shrink" : "expand"} size={18} />
          </IconButton>
          <button type="button" className="nav__text-btn" onClick={onExitPreview}>
            退出预览
          </button>
        </div>
      ) : (
        <div className="nav__actions">
          <IconButton label="撤销 (Ctrl+Z)" disabled={!canUndo} onClick={onUndo}>
            <Icon name="undo" size={18} />
          </IconButton>
          <IconButton label="重做 (Ctrl+Shift+Z)" disabled={!canRedo} onClick={onRedo}>
            <Icon name="redo" size={18} />
          </IconButton>
          <IconButton label="重置视角" onClick={onResetView}>
            <Icon name="focus" size={18} />
          </IconButton>
          <span className="nav__divider" aria-hidden="true" />
          <button type="button" className="nav__text-btn nav__new" onClick={onNew}>
            新建
          </button>
        </div>
      )}
    </nav>
  );
}
