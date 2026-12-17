// Anchors on the street-facing side of the rendered meshes, in game units.
// X east, Z south, 1 u = 5 m. The spot is a patch of pavement, not a
// transport stop, interaction zone, navigation target or GPS coordinate.
const anchors=list=>Object.freeze(list.map(point=>Object.freeze(point)))
const spot=(id,place,title,subject,where,compose,story,zone,points,layout,portrait)=>Object.freeze({
  id,place,title,subject,where,compose,story,zone:Object.freeze(zone),layout,
  points:anchors(points),portrait:portrait?anchors(portrait):null,
})

export const spots=Object.freeze([
  // streetData.SPAWN_POINT and way 529086137 in landmarkHeights.
  spot('station','福田站','早班之前','基金大厦','深南大道南侧，福田站出口附近',
    '朝北抬头，把楼身的三段错层叠进画面。',
    '等早班车的那天，我在这里抬起头。楼上的晨光好像比街面早到了几分钟。',
    [-91.55,-195.76,2.30,.26,.125],[[-91,19,-223.53],[-91,7,-223.53],[-91,35.5,-223.53]],'rise',
    [[-91,12.4,-223.53],[-91,5.6,-223.53],[-91,21.4,-223.53]]),
  // South face of the exchange canopy, way 923157986. Stay south of traffic.
  spot('exchange','深南大道','悬空的街层','深交所裙楼','沿福田站南侧人行道向西，留在路南',
    '朝北看，把悬挑裙楼的横边放在画面上半部。',
    '有一层楼从塔身伸了出去。人和车都在往前赶，那道横线却停在半空。',
    [-122.45,-194.34,2.75,.27,.125],[[-121.9,10,-229.24],[-129.5,10,-229.13],[-114.3,10,-229.31]],'wide'),
  // wongteeGeometry: south arch and the hanging sign above the doors.
  spot('wongtee','皇庭广场','等在弧线下','皇庭南门','福华三路北侧，南门花店前的广场',
    '朝北平视，让门楣居中，两侧弧面同时入镜。',
    '说好南门见，朋友却在花店看了半天。回头一找，两个人都笑了。',
    [-1.10,-45.44,1.32,.78,.0696],[[-1.06,.82,-49.47],[-1.91,1.28,-49.37],[-.21,1.28,-49.37]],'arch'),
  // expoLayout: north steps, recessed doors and lintel. Ground-level apron.
  spot('expo','会展中心','台阶的尽头','会展中心北门','北广场中央，留在上楼梯之前的平地',
    '面朝南，让台阶从画面下方一直延伸到门厅。',
    '有人拎着刚印好的手册走下台阶。今天的展览，还在一本本小册子里继续。',
    [-.38,-27,1.84,2.10,.0662],[[-.31,2.55,-12.15],[-.35,.72,-20.50],[-.25,4.89,-12.95]],'stairs'),
  // wongteeLayout.hotelTower: south face. The camera stays across Fuhua 3rd.
  spot('hotel','四季酒店','窗格接力','四季酒店南立面','会展北广场西侧，站在接驳车道以南的铺装上',
    '向北仰拍，让塔楼靠右，左边留一点天空。',
    '入夜后，一扇窗亮了，隔着几层又亮了一扇。远处的人，也有各自的抵达。',
    [-38.5,-35.47,2.30,.78,.0674],[[-38.75,8,-47.43],[-38.75,15.4,-47.43],[-38.75,3.8,-47.43]],'offset',
    [[-38.75,4.65,-47.43],[-38.75,8.05,-47.43],[-38.75,2.95,-47.43]]),
])
const byId=new Map(spots.map(p=>[p.id,p]))
export const spotFor=id=>byId.get(id)

const compass=['北','东北','东','东南','南','西南','西','西北']
export function direction(dx,dz){
  return compass[(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8]
}
export function distanceText(m){
  return m>=1000?(m/1000).toFixed(1)+' 公里':Math.max(1,Math.round(m))+' 米'
}

export function approach(spot,x,z) {
  const [sx,sz,rx,rz]=spot.zone
  const dx=sx-x,dz=sz-z
  const distance=Math.hypot(dx,dz)*5
  const here=(dx/rx)**2+(dz/rz)**2<=1
  const [tx,,tz]=spot.points[0]
  const bearing=direction(here?tx-x:dx,here?tz-z:dz)
  const subjectDistance=Math.hypot(tx-x,tz-z)*5
  return {distance,subjectDistance,here,bearing,label:here?'朝'+bearing+' · 约 '+distanceText(subjectDistance):bearing+' · '+distanceText(distance)}
}
