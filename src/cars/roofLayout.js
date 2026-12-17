// Local, declarative scene data. No URLs, script, material sources or scene deserializers.
// Coordinates are metres on the deck. Only a handful of known primitives reach Three.
const limit = 32 * 1024
const palette = new Set(['graphite', 'stone', 'frame', 'wood', 'ceramic', 'gold', 'white', 'guide'])
const fields = ['kind', 'version', 'slots', 'lift', 'panel', 'boxes', 'discs', 'rings', 'pools', 'signs']
const valid = ok => { if (!ok) throw new Error('本地天台布局无效，请检查 roof.json') }
const number = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi
const point = (x,y,z) => number(x,-22,22) && number(y,0,6) && number(z,-16,16)
const span = v => number(v,.001,16)
const label = v => typeof v === 'string' && /^[\p{L}\p{N} ·_()（）/″’¥↑+.-]{0,64}$/u.test(v)
function rows(data, max, cols, test) {
  valid(Array.isArray(data) && data.length <= max)
  for (const row of data) valid(Array.isArray(row) && row.length === cols && test(...row))
}

export function parseRoofLayout(source) {
  valid(typeof source === 'string' && source.length <= limit)
  let data
  try { data = JSON.parse(source) } catch { valid(false) }
  valid(data?.kind === 'roof-layout' && data.version === 1 && Object.keys(data).every(k => fields.includes(k)))
  rows(data.slots, 12, 3, (x,z,yaw) => point(x,0,z) && number(yaw,-7,7))
  valid(data.lift === null || number(data.lift,-12,-5))
  if (data.panel !== null) rows([data.panel],1,5,(x,y,z,w,h) => point(x,y,z) && span(w) && span(h))
  rows(data.boxes,256,8,(m,x,y,z,w,h,d,a) => palette.has(m) && point(x,y,z) &&
    span(w) && span(h) && span(d) && number(a,-7,7))
  rows(data.discs,8,7,(m,x,y,z,r,h,b) => palette.has(m) && point(x,y,z) && span(r) && span(h) && span(b))
  rows(data.rings,12,4,(m,r,w,y) => palette.has(m) && span(r) && span(w) && w < r && number(y,0,6))
  rows(data.pools,16,4,(x,z,w,h) => point(x,0,z) && span(w) && span(h))
  rows(data.signs,4,8,(title,subtitle,color,x,y,z,w,h) => label(title) && label(subtitle) &&
    typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) && point(x,y,z) && span(w) && span(h))
  return data
}

export async function openRoofBundle(files, openVehicles) {
  const list = Array.from(files)
  const layouts = list.filter(f => /^roof\.json$/i.test(f.name))
  if (layouts.length > 1) throw new Error('一次只能选择一份 roof.json')
  const [file] = layouts
  if (file && !number(file.size,1,limit)) throw new Error('roof.json 应在 32 KB 以内')
  const vehicles = list.filter(f => f !== file)
  if (!vehicles.some(f => /\.glb$/i.test(f.name))) throw new Error('请同时选择本地 GLB 模型，玩家布局请在「天台 MOD」中导入')
  const layout = file ? parseRoofLayout(await file.text()) : null
  const cars = await openVehicles(vehicles)
  if (!cars.length) throw new Error('未找到可展示的模型')
  return {layout, cars}
}
