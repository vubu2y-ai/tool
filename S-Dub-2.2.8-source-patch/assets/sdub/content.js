// S-Listen (PC & Mobile):
// 1. Tải trước toàn bộ kịch bản phụ đề JSON3 (baseUrl + "&fmt=json3", hỗ trợ "&tlang=vi").
// 2. Gộp mảnh segs thành câu hoàn chỉnh sentences = [{ text, startTime, endTime }] (giây).
// 3. Scene-Synced Atomic Queue:
//    - Dùng isSpeaking & đồng bộ theo video.currentTime: đọc trọn câu, KHÔNG ngắt ngang giữa chừng.
//    - Phụ đề trên màn hình khóa theo câu đang đọc trọn vẹn (speakingIdx), không bị tắt/đổi sớm khi giọng chưa đọc xong.
//    - Chờ khoảng lặng sau khi đọc xong (onended) nếu video.currentTime < sentences[index].startTime.
//    - Bắt kịp nhịp nhẹ: nếu trễ 1.5s–4s -> tăng tốc 1.15x–1.30x; khớp lại nhịp -> trả về 1.0x.
//    - Bỏ qua nếu quá trễ (> 5s so với video.currentTime) -> nhảy index đến cảnh đang chiếu.
//    - Xử lý seeked, pause/play, chuyển video SPA (yt-navigate-finish) và tắt/bật lại CC trên di động.

const S = {
  enabled: false,
  isSpeaking: false,
  speakingIdx: -1, // Index của câu đang được đọc trọn vẹn (khóa phụ đề hiển thị theo câu này)
  sentences: [],   // [{ text, startTime, endTime, origText }] (đơn vị giây)
  index: 0,        // Con trỏ câu hiện tại trong hàng đợi

  tracks: {},      // vid -> { lang, url, rawSegments, origSentences }
  ytVi: {},        // vid -> { lang, url, sentences }
  speakerRegistryVid: '',
  speakerRegistry: null, // normalized speaker label -> configured slot 0..7
  voiceProfilesByLabel: new Map(),
  fingerprintJobs: new Set(),
  overlapWarnings: [],
  noCapsVid: '',
  noCapsReason: '',

  speakGen: 0,
  run: 0,
  seekGen: 0,       // tăng mỗi lần seek/navigation để vô hiệu hóa bản dịch/render cũ
  audioEpoch: 0,    // phiên cache audio hiện tại; kết quả render cũ không được phát lại
  seekRestartTimer: null,
  vid: '',
  waiting: '',

  audio: null,
  audioResolve: null, // Hàm giải phóng Promise audio hiện tại khi seek/pause/chuyển video
  audioCache: {},
  prefetchQueue: [],
  prefetchJobs: new Map(),
  prefetchWorker: null,
  baseVol: null,
  ourVol: null,
  sourceVolSaved: null,
  mutedByUs: false,
  duckedMedia: new Map(), // media element -> { volume, applied, scale } để điều khiển âm gốc
  ccByUs: false,
  hold: null,
  waitTimer: null,
  status: false,
  ytFail: false,
  ad: false,
  cloudErr: false,
  cps: 14,
  userRate: 1,        // tốc độ video mà người dùng đã chọn (được giữ lại khi extension đổi tốc độ để đồng bộ)
  adapting: false,    // true khi extension đang đặt tốc độ video để khớp giọng đọc
  transRules: null,   // từ điển sửa bản dịch (đã biên dịch)
  ttsRules: null,     // từ điển cách đọc (đã biên dịch)
  elemPlaying: false, // phần tử audio đang thật sự phát (sự kiện playing); false khi pause/ended/emptied/error
  reapplying: false,  // đang thay âm thanh của câu đang phát bằng bản có thiết lập mới
  rawFlags: {},       // âm thanh gốc có đã đổi cao độ sẵn chưa (key → true/false)
  setRate: null,      // tốc độ vừa đặt để đồng bộ (bỏ qua ratechange do chính extension tạo ra)
  fbShown: false,     // đã báo "giọng dự phòng" cho video này
  mediaInfo: { sourceBufferCount: 0, appendCount: 0, candidates: [] },
  liveSessionActive: false,
  liveSessionId: '',
  liveCaptureMode: '',
  pageCaptureCleanup: null,
  liveTimelineTimer: null,
  asrTrackCount: 0,
  delayedBufferGate: null,
  bufferPausedVideo: null,
  siteProfileLoaded: false,
  siteProfileSaveTimer: null,
  siteProfilePending: {},
  subtitleAutoSamples: 0,
};

// Cỡ chữ phụ đề (CSS) theo lựa chọn trong Cài đặt
const SUB_SIZE_CSS = {
  sm: 'clamp(11px, 1.4vw, 16px)',
  md: 'clamp(13px, 1.8vw, 22px)',
  lg: 'clamp(16px, 2.4vw, 28px)',
  xl: 'clamp(20px, 3.2vw, 36px)',
};

let cfg = { ...VDUB_DEFAULTS };
let globalCfg = vdubNormalizeCfg({});
let siteProfileOverrides = {};
let siteProfileStorageKey = vdubSiteProfileStorageKey(location.hostname);

function speakerRegistryFor(vid) {
  const id = String(vid || videoId() || '');
  if (!S.speakerRegistry || S.speakerRegistryVid !== id) {
    S.speakerRegistryVid = id;
    S.speakerRegistry = vdubCreateSpeakerRegistry({ limit: cfg.speakerSlotLimit || 3, overflow: cfg.speakerSlotOverflow || 'last' });
    S.voiceProfilesByLabel = new Map();
    S.overlapWarnings = [];
  }
  return S.speakerRegistry;
}

const isMobileHost = () => (IS_YT ? location.hostname === 'm.youtube.com' : IS_MOBILE);

// Short feeds keep several recycled players. Score once per update, invalidate
// immediately when playback moves, and avoid any layout read for one player.
const sdVideos=document.getElementsByTagName('video');
let sdHref, sdId='', sdActive=null, sdCount=0, sdUntil=0;
function videoId() {
  const href=location.href;
  if(href!==sdHref){sdHref=href;sdId=vdubYouTubePageInfo(href).videoId;sdUntil=0;}
  return sdId;
}
function invalidateVideo(){sdUntil=0;}
for(const name of ['play','playing','pause','emptied','loadedmetadata','seeking','ended'])
  document.addEventListener(name,e=>{if(e.target instanceof HTMLVideoElement)invalidateVideo();},true);
window.addEventListener('resize',invalidateVideo,{passive:true});
window.addEventListener('scroll',invalidateVideo,{passive:true,capture:true});
function getVideo() {
  const size=sdVideos.length;
  if(size<2){sdActive=null;sdUntil=0;return sdVideos[0]||null;}
  const now=performance.now();
  if(sdCount===size && sdActive?.isConnected && now<sdUntil)return sdActive;
  const width=innerWidth,height=innerHeight;
  let score=-1,best=null;
  for(let i=0;i<size;i++){
    const v=sdVideos[i],r=v.getBoundingClientRect();
    const area=Math.max(0,Math.min(width,r.right)-Math.max(0,r.left))*Math.max(0,Math.min(height,r.bottom)-Math.max(0,r.top));
    const rank=area+(area && !v.paused && !v.ended ? width*height : 0);
    if(rank>score){score=rank;best=v;}
  }
  sdUntil=now+125;sdCount=size;sdActive=best;
  return best;
}
function getPlayer(v=getVideo()){
  return v?.closest('.html5-video-player,#movie_player') || v?.parentElement || document.getElementById('movie_player');
}
function inAd(v=getVideo()){
  return !!(v ? v.closest('.ad-showing,.ad-interrupting,ytm-shorts-ad-renderer,ytm-video-ad-renderer') :
     document.getElementById('movie_player')?.matches('.ad-showing,.ad-interrupting'));
}
function unlockMobileAudio() { ensureAudioEl(); }
function syncBarUI() { mobileStatus(); }
const send = async (msg) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await chrome.runtime.sendMessage(msg);
    } catch (e) {
      const transient = /Receiving end|port closed|Could not establish|message channel/i.test(e.message || '');
      if (attempt === 0 && transient && !lostExt()) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      return {
        error: lostExt() ? 'Tiện ích vừa cập nhật, hãy tải lại trang' : e.message,
        why: -3,
      };
    }
  }
};

function lostExt() {
  if (chrome.runtime?.id) return false;
  if (S.enabled) {
    toggle();
    overlay('Tiện ích vừa cập nhật, hãy tải lại trang', 5000);
  }
  return true;
}

async function readSiteProfileOverrides() {
  const key = vdubSiteProfileStorageKey(location.hostname);
  siteProfileStorageKey = key;
  if (!key || !chrome.storage?.local) return {};
  try {
    const stored = await chrome.storage.local.get(key);
    return vdubPickSiteProfile(stored?.[key]);
  } catch {
    return {};
  }
}

async function persistSiteProfilePatch(patch) {
  const key = siteProfileStorageKey || vdubSiteProfileStorageKey(location.hostname);
  if (!key || !chrome.storage?.local) return { error: 'Không hỗ trợ lưu hồ sơ website ở trang này' };
  const picked = vdubPickSiteProfile(patch);
  if (!Object.keys(picked).length) return { error: 'Không có thiết lập hợp lệ để lưu' };
  siteProfileOverrides = { ...siteProfileOverrides, ...picked };
  try {
    await chrome.storage.local.set({ [key]: siteProfileOverrides });
    const next = vdubNormalizeCfg({ ...globalCfg, ...siteProfileOverrides });
    const changes = {};
    for (const k of Object.keys(VDUB_DEFAULTS)) {
      const a = cfg[k], b = next[k];
      if (JSON.stringify(a) !== JSON.stringify(b)) changes[k] = b;
    }
    if (Object.keys(changes).length) onCfgChanged(changes);
    S.siteProfileLoaded = true;
    return { ok: true, host: vdubSiteProfileHost(location.hostname), keys: Object.keys(siteProfileOverrides) };
  } catch (error) {
    return { error: String(error?.message || error) };
  }
}

async function resetSiteProfile() {
  const key = siteProfileStorageKey || vdubSiteProfileStorageKey(location.hostname);
  if (!key || !chrome.storage?.local) return { error: 'Không hỗ trợ hồ sơ website ở trang này' };
  const old = { ...siteProfileOverrides };
  try {
    await chrome.storage.local.remove(key);
    siteProfileOverrides = {};
    const next = vdubNormalizeCfg(globalCfg);
    const changes = {};
    for (const k of Object.keys(VDUB_DEFAULTS)) {
      if (Object.prototype.hasOwnProperty.call(old, k) && JSON.stringify(cfg[k]) !== JSON.stringify(next[k])) changes[k] = next[k];
    }
    if (Object.keys(changes).length) onCfgChanged(changes);
    S.siteProfileLoaded = true;
    return { ok: true, host: vdubSiteProfileHost(location.hostname), keys: [] };
  } catch (error) {
    return { error: String(error?.message || error) };
  }
}

function subtitleClockTime(videoTime) {
  return vdubSubtitleClockTime(videoTime, cfg.subtitleOffsetMs);
}

function queueAutoSubtitleOffsetSave(value) {
  S.siteProfilePending.subtitleOffsetMs = Math.round(value);
  clearTimeout(S.siteProfileSaveTimer);
  S.siteProfileSaveTimer = setTimeout(() => {
    const patch = { ...S.siteProfilePending };
    S.siteProfilePending = {};
    void persistSiteProfilePatch(patch);
  }, 450);
}

