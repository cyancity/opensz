import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const css=readFileSync(new URL('./display.css',import.meta.url),'utf8')

function parseColor(raw){
  const v=raw.trim()
  let m=/^#([0-9a-f]{6})$/i.exec(v)
  if(m){
    const h=m[1]
    return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)).concat(1)
  }
  m=/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(v)
  if(m)return [Number(m[1]),Number(m[2]),Number(m[3]),m[4]===undefined?1:Number(m[4])]
  throw new Error('非纯色值：'+raw)
}
function blend(fg,bg){
  const a=fg[3]
  return [0,1,2].map(i=>fg[i]*a+bg[i]*(1-a))
}
function luminance([r,g,b]){
  const c=[r,g,b].map(v=>v/255).map(x=>x<=0.03928?x/12.92:((x+0.055)/1.055)**2.4)
  return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]
}
function contrast(a,b){
  const l1=luminance(a),l2=luminance(b)
  return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)
}
function extractVars(selectorPattern){
  const re=new RegExp(selectorPattern+'\\s*\\{([^}]*)\\}')
  const match=re.exec(css)
  assert.ok(match,'缺少主题块：'+selectorPattern)
  const vars={}
  for(const [,k,v] of match[1].matchAll(/(--ds-[a-z-]+)\s*:\s*([^;]+);/g))vars[k]=v.trim()
  return vars
}

test('设置面板白天、黑夜及默认主题文字对比度满足 WCAG 标准且为玻璃细边无切换闪烁',()=>{
  assert.match(css,/dialog\.ds-panel\s*\{[^}]*backdrop-filter:blur\(/,'设置面板应使用毛玻璃效果')
  assert.match(css,/dialog\.ds-panel\s*\{[^}]*transition:none;/,'设置面板应关闭颜色过渡以去掉日夜闪烁')
  assert.match(css,/@media \(prefers-reduced-transparency:reduce\)/,'应保留减少透明度回退')

  const themes=[
    ['默认暗色',/dialog\.ds-panel/.source,[255,255,255]],
    ['白天 B+C / 暖调',/html:is\(\[data-art=bc\],\[data-art=cozy\]\) dialog\.ds-panel/.source,[0,0,0]],
    ['白天 写实',/html\[data-art=real\] dialog\.ds-panel/.source,[0,0,0]],
    ['黑夜 B+C / 霓虹',/html:is\(\[data-art=bc\]\[data-phase=night\],\[data-art=neon\],\[data-phase=night\]:not\(\[data-art\]\)\) dialog\.ds-panel/.source,[255,255,255]],
  ]
  const colorKeys=['--ds-base','--ds-sheet','--ds-control','--ds-ink','--ds-muted','--ds-accent','--ds-on','--ds-value','--ds-edge','--ds-line']
  for(const [name,sel,worstScene] of themes){
    const vars=extractVars(sel)
    assert.match(vars['--ds-frame']||'',/^1px solid /i,`${name} 应保持 1px 细边`)
    for(const key of colorKeys){
      assert.ok(vars[key],`${name} 缺少 ${key}`)
      assert.doesNotMatch(vars[key],/solid|var\(/,`${name} 的 ${key} 必须是纯色而非边框简写`)
      parseColor(vars[key])
    }
    const surface=blend(parseColor(vars['--ds-surface']),worstScene)
    const sheet=blend(parseColor(vars['--ds-sheet-bg']),worstScene)
    const control=parseColor(vars['--ds-control'])
    const ink=parseColor(vars['--ds-ink'])
    const muted=parseColor(vars['--ds-muted'])
    const value=parseColor(vars['--ds-value'])
    const accent=parseColor(vars['--ds-accent'])
    const on=parseColor(vars['--ds-on'])
    const edge=parseColor(vars['--ds-edge'])

    assert.ok(contrast(ink,surface)>=4.5,`${name} 标题/正文在面板底对比度不足 4.5:1`)
    assert.ok(contrast(ink,sheet)>=4.5,`${name} 正文在内容区对比度不足 4.5:1`)
    assert.ok(contrast(ink,control)>=4.5,`${name} 按钮文字对比度不足 4.5:1`)
    assert.ok(contrast(muted,sheet)>=4.5,`${name} 说明小字对比度不足 4.5:1`)
    assert.ok(contrast(muted,control)>=4.5,`${name} 卡片内说明小字对比度不足 4.5:1`)
    assert.ok(contrast(value,sheet)>=4.5,`${name} 右侧数值对比度不足 4.5:1`)
    assert.ok(contrast(on,accent)>=4.5,`${name} 选中按钮对比度不足 4.5:1`)
    assert.ok(contrast(edge,sheet)>=3.0,`${name} 滑块轨道与控件边框对比度不足 3:1`)
  }
})
