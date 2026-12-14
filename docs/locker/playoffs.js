import {node,box,p,sub,section,stat,pick} from './components.js'
import {num,ordinal,mark,sportName} from './records.js?v=league1'

const chance=v=>!Number.isFinite(v)?'—':v<0.1?'<0.1%':v>99.9?'>99.9%':v.toFixed(1)+'%'
const score=v=>v.toLocaleString('en-US',{maximumFractionDigits:6})
const note=(title,...body)=>node('details','note',node('summary','',title),box('noteBody',...body))
function table(label,heads,rows){
  const el=node('table','leagueTable')
  const th=(val,scope)=>{
    const h=node('th','',val)
    h.scope=scope
    return h
  }
  el.append(node('caption','visually-hidden',label),node('thead','',node('tr','',...heads.map(x=>th(x,'col')))))
  const body=node('tbody','')
  for(const [first,...cells] of rows){
    body.append(node('tr','',th(first,'row'),...cells.map(x=>node('td','',x))))
  }
  el.append(body)
  const frame=box('tableScroll',el)
  frame.tabIndex=0
  frame.setAttribute('role','region')
  frame.setAttribute('aria-label',label)
  return frame
}

export function playoffHistory(v){
  const {known,appearances,rounds,covered,football}=v.postseason
  const panel=section('Playoff history','Completed seasons in your selected sports and leagues. Byes and consolation games are excluded from playoff wins.')
  const coverage=covered===null?'Partial bracket coverage':covered+' of '+football.length+' football brackets'
  panel.append(box('historyStats',
    stat('Appearances',known.length?num(appearances.length):'—',known.length+' of '+v.completed.length+' seasons covered','accent'),
    stat('Playoff wins',covered||rounds.length?num(rounds.length):'—',coverage),
    stat('Finals',v.finals.length?num(v.finals.filter(s=>s.finish<=2).length):'—',pick(v.finals.length,'known finish','known finishes')),
    stat('Championships',v.finals.length?num(v.titles.length):'—','Final first place','gold')))
  const seasons=v.completed.filter(s=>s.playoff_appearance===true||rounds.some(r=>r.record_id===s.id))
  if(seasons.length){
    panel.append(note('Playoff seasons and rounds won',...seasons.map(s=>{
      const wins=rounds.filter(r=>r.record_id===s.id).map(r=>r.round).sort((a,b)=>a-b)
      return box('finishRow',node('b','',s.year+' · '+s.league_name),
        sub([sportName(s.sport),s.team_name,s.finish===1?'Champion':s.finish?ordinal(s.finish)+' place':'',
          wins.length?'Won '+wins.map(n=>'Round '+n).join(', '):''].filter(Boolean).join(' · ')))
    })))
  }
  return panel
}

