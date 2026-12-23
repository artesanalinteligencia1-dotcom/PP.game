import type { Recipe } from './alive'

const SNOW: Recipe['air'] = { vx: -0.02, vy: 0.05, size: 15, amount: 0.22, color: [0.95, 0.96, 1] }
const ASH: Recipe['air'] = { vx: 0.03, vy: -0.045, size: 19, amount: 0.1, color: [1, 0.55, 0.2] }
const MOTES: Recipe['air'] = { vx: 0.006, vy: -0.004, size: 20, amount: 0.05, color: [0.86, 0.8, 0.66] }
const SAND: Recipe['air'] = { vx: 0.16, vy: 0.012, size: 18, amount: 0.16, color: [0.93, 0.74, 0.52] }

/** How each painting moves. Set by looking at it: if a painting is repainted, look again. */
export const RECIPES: Record<string, Recipe> = {
  // ---- what waits
  next_thread: {
    moves: [
      { do: 'float', at: [0.325, 0.58, 0.21, 0.4], up: 0.014, roll: 0.05, period: 8 },
      { do: 'float', at: [0.14, 0.26, 0.1, 0.17], up: -0.012, roll: -0.12, period: 11 },
      { do: 'wave', at: [0.56, 0.39, 0.14, 0.09], amp: 0.012, freq: 26, speed: 2.1 },
    ],
    stars: 0.5,
    push: 0.12,
    to: [0.42, 0.5],
  },
  next_station: {
    moves: [
      { do: 'float', at: [0.36, 0.56, 0.055, 0.12], up: 0.03, roll: 0.55, period: 9 },
      { do: 'light', at: [0.36, 0.47, 0.22, 0.46], power: 0.35, broken: 0.24 },
    ],
    air: MOTES,
    push: 0.2,
    to: [0.36, 0.5],
  },
  next_shadow: { moves: [{ do: 'shade', at: [0.2, 0.6, 0.62, 0.6], deep: 0.1, period: 22 }, { do: 'pulse', at: [0.275, 0.12, 0.09, 0.16], power: 0.1, period: 6 }], push: 0.14, to: [0.36, 0.62] },
  next_cargo: {
    moves: [
      { do: 'float', at: [0.33, 0.745, 0.22, 0.25], up: 0.012, roll: 0.025, period: 9 },
      { do: 'float', at: [0.7, 0.38, 0.34, 0.48], up: -0.006, roll: -0.012, period: 13 },
      { do: 'light', at: [0.61, 0.35, 0.06, 0.08], power: 0.5, broken: 0.2 },
      { do: 'pulse', at: [0.155, 0.45, 0.22, 0.34], power: 0.16, period: 7 },
    ],
    push: 0.1,
    to: [0.5, 0.55],
  },
  next_alone: { moves: [{ do: 'light', at: [0.392, 0.7, 0.13, 0.2], power: 0.9, broken: 0.16 }, { do: 'pulse', at: [0.392, 0.685, 0.05, 0.09], power: 0.25, period: 4 }], air: { ...SAND, size: 26, amount: 0.035 }, push: 0.3, to: [0.37, 0.72] },
  next_breath: { moves: [{ do: 'flow', at: [0.24, 0.24, 0.36, 0.38], vx: -0.016, vy: -0.012 }, { do: 'pulse', at: [0.545, 0.53, 0.07, 0.12], power: 0.4, period: 3 }], stars: 0.42, push: 0.14, to: [0.48, 0.48] },
  // ---- what you see
  view_hurricane: { moves: [{ do: 'swirl', at: [0.49, 0.46, 0.42, 0.62], speed: -0.13 }, { do: 'light', at: [0.5, 0.5, 0.9, 0.9], power: 0.12 }], push: 0.16, to: [0.49, 0.46] },
  view_fire: {
    moves: [
      { do: 'fire', at: [0.28, 0.66, 0.19, 0.33], power: 1 },
      { do: 'flow', at: [0.52, 0.24, 0.3, 0.4], vx: 0.012, vy: -0.016 },
      { do: 'pulse', at: [0.28, 0.66, 0.3, 0.5], power: 0.05, period: 1.7 },
    ],
    air: ASH,
    push: 0.12,
    to: [0.34, 0.6],
  },
  view_lake: { moves: [{ do: 'wave', at: [0.51, 0.53, 0.33, 0.22], amp: 0.0045, freq: 60, speed: 1.5 }, { do: 'pulse', at: [0.4, 0.45, 0.2, 0.16], power: 0.06, period: 5 }], air: SNOW, push: 0.16, to: [0.5, 0.6] },
  view_dust: { moves: [{ do: 'flow', at: [0.34, 0.42, 0.46, 0.38], vx: 0.02, vy: -0.003 }], air: SAND, push: 0.12, to: [0.55, 0.4] },
  view_supernova: { moves: [{ do: 'pulse', at: [0.69, 0.39, 0.13, 0.23], power: 0.9, period: 3.2 }, { do: 'pulse', at: [0.49, 0.49, 0.2, 0.3], power: 0.16, period: 8 }], stars: 1.2, push: 0.14, to: [0.62, 0.42] },
  view_nebula: { moves: [{ do: 'flow', at: [0.55, 0.46, 0.24, 0.42], vx: 0.005, vy: 0.003 }, { do: 'flow', at: [0.1, 0.5, 0.3, 0.6], vx: 0.004, vy: -0.004 }], stars: 1.2 },
  view_coast: { moves: [{ do: 'wave', at: [0.5, 0.36, 0.7, 0.2], amp: 0.0022, freq: 90, speed: 1.2 }] },
  view_impact: { moves: [{ do: 'pulse', at: [0.42, 0.51, 0.16, 0.28], power: 0.35, period: 2.6 }] },
  view_amazon: { moves: [{ do: 'light', at: [0.4, 0.5, 0.7, 0.7], power: 0.1 }] },
  // ---- what it flies over
  limb_earth: { moves: [{ do: 'wave', at: [0.75, 0.62, 0.35, 0.08], amp: 0.002, freq: 80, speed: 1 }], stars: 0.42 },
  limb_moon: { moves: [{ do: 'pulse', at: [0.44, 0.2, 0.07, 0.12], power: 0.12, period: 7 }], stars: 0.44 },
  limb_mars: { moves: [{ do: 'flow', at: [0.5, 0.56, 0.6, 0.1], vx: 0.01, vy: 0 }], stars: 0.46 },
  limb_deep: { moves: [{ do: 'pulse', at: [0.52, 0.52, 0.3, 0.5], power: 0.08, period: 9 }], stars: 1.2 },
  // ---- Flight 4
  lift_faces: { moves: [{ do: 'light', at: [0.08, 0.32, 0.16, 0.5], power: 0.5 }, { do: 'light', at: [0.5, 0.6, 0.6, 0.7], power: 0.16 }], air: MOTES },
  lift_sky: { moves: [{ do: 'flow', at: [0.36, 0.42, 0.42, 0.5], vx: 0, vy: 0.022 }, { do: 'flow', at: [0.8, 0.72, 0.4, 0.32], vx: 0, vy: 0.022 }] },
  lift_storm: { moves: [{ do: 'flow', at: [0.5, 0.4, 0.62, 0.62], vx: 0.004, vy: 0.03 }, { do: 'light', at: [0.5, 0.5, 1.1, 1.1], power: 0.9, broken: 0.16 }] },
  lift_engine: {
    moves: [
      { do: 'fire', at: [0.6, 0.78, 0.18, 0.34], power: 1.1 },
      { do: 'fire', at: [0.8, 0.77, 0.17, 0.32], power: 1 },
      { do: 'pulse', at: [0.5, 0.56, 0.07, 0.13], power: 0.5, period: 0.9 },
    ],
    air: { ...ASH, vx: 0.1, vy: 0.16, amount: 0.12 },
  },
  lift_lever: { moves: [{ do: 'light', at: [0.8, 0.5, 0.5, 0.8], power: 0.4 }], air: MOTES },
  lift_drop: { moves: [{ do: 'float', at: [0.555, 0.6, 0.27, 0.42], up: 0.02, roll: 0.09, period: 7 }, { do: 'flow', at: [0.15, 0.17, 0.2, 0.24], vx: -0.02, vy: -0.016 }], air: { vx: -0.03, vy: -0.05, size: 21, amount: 0.12, color: [0.94, 0.98, 1] } },
  lift_orbit: {
    moves: [
      { do: 'float', at: [0.143, 0.1, 0.05, 0.13], up: 0.02, roll: 0.5, period: 7 },
      { do: 'float', at: [0.198, 0.93, 0.045, 0.075], up: 0.012, roll: 0.16, period: 5 },
      { do: 'float', at: [0.72, 0.62, 0.26, 0.46], up: 0.006, roll: 0.012, period: 9 },
    ],
    air: { ...MOTES, amount: 0.08 },
  },
  lift_fall: { moves: [{ do: 'float', at: [0.585, 0.38, 0.2, 0.42], up: 0.01, roll: 0.03, period: 6 }, { do: 'wave', at: [0.5, 0.9, 0.7, 0.13], amp: 0.004, freq: 50, speed: 1.4 }, { do: 'flow', at: [0.1, 0.6, 0.18, 0.22], vx: -0.012, vy: -0.01 }] },
  // ---- the story
  workshop: { moves: [], air: MOTES },
  pad: { moves: [{ do: 'flow', at: [0.68, 0.4, 0.12, 0.1], vx: 0.008, vy: -0.006 }, { do: 'pulse', at: [0.592, 0.42, 0.12, 0.2], power: 0.2, period: 4 }], stars: 0.35 },
  mars: { moves: [], air: { ...SAND, amount: 0.07 } },
}
