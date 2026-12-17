import {wheelAt} from './seats.js'

const base=0x171f2a, pad=0x354152, edge=0x566578, alloy=0x929faf
const wheel=0x141822
const stitch=0x9faeb9

function deck(g,p){
  const {liner,accent}=p
  // Centre console shadow, flatter tray, padded sill and door cap.
  const bands=[
    [0,0,.82],[.18,0,.64],[.42,.03,.72],[.55,.09,.69],[.8,.72,.82],
    [.92,1,1],[.954,1,.82],[.96,1,.41],[1,1,.59],[1,1,.38],
  ]
  const row=(i,j)=>{
    const [z,low,high,w]=liner[j],k=bands.length-1-i
    const [t,m,l]=bands[Math.abs(k)]
    const drop=Math.abs(k)===bands.length-1?.057:0
    return [Math.sign(k)*t*w,low+(high-low)*m-drop,z,base,l]
  }
  g.patch(2*bands.length-1,liner.length,row)
  for(const d of [-1,1]){
    g.patch(3,liner.length,(i,j)=>{
      const [z,,y,w]=liner[j],k=d===1?i:2-i
      return [d*(.944+k*.006)*w,y+[.001,.005,.002][k],z,k===1?accent:alloy,.81]
    })
  }
  // Fabric dash across the front and a narrow brushed-metal vent.
  const a=liner.at(-3), b=liner.at(-2)
  const z=b[0]-.03
  const y=b[1]+.03*Math.max(0,(a[1]-b[1])/(b[0]-a[0]))
  const width=b[3]*.81
  g.loft(pad,[[y-.064,width,.091,z,.51],[y+.008,width,.088,z,.87],
    [y+.029,width*.97,.071,z,.96],[y+.035,width*.91,.056,z,1]],14,.48)
  const lip=[[-width*.9,y+.016,z-.086,.005],[-.17,y+.019,z-.09,.006],
    [.17,y+.019,z-.09,.006],[width*.9,y+.016,z-.086,.005]]
  g.tube(alloy,lip,5)
  for(const s of [-1,1]){
    const mid=s*.187
    // The windshield base sits lower than the side bolsters.
    for(const dz of [-.018,.003,.024]){
      g.tube(base,[[mid-.123,y+.036,z+dz,.004],[mid+.123,y+.036,z+dz,.004]],4)
    }
  }
}

function bucket(g,p,sign){
  const {x,eye,z,scale,accent}=p
  const back=Math.min(-.222,z-.206)
  g.space((u,v,w)=>[sign*x+u*scale,eye+v*scale,back+w*scale])
  // A softly bevelled shell with outer bolsters, a seam facing the rear
  // window and a separated head pad on two posts.
  g.loft(base,[[-.472,.2,.076,.072,.55],[-.315,.224,.081,.027,.82],
    [-.166,.225,.064,-.026,1],[-.116,.183,.056,-.039,1],[-.105,.139,.046,-.04,.85]],12,.5)
  for(const d of [-1,1]){
    g.loft(pad,[[-.41,.036,.059,.101,.64,d*.199],[-.235,.049,.068,.047,.96,d*.20],
      [-.165,.044,.058,.009,1,d*.196],[-.119,.022,.041,-.02,.83,d*.162]],8,.78)
    g.tube(accent,[[d*.23,-.362,.105,.005],[d*.24,-.229,.073,.006],
      [d*.226,-.162,.032,.006],[d*.167,-.115,.003,.005]],5)
    g.tube(alloy,[[d*.059,-.13,-.041,.009],[d*.059,-.043,-.047,.008]],6)
  }
  g.loft(edge,[[-.082,.095,.038,-.043,.59],[-.065,.124,.057,-.043,.74],
    [.035,.119,.057,-.054,1],[.062,.107,.046,-.056,1],[.069,.08,.033,-.057,.95]],12,.47)
  g.loft(pad,[[-.079,.092,.024,-.077,.62],[-.06,.117,.039,-.079,.84],
    [.038,.111,.037,-.086,1],[.059,.093,.025,-.085,.96]],10,.61)
  g.tube(stitch,[[-.09,-.009,-.115,.0027],[0,-.01,-.122,.003],[.09,-.009,-.115,.0027]],4)
  if(p.rear){
    // Only the taller cabins have space for the second row.
    const h=p.id==='city-crossover'?1.274:p.id==='city-hatch'?1.135:1.094
    const zz=p.id==='city-crossover'?-1.245:p.id==='city-hatch'?-1.189:-1.046
    g.space((u,v,w)=>[u+sign*x,v+h,w+zz])
    g.loft(base,[[-.21,.156,.074,0,.63],[-.112,.128,.067,-.025,.8],
      [.006,.122,.052,-.041,1],[.023,.097,.043,-.042,.83]],10,.46)
  }
  g.space(null)
}

export function trim(g,p){
  deck(g,p)
  for(const s of [-1,1])bucket(g,p,s)
  const rim=Array.from({length:29},(_,i)=>[...wheelAt(p,i*Math.PI/14),.018,i===0?1.1:1])
  g.tube(wheel,rim,7,true)
  const [y,z,r]=p.wheel
  for(const d of [-1,1]){
    g.tube(pad,[[p.x,y,z,.019],[p.x+d*r*.74,y+.004,z,.014],[p.x+d*r,y+.01,z,.023]],6)
  }
  g.oval(wheel,p.x,y,z,.062,.046,.032)
  g.tube(p.accent,[[p.x-.012,y+.97134*r,z-r*.2377,.0188],[p.x+.012,y+.97134*r,z-r*.2377,.0188]],6)
}