function select(title,options,value,update){
  const input=node('select','')
  input.setAttribute('aria-label',title)
  for(const [id,text] of options)input.add(new Option(text,String(id)))
  input.value=String(value)
  input.onchange=()=>update(input.value)
  return node('label','',title,input)
}
function buttons(label,choices,current,choose){
  const group=box('switches')
  group.setAttribute('role','group')
  group.setAttribute('aria-label',label)
  for(const [value,text] of choices){
    const btn=node('button','',text)
    btn.type='button'
    btn.setAttribute('aria-pressed',String(current===value))
    btn.onclick=()=>{if(value!==current)choose(value)}
    group.append(btn)
  }
  return group
}
function paths(r,o){
  const s=o.scenario
  const name=id=>r.teams.find(t=>t.id===id)?.name||'Opponent'
  if(!s)return null
  const panel=box('paths',p('kicker','Week '+s.week+' scenarios'))
  if(s.status==='clinched'||s.status==='eliminated'){
    panel.append(node('h4','',s.status==='clinched'?'Playoff spot secured':'Eliminated'),sub('Under standard seeding rules.'))
    return panel
  }
  panel.append(node('h4','',o.name+' vs. '+name(s.opponentID)))
  if(s.paths?.length){
    panel.append(sub('Each path secures a spot under standard seeding.'))
    for(const [i,path] of s.paths.entries()){
      const terms=['Beat '+name(s.opponentID)]
      if(path.lossTeamID!=null)terms.push(name(path.lossTeamID)+' loses')
      if(path.pointsTeamID!=null){
        const gap=path.pointsLead
        terms.push('Finish ahead of '+name(path.pointsTeamID)+' in total points'+(!Number.isFinite(gap)?'':
          gap===0?' (currently tied)':' (currently '+(gap>0?'ahead':'behind')+' by '+score(Math.abs(gap))+')'))
      }
      if(i)panel.append(p('eyeline','Or'))
      panel.append(p('path',terms.join(' + ')))
    }
  }
  if(s.ifWin!=null||s.ifLoss!=null){
    panel.append(box('secondary',stat('With a win',chance(s.ifWin),'Playoff odds','accent'),
      stat('With a loss',chance(s.ifLoss),'Playoff odds')))
  }
  if(s.ifWin==null||s.ifLoss==null)panel.append(sub('A win or loss estimate needs at least 100 matching simulations.'))
  if(s.winsToSecure!=null)panel.append(p('path','Winning '+s.winsToSecure+' of the remaining '+(r.end-s.week+1)+' secures a spot under standard seeding. Fewer wins could still be enough.'))
  if(s.watch){
    const w=s.watch
    panel.append(note('Another matchup to watch',node('b','',name(w.teamID)+' vs. '+name(w.opponentID)),
      sub(o.name+' has a '+chance(w.ifWin)+' chance if '+name(w.teamID)+' wins and '+chance(w.ifLoss)+' if they lose.')))
  }
  return panel
}
function trend(r){
  const chart=box('trend')
  for(const t of r.timeline.filter(t=>t.week<=r.through)){
    const bar=node('progress','')
    bar.max=100
    bar.setAttribute('aria-label','Week '+t.week+' playoff chance')
    if(Number.isFinite(t.chance))bar.value=t.chance
    chart.append(box('trendRow',node('span','','W'+t.week),sub(mark(t.record)),Number.isFinite(t.chance)?bar:sub('Unavailable'),node('b','',chance(t.chance))))
  }
  return chart
}
function odds(r,owner,league){
  const el=box('racePanel')
  if(r.issue)el.append(p('alert',r.issue))
  const rule=r.median?'Includes league median games':'Head-to-head record'
  if(league){
    const rows=[...r.outlooks].sort((a,b)=>(b.chance??-1)-(a.chance??-1))
    el.append(node('h4','','League playoff odds'),sub(rule+' · Seed estimates by finishing position.'),
      table('League playoff odds',['Team','Record','Playoffs',...rows[0].seeds.map((_,i)=>ordinal(i+1))],
        rows.map(o=>[o.name+(o.id===r.ownerID?' (you)':''),mark(o.record),chance(o.chance),...o.seeds.map(chance)])))
    for(const o of rows){
      const path=paths(r,o)
      if(path)el.append(note(o.name+' · Week '+o.scenario.week+' scenarios',path))
    }
  }else{
    const delta=Number.isFinite(r.change)?(r.change>0?'+':'')+num(r.change)+' percentage points from Week '+(r.through-1):'No earlier estimate'
    el.append(box('raceHero',
      box('',p('kicker',r.through===r.end?'Final seed estimate':'Playoff odds'),node('strong','',chance(owner.chance)),sub(delta)),
      box('',node('h4','',owner.name),p('teamRecord',mark(owner.record)),sub(rule+' · '+(r.spots==null?'Playoff field unavailable':pick(r.spots,'playoff spot'))))))
    const path=paths(r,owner)
    if(path)el.append(path)
    else if(!r.issue)el.append(sub(r.through===r.end?'The regular season has ended. Choose an earlier week to revisit scenarios.':'Scenarios begin with Week 7, after Week 6 is final.'))
    if(owner.seeds.length)el.append(note('Seed probabilities',
      table('Your estimated regular-season finishes',['Seed','Probability'],owner.seeds.map((v,i)=>[ordinal(i+1),chance(v)]))))
    if(r.timeline.length)el.append(note('Week-by-week playoff odds',trend(r)))
  }
  el.append(note('How the odds work',sub('These estimates use completed scores and the remaining schedule. Earlier forecasts use the current settings and schedule.'),
    sub((r.runs?num(r.runs)+' simulations. ':'')+'Seeds follow record, then points for, then higher points against. Remaining ties are randomized. Commissioner overrides can change seeding. A percentage alone never proves a clinch or elimination.')))
  return el
}
function swaps(r,owner,league){
  const el=box('racePanel',node('h4','','Schedule swap'),
    sub('Use the same scores against a different schedule. Direct meetings stay head-to-head. Only comparable final weeks count. Byes, playoffs and median bonuses are excluded.'))
  if(league){
    const matrix=r.schedules.map(row=>{
      const name=r.teams.find(t=>t.id===row.teamID)?.name
      return [name,...r.teams.map(t=>{
        const match=row.replays.find(x=>x.scheduleID===t.id)
        const value=match?.weeks.length?mark(match.replay):'—'
        return row.teamID===t.id?node('b','gold',value):value
      })]
    })
    el.append(sub('Rows supply scores. Columns supply schedules. Gold shows the original records.'),
      table('Scores by schedule',['Scores ↓',...r.teams.map(t=>t.name)],matrix))
  }else{
    const others=r.schedules.find(s=>s.teamID===owner.id).replays.filter(x=>x.scheduleID!==owner.id)
    if(!others.some(x=>x.weeks.length))el.append(p('empty','No completed, paired weeks are available to replay.'))
    else for(const replay of others){
      const count=replay.weeks.length
      const title=box('swapHead',node('strong','',replay.name),
        node('span','',count?'Actual '+mark(replay.actual):'No paired weeks'),
        node('b','accent',count?'Swap '+mark(replay.replay):'—'))
      if(!count){el.append(box('empty',title));continue}
      el.append(note(title,sub(pick(count,'comparable week')),
        table('Scores on '+replay.name+'’s schedule',['Week','Your score','Actual PA','Result','Swap PA','Result'],
          replay.weeks.map(w=>[w.week,score(w.score),score(w.actualAgainst),w.actualResult,score(w.replayAgainst),w.replayResult]))))
    }
  }
  return el
}
export function validateRace(r,season){
  if(r?.version!=='playoff-race-v1'||r.season!==season||!Array.isArray(r.teams)||
    !Array.isArray(r.schedules)||!Array.isArray(r.outlooks)||!Array.isArray(r.timeline)||
    !Number.isInteger(r.through)||r.through>r.completed||r.completed>r.end||r.end>18||r.start<1||
    !r.outlooks.some(o=>o.id===r.ownerID)||!r.schedules.some(s=>s.teamID===r.ownerID))
    throw Error('Incomplete race response')
  if(r.pro!==true||r.membershipUnavailable){
    return {...r,pro:false,outlooks:r.outlooks.filter(o=>o.id===r.ownerID),schedules:r.schedules.filter(s=>s.teamID===r.ownerID)}
  }
  return r
}
export function openRace(host,v,state,read){
  const eligible=v.rows.filter(s=>s.provider==='sleeper'&&s.sport==='football'&&s.leagueID&&s.verification==='verified')
  if(!eligible.length){
    host.append(p('empty',v.rows.some(s=>s.provider==='sleeper'&&s.sport==='football')?
      'Playoff odds and Schedule swap need a verified Sleeper football season. Check Connected accounts on your iPhone, then refresh here.':
      'Playoff odds, scenarios and Schedule swap currently cover verified Sleeper football leagues. Choose a football league or explore your playoff history below.'))
    return
  }
  const pref=state.race??={mode:'odds',league:false}
  let selected=eligible.find(s=>s.id===pref.id)||eligible[0]
  if(selected.id!==pref.id)pref.week=null
  pref.id=selected.id
  const panel=box('raceBody'),control=box('filters raceFilters')
  const season=select('League season',eligible.map(s=>[s.id,s.year+' · '+s.league_name]),selected.id,id=>{
    selected=eligible.find(s=>s.id===id)
    pref.id=id;pref.week=null
    update()
  })
  host.append(control,panel)
  let revision=0
  async function update(){
    const seq=++revision
    control.replaceChildren(season)
    const loading=p('empty','Checking final scores and schedules…')
    loading.setAttribute('role','status')
    panel.replaceChildren(loading)
    try{
      const data=await read({league_id:selected.leagueID,...(pref.week==null?{}:{week:pref.week})})
      if(!data||seq!==revision||!host.isConnected)return
      const r=validateRace(data,selected.year)
      const owner=r.outlooks.find(o=>o.id===r.ownerID)
      if(!r.pro)pref.league=false
      if(r.completed>=r.start){
        const weeks=Array.from({length:r.completed-r.start+1},(_,i)=>r.completed-i)
        control.append(select('Results through',weeks.map((w,i)=>[w,'Week '+w+(i?'':' · Latest')]),r.through,w=>{
          pref.week=Number(w)===r.completed?null:Number(w)
          update()
        }))
      }
      function draw(){
        const mode=buttons('Playoff tools',[['odds','Playoff odds'],['swap','Schedule swap']],pref.mode,k=>{pref.mode=k;draw()})
        const toolbar=box('raceButtons',mode)
        if(r.pro)toolbar.append(buttons('View',[[false,'My team'],[true,'League']],pref.league,k=>{pref.league=k;draw()}))
        panel.replaceChildren(toolbar,pref.mode==='swap'?swaps(r,owner,pref.league):odds(r,owner,pref.league))
        if(!r.pro)panel.append(sub(r.membershipUnavailable?'Membership could not be checked. Your personal view is available. Refresh to retry.':
          'Pro and Founding Members can compare the entire league. Your own odds and schedule swaps are free.'))
        const checked=new Date(r.checkedAt)
        if(Number.isFinite(checked.valueOf()))panel.append(sub('Race checked '+checked.toLocaleString()))
      }
      draw()
    }catch(error){
      if(seq!==revision||!host.isConnected)return
      const retry=node('button','jump','Try again')
      retry.onclick=update
      const msg=error.display?error.message:'This season’s race couldn’t load. Try again.'
      const alert=p('alert',msg)
      alert.setAttribute('role','alert')
      panel.replaceChildren(alert,retry)
    }
  }
  update()
}

export {select,table,note,buttons}
