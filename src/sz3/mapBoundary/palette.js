// 取 B+C 皮肤的圆体和中文回退字体。地图标签使用 CSS 像素，DPR 由调用方设置。
export const MAP_FONT = '"YouYuan","幼圆","Arial Rounded MT Bold","PingFang SC","Microsoft YaHei",sans-serif'

const day = {
  land: '#fbf3e6', park: '#cfe8c4', water: '#bfe0f5',
  building: '#e7e0f3', buildingEdge: '#c8badd',
  road: '#ffffff', casing: '#ff8a6c40', tunnel: '#a87278',
  outside: 'rgba(30,34,44,.28)',
  text: '#392e56', green: '#205c42', major: '#823f37', minor: '#615774',
  halo: '#ffffff', rail: '#235988', badge: '#fffdf7',
  ink: '#39315c', glass: '#75d9ed', shade: '#8276cc',
  roof: '#ff8067', light: '#ffdc74', leaf: '#65c78b', forest: '#238979',
}

const night = {
  land: '#1c1838', park: '#193f49', water: '#193562',
  building: '#2a2450', buildingEdge: '#51447b',
  road: '#3ff0ff99', casing: '#3775c540', tunnel: '#bda4ff',
  outside: 'rgba(10,9,28,.48)',
  text: '#fff3cf', green: '#94ffcb', major: '#ffdbb9', minor: '#dfdcff',
  halo: '#110e2b', rail: '#79f8ff', badge: '#241c4a',
  ink: '#161439', glass: '#4ef4ff', shade: '#8670ff',
  roof: '#ff77ac', light: '#ffe774', leaf: '#5affc5', forest: '#2f9ead',
}

// 与 ArtDirector 的 keyAt(minute, 'neon') > .5 一致。
// 只取跨过 .5 的两段，避免从绘图层加载着色器与页面初始化代码。
const sunrise = 300 + 60 * (1 - .5) / (1 - .35)
const sunset = 1080 + 70 * (.5 - .22) / (.72 - .22)

let lastSearch, override
function demoPalette(search) {
  const params = new URLSearchParams(search)
  if (params.get('artdemo') !== '1') return null
  switch (params.get('art') || 'bc') {
    case 'neon': case 'c': return night
    case 'real': case 'a': case 'cozy': case 'b': return day
    case 'bc':
      switch (params.get('t')) {
        case 'night': return night
        case 'morning': case 'dusk': return day
      }
  }
  return null
}

export function mapPalette(minute, search = globalThis.location?.search || '') {
  // ArtSwitch 通过 replaceState 切时段。快进及常规游戏都直接读取游戏分钟。
  if (lastSearch !== search) {
    lastSearch = search
    override = demoPalette(search)
  }
  return override || (minute < sunrise || minute > sunset ? night : day)
}
