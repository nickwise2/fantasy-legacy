import {node,box,p,sub,stat,pick} from './components.js'
import {table,select} from './playoffs.js'
import {num} from './records.js?v=league1'

function action(text,click){
  const el=node('button','action',text)
  el.type='button'
  el.onclick=click
  return el
}
export function offerForm(data,request,current){
  const el=box('intel',sub('Compare the fantasy points each side scored over the remaining full weeks. Results include bench points and exclude weeks with missing scores. This comparison stays on this page.'))
  const choices=data.choices
  if(!choices.length||!data.through){
    el.append(sub('No completed weeks or players available for this season.'))
    return el
  }
  const names=new Map(choices.map(c=>[c.id,c.name]))
  const ids=a=>a.map(id=>names.get(id)).join(', ')
  const keep=box('intel'),want=box('intel'),weeks=box('filters raceFilters'),out=box('intel')
  let kept=[],wanted=[],first=null,last=data.last,seq=0
  function clear(){
    seq++
    out.replaceChildren()
  }
  function side(panel,title,selected,mine){
    const list=choices.filter(c=>(!mine||c.mine)&&!kept.includes(c.id)&&!wanted.includes(c.id))
    const menu=select(title,[['','Choose a player'],...list.map(c=>[c.id,c.name+' · '+c.id])],'',id=>{
      if(!id)return
      selected.push(id);clear();draw()
    })
    panel.replaceChildren(menu)
    for(const id of selected)panel.append(action('Remove '+names.get(id)+' ×',()=>{
      selected.splice(selected.indexOf(id),1);clear();draw()
    }))
  }
  function draw(){
    side(keep,'Players you kept',kept,true);side(want,'Players you wanted',wanted,false)
    const options=[['','Select week'],...Array.from({length:data.max},(_,i)=>[i+1,'Week '+(i+1)])]
    weeks.replaceChildren(select('First full week after rejection',options,first??'',v=>{first=Number(v);clear()}),
      select('League final week',options,last??'',v=>{last=Number(v);clear()}))
  }
  if(data.missing)el.append(p('alert',pick(data.missing,'transaction week')+' unavailable. Some offers and players may be missing.'))
  if(data.offers.length){
    for(const o of data.offers){
      const day=new Date(o.declinedAt).toLocaleDateString('en-US',{timeZone:'America/New_York'})
      el.append(action(day+' · '+ids(o.kept)+' for '+ids(o.wanted),()=>{
        kept=[...o.kept];wanted=[...o.wanted];first=null;clear();draw()
      }))
    }
  }else el.append(sub('No outgoing rejections came through the league feed. Use the offer in Sleeper Trade History to select players and weeks below.'))
  const compare=action('Compare points',async()=>{
    clear()
    if(!kept.length||!wanted.length||kept.some(id=>wanted.includes(id))||!first||!last||first>last){
      out.append(p('alert','Pick different players on both sides and choose a valid first and final week.'));return
    }
    const n=seq
    out.append(sub('Checking completed matchups…'))
    try{
      const d=await request({action:'compare',kept,wanted,first,last})
      if(!current()||!d||n!==seq)return
      const margin=Math.round((d.wanted-d.kept)*100)/100
      out.replaceChildren(box('secondary',
        stat('Kept',num(d.kept),ids(kept),'accent'),stat('Wanted',num(d.wanted),ids(wanted),'gold')))
      if(d.comparable)out.append(p('path',margin===0?'Even on recorded points.':(margin>0?'Players you wanted':'Players you kept')+' scored '+num(Math.abs(margin))+' more points.'))
      if(d.results.length)out.append(sub(d.comparable+' of '+d.results.length+' final weeks had scores for every selected player. Dashes are missing evidence.'),
        table('Weekly fantasy points',['Week','Kept','Wanted'],d.results.map(w=>[w.week,num(w.kept),num(w.wanted)])))
      else out.append(sub('No final results yet after the selected start.'))
    }catch(e){if(current()&&seq===n)out.replaceChildren(p('alert',e.display?e.message:'Couldn’t check these scores. Try again.'))}
  })
  el.append(box('secondary',keep,want),weeks,sub('Through Week '+data.through+' · Choose the first full week after the decline. The partial week is excluded. A player must have a recorded league roster or transaction.'),compare,out)
  draw()
  return el
}

function poster(slide,season,index){
  const canvas=document.createElement('canvas')
  canvas.width=1080;canvas.height=1920
  const ctx=canvas.getContext('2d')
  const bg=ctx.createLinearGradient(0,0,1080,1920)
  bg.addColorStop(0,'#15315d');bg.addColorStop(.45,index%2?'#42258b':'#123e60');bg.addColorStop(1,'#061321')
  ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1920)
  for(let n=0;n<13;n++){
    ctx.strokeStyle='#93dcff30';ctx.lineWidth=4;ctx.beginPath()
    ctx.arc(900,240,95+n*39,0,Math.PI*2);ctx.stroke()
  }
  const type=(value,size,y,color,width=890)=>{
    ctx.fillStyle=color;ctx.font='900 '+size+'px sans-serif'
    ctx.fillText(String(value),92,y,width)
  }
  type('FantasyLocker',52,130,'#94eaff')
  type(season.year+'    /    SEASON WRAP',41,476,'#ffda8e')
  type(slide.title,82,665,'#fff')
  type(slide.value,166,907,'#94eaff')
  let line='',y=1060
  const words=String(slide.detail||'').split(/\s+/)
  ctx.font='900 43px sans-serif'
  for(const word of words){
    if(line&&ctx.measureText(line+' '+word).width>880){
      if(y>=1480){line+='…';break}
      type(line,43,y,'#fff');line='';y+=64
    }
    line=(line+' '+word).trim()
  }
  type(line,43,y,'#fff')
  type(season.league_name,52,1690,'#fff')
  type('FANTASYLOCKERAPP.COM',33,1806,'#ffda8e')
  const a=node('a','')
  a.href=canvas.toDataURL('image/png')
  a.download='FantasyLocker-'+season.year+'-'+(index+1)+'.png'
  a.click()
}
export function showWrap(story,season){
  const slides=story?.chapters??story?.slides
  if(story?.id!==season.id||story.year!==season.year||story.schema_version!=='league-wrapped-v1'||
     story.scope!=='personal_recorded'||story.access!=='preview'||!Array.isArray(slides)||slides.length<2||
     slides.some(s=>!s.title||!s.value||!s.evidence?.length||s.evidence.some(e=>e.record_id!==season.id)))throw Error()
  const el=box('intel')
  let i=0
  function draw(){
    const slide=slides[i]
    const card=box('wrapStory'+(i%2?' violet':''),p('kicker',season.year+' · '+season.league_name),
      node('h4','',slide.title),node('strong','',slide.value),p('',slide.detail||''))
    for(const f of slide.facts??[])card.append(sub(f.label+' · '+f.value))
    if(slide.leaders?.length)card.append(table('Top starters',['Player','Points','Starts'],slide.leaders.map(x=>[x.name,num(x.points),x.starts])))
    const prev=action('Previous',()=>{i--;draw()})
    const next=action('Next',()=>{i++;draw()})
    prev.disabled=i===0;next.disabled=i===slides.length-1
    const count=p('eyeline',(i+1)+' / '+slides.length)
    count.setAttribute('role','status')
    el.replaceChildren(card,box('utility',prev,count,next),action('Download story image',()=>poster(slide,season,i)),
      sub('The image includes your league name and the main story. Review it before sharing.'))
  }
  draw()
  return el
}
