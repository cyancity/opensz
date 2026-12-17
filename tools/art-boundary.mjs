import {fileURLToPath} from 'node:url'

// Keep the imported art package unchanged. Redirect only the two clock
// consumers inside it, so a later upstream refresh needs no manual edits.
const adapter=fileURLToPath(new URL('../src/perf/artStore.js',import.meta.url)).replaceAll('\\','/')
export function artBoundary(){
  return {
    name:'city-art-clock',
    enforce:'pre',
    resolveId(id,importer){
      if(id==='../sz3/store.js' && /\/src\/art\/Art(?:Director|Switch)\.jsx(?:\?|$)/.test(importer?.replaceAll('\\','/')))return adapter
    },
  }
}