function tuneSubtitleOffsetFromPlayback() {
  if (cfg.subtitleSyncMode !== 'auto' || !S.isSpeaking || S.speakingIdx < 0) return;
  const vd = getVideo();
  const cue = S.sentences[S.speakingIdx];
  if (!vd || !cue || !Number.isFinite(cue.startTime)) return;
  const expected = cue.startTime + (Number(cfg.subtitleOffsetMs) || 0) / 1000;
  const driftMs = (vd.currentTime - expected) * 1000;
  if (!Number.isFinite(driftMs) || Math.abs(driftMs) < 90 || Math.abs(driftMs) > 1200) return;
  // Chỉ bù một phần nhỏ độ trễ khởi chạy TTS, giới hạn ±120 ms mỗi mẫu.
  const step = Math.max(-120, Math.min(120, -driftMs * 0.16));
  const next = Math.round(Math.max(-2500, Math.min(2500, cfg.subtitleOffsetMs + step)) / 10) * 10;
  if (Math.abs(next - cfg.subtitleOffsetMs) < 20) return;
  cfg = vdubNormalizeCfg({ ...cfg, subtitleOffsetMs: next });
  S.subtitleAutoSamples++;
  applySubStyle();
  queueAutoSubtitleOffsetSave(next);
}

const loadCfg = async (n = 2) => {
  const v = await send({ type: 'cfg' });
  if (v && !v.error) {
    globalCfg = vdubNormalizeCfg(v);
    siteProfileOverrides = {};
    cfg = vdubNormalizeCfg({ ...globalCfg, ...siteProfileOverrides });
    S.siteProfileLoaded = true;
    if (S.speakerRegistry) S.speakerRegistry = vdubCreateSpeakerRegistry({ limit: cfg.speakerSlotLimit || 3, overflow: cfg.speakerSlotOverflow || 'last' });
    S.transRules = vdubParseDict(cfg.transDict);
    S.ttsRules = vdubParseDict(cfg.ttsDict);
    applyDuck();
    if (S.audio) S.audio.volume = cfg.dubVol;
    applySubStyle();
    syncBarUI();
  } else if (n) {
    setTimeout(() => loadCfg(n - 1), 1000);
  }
};
loadCfg();


chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg?.type) {

    case 'vdubToggle':
      vdubPreviewStopCurrent();
      if(sdWantDub && !S.enabled){sdDubIntent(false);syncBarUI();return;}
      if (!S.enabled && (!videoId() || !getVideo())) { mobileStatus('Hãy mở một video hoặc Shorts trước.'); return; }
      unlockMobileAudio();
      toggle();
      return;
    case 'setSubMode':
      cycleSubtitleMode(msg.mode);
      return;
  }
});
window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data) return;
  if (!e.data.vdub) return;

  if (e.data.vdub === 'no_captions') {
    if (e.data.vid === videoId()) {
      S.noCapsVid = e.data.vid;
    }
    return;
  }

  if (e.data.vdub !== 'timedtext' || typeof e.data.url !== 'string' || typeof e.data.text !== 'string') return;
  let u;
  try {
    u = new URL(e.data.url, location.href);
  } catch {
    return;
  }
  if (!['https://m.youtube.com','https://www.youtube.com','https://youtube.com'].includes(u.origin) || u.pathname !== '/api/timedtext') return;

  const p = u.searchParams;
  const v = e.data.vid || p.get('v') || '';
  const curVid = videoId();
  if (!v || v !== curVid || (p.has('v') && p.get('v') !== curVid)) return;
  // Phụ đề do người dùng nhập được ưu tiên: bỏ qua phụ đề YouTube đến sau
  if (S.tracks[v] && S.tracks[v].user) return;

  const lang = p.get('lang') || '';
  const tlang = p.get('tlang');
  if (tlang && tlang !== 'vi') return;

  let mergedSentences;
  let rawSegs;
  try {
    rawSegs = extractSegmentsFromJson3(e.data.text);
    // Bản dịch Việt của YouTube không được làm bẩn registry của caption nguồn;
    // danh tính người nói sẽ được ghép từ tr.origSentences theo timestamp ở bước start().
    const parseRegistry = tlang === 'vi' ? vdubCreateSpeakerRegistry({ limit: cfg.speakerSlotLimit || 3, overflow: cfg.speakerSlotOverflow || 'last' }) : speakerRegistryFor(v);
    mergedSentences = parseJson3ToSentences(e.data.text, 26, 42, parseRegistry);
    if (tlang === 'vi') {
      mergedSentences = mergedSentences.map(({ speaker, speakerLabel, ...sentence }) => sentence);
    }
  } catch {
    return;
  }
  if (!mergedSentences.length && !tlang) return;

  let fresh = false;
  if (tlang === 'vi') {
    if (mergedSentences.length > 0) {
      S.ytVi[v] = { lang, url: e.data.url, sentences: mergedSentences };
    }
    if (!S.tracks[v]) {
      window.postMessage({ vdub: 'tlang', vid: v, url: e.data.url, tl: '' }, location.origin);
    }
  } else {
    const old = S.tracks[v];
    if (old && old.lang.startsWith('vi') && !lang.startsWith('vi')) return;
    if (old && old.lang.startsWith('en') && !/^(en|vi)/.test(lang)) return;
    fresh = !old || old.lang !== lang || old.url !== e.data.url;
    S.tracks[v] = {
      lang,
      url: e.data.url,
      hash: vdubHash(JSON.stringify(rawSegs.map((x) => [x.text, x.startTime, x.endTime, x.speaker]))),
      rawSegments: rawSegs,
      origSentences: mergedSentences,
    };
  }

  if (!sdPendingNav && S.enabled && v === curVid && !S.sentences.length && S.tracks[v] && (fresh || S.waiting === v)) {
    start();
  }
});

// ============================================================================
// 2. BẬT / TẮT LỒNG TIẾNG & RESET SUB KHI CHUYỂN VIDEO (FIX MOBILE)
// ============================================================================
let sdWantDub=false,sdAttemptedVid='';
try{sdWantDub=sessionStorage.getItem('sdub.dubIntent')==='1';}catch{}
function sdDubIntent(on){
  sdWantDub=!!on;
  try{if(on)sessionStorage.setItem('sdub.dubIntent','1');else sessionStorage.removeItem('sdub.dubIntent');}catch{}
}
function toggle(keepIntent=false) {
  if (!S.enabled && !videoId()) return;
  S.ad=false;
  S.enabled = !S.enabled;
  if(!keepIntent)sdDubIntent(S.enabled);
  if(S.enabled)sdAttemptedVid=videoId();
  sdubCaptionDemand(S.enabled);
  document.documentElement.classList.toggle('vdub-on', S.enabled);
  syncBarUI();
  applyDuck();
  if (S.enabled) {
    S.ytFail = false;
    S.cloudErr = false;
    return start();
  }
  S.run++;
  S.seekGen++;
  cancelCurrentSpeech(true);
  S.sentences = [];
  S.index = 0;
  overlay(null);
  holdOff();
  dropAudio();
  if (S.ccByUs) {
    turnOffCCButton();
    S.ccByUs = false;
  }
}

function getCCButton() {
  return (
    document.querySelector('#movie_player .ytp-subtitles-button') ||
    document.querySelector('.player-controls-top .ytm-closed-captioning-button') ||
    document.querySelector('button.ytm-closed-captioning-button') ||
    document.querySelector('button[aria-label*="subtitles" i], button[aria-label*="phụ đề" i], button[aria-label*="captions" i]')
  );
}

function turnOffCCButton() {
  const btn = getCCButton();
  if (btn && btn.getAttribute('aria-pressed') === 'true') {
    btn.click();
  }
}

function cycleSubtitlesForVideo(vid, forceCycle = false) {
  if (!IS_YT || !S.enabled || vid!==videoId()) return;
  const btn=getCCButton();
  const wasOn=btn?.getAttribute('aria-pressed')==='true';
  // Existing CC stays on. Only attempt a cycle on a second pass and never
  // mark a user-enabled caption as one that S-Dub must turn off.
  window.postMessage({vdub:'ensureCC',vid,forceCycle},location.origin);
  if(!btn)return;
  const p=getPlayer();
  const hasNativeToggle=typeof p?.toggleSubtitlesOn==='function';
  if(!wasOn){
    S.ccByUs=true;
    if(!hasNativeToggle)btn.click();
  }else if(forceCycle && !hasNativeToggle){
    btn.click();
    setTimeout(()=>{
      if(videoId()!==vid)return;
      const b=getCCButton();
      if(b && b.getAttribute('aria-pressed')!=='true')b.click();
    },350);
  }
}



