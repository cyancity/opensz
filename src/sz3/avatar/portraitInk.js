// At phone size the brow is narrower than a pixel. Integrate coverage of
// two tapered hairs over the pixel footprint instead of changing the whole
// face texture. The 3D face owns the UVs, depth and lighting as before.
export const inkCoverage=`
  uniform vec3 portraitDetail; // output scale, female face, brow attenuation
  float fineLine(float distanceY,float halfWidth,float footprint) {
    float lo=max(distanceY-footprint*.5,-halfWidth);
    float hi=min(distanceY+footprint*.5,halfWidth);
    return max(0.,hi-lo)/footprint;
  }
`

export const fillInk=`
  if (portraitDetail.x>0.) {
    // Evaluate derivatives before the non-uniform face mask.
    float pixel=max(.001,length(vec2(dFdx(faceY),dFdy(faceY))));
    float amount=1.-smoothstep(1.35,4.8,portraitDetail.x/pixel);
    if(amount>0. && faceX<6.2 && faceY>166.4 && faceY<170.55) {
      float female=portraitDetail.y;
      float b=faceX-mix(3.41,3.34,female);
      float centre=169.22+female*.15+step(.5,vMapUv.x)*.043;
      centre+=.07+.12*female+.19*b-.055*b*b-.32*smoothstep(1.,2.35,b);
      float taper=smoothstep(-2.,-1.35,b)*(1.-smoothstep(1.45,2.35,b));
      float width=mix(.48+.30*amount,.38+.38*amount,female);
      float brow=fineLine(faceY-centre,.5*width*taper,pixel)*portraitDetail.z;
      float x=(faceX-mix(3.43,3.29,female))/mix(.977,1.,female);
      float u=x-.22;
      float arch=167.2+(.82-.22*u*u)*mix(.854,1.,female);
      float tail=smoothstep(-1.7,-1.16,x)*(1.-smoothstep(1.15,1.8,x));
      float edge=fineLine(faceY-arch,(.08+.13*amount)*tail,pixel);
      edge*=(.48+.52*smoothstep(.16,.75,abs(x)))*(1.-avatarBlink);
      portraitColor.rgb*=1.-amount*max(.64*brow,.42*edge);
    }
  }
`

// Only the two visible, invited subjects get these per-material values.
// A fresh pose clears the override before the next frame is submitted.
export function portraitFocus(detail,blink){
  return (canvas,exposing=false)=>{
    const side=canvas?Math.max(canvas.width,canvas.height):0
    detail.value.x=Number.isFinite(side)&&side>0?Math.min(1,1280/side):0
    if(exposing&&detail.value.x)blink.value=0
  }
}
