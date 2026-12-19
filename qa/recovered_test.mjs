import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ownedSeasons,privateBook} from '../docs/locker/recovered.js'
import {scope,seasonRecords,mark} from '../docs/locker/records.js'

const fixture={
  id:'old',profile_id:'owner',sport:'football',provider:'yahoo',league_series_id:'series',
  league_name:'Example',team_name:'Late bloomers',source_league_id:'11',season:2018,
  regular_complete:true,evidence_type:'final_standings',through_week:3,league_size:12,
  final_rank:1,bracket_seed:12,wins:1,losses:1,ties:1,points_for:305.18,points_against:305.16,
  weekly_scores:[[100.09,100.06],[105.09,105.10],[100,100]].map(([points_for,points_against],i)=>({week:i+1,points_for,points_against})),
  bracket_scores:[{week:4,round:'championship',points_for:501,points_against:120}]
}
const empty={seasons:[],leagues:[],sports:[],facts:[],rounds:[],brackets:0,summary:{season_count:0}}
const active={...fixture,season:2026,id:'current',evidence_type:'weekly_recaps',final_rank:null,bracket_scores:[]}
const book=(rows,connected=empty,extras)=>privateBook(connected,ownedSeasons(rows,'owner'),extras)

test('Only reconciled regular-season results enter the private view, even when playoffs are underway',()=>{
  const snapshot=structuredClone(empty)
  const privateData=book([fixture,active,{...fixture,season:2012,profile_id:'other'}])
  assert.deepEqual(empty,snapshot)
  const v=scope(privateData)
  assert.equal(mark(v.totals),'2–2–2')
  assert.equal(v.totals.championships,1)
  assert.equal(v.totals.league_count,1)
  assert.equal(v.totals.season_count,2)
  assert.equal(v.ranked.length,0)
  assert.equal(v.last.length,0)
  assert.equal(v.titles[0].year,2018)
  assert.equal(v.postseason.appearances.length,0)
  const current=scope(privateData,'Football',privateData.leagues[0].id,'2026')
  assert.equal(current.completed.length,0)
  assert.equal(current.finals.length,0)
  assert.equal(current.titles.length,0)
  assert.equal(current.facts.get('season_rate')[0].value,0.5)
  assert.equal(current.facts.get('season_wins')[0].value,1)
  assert.equal(current.facts.get('season_ppg')[0].value,305.18/3)
  assert.equal(current.facts.size,3)
  assert.deepEqual(seasonRecords(current).map(r=>r.items[0].value),[305.18,305.18,305.16,305.16,0.02,0.02])
  assert.equal(book([{...fixture,final_rank:12}]).summary.championships,0)
  assert.equal(scope(book([{...fixture,final_rank:12}])).last.length,0)
})

test('Incomplete, inconsistent, malformed or wrong-owner evidence cannot add stats or titles',()=>{
  const [a,b,c]=fixture.weekly_scores
  for(const change of [
    {regular_complete:false},{regular_complete:'true'},{profile_id:'other'},{sport:'baseball'},
    {through_week:2},{through_week:null},{wins:0},{losses:0},{ties:0},{points_for:305.19},{points_against:null},
    {weekly_scores:[a,b,b]},{weekly_scores:[a,b]},{weekly_scores:[a,b,{...c,points_against:100.001}]},
    {final_rank:13},{final_rank:0},{final_rank:null},{evidence_type:'weekly_recaps'},{evidence_type:'participation'},
    {league_series_id:null}
  ])assert.equal(book([{...fixture,...change}]),empty)
})

test('A series, a source league and a matching connected record each count at most once',()=>{
  const duplicate={...fixture,id:'same-series',source_league_id:'20'}
  const sameID={...fixture,id:'different-series',league_series_id:'other'}
  assert.equal(book([fixture,duplicate,sameID]).summary.season_count,1)
  const connected={...empty,seasons:[{id:'canonical',provider:'yahoo',year:2018,sport:'football',league_key:'public'}]}
  const extra={provider:'yahoo',season:2018,id:'canonical',sport:'football'}
  for(const key of ['11','355.l.11','0355.l.0011',null,'unknown']){
    assert.equal(book([fixture],connected,[{...extra,external_league_id:key}]),connected)
  }
  assert.equal(book([fixture],connected,null),connected)
  assert.equal(book([fixture],connected,[{...extra,external_league_id:'355.l.12'}]).summary.season_count,2)
})
