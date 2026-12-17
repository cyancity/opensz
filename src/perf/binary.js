// Static hosts differ: some mark .gz as Content-Encoding, others serve the file verbatim.
export async function readBinaryResponse(response){
  if(!response.ok)throw new Error('Asset HTTP '+response.status)
  const bytes=await response.arrayBuffer()
  const magic=new Uint8Array(bytes,0,Math.min(2,bytes.byteLength))
  if(magic[0]!==31||magic[1]!==139)return bytes
  if(typeof DecompressionStream==='function'){
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  }
  const {gunzipSync}=await import('three/addons/libs/fflate.module.js')
  const data=gunzipSync(new Uint8Array(bytes))
  return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
}
