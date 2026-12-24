import os,sys,zipfile
from playwright.sync_api import sync_playwright
with zipfile.ZipFile(sys.argv[1]) as a:
 def read(s):return a.read('assets/'+s).decode()
 files='page-hook bridge defaults segments youtube site dsp buffer voice-fingerprint voice-library preview content mobile'.split()
 joined='\n;\n'.join(read('sdub/'+name+'.js') for name in files)
 js="""window.events=[];
 window.SDubPort={postMessage(msg){let m=JSON.parse(msg);events.push(m.message);setTimeout(()=>this.onmessage({data:JSON.stringify({id:m.id,result:{}})}),0)}};
 window.cmd=event=>SDubPort.onmessage({data:JSON.stringify({event})});
 (function(sessionPrefix){"""+joined+"\n;\n"+read('player.js')+"""
 window.debugDub=()=>({want:sdWantDub,active:S.enabled,vid:S.vid,attempt:sdAttemptedVid});
 })('');"""
 html='<!doctype html><meta charset="utf-8"><div id="movie_player" style="height:150px"><video style="width:100%;height:100%"></video></div>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':360,'height':760})
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('**/*',lambda r:r.fulfill(content_type='text/html',body=html) if r.request.resource_type=='document' else r.fulfill(content_type='application/json',body='{}'))
 p.add_init_script(js);p.goto('https://m.youtube.com/watch?v=X1_B0-AB12z')
 p.wait_for_timeout(450)
 assert p.evaluate('!debugDub().want && !debugDub().active')
 p.evaluate("cmd({type:'vdubToggle'})")
 p.wait_for_function('debugDub().want && debugDub().active')
 p.evaluate("history.pushState({},'', '/watch?v=Y2_B0-AB12z');document.dispatchEvent(new Event('yt-navigate-finish'))")
 p.wait_for_function("debugDub().want && debugDub().active && debugDub().vid==='Y2_B0-AB12z'")
 p.wait_for_function("debugDub().want && !debugDub().active && debugDub().attempt==='Y2_B0-AB12z'",timeout=19000)
 p.wait_for_timeout(850);assert p.evaluate('debugDub().want && !debugDub().active')
 p.evaluate("history.pushState({},'', '/');document.dispatchEvent(new Event('yt-navigate-finish'))")
 p.evaluate("history.pushState({},'', '/watch?v=Z3_B0-AB12z');document.dispatchEvent(new Event('yt-navigate-finish'))")
 p.wait_for_function("debugDub().want && debugDub().active && debugDub().vid==='Z3_B0-AB12z'")
 p.goto('https://m.youtube.com/watch?v=A4_B0-AB12z')
 p.wait_for_function("debugDub().want && debugDub().active && debugDub().vid==='A4_B0-AB12z'")
 p.evaluate("cmd({type:'vdubToggle'})")
 p.wait_for_function("!debugDub().want && !debugDub().active")
 p.goto('https://m.youtube.com/watch?v=B5_B0-AB12z');p.wait_for_timeout(950)
 assert p.evaluate("!debugDub().want && !debugDub().active")
 assert not errors,errors
 b.close()
print("8 continue-dub assertions passed (SPA, missing captions, new document, explicit off)")
