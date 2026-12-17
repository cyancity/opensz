// The IDs are persistent. An outfit specifies a cut, not a reference to a
// live mesh. Both the editor and street crowd can sample the same wardrobe.
export const categories=Object.freeze(['职场','校园','运动','时尚','通勤'])

const entries=[]
function section(gender,category){
  return (id,name,caption,cut,bottom,shoe,detail,carry,hair,height,build,skin,hairColor,glasses,top,pants,lining,accent)=>{
    entries.push(Object.freeze({
      id,name,caption,category,gender,cut,bottom,shoe,detail,carry,hair,
      height,build,skin,hairColor,glasses,top,pants,lining,accent,
      card:entries.length,
    }))
  }
}

let look=section('female','职场')
look('summit','会展晨光','长西装 · 丝巾','blazer','wide','loafer','silk','none','bun',169,'normal',2,1,false,
  '#2b4058','#39526b','#f4ede1','#cf7354')
look('editor','香蜜编辑','短粗花呢 · 珍珠','tweed','flare','loafer','pearl','none','bob',165,'slim',1,2,false,
  '#e6d6bd','#3c343b','#fff2df','#604f4a')
look('studio','设计工坊','翻领衬衫 · 工牌','shirt','straight','court','badge','none','wave',171,'normal',3,0,true,
  '#8cbcc8','#eddfc7','#ecf1ed','#1b6178')

look=section('female','校园')
look('library','南山书院','菱格背心 · 蝴蝶结','vest','pleat','loafer','bow','books','pony',164,'normal',1,1,true,
  '#7b4853','#394354','#f9edd8','#d7a369')
look('radio','荔园电台','棒球夹克 · 耳机','varsity','cuff','court','phones','none','bob',167,'athletic',2,0,false,
  '#245f58','#6584a9','#f4e6cb','#f2b653')
look('study','大学城晚课','宽松连帽衫 · 书包','hoodie','fit','runner','none','books','bun',162,'slim',3,1,false,
  '#c7b3d5','#454157','#eee5f4','#855e91')

look=section('female','运动')
look('tennis','莲花山网球','撞色球衣 · 百褶裙裤','polo','pleat','court','visor','none','pony',172,'athletic',3,1,false,
  '#f4f2e5','#e8ebdf','#165f54','#e99a3f')
look('dawn','深圳湾晨跑','拼色速干衫 · 跑裤','sprint','shorts','runner','band','none','bun',166,'athletic',4,0,false,
  '#da633c','#293a50','#f6c855','#fff4df')
look('climb','梧桐轻登','冲锋衣 · 束脚裤','shell','jog','hiker','cap','books','pony',169,'normal',2,2,true,
  '#4d857a','#434c4c','#d5c584','#dacfbf')

look=section('female','时尚')
look('gallery','画廊午后','镶边开衫 · 珍珠','cardigan','flare','loafer','pearl','none','wave',170,'slim',1,1,false,
  '#bd6670','#efe0c1','#f7e9da','#541f39')
look('oldtown','南头漫游','牛仔短夹克 · 相机','denim','wide','court','camera','none','bob',163,'normal',2,3,false,
  '#547397','#c7ac80','#f7f1df','#d79d52')
look('oct','华侨城夜场','高领针织 · 长靴','rib','skort','boot','chain','none','curtain',174,'slim',2,0,false,
  '#2b2933','#984632','#444051','#efbd73')

look=section('female','通勤')
look('ferry','蛇口海风','海魂条纹 · 帆布鞋','mariner','cuff','court','silk','none','wave',164,'normal',3,0,false,
  '#f1ebd9','#394f6e','#244269','#b34e43')
look('rain','深南微雨','系带风衣 · 短靴','trench','straight','hiker','none','none','bun',172,'normal',2,1,true,
  '#bd9f7d','#493c38','#fcf4e8','#6c4a38')
look('metro','竹子林换乘','立领外套 · 斜挎包','metro','jog','runner','none','sling','pony',167,'athletic',2,2,false,
  '#48adb2','#334361','#f4f0df','#195567')

look=section('male','职场')
look('finance','福田金融','双扣西装 · 领带','blazer','straight','loafer','tie','none','part',181,'normal',2,0,false,
  '#243449','#26364c','#f5f5f0','#8a3546')
look('developer','科技园午间','短袖衬衫 · 工牌','shortshirt','cuff','court','badge','none','crop',174,'slim',3,0,true,
  '#bbd4e6','#4e5565','#f4f0df','#2165a8')
look('architect','湾区建筑师','高领毛衫 · 细链','rib','wide','loafer','chain','none','curtain',184,'slim',1,1,true,
  '#37343a','#a59377','#272932','#dfc389')

look=section('male','校园')
look('varsity','荔园主场','拼袖棒球服 · 书包','varsity','straight','court','none','books','crop',179,'athletic',3,0,false,
  '#792f41','#4b6488','#ead9bd','#f9c37e')
look('debate','西丽辩论社','背心叠穿 · 领带','vest','taper','loafer','tie','none','part',175,'normal',2,1,true,
  '#2b575a','#685f50','#f1eddf','#c1a46d')
look('skater','深大滑板','落肩卫衣 · 棒球帽','hoodie','cargo','court','cap','sling','buzz',173,'normal',4,0,false,
  '#d99743','#4a5145','#f0cea3','#4a3640')

look=section('male','运动')
look('track','人才公园夜跑','反光跑衫 · 护腕','sprint','jog','runner','band','none','buzz',178,'athletic',4,0,false,
  '#1d4560','#293747','#22a8ad','#baf06c')
look('court','湾畔球局','翻领球衫 · 运动短裤','polo','shorts','court','visor','none','crop',185,'athletic',3,1,false,
  '#297566','#ece6d9','#f3eecc','#eab556')
look('ridge','塘朗山穿越','户外马甲 · 登山靴','utility','cargo','hiker','cap','books','buzz',177,'athletic',4,0,false,
  '#756945','#393e43','#c8bb9e','#ec9143')

look=section('male','时尚')
look('vinyl','华强北唱片','宽松印花衫 · 耳机','graphic','wide','court','phones','none','curtain',180,'slim',1,1,false,
  '#eee3cd','#383643','#3c4357','#e36040')
look('pier','盐田胶片','灯芯绒夹克 · 相机','denim','cuff','hiker','camera','none','part',176,'normal',3,2,false,
  '#a65a38','#444134','#eee8d9','#f2c17e')
look('neon','水围霓虹','拼色风衣 · 斜挎包','shell','shorts','runner','none','sling','buzz',182,'athletic',2,0,false,
  '#594276','#282b41','#268082','#f4a041')

look=section('male','通勤')
look('north','北站早班','针织开衫 · 书包','cardigan','taper','loafer','none','books','curtain',173,'normal',2,1,true,
  '#485967','#8a795e','#efe5d9','#c3a87e')
look('bay','后海风起','双排扣风衣 · 皮鞋','trench','taper','loafer','tie','none','part',186,'normal',2,0,false,
  '#667667','#313b41','#edece5','#474d51')
look('cycle','梅林骑行','工装马甲 · 斜挎包','utility','jog','runner','none','sling','crop',176,'normal',3,0,false,
  '#33435a','#4e5b69','#b9c5c4','#efa83e')

export const outfits=Object.freeze(entries)
const directory=new Map(outfits.map(item=>[item.id,item]))
export const outfitById=id=>directory.get(id)
