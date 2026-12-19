import {node,box,p,sub,stat,pick} from './components.js'
import {table,note,select,buttons,openRace,verifiedSeason,raceSeason,raceRequirement} from './playoffs.js?v=intel3'
import {mark,num,pct,ordinal} from './records.js?v=sports1'
import {offerForm,showWrap} from './stories.js'

const tools=[
 ['standings','Standings'],['stories','Storylines'],['vs','VS rivalries'],
 ['pickups','Just Wait On It'],['odds','Playoff odds'],['swap','Schedule swap'],['cup','Redemption Cup'],
 ['trade','Trade What If'],['wrap','Season Wrap'],['baseball','Baseball 2027']
]
const button=(text,click)=>{
  const b=node('button','action',text)
  b.type='button'
  b.onclick=click
  return b
}
const when=v=>v&&Number.isFinite(new Date(v).valueOf())?new Date(v).toLocaleDateString():''
const signed=v=>(v>0?'+':'')+num(v)
function standings(d){
  const el=box('intel',sub('Regular-season order by win rate, then points for and against. League-specific tiebreakers can change seeding.'),
    table('League standings',['Team','W','L','T','Win %','PF','PA','Diff'],d.rows.map(t=>[
      t.mine?node('b','accent',t.name+' · You'):t.name,num(t.wins),num(t.losses),num(t.ties),pct(t.rate),num(t.pf),num(t.pa),
      t.pf==null||t.pa==null?'—':signed(t.pf-t.pa)
    ])))
  el.append(node('h4','',d.pro?'Playoff bracket':'Your playoff matchups'))
  if(d.matches.length)el.append(table('Playoff matchups',['Round','Team A','Team B','Winner'],
    d.matches.map(m=>[m.round+(m.place===1?' · Final':m.place?' · '+ordinal(m.place)+' place':''),m.first,m.second,m.winner||'—'])))
  else el.append(sub('No bracket matchups available for this view.'))
  if(d.membershipUnavailable)el.append(sub('Refresh to check your plan and view any additional matchups.'))
  else if(!d.pro)el.append(sub('Pro includes the full bracket and previous seasons’ standings.'))
  return el
}
function stories(d){
  const el=box('intel',p('kicker','Week '+d.week+' · '+(d.pro?'League stories':'Your team')))
  if(d.missing)el.append(p('alert','Transactions are unavailable right now.'))
  if(!d.catalogAvailable)el.append(p('alert','Player details are unavailable. Some entries may use player IDs.'))
  const moves=kind=>d.items.filter(i=>i.kind===kind).map(i=>box('path',p('eyeline',when(i.at)||'Week '+d.week),...i.lines.map(line=>p('',line))))
  const trades=moves('Trade'),activity=moves('Roster move')
  if(trades.length)el.append(node('h4','','Trades'),...trades)
  if(d.injuries.length)el.append(node('h4','','Injury report'),table('Current injury designations',['Player','Status','Team','As of'],
    d.injuries.map(i=>[i.name,i.status,i.team,when(i.asOf)||'—'])))
  if(d.targets.length)el.append(node('h4','','Potential trade targets'),sub('Players on other rosters who scored on the bench last week. Availability depends on their managers.'),
    table('Last week’s bench scoring',['Player','Team','Points'],d.targets.map(i=>[i.name,i.team,num(i.points)])))
  if(d.closed&&d.live)el.append(sub('The league trade deadline has passed.'))
  if(activity.length)el.append(note('Roster moves · '+activity.length,...activity))
  if(!d.items.length&&!d.injuries.length&&!d.targets.length&&!d.missing)el.append(sub('No recorded activity for this week.'))
  if(d.membershipUnavailable)el.append(sub('Refresh to check your plan and view any additional stories.'))
  else if(!d.pro)el.append(sub('League-wide stories and trade targets require Pro.'))
  return el
}
export function baseball(d){
  const el=box('intel',p('kicker','2027 · Sleeper baseball'))
  if(!d.leagues.length)el.append(p('empty',d.partial?'Sleeper could not confirm your baseball rosters. Try again later.':
    'No 2027 baseball leagues found on your verified Sleeper account. Join a season-long league, then check again here.'))
  for(const s of d.leagues)el.append(box('paths',node('h4','',s.name),sub([s.status.replaceAll('_',' '),pick(s.teams,'team')].join(' · ')),
    box('secondary',stat('Reported record',mark(s),'Wins · Losses · Ties'),stat('Reported points',num(s.points),'Sleeper season total'))))
  if(d.partial&&d.leagues.length)el.append(sub('Some leagues could not be verified.'))
  el.append(sub('This is a private preview. Baseball stays separate from career totals while we confirm scoring formats and final standings.'))
  return el
}
const sample=s=>s?.leagues>0?pct(s.rostered/s.leagues)+' · '+s.rostered+'/'+s.leagues:'—'
function pickups(d,sport){
  const el=box('intel',sub('Your first recorded pickups through Week '+d.through+'. Roster percentages show the sampled leagues at each move. A dash means the sample is unavailable.'))
  if(sport==='basketball')el.append(sub('Sleeper reports individual player scores here. They can differ from the games counted in your matchup.'))
  if(d.missing_weeks?.length||d.missing_weeks>0)el.append(p('alert','Some transaction weeks are missing. Only supported first pickups are included.'))
  let held=true,low=false
  const list=box('intel')
  function draw(){
    const rows=held?(d.kept||[]).filter(r=>!low||r.ownership?.leagues>0&&r.ownership.rostered/r.ownership.leagues<.3):d.cards.filter(r=>r.drop_week!=null)
    list.replaceChildren(buttons('Pickup type',[[true,'Players you kept'],[false,'Players you dropped']],held,v=>{held=v;draw()}))
    if(held)list.append(buttons('Rostered at pickup',[[false,'All first pickups'],[true,'Under 30%']],low,v=>{low=v;draw()}))
    if(!rows.length)list.append(sub('No qualifying first pickups in this view.'))
    for(const r of rows){
      const title=box('swapHead',node('strong','',r.name),sub('Week '+r.pickup_week+(r.drop_week?' · Dropped W'+r.drop_week:'')),node('b','accent',sample(r.ownership)))
      const card=note(title,sub((held?'After the latest pickup':'After the drop')+' · '+num(r.total)+' recorded points'+(r.best_week?' · Best week '+r.best_week+' ('+num(r.best_points)+')':'')))
      const detail=card.lastElementChild
      if(r.moves.length)detail.append(table('Pickup and drop history',['Week','Date','Move','From','To','Rostered'],
        r.moves.map(m=>[m.week,when(m.time)||'—',m.kind,m.from||'—',m.to||'—',sample(m.ownership)])))
      if(r.final_ownership)detail.append(sub('Final ownership · '+sample(r.final_ownership)))
      if(r.weeks.length)detail.append(table('Recorded points',['Week','Points'],r.weeks.map(w=>[w.week,num(w.points)])))
      list.append(card)
    }
  }
  draw();el.append(list)
  if(!d.show_teams)el.append(sub('Other managers’ move history requires Pro.'))
  return el
}
async function library(read,kind,id){
  const result=[]
  let offset=0
  while(offset!=null){
    const d=await read({library:{kind,id,offset}},'my-locker-v2')
    if(!d)return null
    if(d.version!=='historical-library-v1'||(d.next_offset!=null&&(!Number.isInteger(d.next_offset)||d.next_offset<=offset||d.next_offset>10000)))throw Error()
    result.push(...(kind==='rivalries'?d.rivalries:d.evidence))
    offset=d.next_offset
  }
  return result
}
function rivals(rows,v,read,render){
  const ids=new Set(v.rows.map(s=>s.id))
  const list=rows.filter(r=>r.record_ids.some(id=>ids.has(id)))
  const el=box('intel',p('vsBanner','VS'),sub('Select an opponent to see the head-to-head record, scoring, streak and individual games for your filters.'))
  if(!list.length)el.append(sub('No matched opponents in the selected history.'))
  for(const r of list){
    const output=box('intel')
    const card=note(r.opponent.name,output)
    card.addEventListener('toggle',async()=>{
      if(!card.open||output.childElementCount)return
      for(const other of el.querySelectorAll('details'))if(other!==card&&other.open){other.open=false;other.lastElementChild.firstElementChild.replaceChildren()}
      output.append(sub('Loading matchups…'))
      try{
        const meetings=await library(read,'rivalry',r.id)
        if(!meetings||!card.isConnected||!card.open){output.replaceChildren();return}
        const games=meetings.filter(m=>m.phase==='regular'&&ids.has(m.evidence.record_id)&&m.outcome)
          .sort((a,b)=>b.season-a.season||b.period-a.period)
        if(!games.length){output.replaceChildren(sub('No regular-season games with final scores.'));return}
        const record={wins:0,losses:0,ties:0}
        let pf=0,pa=0,streak=0
        for(const g of games){
          record[g.outcome==='win'?'wins':g.outcome==='loss'?'losses':'ties']++
          pf+=g.points_for;pa+=g.points_against
        }
        while(streak<games.length&&games[streak].outcome===games[0].outcome)streak++
        output.replaceChildren(table('Head-to-head summary',['Record','Win %','PF','PA','Diff','Streak'],
          [[mark(record),pct((record.wins+record.ties/2)/games.length),num(pf),num(pa),signed(pf-pa),games[0].outcome[0].toUpperCase()+streak]]),
          table('Regular-season games',['Season','League','PF','PA','Result'],games.map(g=>[g.season+' W'+g.period,g.league_name,num(g.points_for),num(g.points_against),g.outcome])))
      }catch(e){if(card.isConnected)render(e)}
    })
    el.append(card)
  }
  return el
}
export function openIntel(host,v,state,read){
  const pref=state.intel??={tool:'standings'}
  const menu=box('toolbox'),area=box('intel')
  let generation=0,cupSeason=null
  // Never carry eligibility across a change of sport, league, or account.
  if(pref.tool==='cup')pref.tool='standings'
  host.append(menu,area)
  function addTool(key,title){
    const b=button(title,()=>{pref.tool=key;draw()})
    b.dataset.tool=key
    if(key==='cup')menu.querySelector('[data-tool=swap]').after(b)
    else menu.append(b)
    return b
  }
  for(const [key,title] of tools)if(key!=='cup')addTool(key,title)
  function checkCup(season){
    if(cupSeason===season)return
    cupSeason=season
    menu.querySelector('[data-tool=cup]')?.remove()
    if(!season||!raceSeason(season)||season.playoff_appearance===true)return
    read({league_id:season.leagueID,cup_eligibility:true}).then(result=>{
      if(result?.eligible===true&&cupSeason===season&&host.isConnected){
        addTool('cup','Redemption Cup').setAttribute('aria-pressed','false')
      }
    }).catch(()=>{}) // Missing evidence leaves the optional entry hidden.
  }
  function draw(){
    const ticket=++generation,tool=pref.tool
    for(const b of menu.children)b.setAttribute('aria-pressed',String(b.dataset.tool===tool))
    const out=box('intel')
    const current=()=>ticket===generation&&host.isConnected
    const safeRead=(...args)=>current()?read(...args):Promise.resolve(null)
    area.replaceChildren()
    const title=tools.find(([k])=>k===tool)[1]
    if(tool!=='cup'&&tool!=='swap')area.append(node('h4','',title))
    const race=['odds','swap','cup'].includes(tool)
    const candidates=v.rows.filter(r=>{
      if(tool==='wrap')return r.complete
      if(race)return raceSeason(r)
      if(tool==='pickups')return verifiedSeason(r)
      return verifiedSeason(r)&&(r.sport==='football'||r.sport==='basketball'&&['standings','stories'].includes(tool))
    })
    const season=candidates.find(r=>r.id===pref.id)??candidates[0]
    if(!['vs','baseball'].includes(tool)){
      checkCup(season??v.rows.find(r=>r.id===pref.id)??v.rows.find(raceSeason))
      if(!season){
        area.append(sub(race?raceRequirement:tool==='pickups'?'Just Wait On It needs a verified Sleeper season with weekly pickups, drops and rosters. Saved standings don’t include those moves.':
          tool==='wrap'?'Season Wrap needs a completed season.':'Choose a sport and league with a verified Sleeper '+(tool==='trade'?'football ':'')+'season.'))
        return
      }
      pref.id=season.id
      const sel=select('League season',candidates.map(r=>[r.id,r.year+' · '+r.league_name]),season.id,id=>{
        pref.id=id
        if(tool==='cup')pref.tool='odds'
        draw()
      })
      area.append(box('filters raceFilters',sel))
    }
    area.append(out)
    if(race){
      openRace(out,{rows:[season]}, {},safeRead,tool,()=>{
        if(!current())return
        menu.querySelector('[data-tool=cup]')?.remove()
        pref.tool='odds'
        draw()
      })
      return
    }
    const failure=e=>{
      if(!current())return
      if(e.status===403&&(tool==='vs'||(tool==='standings'&&e.message.includes('require Pro')))){
        const link=button('View membership',()=>{
          if(document.getElementById('planInfo').hidden)document.getElementById('plan').click()
          document.getElementById('plan').focus()
          document.getElementById('planInfo').scrollIntoView({block:'center'})
        })
        out.replaceChildren(...(tool==='vs'?[p('vsBanner locked','VS')]:[]),p('kicker','Pro'),sub(e.message),link)
        return
      }
      out.replaceChildren(p('alert',e.display?e.message:'Unable to load this tool. Please try again.'),button('Try again',draw))
    }
    async function load(){
      out.replaceChildren(sub('Loading '+title+'…'))
      try{
        let contents
        if(tool==='vs'){
          const rows=await library(safeRead,'rivalries')
          if(!rows||!current())return
          contents=rivals(rows,v,safeRead,failure)
        }else if(tool==='wrap'){
          const result=await safeRead({action:'preview',record_id:season.id},'league-wrapped')
          if(!result||!current())return
          contents=showWrap(result.story,season)
        }else if(tool==='pickups'){
          const result=await safeRead({first_pickups:{record_id:season.id,show_teams:true,ownership_sample:true}},'my-locker-v2')
          if(!result||!current())return
          contents=pickups(result,season.sport)
        }else{
          const request=body=>safeRead({...body,record_id:tool==='baseball'?undefined:season.id},'locker-league')
          const data=await request({action:tool})
          if(!current()||!data)return
          contents=tool==='baseball'?baseball(data):tool==='standings'?standings(data):tool==='stories'?stories(data):offerForm(data,request,current)
        }
        if(current())out.replaceChildren(contents)
      }catch(e){failure(e)}
    }
    if(tool==='wrap')out.append(sub('Opening this season creates or reuses a private recap. You choose whether to share a story.'),button('Open Season Wrap',load))
    else if(tool==='baseball')out.append(sub('Look for season-long 2027 leagues across your verified Sleeper connections, regardless of the filters above.'),button('Check Sleeper baseball',load))
    else load()
  }
  draw()
}
