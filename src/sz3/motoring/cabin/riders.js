import {wheelAt,gripAngle,sitter} from './seats.js'
import {portrait} from './portrait.js'

const ivory=0xffeed6, belt=0x232d39, binding=0x475662

function jacket(g,driver,skin,cloth){
  const border=driver?0x86d9cd:0xf9d49c
  const lining=driver?0x165361:0xa55844
  const side=driver?1:-1
  g.loft(cloth,[[-.492,.17,.12,.037,.52],[-.391,.18,.122,.003,.76],
    [-.278,.198,.123,-.019,.89],[-.226,.207,.112,-.036,.99],
    [-.192,.189,.092,-.049,1.1],[-.171,.146,.075,-.053,1],[-.157,.071,.063,-.048,.77]],14,.82)
  // Neck tilts forward out of the raised collar.
  g.loft(skin,[[-.202,.072,.068,-.038,.68],[-.156,.059,.055,-.023,.74],
    [-.107,.049,.056,-.007,.68],[-.071,.054,.05,.001,.71]],10)
  g.loft(lining,[[-.2,.089,.089,-.031,.68],[-.169,.082,.08,-.036,1],
    [-.14,.082,.077,-.041,1]],12)
  // Contrasting tee with two folded lapels.
  const bib=[[-.359,.002,.13],[-.245,.057,.096],[-.193,.072,.064],[-.166,.052,.049]]
  g.patch(3,bib.length,(i,j)=>{
    const [y,w,z]=bib[j]
    return [(i-1)*w,y,z-(i===1?0:.011),ivory,i===1?1:.8]
  })
  for(const d of [-1,1]){
    const lapel=[[-.364,.002,.132],[-.263,.054,.102],[-.202,.086,.057],
      [-.17,.09,.017],[-.143,.066,-.016]]
    g.patch(3,lapel.length,(i,j)=>{
      const k=d===1?i:2-i,[y,x,z]=lapel[j],w=[.002,.012,.016,.014,.011][j]
      return [d*(x+k*w),y,z-k*.004,k===1?border:cloth,k===0?.81:1.07]
    })
  }
  // The outer shoulder carries a separate woven shoulder strap with fine
  // binding. It wraps behind the neck, never across the face.
  const seam=[[-.462,-.136,.133],[-.396,-.087,.13],[-.316,-.026,.126],
    [-.25,.042,.109],[-.202,.095,.066],[-.177,.132,.015],[-.184,.162,-.068],[-.236,.187,-.139]]
  g.patch(4,seam.length,(i,j)=>{
    const [y,x,z]=seam[j]
    const off=[-.025,-.02,.019,.024][i]
    return [x*side+off,y-.32*off*side,z+(.003-Math.abs(off)*.09),
      i===0||i===3?binding:belt,j>5?.72:1]
  })
}

function arms(g,p,who,skin,cloth){
  for(const d of [-1,1]){
    const basic=[[d*.147,-.226,-.045,.069,.92],[d*.19,-.226,-.015,.068,1.12],
      [d*.21,-.27,.049,.063],[d*.222,-.317,.134,.058,.9]]
    if(!who.driver){
      // Relaxed elbows, forearms folded low above the lap.
      g.tube(cloth,[...basic,[d*.206,-.394,.189,.054,.78],[d*.162,-.435,.243,.048],
        [d*.078,-.46,.296,.04]],8)
      g.oval(skin,d*.044,-.455,.316,.067,.029,.042)
      continue
    }
    const [x,y,z]=wheelAt(p,d*gripAngle)
    const u=(x-who.x)/who.s, v=(y-who.y)/who.s, w=(z-who.z)/who.s
    const wrist=[u+d*.029,v-.027,w-.044]
    const elbowY=Math.min(v-.06,-.263)
    g.tube(cloth,[...basic.slice(0,3),
      [d*.221,elbowY,w*.5,.057,.91],[d*.198,(elbowY+v)*.5-.016,w*.7,.047],
      [...wrist,.039]],9)
    g.tube(0x125668,[[wrist[0]+d*.01,wrist[1]-.011,wrist[2]-.017,.041],
      [...wrist,.041],[wrist[0]-d*.004,wrist[1]+.005,wrist[2]+.009,.038]],8)
    g.tube(skin,[[...wrist,.031,.81],[u+d*.014,v-.014,w-.018,.038],
      [u+d*.008,v,w+.003,.037],[u,v+.015,w+.013,.028]],8)
    // Knuckles wrap around the rim. Thumbs rest on the inside edges.
    for(let i=0;i<3;i++){
      const k=i*.012
      g.tube(skin,[[u-d*.016+d*k,v+.028-k,w+.004,.011],
        [u-d*.019+d*k,v+.014-k,w+.031,.011],[u-d*.018+d*k,v+.002-k,w+.027,.007,.83]],5)
    }
    g.tube(skin,[[u+d*.006,v-.012,w-.02,.017],[u-d*.018,v-.014,w-.012,.015],
      [u-d*.031,v-.004,w+.007,.009]],6)
  }
}

export function rider(g,p,driver){
  const who=sitter(p,driver), skin=driver?0xf5bb90:0xffcdad, cloth=driver?0x2ba9ab:0xe89159
  // Lower rooflines put the occupants in a more reclined, shoulders-up pose.
  const lift=Math.min(.023,(1.0-p.scale)*.28)
  g.space((x,y,z)=>who.torso(x,y+lift,z))
  jacket(g,driver,skin,cloth)
  g.space(who.torso)
  arms(g,p,who,skin,cloth)
  portrait(g,who,skin)
}
