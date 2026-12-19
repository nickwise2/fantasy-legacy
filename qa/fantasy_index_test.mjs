import {test} from 'node:test'
import assert from 'node:assert/strict'
import {indexForSport} from '../docs/locker/fantasy-index.js'

const now=Date.now()
const cutoff=hours=>new Date(now-hours*60*60*1000).toISOString()
const row={
  version:'fantasy-index-sport-v2',sport:'football',rating:1575,eligible_records:4,excluded_records:1,
  distinct_years:3,status:'provisional',comparison:{status:'ready',scope:'sport',sport:'football',
    methodology_version:'fantasy-index-sport-v2',percentile_version:'fantasy-index-percentile-v1',source_cutoff:cutoff(1),
    top_percent:19,population_size:500,minimum_population:500},
  factors:[{id:'win_rate',score:68.77,weight:40,seasons:4},{id:'playoffs',score:66.67,weight:15,seasons:3}]
}
const read=(overrides={})=>indexForSport({sport_indices:[{...row,...overrides}]},'Football')
test('Uses only the current sport endpoint, never the old blended rating',()=>{
  assert.equal(indexForSport({rating:1700},'Football'),null)
  assert.equal(read({version:'fantasy-index-v1'}),null)
  assert.equal(read({status:'retired'}),null)
  assert.equal(read({status:'insufficient_sample',distinct_years:1}).early,true)
  assert.equal(indexForSport({sport_indices:[row,row]},'Football'),null)
  const payload={sport_indices:[row,{...row,sport:'basketball',rating:1111},{...row,sport:'hockey',rating:1525}]}
  assert.equal(indexForSport(payload,'Nfl').score,4251)
  assert.equal(indexForSport(payload,'Basketball').score,8890)
  assert.equal(indexForSport(payload,'NHL').score,4751)
  assert.deepEqual(indexForSport(payload,'Baseball'),{empty:true})
  assert.deepEqual(indexForSport(payload,'All sports'),{empty:true})
  assert.deepEqual(indexForSport({sport_indices:[{...row,sport:'overall'}]},'Overall'),{empty:true})
})
test('Rating uses the same lower-is-stronger scale as the app and never turns missing evidence into a score',()=>{
  for(const [rating,score] of [[1000,10000],[1500,5000],[2000,1]])assert.equal(read({rating}).score,score)
  for(const rating of [999,2001,1320.5,'1700'])assert.equal(read({rating}),null)
  assert.equal(read({rating:null}).empty,true)
  assert.equal(read({eligible_records:0,distinct_years:0}).empty,true)
  assert.deepEqual(read().factors,row.factors)
  assert.deepEqual(read({factors:[null,{...row.factors[0],seasons:0}]}).factors,[])
})
test('Only show an approved same-sport comparison after three years and enough peers',()=>{
  assert.deepEqual(read().rank,{top:19,size:500})
  assert.equal(read({distinct_years:2}).rank,null)
  assert.equal(read({comparison:null}).rank,null)
  for(const c of [{population_size:499},{minimum_population:400},{minimum_population:800},{minimum_population:undefined},
    {status:'pending'},{scope:'overall'},{sport:'basketball'},{percentile_version:'unknown'},
    {methodology_version:'fantasy-index-v1'},{source_cutoff:cutoff(49)},{source_cutoff:cutoff(-1)},
    {source_cutoff:undefined},{source_cutoff:'today'},{source_cutoff:'2026-12-19'},{top_percent:0},{top_percent:101},{population_size:'500'}]){
    assert.equal(read({comparison:{...row.comparison,...c}}).rank,null)
  }
})

const outside={record_id:'private',season:2025,league_name:'West',team_name:'Bears',provider:'sleeper',
  format:'head_to_head',reason:'unverified',action:'verify_sleeper',username:'Coach',
  explanation:'Account not verified.',resolution:'Verify the original account.'}
const unrated={eligible_records:0,rating:null,distinct_years:0,status:'insufficient_verified_history'}
test('Unrated sports retain private explanations and exact Sleeper shortcuts, never account keys',()=>{
  const details=[outside,{...outside,username:'bad name'},{...outside,username:null},
    {...outside,provider:'fantrax',action:'connections'},{...outside,season:null,reason:'missing_year',action:'refresh'}]
  const result=read({...unrated,excluded_records:details.length,season_details:details})
  assert.equal(result.empty,true)
  assert.deepEqual(result.seasons.map(s=>s.username),['Coach',null,null,null,null])
  assert.deepEqual(result.seasons.map(s=>s.action),['verify_sleeper','connections','connections','none','refresh'])
  assert.match(result.seasons[3].resolution,/Profile → Connected accounts/)
  assert.equal(result.seasons[0].explanation,outside.explanation)
  assert.equal(result.seasons[0].resolution,outside.resolution)
  assert.equal(result.seasons.at(-1).year,null)
  assert.ok(!JSON.stringify(result).includes(outside.record_id))
  assert.deepEqual(read({season_details:[null,'malformed',{}]}).seasons,[])
})
test('A provisional preview requires seven scored head-to-head weeks and never changes career evidence',()=>{
  const live={rating:1500,through_week:8,weeks:7,wins:4,losses:2,ties:1}
  const current={...outside,action:'none',reason:'incomplete',live}
  const details=season=>read({season_details:[season]}).seasons[0]
  assert.deepEqual(details(current).live,{score:5000,week:8,weeks:7,record:'4–2–1'})
  for(const bad of [{weeks:6,wins:3},{through_week:6},{wins:3},{ties:0},{losses:-1},{rating:900},{rating:'1500'}]){
    assert.equal(details({...current,live:{...live,...bad}}).live,null)
  }
  for(const invalid of [{reason:'unverified'},{format:'categories'},{format:'roto'},{season:null}]){
    assert.equal(details({...current,...invalid}).live,null)
  }
  const result=read({season_details:[current]})
  assert.equal(result.score,4251)
  assert.deepEqual(result.rank,read().rank)
  assert.equal(result.seasons[0].username,null)
})
test('Categories and rotisserie have independent completed-season ratings and no rank',()=>{
  const categories={format:'categories',rating:1575,eligible_records:2,distinct_years:1,method:'Category win rate.'}
  const roto={...categories,format:'roto',rating:1111,method:'Relative placement.'}
  const result=read({...unrated,format_ratings:[roto,categories]})
  assert.deepEqual(result.separate,[
    {label:'Categories',score:4251,eligible:2,years:1,method:categories.method},
    {label:'Rotisserie',score:8890,eligible:2,years:1,method:roto.method}
  ])
  assert.equal(result.score,undefined)
  assert.equal(result.rank,undefined)
  for(const bad of [{rating:999},{rating:2001},{format:'overall'},{distinct_years:3},{eligible_records:0}]){
    assert.deepEqual(read({format_ratings:[{...categories,...bad}]}).separate,[])
  }
  assert.deepEqual(read({format_ratings:[roto,roto,null]}).separate,[])
  assert.equal(read({season_details:null,format_ratings:{}}).score,4251)
})
