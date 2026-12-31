const SELECT = 'id,title,organization,city,province,country,type,employment_type,source,post_date,deadline,summary,description,job_positions,requirements,apply_procedure,apply_link,is_archived'
export async function fetchIndexRows({url,key,fetcher=fetch}) {
  if (!url || !key) throw new Error('Public Supabase build configuration is required.')
  const base = new URL(url)
  if (base.protocol !== 'https:' || base.username || base.password) throw new Error('Invalid public API URL.')
  const rows = []
  for (let i=0; i<1000; i++) {
    const endpoint = new URL('/rest/v1/jobs_public',base)
    endpoint.search = new URLSearchParams({select:SELECT, is_archived:'eq.false', order:'id.asc', limit:'200',offset:String(rows.length)})
    const response = await fetcher(endpoint,{headers:{apikey:key,Authorization:'Bearer '+key},cache:'no-store',signal:AbortSignal.timeout(20000)})
    if (!response.ok) throw new Error('Could not fetch public vacancy index: HTTP '+response.status)
    const page = await response.json()
    if (!Array.isArray(page)) throw new Error('Unexpected vacancy index response.')
    if (!page.length) return rows
    rows.push(...page)
  }
  throw new Error('Vacancy index exceeded safe pagination limit.')
}
