"""Isolated UI tests. Only the local static site and mocked service responses are used."""
from pathlib import Path
from league_fixture import leagues,exercise
from playwright.sync_api import sync_playwright
import datetime, urllib.parse, os, threading, http.server, functools, json, time

out=Path(os.environ["QA_OUT"]).resolve()
base=Path(__file__).resolve().parents[1]
assert base not in out.parents and base!=out
out.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(base/'docs')))
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)+'/locker/'
host='https://mxpsrrqazusaiqmskstm.supabase.co'
uid='01234567-89ab-4def-8000-000000000000'
def sample():
    rows=[]
    for i,(yr,w,l,t,finish,pf) in enumerate([(2022,7,5,1,3,1204.66),(2023,10,3,0,1,1536.8),(2024,4,2,0,None,659.8)]):
        rows.append(dict(id='r'+str(i),verification='verified',playoff_appearance=i<2,year=yr,league_key='a' if i<2 else 'b',sport='football' if i<2 else 'basketball',
          league_name=['Sunday North','Sunday North','High Court'][i],provider='sleeper',team_name='The Home Team',league_size=12,regular_rank=i+1,points=pf,complete=i<2,finish=finish,wins=w,losses=l,ties=t))
    leagues=[dict(id=s['league_key'],name=s['league_name'],sport=s['sport'],provider=s['provider']) for s in rows[1:]]
    extras=[dict(id=r['id'],external_league_id=str(90000+i),season=r['year'],season_complete=r['complete'],sport=r['sport'],provider=r['provider'],points_for=r['points'],points_against=1254.05) for i,r in enumerate(rows)]
    summary=dict(history_start=2022,wins=21,losses=10,ties=1,games=32,league_count=2,season_count=3,year_count=3,championships=1,win_rate=21.5/32)
    facts=[dict(kind=k,value=v,record_ids=['r0','r1'] if 'cross' in k else ['r1'],first_week=a,last_week=b,league_key='a') for k,v,a,b in [
        ('season_win_streak',6,2,7),('season_ppg',1536.8/13,None,None),('game_score',171.2,3,3),('win_margin',42,7,7),('season_rate',10/13,None,None),('cross_season_win_streak',8,12,6)]]
    return dict(version='career-honors-v1',playoff_covered=2,playoff_rounds=[dict(record_id='r1',year=2023,round=2)],trophy_room=dict(version='trophy-room-v1',summary=summary,personal_bests=facts,seasons=rows,leagues=leagues,coverage=dict(weekly_available=True))),extras

def sports_sample():
    # Synthetic saved seasons. Public previews never become career evidence.
    rows=[dict(id='test-baseball',year=2025,league_key='b',provider='fantrax',sport='MLB',format='categories',
               team_name='Westside Sluggers',league_name='Diamond League',regular_rank=3,league_size=12,
               complete=True,finish=None,wins=None,losses=None,ties=None,points=None),
          dict(id='test-hockey',year=2025,league_key='h',provider='fleaflicker',sport='NHL',format='head_to_head',
               team_name='Hudson Ice',league_name='Frozen Four',regular_rank=2,league_size=10,
               complete=True,finish=None,wins=13,losses=6,ties=1,points=1892.5)]
    leagues=[dict(id=r['league_key'],provider=r['provider'],name=r['league_name'],sport=s) for r,s in zip(rows,['baseball','hockey'])]
    extras=[dict(id=r['id'],provider=r['provider'],sport=l['sport'],season=r['year'],season_complete=True,
                 scoring_format=r['format'],points_for=r['points'],points_against=1723.25 if r['points'] else None)
            for r,l in zip(rows,leagues)]
    extras[0]['career_record_format_evidence']=dict(evidence_version='format-evidence-v1',category_wins=94,category_losses=57,category_ties=9)
    summary=dict(history_start=2025,wins=13,losses=6,ties=1,games=20,league_count=2,season_count=2,year_count=1,championships=0,win_rate=.675)
    return dict(version='career-honors-v1',trophy_room=dict(version='trophy-room-v1',summary=summary,seasons=rows,leagues=leagues)),extras

