import {node,box,p,sub,pick} from './components.js'
import {sportName} from './records.js?v=sports1'

// Only send the public ID. A shared URL can also contain an invitation or tracking code.
export function fantraxID(value){
  let id=value.trim()
  if(/^https:\/\//i.test(id)){
    let url
    try{url=new URL(id)}catch{return null}
    if(!['fantrax.com','www.fantrax.com'].includes(url.hostname)||url.port||url.username||url.password)return null
    id=url.pathname.match(/^\/(?:newui\/)?fantasy\/league\/([a-z0-9]+)(?:\/|$)/i)?.[1]??url.searchParams.get('leagueId')??''
  }
  return /^[a-z0-9]{12,24}$/i.test(id)?id.toLowerCase():null
}

const name=value=>typeof value==='string'&&value.trim()&&value.length<=200
// Return display fields only. Never put tokens, account IDs, or preview data in the record book.
export function publicResult(data,body,year){
  const {sport}=body
  if(!data||!Number.isInteger(year))return null
  if(body.league){
    if(data.league_id!==body.league||data.sport!==sport||!name(data.league_name)||
       !Number.isInteger(data.season)||data.season<1995||data.season>year+1||
       (data.inferred_sport!=null&&data.inferred_sport!==sport)||!Array.isArray(data.teams)||!data.teams.length)return null
    const names=data.teams.map(t=>t?.name).filter(name)
    if(names.length!==data.teams.length)return null
    return {title:data.league_name,year:data.season,confirmed:data.inferred_sport===sport,
      count:pick(names.length,'team'),names}
  }
  // Don't relabel a mixed-sport response from an older server as the selected sport.
  if(data.lookup_sport!==sport||data.sports?.length!==1||data.sports[0]!==sport||
     !Number.isInteger(data.matched_season)||data.matched_season<body.earliest_season||data.matched_season>year||
     !Number.isInteger(data.league_count)||data.league_count<1||!Array.isArray(data.sample_leagues))return null
  return {title:'Latest matching season',year:data.matched_season,confirmed:true,
    count:pick(data.league_count,'league'),names:data.sample_leagues.filter(name).slice(0,data.league_count)}
}

function select(id,choices){
  const el=node('select','')
  el.id=id
  for(const [value,label] of choices)el.add(new Option(label,value))
  return el
}
function field(text,input){
  const label=node('label','',text)
  label.htmlFor=input.id
  return box('',label,input)
}

export function sportsPreview(host,read){
  const year=new Date().getUTCFullYear()
  const provider=select('previewProvider',[['fantrax','Fantrax'],['fleaflicker','Fleaflicker']])
  const sport=select('previewSport',[['baseball','Baseball'],['hockey','Hockey']])
  const first=select('previewYear',Array.from({length:12},(_,i)=>[year-i,year-i]))
  first.value=String(year-5)
  const years=field('First season to check',first)
  const input=node('input','')
  input.id='previewLookup'
  input.autocomplete='off'
  input.autocapitalize='none'
  input.spellcheck=false
  input.required=true
  const locator=field('',input)
  const submit=node('button','primary','Preview league')
  submit.type='submit'
  const form=node('form','',box('previewFields',field('Sport',sport),field('Platform',provider),years),locator,submit)
  const output=box('')
  output.setAttribute('role','status')
  host.append(node('h3','','Baseball & hockey'),
    sub('Check public league details. These platforms still need an ownership check before new seasons can count toward your career.'),form,output)
  let request
  function clear(){
    request?.abort()
    request=null
    submit.disabled=false
    output.replaceChildren()
  }
  function changeProvider(){
    clear()
    const fan=provider.value==='fantrax'
    years.hidden=fan
    input.value=''
    input.maxLength=fan?2048:254
    locator.querySelector('label').textContent=fan?'Public Fantrax league link or ID':'Your Fleaflicker user ID or email'
    submit.textContent=fan?'Preview league':'Find leagues'
  }
  provider.onchange=changeProvider
  first.onchange=sport.onchange=input.oninput=clear
  changeProvider()
  const problem=text=>output.replaceChildren(p('alert',text))
  form.onsubmit=async e=>{
    e.preventDefault()
    if(request)return
    const platform=provider.value,fan=platform==='fantrax'
    const body={action:'lookup',sport:sport.value}
    if(fan){
      body.league=fantraxID(input.value)
      if(!body.league)return problem('Paste a public HTTPS link from fantrax.com or a league ID with 12–24 letters and numbers.')
    }else{
      body.locator=input.value.trim()
      if(!/^[1-9][0-9]{0,14}$/.test(body.locator)&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.locator))
        return problem('Enter your numeric Fleaflicker user ID or email address.')
      body.earliest_season=Number(first.value)
    }
    const lookup=request=new AbortController()
    submit.disabled=true
    output.replaceChildren(sub('Checking public leagues…'))
    try{
      const data=await read(body,lookup.signal,platform)
      if(lookup.signal.aborted)return
      const result=publicResult(data,body,year)
      if(!result)return problem('We couldn’t confirm this preview. Check the sport and account or try again later.')
      const label=result.confirmed?sportName(body.sport):'Sport unconfirmed'
      output.replaceChildren(p('kicker','Preview only'),node('h4','',result.title),
        sub([result.year,label,result.count].join(' · ')))
      if(result.names.length){
        if(!fan&&result.names.length<data.league_count)output.append(sub('Some of your leagues'))
        output.append(node('ul','',...result.names.map(n=>node('li','',n))))
      }
    }catch(err){
      if(lookup.signal.aborted)return
      if(err.status===429)problem('Please wait a few minutes before checking again.')
      else if([400,404].includes(err.status))problem(fan?'No public league returned. Check the Fantrax link and sport.':
        'No matching leagues returned. Check your Fleaflicker ID, sport and first season.')
      else problem('The preview is unavailable right now. Try again shortly.')
    }finally{
      if(!lookup.signal.aborted){submit.disabled=false;request=null}
    }
  }
  return ()=>{clear();host.replaceChildren()}
}
