// 两批使用同一组世界坐标。雨滴按 1.962 u/s² 下落，触地时正好 age() = 0。
const common=`
  attribute vec4 aOrigin;
  attribute vec4 aShape; // 半径、方向、随机相位、滴落周期
  attribute vec4 aFlow;  // 雨滴源相对落点的水平偏移、檐口、瞬间溅点
  uniform float uTime, uRange, uGain;
  varying vec2 vUv;
  varying float vAlpha;
  float age() {
    return mod(uTime+aShape.z*aShape.w,aShape.w)-sqrt(aOrigin.w/.981);
  }
  float fade() {
    vec3 eye=cameraPosition-aOrigin.xyz;
    float d=length(eye.xz);
    return sqrt(uGain)*smoothstep(.10,.34,length(eye))*(1.-smoothstep(.58*uRange,uRange,d))
                     *(1.-smoothstep(2.6,5.7,eye.y));
  }
`

export const poolVertex=common+`
  uniform float uMotion;
  varying vec3 vEye;
  varying vec4 vPool;
  void main() {
    float c=cos(aShape.y), s=sin(aShape.y);
    mat2 axes=mat2(c,s,-s,c);
    vUv=position.xy;
    vec2 local=vUv*vec2(1.,.51+.30*aShape.z);
    vec3 p=aOrigin.xyz;
    p.xz+=axes*local*aShape.x;
    p.y+=.001; // 5 mm，低于铺装嵌条，避免和砖面共面闪烁。
    vEye=cameraPosition-p;
    vAlpha=fade();
    float t=mix(-1.,age(),uMotion);
    vPool=vec4(t,aShape.z,aFlow.zw);
    if (aFlow.w>.5 && (t<0. || t>.32)) {
      gl_Position=vec4(2.,2.,2.,1.);
    } else {
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }
  }
`

export const poolFragment=`
  varying vec2 vUv;
  varying vec3 vEye;
  varying vec4 vPool;
  varying float vAlpha;
  uniform float uNight;
  float band(float x,float width) {
    return 1.-smoothstep(.0,width,abs(x));
  }
  void main() {
    vec2 p=vUv;
    float t=vPool.x, seed=vPool.y, ledge=vPool.z, spray=vPool.w;
    vec2 q=p*vec2(1.,.51+.30*seed);
    float d=length(q);
    // 小涟漪只在触地处短暂出现。随光向断开亮边，掠射角下渐隐过细的波纹。
    float px=max(.012,fwidth(d));
    float k=6.28318*seed;
    float life=mix(.63+.16*seed,.32,spray);
    float progress=clamp(t/life,0.,1.);
    float front=d-(.015+progress*(.72-.22*progress));
    float wave=step(0.,t)*(1.-smoothstep(.09,1.,progress));
    float glint=wave*band(d,.09+.4*px)*band(t,.105);
    float slope=dot(q,vec2(cos(k),sin(k)))/max(.015,d);
    float ripple=wave*(.26+.74*abs(slope))*min(1.,.079/px)
       *(band(front,.032+px)+.41*band(front+.11,.022+px));
    if (spray>.5) {
      gl_FragColor=vec4(mix(vec3(.84,.95,1.),vec3(1.,.74,.42),uNight),
        vAlpha*min(.63,.64*glint+.40*ripple)*(1.-smoothstep(.68,.92,length(p))));
    } else {
      // 湿边沿铺砖渗开，低频轮廓、断续的小水洼和碎光均由每块自己的相位决定。
      float grain=sin(14.*p.x+5.*p.y+k)*sin(16.*p.y-3.*p.x+k);
      vec2 warped=p+vec2(.094*sin(5.*p.y+k),.138*sin(4.*p.x-k))+.032*grain;
      float r=length(warped+vec2(.11,.07));
      float lobes=length((warped-vec2(.38,.17-.36*seed))*vec2(1.14,1.46))+.19;
      r=min(r,lobes);
      float spot=length((p-vec2(.52-.84*seed,-.62))*vec2(.89,1.7))+.474;
      r=min(r,spot);
      float edge=(1.-smoothstep(.59,.88,r))*(1.-smoothstep(.80,.985,length(p)));
      float core=1.-smoothstep(.46,.61,r);
      // 反射弧随观察方向滑动。保留砖面明暗和缝隙，不复制场景或采样屏幕。
      vec3 eye=normalize(vEye);
      vec2 axis=eye.xz/max(.001,length(eye.xz));
      float along=dot(q,axis);
      float across=dot(q,vec2(-axis.y,axis.x));
      float broken=sin(54.*along+2.2*grain+k);
      float line=across+.034*broken+.062*ripple+.21*eye.x;
      float opening=smoothstep(-.36,.42,line+.15*eye.z+.11*grain);
      float grazing=1.-smoothstep(.08,.84,eye.y);
      float gleam=(band(line-.16,.143)+.48*band(line+.23,.055))*(.69+.31*broken);
      vec3 ink=mix(vec3(.026,.055,.074),vec3(.006,.014,.03),uNight);
      vec3 sky=mix(vec3(.46,.69,.89),vec3(.045,.135,.24),uNight);
      vec3 glow=mix(vec3(.91,.99,1.),vec3(1.,.51,.18),uNight);
      vec3 sheen=mix(ink,sky,(.14+.64*opening)*(.54+.46*grazing));
      sheen=mix(sheen,vec3(.018,.137,.146),.47*ledge*(1.-opening));
      sheen=mix(sheen,glow,gleam*(.33+.35*ledge+.27*uNight));
      vec3 tint=mix(ink,sheen,core);
      float rim=band(r-.53,.048)*(.17+.83*opening)*min(1.,.08/px);
      tint+=glow*(rim*.29+ripple*.76+glint);
      float alpha=edge*(.42+.32*core+.11*gleam+.12*ripple);
      gl_FragColor=vec4(tint,vAlpha*min(.84,alpha));
    }
    #include <colorspace_fragment>
  }
`

