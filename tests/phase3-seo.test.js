import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { generatePages, eligibleJobs, jobSchema, adsTxt, mapJob, withSearchConsoleVerification, withAdSenseVerification } from '../scripts/seo.mjs'
import { fetchIndexRows } from '../scripts/build-seo.mjs'

const today = '2026-12-28'
const job = {id:'123',title:'Data Analyst',organization:'Public Agency',city:'Islamabad',province:'Islamabad',country:'In Pakistan',type:'government',employment_type:'Full Time',source:'Official careers listing',post_date:'2026-12-27',deadline:today,summary:'Data analysis',description:'Analyze program data.',job_positions:['Data Analyst'],apply_procedure:'Submit through the official portal.',apply_link:'https://www.njp.gov.pk/jobs/123',is_archived:false}
const byPath = (gen,path) => gen.pages.find(p=>p.path===path)
test('index includes only published, open, complete vacancies; today inclusive',()=>{
  const candidates=[job,{...job,id:'2',deadline:'2026-12-27'},{...job,id:'3',is_archived:true},{...job,id:'4',apply_link:'https://example.com/jobs'},{...job,id:'5',post_date:'2026-12-29',deadline:'2026-12-30'},{...job,id:'6',description:''},{...job,id:'7'},{...job,id:'../escape'},{...job,id:'government'},{...job,id:'9',is_archived:null}]
  assert.deepEqual(eligibleJobs(candidates,today).map(j=>j.id),['123'])
  assert.equal(eligibleJobs([job],'2026-12-29').length,0)
})
test('single job has schema, true canonical path and live application route',()=>{
  const gen=generatePages([job],today)
  const html=byPath(gen,'/vacancies/123/').html
  assert.match(html, /<h1>Data Analyst<\/h1>/)
  assert.match(html, /https:\/\/pakistanjobservice\.com\/vacancies\/123\//)
  assert.match(html, /href="\/#\/job\/123"/)
  const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])
  assert.equal(schema['@type'],'JobPosting')
  assert.equal(schema.validThrough,today+'T23:59:59+05:00')
  assert.equal(schema.employmentType,'FULL_TIME')
  assert.equal(schema.jobLocation.address.addressCountry,'PK')
  assert.equal(schema.baseSalary,undefined)
  assert.doesNotMatch(byPath(gen,'/vacancies/').html,/JobPosting/)
  assert.match(gen.sitemap,/vacancies\/123\//)
})
test('combined notices, unclear locations and remote jobs omit potentially misleading JobPosting',()=>{
  for (const row of [{...job,job_positions:['Data Analyst','Developer']},{...job,country:'Unknown'},{...job,employment_type:'Remote'},{...job,job_positions:['Junior Analyst']}]) {
    assert.equal(jobSchema(mapJob(row),today),null)
  }
})
test('empty and expired sectors are excluded from sitemap; no simulated vacancies',()=>{
  const gen=generatePages([{...job,deadline:'2026-12-27'}],today)
  assert.equal(gen.jobCount,0)
  assert.match(byPath(gen,'/vacancies/government/').html,/noindex,follow/)
  assert.doesNotMatch(gen.sitemap,/vacancies\/government\//)
  assert.doesNotMatch(gen.sitemap,/vacancies\//)
  assert.match(byPath(gen,'/vacancies/').html,/noindex,follow/)
  assert.doesNotMatch(gen.sitemap,/vacancies\/123\//)
})
test('untrusted fields are escaped in HTML and structured data',()=>{
  const bad={...job,title:'Data <script>alert(1)</script>',job_positions:[],organization:'" <img src=x onerror=alert(1)>',description:'</script><script>alert(1)</script>'}
  const html=byPath(generatePages([bad],today),'/vacancies/123/').html
  assert.doesNotMatch(html,/<script>alert\(1\)<\/script>|<img src=x/)
  assert.match(html,/&lt;script&gt;/)
})
test('ads.txt is opt-in with valid publisher ID; no placeholder or ad scripts',()=>{
  assert.equal(adsTxt(''),'')
  assert.throws(()=>adsTxt('ca-pub-1234'))
  assert.equal(adsTxt('pub-1234567890123456'),'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n')
  assert.doesNotMatch(generatePages([job],today).pages[0].html,/adsbygoogle|googlesyndication/)
})
test('fetch paginates public fields with anon access only and fails on API errors',async()=>{
  const requests=[]
  const rows=await fetchIndexRows({url:'https://site.supabase.co',key:'public-key',fetcher:async (url,opts)=>{
    requests.push([url,opts])
    return {ok:true,json:async()=>requests.length===1?[job]:[]}
  }})
  assert.equal(rows.length,1)
  assert.equal(requests[0][0].pathname,'/rest/v1/jobs_public')
  assert.equal(requests[0][0].searchParams.get('is_archived'),'eq.false')
  assert.equal(requests[1][0].searchParams.get('offset'),'1')
  assert.equal(requests[0][1].headers.Authorization,'Bearer public-key')
  assert.ok(!/email|subscriber|contact/i.test(requests[0][0].searchParams.get('select')))
  await assert.rejects(fetchIndexRows({url:'https://site.supabase.co',key:'public-key',fetcher:async()=>({ok:false,status:403})}),/403/)
})

test('nonspecific cities do not get JobPosting markup',()=> {
  for (const city of ['Nationwide','Various cities','Pakistan','N/A','Unknown','-','Multiple locations']) assert.equal(jobSchema(mapJob({...job,city}),today),null)
  assert.ok(jobSchema(mapJob(job),today))
})
test('Search Console verification is opt-in, safe and not a tracking tag',()=> {
  const html='<html><head><title>Home</title></head><body></body></html>'
  assert.equal(withSearchConsoleVerification(html,''),html)
  const token='AbcdEFghIJklMNopQRstUVWxyz_0123456789'
  const result=withSearchConsoleVerification(html,token)
  assert.match(result,/name="google-site-verification"/)
  assert.ok(result.includes(token))
  assert.doesNotMatch(result,/<script|googletagmanager|google-analytics/)
  assert.throws(()=>withSearchConsoleVerification(html,'"><script>alert(1)</script>'))
  assert.throws(()=>withSearchConsoleVerification(result,token))
})

test('canonical host matches actual apex across homepage, robots, sitemap and job schemas',()=>{
  const home=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  const robots=readFileSync(new URL('../public/robots.txt',import.meta.url),'utf8')
  const staticSitemap=readFileSync(new URL('../public/sitemap.xml',import.meta.url),'utf8')
  const gen=generatePages([job],today)
  assert.match(home,/rel="canonical" href="https:\/\/pakistanjobservice\.com\//)
  assert.match(home,/property="og:url" content="https:\/\/pakistanjobservice\.com\//)
  assert.match(robots,/Sitemap: https:\/\/pakistanjobservice\.com\/sitemap\.xml/)
  assert.match(staticSitemap,/<loc>https:\/\/pakistanjobservice\.com\/<\/loc>/)
  assert.match(gen.sitemap,/<loc>https:\/\/pakistanjobservice\.com\/<\/loc>/)
  assert.equal(jobSchema(mapJob(job),today).url,'https://pakistanjobservice.com/vacancies/123/')
  for(const generated of gen.pages) assert.ok(generated.html.includes('rel="canonical" href="https://pakistanjobservice.com'+generated.path+'"'))
  assert.doesNotMatch(gen.sitemap,/www\.pakistanjobservice\.com/)
})

test('AdSense verification metadata is inert and uses the verified publisher identifier',()=> {
  const html='<html><head></head><body></body></html>'
  assert.equal(withAdSenseVerification(html,''),html)
  const result=withAdSenseVerification(html,'pub-1234567890123456')
  assert.match(result, /<meta name="google-adsense-account" content="ca-pub-1234567890123456">/)
  assert.doesNotMatch(result,/<script|googlesyndication|googletagmanager/)
  assert.throws(()=>withAdSenseVerification(html,'pub-1234'))
  assert.throws(()=>withAdSenseVerification(result,'pub-1234567890123456'))
})
