import {node,box,sub,pick} from './components.js'
import {num,sportName,source,mark} from './records.js?v=sports1'
import {sleeperUsername} from './connect.js?v=seasonindex1'

const labels=new Map([
  ['win_rate','Win rate'],['finish','League finish'],['playoffs','Playoff appearances'],['consistency','Winning seasons']
])
function indexSport(value){
  const name=sportName(value)
  return name==='Nfl'?'Football':name==='Nba'?'Basketball':name
}
const version='fantasy-index-sport-v2'
const count=n=>Number.isSafeInteger(n)&&n>=0
const percent=n=>Number.isFinite(n)&&n>=0&&n<=100
const scale=n=>Number.isInteger(n)&&n>=1000&&n<=2000?10001-Math.round(1+(n-1000)*9999/1000):null
const text=s=>typeof s==='string'?s.trim():''
const formats=new Map([['categories','Categories'],['roto','Rotisserie']])

// Keep optional personal evidence separate from the career rating and the shareable record book.
function seasonInfo(row){
  if(!text(row?.record_id))return null
  const year=Number.isInteger(row.season)&&row.season>=1900&&row.season<=9999?row.season:null
  const provider=text(row.provider).toLowerCase()
  const username=provider==='sleeper'&&row.action==='verify_sleeper'?sleeperUsername(row.username):null
  let action='none'
  if(row.action==='refresh')action='refresh'
  else if(username)action='verify_sleeper'
  else if(provider==='sleeper'&&['connections','verify_sleeper'].includes(row.action))action='connections'
  const description=[text(row.team_name),provider&&source(provider),formats.get(row.format)].filter(Boolean).join(' · ')
  const result={year,league:text(row.league_name)||'League name unavailable',description,username,action,
    explanation:text(row.explanation)||'This season is outside your head-to-head rating.',
    resolution:text(row.resolution)||'Refresh your Locker to check for new season details.',live:null}
  if(row.action==='connections'&&provider!=='sleeper'){
    result.resolution+=' On iPhone, open Profile → Connected accounts.'
  }
  const l=row.live
  // The server determines whether the season is current, including seasons that span calendar years.
  if(year&&row.reason==='incomplete'&&row.format==='head_to_head'&&l&&scale(l.rating)&&
    [l.through_week,l.weeks,l.wins,l.losses,l.ties].every(count)&&l.weeks>=7&&l.through_week>=l.weeks&&
    l.through_week<=53&&l.wins+l.losses+l.ties===l.weeks){
    result.live={score:scale(l.rating),week:l.through_week,weeks:l.weeks,record:mark(l)}
  }
  return result
}

function personalDetails(row){
  const rows=Array.isArray(row.season_details)?row.season_details:[]
  const seasons=rows.map(seasonInfo).filter(Boolean).sort((a,b)=>b.year-a.year)
  const ratings=Array.isArray(row.format_ratings)?row.format_ratings:[]
  const separate=[]
  for(const [format,label] of formats){
    const matches=ratings.filter(r=>r?.format===format)
    if(matches.length!==1)continue
    const {rating,eligible_records:eligible,distinct_years:years,method}=matches[0]
    if(scale(rating)&&count(eligible)&&count(years)&&years>0&&years<=eligible){
      separate.push({label,score:scale(rating),eligible,years,method:text(method)})
    }
  }
  return {seasons,separate}
}

// Accept only this sport's current rating. A legacy combined rating cannot fill a missing sport.
export function indexForSport(payload,sport){
  if(!Array.isArray(payload?.sport_indices))return null
  if(['All','All Sports','Overall','Unspecified sport'].includes(indexSport(sport)))return {empty:true}
  const matches=payload.sport_indices.filter(row=>typeof row?.sport==='string'&&indexSport(row.sport)===indexSport(sport))
  if(!matches.length)return {empty:true}
  const [row]=matches
  if(matches.length!==1||row.version!==version)return null
  const {rating,eligible_records:eligible,excluded_records:excluded,distinct_years:years,comparison:c}=row
  if(![eligible,excluded,years].every(count)||years>eligible)return null
  const personal=personalDetails(row)
  if(rating===null||!eligible||!years)return {empty:true,excluded,...personal}
  if(!['insufficient_sample','provisional'].includes(row.status))return null
  if(!scale(rating))return null
  const minimum=500
  const cutoff=c?.source_cutoff
  const age=typeof cutoff==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(cutoff)
    ?Date.now()-Date.parse(cutoff):NaN
  const ranked=c?.status==='ready'&&c.scope==='sport'&&c.sport===row.sport&&c.methodology_version===version&&
    c.percentile_version==='fantasy-index-percentile-v1'&&age>=0&&age<=48*60*60*1000&&
    years>=3&&c.minimum_population===minimum&&count(c.population_size)&&c.population_size>=minimum&&
    Number.isInteger(c.top_percent)&&c.top_percent>0&&c.top_percent<=100
  const factors=(Array.isArray(row.factors)?row.factors:[]).filter(f=>labels.has(f?.id)&&
    count(f.seasons)&&f.seasons>0&&f.seasons<=eligible&&percent(f.weight)&&f.weight>0&&percent(f.score))
  return {...personal,early:row.status==='insufficient_sample',score:scale(rating),eligible,excluded,years,factors,minimum,
    rank:ranked?{top:c.top_percent,size:c.population_size}:null}
}