export const dropVertex=common+`
  uniform float uHeight;
  void main() {
    float silk=position.z;
    float h=aOrigin.w;
    float seed=aShape.z;
    float fall=age()+sqrt(h/.981);
    float y=h-.981*fall*fall;
    // 高档的第二条是错相下落的风雨丝。与檐滴错开，抵达地面即消失。
    float phase=fract(uTime*(1.14+seed*.48)+seed*7.);
    if (silk>.5) y=h*(1.-phase);
    float up=max(0.,y);
    vec3 p=aOrigin.xyz;
    p.xz+=aFlow.xy*up/h;
    p.y+=up;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    // 用世界空间的窄带做深度检测。按视距保持约一像素的亮芯，
    // 近处限制拖尾的投影长度，远处不让亚像素采样吞掉雨线。
    float pixel=2.*max(.04,-mv.z)/(max(1.,uHeight)*projectionMatrix[1][1]);
    float tail=min(mix(.048,.182,silk),pixel*mix(8.,21.+10.*seed,silk));
    float lift=min(h-up,tail*(position.y*.5+.5));
    p.y+=lift;
    p.xz+=aFlow.xy*lift/h;
    vec2 right=vec2(viewMatrix[0][0],viewMatrix[2][0]);
    float width=clamp(pixel*mix(1.55,1.14,silk),.001,.036);
    p.xz+=right*(position.x*width+silk*.032*(seed-.5));
    vAlpha=fade()*smoothstep(.17,.44,-mv.z)*step(0.,y)
          *(1.-smoothstep(.86*h,h,y))*mix(.86,.57,silk);
    vUv=position.xy;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`

export const dropFragment=`
  varying vec2 vUv;
  varying float vAlpha;
  uniform float uNight;
  void main() {
    float bead=(1.-smoothstep(.07,1.,abs(vUv.x)))*(1.-smoothstep(-.6,1.,vUv.y));
    vec3 tint=mix(vec3(.76,.93,1.),vec3(1.,.81,.56),uNight);
    gl_FragColor=vec4(tint,vAlpha*bead);
    #include <colorspace_fragment>
  }
`
