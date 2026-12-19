import {scope,sportName,source,pct,mark,num,ordinal,personalRecords,seasonRecords} from './records.js?v=sports1'

import {node,box,p,sub,cup,link,section,stat,pick} from './components.js'
import {playoffHistory,openRace} from './playoffs.js?v=intel3'
import {indexPanel} from './fantasy-index.js?v=seasonindex1'
import {openIntel} from './intel.js?v=intel3'
const $=id=>document.getElementById(id)
const origin=s=>s.provider==='nfl'?'NFL Fantasy':source(s.provider)
const meta=s=>[origin(s),sportName(s.sport),s.recovered?'Recovered':''].filter(Boolean).join(' · ')
const seasonMark=s=>mark(s.matchupRecord??s.categoryRecord??s)
function seasonCard(s){
  const champ=s.complete && s.finish===1
  const format=s.mostCategories?'Most categories':({categories:'Categories',head_to_head:'Head-to-head',roto:'Rotisserie',points:'Total points'})[s.format]
  const categories=s.format==='categories'
  const finish=champ?'Champion':s.complete?s.finish?ordinal(s.finish)+' place':'Final rank unavailable':s.recovered?'Final pending':'In progress'
  const line=box('seasonName',node('strong','',s.league_name),sub([s.team_name,meta(s),format].filter(Boolean).join(' · ')))
  const row=node('details','season',node('summary','',node('b','year',s.year),line,
    node('span','record',seasonMark(s)),node('span','badge'+(champ?' gold':''),finish)))
  const metrics=box('breakdown')
  for(const [title,value] of [
    categories?[s.mostCategories?'Matchup W–L–T':'Category W–L–T',seasonMark(s)]:['Season record',mark(s)],['Final finish',s.complete?ordinal(s.finish):'—'],
    ['Regular season',ordinal(s.regular_rank)],['League size',num(s.league_size)],
    ...(['categories','roto'].includes(s.format)?[]:[
      ['Points for',s.pf===null?'—':num(s.pf/100)],['Points against',s.pa===null?'—':num(s.pa/100)],
      ['Differential',s.diff===null?'—':signed(s.diff/100)]]),['Playoffs',s.playoff_appearance==null?'—':s.playoff_appearance?'Yes':'No']
  ])metrics.append(box('',sub(title),node('b','',value)))
  row.append(metrics)
  return row
}
const signed=v=>(v>0?'+':'')+num(v)
function factValue(value,unit){
  if(unit==='%')return pct(value)
  if(unit==='margin')return signed(value)+' pts'
  if(unit==='games'||unit==='wins')return pick(value,unit.slice(0,-1))
  return num(value)+' '+unit
}
function context(f){
  const last=f.evidence[0], first=f.evidence.at(-1)
  let span=String(last.year)
  if(f.first_week!=null && f.last_week!=null){
    span=first.year!==last.year ? first.year+' W'+f.first_week+' – '+last.year+' W'+f.last_week :
      last.year+' · '+(f.first_week===f.last_week?'Week '+f.first_week:'Weeks '+f.first_week+'–'+f.last_week)
  }
  return last.league_name+' · '+span
}
function recordCard({key,title,items,unit}){
  const first=items[0], tied=items.filter(r=>r.value===first.value).length
  const top=node('summary','',node('h4','',title),node('strong','',factValue(first.value,unit)),sub(context(first)))
  if(tied>1)top.append(node('span','tie',tied+' tied'))
  const wrap=node('details','fact',top)
  const list=node('ol','evidence')
  let previous,rank
  items.forEach((item,i)=>{
    if(previous!==item.value)rank=i+1
    previous=item.value
    const s=item.evidence[0]
    const detail=[s.team_name,meta(s),item.opponent?'vs. '+item.opponent:'',
      item.games?pick(item.games,'game'):'',item.points!=null?num(item.points)+' pts':''].filter(Boolean).join(' · ')
    list.append(node('li','',box('factline',node('b','', '#'+rank+'   '+factValue(item.value,unit)),node('span','',context(item))),sub(detail)))
  })
  wrap.addEventListener('toggle',()=>{if(wrap.open)wrap.append(list);else list.remove()})
  wrap.dataset.record=key
  return wrap
}
function titleCards(rows,limit){
  const grid=box('titles')
  for(const s of rows.slice(0,limit)){
    const title=node('article','title',p('eyeline',s.year+' · '+sportName(s.sport)),cup(),
      node('h4','',s.league_name),p('',s.team_name),sub(origin(s)+' · '+mark(s)+(s.recovered?' · Recovered':'')))
    grid.append(title)
  }
  return grid
}
function showCareer(v,sample,state,indices,reviewIndex){
  const grid=box('careerGrid')
  const titles=section('Championships',null,link('Trophy case','champions'))
  const best=section('Personal bests',null,link('All records','records'))
  if(v.titles.length)titles.append(titleCards(v.titles,1))
  else titles.append(p('empty',v.finals.length?'No recorded titles in this view yet.':'No final standings in this view yet.'))
  if(v.titles.length>1)titles.append(sub(pick(v.titles.length-1,'earlier championship')+' in your trophy case.'))
  const preview=[...personalRecords(v).filter(r=>!r.key.startsWith('cross_')),...seasonRecords(v)].slice(0,3)
  if(!preview.length)best.append(p('empty','Personal bests will appear when there are enough completed results.'))
  else best.append(box('shortlist',...preview.map(recordCard)))
  grid.append(titles,best)
  const recent=section('Recent seasons',null,link('All seasons','seasons'))
  recent.append(...v.rows.slice(0,4).map(seasonCard))
  if(sample)return [grid,recent]
  const lineup=section('Playoffs',null,link('Open playoffs','playoffs'))
  lineup.append(sub('Playoff odds, weekly scenarios and Schedule swap for verified Sleeper leagues with weekly head-to-head scoring.'))
  const tools=section('League Intel',null,link('Explore tools','intel'))
  tools.append(sub('Standings, storylines, VS, trade comparisons, first pickups, Season Wrap and Sleeper baseball.'))
  return [box('secondary careerLinks',lineup,tools),indexPanel(v,state,indices,reviewIndex),grid,recent]
}
function showChampions(v){
  const sectionEl=section('Championships',v.finals.length+' of '+v.completed.length+' completed league seasons have a recorded final finish. Only a final first-place finish counts.')
  if(v.titles.length)sectionEl.append(titleCards(v.titles))
  else sectionEl.append(p('empty',v.finals.length?'No recorded titles for these filters.':'No recorded final standings for these filters.'))
  const medals=section('Season finishes','Sackos count last place in the regular season, separate from the final playoff result.')
  medals.append(box('secondary',
    stat('Runner-up',v.finals.length?num(v.finals.filter(r=>r.finish===2).length):'—','Final second place'),
    stat('Sackos',v.ranked.length?num(v.last.length):'—',pick(v.ranked.length,'ranked season'))))
  medals.append(...v.last.map(seasonCard))
  return [sectionEl,playoffHistory(v),medals]
}
function showRecords(v){
  const best=section('All-Time Records','Open a record to see the results behind it. Streaks reset each season. Runs spanning linked seasons are listed separately.')
  const entries=personalRecords(v)
  best.append(entries.length?box('facts',...entries.map(recordCard)):p('empty','No qualifying matchup records in this view.'))
  const groups=section('Season scoring','Completed regular seasons only. Scoring rules vary, so use the filters to compare similar leagues.')
  const scoring=seasonRecords(v)
  groups.append(scoring.length?box('facts',...scoring.map(recordCard)):p('empty','No completed season points available.'))
  return [best,groups,playoffHistory(v)]
}
function showSeasons(v){
  const years=[...new Set(v.rows.map(r=>r.year))]
  const overview=section('Year by year','Across your selected leagues. Choose a year to see its teams and results.')
  const series=box('series')
  for(const year of years){
    const seasons=v.rows.filter(r=>r.year===year)
    const played=v.played.filter(r=>r.year===year)
    const total=k=>played.reduce((n,s)=>n+s[k],0)
    const rate=played.length?pct((total('wins')+total('ties')/2)/(total('wins')+total('losses')+total('ties'))):'—'
    const titles=v.titles.filter(r=>r.year===year).length
    const known=v.finals.filter(r=>r.year===year).length
    const row=node('button','yearLine',node('b','',year),node('span','',played.length?['wins','losses','ties'].map(total).join('–'):'—'),
      node('span','',rate),node('span','',known?pick(titles,'title'):'—'),sub(pick(seasons.length,'team')+' →'))
    row.type='button'
    row.dataset.year=year
    series.append(row)
  }
  overview.append(series)
  const list=section('Seasons','Select any league season for its standings and scoring breakdown. A dash means the result is unavailable.')
  list.append(...v.rows.map(seasonCard))
  return years.length>1?[overview,list]:[list]
}
const pages={career:showCareer,champions:showChampions,records:showRecords,seasons:showSeasons}
function choices(el,all,options,selected){
  el.replaceChildren(new Option(all,''),...options.map(([value,text])=>new Option(text,value)))
  el.value=options.some(([id])=>id===selected)?selected:''
  el.disabled=!options.length
}
function showShare(v,state,sample,career){
  const t=v.totals
  const share=$('share')
  share.open=false
  share.hidden=!!sample||!career||!v.rows.length||(!v.played.length&&!v.finals.length)
  $('copyResult').textContent=''
  const sports=[...new Set(v.rows.map(s=>sportName(s.sport)))]
  const summary=[state.year||'Career',sports.length===1?sports[0]:'All sports',pick(t.league_count,'league'),pick(v.rows.length,'league season')]
  if(v.played.length)summary.push(mark(t)+' W–L–T ('+pct(t.win_rate)+')')
  if(v.played.length&&v.played.length<v.rows.length)summary.push(pick(v.played.length,'season')+' with records')
  if(v.finals.length)summary.push(pick(t.championships,'championship')+' in '+pick(v.finals.length,'recorded finish','recorded finishes'))
  $('shareText').textContent=share.hidden?'':summary.join(' · ')+' — FantasyLocker · https://fantasylockerapp.com/?via=league'
}
export function render({data:connected,profile,photo,paError,sample,indices,reviewIndex},state,read,personal){
  const {page}=state
  const career=!['playoffs','intel'].includes(page)
  const data=career&&personal?personal:connected
  $('handle').textContent='@'+profile.username
  $('detail').textContent=[profile.display_name, data.summary.history_start?'History since '+data.summary.history_start:'',
    uniqueSources(data.seasons)].filter(Boolean).join('  ·  ')
  $('avatar').textContent=Array.from(profile.username)[0]?.toUpperCase()||'FL'
  if(photo){
    const img=node('img','')
    img.alt='';img.src=photo
    img.onerror=()=>img.replaceWith(Array.from(profile.username)[0]?.toUpperCase()||'FL')
    $('avatar').replaceChildren(img)
  }
  choices($('sport'),'All sports',data.sports.map(s=>[s,s]),state.sport)
  state.sport=$('sport').value
  const leagues=data.leagues.filter(l=>!state.sport||sportName(l.sport)===state.sport).sort((a,b)=>a.name.localeCompare(b.name))
  const leagueOptions=leagues.map(l=>{
    const duplicate=leagues.some(other=>l.id!==other.id && l.name===other.name && meta(l)===meta(other))
    const years=duplicate && l.years?.length ? ' · '+[...new Set([l.years[0],l.years.at(-1)])].join('–') : ''
    return [l.id,l.name+years+' · '+meta(l)]
  })
  choices($('league'),'All leagues',leagueOptions,state.league)
  state.league=$('league').value
  const years=[...new Set(data.seasons.filter(s=>(!state.sport||sportName(s.sport)===state.sport)&&(!state.league||state.league===s.league_key)).map(s=>String(s.year)))]
  choices($('year'),'All seasons',years.map(y=>[y,y]),state.year)
  state.year=$('year').value
  $('yearFilter').hidden=!career
  $('reset').disabled=!state.sport&&!state.league&&(!career||!state.year)
  document.querySelectorAll('[data-page]').forEach(b=>{
    if(b.dataset.page===page)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  })
  const v=scope(data,state.sport,state.league,career?state.year:''),t=v.totals
  $('stats').hidden=!career||!v.rows.length
  const singleCategory=v.rows.length===1&&v.rows[0].format==='categories'?v.rows[0]:null
  $('stats').replaceChildren(
    singleCategory?stat(singleCategory.mostCategories?'Matchup W–L–T':'Category record',seasonMark(singleCategory),
      singleCategory.mostCategories?'Most categories':'Wins · Losses · Ties','accent'):
      stat(state.year?'Season record':'Career record',mark(t),'Wins · Losses · Ties','accent'),
    singleCategory?stat('Regular season',ordinal(singleCategory.regular_rank),singleCategory.league_size?pick(singleCategory.league_size,'team'):'Rank'):
      stat('Win rate',pct(t.win_rate),pick(t.games,'game')),
    stat('Championships',v.finals.length?num(t.championships):'—',pick(v.finals.length,'known finish','known finishes'),'gold'),
    stat('League seasons',num(t.season_count),pick(t.league_count,'league')+' · '+pick(t.year_count,'year')))
  // Even a mixed selection must share only the connected manager's record.
  showShare(scope(connected,state.sport,state.league,state.year),state,sample,career)
  const notices=[]
  const recovered=v.rows.filter(s=>s.recovered).length
  if(recovered)notices.push('Includes '+pick(recovered,'recovered season')+' in your private totals. Cards and invites use connected results only.')
  if(paError)notices.push('Points against couldn’t load. Refresh to try again.')
  if(data.coverage?.withheld)notices.push('Some imported results are excluded until their details can be confirmed.')
  if(data.coverage?.weekly_available===false)notices.push('Weekly evidence is unavailable. Some records may be missing.')
  const categoryCount=v.rows.filter(s=>s.format==='categories').length
  if(v.played.length+categoryCount!==v.rows.length)notices.push(v.played.length+' of '+v.rows.length+' league seasons have a usable win–loss record.')
  $('notice').replaceChildren(...notices.map(s=>p('alert',s)))
  if(categoryCount&&career)$('notice').append(p('formatNote',singleCategory?.mostCategories?
    'Each matchup counts once in this league. These results stay separate from your career record.':
    'Category results are separate from head-to-head wins and losses.'))
  if(page==='intel'){
    const tools=section('League Intel')
    $('content').replaceChildren(tools)
    openIntel(tools,v,state,read)
  }else if(page==='playoffs'){
    const race=section('Playoff race')
    $('content').replaceChildren(race,playoffHistory(v))
    openRace(race,v,state,read)
  }else $('content').replaceChildren(...(v.rows.length?pages[page](v,sample,state,indices,reviewIndex):[
    ...(page==='career'&&!sample?[indexPanel(v,state,indices,reviewIndex)]:[]),
    box('empty',node('h3','','No history here yet'),sub(state.sport||state.league?'Reset your filters to see your other leagues.':'Select Connect Sleeper to verify your account. If your import is underway, use Refresh to check for new results.'))]))
  const date=new Date(data.calculated)
  $('updated').textContent=sample?'Sample records':Number.isFinite(date.valueOf())?'Checked '+date.toLocaleString():''
  $('status').textContent=document.querySelector('[aria-current=page]').textContent+' · '+pick(v.rows.length,'league season')
}
function uniqueSources(rows){return [...new Set(rows.map(origin))].sort().join(', ')}
export function clearProfile(){
  for(const id of ['content','stats','notice','updated','detail','avatar','handle','league','sport','year','shareText','copyResult','status'])$(id).replaceChildren()
}
