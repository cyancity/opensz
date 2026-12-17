// 场景登记表：键 → 懒加载模块。各任务的模块在 scenes/<名字>/index.jsx，工人只改自己的目录。
// 键的写法：job:<地点id>、step:<委托id>（一个模块管该委托全部环节，按 scene.index 分支）、
// delivery:pickup、delivery:dropoff。模块约定见 scenes/README.md；模块内不要 import ../../store.js。
export const sceneLoaders={
  'job:job_pingan':()=>import('./scenes/pingan/index.jsx'),
  'job:job_expo':()=>import('./scenes/jobexpo/index.jsx'),
  'delivery:pickup':()=>import('./scenes/waimai/pickup.jsx'),
  'delivery:dropoff':()=>import('./scenes/waimai/dropoff.jsx'),
  'step:welcome':()=>import('./scenes/welcome/index.jsx'),
  'step:stock':()=>import('./scenes/stock/index.jsx'),
  'step:expo':()=>import('./scenes/expo/index.jsx'),
  'step:survey':()=>import('./scenes/survey/index.jsx'),
  'step:software':()=>import('./scenes/software/index.jsx'),
  'step:photo':()=>import('./scenes/photo/index.jsx'),
  'step:catalog':()=>import('./scenes/studio/index.jsx'),
  'step:retainer':()=>import('./scenes/studio/index.jsx'),
}
export const sceneKeys=new Set(Object.keys(sceneLoaders))
