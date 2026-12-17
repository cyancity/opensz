import {docks} from '../cycling/docks.js'

// One row per action, in the same keyboard / action / touch format as Guide.
export const cyclingControls=[
  ['F','走到单车旁，按 F 骑车','靠近单车，点「骑车」'],
  ['W / A / D','W 前进，A / D 转向','摇杆上推前进，左右转向'],
  ['空格','按住空格刹车','按住「刹车」减速至停稳'],
  ['S','停稳后按 S 向后推车','停稳后下拉摇杆退车'],
  ['Shift','前进时按住 Shift 冲刺','上推摇杆到外圈，或前进时按住「冲刺」'],
  ['C','骑起来后轻点 C 小抬，按住 C 配合 W 稳定翘头，加 Shift 抬更高，空格落轮','骑起来后轻点「抬轮」小抬，按住「抬轮」配合上推摇杆持续翘头'],
  ['V','切换第一、第三人称','点「视角」切换人称'],
  ['中键','按住拖选轮盘，松开确认。轻点后可点选','点或按住「抬轮」，点「视角」或「下车」'],
  ['F 下车','靠边按 F，停稳后下车','靠边点「下车」，等车停稳']
]

// Several bikes share each station. These are pickup locations, not live inventory.
export const cyclingStations=[...new Set(docks.map(dock=>dock.title))]
