import { initialLife } from './economy.js'

export const NOW = 1_700_000_000_000
export const START_MONEY = 1_000_000

export const base = (over = {}) => ({
  ...initialLife(),
  money: START_MONEY,
  day: 1,
  hp: 100, satiety: 90, stamina: 100, mood: 60,
  job: null, delivery: null, panel: null,
  ...over,
})
export const merge = (s, patch) => ({ ...s, ...patch })
export const away = step => [step.pos[0] + 50, step.pos[1] + 50]
