import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import {artBoundary} from './tools/art-boundary.mjs'
import cityData from './tools/city-data.mjs'
import {createNpcLibrary} from './server/npc-library.mjs'
import {homedir} from 'node:os'
import {resolve} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {handle as dialogueHandler} from './server/dialogue/index.mjs'
import {community} from './server/community.mjs'
import {giteeIntake} from './server/publicIssue.mjs'
// The public static build has both capabilities off. Never expose server
// configuration or credentials through the Vite client environment.
const dialogue=process.env.OPENSZ_DIALOGUE==='1'
function topicService(server){server.middlewares.use(dialogueHandler)}
const services = process.env.OPENSZ_SERVICES === '1'
function localServices(server){
  server.middlewares.use(community({dir:resolve(homedir(),'.opensz'),createIssue:giteeIntake({repo:process.env.CITY_GITEE_REPO,token:process.env.CITY_GITEE_ISSUE_TOKEN})}))
  server.middlewares.use(createNpcLibrary({file:resolve(homedir(),'.opensz','shared-npc-v1.json')}))
}
export default defineConfig({base:'./',
  define: {__OPENSZ_SERVICES__:JSON.stringify(services),__OPENSZ_DIALOGUE__:JSON.stringify(dialogue)},
  plugins: [artBoundary(),cityData(),react(),{
    name:'city-license',
    generateBundle(){
      this.emitFile({type:'asset',fileName:'LICENSE.txt',source:readFileSync('LICENSE','utf8')})
    },
    // The npm archive for Fiber 9.8.2 omits its upstream license file.
    // Fill only the matching, empty section produced by Vite.
    writeBundle:{order:'post',handler({dir}){
      const file=resolve(dir,'THIRD_PARTY_NOTICES.txt')
      const text=readFileSync(file,'utf8')
      const header=/^## @react-three\/fiber - 9\.8\.2 \(MIT\)\r?\n\s*(?=^## |(?![\s\S]))/m
      if(header.test(text)){
        const license=readFileSync('docs/licenses/react-three-fiber-9.8.2.txt','utf8')
        writeFileSync(file,text.replace(header,h=>h.trimEnd()+'\n\n'+license.trim()+'\n\n'))
      }
    }}
  },dialogue&&{name:'city-topics',configureServer:topicService,configurePreviewServer:topicService},
  services && {name:'city-services',configureServer:localServices,configurePreviewServer:localServices}],
  build:{target:'es2022',license:{fileName:'THIRD_PARTY_NOTICES.txt'}},
  clearScreen: false,
  server: { hmr: { overlay: false } },
})
