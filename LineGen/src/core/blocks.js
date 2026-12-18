/**
 * Block catalog shared by the rasterizer, the 3D renderer and the UI.
 * `color` is the base sRGB colour used to synthesize the pixel texture.
 */

export const BLOCK_VERSION = 18168865;

export const BLOCKS = {
  "minecraft:packed_ice": {
    label: "浮冰",
    color: "#8fb6e8",
    pattern: "ice",
    roughness: 0.32,
    metalness: 0.02
  },
  "minecraft:blue_ice": {
    label: "蓝冰",
    color: "#5d8fef",
    pattern: "ice",
    roughness: 0.22,
    metalness: 0.04
  },
  "minecraft:ice": {
    label: "冰",
    color: "#9cc8f7",
    pattern: "ice",
    roughness: 0.26,
    metalness: 0.02
  },
  "minecraft:snow_block": {
    label: "雪块",
    color: "#eef3f7",
    pattern: "speckle",
    roughness: 0.85,
    metalness: 0
  },
  "minecraft:white_concrete": {
    label: "白色混凝土",
    color: "#e7e8e8",
    pattern: "noise",
    roughness: 0.8,
    metalness: 0
  },
  "minecraft:light_blue_concrete": {
    label: "淡蓝混凝土",
    color: "#74b3e8",
    pattern: "noise",
    roughness: 0.8,
    metalness: 0
  },
  "minecraft:blue_concrete": {
    label: "蓝色混凝土",
    color: "#3e6ae1",
    pattern: "noise",
    roughness: 0.8,
    metalness: 0
  },
  "minecraft:cyan_concrete": {
    label: "青色混凝土",
    color: "#1696a6",
    pattern: "noise",
    roughness: 0.8,
    metalness: 0
  },
  "minecraft:black_concrete": {
    label: "黑色混凝土",
    color: "#1d1f23",
    pattern: "noise",
    roughness: 0.8,
    metalness: 0
  },
  "minecraft:quartz_block": {
    label: "石英块",
    color: "#ece9e2",
    pattern: "noise",
    roughness: 0.6,
    metalness: 0
  },
  "minecraft:stone": {
    label: "石头",
    color: "#8d8d8d",
    pattern: "stone",
    roughness: 0.9,
    metalness: 0
  },
  "minecraft:oak_planks": {
    label: "橡木木板",
    color: "#b58c55",
    pattern: "planks",
    roughness: 0.75,
    metalness: 0
  },
  "minecraft:sea_lantern": {
    label: "海晶灯",
    color: "#bfe1e3",
    pattern: "speckle",
    roughness: 0.35,
    metalness: 0,
    emissive: 0.25
  },
  "minecraft:glowstone": {
    label: "荧石",
    color: "#e6c274",
    pattern: "speckle",
    roughness: 0.55,
    metalness: 0,
    emissive: 0.25
  },
  "minecraft:gold_block": {
    label: "金块",
    color: "#f4cd4b",
    pattern: "solid",
    roughness: 0.3,
    metalness: 0.45
  }
};

export const SURFACE_BLOCKS = [
  "minecraft:packed_ice",
  "minecraft:blue_ice",
  "minecraft:ice",
  "minecraft:snow_block",
  "minecraft:white_concrete"
];

export const KERB_BLOCKS = [
  "minecraft:snow_block",
  "minecraft:white_concrete",
  "minecraft:light_blue_concrete",
  "minecraft:blue_concrete",
  "minecraft:cyan_concrete",
  "minecraft:black_concrete",
  "minecraft:quartz_block",
  "minecraft:oak_planks"
];

export const SUPPORT_BLOCKS = [
  "minecraft:stone",
  "minecraft:quartz_block",
  "minecraft:white_concrete",
  "minecraft:oak_planks"
];

export const MARKER_BLOCKS = [
  "minecraft:sea_lantern",
  "minecraft:glowstone",
  "minecraft:gold_block"
];

export const START_BLOCK = "minecraft:gold_block";

const FALLBACK = {
  label: "未知方块",
  color: "#b0b0b0",
  pattern: "noise",
  roughness: 0.8,
  metalness: 0
};

export function blockInfo(id) {
  const info = BLOCKS[id];
  if (info) return { id, ...info };
  return { id, ...FALLBACK, label: String(id || "minecraft:air").replace("minecraft:", "") };
}
