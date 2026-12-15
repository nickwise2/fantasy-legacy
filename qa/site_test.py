from bs4 import BeautifulSoup as B
from playwright.sync_api import sync_playwright
from pathlib import Path
from contextlib import contextmanager
import subprocess,csv,http.server,threading,functools,json,sys,urllib.parse,xml.etree.ElementTree as ET,os,hashlib
base=Path(__file__).resolve().parents[1]/'docs'
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(base)))
threading.Thread(target=s.serve_forever,daemon=True).start()
origin='http://127.0.0.1:'+str(s.server_port)
pages={'/'+str(f.parent.relative_to(base)).strip('.')+('/' if f.parent!=base else ''):B(f.read_text(),'html.parser') for f in base.rglob("index.html")}
prod='https://fantasylockerapp.com'; app='https://apps.apple.com/app/fantasylocker/id6810377052'
campaign='https://apps.apple.com/app/apple-store/id6810377052?pt=129434149&ct=SleeperScheduleDec26&mt=8'
guide='/schedule-comparison/'
key="review"
if not Path(os.environ["AXE_JS"]).is_file():raise RuntimeError('Set AXE_JS to the local axe.min.js')
out=Path(os.environ["QA_OUT"]).resolve()
if Path(__file__).resolve().parents[1] in out.parents or out==Path(__file__).resolve().parents[1]: raise ValueError("Write outside the checkout")
out.mkdir(exist_ok=True,parents=True)
subprocess.run(['node',str(base.parent/'qa/channel_links.mjs')],check=True)
with (out/'apple-links.csv').open() as links:
 placements=list(csv.DictReader(links))
os.chdir(out)
errors=[];downloads=0;seen=set(); results={}; exts=set()
def check(ok,*args):
 if not ok:errors.append(args)
for path,d in pages.items():
 check(len(d.select('h1'))==1,path,'h1'); check(d.title.text not in seen,path,'title');seen.add(d.title.text)
 check(d.select_one('link[rel=canonical]')['href'].rstrip('/')==(prod+path).rstrip('/'),path,'canonical')
 check(d.select_one('meta[name=description]') is not None,path,'description')
 check(d.select_one('meta[property="og:title"]')['content']==d.title.text,path,'social')
 for im in d.select('img'): check(im.has_attr('alt') and im.has_attr('width') and im.has_attr('height'),path,'image')
 for src in d.select('[srcset]'):
  for spec in src['srcset'].split(','): check((base/spec.strip().split(' ')[0].lstrip('/')).is_file(),path,'srcset')
 for obj in d.select('script[type="application/ld+json"]'):json.loads(obj.string)
 for a in d.select('a[href],img[src],link[rel=stylesheet],script[src],source[src]'):
  link=a.get('href',a.get('src'));u=urllib.parse.urlsplit(urllib.parse.urljoin(prod+path,link))
  if u.netloc=='apps.apple.com':
   check(link==(campaign if path==guide else app),path,'install',link);downloads+=1
  elif u.netloc=='fantasylockerapp.com':
   check((base/u.path.lstrip('/')).exists(),path,'broken',link)
   if u.fragment:check(u.path in pages and pages[u.path].find(id=u.fragment) is not None,path,'anchor',link)
  elif u.scheme=='mailto':check(u.path=='support@fantasylockerapp.com',path,'support')
  else:exts.add(link)
  check('testflight.apple' not in link,path,'testflight')
 check('No Sleeper password or name change is needed' not in d.text,path,'wrong')
check(len(pages[guide].select('a[href*="apps.apple.com"]'))>=2,'missing challenge links')
for sel in ['meta[property="og:image"]','meta[name="twitter:image"]']:
 check(pages[guide].select_one(sel)['content']==prod+'/assets/schedule-share.jpg' and (base/'assets/schedule-share.jpg').is_file(),sel,'share image')