def run(browser,engine):
    payload,extras=sample()
    errors=[];calls=[];fail=set();pending=[];delayed_index=[]
    owner=uid
    p=browser.new_page(reduced_motion='reduce')
    p.set_default_timeout(4200)
    p.on('pageerror',lambda e:errors.append(str(e)[:150]))
    def route(r):
        req=r.request
        if req.url.startswith(url.split('/locker/')[0]+'/'):return r.continue_()
        if not req.url.startswith(host+'/'):errors.append('external request');return r.abort()
        path=req.url.split(host)[1]
        headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,x-client-info,content-type,x-supabase-api-version'}
        def answer(body,status=200):
            return r.fulfill(status=status,headers=headers,content_type='application/json',body=json.dumps(body))
        if req.method=='OPTIONS':return answer({})
        calls.append(path.split('?')[0])
        if path.startswith('/auth/v1/signup?') or path.startswith('/auth/v1/resend?'):
            assert urllib.parse.parse_qs(urllib.parse.urlsplit(path).query)=={'redirect_to':['https://fantasylockerapp.com/locker/']}
            assert 'via' not in req.post_data and 'qa@example.invalid' in req.post_data
            if 'signup?' in path:assert req.post_data_json['code_challenge_method']=='s256'
            return answer(dict(id=uid,identities=[],email='qa@example.invalid'))
        if path.startswith('/auth/v1/token?grant_type=password'):
            if 'login' in fail:return answer(dict(code='invalid_credentials',message='bad sign-in'),400)
            return answer(dict(access_token='qa-synthetic',refresh_token='qa-only',expires_in=3600,expires_at=int(time.time())+3600,token_type='bearer',user=dict(id=owner,email='qa@example.invalid',aud='authenticated',user_metadata={},app_metadata={})))
        if req.headers.get('authorization')!='Bearer qa-synthetic':errors.append('missing session');return answer({},401)
        if path.startswith('/auth/v1/logout?scope=local'):return answer({})
        if path=='/functions/v1/my-locker-v2' and 'sport_index' in req.post_data_json:
            assert req.method=='POST' and req.post_data_json==dict(sport_index=True)
            if 'index-error' in fail:return answer({},503)
            if 'index-wait' in fail:
                delayed_index.append(r)
                return
            if 'sports' in fail:return answer(dict(sport_indices=[]))
            if not payload['trophy_room']['seasons'] and 'seasons' not in fail:return answer(dict(sport_indices=[]))
            factors=[dict(id=k,score=s,weight=w,seasons=2) for k,s,w in [
                ('win_rate',68,40),('finish',88,35),('playoffs',100,15),('consistency',100,10)]]
            index=dict(version='fantasy-index-sport-v2',sport='football',rating=1575,eligible_records=2,
                       excluded_records=0,distinct_years=2,status='provisional',factors=factors,
                       comparison=dict(status='ready',sport='football',scope='sport',
                            methodology_version='fantasy-index-sport-v2',percentile_version='fantasy-index-percentile-v1',
                            source_cutoff=datetime.datetime.now(datetime.timezone.utc).isoformat(),top_percent=12,population_size=500,minimum_population=500))
            if 'seasons' in fail:
                missing=dict(record_id='outside',season=2017,league_name='Old <b>West</b>',team_name='The Strikers',
                    provider='sleeper',username='Coach',format='head_to_head',reason='unverified',
                    explanation='Ownership is unverified.',resolution='Confirm the original Sleeper account.',action='verify_sleeper')
                live=dict(missing,record_id='active',season=2026,league_name='Weeknight',
                    action='refresh',reason='incomplete',explanation='The season is in progress.',resolution='Check again after games finish.',
                    live=dict(rating=1500,through_week=8,weeks=7,wins=4,losses=2,ties=1))
                original=dict(missing,record_id='original',season=2016,username='Roster',league_name='Old East')
                football=dict(index,excluded_records=3,season_details=[missing,live,original])
                other=dict(missing,provider='fantrax',action='none',reason='separate_format',explanation='Scored separately.',
                    resolution='See the format rating above.')
                baseball=dict(index,sport='baseball',rating=None,status='insufficient_verified_history',factors=[],
                    eligible_records=0,excluded_records=2,distinct_years=0,
                    format_ratings=[dict(format=f,eligible_records=1,distinct_years=1,rating=n,method=m) for f,n,m in
                        [('categories',2000,'Category win rate and rank.'),('roto',1000,'Final rank adjusted for league size.')]],
                    season_details=[dict(other,record_id='cat',format='categories'),dict(other,record_id='rot',format='roto')])
                return answer(dict(sport_indices=[football,baseball]))
            return answer(dict(rating=1999,sport_indices=[index,dict(index,sport='basketball',rating=None,
                               eligible_records=0,excluded_records=1,distinct_years=0,factors=[],status='insufficient_verified_history')]))
        if path=='/functions/v1/career-honors':
            assert req.post_data=='{}'
            if 'wait' in fail:
                pending.append(r)
                return
            if 'auth' in fail:return answer({},401)
            if 'honors' in fail:return answer({},503)
            return answer(payload)
        if path.startswith('/rest/v1/profiles?') and '&id=eq.'+owner in path:
            return answer([dict(id=owner,username='sundaymanager' if owner==uid else 'newmanager',display_name='Test Manager')])
        if path.startswith('/rest/v1/career_records?') and '&profile_id=eq.'+owner in path:
            if 'pa' in fail:return answer({},502)
            if 'sports' in fail:
                assert 'career_record_format_evidence' in path and 'format_subtype' in path and 'opponent_wins' in path
            return answer(extras)
        if path.startswith('/rest/v1/personal_season_archive?'):
            fields=urllib.parse.parse_qs(urllib.parse.urlsplit(path).query)
            assert req.method=='GET' and fields['profile_id']==['eq.'+owner]
            assert {'profile_id','source_league_id','league_series_id','regular_complete','bracket_scores'}<=set(fields['select'][0].split(','))
            assert '*' not in path and 'source_team_id' not in path
            if 'archive-error' in fail:return answer({},503)
            if 'archive-delay' in fail:
                pending.append(r)
                return
            if 'archive' not in fail:return answer([])
            base=dict(profile_id=owner,sport='football',provider='yahoo',team_name='The <b>Runners</b>',
                      league_name='Old Arena',source_league_name='Archive West',season=2018,
                      evidence_type='participation',source_summary='Team mail',wins=77,losses=0,ties=0,final_rank=1)
            if 'credit' in fail:
                title=dict(base,id='private-a',league_series_id='series',source_league_id='102',
                           season=2016,evidence_type='final_standings',regular_complete=True,league_size=12,
                           bracket_seed=3,through_week=2,wins=1,losses=1,points_for=202.75,points_against=212,
                           weekly_scores=[dict(week=1,points_for=105.5,points_against=100),
                                          dict(week=2,points_for=97.25,points_against=112)],
                           bracket_scores=[dict(week=3,round='championship',points_for=350.5,points_against=90)])
                active=dict(title,id='private-b',source_league_id='103',season=2026,evidence_type='weekly_recaps',
                            final_rank=None,bracket_scores=[],bracket_seed=12)
                return answer([base,title,active,dict(title,profile_id='other',league_name='Wrong profile',season=2012)])
            return answer([base,dict(base,profile_id='another',league_name='Wrong profile'),
                           dict(base,season=2022,provider='nfl',league_name='Past Field',evidence_type='weekly_recaps',
                                through_week=2,wins=1,losses=1,points_for=202.75,points_against=212,
                                weekly_scores=[dict(week=1,points_for=105.5,points_against=100),
                                               dict(week=2,points_for=97.25,points_against=112)]),
                           dict(base,season=2017,league_name='East',evidence_type='final_standings',wins=10,losses=3)])
        if path.startswith('/rest/v1/platform_accounts?'):
            assert 'profile_id=eq.'+owner in path and 'ownership_status=eq.verified' in path
            return answer([dict(id='linked',external_username='Roster',ownership_status='verified')] if 'linked' in fail else [])
        if path=='/functions/v1/import-fantrax-v2':
            assert req.post_data_json==dict(action='lookup',league='abc012345678',sport='baseball')
            html='html' in fail
            return answer(dict(league_id='abc012345678',token='test-secret',league_name='Big <League>' if html else 'Diamond League',sport='baseball',
                               inferred_sport='baseball',season=2025,teams=[dict(name='<b>Club</b>' if html else 'Westside Sluggers'),dict(name='Harbor Hawks')]))
        if path=='/functions/v1/import-fleaflicker-v2':
            year=datetime.datetime.now(datetime.timezone.utc).year
            assert req.post_data_json==dict(action='lookup',sport='hockey',locator='32456',earliest_season=year-5)
            if 'no league' in fail:return answer(dict(error='private service error'),400)
            return answer(dict(token='test-secret',lookup_sport='hockey',matched_season=year-2,sports=['hockey'],
                               league_count=2,sample_leagues=['Winter League','Ice'*60 if 'long name' in fail else 'Atlantic Hockey Club']))
        if path=='/functions/v1/import-sleeper-v2':
            q=req.post_data_json
            if q['action']=='sync':
                assert q==dict(action='sync',account_id='linked')
                return answer(dict(records=2,account_id='linked',reconciled=True))
            assert q['verification_method']=='username_v1'
            if q['action']=='start':
                assert q['username']=='Coach'
                return answer(dict(code='FL01234567890123456789' if 'long' in fail else 'CoacA2B3C4D5',challenge_id='proof',verification_method='username_v1',
                  expires_at=datetime.datetime.fromtimestamp(time.time()+900,datetime.timezone.utc).isoformat(),sleeper_username='Coach'))
            assert q['challenge_id']=='proof' and q['code']=='CoacA2B3C4D5'
            if 'expired' in fail:return answer(dict(code='verification_expired'),409)
            if 'wrong' in fail:return answer(dict(code='username_wrong_account'),409)
            if 'duplicate' in fail:return answer(dict(error='This Sleeper account is already connected to another FantasyLocker profile'),409)
            if 'pending' in fail:return answer(dict(code='username_pending',retry_after_seconds=1),409)
            if q['action']=='verify':return answer(dict(records=0,account_id='linked',reconciled=False),202)
            assert q['action']=='check_restored'
            if 'restoring' in fail:return answer(dict(code='username_restore_pending',retry_after_seconds=1),409)
            return answer(dict(account_id='linked',restored=True))
        if path=='/functions/v1/locker-league' and req.post_data_json.get('action')=='invitation':
            data=req.post_data_json
            assert set(data)=={'action','kind','record_id'} and data['record_id'] in ('r0','r1','r2')
            if 'denied' in fail or data['kind']=='league' and 'comm' not in fail:return answer({},403)
            return answer(dict(eligible=True,commissioner=data['kind']!='rival' and 'comm' in fail))
        if path.startswith('/functions/v1/'):
            return leagues(path,req.post_data_json,answer,fail)
        errors.append('unexpected path');return answer({},404)
    p.route('**/*',route)
    def scan():
        if engine!='chrome':return
        # Run the checker in the existing local document, never in production.
        p.evaluate(Path(os.environ['AXE_JS']).read_text())
        bad=p.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary])""")
        if bad:errors.append(bad)
    def layouts(label):
        for width in [320,360,375,390,430,667,720,768,844,920,1024,1280,1440]:
            p.set_viewport_size(dict(width=width,height=875))
            p.evaluate('document.fonts.ready')
            p.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(engine,label,width)
            if label in ('career','sample','champions','seasons','records'):
                first=label!='career' and width<=720
                assert p.evaluate("document.querySelector('#content').nextElementSibling.id==='stats'")==first,(engine,label,width)
            if width<=1024:
                small=p.evaluate('''()=>Array.from(document.querySelectorAll('#dashboard button, #dashboard select, #dashboard summary, footer a'))
                    .filter(x=>x.offsetHeight && x.offsetHeight<44).map(x=>x.id||x.className)''')
                assert not small,(engine,label,width,small)
            if label=='sample' and width==375:
                before=p.url
                p.click('#backToTabs')
                assert p.url==before and p.evaluate("document.activeElement.dataset.page==='champions'")
            if label=='standings' and width==320:
                p.wait_for_selector('.tableScroll.hasColumns')
                assert p.locator('.tableScroll.hasColumns').first.evaluate('el=>el.scrollWidth>el.clientWidth')
            if label in ('signup','login','confirmed') and width in (320,375,430):
                button=p.locator('#submit').bounding_box()
                assert button['height']>=44 and button['y']+button['height']<=(568 if width==320 else 650),(engine,label,width,button)
            if (engine,width) in [('webkit',375),('chrome',1440)]:
                p.screenshot(path=out/(label+engine+'.png'),full_page=True)
                if label=='index':p.locator('.sportIndex').screenshot(path=out/('index-card-'+engine+'.png'))
                if label in ('season-index','formats'):p.locator('.sportIndex').screenshot(path=out/(label+'-card-'+engine+'.png'))
        scan()
    def login():
        p.fill('#email','qa@example.invalid')
        p.fill('#password','fake-for-local-test')
        p.click('#submit')
    p.add_init_script('window.copied=[];Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>window.copied.push(t)}})')
    p.goto(url+'?sample=1&sport=Basketball&via=sleeper-basketball')
    p.wait_for_selector('#demoBar')
    assert '27–13–0' in p.inner_text('#stats')
    assert not p.is_visible('#previewSports')
    assert not p.is_visible('#share') and not p.is_visible('#connections') and not p.is_visible('#plan')
    assert not p.is_visible('[data-page=intel]') and not p.is_visible('[data-page=playoffs]')
    p.click('#reset')
    p.click('[data-page=champions]')
    assert p.locator('.title').count()==3
    layouts('sample')
    p.click('[data-page=seasons]')
    p.click('[data-year="2024"]')
    assert p.input_value('#year')=='2024' and p.locator('details.season').count()==3
    p.click('#demoBar a')
    p.wait_for_selector('#signup[aria-pressed=true]')
    assert not calls and 'via=sleeper-basketball' in p.url
    assert 'ct=LockerSleeperBasketballDec26' in p.get_attribute('#planApp','href')
    layouts('signup')
    login()
    p.wait_for_selector('#confirmNotice')
    assert not p.is_visible('#dashboard') and p.input_value('#password')==''
    assert calls==['/auth/v1/signup'],calls
    p.click('#resend')
    assert 'minute' in p.inner_text('#loginError') and len(calls)==1
    p.goto(url+'?code=synthetic&via=instagram')
    p.wait_for_selector('#confirmNotice')
    assert p.url==url and not p.is_visible('#dashboard')
    layouts('confirmed')
    p.goto(url+'?callback=1#error=expired')
    p.wait_for_selector('#loginError')
    assert p.url==url
    p.fill('#email','qa@example.invalid')
    p.click('#resend')
    p.wait_for_selector('#confirmNotice')
    assert calls[-1]=='/auth/v1/resend'
    p.goto(url)
    calls.clear()
    assert not calls
    print(engine,'loaded',errors)
    layouts('login')
    fail.add('login');login();p.wait_for_selector('#loginError')
    assert not p.is_visible('#dashboard')
    fail.clear();login();p.wait_for_selector('#dashboard')
    assert '21–10–1' in p.inner_text('#stats')
    assert p.evaluate('localStorage.length+sessionStorage.length')==0
    p.wait_for_selector('.sportIndex .indexNumber')
    assert p.inner_text('.indexNumber')=='4,251' and 'Top 12%' not in p.inner_text('.sportIndex')
    assert p.input_value('.sportIndex select')=='Football'
    layouts('career')
    p.click('.indexDetails summary')
    assert p.locator('.indexFactor').count()==4 and '500 eligible managers' in p.inner_text('.indexDetails')
    layouts('index')
    p.select_option('.sportIndex select','Basketball')
    assert 'basketball rating needs verified' in p.inner_text('.sportIndex') and not p.locator('.indexNumber').count()
    assert p.input_value('#sport')==''
    p.select_option('#sport','Football')
    assert p.inner_text('.indexSport')=='Football' and p.inner_text('.indexNumber')=='4,251'
    p.select_option('#league','a')
    p.select_option('#year','2022')
    assert '2 verified league seasons' in p.inner_text('.sportIndex')
    assert calls.count('/functions/v1/my-locker-v2')==1
    p.click('#reset')
    fail.update({'seasons','linked'})
    p.click('#refresh')
    p.wait_for_selector('.indexLive')
    assert p.inner_text('.indexNumber')=='4,251' and p.inner_text('.liveResult b')=='5,000'
    assert '4–2–1' in p.inner_text('.liveResult') and 'Week 8' in p.inner_text('.liveResult')
    p.click('.indexLive summary')
    assert 'season is in progress' in p.inner_text('.indexLive')
    p.click('.indexLive button')
    p.wait_for_selector('.indexLive')
    p.click('.indexSeasons>summary')
    seasons=p.locator('.indexSeasons .indexSeason')
    assert seasons.count()==2
    seasons.first.locator('summary').click()
    assert 'Old <b>West</b>' in seasons.first.inner_text() and 'Confirm the original' in seasons.first.inner_text()
    assert not seasons.first.locator('summary b').count()
    assert 'Coach' not in p.text_content('#socialTools') and 'Old <b>West</b>' not in p.text_content('#shareText')
    layouts('season-index')
    imports=calls.count('/functions/v1/import-sleeper-v2')
    seasons.first.locator('button').click()
    p.wait_for_selector('#sleeperName')
    assert p.locator('#sleeperName').evaluate('el=>el.readOnly && el.value==="Coach"')
    assert 'Coach' not in p.url and not p.is_visible('#verifyName')
    seasons.last.locator('summary').click()
    seasons.last.locator('button').click()
    assert '@Roster is already verified' in p.inner_text('#connectSteps') and not p.is_visible('#sleeperName')
    assert calls.count('/functions/v1/import-sleeper-v2')==imports
    seasons.first.locator('button').click()
    p.click('#connectSteps .primary')
    p.wait_for_selector('#verifyName')
    seasons.last.locator('button').click()
    assert 'Verify @Coach' in p.inner_text('#connectSteps') and calls.count('/functions/v1/import-sleeper-v2')==imports+1
    p.once('dialog',lambda d:d.accept())
    p.get_by_text('Start over',exact=True).click()
    assert p.input_value('#sleeperName')==''
    p.click('#connections')
    p.select_option('.sportIndex select','Baseball')
    assert p.locator('.formatScore b').all_inner_texts()==['1','10,000']
    assert 'Rotisserie' in p.text_content('.sportIndex') and 'Categories' in p.text_content('.sportIndex')
    assert 'needs verified' not in p.inner_text('.sportIndex') and not p.locator('.indexLive,.indexNumber').count()
    assert 'Coach' not in p.text_content('.sportIndex')
    p.click('.indexSeasons>summary')
    seasons.first.locator('summary').click()
    assert 'Scored separately' in seasons.first.inner_text() and not seasons.first.locator('button').count()
    layouts('formats')
    fail.clear()
    fail.add('index-error')
    p.click('#refresh')
    p.wait_for_selector('.indexContent')
    p.get_by_text('FantasyIndex couldn’t load.',exact=False).wait_for()
    assert '21–10–1' in p.inner_text('#stats')
    fail.clear()
    assert not p.locator('#recovered').count()
    canonical=(p.inner_text('#stats'),p.text_content('#shareText'))
    fail.add('archive')
    p.click('#refresh')
    p.wait_for_selector('#recovered')
    assert p.locator('#recovered details').count()==3
    assert 'Wrong profile' not in p.content() and not p.locator('#recovered strong b').count()
    assert canonical==(p.inner_text('#stats'),p.text_content('#shareText'))
    assert 'Past Field' not in p.text_content('#socialTools')
    assert '2018' not in p.text_content('#year')
    p.locator('#recovered summary').first.click()
    assert 'Through Week 2' in p.inner_text('#recovered') and '1–1–0' in p.inner_text('#recovered')
    assert 'The <b>Runners</b>' in p.inner_text('#recovered')
    assert '97.25' in p.inner_text('#recovered') and '1st' not in p.inner_text('#recovered')
    assert '77–0–0' not in p.text_content('#recovered')
    layouts('recovered')
    p.click('[data-page=seasons]')
    p.locator('#recovered summary').last.click()
    assert '1st' in p.inner_text('#recovered')
    p.select_option('#year','2022')
    assert p.locator('#recovered details').count()==1
    p.click('#reset')
    p.select_option('#sport','Basketball')
    assert not p.locator('#recovered').count()
    p.click('#reset')
    p.click('[data-page=career]')
    assert p.evaluate('localStorage.length+sessionStorage.length')==0
    fail.add('credit')
    p.click('#refresh')
    p.wait_for_selector('#recovered')
    assert '23–12–1' in p.inner_text('#stats') and '2 recovered seasons' in p.inner_text('#notice')
    assert 'Wrong profile' not in p.content() and 'History since 2016' in p.inner_text('#detail')
    assert canonical[1]==p.text_content('#shareText') and 'Old Arena' not in p.text_content('#socialTools')
    assert '2016' in p.text_content('#year') and '2018' not in p.text_content('#year')
    p.locator('#recovered summary').last.click()
    assert '350.5' in p.inner_text('#recovered') and 'Championship' in p.inner_text('#recovered')
    layouts('credited')
    p.click('[data-page=champions]')
    assert p.locator('.title').count()==2 and 'Recovered' in p.inner_text('#content')
    assert not p.locator('.title b').count()
    p.select_option('#league','private:football:series')
    assert '2–2–0' in p.inner_text('#stats') and p.locator('.title').count()==1
    assert 'Old Arena' in p.inner_text('.title') and '2026' not in p.inner_text('.title')
    assert not p.is_visible('#socialTools') and not p.text_content('#shareText')
    p.click('[data-page=records]')
    assert '202.75' in p.inner_text('[data-record=pfMax]') and '2 tied' in p.inner_text('[data-record=pfMax]')
    assert '350.5' not in p.inner_text('#content')
    assert '101.38 PPG' in p.inner_text('[data-record=season_ppg]')
    assert '1 win' in p.inner_text('[data-record=season_wins]') and '50%' in p.inner_text('[data-record=season_rate]')
    assert not p.locator('[data-record=season_win_streak]').count()
    p.select_option('#year','2026')
    assert '1–1–0' in p.inner_text('#stats') and '202.75' in p.inner_text('[data-record=pfMax]')
    p.click('[data-page=career]')
    assert not p.is_visible('#socialTools') and not p.text_content('#shareText')
    assert 'Final pending' in p.inner_text('#content')
    p.click('#out')
    assert 'Past Field' not in p.content() and 'Old Arena' not in p.content()
    fail.clear();fail.add('archive-error')
    with p.expect_response(lambda response:'/personal_season_archive?' in response.url):
        login()
    p.wait_for_selector('#stats')
    assert not p.locator('#recovered').count() and canonical==(p.inner_text('#stats'),p.text_content('#shareText'))
    fail.clear();fail.update({'archive-delay','index-wait'})
    p.click('#refresh')
    p.wait_for_selector('#stats')
    for _ in range(100):
        if pending and delayed_index:break
        p.wait_for_timeout(15)
    assert pending and delayed_index
    assert 'Checking your rating' in p.inner_text('.sportIndex')
    p.click('#out')
    owner='01234567-89ab-4def-8000-000000000002'
    fail.clear();login();p.wait_for_selector('#dashboard')
    pending.pop().fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps([
        dict(profile_id=uid,sport='football',provider='nfl',team_name='Old',league_name='Private Team',season=2015,evidence_type='participation')]))
    delayed_index.pop().fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body='{"sport_indices":[]}')
    p.wait_for_selector('.indexNumber')
    assert p.inner_text('.indexNumber')=='4,251'
    p.click('[data-page=seasons]')
    assert 'Private Team' not in p.content() and 'newmanager' in p.inner_text('#handle')
    p.click('#out')
    owner=uid
    login();p.wait_for_selector('#dashboard')
    fail.add('sports')
    payload,extras=sports_sample()
    p.click('#refresh')
    p.wait_for_selector('#sport option[value=Baseball]',state='attached')
    p.click('[data-page=career]')
    p.select_option('.sportIndex select','Hockey')
    assert 'hockey rating needs verified' in p.inner_text('.sportIndex')
    p.select_option('.sportIndex select','Baseball')
    assert 'baseball rating needs verified' in p.inner_text('.sportIndex')
    assert '13–6–1' in p.inner_text('#stats')
    p.click('[data-page=seasons]')
    p.set_viewport_size(dict(width=390,height=844))
    p.select_option('#sport','Baseball')
    p.click('.season summary')
    assert '94–57–9' in p.inner_text('#stats') and '3rd' in p.inner_text('#stats')
    assert 'Head-to-head' not in p.inner_text('#content') and 'Points for' not in p.inner_text('#content')
    assert 'Category W–L–T' in p.inner_text('.breakdown') and '94–57–9' in p.inner_text('.breakdown')
    assert not p.is_visible('#share')
    p.locator('.filters').evaluate('el=>el.scrollIntoView()')
    p.screenshot(path=out/('baseball-categories-'+engine+'.png'))
    extras[0]['career_record_format_evidence']=dict(evidence_version='format-evidence-v1',format_subtype='most_categories',
        opponent_wins=12,opponent_losses=7,opponent_ties=1)
    p.click('#refresh')
    p.get_by_text('Most categories',exact=True).first.wait_for()
    p.click('.season summary')
    assert 'Matchup W–L–T' in p.inner_text('.breakdown') and '12–7–1' in p.inner_text('.breakdown')
    assert not any(s in p.inner_text('#content') for s in ['Category W–L–T','Points for','Points against','Differential'])
    assert '12–7–1' in p.inner_text('#stats') and not p.is_visible('#share')
    p.locator('.filters').evaluate('el=>el.scrollIntoView()')
    p.screenshot(path=out/('baseball-most-categories-'+engine+'.png'))
    p.click('#reset')
    assert '13–6–1' in p.inner_text('#stats') and '67.5%' in p.inner_text('#stats')
    p.select_option('#sport','Hockey')
    p.click('.season summary')
    assert '13–6–1' in p.inner_text('#stats') and '67.5%' in p.inner_text('#stats')
    assert '1,892.5' in p.inner_text('.breakdown') and '+169.25' in p.inner_text('.breakdown')
    assert 'Diamond League' not in p.inner_text('#content')
    p.locator('.filters').evaluate('el=>el.scrollIntoView()')
    p.screenshot(path=out/('hockey-h2h-'+engine+'.png'))
    p.click('[data-page=records]')
    assert '+169.25' in p.inner_text('[data-record=diffMax]')
    p.select_option('#sport','Baseball')
    assert not p.is_visible('[data-record=pfMax]')
    p.click('[data-page=career]')
    p.click('#reset')
    payload,extras=sample()
    fail.clear()
    p.click('#refresh')
    p.wait_for_selector('#sport option[value=Football]',state='attached')
    p.click('#previewSports')
    p.set_viewport_size(dict(width=390,height=844))
    p.fill('#previewLookup','https://other.example/fantasy/league/abc012345678')
    p.click('#sportsPanel .primary')
    p.wait_for_selector('#sportsPanel .alert')
    assert '/functions/v1/import-fantrax-v2' not in calls
    fail.add('html')
    p.fill('#previewLookup','https://www.fantrax.com/newui/fantasy/league/abc012345678/home?code=discard')
    p.click('#sportsPanel .primary')
    p.wait_for_selector('#sportsPanel li')
    assert 'Big <League>' in p.inner_text('#sportsPanel') and '<b>Club</b>' in p.inner_text('#sportsPanel')
    assert 'test-secret' not in p.content()
    fail.clear()
    p.fill('#previewLookup','abc012345678')
    p.click('#sportsPanel .primary')
    p.wait_for_selector('#sportsPanel li')
    p.locator('#sportsPanel').evaluate('el=>el.scrollIntoView()')
    p.screenshot(path=out/('baseball-preview-'+engine+'.png'))
    p.select_option('#previewSport','hockey')
    assert 'Big <League>' not in p.inner_text('#sportsPanel')
    p.select_option('#previewProvider','fleaflicker')
    assert not p.input_value('#previewLookup')
    p.fill('#previewLookup','32456')
    fail.add('no league')
    p.click('#sportsPanel .primary')
    p.wait_for_selector('#sportsPanel .alert')
    assert 'private service error' not in p.content()
    fail.clear()
    p.click('#sportsPanel .primary')
    p.wait_for_selector('#sportsPanel li')
    assert 'Winter League' in p.inner_text('#sportsPanel') and 'Hockey · 2 leagues' in p.inner_text('#sportsPanel')
    assert 'test-secret' not in p.content() and '32456' not in p.url
    assert 'Hockey' not in p.inner_text('#sport') and '21–10–1' in p.inner_text('#stats')
    p.locator('#sportsPanel').evaluate('el=>el.scrollIntoView()')
    p.screenshot(path=out/('hockey-preview-'+engine+'.png'))
    fail.add('long name')
    p.click('#sportsPanel .primary')
    p.wait_for_selector('#sportsPanel li')
    layouts('sportsPreview')
    fail.clear()
    p.click('#previewSports')
    assert not p.text_content('#sportsPanel')
    assert p.evaluate('localStorage.length+sessionStorage.length')==0
    p.click('#share summary');p.click('#copySummary')
    assert '21–10–1' in p.inner_text('#shareText')
    assert p.evaluate('window.copied')==[p.inner_text('#shareText')]
    assert not any(s in p.inner_text('#shareText') for s in ['sundaymanager','Sunday North','High Court','Home Team','@'])
    p.wait_for_selector('#saveCard:enabled')
    assert '21–10–1' in p.get_attribute('#card','aria-label')
    assert 'sundaymanager' not in p.get_attribute('#card','aria-label')
    with p.expect_download() as saved:p.click('#saveCard')
    from struct import unpack
    image=out/('career-card-'+engine+'.png')
    saved.value.save_as(image)
    assert unpack('>II',image.read_bytes()[16:24])==(1080,1350)
    p.check('#withName')
    p.wait_for_selector('#saveCard:enabled')
    assert '@sundaymanager' in p.get_attribute('#card','aria-label')
    layouts('card')
    p.click('#invites summary')
    p.select_option('#inviteSeason',label='Sunday North · 2023 · Football')
    p.click('#commissioner')
    p.locator("#inviteResult").filter(has_text="Only the verified").wait_for()
    assert not p.is_visible('#commTools')
    p.click('#rival')
    p.wait_for_selector('#inviteURL')
    rivalry=p.input_value('#inviteURL')
    assert rivalry.startswith('https://fantasylockerapp.com/locker/?start=1&via=league#play=rival.')
    assert not any(s in rivalry for s in ('sundaymanager','Sunday','2023','qa@example'))
    assert not p.is_checked('#includeStat') and '17–8–1' not in p.inner_text('#inviteCaption')
    p.check('#includeStat')
    assert '17–8–1' in p.inner_text('#inviteCaption') and p.input_value('#inviteURL')==rivalry
    p.click('#copyLink')
    assert p.evaluate('window.copied.at(-1)')==rivalry
    fail.add('comm')
    p.click('#commissioner')
    p.wait_for_selector('#leagueInvite')
    p.select_option('#prompt','streak')
    p.click('#leagueInvite')
    p.wait_for_selector('#inviteURL')
    leagueLink=p.input_value('#inviteURL')
    assert 'via=commissioner#play=streak.' in leagueLink
    assert not p.is_checked('#includeStat')
    p.check('#includeStat')
    assert '6 wins' in p.inner_text('#inviteCaption')
    p.click('#copyInvite')
    assert p.evaluate('window.copied.at(-1)').endswith(leagueLink)
    layouts('invites')
    fail.clear()
    p.click('#leagueInvite')
    p.locator("#inviteResult").filter(has_text="Only the verified").wait_for()
    assert not p.is_visible('#inviteURL') and not p.input_value('#inviteURL')
    p.select_option('#year','2023')
    assert not p.is_checked('#withName') and 'sundaymanager' not in p.get_attribute('#card','aria-label')
    p.click('#share summary')
    p.wait_for_selector('#saveCard:enabled')
    assert '10–3–0' in p.get_attribute('#card','aria-label')
    p.click('#share summary')
    assert '10–3–0' in p.inner_text('#stats') and not p.is_visible('#copySummary')
    p.click('#reset')
    for page in ['champions','records','seasons']:
        p.click('[data-page='+page+']')
        if page=='champions':assert p.locator('.title').count()==1
        if page=='seasons':
            assert p.locator('details.season').count()==3
            p.locator('.season summary').first.click()
        if page=='records':
            p.click('[data-record=season_win_streak] summary')
            assert '6 games' in p.inner_text('[data-record=season_win_streak]')
            assert '8 games' in p.inner_text('[data-record=cross_season_win_streak]')
            assert '282.75' in p.inner_text('[data-record=diffMax]')
        layouts(page)
    p.select_option('#sport','Football')
    assert '17–8–1' in p.inner_text('#stats') and '67.3%' in p.inner_text('#stats')
    p.select_option('#league','a');p.select_option('#sport','Basketball')
    assert p.input_value('#league')=='' and '4–2–0' in p.inner_text('#stats')
    assert 'The Home Team' in p.inner_text('#content') and 'Sunday North' not in p.inner_text('#content')
    p.click('#reset')
    exercise(p,fail,layouts)
    fail.add('honors');p.click('#refresh');p.wait_for_selector('#failure')
    assert p.locator('.title,.season').count()==0
    fail.clear();fail.add('pa');p.click('#retry');p.wait_for_selector('#dashboard')
    assert 'Points against' in p.inner_text('#notice')
    fail.clear();p.click('#out');p.wait_for_selector('#entry')
    assert 'sundaymanager' not in p.inner_text('body') and p.input_value('#password')==''
    p.wait_for_function("document.querySelector('#submit').disabled===false")
    def visit(link):
        p.goto(url+'?'+link.split('?',1)[1])
        p.wait_for_selector('#inviteWelcome')
        p.click('#signin')
        login()
        p.wait_for_selector('#inviteMatch')
    p.goto(url+'?'+rivalry.split('?',1)[1])
    p.wait_for_selector('#inviteWelcome')
    assert 'Claim your rivalry' in p.text_content('#inviteTitle')
    p.wait_for_selector('#signup[aria-pressed=true]')
    login()
    p.wait_for_selector('#confirmNotice')
    assert 'invitation' in p.inner_text('#confirmNotice')
    assert p.input_value('#password')=='' and 'play=rival' in p.url
    # The email callback is deliberately separate. The initiating tab can sign in after confirmation.
    login()
    p.wait_for_selector('#joinOpen')
    assert 'Sunday North' in p.inner_text('#joinStatus')
    p.click('#out')
    assert p.url==url and not p.is_visible('#inviteWelcome')
    visit(leagueLink)
    p.wait_for_selector('#joinOpen')
    assert 'Winning streak' in p.inner_text('#joinTitle')
    p.click('#joinOpen')
    p.wait_for_selector('#saveCard:enabled')
    assert p.input_value('#league')=='a' and '17–8–1' in p.get_attribute('#card','aria-label')
    assert p.url==url
    p.click('#out')
    assert not p.input_value('#inviteURL') and not p.text_content('#joinStatus')
    fail.add('denied')
    visit(rivalry)
    p.locator("#joinStatus").filter(has_text="couldn’t confirm").wait_for()
    assert not p.is_visible('#joinOpen')
    p.click('#out')
    fail.clear()
    visit(rivalry[:-1]+('1' if rivalry[-1]=='0' else '0'))
    p.wait_for_selector('#joinOpen')
    assert 'Connect Sleeper' in p.inner_text('#joinOpen') and p.input_value('#league')==''
    p.click('#joinDismiss')
    assert not p.is_visible('#inviteMatch')
    p.click('#out')
    fail.add('auth');login();p.wait_for_selector('#loginError')
    assert not p.is_visible('#dashboard') and '/auth/v1/logout' in calls
    # A delayed response from the previous session must never fill the next manager's Locker.
    fail.clear();fail.add('wait');login();p.wait_for_selector('#wait')
    for _ in range(100):
        if pending:break
        p.wait_for_timeout(15)
    assert pending
    p.click('#out');p.wait_for_selector('#entry')
    fail.clear()
    owner='01234567-89ab-4def-8000-000000000001'
    old=payload
    payload=dict(version='career-honors-v1',trophy_room=dict(version='trophy-room-v1',seasons=[],leagues=[],personal_bests=[],summary=dict(season_count=0,games=0,league_count=0,year_count=0)))
    login();p.wait_for_selector('#dashboard')
    pending.pop().fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(old))
    p.wait_for_selector('#content .empty')
    assert p.inner_text('#handle')=='@newmanager'
    assert 'No history here yet' in p.inner_text('#content')
    assert 'Sunday North' not in p.text_content('body') and 'sundaymanager' not in p.text_content('body')
    p.wait_for_selector('#sleeperName')
    fail.add('seasons')
    p.click('#refresh')
    p.wait_for_selector('.indexLive')
    assert p.is_visible('#sleeperName') and p.is_visible('#content .empty') and not p.is_visible('#stats')
    fail.clear()
    p.click('#refresh')
    p.wait_for_selector('#sleeperName')
    p.wait_for_selector('.sportIndex',state='detached')
    layouts('connect')
    fail.add('long')
    p.fill('#sleeperName','@Coach');p.click('#connectSteps .primary')
    p.wait_for_selector('#connectionMessage.alert')
    assert not p.is_visible('#verifyName') and 'FL012' not in p.inner_text('body')
    fail.clear()
    p.click('#connectSteps .primary')
    p.wait_for_selector('#verifyName')
    assert p.is_disabled('#previewSports')
    p.locator('.codeRow button').first.click()
    assert p.evaluate('window.copied.at(-1)')=='CoacA2B3C4D5'
    assert p.is_disabled('#refresh')
    layouts('verify')
    for case,words in [('expired','Code expired'),('wrong','different Sleeper account'),('duplicate','Already linked'),('pending','hasn’t shown')]:
        fail.clear();fail.add(case)
        p.click('#verifyName')
        p.wait_for_selector('#connectionMessage.alert')
        assert words in p.inner_text('#connectionMessage')
        if case=='expired':
            assert p.is_disabled('#verifyName')
            p.once('dialog',lambda d:d.accept())
            p.get_by_text('Start over',exact=True).click()
            p.fill('#sleeperName','Coach');p.click('#connectSteps .primary')
            p.wait_for_selector('#verifyName')
    fail.clear();p.click('#verifyName')
    p.get_by_text('Check original username',exact=True).wait_for()
    fail.add('restoring')
    p.click('#verifyName');p.wait_for_selector('#connectionMessage.alert')
    assert 'isn’t visible yet' in p.inner_text('#connectionMessage')
    fail.clear();fail.add('linked')
    p.click('#verifyName')
    p.wait_for_selector('#notice .success')
    assert 'pending' in p.inner_text('#notice') and 'CoacA2B3C4D5' not in p.text_content('body')
    p.get_by_text('Refresh import',exact=True).click()
    p.get_by_text('History refreshed.',exact=False).wait_for()
    assert p.evaluate('localStorage.length+sessionStorage.length')==0
    p.reload();p.wait_for_selector('#entry')
    assert not p.is_visible('#dashboard') and p.input_value('#password')==''
    assert not errors,errors
    print(engine,'PASS')
    p.close()
with sync_playwright() as pw:
    for browser,engine in [(pw.chromium.launch(executable_path=os.getenv('CHROME_BIN')),'chrome'),(pw.webkit.launch(),'webkit')]:
        run(browser,engine)
        browser.close()
server.shutdown()
