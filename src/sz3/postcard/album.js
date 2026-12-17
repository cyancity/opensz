import {scopedKey} from '../life/profiles.js'
import {spotFor} from './places.js'
import {validShot} from './session.js'

const store='shots'
const cap=1024*1024
const validBlob=b=>b instanceof Blob&&b.type==='image/jpeg'&&b.size>0&&b.size<=cap

// The regular camera reads the WebGL frame without DOM, sprites or text
// labels. Encode only pixels again on explicit album save: no EXIF, source
// filename, role names, positions or other metadata cross the boundary.
async function pixels(url){
  const image=new Image()
  image.src=url
  await image.decode()
  const {naturalWidth:w,naturalHeight:h}=image
  if(!w||!h||Math.max(w,h)>1280)throw Error()
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  try{
    canvas.getContext('2d',{alpha:false}).drawImage(image,0,0)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.90))
    if(!validBlob(blob))throw Error()
    return blob
  }finally{canvas.width=canvas.height=1}
}

function transaction(action,key,blob){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('opensz-walk-v1',1)
    let cancelled=false
    const fail=()=>{cancelled=true;reject(Error())}
    open.onblocked=open.onerror=fail
    open.onupgradeneeded=()=>open.result.createObjectStore(store)
    open.onsuccess=()=>{
      const db=open.result
      if(cancelled){db.close();return}
      try{
        const tx=db.transaction(store,action==='get'?'readonly':'readwrite')
        const bucket=tx.objectStore(store)
        const request=action==='put'?bucket.put(blob,key):action==='delete'?bucket.delete(key):bucket.get(key)
        tx.onabort=tx.onerror=fail
        tx.oncomplete=()=>resolve(action==='get'&&validBlob(request.result)?request.result:null)
      }catch{fail()}finally{db.close()}
    }
  })
}

export function createAlbum(scope,run=transaction,encode=pixels){
  function key(id) {
    if(!spotFor(id))throw Error()
    return scope+'/'+id
  }
  return {
    async save(id,url,confirmed){
      if(confirmed!==true||!validShot(url))throw Error()
      const k=key(id)
      const blob=await encode(url)
      if(!validBlob(blob))throw Error()
      await run('put',k,blob)
    },
    async read(id){return run('get',key(id))},
    async erase(id,confirmed){
      if(confirmed!==true)throw Error()
      await run('delete',key(id))
    },
  }
}

export const album=createAlbum(scopedKey('opensz-postcard-v1'))
