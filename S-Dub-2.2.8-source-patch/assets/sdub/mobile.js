function mobileStatus(text='') {
  void rpc({type:'status',on:S.enabled||sdWantDub,text:String(text || '').slice(0,190)});
}
function mobileCommand(m) {
  if (typeof addonCommand==='function' && addonCommand(m)) return;
  if (m.type==='options') {
    vdubPreviewStopCurrent();
    const serverChanged=!!m.serverChanged;
    changeLocal(m.values);
    if (serverChanged && S.enabled && cfg.voice==='custom:default') start();
    return;
  }
  if (m.type==='preview') {
    if (S.enabled) { mobileStatus('Tắt lồng tiếng trước khi nghe thử.'); return; }
    mobileStatus('Đang chuẩn bị giọng mẫu…');
    vdubPreviewVoice(cfg.voice, cfg.voicePitch[cfg.voice] || 1, cfg,
      'Xin chào, bạn đang nghe thử giọng đọc tiếng Việt của S-Dub.')
      .then(()=>mobileStatus('Đã phát giọng mẫu.'))
      .catch(e=>{ if (!S.enabled) mobileStatus(e.message); });
    return;
  }
  if (m.type==='suspend') {
    vdubPreviewStopCurrent();
    if (S.enabled) toggle();else {sdDubIntent(false);syncBarUI();}
    restoreAllManagedVolumesImmediately();
    getVideo()?.pause();
    return;
  }
  for (const fn of listeners) fn(m,{},()=>{});
}
function currentVoiceLabel(){return vdubVoiceInfo(cfg,cfg.voice).label;}
let observedVideo=null;
function watchPlayer() {
  const navigation=S.vid!==videoId();
  if (navigation) handleVideoNavigation();
  const v=getVideo();
  if (!S.enabled && sdWantDub && !sdPendingNav && v && videoId() && sdAttemptedVid!==videoId() && !inAd(v)) {
    observedVideo=v;toggle(true);return;
  }
  if (!S.enabled || sdPendingNav || navigation) {observedVideo=v;return;}
  const changed=observedVideo && v && observedVideo!==v;
  observedVideo=v;
  if (inAd()) {
    if (!S.ad) {
      S.ad=true;
      S.run++; S.seekGen++;
      clearTimeout(S.seekRestartTimer);
      cancelCurrentSpeech(true);
      holdOff();
      showSub(-1);
      mobileStatus('Đang chờ hết quảng cáo…');
    }
  } else if (v && (changed || S.ad)) {
    S.ad=false;
    cancelCurrentSpeech(true);
    mobileStatus();
    if (S.sentences.length) {
      S.index=vdubFindPlayableSentenceIndex(S.sentences,subtitleClockTime(v.currentTime),5);
      syncPlayback();
    } else start();
  }
}

window.addEventListener('pagehide',()=>{
  vdubPreviewStopCurrent();
  if(S.enabled) toggle(true);
  restoreAllManagedVolumesImmediately();
});
