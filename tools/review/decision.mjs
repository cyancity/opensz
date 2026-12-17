const MODEL_FILE = /\.(?:glb|gltf|obj|fbx|mtl|bin|ktx2|hdr|webp|png|jpe?g)$/;
const CODE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const LOAD_ENTRIES = [
  /\/src\/(?:cityapp|sz3\/(?:streetgame|streetextensions|streetoverlays|hud|citydock|stories\/(?:catalog|gate)))$/,
  /\/src\/maps?\/(?:streetgrid$|(?:load|loaders?)(?:\/|$))/,
  /\/src\/sz3\/(?:citymap|mapboundary\/(?:boundary|geometry)|streetdata)$/,
  /\/src\/perf\/(?:citytiles|tilestream|tileplan|tilegeometry|binary)$/,
  /\/src\/(?:cars\/(?:showroom|terrace|rooflayout|privatevehicles|plot\/(?:proposal|plottrial|trialsession))|perf\/assetloader)$/,
];

// 在新旧路径上使用同一组规则。只标记接线、解析和执行入口，保留各自的资产和地理数据检查。
function needsLoadReview(path) {
  if (MODEL_FILE.test(path)) return false;
  if (/\/src\/(?:mods|sz3\/script)\/|\/docs\/mods(?:\.en)?\.md$/.test(path)) return true;
  if (/\/docs\/workshop\/(?!pack\.json$)(?:[^/]+|templates?\/.+)\.json$/.test(path)) return true;
  if (!CODE_FILE.test(path)) return false;

  const stem = path.replace(CODE_FILE, '');
  if (LOAD_ENTRIES.some(pattern => pattern.test(stem))) return true;

  // 新能力可在现有脚本目录之外引入。按目录或模块名匹配，避免误报 description 和工具脚本。
  if (/\/docs\/workshop\/(?:check$|templates?(?:\/|$))/.test(stem)) return true;
  if (!/\/src\//.test(stem)) return false;
  if (/\/(?:scripts?|scripting|plugins?|templates?|workshop)(?:\/|$)/.test(stem)) return true;
  if (/\/scripts?[-_]/.test(stem)) return true;
  const name = stem.slice(stem.lastIndexOf('/') + 1).replace(/[-_.]/g, '');
  return /^(?:script|plugin|template|mod|map)(?:entry|loader|runtime|runner|engine|host|bridge|sandbox|interpreter|executor|vm|api)$/.test(name)
    || /^(?:script|plugin|mod)(?:capability|capabilities|permissions|commands?|templates?)$/.test(name)
    || /^(?:execute|run|eval|load|import|register)(?:scripts?|plugins?|templates?|mods?|map)$/.test(name)
    || /^(?:city|user|custom|activity)(?:scripts?|templates?)$/.test(name);
}

const RULES = [
  [
    '工作流',
    /\/(?:\.github\/(?:workflows|actions)\/|action\.ya?ml$|\.gitlab-ci\.yml$)/,
    '核对触发条件、执行环境和第三方操作版本，防止不可信代码接触密钥。',
  ],
  [
    '权限',
    path => needsLoadReview(path) || /\/(?:\.github\/(?:workflows|actions)\/|codeowners$|permissions?(?:\/|\.))/.test(path),
    '核对最小权限和授权边界，新增权限、脚本语法或执行能力需单独提交，由维护者审查并手工合并。',
  ],
  [
    '依赖',
    /\/(?:package(?:-lock)?\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|yarn\.lock|bun\.lockb?|\.npmrc|\.yarnrc(?:\.yml)?|dependabot\.ya?ml)$/,
    '核对依赖来源、版本锁定、安装脚本和许可证，检查间接依赖变更。',
  ],
  [
    '模组加载安全',
    needsLoadReview,
    '核对版本兼容、文件大小、字段、模板和数量限制。确保逐次授权，工坊解析和预检不得启动脚本运行时，禁止脚本求值并隔离网络及私人数据。',
  ],
  [
    '存档',
    /\/(?:src\/(?:sz3\/life\/|(?:drive|sz3)\/store\.|cars\/garage\.)|(?:save(?:game)?s?|storage|persistence|wallet|economy|inventory|progress)(?:\/|\.|[-_]))/,
    '验证旧存档兼容、异常恢复和经济数据完整性，确保模组试玩不写入正式进度或收益。',
  ],
  [
    '隐私',
    /\/(?:(?:server\/|src\/(?:npc-lab\/|feedback\/|cars\/privatevehicles\.|photomode\.|sz3\/(?:contact\.|life\/profiles\.)))|\.env(?:\.|$)|(?:private|privacy|secrets?|credentials?|telemetry|analytics)(?:\/|\.|[-_]))/,
    '排查密钥、私人车牌、聊天记录和个人资料，核对数据采集、传输及日志脱敏。',
  ],
  [
    '地理数据',
    /\/(?:src\/(?:maps\/|sz\/|futianscene\.|sz3\/(?:geo\/|collision\/|avenue\/|citymap\.|maprender\.|locations\.|streetdata\.|cityqa\.)|perf\/(?:citytiles|cityrenderer|tile(?:stream|plan|geometry)|binary)\.)|tools\/citytiles\/|(?:maps?|geo|citytiles|tiles|terrain|city|osm)\/)|\.(?:geojson|osm|pbf|topojson)$/,
    '核对数据来源与许可、地理坐标原点及每单位五米的比例，验证街区边缘步行、驾车和近远景表现。',
  ],
  [
    '模型资产',
    path => MODEL_FILE.test(path) || /\/(?:src\/(?:cars\/|sz3\/avatar\/|drive\/(?:motomodel|vehicle)\.|perf\/assetloader\.|sz\/glblandmarks\.)|(?:models?|vehicles?|textures?|meshes|assets)\/|pack\.json$)/.test(path),
    '核对素材许可和资源预算，车包仅允许自包含静态模型及内嵌图片，验证数量、体积限制和离场释放。',
  ],
];

function normalizePath(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  return '/' + value.replace(/[\\/]+/g, '/').replace(/^\/+/, '').toLowerCase();
}

export function decide({
  files = [],
  draft,
  trusted,
  checks,
  approved,
  changesRequested,
  mergeable,
  stale,
  truncated,
} = {}) {
  const blockers = [];
  const pending = [];
  const areas = [];
  const checklist = [];
  const paths = new Set();
  let incomplete = !Array.isArray(files) || files.length === 0;

  if (Array.isArray(files)) {
    for (const file of files) {
      const current = normalizePath(file?.filename);
      const previous = normalizePath(file?.previous_filename);

      if (current) paths.add(current);
      else incomplete = true;

      if (previous) paths.add(previous);
      else if (file?.status === 'renamed') incomplete = true;
    }
  }

  for (const [area, pattern, item] of RULES) {
    const matches = typeof pattern === 'function' ? pattern : path => pattern.test(path);
    for (const path of paths) {
      if (!matches(path)) continue;
      areas.push(area);
      checklist.push(item);
      break;
    }
  }

  if (checks === 'failure') blockers.push('持续集成检查失败。');
  if (mergeable === false) blockers.push('存在合并冲突。');
  if (changesRequested === true) blockers.push('仍有未解决的修改请求。');

  if (approved !== true) pending.push('当前提交尚未获得维护者批准。');
  if (stale === true) pending.push('分支已过期，需要更新后重新核验。');
  if (draft === true) pending.push('拉取请求仍为草稿。');
  if (truncated === true) pending.push('变更文件列表已截断。');
  if (incomplete) pending.push('变更文件信息不完整。');
  if (checks !== 'success' && checks !== 'failure') {
    pending.push('持续集成检查尚未完成。');
  }
  if (typeof mergeable !== 'boolean') pending.push('合并冲突状态尚未确认。');
  if ([draft, stale, truncated, changesRequested].some(value => typeof value !== 'boolean')) {
    pending.push('部分审查状态尚未确认。');
  }

  // 来源可信度仅用于提示复核，不能代替维护者对当前提交的批准。
  if (trusted !== true) {
    checklist.push('复核外部贡献的来源和执行边界，避免向未经审查的代码开放写入权限或密钥。');
  }
  if (truncated === true || incomplete) {
    checklist.push('取得完整变更清单，核对重命名前后的路径并重新审查。');
  }

  const verdict = blockers.length ? 'BLOCK' : pending.length ? 'REVIEW' : 'READY';
  const reasons = [...blockers, ...pending];

  if (verdict === 'READY') {
    reasons.push('持续集成检查通过，当前提交已获维护者批准，且无未解决的合并阻碍。');
  }

  return { verdict, reasons, areas, checklist };
}
