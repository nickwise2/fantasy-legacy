import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fantraxID, publicResult} from '../docs/locker/sports.js'

test('Fantrax preview only sends a public ID and rejects unrelated or malformed links',()=>{
  const id='abcdefghijkl'
  for(const input of [id,' ABCDEFGHIJKL ','https://fantrax.com/newui/fantasy/league/'+id+'/home?code=discard',
    'https://www.fantrax.com/?leagueId='+id+'&secret=discard'])assert.equal(fantraxID(input),id)
  for(const input of ['https://fantrax.com.invalid/?leagueId='+id,'https://user@fantrax.com/?leagueId='+id,
    'http://fantrax.com/?leagueId='+id,'1234','https://[invalid','https://fantrax.com/fantasy/league/'+id+'-oops'])
    assert.equal(fantraxID(input),null)
})
test('Fantrax reports a missing sport explicitly and rejects mismatched results',()=>{
  const body={sport:'baseball',league:'abcdefghijkl'}
  const data={sport:body.sport,league_id:body.league,league_name:'City League',season:2027,teams:[{name:'A'}],token:'secret'}
  const result=publicResult(data,body,2026)
  assert.equal(result.confirmed,false)
  assert.equal(result.token,undefined)
  assert.deepEqual(result.names,['A'])
  assert.equal(publicResult({...data,inferred_sport:'baseball'},body,2026).confirmed,true)
  for(const patch of [{sport:'hockey'},{inferred_sport:'hockey'},{league_id:'other'},{teams:[]},{season:2033}]){
    assert.equal(publicResult({...data,...patch},body,2026),null)
  }
})
test('Fleaflicker requires a sport-specific, in-range match and drops account identifiers',()=>{
  const body={sport:'hockey',locator:'453',earliest_season:2021}
  const data={user_id:body.locator,token:'secret',display_name:'private',lookup_sport:'hockey',sports:['hockey'],
    league_count:1,sample_leagues:['Ice'],matched_season:2023}
  assert.deepEqual(publicResult(data,body,2026),{
    title:'Latest matching season',year:2023,confirmed:true,count:'1 league',names:['Ice']})
  for(const patch of [{matched_season:2019},{sports:['baseball']},{lookup_sport:null},{sports:['hockey','football']},
    {matched_season:undefined},{league_count:0}]){
    assert.equal(publicResult({...data,...patch},body,2026),null)
  }
})
