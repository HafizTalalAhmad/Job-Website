import React,{useEffect,useState} from 'react'
import {loadCandidates,saveCandidate,decideCandidate,sourceIsApproved} from '../lib/collectedCandidates'
const fields=[['title','Exact vacancy title',250],['organization','Hiring organization',250],['city','Work city',100],['province','Province / territory',100],['category','Job category',100],['industry','Industry',100],['employment_type','Employment type',100],['post_date','Publication date',10],['deadline','Closing date',10],['summary','Role summary',1000],['description','Vacancy details',12000],['job_positions','Position titles (one per line)',3000],['apply_procedure','Official application instructions',5000],['apply_link','Official application URL',2048]]
const empty=()=>Object.fromEntries(fields.map(([key])=>[key,'']))
export default function CollectedCandidatesPanel(){
  const [draft,setDraft]=useState(empty),[source,setSource]=useState(''),[editing,setEditing]=useState(false),[status,setStatus]=useState('pending'),[offset,setOffset]=useState(0),[rows,setRows]=useState([]),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[review,setReview]=useState(null),[note,setNote]=useState(''),[confirmed,setConfirmed]=useState(false)
  useEffect(()=>{const c=new AbortController();setLoading(true);setError('');loadCandidates(status,offset,c.signal).then(data=>{if(!c.signal.aborted){setRows(data);setLoading(false)}}).catch(e=>{if(!c.signal.aborted){setError(e.message);setRows([]);setLoading(false)}});return()=>c.abort()},[status,offset,revision])
  const refresh=()=>{setRows([]);setOffset(0);setRevision(v=>v+1)}
  async function save(e){
    e.preventDefault();if(busy)return;setBusy(true);setError('');setMessage('')
    try{
      const values=Object.fromEntries(Object.entries(draft).map(([k,v])=>[k,v.trim()]))
      values.job_positions=values.job_positions.split('\n').map(x=>x.trim()).filter(Boolean)
      if(!values.job_positions.length||!sourceIsApproved(source.trim()))throw Error('Enter at least one position and an official notice URL.')
      await saveCandidate(source.trim(),values);setDraft(empty());setSource('');setEditing(false);setStatus('pending');refresh();setMessage('Candidate saved privately. It has not been published.')
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function decide(e){
    e.preventDefault();if(busy||!review)return
    if(review.decision==='published'&&!confirmed)return
    setBusy(true);setError('');setMessage('')
    try{
      const result=await decideCandidate(review.row.id,review.decision,note)
      setReview(null);setNote('');setConfirmed(false);refresh();setMessage(result.status==='published'?'Publication confirmed. Reload the page to refresh the live job inventory.':'Candidate rejected and retained in the review history.')
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  return <section className="panel" aria-label="Government vacancy review queue">
    <div className="panel-head-row"><h2 className="panel-title">Government Vacancy Review</h2><button type="button" className="action-btn" onClick={()=>setEditing(v=>!v)} disabled={busy}>{editing?'Close draft form':'Add collected vacancy'}</button></div>
    <p className="panel-intro">Save original NJP, FPSC and provincial commission notices privately. Check the original notice, location, role details, amendments and closing date before explicitly publishing. No collected draft is visible to job seekers.</p>
    {editing&&<form onSubmit={save} className="contact-form"><label>Original official notice URL<input value={source} type="url" required maxLength={2048} onChange={e=>setSource(e.target.value)} placeholder="https://www.njp.gov.pk/…"/></label>
      {fields.map(([key,label,max])=><label key={key}>{label}{['summary','description','job_positions','apply_procedure'].includes(key)?<textarea required maxLength={max} rows={key==='description'?5:3} value={draft[key]} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))}/>:<input required maxLength={max} type={key.endsWith('_date')||key==='deadline'?'date':key==='apply_link'?'url':'text'} value={draft[key]} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))}/>}</label>)}
      <button type="submit" className="action-btn" disabled={busy}>Save for review — do not publish</button></form>}
    <div className="admin-toolbar"><label>Queue status <select value={status} onChange={e=>{setStatus(e.target.value);setRows([]);setOffset(0);setReview(null)}} disabled={busy}><option value="pending">Pending review</option><option value="published">Published</option><option value="rejected">Rejected</option></select></label><button className="action-btn secondary" type="button" onClick={refresh} disabled={busy}>Refresh</button></div>
    {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    {loading?<p role="status">Loading review queue…</p>:!rows.length?<p>No candidates in this queue.</p>:rows.slice(0,20).map(row=><article className="admin-message-item" key={row.id}>
      <h3>{row.draft.title}</h3><p>{row.draft.organization} · {row.draft.city} · Deadline {row.draft.deadline}</p>
      <p>Collected {new Date(row.collected_at).toLocaleString()} · {row.collection_origin==='daily_collector'?'Daily official-source collection':'Administrator draft'} · {row.status}</p>
      <a target="_blank" rel="noreferrer" href={sourceIsApproved(row.source_url)?row.source_url:undefined}>Original official notice</a>
      <details><summary>Review stored vacancy details</summary><dl>{fields.map(([key,label])=><React.Fragment key={key}><dt>{label}</dt><dd style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{Array.isArray(row.draft[key])?row.draft[key].join('\n'):String(row.draft[key]??'')}</dd></React.Fragment>)}</dl></details>
      {row.review_note&&<p>Review note: {row.review_note}</p>}{row.reviewed_at&&<p>Reviewed: {new Date(row.reviewed_at).toLocaleString()}</p>}
      {row.published_job_id&&<a href={'/#/job/'+row.published_job_id}>View published vacancy</a>}
      {row.status==='pending'&&<div className="admin-toolbar"><button type="button" className="action-btn" disabled={busy} onClick={()=>{setReview({row,decision:'published'});setNote('');setConfirmed(false)}}>Review and publish</button><button type="button" className="action-btn secondary" disabled={busy} onClick={()=>{setReview({row,decision:'rejected'});setNote('');setConfirmed(false)}}>Reject</button></div>}
    </article>)}
    <div className="admin-toolbar"><button type="button" className="action-btn secondary" disabled={offset===0||loading||busy} onClick={()=>setOffset(v=>Math.max(0,v-20))}>Previous</button><span>Page {offset/20+1}</span><button type="button" className="action-btn secondary" disabled={rows.length<=20||loading||busy} onClick={()=>setOffset(v=>v+20)}>Next</button></div>
    {review&&<form onSubmit={decide} className="admin-message-item contact-form"><h3>{review.decision==='published'?'Confirm publication':'Confirm rejection'}: {review.row.draft.title}</h3><label>Review note<textarea required minLength={3} maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label>
      {review.decision==='published'&&<label><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I checked the original notice, applicable role details, open deadline and official application instructions. Publish this vacancy now.</label>}
      <div className="admin-toolbar"><button type="submit" className="action-btn" disabled={busy||review.decision==='published'&&!confirmed}>{review.decision==='published'?'Publish reviewed vacancy':'Reject candidate'}</button><button type="button" className="action-btn secondary" disabled={busy} onClick={()=>setReview(null)}>Cancel</button></div></form>}
  </section>
}
