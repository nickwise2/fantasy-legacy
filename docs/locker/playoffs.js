import {node,box,p,sub,section,stat,pick} from './components.js'
import {num,ordinal,mark,sportName} from './records.js?v=sports1'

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
function nearMiss(r,owner,league){
  if(r.issue||r.completed!==r.end||r.through!==r.end||!owner.nearMiss)return
  const panel=box('paths finishCard',p('kicker','Regular season final'))
  if(owner.nearMiss.status==='unavailable'){
    panel.append(sub('Replays need matching standings and a complete playoff bracket.'))
    return panel
  }
  const whole=league&&r.pro===true
  if(!whole&&owner.nearMiss.status==='qualified'){
    panel.append(node('h4','','You made the playoffs!'),sub('Your team is in the '+r.spots+'-team playoff field.'))
    return panel
  }
  const rows=(whole?r.outlooks:[owner]).filter(o=>['out','close'].includes(o.nearMiss?.status))
    .sort((a,b)=>(a.nearMiss.game?.added??Infinity)-(b.nearMiss.game?.added??Infinity)||a.id-b.id)
  if(!rows.length)return
  const title='Shoulda, Coulda, Woulda'
  panel.append(node('h4','',title),sub(whole?'Closest to a playoff spot, one game at a time.':'How close were you to a playoff spot?'))
  const text=[title,r.league+' · '+r.season]
  const pts=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6})
  for(const o of rows){
    const game=o.nearMiss.game
    const who=node('strong','',o.name+(whole&&o.id===r.ownerID?' · You':''))
    if(!game){
      panel.append(box('finishRow',who,sub('No single loss or tie could have changed this finish.')))
      text.push(o.name+' · One game couldn’t do it')
      continue
    }
    const g=game
    const rival=r.teams.find(t=>t.id===g.opponentID)?.name||'Team '+g.opponentID
    const match='Week '+g.week+' vs '+rival
    const seed=g.bestSeed===g.worstSeed?'Seed #'+g.bestSeed:'Seeds #'+g.bestSeed+'–#'+g.worstSeed
    const points='+'+pts(g.added)+' pts'
    const head=box('finishLine',who,node('b','',points))
    const detail=box('finishDetail',p('','Final  '+pts(g.score)+' – '+pts(g.against)+' · '+mark(o.record)),
      p('',(g.after===g.against?'Tie  ':'Win  ')+pts(g.after)+' – '+pts(g.against)+' · '+mark(g.record)),node('strong','',seed+' in the replay'))
    const caption=box('finishRow',head,sub(match))
    if(g.extra)caption.append(p('finishExtra','A narrow win still falls short'))
    if(whole)panel.append(node('details','finishOpen',node('summary','',caption),detail))
    else panel.append(caption,detail)
    text.push(o.name+' · '+points+' · '+match+' → '+seed+(g.extra?' (needed the tiebreak too)':''))
  }
  text.push('Each replay changes one score independently. Standard seeding.','FantasyLocker')
  const copy=node('button','action',whole?'Copy league recap':'Copy my replay')
  copy.type='button'
  const result=p('sub','')
  result.setAttribute('role','status')
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(text.join('\n'));result.textContent='Copied ✓'}
    catch{result.textContent=text.join('\n')}
  }
  panel.append(sub('Only one score changes per replay. We recheck the record, points for and points against under standard seeding.'+(r.median?' Median results are recalculated too.':'')),
    box('utility',copy,result))
  return panel
}
const standingsOnly=r=>r.model==='standings-coinflip-v1'
function odds(r,owner,league){
  const el=box('racePanel')
  const estimated=standingsOnly(r)
  if(estimated)el.append(box('paths',p('kicker','Standings-based estimate'),
    sub('Each remaining matchup is a 50/50 chance. Current points for and against stay fixed for tiebreakers. Weekly scores couldn’t be reconciled, so earlier projections and replays are unavailable.')))
  const recap=!estimated&&nearMiss(r,owner,league)
  if(recap)el.append(recap)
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
    const delta=estimated?'Based on current standings':Number.isFinite(r.change)?(r.change>0?'+':'')+num(r.change)+' percentage points from Week '+(r.through-1):'No earlier estimate'
    el.append(box('raceHero',
      box('',p('kicker',r.through===r.end?'Final seed estimate':'Playoff odds'),node('strong','',chance(owner.chance)),sub(delta)),
      box('',node('h4','',owner.name),p('teamRecord',mark(owner.record)),sub(rule+' · '+(r.spots==null?'Playoff field unavailable':pick(r.spots,'playoff spot'))))))
    const path=paths(r,owner)
    if(path)el.append(path)
    else if(!r.issue&&!estimated)el.append(sub(r.through===r.end?'The regular season has ended. Choose an earlier week to revisit scenarios.':'Scenarios begin with Week 7, after Week 6 is final.'))
    if(owner.seeds.length)el.append(note('Seed probabilities',
      table('Your estimated regular-season finishes',['Seed','Probability'],owner.seeds.map((v,i)=>[ordinal(i+1),chance(v)]))))
    if(!estimated&&r.timeline.length)el.append(note('Week-by-week playoff odds',trend(r)))
  }
  if(estimated){
    if(r.runs)el.append(sub(num(r.runs)+' simulations. These estimates don’t prove a clinch or elimination.'))
    return el
  }
  el.append(note('How the odds work',sub('These estimates use completed scores and the remaining schedule. Earlier forecasts use the current settings and schedule.'),
    sub((r.runs?num(r.runs)+' simulations. ':'')+'Seeds follow record, then points for, then higher points against. Remaining ties are randomized. Commissioner overrides can change seeding. A percentage alone never proves a clinch or elimination.')))
  return el
}
function swaps(r,owner,league){
  if(standingsOnly(r)||r.scheduleIssue)return box('racePanel',node('h4','','Schedule swap unavailable'),
    sub(r.scheduleIssue||'Swaps need weekly scores that agree with the standings.'))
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
const sports=['Football','Basketball','Baseball','Hockey','Soccer']
export const verifiedSeason=s=>s.provider==='sleeper'&&s.verification==='verified'&&sports.includes(sportName(s.sport))
export const raceSeason=s=>verifiedSeason(s)&&!!s.leagueID&&(!s.format||['head_to_head','median_head_to_head'].includes(s.format))
export const raceRequirement='Playoff odds and Schedule swap need a verified Sleeper league with weekly head-to-head points and a scored schedule. Standings alone, category results and rotisserie totals can’t provide those matchups.'

// Even after a positive menu check, recheck the full response for this team
// and this week. A regular-season estimate is never proof of elimination.
export function visibleCup(r){
  const cup=r.cup
  const status=r.outlooks.find(o=>o.id===r.ownerID)?.nearMiss?.status
  // The standings-only model checks the actual bracket but cannot replay scores.
  const outside=['out','close'].includes(status)||(standingsOnly(r)&&status==null)
  if(!outside||r.issue||r.through!==r.end||r.completed!==r.end||cup?.eligible!==true||
    !['pending','active','paused','final'].includes(cup.status)||cup.start!==r.end+1||
    !Number.isInteger(cup.end)||cup.end<cup.start||!Number.isInteger(cup.participants)||cup.participants<2||
    !Array.isArray(cup.rows)||!cup.rows.some(t=>t.id===r.ownerID))return null
  return cup
}
function cupPanel(r,cup){
  const mine=cup.rows.find(t=>t.id===r.ownerID)
  const rank=t=>t.rank?(t.tied?'Tied ':'')+ordinal(t.rank):'—'
  const period=cup.start===cup.end?'Week '+cup.start:'Weeks '+cup.start+'–'+cup.end
  const panel=box('racePanel',p('kicker',cup.status==='final'?'Final standings':'Postseason challenge'),
    node('h4','','Redemption Cup'),
    sub(period+' · '+pick(cup.participants,'team')+' outside the playoffs. Highest total lineup points wins. Your career record stays the same.'))
  if(cup.issue)panel.append(p('alert',cup.issue))
  if(!cup.completed)panel.append(sub('Standings begin when all teams have a final score for Week '+cup.start+'.'))
  else{
    panel.append(box('raceHero',box('',p('kicker','Your place'),node('strong','',rank(mine))),
      box('',node('h4','',mine.name),p('teamRecord',num(mine.total)+' pts'),sub('Through Week '+(cup.start+cup.completed-1)))))
    if(r.pro)panel.append(table('Cup standings',['Rank','Team','Points'],cup.rows.map(t=>[rank(t),t.name,num(t.total)])))
    panel.append(table('Your Cup scores',['Week','Points','Total','Rank'],mine.weeks.filter(w=>w.score!=null)
      .map(w=>[w.week,num(w.score),num(w.total),rank(w)])))
  }
  if(!r.pro)panel.append(sub('Pro and Founding Members can compare all Cup teams.'))
  return panel
}
export function validateRace(r,season,sport='football'){
  if(r?.version!=='playoff-race-v1'||r.season!==season||!Array.isArray(r.teams)||
    !Array.isArray(r.schedules)||!Array.isArray(r.outlooks)||!Array.isArray(r.timeline)||
    ![r.through,r.completed,r.start,r.end].every(Number.isInteger)||r.start<1||r.start>r.end||
    r.through<r.start-1||r.through>r.completed||r.completed>r.end||r.end>(sportName(sport)==='Football'?18:53)||
    !r.outlooks.some(o=>o.id===r.ownerID)||
    (standingsOnly(r)?r.through!==r.completed||r.schedules.length!==0:!r.schedules.some(s=>s.teamID===r.ownerID)))
    throw Error('Incomplete race response')
  if(r.pro!==true||r.membershipUnavailable){
    const cup=Array.isArray(r.cup?.rows)?{...r.cup,rows:r.cup.rows.filter(t=>t.id===r.ownerID)}:null
    return {...r,cup,pro:false,outlooks:r.outlooks.filter(o=>o.id===r.ownerID),schedules:r.schedules.filter(s=>s.teamID===r.ownerID)}
  }
  return r
}
export function openRace(host,v,state,read,fixedTool=null,onCupUnavailable=null){
  const eligible=v.rows.filter(raceSeason)
  if(!eligible.length){
    host.append(p('empty',raceRequirement))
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
    control.replaceChildren(...(fixedTool?[]:[season]))
    control.hidden=!!fixedTool
    const loading=p('empty','Checking final scores and schedules…')
    loading.setAttribute('role','status')
    panel.replaceChildren(loading)
    try{
      const data=await read({league_id:selected.leagueID,...(pref.week==null?{}:{week:pref.week}),
        ...(!fixedTool||fixedTool==='cup'?{include_cup:true}:{})})
      if(!data||seq!==revision||!host.isConnected)return
      const r=validateRace(data,selected.year,selected.sport)
      const cup=selected.playoff_appearance===true?null:visibleCup(r)
      if(fixedTool==='cup'){
        if(!cup){onCupUnavailable?.();return}
        panel.replaceChildren(cupPanel(r,cup))
        return
      }
      const owner=r.outlooks.find(o=>o.id===r.ownerID)
      if(!r.pro)pref.league=false
      if(!standingsOnly(r)&&r.completed>=r.start){
        control.hidden=false
        const weeks=Array.from({length:r.completed-r.start+1},(_,i)=>r.completed-i)
        control.append(select('Results through',weeks.map((w,i)=>[w,'Week '+w+(i?'':' · Latest')]),r.through,w=>{
          pref.week=Number(w)===r.completed?null:Number(w)
          update()
        }))
      }
      function draw(){
        const toolbar=box('raceButtons')
        if(!fixedTool)toolbar.append(buttons('Playoff tools',[['odds','Playoff odds'],['swap','Schedule swap']],pref.mode,k=>{pref.mode=k;draw()}))
        const mode=fixedTool||pref.mode
        if(r.pro&&!(mode==='swap'&&(standingsOnly(r)||r.scheduleIssue)))toolbar.append(buttons('View',[[false,'My team'],[true,'League']],pref.league,k=>{pref.league=k;draw()}))
        panel.replaceChildren(...(toolbar.childElementCount?[toolbar]:[]),mode==='swap'?swaps(r,owner,pref.league):odds(r,owner,pref.league))
        if(!fixedTool&&cup&&mode==='odds')panel.append(cupPanel(r,cup))
        if(!r.pro&&!standingsOnly(r))panel.append(sub(r.membershipUnavailable?'Membership could not be checked. Your personal view is available. Refresh to retry.':
          'Pro and Founding Members can compare the entire league. Your own odds, playoff replay and schedule swaps are free.'))
        const checked=new Date(r.checkedAt)
        if(Number.isFinite(checked.valueOf()))panel.append(sub('Race checked '+checked.toLocaleString()))
      }
      draw()
    }catch(error){
      if(seq!==revision||!host.isConnected)return
      if(fixedTool==='cup'){onCupUnavailable?.();return}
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
