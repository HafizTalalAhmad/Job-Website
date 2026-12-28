import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { chromium } from 'playwright'
const origin='https://pakistanjobservice.com'
const root=resolve('dist-analytics-qa')
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css'}
const browser=await chromium.launch({headless:true})
const context=await browser.newContext({serviceWorkers:'block'})
const google=[]
const collected=[]
const other=[]
const errors=[]
// Serve the synthetic test build under the exact expected origin, without hitting production.
await context.route(origin+'/**',async route=>{
 const path=new URL(route.request().url()).pathname
 const file=resolve(root,'.'+(path==='/'?'/e2e/analytics-harness.html':path))
 if(!file.startsWith(root+'/'))return route.abort()
 try {await route.fulfill({status:200,contentType:mime[extname(file)]||'application/octet-stream',body:await readFile(file)})}
 catch {await route.fulfill({status:404,body:'not found'})}
})
// Only download the legitimate vendor tag into a disposable browser with synthetic data.
// All measurement and other non-site requests are captured or blocked, never forwarded.
await context.route(url=>url.origin!==origin, async route=>{
 const request=route.request(), url=new URL(request.url())
 google.push({url:request.url(),referer:request.headers().referer||'',body:request.postData()||''})
 if(url.hostname==='www.googletagmanager.com' && /^\/gtag\/(js|destination)$/.test(url.pathname)) return route.continue()
 if(/(^|\.)google-analytics\.com$/.test(url.hostname)&&url.pathname.includes('/collect')){
   collected.push({url:request.url(),body:request.postData()||'',referrer:request.headers().referer||''})
   return route.fulfill({status:204,headers:{'access-control-allow-origin':'*'}})
 }
 other.push(url.hostname+url.pathname);return route.abort()
})
const page=await context.newPage()
page.on('pageerror',e=>errors.push(e.message))
const pause=()=>page.waitForTimeout(750)
const button=(name)=>page.getByRole('button',{name,exact:true})
const link=(name)=>page.getByRole('link',{name,exact:true})
const frame=()=>page.locator('iframe[title="Optional visitor statistics"]')
const noTracker=async(label)=>{
 await pause()
 assert.equal(await frame().count(),0,label+' mounted frame')
}
const count=()=>google.length
const before=()=>assert.equal(count(),0,'Google contacted without opt-in')
const eventCount=(event)=>collected.filter(r=>new URL(r.url).searchParams.get('en')===event||r.body.includes('en='+event)).length
async function waitEvent(event,minimum){
 for(let i=0;i<40;i++){
  if(eventCount(event)>=minimum)return
  await page.waitForTimeout(250)
 }
 throw Error('Vendor tag did not produce expected '+event+'; leave activation disabled.')
}
try{
 await page.goto(origin+'/')
 await button('Reject analytics').waitFor()
 await noTracker('No choice'); before()
 await button('Reject analytics').click()
 await noTracker('Rejected'); before()
 await page.reload()
 await button('Analytics settings').waitFor()
 await noTracker('Persisted rejection'); before()
 await button('Analytics settings').click()
 await button('Allow analytics').click()
 await frame().waitFor({state:'attached'})
 assert.equal(await frame().getAttribute('sandbox'),'allow-scripts')
 assert.equal(await frame().getAttribute('referrerpolicy'),'no-referrer')
 await waitEvent('page_view',1)
 assert.equal(eventCount('page_view'),1,'Duplicate home view')
 await link('Government').click()
 await waitEvent('page_view',2)
 await link('Job').click()
 await waitEvent('page_view',3)
 await page.getByRole('link',{name:'Synthetic apply link'}).click()
 await waitEvent('application_click',1)
 for(const name of ['Admin','Editor','Setup','Search']){
  await link(name).click()
  await noTracker(name)
 }
 const safeCount=count()
 await pause()
 assert.equal(count(),safeCount,'Private routes caused Google requests')
 await link('Home').click()
 await frame().waitFor({state:'attached'})
 await link('Privacy').click()
 await button('Withdraw analytics consent').click()
 await link('Home').click()
 await noTracker('Withdrawn')
 const revoked=count()
 await page.reload()
 await noTracker('Withdrawal persisted')
 assert.equal(count(),revoked)
 // Verify all observed request data and headers, including Google script loads.
 const all=JSON.stringify(google)
 for(const bad of ['synthetic-secret','synthetic-job-id','/admin','/editor','/account-setup','/jobs/all?search']) assert.ok(!all.includes(bad),'Private data in vendor request: '+bad)
 assert.ok(collected.every(r=>!r.referrer||r.referrer===origin+'/analytics-frame.html'),'Unexpected referrer')
 assert.ok(!other.some(x=>/doubleclick|googleadservices|googlesyndication/.test(x)),'Advertising endpoint attempted')
 assert.equal(errors.length,0,errors.join('; '))
 console.log('Browser privacy checks passed: consent gate, rejection, persisted choices, allowed events, sanitized payloads, denied routes and withdrawal.')
 console.log('Intercepted page views:',eventCount('page_view'),'application clicks:',eventCount('application_click'))
}finally {await browser.close()}
