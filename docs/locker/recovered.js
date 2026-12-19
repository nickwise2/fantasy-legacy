import {box,node,section,sub} from './components.js'
import {note,table} from './playoffs.js?v=intel3'
import {mark,num,ordinal,scope} from './records.js?v=sports1'

// Read only the signed-in manager's evidence and the keys needed to reconcile it.
export const archiveFields='id,profile_id,provider,sport,league_series_id,source_league_id,league_name,source_league_name,team_name,season,evidence_type,regular_complete,wins,losses,ties,through_week,points_for,points_against,final_rank,league_size,bracket_seed,weekly_scores,bracket_scores,source_summary'
const label=s=>typeof s==='string'?s.trim():''
const positive=n=>Number.isInteger(n)&&n>0
const evidence=['participation','weekly_recaps','final_standings']
const series=r=>'private:'+r.sport+':'+r.league_series_id
const rounds=new Map(Object.entries({
  quarterfinal:'Quarterfinal',semifinal:'Semifinal',championship:'Championship',third_place:'Third place',
  fifth_place:'Fifth place',consolation_quarterfinal:'Consolation quarterfinal',
  consolation_semifinal:'Consolation semifinal',ninth_place:'Ninth place',eleventh_place:'Eleventh place'
}))

export function ownedSeasons(rows,owner){
  if(!owner||!Array.isArray(rows))return []
  return rows.filter(r=>r?.profile_id===owner && ['yahoo','nfl'].includes(r.provider) && r.sport==='football' &&
    positive(r.season) && label(r.league_name) && label(r.team_name) && evidence.includes(r.evidence_type) &&
    (r.evidence_type!=='weekly_recaps'||positive(r.through_week)))
    .sort((a,b)=>b.season-a.season||a.league_name.localeCompare(b.league_name))
}

const cents=n=>Math.round(n*100)
const score=n=>Number.isFinite(n)&&Math.abs(n)<=999999&&cents(n)/100===n
function reconciled(r){
  if(r.regular_complete!==true||!label(r.id)||!label(r.league_series_id)||
    !positive(r.through_week)||r.through_week>30||!Array.isArray(r.weekly_scores)||
    r.weekly_scores.length!==r.through_week)return false
  if(r.evidence_type==='final_standings'){
    if(!positive(r.final_rank)||r.final_rank>(r.league_size??1000))return false
  }else if(r.evidence_type!=='weekly_recaps'||r.final_rank!=null)return false
  let wins=0,losses=0,pf=0,pa=0
  for(const [i,g] of r.weekly_scores.entries()){
    if(g?.week!==i+1||!score(g.points_for)||!score(g.points_against))return false
    pf+=cents(g.points_for)
    pa+=cents(g.points_against)
    if(g.points_for>g.points_against)wins++
    if(g.points_for<g.points_against)losses++
  }
  return wins===r.wins&&losses===r.losses&&r.through_week-wins-losses===r.ties&&
    pf/100===r.points_for&&pa/100===r.points_against
}

// Yahoo uses game.l.league while the archive stores only the season's numeric ID.
const leagueID=value=>/^(?:\d+\.l\.)?(\d+)$/.exec(label(value))?.[1]?.replace(/^0+(?=\d)/,'')
function overlaps(r,other){
  if(other.year!==r.season||other.sport!==r.sport||other.provider!==r.provider)return false
  const a=leagueID(r.source_league_id),b=leagueID(other.leagueID)
  return !a||!b||a===b
}

