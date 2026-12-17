// One feedback dialog may take one initial preview. Returning from the
// guide after removing it must never re-add a picture without a new click.
export function createPreview(){
  let first=true,pending=null
  function start(automatic=false){
    if(pending||automatic&&!first)return null
    first=false
    pending={}
    return pending
  }
  function finish(ticket){
    if(!ticket||ticket!==pending)return false
    pending=null
    return true
  }
  function cancel(){pending=null}
  function remove(){first=false;cancel()}
  return {start,finish,remove,cancel}
}

// Never offer a submission or an export containing an unseen preview.
export function reviewReady(text,photo,decoded){
  return photo?photo===decoded:!!text.trim()
}
