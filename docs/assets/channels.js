// Public campaign labels only. No browser events, identifiers, storage, or network calls.
// Keep these short, stable and specific to placements, never to individual managers.
export const channels = Object.freeze({
  'sleeper-football': 'SleeperFootball',
  'sleeper-basketball': 'SleeperBasketball',
  sleeper: 'Sleeper',
  reddit: 'Reddit',
  'reddit-sleeper': 'RedditSleeper',
  dynastyff: 'DynastyFF',
  fantasyapps: 'FantasyApps',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  youtube: 'YouTube',
  threads: 'Threads',
  x: 'X',
  discord: 'Discord',
  email: 'Email',
  commissioner: 'Commissioner',
  creator: 'Creator',
  league: 'LeagueChat',
  fantrax: 'Fantrax',
  fleaflicker: 'Fleaflicker',
  website: 'Website'
})
export function campaignURL(channel) {
  if (!Object.hasOwn(channels,channel)) return null
  return 'https://apps.apple.com/app/apple-store/id6810377052?pt=129434149&ct=Locker'+channels[channel]+'Dec26&mt=8'
}
export function routeCampaigns(page, anchors) {
  const via=page.searchParams.getAll('via')
  const apple=via.length===1 && campaignURL(via[0])
  if(!apple)return
  for(const a of anchors){
    const href=a.getAttribute('href')
    if(!href || href.startsWith('#'))continue
    const url=new URL(href,page)
    if(url.origin==='https://apps.apple.com' && url.pathname.endsWith('/id6810377052')){
      a.href=apple
    }else if(url.origin===page.origin && url.pathname.endsWith('/')){
      url.searchParams.set('via',via[0])
      a.href=url.href
    }
  }
}