// A new, display-only book. The original book remains the sole input to
// sharing, invitations and live tools. Never manufacture connected accounts.
export function privateBook(data,rows,extras=[]){
  const seen=data.seasons.map(s=>({...s,leagueID:extras?.find(e=>e.id===s.id&&
    e.season===s.year&&e.provider===s.provider&&e.sport===s.sport)?.external_league_id??s.leagueID}))
  const credited=[],leagues=new Map()
  for(const r of rows){
    const key=series(r)
    if(!reconciled(r)||seen.some(s=>overlaps(r,s))||
      credited.some(s=>s.year===r.season&&s.league_key===key))continue
    const pf=cents(r.points_for),pa=cents(r.points_against)
    credited.push({id:'private:'+r.id,league_key:key,sport:r.sport,provider:r.provider,
      year:r.season,league_name:r.league_name,team_name:r.team_name,league_size:r.league_size,
      wins:r.wins,losses:r.losses,ties:r.ties,pf,pa,diff:pf-pa,recovered:true,
      complete:r.evidence_type==='final_standings',finish:r.final_rank??null})
    seen.push({sport:r.sport,provider:r.provider,year:r.season,leagueID:r.source_league_id})
    if(!leagues.has(key))leagues.set(key,{id:key,name:r.league_name,sport:r.sport,provider:r.provider,recovered:true,years:[]})
    leagues.get(key).years.push(r.season)
  }
  if(!credited.length)return data
  const seasons=[...data.seasons,...credited].sort((a,b)=>b.year-a.year)
  const facts=credited.flatMap(s=>{
    const games=s.wins+s.losses+s.ties
    const evidence={record_ids:[s.id],league_key:s.league_key,games}
    return [{...evidence,kind:'season_wins',value:s.wins},
      {...evidence,kind:'season_rate',value:(s.wins+s.ties/2)/games},
      {...evidence,kind:'season_ppg',value:s.pf/100/games,points:s.pf/100}]
  })
  const result={...data,seasons,summary:null,facts:[...data.facts,...facts],leagues:[...data.leagues,...leagues.values()],
    sports:[...new Set([...data.sports,'Football'])].sort()}
  result.summary={...scope(result).totals,history_start:seasons.at(-1).year}
  return result
}

function season(r,counted){
  const weekly=r.evidence_type==='weekly_recaps',final=r.evidence_type==='final_standings'
  const source=r.provider==='nfl'?'NFL Fantasy':'Yahoo Fantasy'
  const status=weekly?'Through Week '+r.through_week:final?'Final standings':'Participation only'
  const title=node('span','')
  title.textContent=r.season+' · '+r.league_name
  const details=note(box('seasonName',title,sub(source+' · Football · '+status+(counted?' · Counted':' · Archive only'))))
  const body=details.querySelector('.noteBody')
  const team=node('strong','')
  team.textContent=r.team_name
  body.append(team)
  const original=label(r.source_league_name)
  if(original&&original!==r.league_name)body.append(sub('Listed as '+original))
  if(weekly||final){
    const metrics=box('breakdown')
    for(const [name,value] of [
      [counted?'Regular season':weekly?status+' · W–L–T':'Record',mark(r)],
      ['Points for',num(r.points_for)],['Points against',num(r.points_against)],
      ['Final rank',final?ordinal(r.final_rank):'—'],
      ...(positive(r.league_size)?[['League size',num(r.league_size)]]:[]),
      ...(positive(r.bracket_seed)?[['Bracket seed',ordinal(r.bracket_seed)]]:[])
    ])metrics.append(box('',sub(name),node('b','',value)))
    body.append(metrics)
  }
  if((weekly||final)&&Array.isArray(r.weekly_scores)){
    const scores=r.weekly_scores.filter(w=>positive(w?.week)&&w.week<=r.through_week&&
      score(w.points_for)&&score(w.points_against)).sort((a,b)=>a.week-b.week)
    if(scores.length)body.append(table(counted?'Regular season':'Weekly scores',['Week','For','Against'],scores.map(w=>[
      String(w.week),num(w.points_for),num(w.points_against)])))
  }
  if((weekly||final)&&Array.isArray(r.bracket_scores)){
    const games=r.bracket_scores.filter(w=>positive(w?.week)&&w.week>r.through_week&&rounds.has(w.round)&&
      score(w.points_for)&&score(w.points_against)).sort((a,b)=>a.week-b.week)
    if(games.length)body.append(table('Bracket scores',['Week','Round','For','Against'],games.map(w=>[
      String(w.week),rounds.get(w.round),num(w.points_for),num(w.points_against)])))
  }
  if(label(r.source_summary))body.append(sub(label(r.source_summary)))
  if(!final)body.append(sub('Final placement unconfirmed.'))
  return details
}

export function showRecovered(rows,state,content,personal){
  if(!rows.length||!['career','seasons'].includes(state.page)||(state.sport&&state.sport!=='Football'))return
  const visible=rows.filter(r=>(!state.year||String(r.season)===state.year)&&(!state.league||state.league===series(r)))
  if(!visible.length)return
  const counted=new Set(personal.seasons.filter(s=>s.recovered).map(s=>s.id))
  const panel=section('Recovered seasons','Private to you. Only counted seasons contribute to your personal totals. Bracket games stay separate from regular-season records.')
  panel.id='recovered'
  panel.append(box('raceBody',...visible.map(r=>season(r,counted.has('private:'+r.id)))))
  const empty=content.querySelector(':scope > .empty h3')
  if(empty)empty.textContent='No connected seasons yet'
  content.append(panel)
}
