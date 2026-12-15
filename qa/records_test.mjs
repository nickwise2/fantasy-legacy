import {test} from 'node:test'
import assert from 'node:assert/strict'
import {book,mark,personalRecords,scope,seasonRecords} from '../docs/locker/records.js'

function fixture(){
  const base={league_name:'Sunday',sport:'football',provider:'sleeper',complete:true,league_size:8,losses:3,ties:1}
  const seasons=[
    {...base,id:'a',league_key:'one',year:2020,wins:7,points:1222.17,finish:2,regular_rank:1},
    {...base,id:'b',league_key:'one',year:2021,wins:8,points:1222.17,finish:1,regular_rank:3},
    {...base,id:'c',league_key:'two',year:2021,wins:0,points:0,finish:7,regular_rank:8},
    {...base,id:'d',league_key:'two',year:2022,wins:1,points:2345,finish:1,regular_rank:8,complete:false}
  ]
  const extras=seasons.map(s=>({id:s.id,season:s.year,provider:s.provider,sport:s.sport,
    season_complete:s.complete,points_for:s.points,points_against:1234.22}))
  const personal_bests=[
    {kind:'season_win_streak',league_key:'one',record_ids:['a'],value:5},
    {kind:'cross_season_win_streak',league_key:'one',record_ids:['a','b'],value:8},
    {kind:'game_score',league_key:'two',record_ids:['a'],value:210}
  ]
  const payload={version:'career-honors-v1',trophy_room:{version:'trophy-room-v1',
    seasons,leagues:[],personal_bests,summary:{season_count:4}}}
  return {extras,payload}
}
test('League IDs separate namesakes. Finals, regular-season rank and current standings are distinct',()=>{
  const {payload,extras}=fixture()
  const data=book(payload,extras)
  const all=scope(data,'Football')
  assert.deepEqual(all.titles.map(r=>r.id),['b'])
  assert.deepEqual(all.last.map(r=>r.id),['c'])
  const one=scope(data,'','one')
  assert.equal(mark(one.totals),'15–6–2')
  assert.equal(one.totals.win_rate,16/23)
  assert.deepEqual(personalRecords(one).map(r=>r.items[0].value),[5,8])
  assert.deepEqual(personalRecords(scope(data,'','two')),[])
})
test('Scoring retains ties and zero, skips unfinished seasons and rejects mismatched points against',()=>{
  const {payload,extras}=fixture()
  const read=()=>seasonRecords(scope(book(payload,extras)))
  assert.equal(read().length,6)
  const items=key=>read().find(r=>r.key===key).items
  assert.deepEqual(items('pfMax').map(r=>r.value),[1222.17,1222.17,0])
  assert.equal(items('diffMax')[0].value,-12.05)
  extras[0].points_for=1222.34
  extras[1].sport='basketball'
  extras[2].points_against=null
  assert.deepEqual(read().map(r=>r.key),['pfMax','pfMin'])
})
test('An incomplete response or duplicate season cannot silently change the career totals',()=>{
  const {payload}=fixture()
  payload.trophy_room.seasons[0].id='b'
  assert.throws(()=>book(payload))
  payload.trophy_room.seasons.shift()
  assert.throws(()=>book(payload))
})

import {sampleBook} from '../docs/locker/sample.js'
import {channels,campaignURL,routeCampaigns} from '../docs/assets/channels.js'

test('A year scopes all evidence and postseason finishes within the selected league and sport',()=>{
  const {payload,extras}=fixture()
  const data=book(payload,extras)
  const season=scope(data,'Football','one','2021')
  assert.equal(season.totals.wins,8)
  assert.equal(season.totals.championships,1)
  assert.deepEqual(seasonRecords(season).find(r=>r.key==='pfMax').items.map(i=>i.evidence[0].id),['b'])
  assert.equal(season.facts.has('cross_season_win_streak'),false)
  assert.equal(scope(data,'Football','','2021').totals.wins,8)
  assert.equal(scope(data,'Football','one','2022').totals.games,0)
})
test('Public sample record and championships reconcile across sports',()=>{
  const d=sampleBook()
  const f=scope(d,'Football'),b=scope(d,'Basketball')
  assert.equal(mark(d.summary),'85–51–0')
  assert.equal(mark(f.totals),'58–38–0')
  assert.equal(mark(b.totals),'27–13–0')
  assert.equal(d.summary.championships,3)
  assert.equal(f.titles.length,2)
  assert.equal(b.titles.length,1)
  assert.equal(scope(d,'','','2024').totals.league_count,3)
})
test('Apple campaigns isolate placements and never forward arbitrary parameters',()=>{
  const visited=new Set()
  for(const via of Object.keys(channels)){
    const url=new URL(campaignURL(via))
    assert.equal(url.origin,'https://apps.apple.com')
    assert.equal(url.pathname,'/app/apple-store/id6810377052')
    assert.equal(url.searchParams.get('pt'),'129434149')
    assert.equal(url.searchParams.get('mt'),'8')
    const token=url.searchParams.get('ct')
    assert.match(token,/^[a-zA-Z0-9]{1,40}$/)
    assert(!visited.has(token))
    visited.add(token)
  }
  const anchor=href=>({href,getAttribute:()=>href})
  for(const query of ['via=__proto__','via=foo','via=x&via=email','via=constructor','']){
    const a=anchor('https://apps.apple.com/app/fantasylocker/id6810377052')
    routeCampaigns(new URL('https://fantasylockerapp.com/?'+query),[a])
    assert(!a.href.includes('ct='))
  }
  const links=['/locker/?start=1','/imports/#sleeper','#inside','mailto:support@fantasylockerapp.com','https://support.apple.com/','https://apps.apple.com/app/fantasylocker/id6810377052'].map(anchor)
  routeCampaigns(new URL('https://fantasylockerapp.com/?via=instagram&extra=secret#history'),links)
  assert.equal(links[0].href,'https://fantasylockerapp.com/locker/?start=1&via=instagram')
  assert.equal(links[1].href,'https://fantasylockerapp.com/imports/?via=instagram#sleeper')
  for(const a of links.slice(2,5))assert.equal(a.href,a.getAttribute())
  assert.equal(links[5].href,campaignURL('instagram'))
})
