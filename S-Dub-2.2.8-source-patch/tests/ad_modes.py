import os,sys,zipfile
from playwright.sync_api import sync_playwright
with zipfile.ZipFile(sys.argv[1]) as a:
 def read(s):return a.read('assets/'+s).decode()
 files='page-hook bridge defaults segments youtube site dsp buffer voice-fingerprint voice-library preview content mobile'.split()
 joined='\n;\n'.join(read('sdub/'+name+'.js') for name in files)
 player=read('player.js')
 assert "/*initialAdMode*/'strong'" in player
 html='''<!doctype html><meta charset=utf-8><script>window.ytInitialPlayerResponse={playerAds:[1],captions:{ok:true}};window.ytInitialData={adSlots:[1],contents:[{adSlotRenderer:{}},{buttonViewModel:{label:'Ask AI'}}]};</script><div id="movie_player" style="height:130px"><video style="width:100%;height:100%"></video></div><ytm-enforcement-message-view-model id="warning" style="display:block">Ad blockers are not allowed</ytm-enforcement-message-view-model>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 for mode in ('light','medium','strong'):
  p=b.new_page(viewport={'width':390,'height':800});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  # Mimic the native initialAdMode string substitution at document start.
  js="""window.events=[];window.SDubPort={postMessage(msg){let m=JSON.parse(msg);events.push(m.message);setTimeout(()=>this.onmessage({data:JSON.stringify({id:m.id,result:{}})}),0)}};
 (function(sessionPrefix){"""+joined+"\n;\n"+player.replace("/*initialAdMode*/'strong'","'"+mode+"'")+"\n;\n})('');"
  p.route('**/*',lambda r:r.fulfill(content_type='text/html',body=html) if r.request.resource_type=='document' else r.abort())
  p.add_init_script(js);p.goto('https://m.youtube.com/watch?v=X1_B0-AB12z');p.wait_for_timeout(700)
  assert p.evaluate('!!ytInitialPlayerResponse.playerAds')==(mode=='light')
  assert p.evaluate('!!ytInitialData.adSlots')==(mode!='strong')
  assert p.evaluate("ytInitialData.contents.some(x=>x.buttonViewModel?.label==='Ask AI')")
  assert p.evaluate("getComputedStyle(warning).display!=='none'")
  assert p.evaluate("events.some(e=>e.type==='note' && e.text.includes('YouTube đang cảnh báo'))")
  assert not errors,errors
  p.close()
 b.close()
print('15 checks passed for initial light/medium/strong modes, preservation of AI and warning visibility')