async function start() {
  if(S.enabled && videoId())sdAttemptedVid=videoId();
  const run = ++S.run;
  const seekGeneration = S.seekGen;
  const current = () => run === S.run && seekGeneration === S.seekGen;
  S.waiting = null;

  if (inAd()) {
    overlay('Đang chờ hết quảng cáo…', 1500);
    setTimeout(() => current() && start(), 1000);
    return;
  }

  cancelCurrentSpeech(true);
  S.sentences = [];
  S.index = 0;
  S.cloudErr = false;
  S.fbShown = false;

  const v = (S.vid = videoId());
  if (!v) return;
  const isCurrent = () => current() && v === videoId();

  window.postMessage({ vdub: 'replay', vid: v }, location.origin);
  overlay(null);

  // Phụ đề người dùng nhập (.srt/.vtt) được ưu tiên hơn phụ đề của nền tảng.
  let tr = S.tracks[v];
  if (!tr || !tr.user) {
    const up = await loadUserTrack(v);
    if (!isCurrent()) return;
    tr = up || S.tracks[v] || tr;
    if (up) S.tracks[v] = up;
  }

  if (!tr) {
    S.waiting = v;
    cycleSubtitlesForVideo(v, false);
    holdOn('Đang tìm phụ đề');
    setTimeout(()=>{
      if(isCurrent() && S.enabled && !S.tracks[v] && !inAd()){
        window.postMessage({vdub:'probe',vid:v},location.origin);
        cycleSubtitlesForVideo(v,true);
      }
    },3500);
    setTimeout(() => {
      if (isCurrent() && !S.tracks[v] && inAd()) return start();
      if (isCurrent() && !S.tracks[v]) {
        S.noCapsVid = v;
        S.noCapsReason = 'no_subtitle';
        holdOff();
        if (S.enabled) toggle(true);
        overlay('Video này chưa nhận được phụ đề. S-Dub vẫn bật cho video tiếp theo.', 6000);
      }
    }, 12500);
    return;
  }

  if (tr) {
    S.noCapsVid = '';
    S.noCapsReason = '';
  }

  // Gộp các cue quá ngắn cùng người nói trước khi dịch, giữ mốc thời gian và speaker slot.
  // Track cache gốc không bị sửa; chỉ bản pipeline hiện tại được chuẩn hóa.
  if (typeof vdubMergeShortSubtitles === 'function' && Array.isArray(tr.origSentences)) {
    const merged = vdubMergeShortSubtitles(tr.origSentences, { maxGap: 0.45, maxDuration: 6.5, maxWords: 18 });
    if (merged.length !== tr.origSentences.length || merged.some((x, i) => x.text !== tr.origSentences[i]?.text)) {
      tr = { ...tr, origSentences: merged, hash: `${tr.hash || vdubHash(JSON.stringify(tr.origSentences))}:merged-v1` };
      S.tracks[v] = tr;
    }
  }

  let builtSentences = null;
  const sourceFamily = typeof vdubSubtitleLanguageFamily === 'function'
    ? vdubSubtitleLanguageFamily(tr.lang, tr.origSentences) : 'other';
  const langTag = String(tr.lang || '').toLowerCase();
  const isConfirmedVietnamese = sourceFamily === 'vi' || /^vi(?:-|$)/i.test(langTag);
  const unknownExternalTrack = !isConfirmedVietnamese && (
    !!tr.user || !!tr.sniffUrl || langTag === 'auto' || langTag === 'user' || !langTag
  );
  const mustTranslateToVietnamese = (typeof vdubNeedsVietnameseTranslation === 'function'
    && vdubNeedsVietnameseTranslation(tr.lang, tr.origSentences)) || unknownExternalTrack;

  // English/Chinese luôn dịch xong trước S.sentences/prefetch/TTS. Track ngoài
  // không có metadata ngôn ngữ cũng fail-closed trừ khi xác nhận chắc chắn là Việt.
  if (mustTranslateToVietnamese) {
    holdOn('Đang dịch phụ đề sang tiếng Việt');
    builtSentences = await translateTrack(run, v, tr, { requiredVietnamese: true, seekGeneration });
    if (!isCurrent() || !builtSentences) return;
  } else if (langTag.startsWith('vi')) {
    builtSentences = tr.origSentences.map((s) => ({ ...s, origText: '', text: vdubApplyDict(s.text, S.transRules) }));
  } else if (IS_YT && !tr.user && cfg.preferYtVi && !S.ytFail) {
    const yt = S.ytVi[v];
    if (!yt || yt.lang !== tr.lang) {
      holdOn('Đang tải phụ đề tiếng Việt');
      S.waiting = v;
      window.postMessage({ vdub: 'tlang', vid: v, url: tr.url, tl: 'vi' }, location.origin);
      setTimeout(() => {
        if (isCurrent() && !S.sentences.length) {
          S.ytFail = true;
          start();
        }
      }, 6500);
      return;
    }
    builtSentences = attachOriginalText(yt.sentences, tr.rawSegments, tr.origSentences).map((s) => ({ ...s, text: vdubApplyDict(s.text, S.transRules) }));
  } else {
    holdOn('Đang dịch phụ đề');
    builtSentences = await translateTrack(run, v, tr, { seekGeneration });
    if (!isCurrent() || !builtSentences) return;
  }

  if (!isCurrent() || !builtSentences || !builtSentences.length) return;

  S.sentences = builtSentences;
  S.overlapWarnings = [];
  if (cfg.overlapDetectionMode === 'always' || (cfg.overlapDetectionMode === 'manual-only' && isLikelyManualSubtitle(tr.origSentences))) {
    const overlaps = detectSubtitleOverlap(S.sentences, cfg);
    S.overlapWarnings = applyOverlapResolution(overlaps, cfg);
  }
  await loadSpeakerProfilesForTrack();
  if (!isCurrent()) return;
  const vd = getVideo();
  const nowSec = vd ? vd.currentTime : 0;
  S.index = typeof vdubFindPlayableSentenceIndex === 'function'
    ? vdubFindPlayableSentenceIndex(S.sentences, subtitleClockTime(nowSec), 5)
    : findSentenceIndexForTime(S.sentences, subtitleClockTime(nowSec));

  if (vd && S.index < S.sentences.length) {
    holdOn('Đang chuẩn bị âm thanh');
    // Trên Android Lite chỉ dựng trước câu sắp phát; desktop có thể dựng thêm một câu kế.
    await prefetchAhead(S.index, cfg.ttsPrebufferCues);
    if (!isCurrent()) return;
  }

  holdOff();
  syncPlayback();
}

const BATCH = 150;

function batchFrom(vi, sents) {
  const vd = inAd() ? null : getVideo();
  const n = Math.ceil(vi.length / BATCH);
  const curIdx = vd ? findSentenceIndexForTime(sents, subtitleClockTime(vd.currentTime)) : 0;
  const cur = Math.floor(Math.min(curIdx, Math.max(0, sents.length - 1)) / BATCH);
  for (let k = 0; k < n; k++) {
    const b = (cur + k) % n;
    if (vi.slice(b * BATCH, (b + 1) * BATCH).includes(null)) return b;
  }
  return -1;
}

async function sendBatch(run, msg, b) {
  for (let tries = 0; ; tries++) {
    const r = await send({ ...msg, batch: b });
    if (run !== S.run || r?.vi || tries === 2) return r;
    await new Promise((res) => setTimeout(res, 1500 * 2 ** tries));
  }
}

async function translateRest(run, msg, targetList) {
  for (let b; run === S.run; ) {
    const viSnapshot = targetList.map((s) => (s.text === s.origText ? null : s.text));
    b = batchFrom(viSnapshot, targetList);
    if (b < 0) break;
    const r = await sendBatch(run, msg, b);
    if (run !== S.run) return;
    if (r?.vi) {
      r.vi.forEach((translated, idx) => {
        if (translated && targetList[idx]) {
          targetList[idx].text = vdubApplyDict(translated, S.transRules);
        }
      });
      shownIdx = -2; shownChunkText = '';
      continue;
    }
    return;
  }
}

// ============================================================================
// 3. PHÁT TTS TRỌN CÂU & BÁM SÁT CẢNH VIDEO (SCENE-SYNCED ATOMIC QUEUE)
// ============================================================================
function computeCatchUpMultiplier(lagSec) {
  // Nếu thời điểm chuẩn bị đọc bị trễ hơn video.currentTime từ 1.5s đến 4s,
  // tự động tăng nhẹ tốc độ đọc lên khoảng 1.15x - 1.30x cho đến khi khớp lại nhịp rồi trả về 1.0x.
  if (lagSec >= 1.5 && lagSec <= 4.0) {
    const ratio = (lagSec - 1.5) / (4.0 - 1.5);
    return Number((1.15 + ratio * 0.15).toFixed(3));
  }
  return 1.0;
}

function scheduleNextWakeup(delayMs) {
  clearTimeout(S.waitTimer);
  if (!S.enabled || S.isSpeaking) return;
  const clamped = Math.max(25, Math.min(delayMs, 30000));
  S.waitTimer = setTimeout(() => {
    syncPlayback();
  }, clamped);
}

/**
 * Vòng điều phối hàng đợi nguyên tử (Scene-Synced Atomic Queue):
 * - Nếu isSpeaking == true: KHÔNG bao giờ ngắt ngang câu đang đọc và khóa phụ đề theo câu đang đọc.
 * - Queue phát tuần tự; câu đã kết thúc quá 5s bị bỏ qua để bắt kịp video sau khi câu hiện tại kết thúc.
 * - Nếu video.currentTime < sentences[index].startTime: tạm nghỉ chờ đúng thời điểm cảnh đó.
 * - Nếu video.currentTime >= sentences[index].startTime && !isSpeaking: phát trọn câu đó.
 */
function syncPlayback() {
  const vd = getVideo();
  if (!S.enabled || sdPendingNav || !vd || !S.sentences.length || videoId()!==S.vid) return;

  if (inAd()) {
    if (!S.ad) {
      S.ad = true;
      S.seekGen++; S.run++;
      cancelCurrentSpeech(true);
      holdOff();
      showSub(-1);
    }
    return;
  }
  if (S.ad) {
    S.ad = false; mobileStatus();
    S.index = findSentenceIndexForTime(S.sentences, subtitleClockTime(vd.currentTime));
  }

  const now = subtitleClockTime(vd.currentTime);
  updateSubtitleForTime(now);

  // Đang đọc trọn một câu -> tuyệt đối không ngắt ngang giữa chừng
  if (S.isSpeaking || vd.paused || vd.seeking || S.hold || videoId() !== S.vid) return;

  if (S.index >= S.sentences.length) return;

  const playableIdx = typeof vdubFindPlayableSentenceIndex === 'function'
    ? vdubFindPlayableSentenceIndex(S.sentences, now, 5, S.index)
    : findSentenceIndexForTime(S.sentences, now);
  if (playableIdx > S.index) S.index = playableIdx;
  if (S.index >= S.sentences.length) return;
  const curSent = S.sentences[S.index];
  if (curSent?.skip) { S.index++; scheduleNextWakeup(25); return; }

  // Chờ khoảng lặng: nếu video.currentTime < sentences[index].startTime -> tạm nghỉ chờ đúng thời điểm
  if (now < curSent.startTime) {
    prefetchAhead(S.index, cfg.ttsPrebufferCues);
    const waitMs = ((curSent.startTime - now) / (vd.playbackRate || 1)) * 1000;
    scheduleNextWakeup(waitMs);
    return;
  }

  // Đã tới hoặc qua mốc startTime (trong ngưỡng <= 5s) và !isSpeaking -> phát trọn vẹn câu này
  speakSentenceAtomic(S.index, vd);
}


