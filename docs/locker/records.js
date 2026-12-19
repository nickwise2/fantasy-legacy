// This view only scopes the signed-in manager's canonical Trophy Room.
// Never add a season by username, re-score matchups, or infer a championship.
const label = s => String(s || '').trim().toLowerCase()
const sportKey = s => {
  const key=label(s)
  if(key==='mlb')return 'baseball'
  if(['nhl','ice hockey','ice_hockey','ice-hockey'].includes(key))return 'hockey'
  return key
}
export const sportName = s => sportKey(s).replace(/\b\w/g, c => c.toUpperCase()) || 'Unspecified sport'
export const source = p => ({sleeper:'Sleeper',fantrax:'Fantrax',fleaflicker:'Fleaflicker',espn:'ESPN',yahoo:'Yahoo'})[label(p)] || sportName(p)
const id = x => String(x).toLowerCase()
const count = x => Number.isInteger(x) && x >= 0
const score = n => Number.isFinite(n) && Math.abs(n)<1e8 ? Math.sign(n)*Math.round((Math.abs(n)+Number.EPSILON*Math.abs(n))*100) : null
const unique = rows => [...new Set(rows)]
const newest = (a,b) => b.year-a.year || id(a.id).localeCompare(id(b.id))
export const hasRecord = r => (!r.format||['head_to_head','median_head_to_head'].includes(r.format))&&[r.wins,r.losses,r.ties].every(count)
function categoryEvidence(season,rows){
  if(season.format!=='categories'||rows.length!==1||rows[0].scoring_format!=='categories')return null
  const nested=rows[0].career_record_format_evidence
  const e=Array.isArray(nested)&&nested.length===1?nested[0]:nested
  if(e?.evidence_version!=='format-evidence-v1')return null
  // A most-categories matchup awards one decision. Neither kind of evidence
  // contributes to the manager's head-to-head record or fantasy points.
  if(e.format_subtype==='most_categories'){
    const record={wins:e.opponent_wins,losses:e.opponent_losses,ties:e.opponent_ties}
    return {mostCategories:true,matchupRecord:hasRecord(record)?record:null}
  }
  const record={wins:e.category_wins,losses:e.category_losses,ties:e.category_ties}
  return {categoryRecord:hasRecord(record)?record:null}
}
export const pct = x => Number.isFinite(x) ? x.toLocaleString('en-US',{style:'percent',maximumFractionDigits:1}) : '—'
export const num = x => Number.isFinite(x) ? x.toLocaleString('en-US',{maximumFractionDigits:2}) : '—'
export const mark = r => hasRecord(r) ? [r.wins,r.losses,r.ties].join('–') : '—'
export function ordinal(n) {
  if(!Number.isInteger(n)||n<1) return '—'
  return n + ((n%100>=11 && n%100<=13) ? 'th' : ({1:'st',2:'nd',3:'rd'})[n%10] || 'th')
}
export function book(payload, extras=[]) {
  const room=payload?.trophy_room
  if(payload?.version!=='career-honors-v1'||room?.version!=='trophy-room-v1'||
    !Array.isArray(room.seasons)||!Array.isArray(room.leagues)||!room.summary||
    room.summary.season_count!==room.seasons.length || unique(room.seasons.map(s=>id(s.id))).length!==room.seasons.length)
    throw Error('Incomplete career data')
  const seasons=room.seasons.map(s=>{
    const unscored=['categories','roto','unknown'].includes(s.format)
    const pf=unscored?null:score(s.points)
    const sourceRows=extras.filter(r=>id(r.id)===id(s.id) && r.season===s.year &&
      sportKey(r.sport)===sportKey(s.sport) && label(r.provider)===label(s.provider))
    const leagueID=sourceRows.length===1 && /^\d{5,30}$/.test(sourceRows[0].external_league_id)
      ? String(sourceRows[0].external_league_id) : null
    const matches=sourceRows.filter(r=>r.season_complete===true)
    const paValues=unique(matches.map(r=>score(r.points_against)).filter(n=>n!==null))
    const aligned=matches.every(r=>pf===null || score(r.points_for)===null || score(r.points_for)===pf)
    const pa=!unscored && s.format!=='points' && aligned && paValues.length===1 ? paValues[0] : null
    return {...s,leagueID,categoryRecord:null,...categoryEvidence(s,sourceRows),pf,pa,diff:pf!==null && pa!==null ? pf-pa : null}
  }).sort(newest)
  return {seasons,leagues:room.leagues,summary:room.summary,coverage:room.coverage,
    calculated:room.calculated_at,sports:unique(seasons.map(s=>sportName(s.sport))).sort(),
    rounds:Array.isArray(payload.playoff_rounds)?payload.playoff_rounds:[],
    brackets:count(payload.playoff_covered)?payload.playoff_covered:0,
    facts:room.personal_bests??[]}
}
export function scope(data,sport='',league='',year='') {
  const rows=data.seasons.filter(s=>(!sport||sportName(s.sport)===sport)&&(!league||league===s.league_key)&&(!year||String(s.year)===year))
  const completed=rows.filter(s=>s.complete===true)
  const finals=completed.filter(s=>count(s.finish)&&s.finish>0)
  const titles=finals.filter(s=>s.finish===1)
  const ranked=completed.filter(s=>count(s.league_size)&&s.league_size>=2&&s.league_size<=1000&&
    count(s.regular_rank)&&s.regular_rank>0&&s.regular_rank<=s.league_size)
  const last=ranked.filter(s=>s.regular_rank===s.league_size)
  const played=rows.filter(s=>hasRecord(s)&&s.wins+s.losses+s.ties>0)
  const sum=k=>played.reduce((a,r)=>a+r[k],0)
  const games=sum('wins')+sum('losses')+sum('ties')
  const totals=!sport&&!league&&!year&&data.summary?data.summary:{
    wins:games?sum('wins'):null,losses:games?sum('losses'):null,ties:games?sum('ties'):null,
    win_rate:games?(sum('wins')+sum('ties')/2)/games:null,games,
    championships:titles.length,league_count:unique(rows.map(s=>s.league_key)).length,
    year_count:unique(rows.map(s=>s.year)).length,season_count:rows.length}
  const lookup=new Map(rows.map(s=>[id(s.id),s]))
  const facts=new Map()
  for(const fact of data.facts) {
    if(!Number.isFinite(fact.value)||!fact.record_ids?.length)continue
    const evidence=fact.record_ids.map(k=>lookup.get(id(k)))
    if(!evidence.every(s=>s&&s.league_key===fact.league_key))continue
    const group=facts.get(fact.kind)||[]
    group.push({...fact,evidence:evidence.sort(newest)})
    facts.set(fact.kind,group)
  }
  for(const group of facts.values())group.sort((a,b)=>b.value-a.value||newest(a.evidence[0],b.evidence[0])||(a.first_week||0)-(b.first_week||0))
  const appearances=completed.filter(s=>s.playoff_appearance===true)
  const known=completed.filter(s=>typeof s.playoff_appearance==='boolean')
  const eligible=s=>label(s.provider)==='sleeper'&&label(s.sport)==='football'
  const football=completed.filter(eligible)
  const rounds=data.rounds.filter(r=>football.some(s=>id(s.id)===id(r.record_id)&&s.year===r.year))
  // The service reports coverage as a count, never assign unknown brackets to a specific season.
  const allFootball=data.seasons.filter(s=>s.complete && eligible(s)).length
  const covered=data.brackets===allFootball?football.length:football.length===allFootball?data.brackets:null
  const postseason={appearances,known,rounds,covered,football}
  return {rows,completed,finals,titles,played,totals,ranked,last,facts,postseason}
}
export function personalRecords(view) {
  const list=[]
  const get=key=>view.facts.get(key)||[]
  const add=(key,title,unit='')=>{
    const items=get(key)
    if(items.length)list.push({key,title,items,unit})
  }
  const streak=(type,noun)=>{
    const key=type+'_streak'
    const separate=get('season_'+key).length>0
    if(separate)add('season_'+key,'Longest '+noun+' streak','games')
    else add(key,'Longest '+noun+' streak · linked seasons','games')
    if(separate)add('cross_season_'+key,'Across seasons · '+noun+' streak','games')
  }
  streak('win','winning')
  add('season_ppg','Highest points per game','PPG')
  add('game_score','Highest single-game score','pts')
  add('win_margin','Biggest win','margin')
  add('season_wins','Most wins in a season','wins')
  add('season_rate','Best season win rate','%')
  streak('loss','losing')
  return list
}
export function seasonRecords(view) {
  const list=[]
  for(const [metric,name] of [['pf','points for'],['pa','points against'],['diff','point differential']]) {
    for(const high of [true,false]) {
      const items=view.rows.filter(s=>(s.complete===true||s.recovered===true)&&s[metric]!==null)
        .sort((a,b)=>(high?-1:1)*(a[metric]-b[metric])||newest(a,b))
        .map(s=>({value:s[metric]/100,evidence:[s]}))
      if(items.length)list.push({key:metric+(high?'Max':'Min'),title:(high?'Highest ':'Lowest ')+name,
        items,unit:metric==='diff'?'margin':'pts'})
    }
  }
  return list
}
