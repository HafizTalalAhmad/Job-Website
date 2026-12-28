import { mkdir, writeFile, rm, access, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { generatePages, adsTxt, withSearchConsoleVerification, withAdSenseVerification } from './seo.mjs'

const SELECT = 'id,title,organization,city,province,country,type,employment_type,source,post_date,deadline,summary,description,job_positions,requirements,apply_procedure,apply_link,is_archived'
export async function fetchIndexRows({url,key,fetcher=fetch}) {
  if (!url || !key) throw new Error('Public Supabase build configuration is required.')
  const base = new URL(url)
  if (base.protocol !== 'https:' || base.username || base.password) throw new Error('Invalid public API URL.')
  const rows = []
  for (let i=0; i<1000; i++) {
    const endpoint = new URL('/rest/v1/jobs_public',base)
    endpoint.search = new URLSearchParams({select:SELECT, is_archived:'eq.false', order:'id.asc', limit:'200',offset:String(rows.length)})
    const response = await fetcher(endpoint,{headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(20000)})
    if (!response.ok) throw new Error('Could not fetch public vacancy index: HTTP '+response.status)
    const page = await response.json()
    if (!Array.isArray(page)) throw new Error('Unexpected vacancy index response.')
    if (!page.length) return rows
    rows.push(...page)
  }
  throw new Error('Vacancy index exceeded safe pagination limit.')
}

async function main() {
  const dist = 'dist'
  await access(join(dist,'index.html'))
  const rows = await fetchIndexRows({url:process.env.VITE_SUPABASE_URL,key:process.env.VITE_SUPABASE_ANON_KEY})
  const generated = generatePages(rows)
  const publisherId = process.env.ADSENSE_PUBLISHER_ID?.trim()
  const ads = adsTxt(publisherId)
  const home = await readFile(join(dist,'index.html'),'utf8')
  const verifiedHome = withAdSenseVerification(withSearchConsoleVerification(home, process.env.SEARCH_CONSOLE_VERIFICATION?.trim()), publisherId)
  if (home !== verifiedHome) await writeFile(join(dist,'index.html'), verifiedHome, 'utf8')
  // Replace the previous snapshot so removed/expired jobs cannot linger in the new artifact.
  await rm(join(dist,'vacancies'),{recursive:true,force:true})
  for (const page of generated.pages) {
    const dir = join(dist,page.path.slice(1))
    await mkdir(dir,{recursive:true})
    await writeFile(join(dir,'index.html'),withAdSenseVerification(page.html,publisherId),'utf8')
  }
  await writeFile(join(dist,'sitemap.xml'),generated.sitemap,'utf8')
  await writeFile(join(dist,'phase3-index.json'), JSON.stringify({generatedAt:new Date().toISOString(), indexedVacancies:generated.jobCount})+'\n')
  if (ads) await writeFile(join(dist,'ads.txt'),ads,'utf8')
  else await rm(join(dist,'ads.txt'),{force:true})
  console.log('Search index generated with '+generated.jobCount+' current vacancies.')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
