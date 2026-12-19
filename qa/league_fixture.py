"""Offline service contracts for the browser. All identities and results are synthetic."""
def leagues(path,b,answer,fail):
    record=dict(wins=4,losses=2,ties=0)
    if path.endswith('/playoff-race'):
        if 'denied' in fail:return answer(dict(error='Verify ownership'),403)
        season={'90002':2024,'90001':2023,'90000':2022}[b['league_id']]
        if b.get('cup_eligibility'):
            assert set(b)=={'league_id','cup_eligibility'}
            return answer(dict(eligible=season==2024 and 'cup' in fail))
        week=b.get('week',8)
        teams=[dict(id=1,name='My team'),dict(id=2,name='Rockets')]
        odds=[dict(**t,record=record,chance=52,seeds=[52,48],
            scenario=dict(week=week+1,opponentID=3-t['id'],status='open',ifWin=85,ifLoss=25,winsToSecure=2,paths=[])) for t in teams]
        cup=None
        if season==2024 and 'cup' in fail and b.get('include_cup'):
            cup=dict(eligible=True,status='final',participants=2,start=9,end=9,completed=1,
              rows=[dict(id=i,name=name,rank=i,total=116-i,weeks=[dict(week=9,score=116-i,total=116-i,rank=i)])
                for i,name in [(1,'My team'),(2,'Cup rival')]])
        if 'final' in fail or cup:
            for t in odds:
                t.pop('scenario')
                t['nearMiss']=dict(status='close',game=dict(week=4,opponentID=3-t['id'],score=102,against=102.9,after=102.91,
                    added=0.91,bestSeed=1,worstSeed=1,record=dict(wins=5,losses=1,ties=0),extra=False)) if t['id']==1 else dict(status='out')
        schedules=[dict(teamID=t['id'],replays=[dict(name=x['name'],scheduleID=x['id'],actual=record,replay=record,
            weeks=[dict(week=2,score=110,actualAgainst=80,actualResult='W',replayAgainst=130,replayResult='L')]) for x in teams]) for t in teams]
        estimate=season==2024 and 'estimate' in fail
        if estimate:
            assert 'week' not in b
            schedules=[]
        return answer(dict(model='standings-coinflip-v1' if estimate else None,
            scheduleIssue='Weekly scores conflict with the standings.' if estimate else None,version='playoff-race-v1',league='Sunday North',season=season,ownerID=1,pro='free' not in fail,
            cup=cup,through=week,completed=8,start=1,end=8 if 'final' in fail or cup else 24 if season==2024 else 12,spots=1,median=False,issue=None,runs=5000,change=2,teams=teams,
            outlooks=odds,timeline=[dict(week=week,chance=52,record=record)],schedules=schedules))
    if path.endswith('/locker-league'):
        action=b['action']
        if action=='membership':
            assert set(b)=={'action'}
            if 'unknown' in fail:return answer(dict(error='Cannot verify'),503)
            if 'free' in fail:return answer(dict(plan='free',test=False))
            if 'paid' in fail:return answer(dict(plan='pro',test=False))
            return answer(dict(plan='founder',test=True))
        if action=='baseball':
            assert 'record_id' not in b
            return answer(dict(leagues=[],season=2027,partial=False))
        if action=='stories':
            return answer(dict(week=7,items=[dict(kind='Trade',lines=['Team B received Example Receiver'])],
              pro=True,injuries=[dict(name='Example injured',team='Sunday North',status='Out')],
              targets=[dict(name='Example target',team='Team B',points=22)],catalogAvailable=True))
        if action=='standings':
            return answer(dict(pro=True,rows=[dict(**record,mine=True,name='Team A',pf=699,pa=602,rate=.667)],matches=[dict(first='Team A',second='Team B',round=1)]))
        if action=='trade':
            return answer(dict(through=8,last=17,max=18,offers=[],choices=[dict(id='1',mine=True,name='Player A'),dict(id='2',mine=False,name='Player B')]))
        if action=='compare':
            assert b['first']==8 and b['last']==17 and b['kept']==['1'] and b['wanted']==['2']
            return answer(dict(comparable=1,kept=0,wanted=14,results=[dict(week=8,kept=0,wanted=14)]))
    if path.endswith('/my-locker-v2'):
        if 'first_pickups' in b:
            return answer(dict(through=8,kept=[dict(name='First player',pickup_week=1,ownership=dict(leagues=10,rostered=2),moves=[],weeks=[],total=0)],cards=[],missing_weeks=[],show_teams=False))
        if 'free' in fail:return answer(dict(error='Pro is required for league and rivalry comparisons.'),403)
        if b['library']['kind']=='rivalries':
            return answer(dict(version='historical-library-v1',rivalries=[dict(id='one',opponent=dict(name='Opponent name'),record_ids=['r1'])]))
        return answer(dict(version='historical-library-v1',evidence=[dict(season=2023,period=2,league_name='Sunday North',phase='regular',outcome='win',points_for=123,points_against=87,evidence=dict(record_id='r1'))]))
    if path.endswith('/league-wrapped'):
        assert b['action']=='preview'
        slides=[dict(kind='opening',title='Season highlights',value='All year',detail='One season',evidence=[dict(record_id=b['record_id'])]),
            dict(kind='closing',title='Final finish',value='Champion',detail='Won it all',evidence=[dict(record_id=b['record_id'])])]
        return answer(dict(story=dict(id=b['record_id'],schema_version='league-wrapped-v1',year=2023,scope='personal_recorded',access='preview',slides=slides)))
    return answer({},404)

