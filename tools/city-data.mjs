import {readFileSync} from 'node:fs'
import {dirname,isAbsolute,normalize,resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {encode} from '@msgpack/msgpack'
import {createHash} from 'node:crypto'

// Only the compact attributes for routing, map labels and collision stay resident.
// Geometry is streamed separately. Keep raw input available to Node build tools.
export default function cityData(){
  const virtual='\0city-metadata:'
  let root = resolve('.'), base='./'
  // Compare exact resolved sources, including sibling imports like
  // "./futian-osm.json". An unrelated package may use the same basename.
  function dataset(id, importer) {
    if (id.includes('\0')) return
    const spec = id.replaceAll('\\','/')
    const file = /\/(futian-(?:osm|poi))\.json$/.exec(spec)
    if (!file) return
    let path
    if (spec.startsWith('/src/')) path = resolve(root, '.' + spec)
    else if (isAbsolute(spec)) path = normalize(spec)
    else if (/^\.{1,2}\//.test(spec) && importer && !importer.includes('\0')) {
      const from = importer.replaceAll('\\','/').split(/[?#]/)[0]
      if (!isAbsolute(from)) return
      path = resolve(dirname(from),spec)
    }
    if (path === resolve(root, 'src/sz', file[1]+'.json')) return file[1]
  }
  return {
    name:'city-binary',apply:'build',enforce:'pre',
    configResolved(config){
      root=resolve(config.root)
      base=config.base||'./'
    },
    // Both maps are required before the first street frame. Request their
    // content-addressed assets while JS downloads, even under a Pages subpath.
    transformIndexHtml:{order:'post',handler(_html,ctx){
      if(ctx.path!=='/index.html'&&ctx.path!=='/')return []
      return Object.values(ctx.bundle||{}).filter(out=>
        out.type==='asset'&&/^chunks\/geo\/futian-(osm|poi)-[a-f\d]{12}\.bin\.gz$/.test(out.fileName)
      ).map(({fileName})=>({
        tag:'link',injectTo:'head',
        attrs:{rel:'preload',as:'fetch',crossorigin:'anonymous',href:base+fileName}
      }))
    }},
    resolveId(id,importer){
      const name=dataset(id,importer)
      if(name)return virtual+name+'.js'
    },
    generateBundle(_options,bundle){
      for(const output of Object.values(bundle)){
        if(output.type!=='chunk')continue
        for(const source of Object.keys(output.modules)){
          if(dataset(source.split(/[?#]/)[0]))this.error('Map JSON bundled twice: '+source)
        }
      }
    },
    load(id){
      if(!id.startsWith(virtual))return
      const name=id.slice(virtual.length,-3)
      const path=resolve(root,'src/sz/'+name+'.json')
      this.addWatchFile(path)
      const bytes=gzipSync(encode(JSON.parse(readFileSync(path,'utf8'))),{level:9})
      const fileName='chunks/geo/'+name+'-'+createHash('sha256').update(bytes).digest('hex').slice(0,12)+'.bin.gz'
      this.emitFile({type:'asset',fileName,source:bytes})
      return `import {decode} from '@msgpack/msgpack'
        import {readBinaryResponse} from '/src/perf/binary.js'
        const response=await fetch(new URL(import.meta.env.BASE_URL+'${fileName}',document.baseURI))
        export default decode(new Uint8Array(await readBinaryResponse(response)))`
    }
  }
}