async function speakSentenceAtomic(idx, vd) {
  if (S.isSpeaking || !S.enabled || idx >= S.sentences.length) return;

  const sent = S.sentences[idx];
  const text = speechTextFor(idx);
  if (!text) {
    S.index = idx + 1;
    syncPlayback();
    return;
  }

  S.isSpeaking = true;
  S.speakingIdx = idx;
  showSub(idx);
  const gen = ++S.speakGen;
  const audioEpoch = S.audioEpoch;
  const seekGeneration = S.seekGen;
  const isCurrent = () => gen === S.speakGen && audioEpoch === S.audioEpoch && seekGeneration === S.seekGen && S.enabled && !inAd() && vd === getVideo() && S.vid === videoId();
  let delayedGate = null;
  if (cfg.delayedBuffer && SListenDelayedBuffer?.create && vd && !vd.paused) {
    S.bufferPausedVideo = vd;
    delayedGate = SListenDelayedBuffer.create(vd, true);
    S.delayedBufferGate = delayedGate;
  }

  try {
    // Hàng đợi nguyên tử: chỉ câu hiện tại được phát; các câu sau chỉ prefetch nhẹ.
    const curReq = requestSentenceAudio(idx);
    const audioUrl = await curReq;
    if (!isCurrent()) return;
    // Chỉ bắt đầu render câu kế sau khi render câu hiện tại kết thúc; trên Android
    // tránh chạy đồng thời hai OfflineAudioContext trong lúc dựng âm thanh nặng.
    void prefetchAhead(idx + 1, cfg.ttsPrebufferCues);

    // Nếu TTS/render trả về sau khi cue đã hết từ lâu, bỏ qua để queue bắt kịp video.
    if (subtitleClockTime(vd.currentTime) > sent.endTime + 5) {
      S.index = typeof vdubFindPlayableSentenceIndex === 'function'
        ? vdubFindPlayableSentenceIndex(S.sentences, subtitleClockTime(vd.currentTime), 5, idx + 1)
        : findSentenceIndexForTime(S.sentences, subtitleClockTime(vd.currentTime));
      return;
    }

    if (!audioUrl) {
      throw new Error('Không tạo được âm thanh đã xử lý offline; câu này được bỏ qua để không phát TTS chưa qua DSP.');
    }

    const a = ensureAudioEl();
    a.pause();
    a.src = audioUrl;
    a.volume = cfg.dubVol;
    await waitMetadata(a, 3000);
    if (!isCurrent()) return;
    if (subtitleClockTime(vd.currentTime) > sent.endTime + 5) {
      S.index = typeof vdubFindPlayableSentenceIndex === 'function'
        ? vdubFindPlayableSentenceIndex(S.sentences, subtitleClockTime(vd.currentTime), 5, idx + 1)
        : findSentenceIndexForTime(S.sentences, subtitleClockTime(vd.currentTime));
      return;
    }

    const u = userRateNow();
    let ttsRate;
    let vRate = 1;
    if (cfg.syncMode === 'off') {
      ttsRate = cfg.rate * computeCatchUpMultiplier(subtitleClockTime(vd.currentTime) - sent.startTime);
    } else {
      const nextStart = S.sentences[idx + 1] ? S.sentences[idx + 1].startTime : sent.endTime + 2.5;
      const f = vdubSyncFactors({
        ttsDur: Number.isFinite(a.duration) ? a.duration : 0,
        availDur: nextStart - subtitleClockTime(vd.currentTime),
        baseRate: cfg.rate,
        mode: cfg.syncMode,
        share: cfg.videoShare,
      });
      ttsRate = Math.max(f.ttsRate, cfg.rate * computeCatchUpMultiplier(subtitleClockTime(vd.currentTime) - sent.startTime));
      vRate = f.videoRate;
    }
    a.playbackRate = vdubClamp(ttsRate * u, 0.5, 3);
    // Playback-rate changes affect duration, not pitch; keep the browser's
    // pitch-preservation flag enabled on every rate update.
    try { a.preservesPitch = true; a.webkitPreservesPitch = true; } catch {}
    setVideoRate(vRate < 1 ? u * vRate : null);

    if (delayedGate && cfg.delayedBufferMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(1500, Math.max(0, cfg.delayedBufferMs))));
      if (!isCurrent()) return;
    }
    let finishPlayback;
    const finished = new Promise((resolve) => {
      finishPlayback = () => {
        a.onended = null;
        a.onerror = null;
        if (S.audioResolve === finishPlayback) S.audioResolve = null;
        resolve();
      };
      S.audioResolve = finishPlayback;
      a.onended = finishPlayback;
      a.onerror = () => { if (isCurrent()) overlay('Lỗi phát giọng đọc', 2500); finishPlayback(); };
    });
    try {
      await a.play();
      if (delayedGate) {
        if (S.delayedBufferGate === delayedGate) S.delayedBufferGate = null;
        if (S.bufferPausedVideo === vd) S.bufferPausedVideo = null;
        delayedGate.release();
      }
    } catch (playError) {
      finishPlayback();
      throw playError;
    }
    await finished;
  } catch (error) {
    if (error?.code !== 'VDUB_STALE_AUDIO' && isCurrent()) {
      overlay(`Không thể phát câu phụ đề: ${error?.message || error}`, 3000);
    }
  } finally {
    if (delayedGate) {
      if (S.delayedBufferGate === delayedGate) S.delayedBufferGate = null;
      if (S.bufferPausedVideo === vd) S.bufferPausedVideo = null;
      try { delayedGate.cancel(true); } catch {}
    }
    if (gen === S.speakGen && audioEpoch === S.audioEpoch) {
      setVideoRate(null);
      S.isSpeaking = false;
      S.speakingIdx = -1;
      S.index = Math.max(S.index, idx + 1);
      const keepAhead = Math.max(1, (Number(cfg.ttsPrebufferCues) || 1) + 1);
      dropAudio((k) => k >= S.index - 1 && k <= S.index + keepAhead);
      if (S.enabled && !vd.paused) syncPlayback();
    }
  }
}


function cancelCurrentSpeech(releaseResources = false) {
  clearTimeout(S.waitTimer);
  if (releaseResources) {
    S.audioEpoch++;
    dropAudio();
    S.rawFlags = {};
    for (const job of S.prefetchJobs.values()) job.resolve();
    S.prefetchJobs.clear();
    S.prefetchQueue.length = 0;
  }
  S.speakGen++;
  S.isSpeaking = false;
  S.elemPlaying = false;
  S.speakingIdx = -1;
  if (S.delayedBufferGate) {
    try { S.delayedBufferGate.cancel(!sdPendingNav && videoId()===S.vid && !inAd() && S.bufferPausedVideo===getVideo()); } catch {}
    S.delayedBufferGate = null;
    S.bufferPausedVideo = null;
  }
  setVideoRate(null);
  applyDuck();
  send({ type: 'stop' });
  if (S.audio && (S.audio.hasAttribute('src') || S.audioResolve)) {
    try {
      S.audio.onended = null;
      S.audio.onerror = null;
      S.audio.pause();
      S.audio.removeAttribute('src');
      S.audio.load();
    } catch {}
  }
  if (typeof S.audioResolve === 'function') {
    const fn = S.audioResolve;
    S.audioResolve = null;
    fn();
  }
}

// Tải/render tuần tự để điện thoại không đồng thời chạy nhiều OfflineAudioContext.
// Voice Library chỉ ánh xạ nhãn phụ đề do người dùng nhìn thấy sang cấu hình TTS,
// theo hostname hiện tại. Không nhận diện người thật và không so khớp danh tính bằng âm thanh.
function speakerProfileIdentity(i) {
  const cue = S.sentences[i];
  const label = String(cue?.speakerLabel || '').normalize('NFKC').trim();
  if (!label || /^speaker\s*#?\s*\d+$/i.test(label) || label.length > 64) return null;
  const hostname = vdubSiteProfileHost(location.hostname).slice(0, 200);
  return hostname ? { canonicalName: label, channelHint: hostname } : null;
}

function speakerConfigFor(i) {
  const cue = S.sentences[i];
  const slot = Number.isInteger(cue?.speaker) ? cue.speaker : -1;
  const identity = speakerProfileIdentity(i);
  const profile = identity ? S.voiceProfilesByLabel.get(`${identity.channelHint}::${identity.canonicalName.toUpperCase()}`) : null;
  const next = { ...cfg, speakerVoices: [...(cfg.speakerVoices || [])], speakerPersonas: [...(cfg.speakerPersonas || [])], speakerPitch: [...(cfg.speakerPitch || [])] };
  if (cfg.voiceLibraryEnabled && cfg.voiceLibraryAutoReuse && profile && slot >= 0 && slot < 8) {
    if (profile.assignedVoiceId && vdubIsKnownVoice(cfg, profile.assignedVoiceId)) next.speakerVoices[slot] = profile.assignedVoiceId;
    if (profile.assignedPersona && (profile.assignedPersona === 'inherit' || vdubIsPersona(profile.assignedPersona))) next.speakerPersonas[slot] = profile.assignedPersona;
    if (Number.isFinite(Number(profile.assignedPitch))) next.speakerPitch[slot] = vdubClampRatio(Number(profile.assignedPitch), VDUB_PITCH_MIN, VDUB_PITCH_MAX);
  }
  return next;
}

async function loadSpeakerProfilesForTrack() {
  S.voiceProfilesByLabel = new Map();
  if (!cfg.voiceLibraryEnabled || !window.vdubVoiceLibrary || !Array.isArray(S.sentences)) return;
  const identities = new Map();
  for (let i = 0; i < S.sentences.length; i++) {
    const identity = speakerProfileIdentity(i);
    if (identity) identities.set(`${identity.channelHint}::${identity.canonicalName.toUpperCase()}`, identity);
  }
  const entries = await Promise.all([...identities.entries()].map(async ([key, identity]) => {
    try { return [key, await window.vdubVoiceLibrary.lookupProfile(identity.canonicalName, identity.channelHint)]; }
    catch { return [key, null]; }
  }));
  for (const [key, profile] of entries) if (profile) S.voiceProfilesByLabel.set(key, profile);
  try { await window.vdubVoiceLibrary.cleanupOldProfiles(cfg.voiceLibraryMaxProfiles, cfg.voiceLibraryTTLDays); } catch {}
}

async function fingerprintTtsUrl(url, i, voiceId, ratio) {
  if (!cfg.voiceLibraryEnabled || !window.vdubVoiceLibrary) return;
  const identity = speakerProfileIdentity(i);
  if (!identity || !url || S.fingerprintJobs.has(url)) return;
  S.fingerprintJobs.add(url);
  const videoKey = S.vid;
  let decodeCtx = null;
  try {
    const cue = S.sentences[i];
    const slot = Number.isInteger(cue?.speaker) ? cue.speaker : 0;
    const voiceCfg = speakerConfigFor(i);
    let fingerprint = null;

    // Voice Library remains useful without acoustic analysis: it can remember
    // the user's explicit TTS voice/persona/pitch assignment. Fingerprinting
    // is an optional advisory layer over S-Listen-generated TTS output only.
    if (cfg.voiceLibraryFingerprintEnabled && window.vdubFingerprint) {
      const response = await fetch(url);
      if (!response.ok) return;
      const data = await response.arrayBuffer();
      if (!data.byteLength || data.byteLength > 8 * 1024 * 1024 || videoKey !== S.vid) return;
      const AudioCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!AudioCtx) return;
      decodeCtx = new AudioCtx(1, 1, 16000);
      const decoded = await decodeCtx.decodeAudioData(data.slice(0));
      if (videoKey !== S.vid) return;
      const channels = Math.max(1, decoded.numberOfChannels || 1);
      const length = Math.min(decoded.length, decoded.sampleRate * 12);
      const mono = new Float32Array(length);
      for (let ch = 0; ch < channels; ch++) {
        const channel = decoded.getChannelData(ch);
        for (let n = 0; n < length; n++) mono[n] += (channel[n] || 0) / channels;
      }
      fingerprint = window.vdubFingerprint.computeFingerprint(mono, decoded.sampleRate, {
        stride: (IS_MOBILE || cfg.androidLiteMode) ? cfg.fingerprintAndroidStride : 1,
      });
      if (!fingerprint || videoKey !== S.vid) return;
    }

    const existing = await window.vdubVoiceLibrary.lookupProfile(identity.canonicalName, identity.channelHint).catch(() => null);
    const drift = fingerprint && existing?.fingerprint
      ? window.vdubFingerprint.checkDrift(fingerprint, existing.fingerprint, { threshold: cfg.voiceLibraryDriftThreshold })
      : null;
    if (videoKey !== S.vid) return;
    const profile = await window.vdubVoiceLibrary.upsertProfile({
      ...identity,
      schemaVersion: 1,
      storageScope: 'local-device',
      assignedVoiceId: String(voiceId || voiceCfg.speakerVoices[slot] || cfg.voice).slice(0, 160),
      assignedPersona: String(voiceCfg.speakerPersonas[slot] || 'inherit').slice(0, 80),
      assignedPitch: Number(voiceCfg.speakerPitch[slot]) || 1,
      ...(fingerprint ? { fingerprint, fingerprintSource: 'generated-tts-output' } : {}),
      sampleCount: fingerprint ? 1 : (Number(existing?.sampleCount) || 1),
    });
    if (profile) S.voiceProfilesByLabel.set(`${identity.channelHint}::${identity.canonicalName.toUpperCase()}`, profile);
    if (drift?.drift && cfg.voiceLibraryDriftWarningsEnabled && !S.fpDriftShown) {
      S.fpDriftShown = true;
      overlay('Đặc trưng TTS của nhãn người nói thay đổi đáng kể; hãy kiểm tra cấu hình giọng.', 3500);
    }
  } catch {
    // Fingerprint/library is advisory only; TTS playback must never depend on it.
  } finally {
    try { if (decodeCtx && decodeCtx.state !== 'closed') await decodeCtx.close(); } catch {}
    S.fingerprintJobs.delete(url);
  }
}

