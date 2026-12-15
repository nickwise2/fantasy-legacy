// Generate the owner's sharing sheet outside the website. No usage reporting.
import {channels,campaignURL} from '../docs/assets/channels.js'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
const folder=resolve(process.env.QA_OUT||'.')
const repo=fileURLToPath(new URL('../',import.meta.url))
if((folder+sep).startsWith(repo))throw Error('Set QA_OUT outside the checkout.')
mkdirSync(folder,{recursive:true})
const names={'sleeper-football':'Sleeper · Football league','sleeper-basketball':'Sleeper · Basketball league',sleeper:'Sleeper · General',reddit:'Reddit · General','reddit-sleeper':'Reddit · r/SleeperApp',dynastyff:'Reddit · r/DynastyFF',fantasyapps:'Reddit · r/FantasyApps',tiktok:'TikTok',youtube:'YouTube',x:'X',commissioner:'Commissioner invitations',creator:'Creator outreach',league:'League chat / career share',website:'Website · General'}
const rows=Object.keys(channels).map(key=>[
  names[key]||key[0].toUpperCase()+key.slice(1),
  'https://fantasylockerapp.com/?via='+key,
  campaignURL(key),
  new URL(campaignURL(key)).searchParams.get('ct')
])
const escape=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;')
writeFileSync(resolve(folder,'apple-links.csv'),[['Channel','Website link','Direct App Store link','Apple campaign'],...rows].map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n')
const header='<!doctype html><html lang="en"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>FantasyLocker · Apple campaign links</title>'
const style='<style>*{box-sizing:border-box}body{background:#071321;color:#f5faff;font:16px/1.6 system-ui;margin:0 auto;padding:28px 5%;max-width:990px}small,b,button{color:#86defb}small{letter-spacing:.13em;font-weight:800}h1{font-size:clamp(29px,4vw,46px);letter-spacing:-.05em;line-height:1.05}p{max-width:65ch;color:#c0d3e5}article{border-top:1px solid #34536a;padding:16px 0}h2{margin:0;font-size:19px}article div{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 0}code{font-size:13px;color:#ffda97;overflow-wrap:anywhere}input{background:#102337;color:white;min-width:200px;flex:1;padding:11px;border:1px solid #365879;border-radius:8px;font-size:14px}button{background:none;border:1px solid #476583;border-radius:8px;padding:10px;cursor:pointer;font-weight:700;min-height:44px}button:first-of-type{background:#8adfff;color:#102234}a{color:#8adfff}</style>'
const intro='<main><small>FANTASYLOCKER &nbsp; / &nbsp; GROWTH</small><h1>One Locker. A link for every channel.</h1><p>Use the website link so people can try the sample and choose a browser or iPhone. The App Store button carries the channel to Apple. Use the direct store link only for an iPhone audience.</p><p>Use the website links after this release is live. Apple reports eligible downloads in <a href="https://appstoreconnect.apple.com/analytics/">App Store Connect</a>. Browser visits and signups are unmeasured. Missing Apple results can reflect reporting thresholds. Older posts keep their original links.</p>'
const list=rows.map(([name,href,app,token])=>'<article><div><h2>'+name+'</h2><code>'+token+'</code></div><div><input readonly aria-label="'+name+' website" value="'+href+'"><button>Copy website</button><button data-app="'+escape(app)+'">Copy App Store</button></div><span role="status"></span></article>').join('')
const script=`<script>document.addEventListener('click',async e=>{
const b=e.target.closest('button');if(!b)return
const el=b.closest('article'),input=el.querySelector('input'),status=el.querySelector('span')
const link=b.dataset.app||input.defaultValue
input.value=link
try{await navigator.clipboard.writeText(link);status.textContent=b.dataset.app?'Copied direct App Store link.':'Copied website link.';input.value=input.defaultValue}
catch{input.select();status.textContent='Link selected. Use Copy.'}
})</script>`
writeFileSync(resolve(folder,'apple-links.html'),header+style+intro+list+'</main>'+script+'</html>')
console.log('Generated '+rows.length+' channel pairs.')
