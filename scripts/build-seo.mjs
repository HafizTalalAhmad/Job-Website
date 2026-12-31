import { mkdir, writeFile, rm, access, readFile, copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { generatePages, adsTxt, withSearchConsoleVerification, withAdSenseVerification } from './seo.mjs'

import { generateEditorialPages } from './editorial.mjs'
import { fetchIndexRows } from './index-data.mjs'
export { fetchIndexRows } from './index-data.mjs'

async function main() {
  const dist = 'dist'
  await access(join(dist,'index.html'))
  const rows = await fetchIndexRows({url:process.env.VITE_SUPABASE_URL,key:process.env.VITE_SUPABASE_ANON_KEY})
  const generated = generatePages(rows, undefined, generateEditorialPages())
  // Publish browser-safe copies of the shared eligibility and public read code.
  const runtimeDir = join(dist,'vacancy-index')
  await mkdir(join(runtimeDir,'scripts'),{recursive:true})
  await mkdir(join(runtimeDir,'src','utils'),{recursive:true})
  for (const file of ['seo.mjs','index-data.mjs','live-index.mjs']) {
    await copyFile(new URL('./'+file,import.meta.url),join(runtimeDir,'scripts',file))
  }
  await copyFile(new URL('../src/utils/jobQuality.js',import.meta.url),join(runtimeDir,'src','utils','jobQuality.js'))
  // This is exactly the public anonymous key already shipped in the SPA, never a service-role credential.
  await writeFile(join(runtimeDir,'scripts','config.mjs'),
    'export default '+JSON.stringify({url:process.env.VITE_SUPABASE_URL,key:process.env.VITE_SUPABASE_ANON_KEY})+';\n')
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
