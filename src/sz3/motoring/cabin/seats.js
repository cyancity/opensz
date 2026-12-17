// Measurements are from the public road meshes in cars/registry, in metres,
// not the showroom versions or claims about the real cars. +X is the driver's
// side for a car facing +Z. The traffic shells have a solid, painted beltline.
// Follow that surface with a dark recessed cabin liner, inside the window lip.
// Liner rows: z, centre y, outer y, half-width. Wheel: centre y, z, radius.
const profiles = new Map()
function car(id,x,eye,z,scale,wheel,liner,accent,rear=false){
  profiles.set(id,{id,x,eye,z,scale,wheel,liner,accent,rear})
}

car('city-hatch',.38,1.205,.012,1,[.855,.315,.165],[
  [-1.69,.995,1.026,.697],[-1.28,.978,1.014,.712],[-.55,.934,.974,.745],
  [.25,.923,.951,.742],[.64,.884,.928,.716],[.846,.86,.914,.696],
],0xcf7551,true)
car('city-crossover',.38,1.355,.061,1,[.954,.353,.165],[
  [-1.89,1.09,1.14,.733],[-1.4,1.103,1.145,.767],[-.66,1.036,1.092,.795],
  [.45,.986,1.045,.784],[.85,.961,1.02,.755],[1.052,.95,1.009,.746],
],0x5caeb4,true)
car('gpt-evija',.393,.943,.015,.89,[.715,.323,.145],[
  [-1.14,.855,.876,.576],[-.81,.842,.857,.611],[-.474,.828,.823,.665],
  [.085,.76,.781,.666],[.47,.764,.79,.656],[.759,.767,.8,.626],
],0xe7b144)
car('gpt-m4-f82',.398,1.167,-.032,.98,[.884,.302,.155],[
  [-1.292,.991,.982,.676],[-.835,.975,.972,.708],[0,.946,.951,.731],
  [.425,.953,.951,.722],[.718,.956,.951,.671],
],0x3b9acc,true)
car('gpt-992-gt3',.397,1.067,-.05,.96,[.781,.273,.153],[
  [-1.316,.961,.978,.66],[-.869,.889,.9,.713],[-.73,.867,.877,.718],
  [0,.83,.838,.722],[.433,.82,.838,.708],[.665,.814,.838,.662],
],0xadb7c2)
car('gpt-964-rs',.345,1.053,-.096,.95,[.774,.244,.151],[
  [-1.293,.9,.924,.621],[-.86,.873,.875,.654],[-.719,.863,.855,.66],
  [0,.829,.816,.666],[.366,.823,.827,.652],[.555,.818,.832,.619],
],0xb57a54)
car('gpt-emira',.389,1.015,.009,.945,[.725,.309,.153],[
  [-1.415,.823,.893,.642],[-.905,.777,.854,.671],[-.72,.766,.83,.685],
  [0,.748,.81,.686],[.385,.736,.807,.653],[.6,.73,.805,.612],
],0x92b8d4)
car('gpt-aventador-svj',.415,.921,-.012,.925,[.657,.306,.147],[
  [-1.54,.73,.817,.65],[-1,.686,.788,.683],[-.8,.674,.769,.693],
  [-.2,.652,.745,.696],[.5,.614,.709,.587],[.706,.6,.694,.567],
],0xabc96d)
car('gpt-revuelto',.412,.945,-.003,.929,[.666,.316,.149],[
  [-1.556,.74,.819,.645],[-1,.692,.797,.672],[-.84,.682,.783,.686],
  [-.2,.656,.758,.689],[.54,.62,.704,.585],[.723,.61,.702,.566],
],0xe3834b)
export function seatsFor(modelId){
  const id=modelId==='trial-central'?'city-crossover':modelId==='trial-mintian'?'city-hatch':modelId
  return profiles.get(id)??null
}

export function wheelAt({x,wheel:[y,z,r]},angle){
  const h=r*Math.cos(angle)
  return [x+r*Math.sin(angle),y+.97134*h,z-.2377*h]
}
export const gripAngle=.774

// The passenger turns just slightly towards the driver and sits a little
// lower, further back. The two positions are independent of game identities.
export function sitter(spec,driver){
  const s=spec.scale*(driver?1:.974)
  const x=spec.x*(driver?1:-1), y=spec.eye-(driver?0:.012), z=spec.z-(driver?0:.028)
  const angle=driver?0:.185, c=Math.cos(angle), a=Math.sin(angle)
  function torso(u,v,w){return [x+s*u,y+s*v,z+s*w]}
  function face(u,v,w){return torso(u*c+w*a,v,w*c-u*a)}
  return {x,y,z,s,driver,torso,face}
}
