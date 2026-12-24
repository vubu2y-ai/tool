// Chạy trong MAIN world (cả www.youtube.com và m.youtube.com):
// 1. Lấy captionTracks từ ytInitialPlayerResponse / movie_player.getPlayerResponse() / /youtubei/v1/player
//    và fetch toàn bộ kịch bản JSON3 qua baseUrl + "&fmt=json3" (kèm "&tlang=vi" nếu cần YouTube dịch).
// 2. Intercept mọi request /api/timedtext của trình phát (giữ nguyên mã `pot`), tự nâng cấp lên fmt=json3.
// 3. Hỗ trợ tắt/bật lại CC trên cả Mobile & PC khi chuyển sang video mới.
// Keep only a few track URLs when dubbing is off. No extra caption
// downloads, retries or translation requests until the listener is enabled.
let sdubCaptionDemand=()=>{};
(() => {
  if (window.__sListenHooked) return;
  window.__sListenHooked = true;

  const isTT = (url) => typeof url === 'string' && url.includes('/api/timedtext');
  const isPlayerApi = (url) => typeof url === 'string' && /\/youtubei\/v1\/player\/?(?:\?|$)/.test(url);

  let wanted=false;
  const candidates=new Map();
  function remember(id, value){
    if(!id || !value?.baseUrl)return;
    const old=candidates.get(id);
    if(old?.observed && !value.observed)return;
    if(old?.pot && !value.pot && !value.observed)return;
    candidates.delete(id);candidates.set(id,value);
    if(candidates.size>4)candidates.delete(candidates.keys().next().value);
  }
  sdubCaptionDemand=on=>{
    wanted=on;
    if(!on){clearInterval(probeTimer);clearInterval(pollPr);clearTimeout(ccTimer);return;}
    const vid=currentPageVid(), saved=candidates.get(vid);
    const packets=recentPackets.filter(x=>x.vid===vid);
    if(packets.length){for(const item of packets)window.postMessage({vdub:'timedtext',vid:item.vid,url:item.url,text:item.text},location.origin);}
    if(saved && !packets.some(x=>!new URL(x.url).searchParams.has('tlang')))void fetchTrack(vid,saved);
    probeCurrentPlayerResponse(vid);
  };
  async function fetchTrack(vid,chosen){
    const orig=fetchAndEmitJson3(vid,chosen.baseUrl,null);
    if(!(chosen.languageCode||'').toLowerCase().startsWith('vi')) void fetchAndEmitJson3(vid,chosen.baseUrl,'vi');
    return orig;
  }
  const fetchedKeys = new Set(); // `${vid}|${tlang}|${lang}`
  const recentPackets = [];      // lưu các gói JSON3 gần nhất đúng vid

  function currentPageVid() {
    try {
      const path = location.pathname || '/';
      if (path === '/watch' || path === '/watch/') return new URLSearchParams(location.search).get('v') || '';
      const m = path.match(/^\/(?:shorts|live|embed|v)\/([A-Za-z0-9_-]{6,20})(?:\/|$)/);
      return m ? m[1] : '';
    } catch {}
    return '';
  }

  function buildJson3Url(baseUrl, tlang) {
    const u = new URL(baseUrl, location.origin);
    u.searchParams.set('fmt', 'json3');
    if (tlang) {
      u.searchParams.set('tlang', tlang);
    } else {
      u.searchParams.delete('tlang');
    }
    return u.href;
  }

  function isValidJson3Text(text) {
    if (!text || typeof text !== 'string') return false;
    const trimmed = text.trim();
    if (!trimmed.startsWith('{')) return false;
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed?.events) && parsed.events.some(e=>Array.isArray(e.segs) && e.segs.some(seg=>typeof seg.utf8==='string' && seg.utf8.trim()));
    } catch {
      return false;
    }
  }

  function emitTimedtext(vid, url, text) {
    if (!vid || vid!==currentPageVid() || !isValidJson3Text(text)) return;
    if(!wanted && text.length>1200000)return;
    const idx = recentPackets.findIndex((p) => p.vid === vid && p.url === url);
    if (idx >= 0) recentPackets[idx] = { vid, url, text };
    else {
      recentPackets.push({ vid, url, text });
      if (recentPackets.length > 10) recentPackets.shift();
    }
    if(wanted)window.postMessage({ vdub: 'timedtext', vid, url, text }, location.origin);
  }

  const origFetch = window.fetch;

  // Đánh dấu DOM để content script biết hook đã chạy (dùng khi trình duyệt không hỗ trợ world: MAIN)
  const markHooked = () => {
    try {
      if (document.documentElement) document.documentElement.setAttribute('data-sl-hooked', '1');
    } catch {}
  };
  markHooked();
  document.addEventListener('DOMContentLoaded', markHooked, { once: true });

  const IS_YT_HOST = /(^|\.)youtube\.com$/i.test(location.hostname);
  async function fetchAndEmitJson3(vid, baseUrl, tlang) {
    if (!wanted || !vid || !baseUrl || vid!==currentPageVid()) return false;
    let pending;
    try {
      const targetUrl = buildJson3Url(baseUrl, tlang);
      const u = new URL(targetUrl);
      if (!['https://m.youtube.com','https://www.youtube.com','https://youtube.com'].includes(u.origin) || u.pathname !== '/api/timedtext' || u.username || u.password) return false;
      const urlVid = u.searchParams.get('v') || vid;
      if (urlVid !== vid) return false;

      const lang = u.searchParams.get('lang') || '';
      const dedupKey = [vid,tlang || 'orig',lang,targetUrl].join('|');
      if (fetchedKeys.has(dedupKey)) return true;
      pending = dedupKey; fetchedKeys.add(dedupKey);
      if(fetchedKeys.size>32)fetchedKeys.delete(fetchedKeys.values().next().value);

      const res = await origFetch(targetUrl, { credentials: 'include' });
      if (!res.ok) {
        fetchedKeys.delete(dedupKey);
        return false;
      }
      const text = await res.text();
      if (!isValidJson3Text(text)) {
        fetchedKeys.delete(dedupKey);
        return false;
      }
      if(!wanted || vid!==currentPageVid()){fetchedKeys.delete(dedupKey);return false;}
      emitTimedtext(vid, targetUrl, text);
      return true;
    } catch {
      if (pending) fetchedKeys.delete(pending);
      return false;
    }
  }

  function handleInterceptedTimedtextUrl(rawUrl, responseText) {
    try {
      const u = new URL(rawUrl, location.origin);
      const vid = u.searchParams.get('v') || currentPageVid();
      if (!vid) return;

      const lang = (u.searchParams.get('lang') || '').toLowerCase();
      const tlang = (u.searchParams.get('tlang') || '').toLowerCase();

      if(!['https://m.youtube.com','https://www.youtube.com','https://youtube.com'].includes(u.origin) || u.pathname!=='/api/timedtext' || u.username || u.password || vid!==currentPageVid())return;
      if(!tlang)remember(vid,{baseUrl:u.href,languageCode:lang,pot:u.searchParams.has('pot'),observed:true});
      const valid=isValidJson3Text(responseText);
      if(valid)emitTimedtext(vid,u.href,responseText);
      if(!wanted)return;
      if (!valid) {
        // URL này đã có chữ ký `pot` hợp lệ của trình phát nhưng trả về srv3/vtt -> fetch lại đúng URL này với fmt=json3
        fetchAndEmitJson3(vid, u.href, tlang || null);
      }

      // Nếu URL này chưa phải bản tiếng Việt, dùng chính URL đã có `pot` để tải thêm bản dịch tiếng Việt (&tlang=vi)
      if (!lang.startsWith('vi') && tlang !== 'vi') {
        fetchAndEmitJson3(vid, u.href, 'vi');
      }
    } catch {}
  }

  function pickBestTrack(tracks) {
    if (!Array.isArray(tracks) || !tracks.length) return null;
    const viTrack = tracks.find((t) => (t.languageCode || '').toLowerCase().startsWith('vi'));
    if (viTrack) return viTrack;
    const manualEn = tracks.find((t) => (t.languageCode || '').toLowerCase().startsWith('en') && t.kind !== 'asr');
    if (manualEn) return manualEn;
    const anyEn = tracks.find((t) => (t.languageCode || '').toLowerCase().startsWith('en'));
    if (anyEn) return anyEn;
    return tracks[0];
  }

  async function processPlayerResponse(pr, expectedVid) {
    try {
      if (!pr || typeof pr !== 'object') return false;
      const vid = pr?.videoDetails?.videoId || '';
      const targetVid = expectedVid || currentPageVid();
      if (!vid || (targetVid && vid !== targetVid)) return false;

      const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      if (!Array.isArray(tracks) || !tracks.length) {
        if(wanted)window.postMessage({ vdub: 'no_captions', vid }, location.origin);
        return false;
      }

      const chosen = pickBestTrack(tracks);
      if (!chosen?.baseUrl) return false;

      remember(vid,{baseUrl:chosen.baseUrl,languageCode:chosen.languageCode});
      if(!wanted)return false;
      const cached=recentPackets.some(p=>p.vid===vid && !new URL(p.url).searchParams.has('tlang'));
      if(cached)return true;
      return await fetchTrack(vid,candidates.get(vid)||chosen);
    } catch {
      return false;
    }
  }

  // Hook ytInitialPlayerResponse ngay khi YouTube gán biến trên trang
  try {
    let _ytPr = window.ytInitialPlayerResponse;
    if (_ytPr) setTimeout(() => processPlayerResponse(_ytPr, currentPageVid()), 0);
    Object.defineProperty(window, 'ytInitialPlayerResponse', {
      configurable: true,
      enumerable: true,
      get() {
        return _ytPr;
      },
      set(val) {
        _ytPr = val;
        processPlayerResponse(val, currentPageVid());
      },
    });
  } catch {}

  // Intercept window.fetch
  window.fetch = async function (input, init) {
    const res = await origFetch.apply(this, arguments);
    const rawUrl = typeof input === 'string' ? input : input?.url || input?.href;
    if(!wanted && !isPlayerApi(rawUrl) && !isTT(rawUrl))return res;
    if (isTT(rawUrl)) {
      res.clone().text().then((txt) => {
        handleInterceptedTimedtextUrl(rawUrl, txt);
      }).catch(() => {});
    } else if (isPlayerApi(rawUrl)) {
      res.clone().json().then((data) => {
        processPlayerResponse(data, currentPageVid());
      }).catch(() => {});
    }
    return res;
  };

  // Intercept XMLHttpRequest.prototype.open
  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    this._vdubUrl = String(url);
    if ((isTT(this._vdubUrl) || isPlayerApi(this._vdubUrl)) && !this._vdubHooked) {
      this._vdubHooked = true;
      this.addEventListener('load', async () => {
        try {
          if(!wanted && !isPlayerApi(this._vdubUrl) && !isTT(this._vdubUrl))return;
          if (isTT(this._vdubUrl)) {
            const t = this.responseType === 'json'
              ? JSON.stringify(this.response)
              : (!this.responseType || this.responseType === 'text') ? this.responseText : '';
            handleInterceptedTimedtextUrl(this._vdubUrl, t);
          } else if (isPlayerApi(this._vdubUrl)) {
            const data = this.responseType === 'json'
              ? this.response
              : JSON.parse(this.responseText || 'null');
            if (data) processPlayerResponse(data, currentPageVid());
          }
        } catch {}
      });
    }
    return origOpen.apply(this, arguments);
  };

  // Bật/Tắt lại phụ đề trên trình phát (đặc biệt trên m.youtube.com khi chuyển video)
  function currentResponse(){
    try{
      const player=document.getElementById('movie_player') || document.querySelector('.html5-video-player');
      return player?.getPlayerResponse?.() || window.ytInitialPlayerResponse;
    }catch{return window.ytInitialPlayerResponse;}
  }
  let pollPr,ccTimer;
  function cycleCaptionsInMainWorld(targetVid, forceToggleOffOn) {
    const vid = targetVid || currentPageVid();
    if (!wanted || !vid || vid!==currentPageVid()) return;
    clearInterval(pollPr);clearTimeout(ccTimer);
    const p = document.getElementById('movie_player') || document.querySelector('.html5-video-player');
    if (p) {
      if (forceToggleOffOn && typeof p.toggleSubtitlesOff === 'function') {
        try { p.toggleSubtitlesOff(); } catch {}
      }
      ccTimer=setTimeout(() => {
        if(!wanted || vid!==currentPageVid())return;
        try {
          if (typeof p.loadModule === 'function') p.loadModule('captions');
          if (typeof p.toggleSubtitlesOn === 'function') p.toggleSubtitlesOn();
          if (typeof p.getOption === 'function' && typeof p.setOption === 'function') {
            const tracklist = p.getOption('captions', 'tracklist') || p.getOption('cc', 'tracklist') || [];
            if (Array.isArray(tracklist) && tracklist.length > 0) {
              const chosen = pickBestTrack(tracklist);
              if (chosen) p.setOption('captions', 'track', chosen);
            }
          }
        } catch {}
      }, forceToggleOffOn ? 250 : 0);
    }

    let attempts = 0;
    pollPr = setInterval(() => {
      attempts++;
      const cur = currentPageVid();
      if (!wanted || cur !== vid) {
        clearInterval(pollPr);
        return;
      }
      const pr = currentResponse();
      if (pr?.videoDetails?.videoId === vid) {
        clearInterval(pollPr);
        processPlayerResponse(pr, vid);
      } else if (attempts >= 20) {
        clearInterval(pollPr);
      }
    }, 300);
  }

  let probeTimer = null;
  function probeCurrentPlayerResponse(expectedVid) {
    if (!IS_YT_HOST || !wanted) return;
    clearInterval(probeTimer);
    let attempts = 0;
    let complete=false;
    const probe = () => {
      attempts++;
      const current = currentPageVid();
      const vid = current || expectedVid || '';
      if (!vid || (expectedVid && current && current !== expectedVid)) {
        complete=true;clearInterval(probeTimer);
        return;
      }
      const pr = currentResponse();
      if(recentPackets.some(p=>p.vid===vid && !new URL(p.url).searchParams.has('tlang'))){complete=true;clearInterval(probeTimer);return;}
      if (pr?.videoDetails?.videoId === vid && (attempts===1 || attempts%5===0)) {
        void processPlayerResponse(pr, vid);
      }
      if(attempts>=30){complete=true;clearInterval(probeTimer);}
    };
    probe();
    if (!complete && attempts < 30) probeTimer = setInterval(probe, 300);
  }
  document.addEventListener('yt-navigate-finish', () => probeCurrentPlayerResponse(), true);
  window.addEventListener('yt-page-data-updated', () => probeCurrentPlayerResponse(), true);
  window.addEventListener('popstate', () => probeCurrentPlayerResponse(), true);

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data?.vdub) return;

    if (e.data.vdub === 'probe') {
      probeCurrentPlayerResponse(e.data.vid || currentPageVid());
      return;
    }

    if (e.data.vdub === 'reset') {
      const newVid = e.data.vid || currentPageVid();
      for(const key of fetchedKeys)if(!key.startsWith(newVid+'|'))fetchedKeys.delete(key);
      if(wanted && newVid && candidates.has(newVid))void fetchTrack(newVid,candidates.get(newVid));
      for (let i = recentPackets.length - 1; i >= 0; i--) {
        if (recentPackets[i].vid !== newVid) recentPackets.splice(i, 1);
      }
      return;
    }

    if (wanted && e.data.vdub === 'replay') {
      const targetVid = e.data.vid || currentPageVid();
      for (const item of recentPackets) {
        if (!targetVid || item.vid === targetVid) {
          window.postMessage({ vdub: 'timedtext', vid: item.vid, url: item.url, text: item.text }, location.origin);
        }
      }
      return;
    }

    if (e.data.vdub === 'ensureCC') {
      cycleCaptionsInMainWorld(e.data.vid || currentPageVid(), !!e.data.forceCycle);
      return;
    }

    if (e.data.vdub === 'tlang' && isTT(e.data.url)) {
      const vid = e.data.vid || currentPageVid();
      fetchAndEmitJson3(vid, e.data.url, e.data.tl === '' ? null : 'vi');
    }
  });
})();
