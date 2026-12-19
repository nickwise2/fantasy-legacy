import {connections} from './connect.js?v=seasonindex1'
import {routeCampaigns} from '../assets/channels.js'
import {sampleBook} from './sample.js'
import {GoTrueClient} from './auth.js'
import {book} from './records.js?v=sports1'
import {render,clearProfile} from './views.js?v=seasonindex1'
import {archiveFields,ownedSeasons,privateBook,showRecovered} from './recovered.js?v=recovery2'

import {readChallenge} from './challenge.js'
import {sharing,welcome,followInvite,clearJoin} from './sharing.js'

const origin='https://mxpsrrqazusaiqmskstm.supabase.co'
// Client publishable key only. Row policies and career-honors use the signed-in owner.
const apikey='sb_publishable_p0gXOi_1QCujEmFeVMoBvQ_Xpipaw3Y'
const $=id=>document.getElementById(id)
let client, managerID, model, request, view
const lookups=new Map()
let recovered=[], personal
const defaults=()=>({page:'career',sport:'',league:'',year:''})
const entry=new URL(location.href)
const confirmedLink=entry.searchParams.has('code')||entry.hash.includes('access_token=')
const badLink=entry.searchParams.has('error')||entry.hash.includes('error=')
let clearSharing
let invitation=confirmedLink||badLink||entry.searchParams.has('token_hash')?null:readChallenge(entry.hash)
function dismiss(){
  if(invitation)history.replaceState(null,'',entry.pathname)
  invitation=null
  clearJoin()
  welcome(null)
}
if(!invitation&&(confirmedLink||badLink||entry.hash||entry.searchParams.has('token_hash'))){
  // Confirmation never starts a session from the URL. Discard response data immediately.
  history.replaceState(null,'',entry.pathname)
  entry.search='';entry.hash=''
}
routeCampaigns(entry,document.querySelectorAll('a[href]'))
let creating=false,resendAfter=0
const redirect='https://fantasylockerapp.com/locker/'
function mode(create){
  creating=create
  $('verb').textContent=create?'Start':'Open'
  $('authLabel').textContent=create?'Free manager profile':'Manager sign in'
  $('intro').textContent=create?'Confirm your email, then connect Sleeper. No download needed.':'Use the same account here and in the iPhone app.'
  $('signup').setAttribute('aria-pressed',String(create))
  $('signin').setAttribute('aria-pressed',String(!create))
  $('password').autocomplete=create?'new-password':'current-password'
  $('password').minLength=create?8:1
  $('password').value=''
  hidePassword()
  $('submit').firstChild.textContent=create?'Create free account ':'Sign in '
  $('consent').hidden=!create
  $('confirmNotice').hidden=$('resend').hidden=true
  loginError('')
}
function busy(value){
  for(const id of ['signup','signin','resend','submit','email','password','reveal'])$(id).disabled=value
}
function inform(text){
  $('confirmNotice').textContent=text
  $('confirmNotice').hidden=false
}
function confirmEmail(){
  resendAfter=Date.now()+60000
  mode(false)
  inform(invitation?'Check your inbox. Confirm your email, then sign in on this tab or reopen the invitation link.':'Check your inbox. Open the latest confirmation email, then sign in here. Already have an account? Use your existing password.')
  $('resend').hidden=false
}
$('signup').onclick=()=>mode(true)
$('signin').onclick=()=>mode(false)
$('resend').onclick=async()=>{
  if(!$('email').reportValidity()||client)return
  if(Date.now()<resendAfter)return loginError('Wait a minute before requesting another email.')
  let auth
  try{
    busy(true)
    loginError('')
    auth=client=makeClient()
    const {error}=await auth.resend({type:'signup',email:$('email').value.trim(),options:{emailRedirectTo:redirect}})
    if(auth!==client)return
    if(error)throw error
    confirmEmail()
  }catch(e){
    if(auth===client)loginError(e?.status===429?signInProblem(e):'We couldn’t resend the email. Please try again later.')
  }finally{
    if(client===auth){client=null;busy(false);auth?.stopAutoRefresh().catch(()=>{})}
  }
}
function screen(id) {
  for(const key of ['entry','dashboard','failure','wait'])$(key).hidden=key!==id
  $('tools').hidden=id==='entry'
  $('help').hidden=id!=='entry'
  $('refresh').disabled=id==='wait'
  $('status').textContent=id==='wait'?'Opening your Locker…':''
}
function loginError(message){
  $('loginError').textContent=message
  $('loginError').hidden=!message
}
function hidePassword(){
  $('password').type='password'
  $('reveal').setAttribute('aria-pressed','false')
  $('reveal').textContent='Show'
}
function cancelLookup(){
  for(const controller of lookups.values())controller.abort()
  lookups.clear()
}
function dispose(){
  clearSharing?.()
  clearSharing=null
  clearJoin()
  cancelLookup()
  request?.abort()
  request=null
  model?.closeConnection?.()
  if(model?.photo)URL.revokeObjectURL(model.photo)
  model=null
  recovered=[]
  personal=null
  $('planInfo').hidden=true
  $('plan').setAttribute('aria-expanded','false')
  $('plan').textContent='Checking plan…'
  $('plan').disabled=true
  $('plan').removeAttribute('data-tier')
  $('planTitle').textContent=''
  $('planSummary').textContent=''
  clearProfile()
}
function leave(message='',revoke=true){
  if(managerID)dismiss()
  const previous=client
  client=null
  managerID=null
  view=defaults()
  dispose()
  $('login').reset()
  hidePassword()
  screen('entry')
  busy(false)
  mode(false)
  loginError(message)
  if(previous){
    previous.stopAutoRefresh().catch(()=>{})
    if(revoke)previous.signOut({scope:'local'}).catch(()=>{})
  }
}
function makeClient(){
  return new GoTrueClient({
    url:origin+'/auth/v1',headers:{apikey},persistSession:false,
    flowType:'pkce',detectSessionInUrl:false,autoRefreshToken:true,
    fetch:(url,init={})=>fetch(url,{...init,cache:'no-store',credentials:'omit',
      redirect:'error',signal:init.signal||AbortSignal.timeout(20000)})
  })
}
function signInProblem(e){
  if(e?.status===429)return 'Too many attempts. Please wait a few minutes before trying again.'
  if(e?.code==='email_not_confirmed')return 'Confirm your email, then sign in with your FantasyLocker password.'
  if(e?.code==='invalid_credentials'||e?.status===400)return 'Check your FantasyLocker email and password. Your Sleeper username won’t work here.'
  return 'We couldn’t reach sign-in. Check your connection and try again.'
}
async function login(event){
  event.preventDefault()
  if($('submit').disabled||client)return
  loginError('')
  hidePassword()
  busy(true)
  $('confirmNotice').hidden=true
  $('submit').firstChild.textContent=creating?'Creating account… ':'Signing in… '
  let auth
  try{
    auth=client=makeClient()
    const credentials={email:$('email').value.trim(),password:$('password').value}
    const {data,error}=creating
      ?await auth.signUp({...credentials,options:{emailRedirectTo:redirect}})
      :await auth.signInWithPassword(credentials)
    if(client!==auth)return
    if(error)throw error
    if(creating&&!data?.session){
      client=null
      auth.stopAutoRefresh().catch(()=>{})
      busy(false)
      confirmEmail()
      return
    }
    if(!data?.session?.user?.id)throw Error('Session missing')
    managerID=data.session.user.id
    $('login').reset()
    view=defaults()
    if(entry.searchParams.get('tool')==='playoffs'){view.page='playoffs';view.race={mode:'swap',league:false}}
    auth.onAuthStateChange(event=>{
      if(event==='SIGNED_OUT'&&client===auth)queueMicrotask(()=>{
        if(client===auth)leave('Your session ended. Please sign in again.',false)
      })
    })
    await load()
  }catch(e){
    if(client!==auth)return
    const email=$('email').value
    const signup=creating
    leave('',false)
    mode(signup)
    loginError(!signup||e?.status===429?signInProblem(e):e?.code==='weak_password'?'Choose a stronger password of at least 8 characters.':'We couldn’t create your Locker. Check the email and password or sign in if you already have an account.')
    if(e?.code==='email_not_confirmed')$('resend').hidden=false
    $('email').value=email
    $('password').focus()
  }
}
$('plan').onclick=()=>{
  $('planInfo').hidden=!$('planInfo').hidden
  $('plan').setAttribute('aria-expanded',String(!$('planInfo').hidden))
}
$('checkPlan').onclick=()=>load()
// The badge is informational. Each tool authorizes its own data on the server.
function showPlan(response){
  const {plan,test}=response||{}
  const paid=plan==='founder'||plan==='pro'
  const free=plan==='free'
  const title=(plan==='founder'?'Founding Member':paid?'Pro':free?'Free':'Plan unavailable')+(test&&paid?' · Test':'')
  $('plan').textContent=title+(free?' · Explore Pro':'')
  $('plan').dataset.tier=paid?'pro':free?'free':'unknown'
  $('plan').disabled=false
  $('planTitle').textContent=title
  $('planSummary').textContent=paid?(test?'You have test access to Pro features on this account.':'Your Pro features are available in this browser.') :
    free?'You can view your own history, playoff odds, scenarios, schedule swaps and current standings. To upgrade, open Profile → Your plan on iPhone.':
      'We couldn’t verify your membership. Refresh to try again. Your personal history is still available.'
  $('restoreHelp').hidden=paid
  $('planApp').hidden=!free
}
async function load(notice){
  if(!client||!managerID)return
  const auth=client, owner=managerID
  dispose()
  const control=request=new AbortController()
  const timeout=setTimeout(()=>control.abort(),45000)
  screen('wait')
  const current=()=>request===control&&auth===client&&owner===managerID
  try{
    const {data:{session}}=await auth.getSession()
    if(!current())return
    if(!session||session.user.id!==owner)return leave('Please sign in again.',false)
    const headers={apikey,Authorization:'Bearer '+session.access_token}
    const read=async(path,options={})=>{
      const r=await fetch(origin+path,{headers,signal:control.signal,credentials:'omit',redirect:'error',cache:'no-store',...options})
      if(!r.ok)throw Object.assign(Error('Unable to load'),{status:r.status})
      return r
    }
    const rows=async(table,columns,key,options)=>{
      const q=new URLSearchParams({select:columns,[key]:'eq.'+owner})
      return (await read('/rest/v1/'+table+'?'+q,options)).json()
    }
    const seasonFields='id,season,provider,sport,external_league_id,season_complete,points_for,points_against'
    const categories='career_record_format_evidence(evidence_version,format_subtype,category_wins,category_losses,category_ties,opponent_wins,opponent_losses,opponent_ties)'
    const [profiles,honors,extra]=await Promise.all([
      rows('profiles','id,username,display_name,avatar_path','id'),
      read('/functions/v1/career-honors',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()),
      rows('career_records',seasonFields+',scoring_format,'+categories,'profile_id')
        .catch(e=>e.status===400?rows('career_records',seasonFields,'profile_id'):null).catch(()=>null)
    ])
    if(!current())return
    if(profiles.length!==1||profiles[0].id!==owner||!profiles[0].username)throw Error('No profile')
    const profile=profiles[0]
    const loaded={data:book(honors,extra||[]),profile,paError:!extra,photo:null}
    loaded.checkInvite=async(row,kind)=>{
      const {data:{session}}=await auth.getSession()
      if(!current()||session?.user?.id!==owner)throw Error('Inactive')
      const res=await read('/functions/v1/locker-league',{
        method:'POST',headers:{apikey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
        body:JSON.stringify({action:'invitation',kind,record_id:row.id}),
        signal:AbortSignal.any([control.signal,AbortSignal.timeout(20000)])
      })
      const status=await res.json()
      if(!current()||status.eligible!==true)throw Error('Unable to confirm team')
      return status
    }
    // One optional, owner-scoped read per refresh. Do not block Career or the league tools.
    loaded.indices=read('/functions/v1/my-locker-v2',{method:'POST',headers:{...headers,'Content-Type':'application/json'},
        body:JSON.stringify({sport_index:true}),signal:AbortSignal.any([control.signal,AbortSignal.timeout(20000)])})
        .then(r=>r.json()).catch(error=>{
          if(error.status===401&&current()&&model===loaded)leave('Please sign in again.',false)
          return null
        })
    loaded.reviewIndex=(action,username)=>{
      if(current()&&model===loaded)loaded.closeConnection?.review(action,username)
    }
    model=loaded
    if(!loaded.data.seasons.length)view=defaults()
    screen('dashboard')
    paint()
    if(typeof notice==='string'){
      const note=document.createElement('p')
      note.className='success';note.setAttribute('role','status');note.textContent=notice
      $('notice').prepend(note)
    }
    loaded.closeConnection=connections({
      empty:!loaded.data.seasons.length,
      refresh:message=>{if(current()){view=defaults();load(message)}},
      async read(body,signal,preview){
        if(preview!==undefined&&(!['fantrax','fleaflicker'].includes(preview)||body?.action!=='lookup'))throw Error('Preview only')
        const {data:{session}}=await auth.getSession()
        if(!current()||session?.user?.id!==owner){
          if(current())leave('Please sign in again.',false)
          throw Error('Inactive')
        }
        const path=body?'/functions/v1/import-'+(preview??'sleeper')+'-v2':'/rest/v1/platform_accounts?'+new URLSearchParams({
          select:'id,external_username,ownership_status',profile_id:'eq.'+owner,provider:'eq.sleeper',
          ownership_status:'eq.verified',disconnected_at:'is.null'})
        const response=await fetch(origin+path,{
          cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(60000)]),
          headers:{apikey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
          ...(body?{method:'POST',body:JSON.stringify(body)}:{})
        })
        if(response.status===401&&current())leave('Please sign in again.',false)
        const data=await response.json()
        if(!response.ok)throw Object.assign(Error('Connection failed'),{status:response.status,data})
        return data
      }
    })
    if(invitation)followInvite(invitation,loaded,()=>current()&&!!invitation,row=>{
      view={...defaults(),league:row.league_key}
      dismiss()
      paint()
      if(!$('share').hidden)$('share').open=true
      $('stats').scrollIntoView({block:'start'})
    },dismiss)
    $('handle').focus({preventScroll:true})
    read('/functions/v1/locker-league',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{"action":"membership"}',
      signal:AbortSignal.any([control.signal,AbortSignal.timeout(30000)])})
      .then(r=>r.json()).then(d=>{if(current()&&model===loaded)showPlan(d)})
      .catch(e=>{
        if(!current()||model!==loaded)return
        if(e?.status===401)return leave('Please sign in again.',false)
        showPlan(null)
      })
    // Optional and isolated from the record book, sharing and invitation model.
    rows('personal_season_archive',archiveFields,'profile_id',{
      signal:AbortSignal.any([control.signal,AbortSignal.timeout(15000)])
    }).then(data=>{
      if(!current()||model!==loaded)return
      const rows=ownedSeasons(data,owner)
      const display=privateBook(loaded.data,rows,extra)
      recovered=rows
      personal=display
      if(display===loaded.data)showRecovered(recovered,view,$('content'),display)
      else if(!['playoffs','intel'].includes(view.page))paint()
    }).catch(()=>{}) // Older deployments may not have the archive yet.
    const path=profile.avatar_path
    if(path?.startsWith(owner+'/')&&/^[a-f0-9-]+\/[a-f0-9-]+\.jpg$/i.test(path)){
      read('/storage/v1/object/authenticated/profile-photos/'+path).then(r=>r.blob()).then(blob=>{
        if(!current()||model!==loaded||blob.type!=='image/jpeg'||blob.size>1048576)return
        const img=new Image()
        img.alt=''
        img.onload=()=>{if(current()&&model===loaded)$('avatar').replaceChildren(img)}
        img.src=loaded.photo=URL.createObjectURL(blob)
      }).catch(()=>{})
    }
  }catch(e){
    if(!current())return
    if(e?.status===401)return leave('Please sign in again.',false)
    dispose()
    screen('failure')
    $('errorText').textContent='Your history couldn’t load. Check your connection and try again.'
  }finally{clearTimeout(timeout)}
}
// Move the selected section ahead of repeat totals on phones, in reading order.
const compact=matchMedia('(max-width: 720px)')
function placeSection(){
  const first=compact.matches && ['champions','records','seasons'].includes(view?.page)
  const content=$('content')
  if(first && content.nextElementSibling!==$('stats'))$('stats').before(content)
  if(!first && content.previousElementSibling!==$('socialTools'))$('socialTools').after(content)
}
compact.addEventListener('change',placeSection)
$('backToTabs').onclick=()=>{
  $('sections').querySelector('[aria-current]')?.focus({preventScroll:true})
  $('sections').scrollIntoView({block:'start'})
}

