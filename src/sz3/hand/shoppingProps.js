import {tint} from '../avatar/modeling.js'
import {hexColor} from '../avatar/appearance.js'

// Width at the widest folded edge, in cm. Even a full hand has a gap
// between adjacent parcels. The cords converge gradually inside the fist.
export function bags(m,pack){
  const count=pack.length,pitch=Math.min(11,27.5/count),w=pitch*.421
  for(let i=0;i<count;i++){
    const center=i-(count-1)*.5,x=center*pitch,z=(i%2?1:-1)*.8
    const low=-32.9+(i%3)*1.8,top=low+18.6,d=8.3-(i%2)*.75
    const order=pack[i]
    const paper=tint(hexColor(order.color,'#cc9d63'),.97,0xffedce,.43+(i%3)*.11)
    const gusset=tint(paper,.72)
    const seal=order.variant==='meal'?0xa03123:i%2?0x227569:0x244964
    m.loft([[low,w*.95,d*.97,x,z,.2,.73],[low+.57,w,d,x,z,.21],
      [top-1.52,w*.94,d,x,z,.23],[top,w*.86,d,x,z,.19]],paper,0,16,(q,a,xx,zz,r)=>{
      if(Math.abs(zz)>.91){
        q.z-=Math.sign(zz)*r*.42*(1-Math.abs(xx))
        q.color=gusset
      }
      if(r===3)q.light=.88
    })
    m.loft([[top+.04,w*.76,d*.87,x,z,.25],[top+.09,w*.71,d*.83,x,z,.23]],0x784e3e,0,10)
    for(const s of [-1,1]){
      const front=z+s*d
      // Flat, opaque paper labels avoid sorting between neighbouring bags.
      m.oval(x,low+9,front+s*.04,Math.min(2.2,w*.66),2,.16,seal,0,10,4)
      m.tube([[x-.62,low+8.7,front+s*.22],[x,low+9.5,front+s*.22],
        [x+.65,low+8.7,front+s*.22]],0xfff0ce,0,.14,5)
      const edge=x+s*w*.81
      m.tube([[edge,low+1,z-d*.82],[edge,low+1,z+d*.82]],gusset,0,.082,5)
    }
    const handle=center*.56
    m.tube([[x,top,-5+z],[x*.78,top*.62,-4.9+z],[handle,-.84,-3.23],
      [handle,-.14,-2.55],[handle,-.14,2.55],[handle,-.84,3.23],
      [x*.78,top*.62,4.9+z],[x,top,5+z]],seal,0,.225,6,[1,0,0],2)
  }
}

export function lemonSlices(m){
  for(const s of [-1,1]){
    const x=s*.96,y=-4.64,z=s*3.62
    m.oval(x,y,z,1.97,1.97,.22,0xc0c739,0,16,5)
    m.oval(x,y,z+s*.14,1.71,1.71,.19,0xfff1ae,0,16,5)
    for(let i=0;i<7;i++){
      const a=(i+.36)*Math.PI*2/7
      m.tube([[x,y,z+s*.39],[x+Math.sin(a)*1.55,y+Math.cos(a)*1.55,z+s*.32]],
        0xf8c149,0,.11,5)
    }
    m.oval(-x*1.8,-5.92,z*.94,.61,1.1,.18,0x7e9d4a,0,8,4,.56*s)
  }
}

export function bowl(m){
  // Earthenware bowl, a narrow foot, red band and a softly rolled lip.
  m.loft([[-5.1,4.4,4.4],[-4.65,4.7,4.7],[-4.42,5.4,5.4],[-3.1,6.92,6.92],
    [-.35,8.36,8.36],[1.8,8.98,8.98],[2.64,9.16,9.16],[3.13,9.26,9.26],
    [3.35,9.19,9.19],[3.35,8.76,8.76],[2.82,8.53,8.53]],0xfff1cc,0,28,
    (q,a,x,z,r)=>{if(r===5||r===6)q.color=0xa53e2c})
  m.oval(0,2.95,0,8.52,1.63,8.52,0xfff3d5,0,23,7)
  for(let i=0;i<26;i++){
    const a=i*2.3999632,r=Math.sqrt((i+.5)/26)*7.83
    m.oval(Math.sin(a)*r,4.42-r*r*.015,Math.cos(a)*r,.54,.22,.24,
      i%3===1?0xe9d5aa:0xfff9e8,0,6,3,.18,a)
  }
  for(let i=0;i<4;i++){
    const x=-3.93+i*2.19,z=.7+i*.49
    m.oval(x,4.61,z,1.86,1.27,3.15,0x9d4428,0,11,6,-.27,-.34)
    m.oval(x+.26,5.47,z-.05,1.09,.52,2.28,0xcb6c38,0,9,4,-.27,-.34)
    m.tube([[x-.32,5.83,z-1.7],[x+.12,6,z],[x+.53,5.77,z+1.5]],0xefaa66,0,.13,5)
  }
  for(let i=0;i<3;i++){
    m.oval(4.47+i*.7,4.7,1.98-i*1.9,1.15,.65,2.03,i%2?0x547f32:0x739442,0,9,5,.15,.63)
  }
  m.oval(1.75,4.14,-4.15,2.78,.9,2.14,0xffefd4,0,12,5)
  m.oval(1.7,5,-4.1,1.37,.32,1.32,0xf1aa2e,0,11,4)
}

// Coordinates shared with the hand IK. The morsel is the last index
// range: remove it after the bite without rebuilding the two chopsticks.
export const biteTip=Object.freeze([13.8,1.4,-7.2])
export function chopsticks(m){
  const [x,y,z]=biteTip
  for(const s of [-1,1]){
    m.tube([[-6.9,-.7+s*1.26,3.6,.31],[0,s*.91,0,.3],
      [x,y+s*.32,z,.16]],0xb97638,0,.24,8)
    m.tube([[-6.95,-.7+s*1.26,3.6],[-5.4,-.55+s*1.17,2.83]],0x8f3821,0,.33,7)
  }
  const sticks=m.index.length
  m.oval(x,y,z,1.19,.79,1.04,0xfff5dc,0,9,5)
  m.oval(x-.05,y+.48,z+.02,.92,.49,.9,0xbe572c,0,8,5,-.28)
  return sticks
}
