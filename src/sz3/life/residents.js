// Fictional adults. Coordinates are centres of activity, never spawn
// positions. The existing street simulation chooses the actual safe footway.
// IDs preserve the names and ages previously generated at these numbers.
import {expoArrival} from '../geo/expoMetro.js'
const daily='每天',weekdays='工作日',weekends='周末'
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
function local(id,name,age,look,role,place,x,z,radius,days,hours,trait,greeting,story,route) {
  const times=hours.map(([start,end])=>Object.freeze([Math.round(start*60),Math.round(end*60)]))
  const shift=days+' '+times.map(([start,end])=>clock(start)+'–'+clock(end)).join('、')
  return Object.freeze({id:String(id),name,age,look,role,place,x,z,radius,days,
    times:Object.freeze(times),trait,greeting,story,route,shift})
}

// The station, shelter and shopping areas follow streetData, avenue/axis,
// locations and life/contracts. Times are game hours, not opening hours.
export const residents=Object.freeze([
  local(8573003,'黄峰',58,'north','早班保安','福田站南侧',-91.55,-195.51,13,daily,[[6,14]],
    '稳重，认路看出入口','刚巡完一圈。要找哪个出口？',
    '我每天巡到站口，先看看地上有没有人落下的伞。','先看出口牌，别着急。'),
  local(8573008,'高思齐',42,'metro','通勤志愿者','福田站公交站',-99,-195.6,13,weekdays,[[7,10],[16.5,19.5]],
    '耐心，爱帮人理清换乘','赶车吗？我帮你理理方向。','我把换乘画成小箭头，第一次来的人一眼就能懂。','先认站名，再认方向。'),
  local(8573002,'冯梓言',58,'rain','早餐店阿姨','福田站便民店附近',-94,-195.5,10,daily,[[5.5,10.5]],
    '热心，习惯带保温杯','趁热吃点东西，别光顾着赶路。','熟客一来，我就知道他今天要咸口饭团还是甜豆浆。','慢点走，别洒了早茶。'),
  local(8573019,'吴嘉树',55,'bay','夜班巡楼员','福田站南侧',-91.55,-195.51,14,daily,[[21,5.5]],
    '寡言，夜里爱看窗灯','我值夜班，你也刚忙完？','凌晨最先亮起来的那几扇窗，往往是做早餐的人。','夜里认亮着的站牌。'),
  local(8573029,'陈家伟',45,'finance','风控分析师','投资大厦公交站',-133,-194.8,14,weekdays,[[7.5,9.5],[17.5,20]],
    '谨慎，习惯列清单','我刚把今天的清单对完。','有的事算得出概率，偏偏哪趟车有座总猜不准。','咱们先找个参照物。'),
  local(8573005,'邓景行',39,'developer','软件工程师','平安金融中心附近',-80.5,-56,16,weekdays,[[8,10],[12,14],[18,21]],
    '慢热，偶尔说冷笑话','出来走两步，脑子才转得动。','昨天卡了半天的问题，出门买水时突然想通了。','我分两步说。'),
  local(8573034,'罗佩珊',38,'summit','会务统筹','会展中心站 D 口附近',...expoArrival.pos,16,daily,[[7.5,11],[15,19]],
    '干练，记得每块指示牌','刚把日程表送过去，你也去看展吗？','每回收展我都留一枚空白胸卡，写下当天的趣事。','站和展馆要分清。'),
  local(8573007,'叶海波',23,'skater','自由行游客','会展中心站附近',23,-82.8,14,weekends,[[10,17.5]],
    '好奇，爱收集车票','第一次来福田，你也在逛吗？','我把走过的街口画在本子上，回去就能讲给朋友听。','我也刚看过地图。'),
  local(8573010,'梁慧文',38,'studio','展陈设计师','皇庭广场北侧',-6,-82.3,14,weekdays,[[9,12],[14.5,18.5]],
    '细心，喜欢观察橱窗','我在找一块适合放展板的空地。','好看的橱窗得留点空白，路过的人才愿意停下来。','我习惯先认大楼。'),
  local(8573038,'秦珊',33,'gallery','花艺师','皇庭广场北侧',-10,-82.3,13,daily,[[7,11.5],[16,18.5]],
    '爽朗，认得很多植物','刚包好一束花，出来透口气。','簕杜鹃最抢眼的那几片是苞片，真正的花小得很。','沿途可以看看花。'),
  local(8573025,'蔡雨晴',24,'ferry','外卖骑手','购物公园北侧',-119,-80.4,15,daily,[[11,14],[17,21]],
    '利落，记路靠树荫','我在等下一单，问路尽管说。','我记得这条路上哪棵树的影子刚好够停一辆车。','我跑单常看地图。'),
  local(8573001,'徐以恒',39,'vinyl','咖啡师','购物公园北侧',-123,-80.3,14,daily,[[8,11],[14,17]],
    '健谈，爱收集杯套','刚试了新豆子，闻着像橘子。','我把熟客画在杯套上的小太阳贴满了一整面柜门。','先记住这个路口。'),
  local(8573011,'叶书禾',51,'editor','书店编辑','会展中心站西侧',9,-82,13,daily,[[11.5,14],[18,20]],
    '温和，爱读短篇','出来散个步，顺便想想书名。','坐地铁读小说最怕到站时还剩最后一页。','我把地名说慢点。'),
  local(8573000,'马以恒',41,'pier','建筑摄影师','市民广场花带',-10,-187,16,daily,[[6,9.5],[16.5,19.5]],
    '安静，留意光影','我在等楼影移过花带。','同一条街我拍过四季，最好看的是雨后那一小会儿。','先把视线放远。'),
  local(8573035,'王颖',55,'tennis','晨练领队','市民广场公交站',44,-196.6,16,daily,[[5.5,9]],
    '爽快，常带朋友快走','刚走完一圈，来歇歇脚。','我带队时让走得最慢的人定节奏，一个人也不落下。','咱们量力慢走。'),
  local(8573016,'江安宁',24,'radio','播客编辑','岗厦北公交站',133,-200.1,15,weekdays,[[8,10],[17,20]],
    '好奇，喜欢听城市的声音','我在听两班车之间的声音。','车一开走，树上的鸟声就冒出来了，像有人推高了音量。','听我慢慢说。'),
  local(8573027,'张宁安',31,'cycle','生鲜配送员','岗厦片区',100,-84.2,15,daily,[[6.5,11.5],[15,18]],
    '务实，最在意准时','刚送完一车菜，准备歇一会儿。','最怕把葱压坏，所以我总把它们留到最后才装。','先把方向对准。'),
  local(8573033,'许清和',29,'track','跑步教练','香蜜湖步道',-490,-154.8,18,daily,[[6,9],[17.5,21.5]],
    '开朗，跑步也不爱赶时间','刚热完身，准备慢跑。','我跑完步会多走一小段，听自己把呼吸放慢。','走累了就歇会儿。'),
  local(8573013,'郑夏青',47,'oldtown','园艺师','深南香蜜立交附近',-688,-118.3,17,daily,[[6.5,11],[15,17.5]],
    '细致，喜欢记录新芽','刚看完绿篱，新芽冒出来了。','我会在小本子上记下每年第一次看到新芽的日子。','过路口记得看灯。'),
  local(8573018,'谢思源',34,'ridge','公交场站调度员','竹子林公交站',-937,-72.8,17,daily,[[5,8.5],[18.5,23.5]],
    '沉稳，记得沿途站名','刚和同事交完班。要问路吗？','一天快结束时，看到最后一位乘客下车，我才松口气。','先认清站点再出发。'),
])
const directory=new Map(residents.map(p=>[p.id,p]))
export const residentById=id=>directory.get(id)