// Một worker prefetch duy nhất: các lần timeupdate chỉ bổ sung việc, không tạo
// nhiều OfflineAudioContext song song. Queue được gắn run/seek/audio epoch để bỏ việc cũ.
function startPrefetchWorker() {
  if (S.prefetchWorker) return S.prefetchWorker;
  const worker = (async () => {
    while (S.prefetchQueue.length) {
      const job = S.prefetchQueue.shift();
      const current = job.run === S.run && job.seekGeneration === S.seekGen &&
        job.audioEpoch === S.audioEpoch && job.videoKey === S.vid;
      if (current) {
        try { await sentenceAudio(job.index, voiceFor(job.index), pitchRatioFor(job.index)); } catch {}
      }
      if (S.prefetchJobs.get(job.key) === job) S.prefetchJobs.delete(job.key);
      job.resolve();
    }
  })();
  S.prefetchWorker = worker;
  worker.finally(() => {
    if (S.prefetchWorker === worker) S.prefetchWorker = null;
    // Bao phủ race nhỏ: việc mới có thể được thêm ngay khi worker vừa thoát vòng lặp.
    if (S.prefetchQueue.length) void startPrefetchWorker();
  });
  return worker;
}

function prefetchAhead(startIdx, count) {
  const run = S.run;
  const seekGeneration = S.seekGen;
  const audioEpoch = S.audioEpoch;
  const videoKey = S.vid;
  const deviceLimit = (IS_MOBILE || cfg.androidLiteMode) ? 1 : 3;
  const limit = Math.max(1, Math.min(deviceLimit, Number(cfg.ttsPrebufferCues) || 1));
  const end = Math.min(S.sentences.length, startIdx + Math.max(0, Math.min(Number(count) || limit, limit)));
  const waiting = [];
  for (let index = startIdx; index < end; index++) {
    if (run !== S.run || seekGeneration !== S.seekGen || audioEpoch !== S.audioEpoch || videoKey !== S.vid) break;
    const key = `${run}:${seekGeneration}:${audioEpoch}:${videoKey}:${index}`;
    let job = S.prefetchJobs.get(key);
    if (!job) {
      const prefix = `${videoKey}:${index}:`;
      const cached = Object.keys(S.audioCache).some((cacheKey) => cacheKey.startsWith(prefix));
      if (cached) continue;
      let resolve;
      const promise = new Promise((done) => { resolve = done; });
      job = { key, index, run, seekGeneration, audioEpoch, videoKey, promise, resolve };
      S.prefetchJobs.set(key, job);
      S.prefetchQueue.push(job);
    }
    waiting.push(job.promise);
  }
  if (S.prefetchQueue.length) void startPrefetchWorker();
  return Promise.all(waiting);
}


// Hệ số cao độ hiệu lực của câu i (giọng của câu × người nói nếu bật)
function confirmedSpeakerFor(i) {
  const s=S.sentences[i];
  return s && Number.isInteger(s.speaker) && Number(s.speakerConfidence)>=0.7 && ['label','vtt','asr'].includes(s.speakerSource) ? s.speaker : undefined;
}
function pitchRatioFor(i) {
  return vdubPitchRatio(speakerConfigFor(i), voiceFor(i), confirmedSpeakerFor(i));
}

// Âm thanh gốc từ nguồn TTS. Nguồn có tham số cao độ thì gửi phần trăm; cờ pitchApplied được lưu vào S.rawFlags.
function rawBlobFor(rawKey, text, voice, nativePct) {
  if (S.audioCache[rawKey]) return S.audioCache[rawKey];
  const req = { type: 'synth', text, voice, pitch: nativePct };
  const p = (S.audioCache[rawKey] = send(req)
    .then(async (r) => {
      if (!r?.b64) {
        throw Object.assign(new Error(r?.error || 'TTS lỗi'), { code: r?.code, why: r?.why });
      }
      if (r.fallback && !S.fbShown) {
        S.fbShown = true;
        overlay('Giọng chính đang lỗi, tạm dùng giọng dự phòng', 2500);
      }
      if(S.audioCache[rawKey]===p)S.rawFlags[rawKey] = !!r.pitchApplied;
      return blobUrlFromB64(r.b64, r.mime);
    })
    .catch((e) => {
      if (S.audioCache[rawKey] === p) delete S.audioCache[rawKey];
      throw e;
    }));
  return p;
}

// Câu đọc hoàn chỉnh theo giọng và hệ số cao độ. Nguồn không tự đổi cao độ → tiện ích xử lý trên thiết bị.
// Chặn phát bản gốc nếu render lỗi.
function sentenceAudio(i, voiceId, ratio) {
  const text = speechTextFor(i);
  if (!text) return Promise.reject(new Error('Câu trống'));
  // Kế hoạch chung (defaults.js): giọng nguồn, có gửi cao độ cho nguồn không, EQ của giọng tùy chỉnh
  const speaker = confirmedSpeakerFor(i);
  const audioEpoch = S.audioEpoch;
  const videoKey = S.vid;
  const plan = vdubVoicePlan(speakerConfigFor(i), voiceId, ratio, speaker);
  const eqKey = vdubPlanKey(plan);
  const finalKey = `${S.vid}:${i}:${voiceId}:r${ratio}:${eqKey}:${vdubHash(text)}`;
  if (S.audioCache[finalKey]) return S.audioCache[finalKey];
  const rawKey = `${S.vid}:${i}:${plan.base}:p${plan.nativePct}:${vdubHash(text)}`;
  const p = (S.audioCache[finalKey] = (async () => {
    const rawUrl = await rawBlobFor(rawKey, text, plan.base, plan.nativePct);
    if (audioEpoch !== S.audioEpoch || videoKey !== S.vid) throw Object.assign(new Error('Tác vụ âm thanh thuộc seek/video cũ'), { code: 'VDUB_STALE_AUDIO' });
    // Nguồn đã đổi cao độ thật sự (pitchApplied) thì không đổi lại; ngược lại tiện ích tự đổi
    const devicePitch = S.rawFlags[rawKey] ? plan.devicePitch : plan.requestedPitch;
    const needPitch = plan.pitchWanted && Math.abs(devicePitch - 1) >= 1e-3;

    try {
      const processedUrl = await vdubFinalizeUrl(rawUrl, { forceRender:true, pitch: needPitch ? devicePitch : 1, eq: plan.eq, band: plan.band, effects: plan.effects, ...(plan.dspOptions || {}) });
      if (audioEpoch !== S.audioEpoch || videoKey !== S.vid) {
        if (processedUrl && processedUrl !== rawUrl) URL.revokeObjectURL(processedUrl);
        throw Object.assign(new Error('Tác vụ render thuộc seek/video cũ'), { code: 'VDUB_STALE_AUDIO' });
      }
      if (!processedUrl || processedUrl === rawUrl) {
        throw new Error('Bộ render không tạo ra âm thanh mới đã xử lý');
      }
      return processedUrl;
    } catch (e) {
      if (e?.code === 'VDUB_STALE_AUDIO') throw e;
      if (!S.pitchWarned) {
        S.pitchWarned = true;
        overlay('Không thể xử lý âm thanh offline — đã chặn phát bản TTS gốc chưa qua DSP.', 4000);
      }
      // Tuyệt đối không phát raw TTS khi render thất bại. Reapply giữ blob cũ;
      // lượt phát mới báo lỗi thay vì bỏ qua Peak Guard/EQ/Persona.
      if (S.reapplying) {
        const failure = new Error(`Không thể render lại câu đang phát: ${e && e.message ? e.message : e}`);
        failure.code = 'VDUB_DSP_RENDER';
        throw failure;
      }
      const failure = new Error(`Không thể render âm thanh offline: ${e && e.message ? e.message : e}`);
      failure.code = 'VDUB_DSP_RENDER';
      throw failure;
    }
  })().catch((e) => {
    if (S.audioCache[finalKey] === p) delete S.audioCache[finalKey];
    throw e;
  }));
  return p.then((url) => {
    void fingerprintTtsUrl(url, i, voiceId, ratio);
    return url;
  });
}

function dropAudio(keep = () => false) {
  // Keys may contain colons. Parse after the
  // full video prefix instead of splitting on the first colon, or valid queued
  // Blob URLs for the current multi-part video will be revoked too early.
  const videoPrefix = S.vid ? `${S.vid}:` : '';
  for (const k in S.audioCache) {
    const isCurrentVideo = !!videoPrefix && k.startsWith(videoPrefix);
    const remainder = isCurrentVideo ? k.slice(videoPrefix.length) : '';
    const idxPart = isCurrentVideo ? Number(remainder.split(':', 1)[0]) : NaN;
    if (isCurrentVideo && Number.isInteger(idxPart) && keep(idxPart)) continue;
    S.audioCache[k].then(URL.revokeObjectURL, () => {});
    delete S.audioCache[k];
    if(S.rawFlags)delete S.rawFlags[k];
  }
}

// ============================================================================
// 4. SỰ KIỆN TRÌNH PHÁT: TIMEUPDATE, SEEKED, PAUSE, PLAY, CHUYỂN VIDEO (SPA)
// ============================================================================
function holdOn(msg) {
  if (inAd()) return;
  const vd = getVideo();
  if (!S.hold) S.hold = { resume: !!vd && !vd.paused, video: vd, vid: videoId() };
  vd?.pause();
  loader(msg);
}

function holdOff() {
  loader(null);
  if (!S.hold) return;
  const resume = S.hold.resume && !sdPendingNav && S.hold.video===getVideo() && S.hold.vid===videoId();
  S.hold = null;
  if (resume) getVideo()?.play().catch(() => {});
}

const onPlayer = (e) => S.enabled && !sdPendingNav && S.vid===videoId() && e.target instanceof HTMLVideoElement && e.target === getVideo();

document.addEventListener('timeupdate', (e) => {
  if (onPlayer(e)) syncPlayback();
}, true);
document.addEventListener('seeking', (e) => {
  if (!onPlayer(e)) return;
  S.seekGen++;
  S.run++;
  clearTimeout(S.seekRestartTimer);
  cancelCurrentSpeech(true);
  showSub(-1);
},true);
// Tua video (seeked): Hủy âm thanh đang phát ngay lập tức và tìm lại index câu gần nhất
document.addEventListener('seeked', (e) => {
  if (!onPlayer(e)) return;
  S.seekGen++;
  clearTimeout(S.seekRestartTimer);
  cancelCurrentSpeech(true);
  holdOff();
  if (S.sentences.length) {
    S.index = typeof vdubFindPlayableSentenceIndex === 'function'
      ? vdubFindPlayableSentenceIndex(S.sentences, subtitleClockTime(e.target.currentTime), 5)
      : findSentenceIndexForTime(S.sentences, subtitleClockTime(e.target.currentTime));
    if (!e.target.paused && S.index < S.sentences.length) {
      prefetchAhead(S.index, cfg.ttsPrebufferCues);
      syncPlayback();
    }
  } else if (S.enabled) {
    // Nếu đang dịch/tải sub khi người dùng tua, hủy run cũ và khởi tạo lại theo mốc mới.
    S.run++;
    const targetVid = videoId();
    S.seekRestartTimer = setTimeout(() => {
      if (S.enabled && targetVid && targetVid === videoId()) start();
    }, 120);
  }
}, true);

// Tạm dừng (pause): Dừng đọc ngay (trừ lúc extension đang tự pause để tải phụ đề)
document.addEventListener('pause', (e) => {
  if (S.bufferPausedVideo === e.target) return;
  if (!onPlayer(e) || S.hold) return;
  cancelCurrentSpeech();
}, true);

// Phát tiếp (play): Đồng bộ lại hàng đợi
document.addEventListener('play', (e) => {
  if (!onPlayer(e)) return;
  if (S.hold) {
    S.hold.resume = true;
    e.target.pause();
    return;
  }
  syncPlayback();
}, true);

