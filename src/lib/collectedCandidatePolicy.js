const approvedHosts=new Set(['njp.gov.pk','fpsc.gov.pk','ppsc.gop.pk','spsc.gov.pk','kppsc.gov.pk','bpsc.gob.pk'])
export function sourceIsApproved(value){
  try{
    const url=new URL(value)
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&approvedHosts.has(url.hostname.replace(/^www\./,''))&&(url.pathname!=='/'||!!url.search)&&value.length<=2048&&!/[\s\\]/.test(value)
  }catch{return false}
}
