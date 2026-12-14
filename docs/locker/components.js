import {num} from './records.js?v=league1'
function node(tag,cls,...content){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  // League, manager and team names are untrusted text.
  el.append(...content)
  return el
}
const box=(cls,...c)=>node('div',cls,...c)
const p=(...c)=>node('p',...c)
const sub=(...c)=>p('sub',...c)
const cup=()=>{
  const img=node('img','trophy')
  img.src='cup.svg';img.alt=''
  return img
}
function link(title,page){
  const b=node('button','jump',title+' →')
  b.type='button';b.dataset.go=page
  return b
}
function section(title,desc,action){
  const heading=box('heading',node('h3','',title))
  if(action)heading.append(action)
  const section=node('section','section',heading)
  if(desc)section.append(sub(desc))
  return section
}
function stat(title,value,note,color=''){
  return box('stat '+color,p('eyeline',title),node('strong','',value),sub(note))
}
const pick=(n,one,many=one+'s')=>num(n)+' '+(n===1?one:many)
export {node,box,p,sub,cup,link,section,stat,pick}