// Chuyển sang video YouTube khác (SPA navigation trên cả PC lẫn Mobile)
function handleVideoNavigation() {
  const newVid = videoId();
  if (newVid === S.vid) return;
  invalidateVideo();
  clearTimeout(sdNavTimeout);
  sdPendingNav=false;
  vdubPreviewStopCurrent();

  S.seekGen++;
  S.run++;
  clearTimeout(S.seekRestartTimer);
  if(S.enabled || S.isSpeaking || S.duckedMedia.size)cancelCurrentSpeech(true);
  holdOff();
  S.sentences = [];
  S.index = 0;
  S.ad=false;
  S.waiting='';
  // A timedtext packet for the next URL can beat the SPA navigation event.
  S.tracks = newVid && S.tracks[newVid] ? { [newVid]: S.tracks[newVid] } : {};
  S.ytVi = newVid && S.ytVi[newVid] ? { [newVid]: S.ytVi[newVid] } : {};
  S.ytFail = false;
  S.noCapsVid = '';
  S.noCapsReason = '';
  overlay(null);

  window.postMessage({ vdub: 'reset', vid: newVid }, location.origin);



  if (!S.enabled) {
    S.vid = newVid;
    return;
  }

  if (!newVid) {
    toggle(true);
    S.vid=newVid;
    return;
  }

  S.vid = newVid;
  if (sdWantDub) {
    const runAtNav = ++S.run;
    // Tắt phụ đề cũ và bật lại phụ đề mới trên trình phát (fix lỗi Mobile đọc lại sub video cũ)
    cycleSubtitlesForVideo(newVid, false);
    setTimeout(() => {
      if (S.enabled && S.run === runAtNav && videoId() === newVid) {
        start();
      }
    }, 650);
  } else {
    toggle();
  }
}

// A cancelled SPA navigation (or a timestamp link within the same
// video) can emit start + finish without changing the ID. Recover then too.
let sdPendingNav=false,sdNavTimeout=0;
function sdSettleNav(){
  clearTimeout(sdNavTimeout);
  if(videoId()!==S.vid)return handleVideoNavigation();
  if(!sdPendingNav)return;
  sdPendingNav=false;
  if(S.enabled && videoId() && !S.sentences.length) start();
}
document.addEventListener('yt-navigate-start', () => {
  if (!IS_YT || !S.enabled) return;
  sdPendingNav=true;
  S.seekGen++;
  S.run++;
  clearTimeout(S.seekRestartTimer);
  cancelCurrentSpeech(true);
  if(S.hold) S.hold.resume=false;
  holdOff();
  S.sentences = [];
  S.index = 0;
  S.waiting = '';
  clearTimeout(sdNavTimeout);
  sdNavTimeout=setTimeout(sdSettleNav,1600);
}, true);
document.addEventListener('yt-navigate-finish', sdSettleNav);
window.addEventListener('yt-page-data-updated', handleVideoNavigation);
window.addEventListener('popstate', sdSettleNav);
window.addEventListener('pageshow', () => {
  if (IS_NATIVE_VIDEO_SITE) {
    const current = videoId();
    if (current !== S.vid) handleVideoNavigation();
    if (current) window.postMessage({ vdub: 'probe', vid: current }, location.origin);
  }
});
// The popup may open immediately after reload; seed S.vid and ask the MAIN-world hook
// to re-check the current player response even if navigation events already fired.
if (IS_NATIVE_VIDEO_SITE) {
  setTimeout(() => {
    const current = videoId();
    if (current && !S.vid) S.vid = current;
    if (current) window.postMessage({ vdub: 'probe', vid: current }, location.origin);
  }, 0);
}
// Navigation and volume fallback now share the mobile player's scheduler.
// ============================================================================
// 5. GIẢM ÂM GỐC (AUDIO DUCKING)
// ============================================================================
function getDuckingTargets() {
  const targets = new Set();
  const primary = getVideo();
  if (primary instanceof HTMLMediaElement && primary !== S.audio) targets.add(primary);
  // Một số website phát tiếng qua <audio> riêng hoặc thay video element khi SPA đổi tập.
  // Không bao giờ áp dụng âm gốc lên chính audio TTS của tiện ích.
  for (const group of [sdVideos,document.getElementsByTagName('audio')]) for (const media of group) {
    if (!(media instanceof HTMLMediaElement) || media === S.audio) continue;
    if (!media.paused && !media.ended && media.readyState >= 2) targets.add(media);
  }
  return targets;
}

const VDUB_DUCK_FADE_MS = 170;

function cancelMediaVolumeFade(state) {
  if (state?.fadeFrame && typeof cancelAnimationFrame === 'function') {
    try { cancelAnimationFrame(state.fadeFrame); } catch {}
  }
  if (state) {
    state.fadeFrame = 0;
    state.fadeToken = (Number(state.fadeToken) || 0) + 1;
  }
}

function writeManagedVolume(media, state, value) {
  const target = Math.max(0, Math.min(1, Number(value) || 0));
  state.applied = target;
  try { media.volume = target; } catch {}
}

function animateManagedVolume(media, state, target, duration = VDUB_DUCK_FADE_MS, onDone = null) {
  const finalTarget = Math.max(0, Math.min(1, Number(target) || 0));
  const hidden = document.hidden || (typeof playerTools!=='undefined' && playerTools.hidden());
  if (state.fadeTarget != null && Math.abs(state.fadeTarget - finalTarget) < 0.002 && !(hidden && state.fadeFrame)) return;
  cancelMediaVolumeFade(state);
  state.fadeTarget = finalTarget;
  const from = Math.max(0, Math.min(1, Number(media.volume) || 0));
  if (hidden || duration <= 0 || Math.abs(from - finalTarget) < 0.003 || typeof requestAnimationFrame !== 'function') {
    writeManagedVolume(media, state, finalTarget);
    state.fadeTarget = finalTarget;
    if (onDone) onDone();
    return;
  }
  const token = state.fadeToken;
  const started = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const step = (stamp) => {
    if (state.fadeToken !== token) return;
    const now = Number.isFinite(stamp) ? stamp : Date.now();
    const progress = Math.max(0, Math.min(1, (now - started) / duration));
    // Smoothstep fade avoids a click when ducking starts or ends.
    const eased = progress * progress * (3 - 2 * progress);
    writeManagedVolume(media, state, from + (finalTarget - from) * eased);
    if (progress < 1) state.fadeFrame = requestAnimationFrame(step);
    else {
      state.fadeFrame = 0;
      state.fadeTarget = finalTarget;
      writeManagedVolume(media, state, finalTarget);
      if (onDone) onDone();
    }
  };
  state.fadeFrame = requestAnimationFrame(step);
}

function restoreManagedMedia(media, state, removeAfter = true, immediate = false) {
  if (!state) return;
  cancelMediaVolumeFade(state);
  const finish = () => {
    if (removeAfter && S.duckedMedia.get(media) === state) S.duckedMedia.delete(media);
  };
  if (immediate) {
    writeManagedVolume(media, state, state.volume);
    finish();
  } else {
    state.fadeTarget = null;
    animateManagedVolume(media, state, state.volume, VDUB_DUCK_FADE_MS, finish);
  }
}

function applyDuck() {
  // sourceVol là mức tổng thể. Khi TTS đang phát, giảm thêm về 10% mức tổng thể đó.
  const sourceScale = Math.max(0, Math.min(1, Number(cfg.sourceVol ?? 1)));
  const shouldControl = S.enabled && !inAd();
  if (shouldControl) {
    const targets = getDuckingTargets();
    const speechScale = (S.enabled && S.elemPlaying) ? VDUB_AUTO_DUCK_LEVEL : 1;
    const scale = sourceScale * speechScale;
    for (const media of targets) {
      let state = S.duckedMedia.get(media);
      if (!state) {
        state = { volume: media.volume, applied: null, scale, sourceScale, speechScale, fadeFrame: 0, fadeToken: 0, fadeTarget: null };
        S.duckedMedia.set(media, state);
      }
      state.sourceScale = sourceScale;
      state.speechScale = speechScale;
      state.scale = scale;
      // Nếu user đổi âm lượng bằng native player trong khi fade đang chạy, volumechange
      // sẽ cập nhật state.volume; fade luôn hướng về baseline mới, không nhân hệ số lặp lại.
      const target = vdubDuckedVolumeTarget(state.volume, sourceScale, speechScale);
      animateManagedVolume(media, state, target);
    }
    // Media vừa dừng/biến mất khỏi trang: phục hồi baseline trước khi bỏ theo dõi.
    for (const [media, state] of S.duckedMedia) {
      if (!targets.has(media)) restoreManagedMedia(media, state, true, false);
    }
    const primary = getVideo();
    const primaryState = primary && S.duckedMedia.get(primary);
    S.baseVol = primaryState ? primaryState.volume : null;
    S.ourVol = primaryState ? primaryState.applied : null;
    return;
  }

  // Khi tắt S-Listen, khôi phục chính xác volume do website/user đặt trước đó.
  for (const [media, state] of S.duckedMedia) restoreManagedMedia(media, state, true, false);
  S.baseVol = null;
  S.ourVol = null;
}

function restoreAllManagedVolumesImmediately() {
  for (const [media, state] of S.duckedMedia) restoreManagedMedia(media, state, true, true);
  S.duckedMedia.clear();
  S.baseVol = null;
  S.ourVol = null;
}


document.addEventListener('volumechange', (e) => {
  const media = e.target;
  if (!(media instanceof HTMLMediaElement)) return;
  const state = S.duckedMedia.get(media);
  if (!state) return;
  // Event do chính fade vừa ghi: không quy ngược baseline.
  if (state.applied != null && Math.abs(media.volume - state.applied) < 0.006) return;
  // Volume thay đổi từ UI website hoặc người dùng: hủy fade cũ, suy ra baseline mới.
  cancelMediaVolumeFade(state);
  state.fadeTarget = null;
  const sourceScale = Number(state.sourceScale);
  if (Number.isFinite(sourceScale) && sourceScale > 0.0001) {
    // Chỉ đảo hệ số âm gốc tổng thể; không đảo hệ số duck 10% khi TTS đang chạy.
    state.volume = vdubBaseVolumeFromUserChange(media.volume, sourceScale);
  } else {
    // Khi mức tổng thể là 0, giữ volume mới làm baseline để có thể phục hồi an toàn.
    state.volume = Math.max(0, Math.min(1, media.volume));
  }
  state.applied = media.volume;
  if (!lostExt()) applyDuck();
}, true);

window.addEventListener('pagehide', restoreAllManagedVolumesImmediately, { once: true });
window.addEventListener('beforeunload', restoreAllManagedVolumesImmediately, { once: true });

// ============================================================================
// 6. HIỂN THỊ PHỤ ĐỀ SONG NGỮ & THANH ĐIỀU KHIỂN S-LISTEN
// ============================================================================
function overlayEl() {

  const player = getPlayer();
  if (!player) return null;
  let el = player.querySelector('.vdub-sub');
  if (!el) {
    el = document.createElement('div');
    el.className = 'vdub-sub';
    for (const name of ['vdub-vi','vdub-en']) el.appendChild(Object.assign(document.createElement('div'),{className:name}));
    player.appendChild(el);
    styleSubEl(el);
  }
  return el;
}

let statusTimer;
function overlay(msg, ms) {
  if (msg) mobileStatus(msg);
  const el = overlayEl();
  if (!el) return;
  clearTimeout(statusTimer);
  el.querySelector('.vdub-vi').textContent = msg || '';
  el.querySelector('.vdub-en').textContent = '';
  el.hidden = !msg;
  S.status = !!msg;
  shownIdx = -2; shownChunkText = '';
  if (msg && ms) {
    statusTimer = setTimeout(() => {
      overlay(null);
      syncPlayback();
    }, ms);
  }
}

