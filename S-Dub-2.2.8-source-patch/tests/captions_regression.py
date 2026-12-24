"""Simulated YouTube CC already-on and delayed metadata cases; no live media."""
import os,sys,zipfile,json
from playwright.sync_api import sync_playwright
with zipfile.ZipFile(sys.argv[1]) as a:
    def read(s):return a.read("assets/"+s).decode()
    files='page-hook bridge defaults segments youtube site dsp buffer voice-fingerprint voice-library preview content mobile'.split()
    joined='\n;\n'.join(read('sdub/'+n+'.js') for n in files)
    js="""window.events=[];window.SDubPort={postMessage(msg){let m=JSON.parse(msg);events.push(m.message);if(m.message.type==='translate')return;setTimeout(()=>this.onmessage({data:JSON.stringify({id:m.id,result:m.message.type==='userSubsGet'?{}:{}})}),0)}};
window.cmd=event=>SDubPort.onmessage({data:JSON.stringify({event})});
(function(sessionPrefix){if(self!==top || !window.SDubPort)return;
"""+joined+"\n;\n"+read('player.js')+"\n;\n})('');"
vid='X1_B0-AB12z'
track='https://m.youtube.com/api/timedtext?v='+vid+'&lang=en&fmt=json3'
valid={'events':[{'tStartMs':0,'dDurationMs':1800,'segs':[{'utf8':'This is a test caption.'}]}]}
pr={'videoDetails':{'videoId':vid},'captions':{'playerCaptionsTracklistRenderer':{'captionTracks':[{'languageCode':'en','baseUrl':track}]}}}
html='''<!doctype html><meta charset="utf-8"><style>body{margin:0}#movie_player{width:300px;height:160px}video{width:100%;height:100%}</style>
<script>window.ccClicks=0;window.ytInitialPlayerResponse={videoDetails:{videoId:"'''+vid+'''"}};
function clickCC(b){ccClicks++;b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')==='true'?'false':'true')}</script>
<div id="movie_player"><video></video><button class="ytp-subtitles-button" id="cc" aria-pressed="true" onclick="clickCC(this)">CC</button>
<div class="ytp-caption-window-container" id="sourceCaptions"><span>Original English caption</span></div></div>'''
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    for case in ('existing','delayed','empty_then_valid'):
        page=b.new_page(viewport={'width':360,'height':760})
        req=[];errs=[]
        page.on('pageerror',lambda e:errs.append(str(e)))
        def respond(r):
            if r.request.resource_type=='document':return r.fulfill(content_type='text/html',body=html)
            if '/api/timedtext' in r.request.url:
                req.append(r.request.url)
                is_translated='tlang=vi' in r.request.url
                body={'events':[]} if case=='empty_then_valid' and not is_translated and len([x for x in req if 'tlang=vi' not in x])==1 else valid
                return r.fulfill(content_type='application/json',body=json.dumps(body))
            r.abort()
        page.route('**/*',respond);page.add_init_script(js);page.goto('https://m.youtube.com/watch?v='+vid)
        if case=='existing':
            # Simulate the captions which YouTube fetched before dubbing was enabled.
            page.evaluate("(u)=>fetch(u).then(r=>r.text())",track)
            page.wait_for_timeout(200)
            assert len(req)==1,req
        page.evaluate("cmd({type:'vdubToggle'})")
        page.wait_for_function("document.documentElement.classList.contains('vdub-on') && getComputedStyle(sourceCaptions).visibility==='hidden'")
        assert page.evaluate("cc.getAttribute('aria-pressed')==='true' && ccClicks===0")
        if case!='existing':
            page.wait_for_timeout(950)
            page.evaluate("p=>window.ytInitialPlayerResponse=p",pr)
        page.wait_for_function("events.some(e=>e.type==='translate')",timeout=8500)
        assert page.evaluate("events.some(e=>e.type==='translate' && e.items.some(t=>t.text.includes('test caption')))")
        if case=='empty_then_valid':assert len([x for x in req if 'tlang=vi' not in x])>=2,req
        page.evaluate("cmd({type:'vdubToggle'})")
        page.wait_for_function("!document.documentElement.classList.contains('vdub-on') && getComputedStyle(sourceCaptions).visibility==='visible'")
        assert page.evaluate("cc.getAttribute('aria-pressed')==='true' && ccClicks===0")
        assert not errs,errs
        print(case,'PASS',len(req),'caption requests')
        page.close()
    b.close()
