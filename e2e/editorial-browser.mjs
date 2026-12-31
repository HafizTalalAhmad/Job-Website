import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, extname, join } from 'node:path'
import { chromium } from 'playwright'
import { generateEditorialPages } from '../scripts/editorial.mjs'

const root=resolve('dist'), origin='https://pakistanjobservice.com'
for (const page of generateEditorialPages()) {
  const dir=join(root,page.path.slice(1))
  await mkdir(dir,{recursive:true});await writeFile(join(dir,'index.html'),page.html)
}
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})})
const context=await browser.newContext({viewport:{width:360,height:800}})
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ico':'image/x-icon','.png':'image/png','.jfif':'image/jpeg'}
await context.route(origin+'/**',async route=>{
  let path=new URL(route.request().url()).pathname
  if(path.endsWith('/')) path+='index.html'
  const file=resolve(root,'.'+path)
  if(!file.startsWith(root+'/'))return route.abort()
  try{await route.fulfill({status:200,contentType:mime[extname(file)]||'application/octet-stream',body:await readFile(file)})}catch{await route.fulfill({status:404,body:'not found'})}
})
await context.route(url=>url.origin!==origin,route=>route.abort())
const page=await context.newPage()
const errors=[];page.on('pageerror',e=>errors.push(e.message))
try {
  await page.goto(origin+'/#/about')
  await page.getByRole('heading',{name:'About Pakistan Jobs Hub'}).waitFor()
  const menu=page.getByRole('button',{name:/Menu/})
  assert.equal(await menu.getAttribute('aria-expanded'),'false')
  await menu.click();assert.equal(await menu.getAttribute('aria-expanded'),'true')
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Career Guides'}).click()
  await page.getByRole('heading',{name:'Career and application guides'}).waitFor()
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),origin+'/career-guides/')
  await page.getByRole('link',{name:'How to verify a Pakistani government job advertisement'}).click()
  await page.getByRole('heading',{name:'How to verify a Pakistani government job advertisement'}).waitFor()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.getByRole('link',{name:'Report a correction'}).click()
  await page.getByRole('link',{name:'Open the contact form'}).click()
  await page.getByRole('heading',{name:'Contact Us',exact:true}).waitFor()
  await page.getByRole('textbox',{name:'Full name',exact:true}).waitFor()
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('Synthetic test only, never submitted')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.setViewportSize({width:1280,height:800})
  assert.ok(await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Career Guides'}).isVisible())
  assert.deepEqual(errors,[])
  console.log('Editorial mobile/desktop navigation, static guide, contact form and layout checks passed.')
} finally {await browser.close()}
