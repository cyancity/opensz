import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'

export function createAssetLoader(gl){
  const ktx=new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL+'sz/basis/').setWorkerLimit(2)
  ktx.detectSupport(gl)
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx)
  loader.dispose=()=>ktx.dispose()
  return loader
}