function loader(msg) {
  mobileStatus(msg || '');
  const player = getPlayer();
  if (!player) return;
  let el = player.querySelector('.vdub-load');
  if (!el) {
    el = document.createElement('div');
    el.className = 'vdub-load';
    el.setAttribute('role', 'status');
    for (const name of ['vdub-spin','vdub-load-txt']) el.appendChild(Object.assign(document.createElement('div'),{className:name}));
    player.appendChild(el);
  }
  el.hidden = !msg;
  el.querySelector('.vdub-load-txt').textContent = msg || '';
}

let shownIdx = -2;
let shownChunkText = '';
function formatRollingSub(text, progressRatio) {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 6) return words.join(' ');
  const chunks = [];
  let idx = 0;
  while (idx < words.length) {
    const rem = words.length - idx;
    const take = rem <= 6 ? rem : (rem === 7 ? 4 : (rem >= 11 ? 6 : 5));
    chunks.push(words.slice(idx, idx + take).join(' '));
    idx += take;
  }
  const r = Math.max(0, Math.min(0.999, Number.isFinite(progressRatio) ? progressRatio : 0));
  return chunks[Math.min(chunks.length - 1, Math.floor(r * chunks.length))] || '';
}

function updateSubtitleForTime(nowSec) {
  if (!S.sentences.length) return;
  // Khi giọng đang đọc trọn một câu, luôn giữ nguyên phụ đề của câu đang đọc trên màn hình
  if (S.isSpeaking && S.speakingIdx >= 0 && S.speakingIdx < S.sentences.length) {
    showSub(S.speakingIdx);
    return;
  }
  let activeIdx = -1;
  for (let i = 0; i < S.sentences.length; i++) {
    const s = S.sentences[i];
    if (nowSec >= s.startTime && nowSec <= s.endTime + 0.35) {
      activeIdx = i;
      break;
    }
  }
  showSub(activeIdx);
}


function showSub(i) {
  if (S.status) return;
  const el = overlayEl();
  if (!el) return;
  const mode = cfg.subMode || 'bilingual';
  if (i < 0 || mode === 'off' || !S.sentences[i]) {
    if (!el.hidden) el.hidden = true;
    shownIdx = i;
    shownChunkText = '';
    return;
  }
  const s = S.sentences[i];
  const vd = getVideo();
  const durMs = Math.max(400, (s.endTime - s.startTime) * 1000);
  const ratio = vd ? (vd.currentTime * 1000 - s.startTime * 1000) / durMs : 0;
  const viLine = cfg.subChunk ? formatRollingSub(s.text, ratio) : s.text;
  const enSrc = mode === 'bilingual' ? s.origText || '' : '';
  const enLine = enSrc ? (cfg.subChunk ? formatRollingSub(enSrc, ratio) : enSrc) : '';
  if (!viLine) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const key = `${viLine}\u0001${enLine}`;
  if (i !== shownIdx || key !== shownChunkText) {
    shownIdx = i;
    shownChunkText = key;
    el.querySelector('.vdub-vi').textContent = viLine;
    el.querySelector('.vdub-en').textContent = enLine;
  }
}

function styleSubEl(el) {
  if (!el) return;
  el.style.setProperty('--vdub-vi-size', SUB_SIZE_CSS[cfg.subSize] || SUB_SIZE_CSS.md);
  el.style.setProperty('--vdub-bg', String(cfg.subBg));
  el.style.setProperty('--vdub-bottom', `${cfg.subBottom}%`);
}

function applySubStyle() {
  styleSubEl(document.querySelector('.vdub-sub'));
}

// Văn bản đọc = câu đã định dạng + từ điển cách đọc (phụ đề hiển thị giữ nguyên)
function speechTextFor(i) {
  if (S.sentences[i]?.skip) return '';
  const base = formatSpeechSentence(S.sentences, i);
  // Fail-safe: labels tường minh không bao giờ được chuyển sang TTS, kể cả track cũ/cache track nhập tay.
  const clean = base && typeof vdubStripSpeakerPrefix === 'function' ? vdubStripSpeakerPrefix(base) : base;
  return clean ? vdubApplyDict(clean, S.ttsRules) : '';
}

// Kotlin quản lý retry và dự phòng. Giữ nguyên lỗi khi Edge thất bại.
async function requestSentenceAudio(idx) {
  return sentenceAudio(idx, voiceFor(idx), pitchRatioFor(idx));
}

function ensureAudioEl() {
  if (!S.audio) {
    S.audio = new Audio();
    S.audio.preload = 'auto';
    S.audio.preservesPitch = true;
    S.audio.webkitPreservesPitch = true;
    // Trạng thái phát thật (không dựa vào AudioContext): chỉ true khi trình duyệt báo đang phát
    S.audio.addEventListener('playing', () => { S.elemPlaying = true; applyDuck(); tuneSubtitleOffsetFromPlayback(); });
    for (const ev of ['pause', 'ended', 'emptied', 'error']) {
      S.audio.addEventListener(ev, () => { S.elemPlaying = false; applyDuck(); });
    }
  }
  return S.audio;
}

// Chờ metadata (để biết thời lượng thật của câu) nhưng không chờ quá ms mili-giây
function waitMetadata(a, ms) {
  return new Promise((resolve) => {
    let timer = null;
    const done = () => {
      clearTimeout(timer);
      a.removeEventListener('loadedmetadata', done);
      a.removeEventListener('error', done);
      resolve();
    };
    timer = setTimeout(done, ms);
    a.addEventListener('loadedmetadata', done);
    a.addEventListener('error', done);
  });
}

function userRateNow() {
  if (S.adapting) return S.userRate || 1;
  const vd = getVideo();
  return (vd && vd.playbackRate) || 1;
}

// Đặt tốc độ video để đồng bộ (target) hoặc trả về tốc độ người dùng đã chọn (null).
function setVideoRate(target) {
  const vd = getVideo();
  if (target == null) {
    if (S.adapting) {
      S.adapting = false;
      S.setRate = null;
      if (vd && Math.abs(vd.playbackRate - S.userRate) > 0.001) vd.playbackRate = S.userRate;
    }
    return;
  }
  if (!vd) return;
  if (!S.adapting) {
    S.adapting = true;
    S.userRate = vd.playbackRate || 1;
  }
  S.setRate = target;
  if (Math.abs(vd.playbackRate - target) > 0.001) vd.playbackRate = target;
}

function cycleSubtitleMode(mode) {
  const cur = VDUB_SUB_MODES.indexOf(cfg.subMode);
  const next = VDUB_SUB_MODES.includes(mode) ? mode : VDUB_SUB_MODES[(cur + 1) % VDUB_SUB_MODES.length];
  cfg.subMode = next;
  cfg.showSubs = next !== 'off';
  cfg.subBilingual = next === 'bilingual';
  chrome.storage.local.set({ subMode: next, showSubs: cfg.showSubs, subBilingual: cfg.subBilingual });
  applySubStyle();
  updateSubtitleForTime(subtitleClockTime(getVideo()?.currentTime || 0));
  if (S.enabled) {
    const label = { off: 'Phụ đề: tắt', vi: 'Phụ đề: tiếng Việt', bilingual: 'Phụ đề: song ngữ' }[next];
    overlay(label, 1200);
  }
  return next;
}

function swapDuck() {
  // Alt+S đổi mức Âm gốc tổng thể; không thay đổi tỷ lệ duck riêng của TTS.
  if (S.sourceVolSaved != null) {
    cfg.sourceVol = S.sourceVolSaved;
    S.sourceVolSaved = null;
  } else {
    S.sourceVolSaved = cfg.sourceVol;
    cfg.sourceVol = cfg.sourceVolToggleLevel;
  }
  applyDuck();
  chrome.storage.local.set({ sourceVol: cfg.sourceVol });
  syncBarUI();
  if (S.enabled) overlay(`Âm gốc: ${Math.round(cfg.sourceVol * 100)}%`, 1200);
}

function nextVoice(step) {
  const list = vdubOrderedVoices(cfg).map(([v]) => v);
  if (!list.length) {
    overlay('Bạn đã ẩn tất cả giọng. Hãy khôi phục một giọng trong Cài đặt.', 2200);
    return;
  }
  const i = list.indexOf(cfg.voice);
  const base = i >= 0 ? i : (step >= 0 ? -1 : 0);
  const v = list[(base + step + list.length) % list.length];
  cfg.voice = v;
  S.cloudErr = false;
  chrome.storage.local.set({ voice: v });
  syncBarUI();
  if (S.enabled) overlay(`Giọng: ${currentVoiceLabel()}`, 1200);
}

// Khóa cấu hình làm đổi âm sắc/cao độ của giọng: áp dụng ngay cho câu đang phát (nếu đang thật sự phát)
const VOICE_SHAPE_KEYS = ['mobileEq','persona', 'speakerPersonas', 'customVoices', 'voicePitch', 'speakerPitch', 'pitchEngine', 'customPitchNative', 'widePitch', 'pitchSafeMin', 'pitchSafeMax', 'formantCompensation', 'voiceEffectsEnabled', 'androidLiteMode', 'pitchWsolaEnabled', 'speechFilterEnabled', 'peakGuardEnabled', 'peakCeiling', 'outputMono', 'outputSampleRate'];
// Khóa làm cache âm thanh cũ không còn đúng
const VOICE_AUDIO_KEYS = [...VOICE_SHAPE_KEYS, 'voice', 'speakerVoices', 'multiSpeaker', 'speakerSlotLimit', 'ttsDict'];
let reapplyTimer = null;

// Gộp các thay đổi liên tiếp (kéo thanh trượt) rồi mới áp dụng lại một lần
function scheduleCurrentReapply() {
  clearTimeout(reapplyTimer);
  const delay = Number(cfg && cfg.reapplyDebounceMs);
  reapplyTimer = setTimeout(reapplyCurrentSentence, Number.isFinite(delay) ? Math.min(1200, Math.max(100, delay)) : 320);
}

// Thay âm thanh của câu đang phát bằng bản có thiết lập mới, giữ nguyên vị trí phát (theo tỷ lệ thời lượng).
// Chỉ chạy khi phần tử audio đang thật sự phát; blob cũ KHÔNG bị thu hồi (còn trong cache cho tới khi hết câu),
// nếu đổi thất bại thì quay lại blob cũ đúng vị trí cũ để câu không bị gián đoạn.
async function reapplyCurrentSentence() {
  if (S.reapplying) {
    scheduleCurrentReapply();
    return;
  }
  if (!S.enabled || !S.isSpeaking || !S.elemPlaying || S.speakingIdx < 0 || !S.audio) return;
  // Lock before synthesis/render: an OfflineAudioContext render can outlast the debounce,
  // and concurrent reapply jobs must not race to replace the same HTMLAudioElement.
  S.reapplying = true;
  try {
    const idx = S.speakingIdx;
    const gen = S.speakGen;
    const a = S.audio;
    const url = await requestSentenceAudio(idx);
    // Trạng thái có thể đã đổi trong lúc xử lý (hết câu, seek, tạm dừng, chuyển video)
    if (!url || gen !== S.speakGen || !S.isSpeaking || S.speakingIdx !== idx || !S.elemPlaying) return;
    if (a.src === url) return;
    const oldSrc = a.src;
    const oldTime = a.currentTime || 0;
    const oldDur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
    const frac = oldDur ? oldTime / oldDur : 0;
    const rate = a.playbackRate;
    try {
      a.src = url;
      await waitMetadata(a, 3000);
      if (gen !== S.speakGen) return; // câu khác đã bắt đầu: không đụng vào phần tử audio nữa
      const newDur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
      a.currentTime = newDur ? Math.min(frac * newDur, Math.max(0, newDur - 0.05)) : 0;
      a.playbackRate = rate;
      try { a.preservesPitch = true; a.webkitPreservesPitch = true; } catch {}
      await a.play();
    } catch {
      if (gen === S.speakGen) {
        try {
          a.src = oldSrc;
          await waitMetadata(a, 3000);
          a.currentTime = oldTime;
          a.playbackRate = rate;
          try { a.preservesPitch = true; a.webkitPreservesPitch = true; } catch {}
          await a.play();
        } catch {}
      }
    }
  } catch (e) {
    if (S.enabled && S.elemPlaying) mobileStatus('Chưa đổi được giọng. ' + e.message);
  } finally {
    S.reapplying = false;
  }
}

