import {residentById} from '../../life/residents.js'

// Add only the existing street mesh's accessories. Keep the lookbook, seed,
// dye, measurements and saved look unchanged. A passer-by may wear the same
// clothes, and an old card may have a different outfit under the same ID.
const signatures=new Map([
  ['rain',     {streetCarry:2}],       // breakfast, drink in hand
  ['bay',      {extra:2}],             // patrol cap
  ['finance',  {extra:1}],             // dark frames
  ['developer',{bag:1}],               // commuter satchel
  ['gallery',  {streetCarry:3}],       // paper wrap
  ['ferry',    {bag:1}],
  ['vinyl',    {streetCarry:2}],       // iced drink
  ['pier',     {bag:1,bottom:1}],      // field bag and loose trousers
  ['oldtown',  {extra:2}],             // sun cap
])

export function dressResident(style,id,look){
  if(look===style.look&&residentById(String(id))?.look===look){
    const details=signatures.get(look)
    if(details)Object.assign(style,details)
  }
  return style
}
