import {routeCampaigns} from "./channels.js"
routeCampaigns(new URL(location.href),document.querySelectorAll("a[href]"))
const menu = document.querySelector('#menu'), links = document.querySelector('#links');
const mobile = matchMedia('(max-width: 930px)');
function setMenu(open) {
  menu.hidden = !mobile.matches;
  links.hidden = mobile.matches && !open;
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label',open?'Close menu':'Menu');
  menu.querySelector('span').textContent=open?'×':'☰';
}
menu.addEventListener('click', () => setMenu(links.hidden));
links.addEventListener('click', e => {
  if(e.target.closest('a'))setMenu(false);
});
document.addEventListener('click',e=>{
  if(mobile.matches && !links.hidden && !e.target.closest('.bar'))setMenu(false);
});
const contents=document.querySelector('.contents');
contents?.addEventListener('click',e=>{
  if(e.target.closest('a'))contents.open=false;
});
document.addEventListener('keydown', e => {
  if (e.key==='Escape' && mobile.matches && !links.hidden) { setMenu(false); menu.focus(); }
});
mobile.addEventListener('change', () => setMenu(false));
setMenu(false);

const tabs = document.querySelector('.tabs');
if (tabs) {
  const select = active => {
    for (const b of tabs.querySelectorAll('button')) {
      b.setAttribute('aria-controls', b.dataset.view);
      b.setAttribute('aria-pressed', String(active===b));
      document.getElementById(b.dataset.view).hidden = b!==active;
    }
  };
  tabs.hidden=false;
  select(tabs.querySelector('button'));
  tabs.addEventListener('click', e => { if(e.target.closest('button')) select(e.target.closest('button')); });
}

// User-controlled draft only. No web collection until the standalone intake is approved.
const form=document.getElementById('creator');
if (form) {
  form.hidden=false;
  const status=document.getElementById('response');
  form.addEventListener('input', e=>{e.target.setCustomValidity('');status.textContent='';});
  form.addEventListener('submit', e=>{
    e.preventDefault();
    if (!form.reportValidity() || form.elements.fax.value) return;
    const rows=[];
    for (const field of form.querySelectorAll('input[required],select,textarea')) {
      const v=field.value.trim();
      let valid=v.length>=Math.max(1,field.minLength||0);
      if (field.type==='url') {
        try { const u=new URL(v); valid=valid && u.protocol==='https:' && !u.username && !u.password && !u.search && !u.hash && u.hostname.includes('.'); }
        catch { valid=false; }
      }
      if (!valid) {
        field.setCustomValidity(field.type==='url'?'Use a public https profile URL without a query string or sign-in details.':'Please complete this field.');
        field.reportValidity();return;
      }
      rows.push(field.type==='checkbox'?'Interested in a future partnership and happy to be contacted.':field.name+' — '+v);
    }
    status.textContent='Send the draft from your email app to register interest. If no draft opens, use the email link below.';
    location.href='mailto:support@fantasylockerapp.com?subject=Creator%20League%20interest&body='+encodeURIComponent(rows.join('\n'));
  });
}

// Only the public page travels with a share. No referrer, league or player data.
const challenge = document.getElementById('share-swap');
if (challenge && (navigator.share || navigator.clipboard?.writeText)) {
  const url = document.querySelector('link[rel=canonical]').href;
  const result = document.getElementById('share-result');
  if (!navigator.share) challenge.textContent = 'Copy challenge link';
  challenge.hidden = false;
  challenge.addEventListener('click', async () => {
    result.textContent = '';
    try {
      if (navigator.share) {
        await navigator.share({title: document.title, text: 'Was it your team or your schedule? Pick a rival and compare your weekly scores.', url});
      } else {
        await navigator.clipboard.writeText(url);
        result.textContent = 'Challenge link copied.';
      }
    } catch (error) {
      if (error.name !== 'AbortError') result.textContent = 'Copy this link to share it — ' + url;
    }
  });
}