function careerRating(sport,index){
  const {score,eligible,years,rank,factors,minimum}=index
  const overview=box('indexOverview',
    node('strong','indexNumber',num(score)),
    box('',node('strong','',rank?'Top '+rank.top+'% of '+num(rank.size)+' '+sport.toLowerCase()+' managers':index.early?'Early estimate':'Provisional rating'),
      sub(pick(eligible,'verified league season')+(eligible>1?' across '+pick(years,'year'):'')+'.')))
  const detail=node('details','indexDetails',node('summary','','How your rating works'))
  if(factors.length){
    const grid=box('indexFactors')
    for(const f of factors){
      grid.append(box('indexFactor',node('strong','',labels.get(f.id)),node('b','',num(f.score)+(f.id==='finish'?' / 100':'%')),
        sub(num(f.weight)+'% weight · '+pick(f.seasons,'season'))))
    }
    detail.append(grid)
  }
  detail.append(sub('Each verified, completed head-to-head season counts equally. Ties count as half a win. Winning seasons have more wins than losses. Finishes adjust for league size, with full credit for first. Unknown playoff results are skipped. Higher factor scores move your index toward 1. Smaller samples stay closer to 5,000.'))
  if(!rank)detail.append(sub('Peer comparisons require three years of verified results and at least '+num(minimum)+' eligible managers in '+sport.toLowerCase()+'.'))
  return box('indexBody',node('h4','eyeline','Career · Head-to-head'),overview,detail)
}

function seasonRow(season,review){
  const {year,league,description,live,action,username,explanation,resolution}=season
  const summary=node('summary','',node('strong','',(year??'Year unavailable')+' · '+league))
  if(description)summary.append(node('span','sub',description))
  if(live){
    summary.append(node('span','liveResult',node('b','',num(live.score)),
      node('span','',node('strong','',live.record+' W–L–T'),node('span','sub','Through Week '+live.week+' · '+pick(live.weeks,'scored week')))))
  }
  const reasons=box('indexReasons',node('p','',explanation),sub(resolution))
  const label=action==='verify_sleeper'?'Verify @'+username+' in Sleeper':
    action==='connections'?'Open Sleeper connections':action==='refresh'?'Refresh your Locker':null
  if(label&&review){
    const b=node('button','jump',label+' →')
    b.type='button'
    b.onclick=()=>{if(b.isConnected)review(action,username)}
    reasons.append(b)
  }
  return node('details',live?'indexSeason indexLive':'indexSeason',summary,reasons)
}

function rating(sport,index,review){
  if(!index)return sub('FantasyIndex couldn’t load. Use Refresh to try again.')
  const {seasons=[],separate=[],excluded=0}=index
  const current=seasons.filter(s=>s.live),other=seasons.filter(s=>!s.live)
  const body=box('indexScores')
  if(!index.empty||separate.length||current.length){
    body.append(sub('Lower is stronger, from 1 to 10,000. Each format uses eligible seasons across your '+sport.toLowerCase()+' leagues.'))
  }
  if(!index.empty)body.append(careerRating(sport,index))
  else if(!separate.length)body.append(sub('Your '+sport.toLowerCase()+' rating needs verified, completed head-to-head seasons.'))
  if(separate.length){
    const grid=box('indexGrid')
    for(const f of separate){
      const card=box('formatScore',node('h4','eyeline','Career · '+f.label),node('b','',num(f.score)),
        node('p','',pick(f.eligible,'completed season')+(f.eligible>1?' across '+pick(f.years,'year'):'')))
      if(f.method)card.append(sub(f.method))
      grid.append(card)
    }
    body.append(grid)
  }
  if(current.length){
    body.append(box('indexCurrent',node('h4','','Current season · Provisional'),
      sub('Based on your record after at least seven scored weeks. Ties count as half a win. Previews stay separate from career ratings.'),
      box('indexGrid',...current.map(s=>seasonRow(s,review)))))
  }
  if(other.length){
    body.append(node('details','indexSeasons',node('summary','','Outside head-to-head · '+pick(other.length,'season')),
      sub('Select a season to see why it’s outside your head-to-head rating and what to do next.'),...other.map(s=>seasonRow(s,review))))
  }
  if(excluded>seasons.length){
    body.append(sub('Details unavailable for '+pick(excluded-seasons.length,'excluded season')+'. Refresh your Locker to check again.'))
  }
  return body
}

export function indexPanel(view,state,response,review){
  const sports=[...new Set(view.rows.map(r=>indexSport(r.sport)))]
  const head=box('heading',node('h3','','Fantasy',node('span','','Index')))
  const content=box('indexContent',sub('Checking your rating…'))
  const panel=node('section','section sportIndex',head,content)
  content.setAttribute('aria-live','polite')
  response.then(payload=>{
    if(!panel.isConnected)return
    // A sport with only unverified seasons can be absent from the Trophy Room.
    if(!state.sport&&!state.league&&!state.year&&Array.isArray(payload?.sport_indices)){
      for(const row of payload.sport_indices){
        const name=indexSport(text(row?.sport))
        if(row?.version===version&&['Football','Basketball','Baseball','Hockey'].includes(name)&&!sports.includes(name))sports.push(name)
      }
    }
    if(!sports.length){panel.remove();return}
    const indices=new Map(sports.map(s=>[s,indexForSport(payload,s)]))
    const show=sport=>content.replaceChildren(rating(sport,indices.get(sport),review))
    if(sports.length===1){
      head.append(node('strong','indexSport',sports[0]))
      return show(sports[0])
    }
    const picker=node('select','',...sports.map(s=>node('option','',s)))
    picker.setAttribute('aria-label','FantasyIndex sport')
    picker.value=sports.includes(state.indexSport)?state.indexSport:
      sports.reduce((a,b)=>(indices.get(b)?.eligible??0)>(indices.get(a)?.eligible??0)?b:a)
    picker.onchange=()=>{
      state.indexSport=picker.value
      show(picker.value)
    }
    head.append(box('indexChoice',picker))
    show(picker.value)
  })
  return panel
}
