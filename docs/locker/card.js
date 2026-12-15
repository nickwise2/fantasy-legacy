import {mark,pct,sportName} from './records.js?v=career2'

const white='#f5fbff', gold='#ffd186', sky='#85e4ff', muted='#b0cade'
function graphic(src){
  const image=new Image()
  image.src=src
  return image.decode().then(()=>image).catch(()=>null)
}
let ready
export function loadArt(){
  return ready??=Promise.all([graphic('/assets/mark.webp'),graphic('/locker/cup.svg'),document.fonts.ready])
}
export function cardStats(v,year='',single=false){
  const t=v.totals, sports=[...new Set(v.rows.map(s=>sportName(s.sport)))]
  const years=v.rows.map(s=>s.year).filter(Number.isInteger)
  const period=years.length===v.rows.length && years.length
    ?Math.min(...years)===Math.max(...years)?String(years[0]):Math.min(...years)+'–'+Math.max(...years)
    :'All years'
  const streak=(v.facts.get('season_win_streak')||[])[0]?.value
  return {
    title:year?'Season record':'Career record', year,
    scope:[sports.length===1?sports[0]:'All sports',single?'One league':t.league_count+' '+(t.league_count===1?'league':'leagues'),year||period].join('  ·  '),
    record:v.played.length?mark(t):'—', rate:v.played.length?pct(t.win_rate):'—',
    titles:v.finals.length&&Number.isInteger(t.championships)?String(t.championships):'—',
    coverage:v.finals.length+' recorded '+(v.finals.length===1?'finish':'finishes'),
    seasons:String(v.rows.length), games:v.played.length?t.games+(t.games===1?' game':' games'):'No scored games',
    recorded:v.played.length+' of '+v.rows.length+(v.rows.length===1?' league season':' league seasons')+' with records',
    streak:Number.isInteger(streak)&&streak>0?streak:null
  }
}
export function paintCard(canvas,art,d,handle=''){
  const [logo,cup]=art
  const ctx=canvas.getContext('2d')
  canvas.width=1080;canvas.height=1350
  const text=(s,x,y,sz,color=white,max=920,display=false)=>{
    ctx.fillStyle=color
    ctx.font='800 '+sz+'px '+(display?'Display':'Manrope')+', sans-serif'
    ctx.fillText(String(s),x,y,max)
  }
  const line=(y,x=72,width=936)=>{ctx.fillStyle='#3b536a';ctx.fillRect(x,y,width,2)}
  const grad=ctx.createLinearGradient(0,0,850,1270)
  grad.addColorStop(0,'#133d57');grad.addColorStop(.46,'#0b1b32');grad.addColorStop(1,'#030c19')
  ctx.fillStyle=grad;ctx.fillRect(0,0,1080,1350)
  const glow=ctx.createRadialGradient(840,370,0,840,370,436)
  glow.addColorStop(0,'#2eadd650');glow.addColorStop(1,'#2eadd600')
  ctx.fillStyle=glow;ctx.fillRect(0,0,1080,900)
  ctx.save()
  ctx.lineWidth=2;ctx.strokeStyle='#a8e6ff17'
  for(let i=0;i<9;i++){
    ctx.beginPath();ctx.arc(851,397,190+21*i,0,Math.PI*2);ctx.stroke()
  }
  ctx.restore()
  if(logo)ctx.drawImage(logo,72,61,58,58)
  text('FantasyLocker',logo?146:72,106,40)
  ctx.textAlign='right';text(handle||'MY LOCKER',1008,104,34,sky,462);ctx.textAlign='left'
  line(156)
  text(d.scope.toUpperCase(),72,239,35,sky,925)
  text(d.title.toUpperCase(),72,355,85,white,582,true)
  text(d.record,65,518,156,gold,595,true)
  if(cup)ctx.drawImage(cup,646,237,400,356)
  text('WINS     /     LOSSES     /     TIES',75,586,27,muted,557)
  line(649)
  const pair=(x,y,value,label,color,detail)=>{
    text(label,x,y,32,muted,423)
    text(value,x,y+111,114,color,423,true)
    if(detail)text(detail,x,y+163,28,muted,420)
  }
  pair(72,727,d.titles,'Championships',gold,d.coverage)
  pair(568,727,d.rate,'Win rate',sky,d.games)
  line(940)
  pair(72,1010,d.seasons,'League seasons',white)
  if(d.streak)pair(568,1010,d.streak+' W','Best single-season streak',white)
  else pair(568,1010,d.recorded.split(' ')[0],'With W–L–T records',white)
  text(d.recorded,74,1179,28,muted)
  line(1211)
  text('How do you stack up?',72,1290,38,white,453)
  ctx.textAlign='right';text('fantasylockerapp.com',1008,1290,35,sky,457)
  canvas.setAttribute('aria-label',[handle||'My Locker',d.scope,d.title,d.record,'Win rate '+d.rate,'Titles '+d.titles,d.coverage,d.recorded,d.streak?'Best single-season streak '+d.streak+' wins':''].filter(Boolean).join('. '))
}
