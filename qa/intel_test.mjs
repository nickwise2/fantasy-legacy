import {test} from 'node:test'
import assert from 'node:assert/strict'
import {verifiedSeason,raceSeason,validateRace,visibleCup} from '../docs/locker/playoffs.js'

const row={provider:'sleeper',verification:'verified',leagueID:'90123',format:'head_to_head',sport:'basketball'}
const cup={status:'active',eligible:true,start:25,end:26,participants:2,rows:[{id:1},{id:2}]}
const race={version:'playoff-race-v1',season:2026,teams:[],timeline:[],through:24,completed:24,start:1,end:24,ownerID:1,
  outlooks:[{id:1,nearMiss:{status:'out'}}],schedules:[{teamID:1}],cup,pro:true}

test('League Intel accepts verified multi-sport seasons while weekly tools need head-to-head evidence',()=>{
  for(const sport of ['football','basketball','baseball','hockey','soccer','MLB','NHL']){
    assert.ok(verifiedSeason({...row,sport}))
    assert.ok(raceSeason({...row,sport}))
  }
  for(const change of [{provider:'fantrax'},{provider:'yahoo'},{verification:'unverified'},{sport:'unsupported'}]){
    assert.equal(verifiedSeason({...row,...change}),false)
    assert.equal(raceSeason({...row,...change}),false)
  }
  for(const format of ['roto','categories','points','unknown'])assert.equal(raceSeason({...row,format}),false)
  assert.equal(raceSeason({...row,leagueID:null}),false)
})

test('A basketball season can run past Week 18 without loosening the football limit',()=>{
  assert.equal(validateRace(race,2026,'basketball'),race)
  assert.throws(()=>validateRace(race,2026,'football'))
  assert.throws(()=>validateRace(race,2025,'basketball'))
  assert.throws(()=>validateRace({...race,end:54},2026,'hockey'))
})

test('Cup requires a confirmed playoff field, a final regular season and an eliminated owner',()=>{
  assert.equal(visibleCup(race),cup)
  for(const change of [{through:23},{completed:23},{issue:'Mismatch'},{cup:null},{cup:{...cup,eligible:null}},
    {cup:{...cup,status:'unavailable'}},{cup:{...cup,rows:[{id:2}]}},{cup:{...cup,start:20}}]){
    assert.equal(visibleCup({...race,...change}),null)
  }
  for(const status of ['qualified','unavailable',undefined]){
    assert.equal(visibleCup({...race,outlooks:[{id:1,nearMiss:{status}}]}),null)
  }
  assert.equal(visibleCup({...race,cup:{...cup,status:'final'}}).status,'final')
})

test('Free and unchecked access discard other teams’ Cup results',()=>{
  for(const change of [{pro:false},{membershipUnavailable:true}]){
    const result=validateRace({...race,...change},2026,'basketball')
    assert.deepEqual(visibleCup(result).rows,[{id:1}])
  }
  assert.equal(visibleCup(validateRace(race,2026,'basketball')).rows.length,2)
})

test('Standings-only estimates reject stale weeks and guessed swaps, and rely on explicit bracket confirmation',()=>{
  const estimate={...race,model:'standings-coinflip-v1',outlooks:[{id:1}],schedules:[],scheduleIssue:'Unavailable'}
  assert.equal(visibleCup(validateRace(estimate,2026,'basketball')),cup)
  assert.equal(visibleCup({...estimate,cup:null}),null)
  assert.equal(visibleCup({...estimate,outlooks:[{id:1,nearMiss:{status:'qualified'}}]}),null)
  for(const change of [{through:10},{schedules:race.schedules},{model:null}]){
    assert.throws(()=>validateRace({...estimate,...change},2026,'basketball'))
  }
})
