import { blogPosts } from '../src/data/blogPosts.js'
import { aboutSections, contactIntro } from '../src/data/editorial.js'
import { page, escapeHtml } from './seo.mjs'

const guidePath = post => '/career-guides/' + post.id + '/'
const link = (path,title) => '<a href="'+escapeHtml(path)+'">'+escapeHtml(title)+'</a>'
const para = text => '<p>'+escapeHtml(text)+'</p>'
const make = (title,description,path,body) => ({path,index:true,html:page({title,description,path,body})})
export function generateEditorialPages() {
  const list = blogPosts.map(post => '<li><h2>'+link(guidePath(post),post.title)+'</h2>'+para(post.excerpt)+'</li>').join('')
  const guides = make('Career and application guides','Practical job application and interview guidance for job seekers in Pakistan.','/career-guides/','<h1>Career and application guides</h1><p>Practical guidance from Pakistan Jobs Hub. Always check the employer’s instructions for the vacancy you are applying to.</p><section><ul>'+list+'</ul></section>')
  const articles = blogPosts.map(post => make(post.title,post.excerpt,guidePath(post),
    '<p>'+link('/career-guides/','All career guides')+'</p><article><h1>'+escapeHtml(post.title)+'</h1><p class="note">'+escapeHtml(post.category)+' · '+escapeHtml(post.date)+'</p>'+para(post.excerpt)+post.content.map(para).join('')+'<p>'+link('/#/jobs/all','Browse current jobs')+' · '+link('/contact/','Report a correction')+'</p></article>'))
  const about = make('About Pakistan Jobs Hub','Learn about our independent vacancy listings, review process and career guides.','/about/','<article><h1>About Pakistan Jobs Hub</h1>'+aboutSections.map(s=>'<h2>'+escapeHtml(s.title)+'</h2>'+para(s.text)).join('')+'<p>'+link('/contact/','Contact Us')+'</p></article>')
  const contact = make('Contact Pakistan Jobs Hub','Report a vacancy correction, suspicious listing, privacy request or website feedback.','/contact/','<article><h1>Contact Us</h1>'+para(contactIntro)+'<p>'+link('/#/contact','Open the contact form')+'</p><p>'+link('/#/privacy','Privacy policy')+' · '+link('/about/','About Pakistan Jobs Hub')+'</p></article>')
  return [guides, ...articles, about, contact]
}
