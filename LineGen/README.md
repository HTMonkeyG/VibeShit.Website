# LineGen.js
&emsp;为@Oxygen_Lemon的冰船比赛联机存档开发的 Minecraft Bedrock 冰船赛道编辑器，使用 React、three.js 与 Vite 编写为单页应用。<br>
&emsp;软件包含样条中心线编辑、栅格化方块生成、三维实时预览，以及 `.mcstructure` 结构文件与命令链导出。

## 功能
- **轨道编辑**：在三维视图中拖动控制点、点击地面延伸赛道、插入中点、调整 X / Z / 高度；支持撤销 / 重做（`Ctrl+Z` / `Ctrl+Shift+Z`）、删除（`Delete`）与自动保存。
- **赛道设置**：闭合 / 开放赛道、赛道宽度、Catmull-Rom 曲线精度、表面方块（浮冰、蓝冰、冰、雪块等）、护栏方块 / 宽度 / 高度、底座方块 / 深度。
- **检查点**：起点 / 终点固定在 0%，检查点按赛道进度比例定位，可在面板中拖动进度、增删；三维视图中显示为门架，可点击选择。
- **三维预览**：按速度播放冰船沿赛道行驶的动画，支持跟随视角、暂停、沉浸预览（全屏展示赛道名称与圈速）。
- **导出**：
  - `.mcstructure` 结构文件（Bedrock `format_version 1`，小端 NBT，含方块调色板 / `block_indices`）
  - `/fill` 命令链（相对坐标，沿 X 轴合并，可复制或下载 `.txt`）
  - 工程 JSON（导出 / 导入），并自动保存到浏览器 `localStorage`

## 使用方式
```bash
npm install
npm run dev      # 启动开发服务器
npm run build    # 构建到 dist/
npm run preview  # 预览构建结果
npm test         # 运行核心模块单元测试
```
打开页面后默认载入示例赛道「环湖冰道」，可直接编辑或按 `Space` 播放预览。

### 操作提示
- 鼠标左键拖动空白处旋转视角，右键平移，滚轮缩放。
- 点击白色控制点选中并拖动（拖动时吸附到方块网格）。
- 「添加控制点」模式下点击地面追加控制点，新点沿用上一个点的高度；`Esc` 退出。
- 点击赛道上的门架或面板列表可选中检查点 / 起点。
- 快捷键：`Ctrl+Z` 撤销、`Ctrl+Shift+Z` / `Ctrl+Y` 重做、`Delete` / `Backspace` 删除选中控制点、`Space` 播放 / 暂停预览、`Esc` 取消选择 / 退出预览。

## 目录结构
```
index.html            页面入口
vite.config.js        Vite 配置
DESIGN.md             tesla 设计规范（来自 getdesign.md）与实现说明
src/
  main.jsx            React 入口
  App.jsx             应用状态、历史记录、导出逻辑
  components/         导航、底部栏、编辑 / 赛道 / 检查点 / 导出面板与通用控件
  core/               与渲染无关的纯 JS 核心
    spline.js         Catmull-Rom 采样与按弧长取帧
    rasterize.js      中心线 + 参数 → BlockVolume
    blockVolume.js    稀疏方块体积
    blocks.js         方块目录（颜色、纹理风格、导出列表）
    mcstructure.js    小端 NBT / .mcstructure 编码器
    commands.js       /fill 命令链生成
    trackModel.js     赛道数据结构、默认值、示例赛道与校验
    project.js        项目 JSON 序列化与下载
  three/              TrackScene 三维场景、程序化像素纹理与调色板
  styles/             tesla 设计令牌与全局样式
test/                 node:test 单元测试（样条、栅格化、结构文件、命令链、项目）
```

## 导出格式说明
- `.mcstructure`：无压缩小端 NBT；`block_indices` 以 `(x * sizeY + y) * sizeZ + z` 顺序存储主 / 副两层，空位为 `-1`（结构空位），方块调色板条目包含 `name`、`states`、`version`。
- 命令链：`/fill ~x1 ~y1 ~z1 ~x2 ~y2 ~z2 minecraft:block`，坐标为相对于结构最小角的偏移。
- 高度变化会按方块整格抬升（斜坡呈台阶状），请以实际游戏内可通行性为准。

## 作者的话
&emsp;该软件因二次创作需求，与原存档一同发布；若其他类似的存档使用了该软件，需在存档公告栏等显著位置标明项目名称与作者。<br>
