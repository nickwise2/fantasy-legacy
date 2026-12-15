// Invented seasons for a public walkthrough. No account, provider requests or player identities.
import {book,scope} from './records.js?v=career2'

export function sampleBook(){
  const leagues=[
    {id:'north',name:'Sunday Legends',sport:'football'},
    {id:'coast',name:'Coast to Coast',sport:'basketball'},
    {id:'club',name:'Dynasty Club',sport:'football'}
  ].map(l=>({...l,provider:'sleeper'}))
  const results=[
    // league, year, W, L, regular rank, final place, PF, PA, longest winning streak
    [0,2019,10,3,2,1,1661.2,1373.04,5],
    [0,2020,7,6,6,5,1416.1,1367.02,3],
    [0,2021,8,6,4,3,1521.4,1452.26,4],
    [0,2022,5,9,10,9,1349.42,1632.5,2],
    [0,2023,11,3,1,1,1712.4,1340.5,7],
    [0,2024,8,6,5,4,1642.48,1613.5,4],
    [2,2024,9,5,3,2,1599.14,1410.6,4],
    [1,2024,15,5,2,1,19521,17824,6],
    [1,2025,12,8,4,3,18810,18004,4]
  ]
  const seasons=results.map(([i,year,wins,losses,regular_rank,finish,points],n)=>{
    const l=leagues[i]
    return {id:'demo'+n,league_key:l.id,year,wins,losses,ties:0,regular_rank,finish,points,
      sport:l.sport,league_name:l.name,provider:l.provider,league_size:12,
      team_name:i===1?'Fast Break':'Fourth & Gold',complete:true,playoff_appearance:regular_rank<=6}
  })
  const extras=seasons.map((r,i)=>({...r,season:r.year,season_complete:true,points_for:r.points,points_against:results[i][7]}))
  const personal_bests=seasons.flatMap((s,i)=>[
    {kind:'season_win_streak',value:results[i][8],first_week:2,last_week:1+results[i][8]},
    {kind:'season_wins',value:s.wins},
    {kind:'season_rate',value:s.wins/(s.wins+s.losses)},
    {kind:'season_ppg',value:s.points/(s.wins+s.losses)}
  ].map(f=>({...f,league_key:s.league_key,record_ids:[s.id]})))
  const data=book({version:'career-honors-v1',trophy_room:{version:'trophy-room-v1',
    seasons,leagues,personal_bests,summary:{season_count:seasons.length}}},extras)
  // Reuse the real scoped calculations, including ties and completed titles.
  data.summary={...scope({...data,summary:null}).totals,history_start:2019}
  return data
}
