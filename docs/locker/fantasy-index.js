import {node,box,sub,pick} from './components.js'
import {num,sportName} from './records.js?v=sports1'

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
  if(rating===null||!eligible||!years)return {empty:true,excluded}
  if(!['insufficient_sample','provisional'].includes(row.status))return null
  if(!Number.isInteger(rating)||rating<1000||rating>2000)return null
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
  return {early:row.status==='insufficient_sample',score:10001-Math.round(1+(rating-1000)*9999/1000),eligible,excluded,years,factors,minimum,
    rank:ranked?{top:c.top_percent,size:c.population_size}:null}
}

function rating(sport,index){
  if(!index)return sub('FantasyIndex couldn’t load. Use Refresh to try again.')
  const excluded=index.excluded?pick(index.excluded,'record')+' excluded.':''
  if(index.empty)return sub('Your '+sport.toLowerCase()+' rating needs verified, completed seasons. '+excluded)
  const {score,eligible,years,rank,factors,minimum}=index
  const overview=box('indexOverview',
    node('strong','indexNumber',num(score)),
    box('',node('strong','',rank?'Top '+rank.top+'% of '+num(rank.size)+' '+sport.toLowerCase()+' managers':index.early?'Early estimate':'Provisional rating'),
      sub(pick(eligible,'verified league season')+' across '+pick(years,'year')+'. '+excluded)))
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
  return box('indexBody',overview,sub('Lower is stronger on a scale of 1 to 10,000. Includes eligible seasons across your '+sport.toLowerCase()+' leagues.'),detail)
}

export function indexPanel(view,state,response){
  const sports=[...new Set(view.rows.map(r=>indexSport(r.sport)))]
  if(!sports.length)return box('section sportIndex',sub('FantasyIndex needs a verified, completed head-to-head season.'))
  const head=box('heading',node('h3','','Fantasy',node('span','','Index')))
  const content=box('indexContent',sub('Checking your rating…'))
  const panel=node('section','section sportIndex',head,content)
  content.setAttribute('aria-live','polite')
  response.then(payload=>{
    if(!panel.isConnected)return
    const show=sport=>content.replaceChildren(rating(sport,indexForSport(payload,sport)))
    if(sports.length===1){
      head.append(node('strong','indexSport',sports[0]))
      return show(sports[0])
    }
    const picker=node('select','',...sports.map(s=>node('option','',s)))
    picker.setAttribute('aria-label','FantasyIndex sport')
    const indices=new Map(sports.map(s=>[s,indexForSport(payload,s)]))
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
