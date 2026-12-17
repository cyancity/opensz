import { outfitById } from './lookbook.js'

// Save only stable identifiers and RGB strings. Geometry lives entirely in the renderer.
export const skinTones=Object.freeze(['#ffe6d7','#fcdcc5','#f5cdb1','#edbd99','#dfa77f','#d19872'])
export const hairColors=Object.freeze(['#24202a','#3b2b28','#654337','#8b4636','#a68459','#535a6a'])
export const trouserColors=Object.freeze(['#35425b','#262936','#596b80','#59665d','#958471','#cbc4af'])
export const hairCuts=Object.freeze([
  ['part','侧分'],['crop','短发'],['bob','齐耳'],['pony','马尾'],
  ['bun','盘发'],['wave','长卷'],['curtain','中分'],['buzz','寸头'],
])
export const defaultAppearance=Object.freeze({
  gender:'male', height:180, build:'normal', skin:skinTones[1], hair:'part',
  hairColor:hairColors[0], pants:trouserColors[0], bag:true, glasses:false,
  look:null,details:true,pack:'sling',
})
export function hexColor(value,fallback){
  return typeof value==='string' && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : fallback
}
export function normalizeAppearance(input){
  const p=input && typeof input==='object' ? input : {}
  const look=outfitById(p.look), d=defaultAppearance
  const female=p.gender==='female'||(p.gender!=='male'&&look?.gender==='female')
  return {
    gender:female?'female':'male',
    height:Number.isFinite(p.height) ? Math.min(200,Math.max(150,Math.round(p.height))) : look?.height??(female?166:d.height),
    build:['slim','normal','athletic'].includes(p.build)?p.build:look?.build??d.build,
    skin:skinTones.includes(p.skin)?p.skin:skinTones[look?.skin]??d.skin,
    hair:hairCuts.some(([id])=>id===p.hair)?p.hair:look?.hair??(female?'pony':d.hair),
    hairColor:hexColor(p.hairColor,hairColors[look?.hairColor]??d.hairColor),
    pants:hexColor(p.pants,look?.pants??d.pants),
    bag:typeof p.bag==='boolean'?p.bag:look?look.carry!=='none':d.bag,
    pack:p.pack==='books'||p.pack==='sling'?p.pack:look?.carry==='books'?'books':'sling',
    glasses:typeof p.glasses==='boolean'?p.glasses:look?.glasses??d.glasses,
    look:look?.id??null, details:p.details!==false,
  }
}

// The bind pose is authored in centimetres on a 180 cm reference rig.
// One world unit is five metres. Height measures the crown, excluding hair.
export const eyeLevel=167.2
export const avatarScale=appearance=>normalizeAppearance(appearance).height/(180*500)
export const eyeHeight=appearance=>eyeLevel*avatarScale(appearance)
