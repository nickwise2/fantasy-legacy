import {sportsPreview} from './sports.js'
import {node,box,sub} from './components.js'

const $=id=>document.getElementById(id)
const method='username_v1'
export function sleeperUsername(value){
  const name=typeof value==='string'?value.trim().replace(/^@/,''):''
  return /^[A-Za-z0-9_-]{2,64}$/.test(name)?name:null
}
function button(label,action,cls='jump'){
  const b=node('button',cls,label)
  b.type='button'
  b.onclick=action
  return b
}
function copyRow(value,label){
  const b=button('Copy '+label,async()=>{
    try{
      await navigator.clipboard.writeText(value)
      b.textContent='Copied ✓'
    }catch{b.textContent='Select the text to copy it'}
  })
  return box('codeRow',node('strong','',value),b)
}
function problem(e){
  const {code,error}=e.data||{}
  if(code==='username_wrong_account')return 'That code appeared on a different Sleeper account. Restore its username first and switch to the account shown here.'
  if(code==='username_pending')return 'Sleeper hasn’t shown the code yet. Check the saved Username on this account. Checking again won’t use up an attempt.'
  if(code==='username_restore_pending')return 'The original username isn’t visible yet. Save it in Sleeper, then check again.'
  if(code==='verification_expired')return 'Code expired. Put your original username back before starting over.'
  if(e.status===409&&String(error).includes('already connected'))return 'Already linked to another Locker. Restore the original username and sign in to that Locker or contact support.'
  if(e.status===404)return 'Account or code not found. Check the exact username. Restore any temporary name before starting over.'
  if(e.status===429)return 'Please wait a few minutes before checking again.'
  if(e.status===403)return 'We couldn’t confirm ownership. Sign in to the correct Locker and try again.'
  return 'We couldn’t reach Sleeper. Try again shortly. Restore your original username if you leave this screen.'
}

