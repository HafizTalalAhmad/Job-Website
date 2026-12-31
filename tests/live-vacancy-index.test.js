import { test } from 'node:test'
import assert from 'node:assert/strict'
import { currentIndexJobs,renderIndex } from '../scripts/live-index.mjs'
import { jobHeadline } from '../src/utils/jobHeadline.js'
import { generatePages } from '../scripts/seo.mjs'
const today='2027-01-01'
const row={id:'x1',title:'Chief Executive Officer',organization:'Public Agency',city:'Islamabad',province:'Islamabad Capital Territory',country:'In Pakistan',type:'government',employment_type:'Contract',source:'https://www.njp.gov.pk/jobs/10868',post_date:'2026-12-30',deadline:'2027-01-13',summary:'Long explanatory summary',description:'Lead operations.',job_positions:['Chief Executive Officer'],apply_procedure:'Apply online.',apply_link:'https://www.njp.gov.pk/jobs/10868',is_archived:false}
test('live index shares eligibility rules and reflects new edits and archives',()=>{
  assert.equal(currentIndexJobs([row],'government',today).length,1)
  assert.equal(currentIndexJobs([{...row,title:'Updated title'}],'government',today)[0].title,'Updated title')
  assert.equal(currentIndexJobs([{...row,is_archived:true}],'government',today).length,0)
  assert.equal(currentIndexJobs([{...row,deadline:'2026-12-31'}],'government',today).length,0)
  assert.equal(currentIndexJobs([row],'private',today).length,0)
})
test('live index keeps crawlable static links and adds enhancement only to index pages',()=>{
  const gen=generatePages([row],today)
  const listing=gen.pages.find(p=>p.path==='/vacancies/').html
  assert.match(listing,/href="\/vacancies\/x1\//)
  assert.match(listing,/id="live-vacancy-index"/)
  assert.match(listing,/src="\/vacancy-index\/scripts\/live-index.mjs"/)
  assert.doesNotMatch(gen.pages.find(p=>p.path==='/vacancies/x1/').html,/live-index.mjs/)
})
test('official headline uses exact title and preserves existing editorial summary',()=>{
  const job={title:row.title,summary:row.summary,type:row.type,source:row.source}
  assert.equal(jobHeadline(job),row.title)
  assert.equal(jobHeadline({...job,source:'The News'}),row.summary)
  assert.equal(jobHeadline({...job,type:'private'}),row.summary)
})
test('index renders untrusted title as text and routes new listings to live page',()=>{
  const doc={createElement(tag){return {tag,children:[],append(...args){this.children.push(...args)}}}}
  const container={replaceChildren(...args){this.children=args}}
  renderIndex(container,currentIndexJobs([{...row,title:'<img src=x onerror=alert(1)>'}],'government',today),doc)
  const anchor=container.children[0].children[0].children[0]
  assert.equal(anchor.href,'/#/job/x1')
  assert.equal(anchor.textContent,'<img src=x onerror=alert(1)>')
})
