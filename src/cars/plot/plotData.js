// 天台使用米制坐标。四块地同尺寸，换位或原地转 90° 不会碰到围栏或相邻的住宅。
export const CENTRE_X = -37
export const PAD_SIZE = 7.4
export const SLOTS = [
  { id: 'A', name: '西北', x: CENTRE_X - 4.9, z: -4.6 },
  { id: 'B', name: '东北', x: CENTRE_X + 4.9, z: -4.6 },
  { id: 'C', name: '西南', x: CENTRE_X - 4.9, z:  4.6 },
  { id: 'D', name: '东南', x: CENTRE_X + 4.9, z:  4.6 },
]

export const MODULES = [
  { id: 'home',    name: '阳光一居' },
  { id: 'villa',   name: '露台叠墅' },
  { id: 'studio',  name: '摄影工作室' },
  { id: 'garden',  name: '水景庭院' },
  { id: 'parking', name: '私人车位' },
]

export const STYLES = [
  { id: 'cedar', name: '红杉', color: '#c3895e' },
  { id: 'jade',  name: '青瓷', color: '#57b3a4' },
  { id: 'sand',  name: '暖砂', color: '#e5c991' },
]

// 每个格子仅接收一种已知的实体类型、一个色板和一个整数方向，不使用外部模型路径。
export function readSlot(entry) {
  if (!MODULES.some(m => m.id === entry?.type)) return null
  return {
    type: entry.type,
    style: STYLES.some(s => s.id === entry.style) ? entry.style : STYLES[0].id,
    rotation: Number.isInteger(entry.rotation) ? ((entry.rotation % 4) + 4) % 4 : 0,
  }
}