// League tables appear asynchronously and can start inside closed details.
const tables=$('content')
function fitTables(){
  const widths=Array.from(tables.querySelectorAll('.tableScroll'),frame=>
    [frame,frame.clientWidth>0 && frame.scrollWidth>frame.clientWidth+1])
  for(const [frame,wide] of widths)frame.classList.toggle('hasColumns',wide)
}
let measure=0
function queueFit(){
  if(!measure)measure=requestAnimationFrame(()=>{measure=0;fitTables()})
}
new MutationObserver(queueFit).observe(tables,{childList:true,subtree:true})
tables.addEventListener('toggle',queueFit,true)
window.addEventListener('resize',queueFit)
document.fonts.ready.then(queueFit)

function paint(){
  clearSharing?.()
  cancelLookup()
  const snapshot=model, auth=client, owner=managerID
  const active=()=>snapshot===model && client===auth && owner===managerID
  render(model,view,async (body,endpoint="playoff-race")=>{
    if(!active()||snapshot.sample)return
    // The optional Cup menu check must never interrupt the selected tool.
    const channel=endpoint==='playoff-race'&&body.cup_eligibility===true?'eligibility':'tool'
    lookups.get(channel)?.abort()
    const control=new AbortController()
    lookups.set(channel,control)
    const timeout=setTimeout(()=>control.abort(),45000)
    const latest=()=>active()&&lookups.get(channel)===control
    try{
      const {data:{session}}=await auth.getSession()
      if(!latest())return
      if(!session||session.user.id!==owner)return leave('Please sign in again.',false)
      const response=await fetch(origin+'/functions/v1/'+endpoint,{
        method:'POST',cache:'no-store',redirect:'error',credentials:'omit',signal:control.signal,
        headers:{apikey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
        body:JSON.stringify(body)
      })
      if(!latest())return
      if(response.status===401)return leave('Please sign in again.',false)
      const payload=await response.json()
      if(!latest())return
      if(!response.ok){
        const msg=[400,403,404,503].includes(response.status)&&typeof payload?.error==='string'
          ? payload.error.slice(0,240):'Couldn’t load this league. Please try again.'
        throw Object.assign(Error(msg),{display:true,status:response.status})
      }
      return payload
    }catch(error){
      if(!latest())return
      throw error
    }finally{
      clearTimeout(timeout)
      if(latest())lookups.delete(channel)
    }
  },personal)
  showRecovered(recovered,view,$('content'),personal)
  placeSection()
  clearSharing=sharing(model,view)
}
function change(evt){
  if(!model)return
  if(evt.target===$('reset'))view={...defaults(),page:view.page}
  else if(evt.target===$('sport')){view.sport=$('sport').value;view.league='';view.year=''}
  else if(evt.target===$('league')){view.league=$('league').value;view.year=''}
  else if(evt.target===$('year'))view.year=$('year').value
  else if(evt.target.closest('button[data-year]')){
    view.year=evt.target.closest('button[data-year]').dataset.year
    $('year').focus()
  }
  else{
    const b=evt.target.closest('button[data-page],button[data-go]')
    if(!b)return
    if(model.sample&&['playoffs','intel'].includes(b.dataset.page||b.dataset.go))return
    view.page=b.dataset.page||b.dataset.go
    if(b.dataset.go){
      const target=document.querySelector('[data-page="'+view.page+'"]')
      target.focus({preventScroll:true})
      if(!compact.matches)target.scrollIntoView({block:'start'})
    }
  }
  if(['sport','league','year'].includes(evt.target.id)||evt.target.closest('button[data-year]')){delete view.race;delete view.intel}
  paint()
  if(compact.matches && evt.target.closest('button[data-page],button[data-go]')){
    $('sections').scrollIntoView({block:'start'})
  }
}
$('out').onclick=()=>{
  if(model?.closeConnection?.hasProof()&&!confirm('Restore your original Sleeper username before signing out. Sign out now?'))return
  leave()
  $('email').focus()
}
$('refresh').onclick=$('retry').onclick=load
$('year').onchange=$('sport').onchange=$('league').onchange=change
$('dashboard').onclick=e=>{
  if(e.target.closest('button'))change(e)
}
$('reveal').onclick=()=>{
  if($('password').type==='text')return hidePassword()
  $('password').type='text';$('reveal').textContent='Hide';$('reveal').setAttribute('aria-pressed','true')
}
$('login').addEventListener('submit',login)
window.addEventListener('pagehide',()=>leave('',false))
if(window.top===window.self && (location.origin==='https://fantasylockerapp.com'||['127.0.0.1','localhost'].includes(location.hostname))){
  busy(false)
  welcome(invitation)
  mode(entry.searchParams.get('start')==='1')
  if(badLink){
    loginError('This link may have expired. Try signing in, or enter your email and request a new confirmation.')
    $('resend').hidden=false
  }else if(confirmedLink)inform('Email link opened. Sign in to continue.')
  if(entry.searchParams.get('sample')==='1'){
    model={sample:true,data:sampleBook(),profile:{username:'FourthAndGold',display_name:'Sample manager'}}
    view={...defaults(),sport:entry.searchParams.get('sport')||''}
    screen('dashboard')
    for(const key of ['accountActions','plan','refresh'])$(key).hidden=true
    for(const page of ['playoffs','intel'])document.querySelector('[data-page="'+page+'"]').hidden=true
    $('out').textContent='Sign in'
    $('out').onclick=()=>{
      const signIn=new URL($('demoBar').querySelector('a').href)
      signIn.searchParams.delete('start')
      location.assign(signIn.href)
    }
    $('demoBar').hidden=false
    paint()
  }
}else loginError('Open FantasyLocker directly in a secure browser window to sign in.')

$('copySummary').onclick=async()=>{
  const current=model,text=$('shareText').textContent
  if(!current||current.sample||!text)return
  const valid=()=>model===current&&$('shareText').textContent===text
  try{
    await navigator.clipboard.writeText(text)
    if(valid())$('copyResult').textContent='Copied ✓'
  }catch{
    if(valid())$('copyResult').textContent='Select the text above to copy it.'
  }
}
