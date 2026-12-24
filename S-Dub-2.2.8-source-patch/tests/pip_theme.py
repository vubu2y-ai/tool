"""Offline regression tests for compact playback, theme and ad UI. No live YouTube."""
import os, sys, zipfile
from playwright.sync_api import sync_playwright
with zipfile.ZipFile(sys.argv[1]) as a:
    def read(s): return a.read("assets/"+s).decode()
    files='page-hook bridge defaults segments youtube site dsp buffer voice-fingerprint voice-library preview content mobile'.split()
    joined='\n;\n'.join(read('sdub/'+name+'.js') for name in files)
    styles=read('sdub/content.css')
    js="""window.events=[];window.SDubPort={postMessage(msg){let m=JSON.parse(msg);events.push(m.message);setTimeout(()=>this.onmessage({data:JSON.stringify({id:m.id,result:m.message.type==='userSubsGet'?{}:{}})}),0)}};
    window.cmd=event=>SDubPort.onmessage({data:JSON.stringify({event})});
    (function(sessionPrefix){if(self!==top || !window.SDubPort)return;
    """+joined+"\n;\n"+read('player.js')+"\n;\n})('');"
html='''<!doctype html><meta charset="utf-8"><style>'''+styles+'''
body{margin:0}.holder{transform:translateX(10px);overflow:hidden}
#movie_player{width:240px;height:135px;position:relative}
video{width:100%;height:100%}
</style>
<ytm-mobile-topbar-renderer><button class="mobile-topbar-logo" aria-label="YouTube"><yt-icon><svg><path id="brandRed" fill="#ff0000" d="M1 1h10v10z"/><path id="brandWhite" fill="#fff" d="M4 4h4v4z"/></svg></yt-icon></button><button id="search" aria-label="Tìm kiếm"><svg style="width:20px;height:20px"><path id="lens" fill="#000" d="M1 1h12v12z"/></svg></button></ytm-mobile-topbar-renderer><div class="search-suggestions-list" id="suggestions" style="background:white"><div class="search-suggestion-row" id="suggestRow" style="background:#eee"><span id="suggestText" style="color:#888">D Hưng Boy</span></div></div>
<yt-searchbox><div class="ytSearchboxComponentSuggestionsContainer" id="newSuggestions" style="background:#fff"><div role="option" id="newText" style="color:#888">Hưng Boy</div></div></yt-searchbox>
<ytm-watch-metadata><ytm-slim-video-action-bar-renderer><button id="like" style="color:#333;background:#fff"><svg><path id="likeGlyph" fill="#333" d="M1 1h8v8z"/></svg><span id="likeText">Thích</span></button><button id="ask" style="color:#aaa;background:#fff"><span id="askText">Hỏi AI</span><c3-icon id="aiGlyph" style="color:#333">◆</c3-icon></button></ytm-slim-video-action-bar-renderer><ytm-video-description-renderer><yt-formatted-string id="more" style="color:#888">Xem thêm</yt-formatted-string></ytm-video-description-renderer></ytm-watch-metadata>
<ytm-feed-filter-chip-bar-renderer>
<button class="explore-button" id="compass" aria-label="Khám phá"><svg style="width:20px;height:20px"><path id="needle" fill="#000" d="M1 1h12v12z"/></svg></button>
<yt-chip-cloud-chip-renderer aria-selected="true" id="all"><span id="allText">Tất cả</span></yt-chip-cloud-chip-renderer>
<yt-chip-cloud-chip-renderer id="podcast"><span id="podText">Podcast</span></yt-chip-cloud-chip-renderer>
</ytm-feed-filter-chip-bar-renderer>
<div class="holder" id="holder"><div id="movie_player"><div class="video-wrap"><video id="v"></video></div><div class="ytp-chrome-bottom" id="playerControls">Controls</div><div class="vdub-sub" id="sub"><div class="vdub-vi">Tiếng Việt</div><div class="vdub-en">English</div></div></div></div>
<ytm-pivot-bar-renderer id="nav">Navigation</ytm-pivot-bar-renderer>
<ytm-rich-item-renderer id="sponsored"><yt-badge-shape aria-label="Được tài trợ · Hãng">Được tài trợ · Hãng</yt-badge-shape></ytm-rich-item-renderer>
<ytm-rich-item-renderer id="normal"><h3>Podcast: Quảng cáo và xã hội</h3><yt-badge-shape>Video thường</yt-badge-shape></ytm-rich-item-renderer>
<script>window.clicks=0</script>
'''
count=0
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    page=b.new_page(viewport={'width':390,'height':800})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda r:r.fulfill(content_type='text/html',body=html) if r.request.resource_type=='document' else r.abort())
    page.add_init_script(js);page.goto('https://m.youtube.com/watch?v=X1_B0-AB12z')
    def check(expr):
        global count
        assert page.evaluate(expr),expr
        count+=1
    def wait(expr):
        global count
        page.wait_for_function(expr,timeout=3500);count+=1
    wait("getComputedStyle(document.querySelector('#sponsored')).display==='none'")
    check("getComputedStyle(document.querySelector('#normal')).display!=='none'")
    check("getComputedStyle(needle).fill==='rgb(241, 241, 241)'")
    check("getComputedStyle(lens).fill==='rgb(241, 241, 241)'")
    check("getComputedStyle(brandRed).fill==='rgb(255, 0, 0)' && getComputedStyle(brandWhite).fill==='rgb(255, 255, 255)'")
    check("getComputedStyle(suggestions).backgroundColor==='rgb(15, 15, 15)' && getComputedStyle(suggestText).color==='rgb(241, 241, 241)'")
    check("getComputedStyle(suggestRow).backgroundColor==='rgb(15, 15, 15)' || getComputedStyle(suggestRow).backgroundColor==='rgba(0, 0, 0, 0)'")
    check("getComputedStyle(podText).color==='rgb(241, 241, 241)'")
    check("getComputedStyle(newSuggestions).backgroundColor==='rgb(15, 15, 15)' && getComputedStyle(newText).color==='rgb(241, 241, 241)'")
    check("getComputedStyle(likeText).color==='rgb(241, 241, 241)' && getComputedStyle(askText).color==='rgb(241, 241, 241)' && getComputedStyle(more).color==='rgb(241, 241, 241)'")
    check("getComputedStyle(likeGlyph).fill==='rgb(241, 241, 241)' && getComputedStyle(like).backgroundColor==='rgb(33, 33, 33)'")
    check("getComputedStyle(aiGlyph).color==='rgb(241, 241, 241)'")
    check("getComputedStyle(document.documentElement).getPropertyValue('--ytm-color-text-primary').trim()==='#f1f1f1'")
    page.evaluate("cmd({type:'studio',options:{speed:8}})")
    check("v.playbackRate===8")
    page.evaluate("cmd({type:'studio',options:{speed:1}})")
    check("v.playbackRate===1")
    check("getComputedStyle(allText).color==='rgb(15, 15, 15)'")
    page.evaluate("cmd({type:'studio',options:{theme:'light'}})")
    check("getComputedStyle(podText).color==='rgb(15, 15, 15)'")
    check("getComputedStyle(allText).color==='rgb(255, 255, 255)'")
    check("getComputedStyle(needle).fill==='rgb(15, 15, 15)'")
    check("getComputedStyle(newSuggestions).backgroundColor==='rgb(255, 255, 255)' && getComputedStyle(newText).color==='rgb(15, 15, 15)'")
    check("getComputedStyle(likeText).color==='rgb(15, 15, 15)' && getComputedStyle(askText).color==='rgb(15, 15, 15)' && getComputedStyle(more).color==='rgb(15, 15, 15)'")
    check("getComputedStyle(brandRed).fill==='rgb(255, 0, 0)' && getComputedStyle(brandWhite).fill==='rgb(255, 255, 255)'")
    check("getComputedStyle(suggestions).backgroundColor==='rgb(255, 255, 255)' && getComputedStyle(suggestText).color==='rgb(15, 15, 15)'")
    page.evaluate("document.querySelector('#sponsored yt-badge-shape').setAttribute('aria-label','Video thường')")
    wait("getComputedStyle(document.querySelector('#sponsored')).display!=='none'")
    # No accidental skip on a regular player; a nested ad skip must remain visible.
    page.evaluate("""movie_player.insertAdjacentHTML('beforeend',
       '<div class="ytp-ad-overlay-container" id="adOverlay"><button class="ytp-ad-skip-button-modern" onclick="clicks++">Bỏ qua quảng cáo</button></div>')""")
    wait("clicks===1") # explicit skip inside the current video can arrive before ad-showing
    page.evaluate("movie_player.classList.add('ad-showing')")
    page.evaluate("movie_player.classList.remove('ad-showing');adOverlay.remove()")
    page.evaluate("cmd({type:'studio',options:{focus:true,pip:true,zoom:1.4,dock:true}})")
    for (w,h) in [(240,135),(135,240),(320,180),(180,320)]:
        page.set_viewport_size({'width':w,'height':h})
        check("document.documentElement.hasAttribute('data-sdub-pip')")
        check("document.querySelector('video').hasAttribute('data-sdub-pip-video')")
        check("getComputedStyle(v).objectFit==='contain' && getComputedStyle(v).visibility==='visible'")
        check("getComputedStyle(playerControls).visibility==='hidden' && getComputedStyle(nav).visibility==='hidden'")
        check("getComputedStyle(sub).visibility==='visible'")
        check(f"(()=>{{const r=v.getBoundingClientRect();return Math.abs(r.width-{w})<2 && Math.abs(r.height-{h})<2 && Math.abs(r.left)<2 && Math.abs(r.top)<2}})()")
    page.evaluate("cmd({type:'studio',options:{focus:false,pip:false,zoom:1.4,dock:false}})")
    check("!document.documentElement.hasAttribute('data-sdub-pip') && !v.hasAttribute('data-sdub-pip-video') && !holder.hasAttribute('data-sdub-pip-chain')")
    check("getComputedStyle(playerControls).visibility==='visible' && getComputedStyle(nav).visibility==='visible' && v.style.scale==='1.4'")
    check("getComputedStyle(holder).transform!=='none'")
    page.evaluate("cmd({type:'studio',options:{focus:true,pip:false}})")
    check("movie_player.hasAttribute('data-sdub-focus') && !document.documentElement.hasAttribute('data-sdub-pip') && getComputedStyle(playerControls).visibility==='visible'")
    page.evaluate("cmd({type:'studio',options:{focus:false,pip:false}})")
    check("!movie_player.hasAttribute('data-sdub-focus')")
    assert not errors,errors
    b.close()
print(f"{count} PiP/theme/ad checks passed on packaged assets (simulated browser)")
