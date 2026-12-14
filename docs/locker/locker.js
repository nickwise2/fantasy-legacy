import {GoTrueClient} from './auth.js'
import {book} from './records.js?v=league1'
import {render,clearProfile} from './views.js?v=league1'

const origin='https://mxpsrrqazusaiqmskstm.supabase.co'
// Client publishable key only. Row policies and career-honors use the signed-in owner.
const apikey='sb_publishable_p0gXOi_1QCujEmFeVMoBvQ_Xpipaw3Y'
const $=id=>document.getElementById(id)
let client, managerID, model, request, view, lookup
const defaults=()=>({page:'career',sport:'',league:''})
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
  lookup?.abort()
  lookup=null
}
function dispose(){
  cancelLookup()
  request?.abort()
  request=null
  if(model?.photo)URL.revokeObjectURL(model.photo)
  model=null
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
  const previous=client
  client=null
  managerID=null
  view=defaults()
  dispose()
  $('login').reset()
  hidePassword()
  screen('entry')
  loginError(message)
  $('submit').disabled=false
  $('submit').firstChild.textContent='Sign in '
  if(previous){
    previous.stopAutoRefresh().catch(()=>{})
    if(revoke)previous.signOut({scope:'local'}).catch(()=>{})
  }
}
function makeClient(){
  return new GoTrueClient({
    url:origin+'/auth/v1',headers:{apikey},persistSession:false,
    detectSessionInUrl:false,autoRefreshToken:true,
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
  $('submit').disabled=true
  $('submit').firstChild.textContent='Signing in… '
  let auth
  try{
    auth=client=makeClient()
    const {data,error}=await auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value})
    if(client!==auth)return
    if(error||!data.session?.user?.id)throw error
    managerID=data.session.user.id
    $('login').reset()
    view=defaults()
    auth.onAuthStateChange(event=>{
      if(event==='SIGNED_OUT'&&client===auth)queueMicrotask(()=>{
        if(client===auth)leave('Your session ended. Please sign in again.',false)
      })
    })
    await load()
  }catch(e){
    if(client!==auth)return
    const email=$('email').value
    leave(signInProblem(e),false)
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
async function load(){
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
    const rows=async(table,columns,key)=>{
      const q=new URLSearchParams({select:columns,[key]:'eq.'+owner})
      return (await read('/rest/v1/'+table+'?'+q)).json()
    }
    const [profiles,honors,extra]=await Promise.all([
      rows('profiles','id,username,display_name,avatar_path','id'),
      read('/functions/v1/career-honors',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()),
      rows('career_records','id,season,provider,sport,external_league_id,season_complete,points_for,points_against','profile_id').catch(()=>null)
    ])
    if(!current())return
    if(profiles.length!==1||profiles[0].id!==owner||!profiles[0].username)throw Error('No profile')
    const profile=profiles[0]
    const loaded={data:book(honors,extra||[]),profile,paError:!extra,photo:null}
    model=loaded
    screen('dashboard')
    paint()
    $('handle').focus({preventScroll:true})
    read('/functions/v1/locker-league',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{"action":"membership"}',
      signal:AbortSignal.any([control.signal,AbortSignal.timeout(30000)])})
      .then(r=>r.json()).then(d=>{if(current()&&model===loaded)showPlan(d)})
      .catch(e=>{
        if(!current()||model!==loaded)return
        if(e?.status===401)return leave('Please sign in again.',false)
        showPlan(null)
      })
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
function paint(){
  cancelLookup()
  const snapshot=model, auth=client, owner=managerID
  const active=()=>snapshot===model && client===auth && owner===managerID
  render(model,view,async (body,endpoint="playoff-race")=>{
    if(!active())return
    cancelLookup()
    const control=lookup=new AbortController()
    const timeout=setTimeout(()=>control.abort(),45000)
    const latest=()=>active()&&lookup===control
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
      if(latest())lookup=null
    }
  })
}
function change(evt){
  if(!model)return
  if(evt.target===$('reset'))view={...defaults(),page:view.page}
  else if(evt.target===$('sport')){view.sport=$('sport').value;view.league=''}
  else if(evt.target===$('league'))view.league=$('league').value
  else{
    const b=evt.target.closest('button[data-page],button[data-go]')
    if(!b)return
    view.page=b.dataset.page||b.dataset.go
    if(b.dataset.go){
      const target=document.querySelector('[data-page="'+view.page+'"]')
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'start'})
    }
  }
  if(evt.target===$('sport')||evt.target===$('league'))delete view.race
  paint()
}
$('out').onclick=()=>{leave();$('email').focus()}
$('refresh').onclick=$('retry').onclick=load
$('sport').onchange=$('league').onchange=change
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
  $('submit').disabled=false
}else loginError('Open FantasyLocker directly in a secure browser window to sign in.')
