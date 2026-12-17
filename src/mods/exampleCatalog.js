import {validatedWork} from './library.js'
import demo from './demo-mod.json' with {type:'json'}
import garden from './examples/garden.json' with {type:'json'}
import port from './examples/port.json' with {type:'json'}

// Keep the original demo first. License labels are catalog metadata only,
// so a downloaded work still contains just the documented API fields.
const catalog=[
  {work:demo},
  {work:garden,license:'MIT-0'},
  {work:port,license:'MIT-0'},
]

export const examples=catalog.map(({work})=>validatedWork(work))
export const exampleLicense=id=>catalog.find(({work})=>work.id===id)?.license
