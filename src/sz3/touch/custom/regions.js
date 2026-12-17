import {paddleBounds} from '../../../drive/paddles.js'
import {motorMode} from '../bicycle.js'

// Coordinates match the inset touch panel. Paddles are independently
// positioned against the stock layout, even after moving an action key.
export function fixedRegions(view,base){
  const {width:w,height:h,settings,kind}=view
  const {portrait,assist,handX,handBottom}=base
  const boxes=[]
  const add=(id,left,bottom,width,height)=>boxes.push({id,left,bottom,width,height})
  if(portrait)add('map',w-126,h-145,126,145)
  if(kind==='bicycle'){
    add('meter',handX-89,portrait?handBottom+9:0,178,52)
  }else if(motorMode(kind)&&!assist){
    const {left,right,y}=paddleBounds(w,h,base,settings.mirror)
    for(const x of [left,w-right-44,settings.mirror?w-right-95:left+51])
      add('paddles',x,h-y-24,44,48)
    if(portrait)add('meter',settings.mirror?w-173:0,83,173,78)
    else add('meter',w/2-109,0,218,70)
  }
  return boxes
}
