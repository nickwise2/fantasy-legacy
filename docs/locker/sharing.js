import {challenges,canInvite,challengeURL,matchChallenge} from './challenge.js'
import {cardStats,loadArt,paintCard} from './card.js'
import {scope,sportName} from './records.js?v=career2'
const $=id=>document.getElementById(id)

export function challengeResult(v,mode){
  const d=cardStats(v,'',true)
  const noun=(n,word)=>n+' '+word+(Number(n)===1?'':'s')
  if(mode==='streak')return d.streak?'My best single-season streak here was '+noun(d.streak,'win')+'.':''
  if(mode==='rings')return d.titles==='—'?'':'I have '+noun(d.titles,'title')+' here across '+d.coverage+'.'
  if(!v.played.length)return ''
  const record=mode==='wins'?noun(v.totals.wins,'win'):d.record+' (W–L–T)'
  return 'My record here is '+record+' across '+noun(v.played.length,'recorded season')+'.'
}

function pngBlob(canvas){
  // Some browsers defer an idle canvas export after a download. Never reuse an older card.
  return new Promise((resolve,reject)=>{
    let done=false
    const fallback=()=>{
      if(done)return
      done=true
      try{
        const raw=atob(canvas.toDataURL('image/png').split(',')[1])
        const bytes=new Uint8Array(raw.length)
        for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
        resolve(new Blob([bytes],{type:'image/png'}))
      }catch(error){reject(error)}
    }
    const timer=setTimeout(fallback,1100)
    canvas.toBlob(blob=>{
      clearTimeout(timer)
      if(!blob)return fallback()
      done=true
      resolve(blob)
    },'image/png')
  })
}

export function welcome(token){
  $('inviteWelcome').hidden=!token
  if(!token)return
  const [title,question]=challenges[token.mode]
  $('inviteTitle').textContent=title
  $('invitePrompt').textContent=question
}

