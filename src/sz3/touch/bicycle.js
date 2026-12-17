import {touchLayout} from './layout.js'

// A bicycle keeps walk physics and both axes of the movement stick. Only
// powered vehicles use single-hand mode, tilt steering or a horizontal bar.
export function touchMode(drive){
  if(drive.mode==='drive'&&drive.vehicle)return drive.vehicle.kind
  return drive.mode==='walk'&&drive.bicycle?'bicycle':'walk'
}
export const motorMode=kind=>kind!=='walk'&&kind!=='bicycle'
export const vehicleAvailable=(around,restricted)=>around.bicycle||around.vehicle&&!restricted

// Reuse the five nearest slots of the familiar walking cluster. In portrait
// they form a column; in landscape the exit stays at the top of the arc.
export const bikeKeys=Object.freeze([
  {slot:'left',code:'Space',label:'刹车',icon:'brake',description:'按住刹车，松开继续骑行',holdKey:true,main:true,accent:true},
  {slot:'run',placeAt:'right',code:'ShiftLeft',label:'冲刺',icon:'sprint',description:'向前推摇杆，同时按住冲刺',holdKey:true},
  {slot:'right',placeAt:'gesture',code:'KeyC',label:'抬轮',icon:'lift',description:'骑行时轻点小抬，按住持续翘头',holdKey:true},
  {slot:'view',code:'KeyV',label:'视角',icon:'view',description:'切换第一和第三人称视角'},
  {slot:'car',placeAt:'run',code:'KeyF',label:'下车',icon:'exit',description:'停稳并在安全处下车'},
].map(Object.freeze))

export function controlLayout(w,h,prefs,kind){
  if(kind!=='bicycle')return touchLayout(w,h,prefs,motorMode(kind))
  const layout=touchLayout(w,h,prefs,false)
  const buttons={}
  for(const {slot,placeAt} of bikeKeys){
    const rect=layout.buttons[placeAt||slot]
    // At maximum button size in narrow portrait, keep the floating-stick
    // start zone clear of the brake, without shrinking the stick itself.
    const free=w-layout.zone.width
    const edge=prefs.mirror?rect.left:w-rect.left-rect.width
    const size=Math.max(44,Math.min(rect.width,Math.floor(free-edge-4)))
    buttons[slot]=size===rect.width?rect:{...rect,width:size,height:size,
      left:prefs.mirror?edge:w-edge-size,bottom:rect.bottom+(rect.width-size)/2}
  }
  return {...layout,buttons}
}
