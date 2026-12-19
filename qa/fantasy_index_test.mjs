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
