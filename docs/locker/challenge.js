// This fragment is only a local filter. A match confers no rights or identity.
// No participant names, records, session credentials, or raw IDs in links.
export const challenges={
  rival:['Claim your rivalry','Who has the better record in our league?'],
  rings:['League ring count','How many championships have you won in our league?'],
  wins:['League win count','Who has the most wins in our league?'],
  streak:['Winning streak challenge','Who went on the longest winning streak in a single season?']
}
export const canInvite=r=>r.provider==='sleeper' && ['football','basketball'].includes(r.sport)
  && /^\d{5,30}$/.test(r.leagueID||'') && Number.isInteger(r.year) && !!r.id && !!r.league_key
const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('')
async function fingerprint(r,salt,mode){
  const value=['fl1',salt,mode,r.sport,r.year,r.leagueID].join('/')
  return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))).slice(0,32)
}
export function readChallenge(hash){
  const match=/^#play=(rival|rings|wins|streak)\.([a-f0-9]{24})\.([a-f0-9]{32})$/.exec(hash)
  return match?{mode:match[1],salt:match[2],digest:match[3]}:null
}
export async function challengeURL(row,mode){
  if(!canInvite(row)||!Object.hasOwn(challenges,mode))throw Error('Choose a Sleeper league season.')
  const salt=hex(crypto.getRandomValues(new Uint8Array(12)))
  const tag=await fingerprint(row,salt,mode)
  return 'https://fantasylockerapp.com/locker/?start=1&via='+(mode==='rival'?'league':'commissioner')+'#play='+[mode,salt,tag].join('.')
}
export async function matchChallenge(token,rows){
  const candidates=rows.filter(canInvite)
  const hashes=await Promise.all(candidates.map(row=>fingerprint(row,token.salt,token.mode)))
  const matches=candidates.filter((_,i)=>hashes[i]===token.digest)
  return matches.length===1?matches[0]:null
}