// One instance per loaded account. Proofs never go into a URL, browser storage, or analytics.
export function connections({read,refresh,empty}){
  const toggle=$('connections'),panel=$('connectPanel'),steps=$('connectSteps'),message=$('connectionMessage')
  const sports=$('previewSports'),preview=$('sportsPanel')
  let closePreview
  function previewOpen(visible){
    closePreview?.()
    preview.hidden=!visible
    sports.setAttribute('aria-expanded',String(visible))
    closePreview=visible?sportsPreview(preview,read):null
  }
  sports.onclick=()=>{
    if(preview.hidden)open(false)
    previewOpen(preview.hidden)
  }
  const controller=new AbortController()
  let busy=false,proof=null,checkingRestore=false,expires=0,waitUntil=0,timer,accounts=null
  const active=()=>!controller.signal.aborted
  const show=(text='',error=false)=>{
    message.hidden=!text
    message.className=error?'alert':'success'
    message.textContent=text
  }
  function guard(){
    if(!active())return
    for(const input of steps.querySelectorAll('input,button'))input.disabled=busy
    sports.disabled=toggle.disabled=busy||!!proof
    $('refresh').disabled=$('checkPlan').disabled=busy||!!proof
    if(!proof||checkingRestore)return
    const seconds=Math.max(0,Math.ceil((expires-Date.now())/1000))
    const check=$('verifyName')
    $('deadline').textContent=seconds?'Time left '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+'. Verify as soon as you save.':'Code expired. Restore your original username before starting over.'
    check.disabled=busy||!seconds
  }
  function tick(){
    guard()
    const check=$('verifyName')
    if(!check||busy)return
    const seconds=Math.ceil((waitUntil-Date.now())/1000)
    if(seconds>0)check.disabled=true
    check.textContent=seconds>0?'Check again in '+seconds+'s':checkingRestore?'Check original username':'Verify ownership'
  }
  async function action(body,then){
    if(busy||!active())return
    busy=true;guard()
    show(body?.action==='verify'?'Checking ownership and looking for seasons…':'Checking Sleeper…')
    try{
      const data=await read(body,controller.signal)
      if(!active())return
      show()
      then(data)
    }catch(e){
      if(!active())return
      if(body===null){
        accounts=[]
        form()
        show('Saved connections couldn’t load. Reopen this panel to retry.',true)
        accounts=null
      }else{
        if(e.data?.code==='verification_expired')expires=0
        if(proof)waitUntil=Date.now()+1000*Math.max(0,Math.min(60,Number(e.data?.retry_after_seconds)||0))
        show(problem(e),true)
      }
    }finally{if(active()){busy=false;tick()}}
  }
  function result(data){
    if(data.reconciled===false)return 'History is still pending. Use Refresh to check your Locker again shortly. You don’t need to verify again.'
    if(data.records===0)return 'No eligible seasons were returned. Previous records stay in your Locker.'
    return 'History refreshed. Check Career for your available seasons.'
  }
  function form(target=null){
    const title=node('h3','',target?'Verify @'+target:'Connect Sleeper')
    steps.replaceChildren(title)
    for(const account of accounts||[]){
      if(!account.id||account.ownership_status!=='verified')continue
      if(target&&sleeperUsername(account.external_username)?.toLowerCase()!==target.toLowerCase())continue
      steps.append(box('codeRow',node('strong','','@'+account.external_username),
        button('Refresh import',()=>action({action:'sync',account_id:account.id},data=>refresh(result(data))))))
      if(target){
        title.textContent='@'+target+' is already verified'
        steps.append(sub('Refresh this account’s import to check for missing seasons.'))
        return
      }
    }
    const label=node('label','','Your Sleeper username')
    label.htmlFor='sleeperName'
    const input=node('input','')
    input.id='sleeperName';input.autocomplete='off';input.spellcheck=false
    input.required=true;input.maxLength=64;input.placeholder='Exact username'
    if(target){input.value=target;input.readOnly=true}
    const submit=node('button','primary','Start verification →')
    submit.type='submit'
    const f=node('form','',label,input,submit)
    f.onsubmit=e=>{
      e.preventDefault()
      if(!f.isConnected||proof)return
      const username=sleeperUsername(input.value)
      if(!username||(target&&username!==target))return show('Enter your exact Sleeper username, without spaces.',true)
      if(accounts?.some(a=>String(a.external_username).toLowerCase()===username.toLowerCase()))return show('Already linked here. Choose Refresh import above.')
      action({action:'start',verification_method:method,username},data=>{
        if(!data?.challenge_id||data.verification_method!==method||typeof data.code!=='string'||!/^[A-Za-z0-9]{3,15}$/.test(data.code)||
           !Number.isFinite(Date.parse(data.expires_at))||Date.parse(data.expires_at)<=Date.now()||
           data.sleeper_username?.toLowerCase()!==username.toLowerCase()){
          show('Check your username and request a fresh code before changing anything in Sleeper.',true)
          return
        }
        proof={challenge_id:data.challenge_id,code:data.code,original:data.sleeper_username}
        expires=Date.parse(data.expires_at)
        challenge()
        timer=setInterval(tick,1000)
      })
    }
    steps.append(sub(target?'Check that you still control @'+target+' in Sleeper before you start. Your connections stay in place during verification.':
      'Bring your available football and basketball seasons into this Locker. Only verify an account you manage. We save the account ID and import its history after verification.'),
      sub('You’ll temporarily change your Sleeper username. Save the original first. Someone else could claim it during the change. Start only when you’re ready to put it back. No Sleeper password needed.'),f)
    if(target)steps.append(button('Use another account',()=>{show();form();$('sleeperName').focus()}))
  }
  function stop(){
    clearInterval(timer)
    proof=null;checkingRestore=false;waitUntil=0
    show();form();guard()
  }
  function challenge(){
    const {original,challenge_id,code}=proof
    const body={challenge_id,code,verification_method:method}
    const deadline=sub('')
    deadline.id='deadline'
    const verify=button('Verify ownership',()=>action({...body,action:'verify'},data=>{
      if(!data?.account_id)throw Error('Incomplete response')
      checkingRestore=true
      waitUntil=0
      const restore=button('Check original username',()=>action({...body,action:'check_restored'},restored=>{
        if(!restored?.restored||restored.account_id!==data.account_id)throw Error('Restoration pending')
        refresh('Sleeper verified. Your original username is back. '+result(data))
      }),'primary')
      restore.id='verifyName'
      steps.replaceChildren(node('h3','','Verified · Restore your username'),
        sub('Save this original Username in Sleeper now, then confirm it here. Your connection stays linked.'),
        copyRow(original,'original name'),restore,
        button('I’ve put it back. Finish without checking',()=>refresh('Sleeper verified. Restoration wasn’t checked. '+result(data))))
      restore.focus()
    }),'primary')
    verify.id='verifyName'
    const reset=button('Start over',()=>{
      if(confirm('Restore @'+original+' in Sleeper first. Is your original username back?'))stop()
    })
    steps.replaceChildren(node('h3','','Verify @'+original),
      sub('Keep this page open. In Sleeper → Settings → Profile, save this code as your Username. Leave Team Name and your photo unchanged.'),
      copyRow(code,'code'),deadline,verify,
      sub('After verification, or if you stop, put this original username back in Sleeper.'),
      copyRow(original,'original name'),reset)
  }
  function open(visible,target=null,focus=false){
    if(visible)previewOpen(false)
    panel.hidden=!visible
    toggle.setAttribute('aria-expanded',String(visible))
    if(!visible)return
    function display(){
      show()
      form(target)
      if(focus){
        const title=steps.querySelector('h3')
        title.tabIndex=-1
        title.focus({preventScroll:true})
        panel.scrollIntoView({block:'start'})
      }
    }
    if(accounts===null){
      action(null,data=>{
        accounts=data.filter(a=>a.ownership_status==='verified')
        display()
      })
    }else display()
  }
  toggle.onclick=()=>open(panel.hidden)
  open(empty)
  const warn=event=>{if(proof){event.preventDefault();event.returnValue=true}}
  window.addEventListener('beforeunload',warn)
  function close(){
    controller.abort()
    clearInterval(timer)
    window.removeEventListener('beforeunload',warn)
    proof=null
    previewOpen(false)
    sports.onclick=toggle.onclick=null
    sports.disabled=toggle.disabled=$('refresh').disabled=$('checkPlan').disabled=false
    open(false)
    steps.replaceChildren()
    show()
  }
  close.hasProof=()=>!!proof
  // An index shortcut can open a fresh form, never start a proof or replace one in progress.
  close.review=(action,value)=>{
    if(!active())return
    if(busy||proof){panel.scrollIntoView({block:'start'});return}
    if(action==='refresh')return $('refresh').click()
    const target=action==='verify_sleeper'?sleeperUsername(value):null
    open(true,target,true)
    panel.scrollIntoView({block:'start'})
  }
  return close
}
