import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve,extname } from 'node:path'
import { chromium } from 'playwright'
const origin='https://pakistanjobservice.com', endpoint='https://cjrtfplzbrmfnopsucyg.supabase.co/functions/v1/consent-analytics'
const root=resolve('dist-analytics-qa'), mime={'.html':'text/html','.js':'text/javascript','.css':'text/css'}
const browser=await chromium.launch({headless:true})
const context=await browser.newContext()
const events=[], external=[], errors=[]
await context.route(origin+'/**',async route=>{
 const path=new URL(route.request().url()).pathname,file=resolve(root,'.'+(path==='/'?'/e2e/analytics-harness.html':path))
 if(!file.startsWith(root+'/'))return route.abort()
 try{await route.fulfill({status:200,contentType:mime[extname(file)]||'application/octet-stream',body:await readFile(file)})}catch{await route.fulfill({status:404,body:'not found'})}
})
await context.route(url=>url.origin!==origin,async route=>{
 const req=route.request()
 if(req.url()!==endpoint){external.push(req.url());return route.abort()}
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-pjh-client'}
 if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
 assert.equal(req.method(),'POST')
 const h=req.headers();assert.equal(h.authorization,'Bearer qa-public-key');assert.equal(h.apikey,'qa-public-key');assert.equal(h['x-pjh-client'],'qa-public-key');assert.ok(!h.cookie);assert.ok(!h.referer)
 events.push(JSON.parse(req.postData()))
 return route.fulfill({status:204,headers})
})
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
const button=(name,p=page)=>p.getByRole('button',{name,exact:true})
const link=(name,p=page)=>p.getByRole('link',{name,exact:true})
const pause=()=>page.waitForTimeout(500)
async function expectCount(n){await pause();assert.equal(events.length,n)}
try{
 await page.goto(origin+'/');await button('Reject analytics').waitFor();await expectCount(0)
 await button('Reject analytics').click();await expectCount(0);await page.reload();await button('Analytics settings').waitFor();await expectCount(0)
 await button('Analytics settings').click();await button('Allow analytics').click();await expectCount(1)
 await link('Government').click();await expectCount(2)
 await link('Job').click();await expectCount(3)
 await page.getByRole('link',{name:'Synthetic apply link'}).click();await expectCount(4)
 for(const name of ['Admin','Editor','Setup','Search']){await link(name).click();await expectCount(4)}
 await link('Home').click();await expectCount(5)
 const other=await context.newPage();await other.goto(origin+'/#/privacy');await button('Withdraw analytics consent',other).click()
 await button('Analytics settings').waitFor();await link('Government').click();await expectCount(5);await page.reload();await expectCount(5)
 assert.deepEqual(events.map(e=>[e.action,e.category]),[['page_view','home'],['page_view','government_jobs'],['page_view','job_detail'],['application_click','job_detail'],['page_view','home']])
 assert.ok(events.every(e=>Object.keys(e).sort().join(',')==='action,category,type'))
 assert.ok(!JSON.stringify(events).includes('synthetic-'));assert.deepEqual(external,[]);assert.deepEqual(errors,[])
 console.log('Chromium consent relay test passed: opt-in, rejection, navigation, click, cross-tab withdrawal, no private routes or Google browser traffic.')
}finally{await browser.close()}
