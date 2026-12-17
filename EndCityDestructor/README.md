# 末地城解剖台 · EndCity Destructor

Bedrock **1.20.0.01** 末地城结构与地形求解器。所有生成算法均基于 `bedrock_server.exe` 的反汇编 / 反编译提取，并在项目内自行实现；界面使用 React 18 + Vite 5 + Three.js，视觉遵循 NVIDIA 设计系统（见 `DESIGN.md`）。

![tech](https://img.shields.io/badge/Bedrock-1.20.0.01-76b900) ![stack](https://img.shields.io/badge/React%2018-Vite%205-Three.js-black)

## 功能

- **种子解析**：输入十进制 / `0x` 十六进制世界种子，按 20×20 区域格枚举候选区块，并用本项目的 End 地形生成器求出真实 Y 与生成判定，列出附近有效末地城。
- **3D 结构树**：按部件真实原点、旋转与轮廓尺寸绘制 3D 树状图；父→子连接线、部件节点、锚点、宝箱 / 末地船标记；可旋转 / 平移 / 缩放 / 点选 / 筛选 / 聚焦。
- **方块模型**：使用原版资源包内的 21 个 `endcity/*.nbt` 模板，按各部件实际旋转把全部方块渲染为 3D 体素模型（约 4,900 个非空气方块 / 模板集），并叠加宝箱标记。
- **总览视图**：部件总数、宝箱数量、是否带末地船、船载宝箱、鞘翅展示框、潜影贝哨兵、占地包围盒；每个宝箱的坐标、LootTableSeed 与掉落物；掉落汇总表。
- **部件清单**：树状层级表格（层级缩进、旋转、原点、包围盒、覆盖 / 填充写入），随机决策日志与模板频次统计。
- **NVIDIA 风格界面**：黑 / 白双章节、NVIDIA Green `#76b900`、2px 圆角、12px 角标方块、发丝边框、响应式布局（含移动端）。

## 运行

```bash
npm install
npm run dev        # 开发服务器（默认 http://localhost:5173）
npm run build      # 生产构建到 dist/
npm run preview    # 预览 dist/
```

`dist/` 已包含一次完整构建。`npm run data` 可重新从 `reference_templates/` 生成 `src/data/endcity.json`（模板与掉落表数据）。

## 目录

```
src/
  engine.js          MT19937、区域选择、EndCityPieces 全部生成器、碰撞、旋转 / 包围盒、标记、宝箱种子与掉落模拟
  endTerrain.js      自行实现的 TheEndGenerator 地形生成器（Perlin / ImprovedNoise / Simplex / 密度格 / 插值）
  terrain.js         末地城候选搜索（isFeatureChunk 条件、Y ≥ 60、附近城市排序）
  data/endcity.json  由 tools/build_data.js 生成的模板与 end_city_treasure 掉落表
  components/
    CityViewer.jsx   Three.js 3D 树状图 / 方块模型、拾取、高亮、标签
    Overview.jsx     末地船与宝箱总览
  App.jsx / styles.css / main.jsx
tools/
  build_data.js      解析 1.20.0.01 资源包 NBT → JSON
  nbt_dump.js        大端 NBT 解析器
  verify.mjs / invariants.mjs                         城市搜索、结构与 RNG 不变式检查脚本（开发期用 esbuild 打包到 Node 运行）
reference_templates/ 从 bedrock-server-1.20.0.01.zip 提取的 endcity/*.nbt 与 loot 表（留档）
DESIGN.md            NVIDIA 设计系统令牌与规则
```

## 逆向得到的生成规则（IDA 证据）

### 1. 区块选择与生成判定

- 区域单元：`cellX = floorDiv(chunkX, 20)`、`cellZ = floorDiv(chunkZ, 20)`（`EndCityFeature::isFeatureChunk @ 0x140219480`）。
- `StructureFeature::setRandomSeedFor @ 0x141cb3170`：
  `seed = (levelSeedLow + 10387313 - 245998635 * cellZ - 1724254968 * cellX) mod 2^32`，`Core::Random`（MT19937）。
  依次 `nextInt(9)` 四次：`chunkX = cellX*20 + (r0+r1)/2`，`chunkZ = cellZ*20 + (r2+r3)/2`。
- 必须在中心岛外：`chunkX² + chunkZ² > 4096`（`TheEndGenerator::isOutsideCentralIslandArea`）。
- 预生成地表高度 `getPreliminarySurfaceLevel >= minHeight`（End 维度 minHeight 为 0）。
- `EndCityStart::getYPositionForFeature >= 60`。
- 随机数细节：`Random::nextInt(bound)` 为 `genRandInt32() % bound`（完整 32 位无符号取模）；`nextInt()` 为 `genRandInt32() >>> 1`；`nextBoolean` 取 `genRandInt32() & 0x08000000`。

### 2. 末地地形（不从项目外引入运行依赖）

`src/endTerrain.js` 按 IDA 反编译 / 反汇编自行实现：

- `Core::Random` MT19937 以 `levelSeedLow` 播种，顺序构造 `pNoise1(16 级)`、`pNoise2(16 级)`、`pNoise3(8 级)`、`sNoise1(Simplex)`。
- `PerlinNoise::getRegion` / `ImprovedNoise::_readArea` 的 `a1/a2` 偏移与 Y 混合路径、`SimplexNoise::_getValue(Vec2)` 的 12 向梯度表。
- `TheEndGenerator::getIslandHeightValue`：中心岛二次衰减 + 25×25 邻域内 Simplex < -0.9 的外岛扰动。
- `generateDensityCellsForChunk`：3×33×3 密度格（n1/n2 缩放 1368.824 / 684.412，n3 缩放 17.1103 / 4.277575），`clampedLerp`，纵向下部 / 顶部裁剪。
- `_prepareHeights` 的 `NoiseCellInterpolator` 三线性插值（X/Z 格距 8，Y 格距 4），`density > 0` 记为末地石；最高非空气方块 +1 即 `getAboveTopSolidBlock`。
- 城市 Y 为 `(7,7)`、`(7,7+P)`、`(7+D,7)`、`(7+D,7+P)` 四点高度最小值，方向 `(D,P) ∈ {(5,5),(-5,5),(-5,-5),(5,-5)}` 由 `MT(chunkX + 10387313*chunkZ).genRandInt32() & 3` 决定。

开发期对拍结果（对照脚本与参考实现均未纳入本应用运行时）：与 `Project-Mirror`（已验证与游戏一致）的 `TheEndGenerator` 在 6 个种子 × 40 个区块 × 256 列上逐格一致（0 差异），城市 Y 在 3 个种子 × 25 区块上 0 差异；结构生成在 7 个边界种子 × 124 座随机末地城上通过全部层级 / 碰撞 / 标记不变式检查（`tools/invariants.mjs`）。

### 3. 结构生成（`src/engine.js`）

- `EndCityStart` 方向：`Core::Random(chunkX + 10387313*chunkZ).genRandInt32() & 3`，与特征随机数相互独立。
- 根部件（覆盖写入 → 填充 → 填充 → 覆盖）：`base_floor @ origin`、`second_floor @ (-1,0,-1)`、`third_floor @ (-1,4,-1)`、`third_roof @ (-1,8,-1)`；随后 `_recursiveChildren(TOWER_GENERATOR, depth=1, father=third_roof)`。
- 生成器顺序：`[TowerGenerator, FatTowerGenerator, TowerBridgeGenerator, HouseTowerGenerator]`；`depth > 8` 直接失败。
- 每批成功后 `uid = nextInt()`；批内所有部件共享该 uid；逐个与已保留部件做**闭区间**包围盒相交测试；若碰撞件 uid ≠ father.uid，则整批丢弃。
- 关键表（来自 `TowerGenerator::generate` / `FatTowerGenerator::generate` 的 16 字节结构体常量）：
  - 塔身桥端：`{rotAdd 0, (1,-1,0)}`、`{1, (1,-1,1)}`、`{3, (0,-1,5)}`、`{2, (5,-1,6)}`。
  - 胖塔桥端：`{rotAdd 0, (4,-1,0)}`、`{1, (12,-1,4)}`、`{3, (0,-1,8)}`、`{2, (8,-1,12)}`。
- `TowerGenerator`：`nextInt(2)+3` / `nextInt(2)+3→ offset.z=+3`；`tower_base`、`tower_piece @ (0,7,0)`；`nextInt(3)==0` 决定桥锚点；`towerHeight = nextInt(3)+1` 段 `tower_piece @ (0,4,0)`，非末段 `nextBoolean` 可更新锚点；有锚点时四方向 `nextBoolean` 生成 `bridge_end` 并递归 `TOWER_BRIDGE_GENERATOR`，最后 `tower_top @ (-1,4,-1)`；无锚点时 depth==7 给 `tower_top` 并返回，否则递归 `FAT_TOWER_GENERATOR`。
- `TowerBridgeGenerator`：`nextInt(4)+1` 段桥，每段 `nextBoolean()`：真 → `bridge_piece @ (0,h,-4)`（h 归零）；假 → 再 `nextBoolean()` 选 `bridge_steep_stairs @ (0,h,-4)` 或 `bridge_gentle_stairs @ (0,h,-8)`，两者之后 `h = 4`。随后：
  - `hasShip || nextInt(10-depth) != 0`（短路：已有船时不消耗随机数）→ 递归 `HOUSE_TOWER_GENERATOR`，`blockPos = (-3, h+1, -11)`，失败则丢弃整批；
  - 否则 `nextInt(8)-8`、`nextInt(10)` → 生成 `ship @ (ox, h, oz-70)` 并置 `hasShip`；
  - 最后 `bridge_end @ (4,h,0)`，方向为父方向旋转 180°。
- `HouseTowerGenerator`：`nextInt(3)` → 0：`base_roof @ (-1,4,-1)`；1：`second_floor_2 @ (-1,0,-1)` → `second_roof @ (-1,8,-1)` → 递归 `TOWER_GENERATOR`；2：`second_floor_2 @ (-1,0,-1)` → `third_floor_c @ (-1,4,-1)` → `third_roof @ (-1,8,-1)` → 递归 `TOWER_GENERATOR`。递归结果不影响本生成器返回 true。
- `FatTowerGenerator`：`fat_tower_base @ (-3,4,-3)` → `fat_tower_middle @ (0,4,0)`；最多两轮 `nextInt(3)==0` 提前收束，否则新增 `fat_tower_middle @ (0,8,0)` 并在其上四方向生成桥；最后 `fat_tower_top @ (-2,8,-2)`。
- 几何：子件原点 = 父件原点 + 按**父件旋转**旋转后的局部偏移；包围盒按子件模板尺寸与旋转生成，`rot 1/2/3` 向负方向平移，X/Z 上比实际方块占位多 1 格（与二进制 `_setBoundingBoxFromTemplate` 完全一致）。

### 4. 模板、标记与宝箱

- 模板尺寸、旋转、方块与标记全部解析自 1.20.0.01 服务端资源包 `behavior_packs/vanilla/structures/endcity/*.nbt`。
- `structure_block`（`mode=DATA`）为数据标记：`Chest`（下方 1 格变宝箱并设置 `loot_tables/chests/end_city_treasure.json`）、`Sentry`（潜影贝）、`Elytra`（鞘翅展示框）。
- 宝箱 LootTableSeed：按 `TheEndGenerator::postProcess` 以区块后处理随机数（`levelSeedLow` 派生两个 `nextInt()` 奇数系数，再 `seed ^ (a*x + b*z)` 重置 MT19937）从 `StructureStart` 起始，按部件创建顺序对相交区块执行 `postProcess`：`placeInWorld` 为模板中带空 `Items` 的箱子方块实体消耗一次 `nextInt()`，随后 `_handleDataMarker("Chest…")` 再消耗一次 `nextInt()` 覆盖为最终种子。
- 掉落：按 ChunkBase 逆向的 Bedrock 掉落池流程（每池 `nextFloat()`、rolls、权重 `nextInt(totalWeight)`、`set_count`、`enchant_with_levels` 等级 roll）展开。

## 精度说明

- **地形、城市位置与 Y、结构部件树、旋转、原点、包围盒、碰撞丢弃、带船判定**：100% 按 IDA 1.20.0.01 实现，经逐格 / 不变式对拍验证。
- **宝箱掉落**：基础物品、数量、附魔等级 roll 已还原；附魔词条本身未展开。宝箱 LootTableSeed 的推导中，`_handleDataMarker` 的标记遍历顺序在引擎内是 `unordered_map`，同区块多箱（末地船双箱）时按模板标记逆序近似，因此船箱内容在极少数情况下可能与实际互换；这一点已在总览页脚注中向用户说明。
- 3D 树状图的“轮廓盒”使用模板实际非空气方块的占位包络；碰撞使用二进制包围盒（较占位外扩 1 格），两者在界面中分别标注。

## 参考与致谢

- 本仓库的 IDA Pro MCP 分析（`EndCityFeature`、`EndCityPieces`、`TheEndGenerator`、`PerlinNoise`、`ImprovedNoise`、`SimplexNoise`、`NoiseCellInterpolator` 等函数）。
- `E:\程序\课题性\MCNE RE\Project-Mirror`（MIT，HTMonkeyG）：`TheEndGenerator` 地形实现与开发期验证对拍基准；仅作参考，本项目不依赖、不包含其运行时代码，`src/endTerrain.js` 为按 IDA 结果在本项目内独立实现。
- `E:\程序\课题性\ChunkBase RE`：`Note001.txt`（MT19937 与末地城生成器早期笔记）、`Note002.txt`（Bedrock 掉落流程）。
- 模板与掉落表数据来自 `bedrock-server-1.20.0.01.zip` 资源包（Mojang）。
- 界面设计：`getdesign.md/nvidia`（NVIDIA 设计系统，见 `DESIGN.md`）。
- React 18.3.1、Three.js 0.169.0、Vite 5.4.11。

本项目与 Mojang / Microsoft 无关；Minecraft 为 Mojang Synergies AB 的商标。