check(downloads>0,'no download links')
check(pages['/locker/'].select_one('meta[name="robots"][content*="noindex"]') is not None,'private profile excluded from index')
check(pages['/'].select_one('a[href="/locker/"]') is not None,'browser entry')
check(set(x.text for x in ET.parse(base/'sitemap.xml').iter() if x.tag.endswith('loc'))=={prod+k for k in pages if k!='/locker/'},'sitemap')
check(len({d.select_one('meta[name=description]')['content'] for d in pages.values()})==len(pages),'unique descriptions')
with sync_playwright() as pw:
 chrome=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),headless=True)
 browsers=[('chrome',chrome)]
 if key!='p0':browsers.append(('webkit',pw.webkit.launch()))
 for name,browser in browsers:
  p=browser.new_page(reduced_motion='reduce')
  p.on('pageerror',lambda e:errors.append(['JS',str(e)[:111]]))
  p.on('response',lambda r:check(r.status<400,'http',r.status,r.url))
  for path in sorted(pages):
   p.goto(origin+path,wait_until='load')
   k=name+path;results[k]={}
   for width in [320,360,375,393,430,667,691,768,844,930,940,1024,1440]:
    p.set_viewport_size({'width':width,'height':860})
    p.evaluate("document.fonts.ready")
    p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    overflow=p.evaluate('document.documentElement.scrollWidth - innerWidth')
    check(overflow<=1,name,path,width,overflow)
    if width in (320,375,844) and path!='/locker/':
     p.locator('#menu').click()
     check(p.locator('#links').is_visible(),name,path,width,'menu opens')
     check(p.locator('#links a').evaluate_all('links=>links.every(x=>x.offsetHeight>=44 && x.getBoundingClientRect().right<=innerWidth)'),name,path,width,'menu links fit')
     p.locator('#menu').click()
     check(p.locator('footer nav a, #creator select, main nav a').evaluate_all('items=>items.every(x=>!x.offsetHeight || x.offsetHeight>=44)'),name,path,width,'touch size')
     if p.locator('.contents').count():
      p.locator('.contents summary').click()
      link=p.locator('.contents nav a').first
      target=link.get_attribute('href')
      link.click()
      check(p.evaluate('s=>location.hash===s && !document.querySelector(".contents").open',target),name,path,width,'section link')
      p.evaluate("window.scrollTo(0,0)")
    if width in (375,1440) and path=='/':p.screenshot(path=key+name+str(width)+'.png')
    if path==guide and width in (375,1440):
     p.screenshot(path='swap-'+name+str(width)+'.png',full_page=True)
    if width==375 and path=='/':
     p.keyboard.press('Alt+Tab' if name=='webkit' else 'Tab');check(p.evaluate("document.activeElement.tagName")=='A',name,path,'keyboard');p.evaluate('document.activeElement.blur()')
   if name=='chrome':
    p.evaluate(Path(os.environ['AXE_JS']).read_text())
    violations=p.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target,v.nodes[0].failureSummary.slice(0,210)])""")
    results[k]['axe']=violations
    results[k]['bytes']=p.evaluate("performance.getEntriesByType('resource').reduce((n,r)=>n+r.encodedBodySize,0)")
   if path=='/creators/' and p.locator('form').count():
    p.locator('form button[type=submit]').first.click()
    check(not p.locator('form').first.evaluate('f=>f.checkValidity()'),name,'invalid interest')
   if path=='/' and key!='p0':
    p.set_viewport_size({'width':375,'height':800})
    if p.locator('header button').count():p.locator('header button').first.click();check(p.locator('header nav').is_visible(),'mobile menu')
    p.keyboard.press("Escape");check(not p.locator('header nav').is_visible(),name,'escape')
    check(p.locator('#titles').is_visible() and p.locator('[data-view="titles"]').get_attribute('aria-pressed')=='true',name,'championships first')
    check(p.locator('#espn-yahoo').is_visible() and not p.locator('#espn-yahoo a,#espn-yahoo button').count(),name,'pending platforms separate from connections')
    for button in p.locator('.tabs button').all():
     button.click()
     check(button.get_attribute('aria-pressed')=='true' and p.locator('#'+button.get_attribute('data-view')).is_visible(),name,'gallery')
   if name=='chrome':
    p.set_viewport_size({'width':375,'height':800})
    results[k]['mobile']=p.evaluate("async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes[0].target])")
    check(not results[k]['mobile'] and not results[k]['axe'],name,path,'axe')
  # Direct placement links must retain their Apple token across public pages and the demo.
  c=browser.new_page()
  c.set_default_timeout(4500)
  unexpected=[]
  def static(r):
   if r.request.url.startswith(origin+'/'):return r.continue_()
   unexpected.append(urllib.parse.urlsplit(r.request.url).hostname)
   r.abort()
  c.route('**/*',static)
  c.on('pageerror',lambda e:errors.append(['JS',str(e)[:90]]))
  for placement in placements:
   via=placement['Website link'].replace(prod,origin)
   dest=placement['Direct App Store link']
   c.goto(via+'&unused=private')
   check(all(a.get_attribute('href')==dest for a in c.locator('a[href*="apps.apple.com"]').all()),name,via,'campaign')
   check(c.evaluate('localStorage.length+sessionStorage.length')==0,name,'storage')
   check('unused' not in c.locator('#tour').get_attribute('href'),name,'arbitrary field')
  c.goto(origin+'/?via=sleeper-football')
  for sport,summary in [('Basketball','27–13–0'),('Football','58–38–0'),('','85–51–0'),('Football','58–38–0')]:
   c.locator('[data-sport="'+sport+'"]').click()
   check(c.locator('#sampleWins').text_content()==summary,name,sport,'sample record')
  c.click('#tour');c.wait_for_selector('#demoBar')
  check('58–38–0' in c.inner_text('#stats') and 'via=sleeper-football' in c.url,name,'tour')
  c.click('#demoBar a');c.wait_for_selector('#signup[aria-pressed=true]')
  check(c.locator('#planApp').get_attribute('href')==placements[0]['Direct App Store link'],name,'signup channel')
  c.click('.brand');c.wait_for_selector('#showcase');c.wait_for_load_state('load')
  c.locator('a[href*="/schedule-comparison/"]').filter(visible=True).first.click()
  c.wait_for_selector('#share-swap',state='attached');c.wait_for_load_state('load')
  check('via=sleeper-football' in c.url,name,'incoming challenge URL',c.url)
  check(all(a.get_attribute('href')==placements[0]['Direct App Store link'] for a in c.locator('a[href*="apps.apple.com"]').all()),name,'preserve placement on challenge', [a.get_attribute('href') for a in c.locator('a[href*="apps.apple.com"]').all()])
  check(not unexpected,name,'nonlocal requests',unexpected)
  c.close()
  for mode in ['native','copy','cancel','denied']:
   tab=browser.new_page()
   tab.add_init_script("""const mode='%s'; window.sent=[];
    Object.defineProperty(navigator,'share',{value:['copy','denied'].includes(mode)?undefined:async x=>{
     if(mode==='cancel')throw new DOMException('cancelled','AbortError');window.sent.push(x.url)}});
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async x=>{
     if(mode==='denied')throw new Error('denied');window.sent.push(x)}}});"""%mode)
   tab.goto(origin+guide+'?extra=private#how')
   check(tab.evaluate('window.sent')==[],name,'no automatic share')
   tab.locator('#share-swap').click()
   check(tab.evaluate('window.sent')==([prod+guide] if mode in ('native','copy') else []),name,mode)
   status=tab.locator('#share-result').text_content()
   check((mode=='copy' and 'copied' in status) or (mode=='denied' and prod+guide in status) or (mode in ('native','cancel') and status==''),name,'share status',mode)
   tab.close()
  browser.close()
s.shutdown()
r=dict(pages=len(pages),engines=len(browsers),downloads=downloads,external=list(exts),errors=errors,results=results)
Path(key+'-checks.json').write_text(json.dumps(r,indent=2))
print(len(pages),len(browsers),downloads,exts,errors[:6],{k:[v[0] for v in j.get('axe',[])] for k,j in results.items() if j.get('axe')})
if errors:sys.exit(1)
