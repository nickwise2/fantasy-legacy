import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scope} from '../docs/locker/records.js'
import {canInvite,readChallenge,matchChallenge,challengeURL,challenges} from '../docs/locker/challenge.js'
import {cardStats} from '../docs/locker/card.js'
import {challengeResult} from '../docs/locker/sharing.js'

const season={id:'season-id',provider:'sleeper',sport:'football',league_name:'Test League',league_key:'shared',leagueID:'121212121212121212',
  year:2021,team_name:'Test Team',complete:true,wins:7,losses:5,ties:1,finish:1}
const other={...season,id:'second',year:2022,leagueID:'131313131313131313',wins:2,losses:1,ties:0,complete:false}
const view=(rows,facts=[])=>scope({seasons:rows,rounds:[],facts})
test('links can find the recipient’s own record across different local IDs',async()=>{
  for(const mode of Object.keys(challenges)){
    const url=new URL(await challengeURL(season,mode))
    assert.equal(url.origin,'https://fantasylockerapp.com')
    assert.equal(url.pathname,'/locker/')
    assert.equal(url.search,'?start=1&via='+(mode==='rival'?'league':'commissioner'))
    assert.notEqual(await challengeURL(season,mode),url.href)
    for(const key of ['id','league_key','league_name','leagueID','team_name'])assert(!url.href.includes(season[key]))
    const token=readChallenge(url.hash)
    assert.equal(token.mode,mode)
    const peer={...season,id:'differentId',league_key:'different-local-history'}
    assert.equal(await matchChallenge(token,[other,peer]),peer)
    assert.equal(await matchChallenge(token,[peer,season]),null)
    for(const update of [{provider:'espn'},{year:2022},{sport:'basketball'},{leagueID:other.leagueID}]){
      assert.equal(await matchChallenge(token,[{...season,...update}]),null)
    }
  }
})
test('invalid links, missing data and unsupported providers fail closed',async()=>{
  for(const hash of ['', '#play=rival', '#play=__proto__.bad', '#access_token=x', '#play=ring&error=abc'])assert.equal(readChallenge(hash),null)
  for(const change of [{provider:'espn'},{leagueID:null},{id:null},{year:null},{sport:'baseball'}])assert(!canInvite({...season,...change}))
  await assert.rejects(challengeURL(season,'constructor'))
  const url=new URL(await challengeURL(season,'rival'))
  assert.equal(readChallenge(url.hash+'&token=x'),null)
  assert.equal(await matchChallenge(readChallenge(url.hash.replace('rival','rings')),[season]),null)
})
test('cards distinguish unknown finishes, partial seasons and missing records',()=>{
  const d=cardStats(view([season,other]))
  assert.equal(d.titles,'1')
  assert.equal(d.record,'9–6–1')
  assert.equal(d.rate,'59.4%')
  assert.equal(d.coverage,'1 recorded finish')
  assert(d.scope.endsWith('2021–2022'))
  assert.equal(cardStats(view([other])).titles,'—')
  assert.equal(cardStats(view([{...season,finish:3}])).titles,'0')
  const missing=view([{...season,wins:null}])
  assert.equal(cardStats(missing).record,'—')
  assert.equal(challengeResult(missing,'wins'),'')
  assert.equal(challengeResult(view([other]),'rings'),'')
})
test('only verified scoped evidence contributes to a single-season streak',()=>{
  const f={kind:'season_win_streak',record_ids:[season.id],value:5,league_key:season.league_key}
  const stats=view([season,other],[f,{...f,kind:'cross_season_win_streak',value:8}])
  assert.equal(cardStats(stats).streak,5)
  assert.equal(challengeResult(stats,'streak'),'My best single-season streak here was 5 wins.')
  assert.equal(challengeResult(view([other],[f]),'streak'),'')
})
