export const LEFT=1,RIGHT=2,MEAL=4,SEATED=8

export function gripMask(hands,g,now){
  if(!hands?.item||hands.hidden)return 0
  const active=now>=hands.start&&now<hands.start+hands.duration
  if(active&&hands.action==='eat'&&hands.variant==='meal')return LEFT|RIGHT|MEAL
  let mask=(hands.left?LEFT:0)|(hands.right?RIGHT:0)
  if(!mask)mask=(hands.side==='left'||(!hands.side&&hands.item==='bag'))?LEFT:RIGHT
  // Low bags go away where the ground or a seat would be. Deliberate lifts
  // use a higher pose. A greeting temporarily frees the arm opposite a bag.
  if(g?.id==='sit'&&active&&hands.action==='lift')mask|=SEATED
  else if(g?.id==='sit'||g?.id==='crouch'||g?.slide>.02||g?.slideJump>.02)mask&=~LEFT
  if(mask===(LEFT|RIGHT)&&(g?.id==='wave'||g?.id==='like'))mask=LEFT
  return mask
}