export function onShift(p,day,minute) {
  if(!p || !Number.isInteger(day) || day<1 || !Number.isFinite(minute) || minute<0 || minute>=1440)return false
  for(const [start,end] of p.times){
    const midnight=end<start
    if(midnight?minute>=end&&minute<start:minute<start||minute>=end)continue
    const previous=midnight&&minute<end?1:0
    const workday=(day-1-previous+7)%7<5
    if(p.days===daily || (p.days===weekdays)===workday)return true
  }
  return false
}

// Refresh occupancy only at the crowd's existing half-second respawn pass.
// A shift ending never retires an actor. Every existing conversation,
// recovery animation and invitation keeps its original pedestrian slot.
export function createRoster() {
  const taken=new Set(),available=[]
  function begin(walkers,count,day,minute) {
    taken.clear()
    available.length=0
    for(let i=0;i<count;i++){
      const n=walkers[i]
      if(!n.placed)continue
      if(n.residentId)taken.add(n.residentId)
      if(n.friendId)taken.add(n.friendId)
    }
    for(const p of residents)if(onShift(p,day,minute)&&!taken.has(p.id))available.push(p)
  }
  function assign(n) {
    delete n.residentId
    let nearest=null,best=Infinity
    for(const p of available){
      if(taken.has(p.id))continue
      const d=(p.x-n.x)**2+(p.z-n.z)**2
      if(d<=p.radius*p.radius&&d<best){nearest=p;best=d}
    }
    if(!nearest)return null
    n.residentId=nearest.id
    taken.add(nearest.id)
    return nearest
  }
  return {begin,assign}
}