export async function followInvite(token,model,active,open,dismiss){
  const panel=$('inviteMatch')
  const [title,question]=challenges[token.mode]
  $('joinTitle').textContent=title
  $('joinStatus').textContent='Checking your own league history…'
  $('joinOpen').hidden=true
  $('joinDismiss').onclick=dismiss
  panel.hidden=false
  try{
    const row=await matchChallenge(token,model.data.seasons)
    if(!active())return
    if(row)await model.checkInvite(row,'rival')
    if(!active())return
    const button=$('joinOpen')
    if(row){
      $('joinStatus').textContent=row.league_name+' · '+row.year+'. '+question+' Your card includes the linked seasons in this league.'
      button.textContent='See my league record'
      button.onclick=()=>open(row)
    }else{
      $('joinStatus').textContent='This season isn’t in your history yet. Verify your own Sleeper account or refresh after import. You can also reopen the original link.'
      button.textContent='Connect Sleeper'
      button.onclick=()=>$('connections').click()
    }
    button.hidden=false
  }catch{
    if(active())$('joinStatus').textContent='We couldn’t confirm your team in this season. Check your Sleeper connection and refresh to try again.'
  }
}
export function clearJoin(){
  $('inviteMatch').hidden=$('joinOpen').hidden=true
  $('joinOpen').onclick=$('joinDismiss').onclick=null
  $('joinStatus').textContent=$('joinTitle').textContent=''
}
export function sharing(model,state){
  const share=$('share'), invites=$('invites'), canvas=$('card')
  const visible=state.page==='career'&&!model.sample
  const v=visible?scope(model.data,state.sport,state.league,state.year):null
  const rows=(v?.rows||[]).filter(canInvite).sort((a,b)=>b.year-a.year||a.league_name.localeCompare(b.league_name))
  $('socialTools').hidden=share.hidden&&!rows.length
  invites.hidden=!rows.length
  if(!visible)return
  if(v&&!share.hidden){
    const streak=challengeResult(v,'streak')
    if(streak)$('shareText').textContent=$('shareText').textContent.replace(' — FantasyLocker',' · '+streak.replace(' here','')+' — FantasyLocker')
  }
  let version=0, file=null, job=0, disposed=false
  const feedback=$('copyResult')
  async function draw(){
    const run=++version
    file=null
    $('saveCard').disabled=$('shareCard').hidden=true
    feedback.textContent=''
    canvas.width=1080
    canvas.setAttribute('aria-label','Preparing your career card')
    if(disposed||!share.open||share.hidden)return
    try{
      const art=await loadArt()
      if(disposed||version!==run)return
      paintCard(canvas,art,cardStats(v,state.year,!!state.league),$('withName').checked?'@'+model.profile.username:'')
      const png=await pngBlob(canvas)
      if(disposed||version!==run)return
      if(!png)throw Error('Image unavailable')
      file=new File([png],'FantasyLocker-record.png',{type:'image/png'})
      $('saveCard').disabled=false
      $('shareCard').hidden=!(navigator.share&&navigator.canShare?.({files:[file]}))
    }catch{
      if(!disposed&&version===run)feedback.textContent='Image unavailable. Copy the summary instead.'
    }
  }
  share.ontoggle=$('withName').onchange=draw
  $('saveCard').onclick=()=>{
    if(!file||disposed)return
    const link=document.createElement('a')
    link.download=file.name
    link.href=URL.createObjectURL(file)
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  $('shareCard').onclick=async()=>{
    if(!file||disposed)return
    const run=version
    try{await navigator.share({files:[file]})}catch(e){
      if(run===version&&!disposed&&e.name!=='AbortError')feedback.textContent='Save the image to share it manually.'
    }
  }
  const pick=$('inviteSeason'), result=$('inviteResult')
  pick.replaceChildren(...rows.map((r,i)=>new Option(r.league_name+' · '+r.year+' · '+sportName(r.sport),String(i))))
  function reset(close=true){
    job++
    $('includeStat').checked=false
    $('includeStat').onchange=null
    result.textContent=$('inviteCaption').textContent=$('inviteURL').value=''
    $('invitePreview').hidden=true
    if(close)$('commTools').hidden=true
    for(const id of ['rival','commissioner','leagueInvite'])$(id).disabled=false
  }
  pick.onchange=()=>reset()
  $('prompt').onchange=()=>reset(false)
  async function create(kind){
    reset(kind!=='league')
    const turn=job,row=rows[pick.value]
    if(!row||disposed)return
    const current=()=>turn===job&&!disposed
    for(const id of ['rival','commissioner','leagueInvite'])$(id).disabled=true
    result.textContent=kind==='rival'?'Checking your team…':'Checking commissioner access…'
    try{
      const status=await model.checkInvite(row,kind)
      if(!current())return
      if(kind!=='rival'&&status.commissioner!==true)throw Object.assign(Error(),{status:403})
      result.textContent=''
      if(kind==='check'){
        $('commTools').hidden=false
        $('prompt').focus()
        return
      }
      const mode=kind==='rival'?'rival':$('prompt').value
      const url=await challengeURL(row,mode)
      if(!current())return
      const stat=challengeResult(scope(model.data,'',row.league_key),mode)
      $('includeWrap').hidden=!stat
      const caption=()=>{
        result.textContent=''
        const lead=$('includeStat').checked?stat+' ':''
        $('inviteCaption').textContent=lead+challenges[mode][1]+' Open FantasyLocker in your browser, verify Sleeper and reply with your own card. No download needed.'
      }
      $('includeStat').onchange=caption
      caption()
      $('inviteURL').value=url
      $('invitePreview').hidden=false
      $('sendInvite').hidden=!navigator.share
    }catch(e){
      if(!current())return
      $('commTools').hidden=true
      result.textContent=e.status===403
        ?kind==='rival'?'Verify your own Sleeper account for this season first.':'Only the verified Sleeper commissioner for this season can start a league challenge.'
        :'We couldn’t verify access. Check your Sleeper connection and try again.'
    }finally{
      if(current())for(const id of ['rival','commissioner','leagueInvite'])$(id).disabled=false
    }
  }
  $('rival').onclick=()=>create('rival')
  $('commissioner').onclick=()=>create('check')
  $('leagueInvite').onclick=()=>create('league')
  const copy=async mode=>{
    const turn=job,url=$('inviteURL').value,text=$('inviteCaption').textContent
    if(!url||disposed)return
    try{
      if(mode==='send')await navigator.share({text,url})
      else await navigator.clipboard.writeText(mode==='link'?url:text+'\n'+url)
      if(!disposed&&turn===job&&mode!=='send')result.textContent=mode==='link'?'Link copied ✓':'Invite copied ✓'
    }catch(e){
      if(disposed||turn!==job||e.name==='AbortError')return
      $('inviteURL').select()
      result.textContent='Select the link to copy it manually.'
    }
  }
  $('copyInvite').onclick=()=>copy('both')
  $('copyLink').onclick=()=>copy('link')
  $('sendInvite').onclick=()=>copy('send')
  return ()=>{
    disposed=true
    version++
    reset()
    file=null
    share.ontoggle=$('withName').onchange=pick.onchange=$('prompt').onchange=null
    share.open=invites.open=$('withName').checked=false
    $('prompt').selectedIndex=0
    $('socialTools').hidden=invites.hidden=$('shareCard').hidden=$('saveCard').disabled=true
    canvas.width=1080
    canvas.setAttribute('aria-label','Your career card')
    pick.replaceChildren()
    for(const id of ['saveCard','shareCard','rival','commissioner','leagueInvite','copyInvite','copyLink','sendInvite'])$(id).onclick=null
  }
}
