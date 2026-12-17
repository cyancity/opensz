import test from 'node:test'
import assert from 'node:assert/strict'
import {allowNativeMenu} from './contextMenu.js'

// 无 DOM 环境：closest 用一个极简的标签/属性匹配模拟真实选择器语义，
// 目的是核对 contextMenu.js 里的选择器串写对了、放行层级正确。
function el(kind, ancestors = []) {
  const chain = [kind, ...ancestors]
  return {
    closest(selector) {
      for (const part of selector.split(',')) {
        const want = part.trim()
        for (const node of chain) {
          if (node === want) return {matched: node}
          if (want === '[role="dialog"]' && node === 'role-dialog') return {matched: node}
          if (want.startsWith('[contenteditable]') && node === 'editable') return {matched: node}
          if (want === '[contenteditable]:not([contenteditable=false])' && node === 'editable') return {matched: node}
        }
      }
      return null
    }
  }
}

test('游戏画布与 HUD 上拦截原生右键菜单', () => {
  assert.equal(allowNativeMenu(el('canvas')), false)
  assert.equal(allowNativeMenu(el('button', ['hud'])), false)
  assert.equal(allowNativeMenu(el('div', ['body'])), false)
  assert.equal(allowNativeMenu(null), false)
  assert.equal(allowNativeMenu({}), false)
})

test('输入框、可编辑区与弹层（设置面板、地图、街坊聊天）放行', () => {
  assert.equal(allowNativeMenu(el('input')), true)
  assert.equal(allowNativeMenu(el('textarea', ['card'])), true)
  assert.equal(allowNativeMenu(el('select', ['panel'])), true)
  assert.equal(allowNativeMenu(el('div', ['editable'])), true)
  assert.equal(allowNativeMenu(el('span', ['div', 'dialog'])), true)
  assert.equal(allowNativeMenu(el('span', ['role-dialog'])), true)
})