function onCfgChanged(ch) {
  if (!ch) return;
  const oldSlotLimit=cfg.speakerSlotLimit;
  cfg = vdubNormalizeCfg({ ...cfg, ...ch });
  if ('voice' in ch) S.cloudErr = false;
  if (VOICE_AUDIO_KEYS.some((k) => k in ch)) {
    S.ttsRules = vdubParseDict(cfg.ttsDict);
    // Chỉ giữ blob đang phát; tuyệt đối không thu hồi URL hiện tại trước khi bản mới thành công.
    const playingIdx = S.elemPlaying === true ? S.speakingIdx : -1;
    dropAudio((k) => playingIdx >= 0 && k === playingIdx);
    if (S.elemPlaying === true) scheduleCurrentReapply();
    else if (S.enabled && S.sentences.length) {
      cancelCurrentSpeech(true);
      holdOff();
      syncPlayback();
    }
  }
  if ('speakerSlotLimit' in ch && cfg.speakerSlotLimit!==oldSlotLimit && S.speakerRegistry && S.enabled) { S.speakerRegistry=null; S.speakerRegistryVid=''; start(); }
  if ('transDict' in ch || 'translateEngine' in ch) {
    S.transRules = vdubParseDict(cfg.transDict);
    if (S.enabled) start();
  }
  if ('sourceVol' in ch || 'duck' in ch || 'sourceVolToggleLevel' in ch || 'swapDuck' in ch) applyDuck();
  if ('dubVol' in ch && S.audio) S.audio.volume = cfg.dubVol;
  if ('subMode' in ch || 'subSize' in ch || 'subBg' in ch || 'subBottom' in ch || 'subChunk' in ch) {
    applySubStyle();
    updateSubtitleForTime(subtitleClockTime(getVideo()?.currentTime || 0));
  }
  syncBarUI();
}

// ---- Phụ đề nhập tay (.srt/.vtt) ----
function buildUserTrack(text, name) {
  const { segs, sentences } = parseSubtitleFileToSentences(text, 26, 42, speakerRegistryFor(videoId()));
  if (!sentences.length) return null;
  const detectedFamily = typeof vdubSubtitleLanguageFamily === 'function'
    ? vdubSubtitleLanguageFamily('user', sentences)
    : 'other';
  const isVi = detectedFamily === 'vi' || vdubIsVietnamese(sentences.slice(0, 200).map((s) => s.text).join(' '));
  return {
    user: true,
    name: name || '',
    lang: isVi ? 'vi' : (detectedFamily === 'en' || detectedFamily === 'zh' ? detectedFamily : 'user'),
    hash: vdubHash(text),
    url: '',
    rawSegments: segs,
    origSentences: sentences,
  };
}

async function loadUserTrack(v) {
  const r = await send({ type: 'userSubsGet', vid: v });
  if (!r || !r.text) return null;
  return buildUserTrack(r.text, r.name);
}

async function importUserSubtitles(text, name) {
  const v = videoId();
  if (!v) return { error: 'Hãy mở video trên YouTube trước' };
  const tr = buildUserTrack(text, name);
  if (!tr) return { error: 'Không đọc được file phụ đề (cần .srt hoặc .vtt có mốc thời gian)' };
  const r = await send({ type: 'userSubsSave', vid: v, text, name: name || '' });
  if (r?.error) return { error: r.error };
  S.tracks[v] = tr;
  S.noCapsVid = '';
  S.noCapsReason = '';
  if (S.enabled) start();
  return { ok: true, count: tr.origSentences.length, lang: tr.lang };
}

async function clearUserSubtitles() {
  const v = videoId();
  if (!v) return { error: 'Không phải trang video' };
  await send({ type: 'userSubsDelete', vid: v });
  if (S.tracks[v] && S.tracks[v].user) delete S.tracks[v];
  if (S.enabled) start();
  return { ok: true };
}

// Dịch một đoạn phụ đề (YouTube hoặc người dùng nhập). Trả về mảng câu hoặc null nếu lỗi.
async function translateTrack(run, v, tr, options = {}) {
  const requiredVietnamese = !!options.requiredVietnamese;
  const seekGeneration = Number.isInteger(options.seekGeneration) ? options.seekGeneration : S.seekGen;
  const isCurrent = () => run === S.run && seekGeneration === S.seekGen && v === videoId();
  const sourceLanguage = typeof vdubTranslationSourceLanguage === 'function'
    ? vdubTranslationSourceLanguage(tr.lang, tr.origSentences)
    : (String(tr.lang || 'auto').split('-')[0] || 'auto');
  const cueFingerprint = vdubHash(JSON.stringify(tr.origSentences.map((s) => [s.text, s.startTime, s.endTime, s.speaker ?? null])));
  const msg = {
    type: 'translate',
    key: `${v}:${tr.user ? 'u:' : tr.sniffUrl ? 's:' : ''}${sourceLanguage}:${tr.hash || ''}:${cueFingerprint}:vi-gate-v2`,
    sl: sourceLanguage,
    engine: cfg.translateEngine,
    items: tr.origSentences.map((s) => ({ text: s.text })),
  };
  let r = await send(msg);
  if (!isCurrent()) return null;

  if (requiredVietnamese) {
    // Mọi batch phải đầy đủ trước khi câu được gán vào S.sentences, prefetch hoặc TTS.
    let translated = Array.isArray(r?.vi) ? r.vi.slice() : new Array(msg.items.length).fill(null);
    const batches = Math.ceil(msg.items.length / BATCH);
    for (let batch = 0; batch < batches; batch++) {
      let attempts = 0;
      const from = batch * BATCH;
      const to = Math.min(msg.items.length, from + BATCH);
      while (translated.slice(from, to).some((x) => typeof x !== 'string' || !x.trim()) && attempts < 3) {
        if (!isCurrent()) return null;
        const next = await send({ ...msg, batch });
        if (!isCurrent()) return null;
        if (Array.isArray(next?.vi)) translated = next.vi.slice();
        else if (next?.error) break;
        attempts++;
      }
    }
    const complete = typeof vdubBuildTranslatedSentences === 'function'
      ? vdubBuildTranslatedSentences(tr.origSentences, translated, (text) => vdubApplyDict(text, S.transRules), true)
      : null;
    if (complete) {
      // Translation services occasionally echo untranslated words. Never read them aloud.
      const canonical = t => t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      for (const cue of complete) {
        if (canonical(cue.text) === canonical(cue.origText || '') || /[\u3400-\u9fff]/.test(cue.text)) cue.skip=true;
      }
    }
    if (!complete || complete.every(c=>c.skip)) {
      if (isCurrent()) {
        holdOff();
        if (S.enabled) toggle(true);
        overlay('Không dịch đủ phụ đề sang tiếng Việt. Đã chặn TTS để không đọc nguyên văn tiếng Anh/Trung.', 6500);
      }
      return null;
    }
    return complete;
  }

  if (r?.vi?.includes(null) && isCurrent()) {
    const b = batchFrom(r.vi, tr.origSentences);
    if (b >= 0) r = await sendBatch(run, msg, b);
  }
  if (!isCurrent()) return null;
  if (!r?.vi) {
    holdOff();
    if (S.enabled) toggle(true);
    overlay(`Lỗi dịch: ${r?.error || 'không rõ'}`, 3500);
    return null;
  }
  const built = typeof vdubBuildTranslatedSentences === 'function'
    ? vdubBuildTranslatedSentences(tr.origSentences, r.vi, (text) => vdubApplyDict(text, S.transRules), false)
    : null;
  if (!built) {
    holdOff();
    if (S.enabled) toggle(true);
    overlay('Phản hồi dịch không hợp lệ.', 3500);
    return null;
  }
  translateRest(run, msg, built);
  return built;
}

function blobUrlFromB64(b64, mime) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
  return URL.createObjectURL(new Blob([bytes], { type: mime || 'audio/mpeg' }));
}

// ---- Tải file ----
function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  (document.body || document.documentElement).appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 15000);
}

function exportSrtFile() {
  if (!S.sentences.length) {
    const error = 'Chưa có phụ đề để xuất — hãy bật lồng tiếng trước';
    overlay(error, 2500);
    return { error };
  }
  const parts = S.sentences.map((s, i) => {
    const lines = [s.text];
    if (cfg.exportBilingual && s.origText) lines.push(s.origText);
    return `${i + 1}\n${vdubSrtTime(s.startTime)} --> ${vdubSrtTime(s.endTime)}\n${lines.join('\n')}`;
  });
  downloadBlob(`${S.vid || 'video'}-vi.srt`, new Blob([`\uFEFF${parts.join('\n\n')}\n`], { type: 'application/x-subrip' }));
  return { ok: true };
}


// ---- Phím tắt & thay đổi cấu hình theo thời gian thực đã được xử lý ở các khối trên ----


// ---- v3.0: giọng theo người nói ----
function voiceFor(i) {
  const s = S.sentences[i];
  const effective = speakerConfigFor(i);
  return vdubVoiceForSpeaker(effective, confirmedSpeakerFor(i));
}

// Người dùng đổi tốc độ khi đang đồng bộ: nhận tốc độ mới và dừng điều chỉnh (không ghi đè lựa chọn của người dùng)
document.addEventListener('ratechange', (e) => {
  if (!onPlayer(e) || !S.adapting || S.setRate == null) return;
  const r = e.target.playbackRate;
  if (Math.abs(r - S.setRate) > 0.001) {
    S.userRate = r;
    S.adapting = false;
    S.setRate = null;
  }
}, true);

// Tab bị ẩn (khóa màn hình, chuyển tab): giải phóng bớt âm thanh đã tải trước; hiện lại thì đồng bộ tiếp
document.addEventListener('visibilitychange', () => {
  if (!S.enabled) return;
  if (document.hidden) {
    dropAudio((k) => k >= S.index - 1 && k <= S.index + ((IS_MOBILE || cfg.androidLiteMode) ? 1 : 2));
  } else {
    syncPlayback();
  }
});

// Cấu hình thay đổi ở bất kỳ tab nào: áp dụng ngay (không phụ thuộc YouTube)
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local') return;
  const globalChanges = {};
  const effectiveChanges = {};
  for (const [k, c] of Object.entries(ch)) {
    if (!(k in VDUB_DEFAULTS)) continue;
    globalChanges[k] = c.newValue;
    if (!Object.prototype.hasOwnProperty.call(siteProfileOverrides, k)) effectiveChanges[k] = c.newValue;
  }
  if (!Object.keys(globalChanges).length) return;
  globalCfg = vdubNormalizeCfg({ ...globalCfg, ...globalChanges });
  if (Object.keys(effectiveChanges).length) onCfgChanged(effectiveChanges);

});

