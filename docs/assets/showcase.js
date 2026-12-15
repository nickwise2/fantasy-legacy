import {sampleBook} from '../locker/sample.js'
import {scope,mark,sportName} from '../locker/records.js?v=career2'

const deck = document.getElementById('showcase')
if(deck){
  const model=sampleBook()
  const choices=deck.querySelectorAll('button')
  function select(sport){
    for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.sport===sport))
    const {titles,totals}=scope(model,sport)
    document.getElementById('sampleWins').textContent=mark(totals)
    document.getElementById('sampleLeagues').textContent=totals.league_count
    document.getElementById('sampleSeasons').textContent=totals.season_count
    document.getElementById('sampleTitles').textContent=titles.length+(titles.length===1?' championship':' championships')
    document.getElementById('cups').replaceChildren(...titles.reverse().map(s=>{
      const item=document.createElement('li')
      const img=document.createElement('img')
      img.src='/locker/cup.svg';img.width=140;img.height=123;img.alt=''
      const year=document.createElement('strong')
      year.textContent=s.year
      item.append(img,year,sportName(s.sport))
      return item
    }))
    const demo=new URL(document.getElementById('tour').href)
    if(sport)demo.searchParams.set('sport',sport)
    else demo.searchParams.delete('sport')
    document.getElementById('tour').href=demo.href
  }
  for(const b of choices)b.addEventListener('click',()=>select(b.dataset.sport))
  select('')
  deck.querySelector('.sports').hidden=false
}
