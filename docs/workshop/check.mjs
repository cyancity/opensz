// Check a contributor's JSON with the real file loaders. No storage writes,
// trial grants, movement, model loading or execution of the selected file.
import {openAsBlob} from 'node:fs'
import {basename} from 'node:path'
import {readWorkFile} from '../../src/mods/library.js'
import {readWalkFile, example} from '../../src/mods/activities/shelf/shelf.js'
import {ACTIVITY_LIMIT, parseActivity} from '../../src/mods/activities/schema.js'
import {routeIssue} from '../../src/mods/activities/ui/route.js'

const advice = new Map([
  ['activity.api', '漫游卡要求 api 为 2。'],
  ['activity.permissions', '权限只填 missions、activities 各一次。'],
  ['activity.duplicate', '同一站重复绑定，请检查 mission 和 step。'],
  ['activity.index', 'mission、step 必须是从 0 开始的有效整数下标。'],
  ['activity.template', '只支持 checkIn、gesture、photo、companion 和 wavePair。'],
  ['activity.solo', '请为单人完成方式指定有效的 solo 动作。'],
  ['activity.gesture', '请填写动作编号，如 clap 或 heart。'],
  ['activity.parameters', '请删除模板不需要的 gesture 或 solo 参数。'],
  ['activity.fields', '存在额外字段，漫游卡不能附带脚本、车辆或物件。'],
  ['activity.json', '请检查 JSON 的双引号、逗号和括号。'],
])

async function readCard(file) {
  // The file picker deliberately collapses schema errors. For contributors
  // explain recognized errors only, never use diagnostic parsing as a fallback.
  try { return await readWalkFile(file) }
  catch (error) {
    if (file instanceof File && file.size <= ACTIVITY_LIMIT && /\.json$/i.test(file.name)) {
      try {
        const bytes = await file.arrayBuffer()
        parseActivity(new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(bytes))
      } catch (cause) {
        if (advice.has(cause.message)) throw Error(advice.get(cause.message))
      }
    }
    throw error
  }
}

export async function check(api, file) {
  const issues = []
  if (api === '1') {
    const work = await readWorkFile(file)
    const reserved = work.vehicles.filter(v => v.model.startsWith('custom-')).length
    if (reserved) issues.push('有 ' + reserved + ' 辆车使用预留槽，选用公开车型后再试。')
    return {api: 1, permissions: work.permissions, objects: work.objects.length,
      vehicles: work.vehicles.length, routes: work.missions.map(m => m.steps.length), issues}
  }
  if (api !== '2') throw Error('版本应为 1 或 2。')
  const work = await readCard(file)
  if (work.id === example.id) issues.push('内置卡编号只读，请给副本换一个 id。')
  for (const i of work.missions.keys()) {
    const reason = routeIssue(work, i)
    if (reason) issues.push('路线 ' + (i+1) + ' · ' + reason)
  }
  return {api: 2, permissions: work.permissions, routes: work.missions.map(m => m.steps.length),
    activities: work.activities.length, issues}
}

if (import.meta.main) {
  const [api, path, ...extra] = process.argv.slice(2)
  if (!['1','2'].includes(api) || !path || extra.length) {
    console.error('用法  node docs/workshop/check.mjs 2 docs/workshop/west-beat.json')
    process.exitCode = 1
  } else {
    let file
    try {
      // The importers enforce the 128 KiB limit before reading the blob.
      file = new File([await openAsBlob(path)], basename(path))
      const result = await check(api, file)
      console.log(JSON.stringify(result, null, 2))
      if (result.issues.length) process.exitCode = 1
    } catch (error) {
      // File system errors can include private paths. Only the two importers
      // supply field diagnostics without echoing untrusted property values.
      console.error(file && !error.code ? error.message : '无法读取文件，请检查文件和访问权限。')
      process.exitCode = 1
    }
  }
}
