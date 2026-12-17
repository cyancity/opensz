import {fingerprint} from './github.mjs'

const names = {
  tasks:'接取首个委托、收起任务栏后核对进度',
  map:'定位、标点改道、关闭重开地图和恢复任务',
  drive:'呼叫试驾车、上下车、检查车况显示',
  roof:'天台编辑器、公共观景台、城市导览、展车切换和返回福田',
  mod:'本地示例授权、试玩和停用',
  shops:'门店下单、手持动作、手机账单和拍照、余额不足',
  privacy:'反馈截图移除、分享和对话默认授权'
}
export const eligible = Object.keys(names)
const prompts = {
  geography:'值得核对地理位置。请补充道路方向、拍摄时间与公开来源。可选填公共地标坐标，请勿附住址和个人定位。先讨论图上位置、楼层和可通行范围，再决定是否改模型。不要上传无授权街景。',
  mod:'建议先讨论是否能用现有工坊权限实现。请列出一个最小作品、需要的能力和卸载后的预期。新增权限或脚本能力须由维护者审查。',
  perf:'建议先对齐可比较的机位和性能目标。请给出设备、分辨率、画质与同一路段的帧时数据，确认瓶颈后再决定是否修改。',
  controls:'值得讨论操作是否顺手。请描述起点、输入设备和哪一步妨碍了操作。触屏请注明横竖屏。',
  idea:'建议保留给社区和维护者讨论。请说明哪类玩家在什么情境下遇到困难、期望的结果和一个可验收的例子。讨论达成共识后再决定是否改代码。',
  safety:'这里是公开页面，请先删除敏感内容、撤销可能泄露的凭据，再按仓库的安全说明私下联系维护者。机器人不会复述报告或运行附件。',
}

export function revision(issue){
  return fingerprint([issue.title,issue.body,issue.state,(issue.labels??[]).map(i=>i.name).sort()])
}

// Only exact, bounded selections may start the trusted test harness. Other
// author input is used for routing or presence checks, never commands or URLs.
function fields(body){
  const map=new Map()
  for(const part of body.replaceAll('\r','').split(/^###\s+/m).slice(1)){
    const end=part.indexOf('\n')
    if(end<0)continue
    const name=part.slice(0,end).trim()
    const value=part.slice(end).trim()
    map.set(name,map.has(name)||/^_No response_$/i.test(value)?'':value)
  }
  return map
}
export function classify(issue){
  const labels=new Set((issue.labels??[]).map(l=>String(l.name).toLowerCase()))
  const title=String(issue.title??'').trim().slice(0,280)
  const body=String(issue.body??'').slice(0,65536)
  const text=title+' '+body
  const route=(kind)=>({kind,check:false,feature:'none',response:prompts[kind]})
  if(labels.has('security')||/^(?:\[security\]|安全漏洞)|(?:gh[pousr]_|github_pat_|sk-)[a-z0-9_-]{16}/i.test(text))return route('safety')
  if(labels.has('geography')||/^\[map\]/i.test(title))return route('geography')
  if(!labels.has('bug')&&(labels.has('enhancement')||/^\[idea\]/i.test(title)))return route('idea')
  if(labels.has('bug')||/^\[bug\]|故障|闪退|崩溃|卡死|穿模|无法|报错|\b(?:bug|regression|crash)\b/i.test(title)) {
    const values=fields(body)
    const selected=values.get('复现路径 / Scenario')
    const feature=eligible.includes(selected)?selected:'none'
    const essential=['复现步骤 / Steps','实际结果 / Actual','期望结果 / Expected','版本和设备 / Environment']
    const missing=essential.filter(k=>!values.get(k))
    const check=feature!=='none'&&!missing.length
    const viewport=values.get('测试视口 / Viewport')
    const mobile=['portrait','landscape','tablet'].includes(viewport)?viewport:'desktop'
    const response=missing.length?'暂时缺少 '+missing.join('、')+'。请编辑原报告，保留表单标题，以便复现。'
      :!check?'该现象未映射到已有测试。请维护者按报告步骤人工核验，或补充最小回归用例后重试。'
      :'正在用隔离存档检查「'+names[feature]+'」（'+mobile+'）。只运行仓库已有场景，不执行附件或评论中的命令。'
    return {kind:'bug',check,feature,mobile,response}
  }
  if(/地标|地图纠偏|路口|实景|地理位置|坐标|楼层|street location/i.test(title))return route('geography')
  if(/工坊|模组|\bmod\b/i.test(title))return route('mod')
  if(/帧率|帧时|卡顿|内存|发热|性能|fps|frame rate/i.test(title))return route('perf')
  if(/触控|操作|摇杆|按键|手感|视角|input|controls/i.test(title))return route('controls')
  return route('idea')
}

export function note(plan,{result='pending',runUrl,step='',sha}={}){
  const bug=plan.kind==='bug'
  const title=bug?'故障核验 / Bug verification':'讨论建议 / Human discussion'
  const lines=['### '+title,'',plan.response]
  if(!bug)lines.push('','是否改动由维护者和贡献者讨论决定。No code change or closure is automatic.')
  else if(plan.check){
    const anchor='['+sha.slice(0,8)+']('+runUrl+')'
    const stepId=/^[a-z0-9-]{1,60}$/.test(step)?' `'+step+'`':''
    const intro='现有测试覆盖「'+names[plan.feature]+'」（'+plan.mobile+'）。'
    const status={
      pending:'通过相同检查前不会尝试修复。Verification in progress.',
      passed:'本次检查通过，尚未复现报告。请补充具体地点、方向、按键时序或脱敏截图。保留问题供人工排查。Not reproduced in this scenario.',
      flaky:'两次结果不一致，需人工核对时序或环境，暂不提供补丁。Inconclusive.',
      infrastructure:'构建、浏览器或测试环境异常，暂时无法判断游戏是否有问题。请维护者查看运行日志。Verification did not finish.',
      confirmed:'两次独立运行在同一检查点失败'+stepId+'。已证实现有用例有异常，请人工核对是否与报告一致。尚无通过全部复测的补丁。Reproduced in the test, needs a maintainer.',
      patch:'两次独立运行在同一检查点失败'+stepId+'。候选补丁已通过同路径复测、代码检查、四种视口的通用和门店测试。请从该次运行的 repair-patch 工件下载，核对是否覆盖原问题、是否带来功能回退，再由维护者决定合并。Patch ready for review.',
    }
    if(result!=='pending')lines[2]=intro
    lines.push('',status[result]??status.infrastructure,'','验证记录 '+anchor+' · 仅针对本次报告和提交。编辑不会重复运行，补充证据后可请有写权限的维护者回复 `/verify` 重跑。')
  }else lines.push('','尚未确认故障，不会自动改代码。Waiting for a reproducible case.')
  return lines.join('\n')
}
