// 时间单位为场景时钟秒。主路黄灯后留一秒清空，再放行横向车辆和过街行人。
export const SHENNAN_PERIOD=42, FUHUA_PERIOD=36
export function phaseSeconds(stop,seconds,period) {
  const t=(seconds+stop.offset)%period
  return t<0?t+period:t
}
export function mainColor(phase) {
  return phase<24?'green':phase<27?'yellow':'red'
}
export function armColor(phase,period) {
  if(phase<28 || phase>=period-1) return 'red'
  return phase<period-3?'green':'yellow'
}
export function walkColor(phase,period) {
  return phase>=28 && phase<period-2?'green':'red'
}
export const stopLine=(stop,dir)=>stop.x-dir*stop.half
