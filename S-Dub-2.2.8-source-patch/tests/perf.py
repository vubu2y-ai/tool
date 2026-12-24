"""Run with one or more APK arguments, same Chromium binary, no external connections."""
from playwright.sync_api import sync_playwright
import os,sys,zipfile,json
def bench(b,path,shorts):
    with zipfile.ZipFile(path) as apk:
        read=lambda s:apk.read("assets/"+s).decode()
        scripts=['sdub/'+n+'.js' for n in 'page-hook bridge defaults segments youtube site dsp buffer voice-fingerprint voice-library preview content mobile'.split()]+['player.js']
        js="""window.SDubPort={postMessage(msg){let m=JSON.parse(msg);setTimeout(()=>this.onmessage({data:JSON.stringify({id:m.id,result:{}})}),0)}};
        window.counts={queries:0,rects:0,closest:0};
        for(const [proto,method,key] of [[Element.prototype,'closest','closest'],[Element.prototype,'getBoundingClientRect','rects'],...[Document.prototype,Element.prototype].flatMap(p=>['querySelector','querySelectorAll'].map(fn=>[p,fn,'queries']))]){
          const old=proto[method];proto[method]=function(...args){counts[key]++;return old.apply(this,args)};
        }
        (function(sessionPrefix){"""+"\n;\n".join(map(read,scripts))+"\n;})('');"
    p=b.new_page(viewport={'width':390,'height':800})
    errs=[]
    p.on('pageerror',lambda e:errs.append(str(e)))
    html='<!doctype html><title>Feed</title><div id="movie_player">'+('<video style="height:800px;width:380px"></video>'*6 if shorts else '')+'</div><div id="feed"></div>'
    p.route('**/*',lambda r:r.fulfill(content_type='text/html',body=html) if r.request.resource_type=='document' else r.abort())
    p.add_init_script(js)
    p.goto('https://m.youtube.com/'+('shorts/X1_B0-AB12z' if shorts else ''))
    p.wait_for_timeout(700)
    p.evaluate("""()=>{for(const k of Object.keys(counts))counts[k]=0;}""")
    if not shorts:
        p.evaluate("""async()=>{for(let i=0;i<12;i++){
            let chunk=document.createElement('ytm-item-section-renderer');
            chunk.innerHTML='<ytm-rich-item-renderer><div><h3>Title</h3><span>Watch now</span></div></ytm-rich-item-renderer>'.repeat(24);
            feed.append(chunk);
            for(const el of chunk.children){ el.classList.add("layout");el.firstChild.className="v2"; }
            await new Promise(r=>setTimeout(r,110))
        }}""")
    p.wait_for_timeout(3050 if shorts else 1650)
    results=p.evaluate("counts")
    assert not errs,errs
    p.close()
    return results
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    for arg in sys.argv[1:]:
        for mode in [0,1]:
            print(os.path.basename(arg),'shorts-6' if mode else 'feed-288',bench(b,arg,mode),flush=True)
    b.close()
