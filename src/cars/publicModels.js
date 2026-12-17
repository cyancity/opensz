// 公开版通用展车。保留旧存档的两个车型键，不读取任何外部模型或贴图。
import { coachwork, roadPlates } from './models/vehicleKit.js'
import { mergeStatic } from '../perf/merge.js'

const bodies=[
  {
    name:'城市两厢',color:0xc34835,radius:.298,axles:[-1.314,1.216],floor:.142,
    mirror:[.61,.936],posts:[-1.08,-.18],roof:[2,5],
    wheel:{width:.205,ratio:.725,color:0x939fae,count:5,split:.12,brake:0x596472},
    body:[[-2,.792,.92,.938],[-1.82,.864,.978,1.01],[-1.31,.905,.963,.992],
      [-.55,.896,.912,.953],[.25,.899,.901,.928],[.94,.89,.825,.889],
      [1.25,.903,.801,.86],[1.76,.847,.721,.77],[2.006,.775,.645,.67]],
    cabin:[[-1.89,.718,.936,.666,.987],[-1.72,.765,.954,.686,1.272],
      [-1.46,.79,.956,.679,1.345],[-.82,.803,.953,.678,1.396],
      [-.25,.8,.936,.692,1.407],[.266,.796,.901,.687,1.354],
      [.859,.757,.856,.713,.962],[1.047,.737,.838,.72,.855]],
  },
  {
    name:'纯电跨界 SUV',color:0x407e85,radius:.356,axles:[-1.44,1.45],floor:.187,
    mirror:[.78,1.016],posts:[-1.39,-.248],roof:[2,5],pano:true,cladding:true,
    wheel:{width:.255,ratio:.682,color:0x455366,count:9,sweep:.19,breadth:.145,brake:0x9eabb4},
    body:[[-2.365,.819,.93,.982],[-2.121,.911,1.065,1.114],[-1.441,.953,1.082,1.119],
      [-.66,.94,1.015,1.071],[.45,.936,.964,1.024],[1.103,.946,.923,.984],
      [1.46,.952,.898,.961],[1.967,.919,.808,.872],[2.367,.824,.715,.763]],
    cabin:[[-2.172,.783,1.029,.739,1.07],[-1.931,.826,1.071,.71,1.358],
      [-1.482,.854,1.085,.698,1.498],[-.882,.854,1.034,.704,1.568],
      [-.18,.853,.998,.717,1.574],[.392,.844,.972,.727,1.49],
      [1.134,.809,.934,.747,1.052],[1.242,.791,.922,.756,.946]],
  },
]

function interior(T,{root,black,carbon,silver,light,paint},ev) {
  const add=(g,m,x,y,z)=>{
    const mesh=new T.Mesh(g,m)
    mesh.position.set(x,y,z);root.add(mesh)
    return mesh
  }
  const lift=ev ? .118 : 0
  const block=(m,x,y,z,w,h,d)=>add(new T.BoxGeometry(w,h,d),m,x,y+lift,z)
  // 仪表台、空调出风口、方向盘及底部辐条，留出驾驶席取景空间。
  block(black,0,.722,.655,1.37,.234,.252)
  block(carbon,0,.851,.647,1.34,.062,.247)
  block(silver,0,.767,.516,1.316,.018,.031)
  block(black,0,.867,.5,.338,.217,.041).rotation.x=-.12
  block(carbon,0,.867,.474,.31,.19,.018).rotation.x=-.12
  for(let i=0;i<5;i++)block(i===1?light:paint,-.111+i*.056,.864,.452,.033,.029,.007)
  add(new T.TorusGeometry(.165,.017,8,32),black,.38,.788+lift,.315).rotation.x=-.24
  block(black,.38,.786,.312,.15,.082,.061)
  block(carbon,.38,.79,.315,.32,.032,.03)
  block(silver,.38,.711,.29,.03,.133,.018).rotation.x=-.24
  block(carbon,0,.311,-.29,.21,.166,1.26)
  block(carbon,0,.353,-1.028,1.342,.152,.431)
  block(black,0,.597,-1.237,1.322,.484,.124).rotation.x=-.15
  for(const side of [-1,1]) {
    block(carbon,side*.382,.345,.013,.458,.142,.46)
    block(black,side*.382,.641,-.246,.432,.573,.132).rotation.x=-.15
    block(carbon,side*.382,.986,-.301,.242,.192,.123)
    block(carbon,side*.371,.913,-1.256,.21,.143,.111)
  }
}

function make(T,i,fine) {
  const spec=bodies[i]
  const {root,black,carbon,silver,light,red,band,face,line,side}=coachwork(T,{
    ...spec,pearl:fine,cockpit:interior,
  })
  const y=i ? .686 : .583
  const tail=i ? .788 : .748
  band(1,black,[[-.656,.22,.313],[-.537,.188,.375],[.537,.188,.375],[.656,.22,.313]],.021)
  band(-1,carbon,[[-.72,.199,.302],[-.42,.182,.236],[.42,.182,.236],[.72,.199,.302]],.02)
  if(i) {
    band(1,light,[[-.688,y-.015,y+.008],[0,y-.035,y-.012],[.688,y-.015,y+.008]],.028)
    band(-1,red,[[-.718,tail,tail+.041],[0,tail-.015,tail+.024],[.718,tail,tail+.041]],.023)
  } else {
    band(1,black,[[-.449,.502,.621],[-.31,.451,.623],[.31,.451,.623],[.449,.502,.621]],.022)
    line(silver,.011,[face(1,-.42,.566,.034),face(1,0,.545,.034),face(1,.42,.566,.034)])
  }
  for(const s of [-1,1]) {
    band(1,carbon,[[s*.42,y-.08,y+.038],[s*.688,y-.074,y+.051],[s*.757,y-.026,y+.055]],.036)
    band(1,light,[[s*.443,y-.023,y+.019],[s*.668,y-.028,y+.03],[s*.734,y-.016,y+.034]],.048)
    band(-1,red,[[s*.482,tail-.034,tail+.06],[s*.677,tail-.05,tail+.093],[s*.763,tail-.158,tail+.075]],.029)
    line(silver,.009,[side(s,-1.536,tail+.105),side(s,-.136,tail+.054),side(s,.922,y+.144)])
    for(const z of [-.949,.086])line(carbon,.017,[side(s,z,tail+.027),side(s,z+.132,tail+.027)])
    if(i)line(silver,.021,[[s*.615,1.562,-1.366],[s*.625,1.603,-.406],[s*.615,1.552,.214]])
  }
  if(fine)roadPlates(T,root,i?'纯电展车':'城市展车',spec.body.at(-1)[0]+.039,.428,spec.body[0][0]-.035,.452,!!i)
  return root
}

export default [
  {id:'city-hatch',variant:'五门两厢',parts:'珊瑚红 / 17″ 双五辐轮毂 · 四缸汽油动力',sound:'fit-spoon'},
  {id:'city-crossover',variant:'五座纯电',parts:'海湾青 / 19″ 轮毂 · 全景车顶 · 贯穿式尾灯',sound:'modely-ev'},
].map((row,i)=>({
  ...row,title:bodies[i].name,name:bodies[i].name,brand:'城市系列',era:'现代',
  color:'#'+bodies[i].color.toString(16),procedural:true,
  build:T=>make(T,i,true),buildTraffic:T=>make(T,i,false),
  preview(T,lod) {
    const root=make(T,i,lod===0)
    const {group}=mergeStatic(root)
    root.traverse(node=>node.geometry?.dispose())
    return group
  },
}))
