import { useEffect, useRef } from 'react'
import './credits.css'

export default function Credits() {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    const open = () => {
      if (!dialog.open) dialog.showModal()
    }
    // 保留原生焦点循环和 Esc 取消，让地图、菜单收不到同一次关闭按键。
    const guard = event => {
      if (dialog.open) event.stopImmediatePropagation()
    }
    window.addEventListener('sz-credits', open)
    window.addEventListener('keydown', guard, true)
    return () => {
      window.removeEventListener('sz-credits', open)
      window.removeEventListener('keydown', guard, true)
      if (dialog.open) dialog.close()
    }
  }, [])

  return <dialog className="sz-map-credits" ref={ref} aria-labelledby="sz-credits-title"
    onClick={event => {
      event.stopPropagation()
      if (event.target === ref.current) ref.current.close()
    }}>
    <article>
      <header>
        <h2 id="sz-credits-title">制作与许可</h2>
        <button type="button" onClick={() => ref.current.close()} aria-label="关闭制作与许可">×</button>
      </header>
      <p>《来了就是深圳人》由 OpenSZ 独立开发小组制作。</p>
      <h3>地图数据 © OpenStreetMap 贡献者</h3>
      <p>街道、建筑与地标基于 OpenStreetMap 数据绘制，部分细节为游戏体验做了简化。地图数据按开放数据库许可协议（ODbL 1.0）提供。</p>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap 版权与署名 ↗</a>
      <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">Open Database License 1.0 ↗</a>
      <h3>街景与声音</h3>
      <a href="https://polyhaven.com/a/concrete_pavement" target="_blank" rel="noopener noreferrer">Poly Haven · Concrete Pavement 路面材质（CC0）↗</a>
      <a href="./audio/field/CREDITS.md" target="_blank" rel="noopener noreferrer">街头录音与作者 ↗</a>
      <a href="./audio/radio/CREDITS.md" target="_blank" rel="noopener noreferrer">城市电台曲目与作者 ↗</a>
      <a href="./audio/engine/CREDITS.md" target="_blank" rel="noopener noreferrer">引擎录音、混音与合成说明 ↗</a>
      <p>M4 混音改编自 ikbenraar 的 BMWM3_01.wav，按 CC BY 4.0 提供。</p>
      <p>Emira 混音含 EvanBoyerman 的 V6 排气声（CC BY 4.0）。SVJ 与 Revuelto 采用 enginemusic 的 V12 录音改编（CC BY 3.0）。</p>
      <p>普通话录音 © 2006 Wei Gao, Vion Nicolas · The Shtooka Project。已剪辑、调速。</p>
      <a href="https://creativecommons.org/licenses/by/2.0/fr/" target="_blank" rel="noopener noreferrer">CC BY 2.0 FR ↗</a>
      <a href="https://commons.wikimedia.org/wiki/File:Zh-h%C7%8Eo.ogg" target="_blank" rel="noopener noreferrer">Zh-hǎo.ogg · 好 ↗</a>
      <a href="https://commons.wikimedia.org/wiki/File:Zh-m%C3%A9igu%C4%81nxi.ogg" target="_blank" rel="noopener noreferrer">Zh-méiguānxi.ogg · 没关系 ↗</a>
      <a href="https://commons.wikimedia.org/wiki/File:Zh-xi%C3%A8xie.ogg" target="_blank" rel="noopener noreferrer">Zh-xièxie.ogg · 谢谢 ↗</a>
      <a href="https://commons.wikimedia.org/wiki/File:Zh-z%C3%A0iji%C3%A0n.ogg" target="_blank" rel="noopener noreferrer">Zh-zàijiàn.ogg · 再见 ↗</a>
      <a href="https://github.com/cyancity/opensz/blob/main/docs/audio-credits.md#街坊普通话录音" target="_blank" rel="noopener noreferrer">四段原作与剪辑说明 ↗</a>
      <h3>运行组件</h3>
      <a href="./sz/basis/LICENSE.txt" target="_blank" rel="noopener noreferrer">Basis Universal 转码器 ↗</a>
      {import.meta.env?.PROD&&<a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener noreferrer">程序依赖与许可全文 ↗</a>}
      <h3>原创源代码</h3>
      <a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noopener noreferrer">Apache License 2.0 ↗</a>
    </article>
  </dialog>
}
