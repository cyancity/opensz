import city from './publicModels.js'
import sports from './models/gpt.js'
export {default as MOTORCYCLES} from './models/moto.js'
export const CARS=[...city,...sports].map(d=>d.buildTraffic?{...d,build:d.buildTraffic}:d)