def exercise(p,fail,layouts):
    tab=lambda name:p.click('[data-page='+name+']')
    tool=lambda name:p.click('[data-tool='+name+']')
    def expect(text):
        p.get_by_text(text,exact=False).filter(visible=True).first.wait_for(state='visible')
    def click(text):
        p.get_by_text(text,exact=True).filter(visible=True).first.click()
    def field(label,value):
        p.get_by_label(label,exact=True).select_option(value)
    assert p.inner_text('#plan')=='Founding Member · Test'
    p.click('#plan')
    assert 'test access' in p.inner_text('#planInfo')
    assert not p.is_visible('#planApp')
    p.click('#plan')
    tab('playoffs')
    expect('Week 9 scenarios')
    assert '52.0%' in p.inner_text('#content')
    click('Playoff seasons and rounds won')
    expect('Won Round 2')
    field('Results through','6')
    expect('Week 7 scenarios')
    layouts('odds')
    click('Schedule swap');click('Rockets')
    expect('1 comparable week')
    click('League')
    expect('Gold shows')
    layouts('swap')
    fail.add('free');field('Results through','7')
    expect('Pro and Founding Members')
    assert not p.get_by_role('button',name='League',exact=True).count()
    fail.add('denied');field('League season','r0')
    expect('Verify ownership')
    assert not p.locator('.leagueTable').count()
    fail.clear();click('Try again');expect('Schedule swap');click('Playoff odds')
    expect('Week 9 scenarios')
    fail.add('final')
    field('Results through','6')
    expect('Scenarios begin')
    assert not p.locator('.finishCard').count()
    field('Results through','8')
    expect('Shoulda, Coulda, Woulda')
    expect('+0.91 pts')
    click('Copy my replay')
    assert 'Week 4 vs Rockets' in p.evaluate('window.copied.at(-1)') and 'One game' not in p.evaluate('window.copied.at(-1)')
    layouts('miss')
    click('League')
    expect('No single loss')
    p.locator('.finishOpen summary').first.click()
    expect('Seed #1 in the replay')
    layouts('missleague')
    click('Copy league recap')
    assert 'Rockets · One game' in p.evaluate('window.copied.at(-1)')
    fail.add('free')
    field('League season','r1')
    expect('Copy my replay')
    assert 'No single loss' not in p.inner_text('#content') and not p.locator('.finishOpen').count()
    fail.clear()
    field('Sport','Basketball')
    expect('Week 9 scenarios')
    assert p.get_by_label('League season',exact=True).input_value()=='r2'
    tab('intel');expect('Team A · You')
    tool('pickups');expect('First player');expect('Sleeper reports individual player scores')
    assert p.get_by_label('League season',exact=True).input_value()=='r2'
    tool('odds');expect('Week 9 scenarios')
    tool('swap');expect('Rockets')
    assert not p.locator('[data-tool=cup]').count()
    fail.add('estimate')
    tool('odds');expect('Standings-based estimate');expect('50/50')
    assert not p.get_by_label('Results through',exact=True).count()
    tool('swap');expect('Weekly scores conflict')
    assert 'Rockets' not in p.inner_text('#content')
    fail.clear()
    fail.update(['cup','free'])
    tab('playoffs');expect('Your Cup scores')
    assert 'Cup rival' not in p.inner_text('#content')
    tab('intel');tool('cup');expect('Your Cup scores')
    assert 'Cup rival' not in p.inner_text('#content')
    layouts('cup')
    fail.clear()
    field('Sport','Football');expect('Team A · You')
    assert 'Redemption Cup' not in p.inner_text('#content')
    p.click('#reset')
    tab('intel');expect('Team A · You');expect('Playoff bracket')
    layouts('standings')
    tool('stories');expect('Example target');expect('Example injured');expect('Team B received')
    tool('vs');expect('Opponent name');click('Opponent name');expect('W1')
    fail.add('free');tool('vs');expect('Pro is required')
    assert 'Opponent name' not in p.inner_text('#content')
    assert p.is_visible('.vsBanner.locked')
    click('View membership')
    assert p.is_visible('#planInfo')
    p.click('#checkPlan')
    p.wait_for_selector('#plan[data-tier=free]')
    p.click('#plan')
    assert p.is_visible('#planApp') and p.is_visible('#restoreHelp')
    layouts('free')
    fail.clear();fail.add('unknown');p.click('#checkPlan')
    p.wait_for_selector('#plan[data-tier=unknown]')
    assert 'Plan unavailable' in p.inner_text('#plan')
    fail.clear();fail.add('paid');p.click('#refresh')
    p.wait_for_selector('#plan[data-tier=pro]')
    assert p.inner_text('#plan')=='Pro'
    expect('Opponent name')
    fail.clear();tool('pickups');expect('First player');expect('20% · 2/10')
    click('Under 30%');expect('First player')
    tool('trade');expect('No outgoing rejections')
    field('Players you kept','1');field('Players you wanted','2');field('First full week after rejection','8')
    click('Compare points');expect('14 more points')
    layouts('whatif')
    tool('wrap');click('Open Season Wrap');expect('Season highlights');click('Next');expect('Won it all')
    with p.expect_download() as event:click('Download story image')
    assert event.value.suggested_filename=='FantasyLocker-2023-2.png'
    assert event.value.path().read_bytes()[16:24]==bytes.fromhex('0000043800000780')
    layouts('wrapped')
    tool('baseball');click('Check Sleeper baseball');expect('No 2027 baseball leagues')
    assert '60–57' not in p.inner_text('#content')
    tab('career')
