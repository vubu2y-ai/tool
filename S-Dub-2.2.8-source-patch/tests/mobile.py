import os,sys,zipfile,json
from playwright.sync_api import sync_playwright
apk=zipfile.ZipFile(sys.argv[1])
def read(s):return apk.read("assets/"+s).decode()
files='page-hook bridge defaults segments youtube site dsp buffer voice-fingerprint voice-library preview content mobile'.split()
joined='\n;\n'.join(read('sdub/'+name+'.js') for name in files)
js="""window.events=[];window.SDubPort={postMessage(msg){let m=JSON.parse(msg);events.push(m.message);setTimeout(()=>this.onmessage({data:JSON.stringify({id:m.id,result:m.message.type==='userSubsGet'?{}:{}})}),0)}};
(function(sessionPrefix){if(self!==top || !window.SDubPort)return;
"""+joined+"\n;\n"+read('player.js')+"\n;\n})('');"
count=0
def check(expr):
    global count
    assert page.evaluate(expr),expr
    count+=1
def wait(expr):
    global count
    for _ in range(60):
        if page.evaluate(expr):break
        page.wait_for_timeout(50)
    else: raise AssertionError(expr)
    count+=1
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    page=b.new_page(viewport={'width':390,'height':810})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    data=dict(playerAds=[1],adPlacements=[2],adSlots=[3],captions=dict(url='api/timedtext?pot=test&fmt=json3'),streamingData=dict(formats=[42]),contents=[{'promotedVideoRenderer':{}},{'videoRenderer':{'id':'normal'}},{'buttonViewModel':{'label':'Hỏi AI'},'adLayoutRenderer':{}}])
    html="""<!doctype html><meta charset="utf-8"><script>
      window.ytInitialPlayerResponse=DATA;
      window.clicks=0;
      window.cmd=event=>SDubPort.onmessage({data:JSON.stringify({event})});
    </script>
    <ytm-video-with-context-renderer><h3 id="heading" style="color:black">Video</h3></ytm-video-with-context-renderer>
    <ytm-ad-slot-view-model id="promoCard">Ad</ytm-ad-slot-view-model>
    <ytm-open-app-button-renderer>Open</ytm-open-app-button-renderer>
    <ytm-mobile-topbar-renderer><button id="openapp">Mở ứng dụng</button><button id="find" aria-label="Tìm kiếm"><svg><path id="glass" fill="#000" d="M1 1h10v10z"/></svg>Tìm kiếm</button></ytm-mobile-topbar-renderer>
    <ytm-rich-item-renderer id="card"><yt-badge-shape id="badge">Được tài trợ</yt-badge-shape></ytm-rich-item-renderer>
    <div id="movie_player" style="height:100px"><video style="height:100px"></video></div>
    <button id="skip" class="ytp-skip-ad-button" onclick="clicks++">Bỏ qua</button>
    <button onclick="throw Error('bad click')">Bỏ qua</button>
    """.replace('DATA',json.dumps(data))
    def respond(r):
        if r.request.resource_type=='document':r.fulfill(content_type='text/html',body=html)
        else:r.fulfill(content_type='application/json',body=json.dumps(data))
    page.route('**/*',respond)
    page.add_init_script(js)
    page.goto('https://m.youtube.com/watch?v=X1_B0-AB12z')
    assert not errors,errors
    wait("card.getClientRects().length===0")
    check("!document.querySelector('ytm-open-app-button-renderer').getClientRects().length")
    check("!openapp.getClientRects().length && document.getElementById('find').getClientRects().length>0")
    check("document.documentElement.hasAttribute('dark')")
    check("getComputedStyle(heading).color==='rgb(241, 241, 241)'")
    check("getComputedStyle(promoCard).display==='none'")
    check("getComputedStyle(glass).fill==='rgb(241, 241, 241)'")
    check("clicks===0")
    check("!ytInitialPlayerResponse.playerAds && !ytInitialPlayerResponse.adSlots && !ytInitialPlayerResponse.adPlacements")
    check("ytInitialPlayerResponse.contents.some(x=>x.buttonViewModel?.label==='Hỏi AI' && !x.adLayoutRenderer)")
    check("ytInitialPlayerResponse.captions.url.endsWith('?pot=test&fmt=json3') && ytInitialPlayerResponse.streamingData.formats[0]===42")
    page.evaluate("badge.textContent='Video thường'")
    wait("card.getClientRects().length>0")
    page.evaluate("badge.textContent='Sponsored';skip.disabled=true;movie_player.classList.add('ad-showing')")
    wait("clicks===0 && !card.getClientRects().length")
    page.evaluate("skip.disabled=false")
    wait("clicks===1")
    page.evaluate("movie_player.classList.remove('ad-showing')")
    page.evaluate("""window.testLoad=async (path,mode)=>{
      if(mode==='json'||mode==='text'){
        const v=await (await fetch(path))[mode]();return typeof v==='string'?JSON.parse(v):v;
      }
      return await new Promise(resolve=>{const x=new XMLHttpRequest();x.open('GET',path);
        x.responseType=mode==='xhr'?'json':'text';
        x.onload=()=>resolve(mode==='xhr'?x.response:JSON.parse(x.responseText));x.send()})
    };void 0""")
    page.evaluate("cmd({type:'studio',options:{adMode:'light'}})")
    check("async()=>{const p=await testLoad('/youtubei/v1/player?key=light','json');return !!p.playerAds && !!p.captions && p.contents.some(x=>x.buttonViewModel?.label==='Hỏi AI')}")
    page.evaluate("cmd({type:'studio',options:{adMode:'medium'}})")
    check("async()=>{const p=await testLoad('/youtubei/v1/next?key=medium','json');return !!p.playerAds}")
    check("async()=>{const p=await testLoad('/youtubei/v1/player?key=medium','json');return !p.playerAds && !!p.captions}")
    page.evaluate("cmd({type:'studio',options:{adMode:'strong'}})")
    for mode in ['json','text','xhr','xhrtext']:
        check(f"async()=>{{const p=await testLoad('/youtubei/v1/player?key=t','{mode}');return !p.playerAds && p.streamingData.formats[0]===42 && p.captions.url.includes('pot=') && p.contents.length===2 && p.contents[0].videoRenderer.id==='normal' && p.contents[1].buttonViewModel?.label==='Hỏi AI' && !p.contents[1].adLayoutRenderer}}")
        check(f"async()=>!!(await testLoad('/api/timedtext','{mode}')).playerAds")
    page.evaluate("history.pushState({},'', '/shorts/X1_B0-AB12z');document.dispatchEvent(new Event('yt-navigate-finish'));cmd({type:'player',action:'filter',value:false});cmd({type:'studio',options:{theme:'light'}})")
    wait("card.getClientRects().length>0 && !document.documentElement.hasAttribute('dark')")
    check("getComputedStyle(heading).color==='rgb(15, 15, 15)'")
    check("getComputedStyle(glass).fill==='rgb(15, 15, 15)'")
    check("getComputedStyle(promoCard).display!=='none'")
    check("getComputedStyle(document.body).backgroundColor==='rgb(255, 255, 255)'")
    for mode in ['json','text','xhr','xhrtext']:
        check(f"async()=>!!(await testLoad('/youtubei/v1/player','{mode}')).playerAds")
    page.evaluate("movie_player.classList.add('ad-interrupting')")
    page.wait_for_timeout(950)
    check("clicks===1")
    page.evaluate("cmd({type:'player',action:'filter',value:true})")
    wait("clicks===2")
    assert not errors,errors
    page.close()
    # A real JS closure, mocked native network and player, no video or audio device.
    page=b.new_page(viewport={'width':360,'height':760})
    page.on('pageerror',lambda e:errors.append(str(e)))
    requests=[]
    testId='X1_B0-AB12z'
    source='https://m.youtube.com/api/timedtext?v='+testId+'&lang=en&pot=fake-test-value'
    info=dict(videoDetails=dict(videoId=testId),captions=dict(playerCaptionsTracklistRenderer=dict(captionTracks=[dict(languageCode='en',baseUrl=source)])))
    def local(r):
        if r.request.resource_type=='document':
            r.fulfill(content_type='text/html',body=html.replace(json.dumps(data),json.dumps(info))+'<ytm-pivot-bar-renderer>Menu</ytm-pivot-bar-renderer>')
        elif '/api/timedtext' in r.request.url:
            requests.append(r.request.url)
            r.fulfill(content_type='application/json',body=json.dumps(dict(events=[dict(tStartMs=0,dDurationMs=2000,segs=[dict(utf8='Please listen to the next speaker.')])])))
        else:r.abort()
    page.route('**/*',local)
    page.add_init_script(js)
    page.goto('https://m.youtube.com/watch?v='+testId)
    page.wait_for_timeout(450)
    assert not requests,requests
    check("!events.some(e=>e.type==='translate'||e.type==='synth')")
    page.evaluate('''window.v=document.querySelector('video');Object.defineProperty(v,'duration',{value:120});Object.defineProperty(v,'currentTime',{value:15.75,writable:true});
        cmd({type:'studio',options:{dock:true,speed:1.25,zoom:1.3,focus:true}});
    ''')
    check("v.playbackRate===1.25 && v.style.scale==='1.3' && movie_player.hasAttribute('data-sdub-focus')")
    check("getComputedStyle(document.querySelector('ytm-pivot-bar-renderer')).display==='none'")
    page.evaluate("cmd({type:'studio',options:{dock:false,zoom:1,focus:false,junk:1}});cmd({type:'studio',options:{jump:10}})")
    check("!movie_player.hasAttribute('data-sdub-focus') && v.currentTime===25.75 && !v.style.scale")
    check("getComputedStyle(document.querySelector('ytm-pivot-bar-renderer')).display!=='none'")
    page.evaluate("cmd({type:'studio',options:{seekMs:49000,forId:'oldid000000'}})")
    check("v.currentTime===25.75")
    page.evaluate("cmd({type:'studio',options:{seekMs:12300,forId:'X1_B0-AB12z'}});v.dispatchEvent(new Event('seeked'))")
    check("v.currentTime===12.3 && events.some(e=>e.type==='item'&&e.pos===12300&&e.duration===120000)")
    check("events.some(e=>e.type==='item'&&e.pos===12300&&e.checkpoint===true&&!e.short)")
    page.evaluate("cmd({type:'studio',options:{seekMs:25750,forId:'X1_B0-AB12z'}});cmd({type:'studio',options:{bookmark:'X1_B0-AB12z'}})")
    check("events.some(e=>e.type==='item' && e.savedAt===25 && !e.short)")
    page.evaluate("cmd({type:'studio',options:{jump:-10}});movie_player.classList.add('ad-showing');cmd({type:'studio',options:{jump:10}})")
    check("v.currentTime===15.75")
    page.evaluate("movie_player.classList.remove('ad-showing');cmd({type:'vdubToggle'})")
    wait("events.some(e=>e.type==='translate')")
    wait("events.some(e=>e.type==='status' && !e.on && e.text.includes('dịch'))||!document.documentElement.classList.contains('vdub-on')")
    assert len(requests)==2 and all('fmt=json3' in u and 'pot=fake-test-value' in u for u in requests) and any('tlang=vi' in u for u in requests),requests
    check("!events.some(e=>e.type==='synth')")
    page.evaluate('''history.pushState({},'', '/shorts/a1234567890');document.dispatchEvent(new Event('yt-navigate-finish'));
        v.style.display='none';window.other=document.createElement('video');movie_player.append(other);
        Object.defineProperty(other,'duration',{value:90});Object.defineProperty(other,'currentTime',{value:25,writable:true});
        other.dispatchEvent(new Event('loadedmetadata'));cmd({type:'studio',options:{jump:10}});
        cmd({type:'studio',options:{bookmark:'a1234567890'}})''')
    check("other.currentTime===35 && v.currentTime===15.75")
    check("events.some(e=>e.video==='a1234567890' && e.savedAt===0 && e.short)")
    check("document.documentElement.hasAttribute('data-sdub-shorts')")
    page.evaluate("history.pushState({},'', '/');document.dispatchEvent(new Event('yt-navigate-finish'))")
    check("events.filter(e=>e.type==='item').at(-1).video==='' && !document.documentElement.hasAttribute('data-sdub-shorts')")
    assert not errors,errors
    page.close()
    page=b.new_page(viewport={'width':360,'height':750},reduced_motion='reduce')
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content(read('console.html'))
    page.evaluate("window.NativeUI={postMessage:m=>window.last=JSON.parse(m)};render({id:'X1_B0-AB12z',theme:'dark',title:'Video',filter:true,position:92000,duration:200000,velocity:0},'main')")
    check("document.querySelectorAll('.grid button').length===8 && document.querySelector('[data-a=quick]')!==null")
    def tap(action):page.locator('button[data-a="'+action+'"]').first.click(timeout=2000)
    check("document.getElementById('elapsed').textContent==='1:32'")
    page.evaluate("seek.value=46000;seek.dispatchEvent(new Event('input',{bubbles:true}));seek.dispatchEvent(new Event('change',{bubbles:true}))")
    check("last.action==='scrub' && last.value.ms===46000 && last.value.id==='X1_B0-AB12z'")
    tap('files');tap('directFile')
    check("last.action==='directFile'")
    check("!panel.querySelector('[data-a=official]') && !panel.querySelector('[data-a=studio]')")
    tap('back')
    tap('jump:-10')
    check("last.action==='jump' && last.value===-10")
    tap('savePoint')
    check("last.action==='savePoint' && last.value==='X1_B0-AB12z'")
    tap('speed');tap('rate:1.5')
    check("last.action==='speed' && last.value===1.5")
    check("!Array.from(panel.querySelectorAll('button')).some(b=>b.dataset.a==='rate:8')")
    tap('advancedRate');tap('rate:8')
    check("last.action==='speed' && last.value===8")
    tap('advancedRate')
    check("!Array.from(panel.querySelectorAll('button')).some(b=>b.dataset.a==='rate:8')")
    tap('rate:1.5')
    tap('back');tap('eq');tap('eq:2')
    check("last.action==='eq' && last.value[3]===4")
    tap('back');tap('options');tap('dock')
    check("last.action==='dock'")
    tap('confirmCache');tap('back')
    check("page==='options'")
    tap('back');tap('library')
    check("page==='library' && document.querySelector('.empty')")

    check("document.body.scrollWidth<=360")
    tap('login')
    check("last.action==='login'")
    page.click('button[data-a="account"]')
    check("last.action==='account'")
    assert not errors,errors
    tap('back');page.evaluate("render({theme:'dark'},'search')")
    check("document.activeElement.id==='text'")
    page.locator('#text').fill('  TED tiếng Việt  ')
    page.keyboard.press('Enter')
    check("last.action==='find' && last.value==='TED tiếng Việt'")
    page.evaluate('''window.example={id:"X1_B0-AB12z",theme:'light',title:'<img src=a onerror=alert(0)>',filter:true,marks:[{id:"X1_B0-AB12z",at:3671,title:'<script>link</script>'}],lists:[{name:'Danh sách',items:[{id:'X1_B0-AB12z',title:'Example'}]}],current:0};render(example,'library');''')
    wait("!panel.querySelector('script,img') && panel.innerText.includes('1:01:11')")
    tap('resumePoint:X1_B0-AB12z')
    check("last.action==='resumePoint' && last.value==='X1_B0-AB12z'")
    tap('forget:X1_B0-AB12z')
    check("last.action==='forget' && last.value==='X1_B0-AB12z'")
    tap('lists');tap('list:0');tap('track:0');tap('back')
    wait("page==='list' && panel.innerText.includes('Example')")
    tap('back');tap('back')
    check("page==='library'")
    page.evaluate("render(example,'main');window.firstHandle=panel.firstElementChild;render(example,'')")
    check("window.firstHandle===panel.firstElementChild")
    check("panel.querySelector('[data-a=queue]') && !panel.querySelector('img')")
    for width,height in [(320,568),(360,750),(430,938),(800,360)]:
        page.set_viewport_size({'width':width,'height':height})
        for t in ['main','speed','eq','search','library','options','screen','timer','files','subs','feedback','lists']:
            page.evaluate("t=>render(example,t)",t)
            check("document.body.scrollWidth<=innerWidth && panel.scrollWidth<=panel.clientWidth+1 && panel.clientHeight<=innerHeight")
    page.evaluate("render({...example,rememberLast:true,resume:{id:'X1_B0-AB12z',title:'<img src=x>',at:90,dub:true,short:false}},'library')")
    check("!!panel.querySelector('[data-a=resumeLast]') && !panel.querySelector('img') && panel.innerText.includes('1:30') && panel.innerText.includes('Lồng tiếng')")
    tap('resumeLast')
    check("last.action==='resumeLast'")
    tap('clearLast')
    check("last.action==='clearLast'")
    page.evaluate("render({...example,rememberLast:false,resume:{id:'X1_B0-AB12z',at:90}},'library')")
    check("!panel.querySelector('[data-a=resumeLast]')")
    page.evaluate("render({...example,rememberLast:false},'options')")
    check("panel.querySelector('[data-a=rememberLast]').getAttribute('aria-checked')==='false'")
    tap('rememberLast')
    check("last.action==='rememberLast'")
    page.evaluate("render({...example,id:'X1_B0-AB12z'},'files')")
    check("!panel.querySelector('[data-a=official]') && !panel.querySelector('[data-a=studio]') && !!panel.querySelector('[data-a=directFile]')")
    page.evaluate("render({},'main')")
    check("!panel.querySelector('[data-a=quick]') && !!panel.querySelector('[data-a=bg]')")
    assert not errors,errors
    b.close()
    print(count,'checks passed on packaged assets')
