// Never pass the raw report, only the public reference and a predefined category.
export const validTopic=t=>['行车碰撞','地图场景','操作界面','加载性能','其他'].includes(t)?t:null
export function giteeIntake({repo,token},post=fetch){
  if(!token||!repo)return null
  if(!/^[\w-]+\/[\w.-]+$/.test(repo)||repo.includes('..'))throw Error('Invalid issue destination')
  const [owner,name]=repo.split('/')
  return async function({id,topic}){
    if(!validTopic(topic)||!/^[0-9a-f-]{36}$/.test(id))throw Error('Invalid report')
    const data=new URLSearchParams({access_token:token,repo:name,title:'[游戏反馈] '+topic+' · '+id.slice(0,8),
      body:'分类　'+topic+'\n\n反馈编号　'+id+'\n\n截图和问题描述仅供维护者查看。'})
    const response=await post('https://gitee.com/api/v5/repos/'+owner+'/issues',{
      method:'POST',body:data,redirect:'error',signal:AbortSignal.timeout(4500)
    })
    if(!response.ok)throw Error('Not accepted')
    const n=(await response.json()).number
    if(!/^[0-9A-Z]{1,32}$/.test(String(n)))throw Error('Invalid issue id')
    return String(n)
  }
}
