// Runs only inside the main-document S-Dub closure. No URLs flow to Android.
const playerTools=(()=>{
  let filtering=/*initialFilter*/true, hidden=false, last='', lastTap=0, lastSeek=0;
  let context, lastItem='', lastVideo=null, lastId='', queued=false;
  let settings={speed:1,eq:[0,0,0,0,0],zoom:1,theme:'dark',adMode:/*initialAdMode*/'strong'};
  const nodes=new WeakMap();
  const style=document.createElement('style');
  style.textContent=[
    '[data-sdub-sponsored]','ytm-ad-slot-view-model','ytm-promoted-video-view-model','ytm-promoted-sparkles-web-view-model','ytm-compact-promoted-video-renderer','ytm-in-feed-ad-layout-view-model','ytm-promoted-sparkles-renderer','ytm-companion-ad-renderer','ytm-ad-slot-renderer','ytm-promoted-sparkles-web-renderer','ytm-promoted-sparkles-text-search-renderer',
    'ytm-promoted-video-renderer','ytm-promoted-sparkles-web-renderer','ytm-display-ad-renderer',
    'ytm-companion-slot-renderer','ytm-in-feed-ad-layout-renderer','ytm-ad-break-service-renderer',
    'ytm-rich-item-renderer:has(ytm-ad-slot-renderer)','ytm-rich-item-renderer:has(ytm-promoted-video-renderer)',
    'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)','ytm-search-pyv-renderer','ytm-video-masthead-ad-v3-renderer',
    'ytm-companion-ad-renderer','ytm-promoted-sparkles-text-search-renderer',
    'ytm-banner-promo-renderer','ytm-slim-promoted-video-renderer','ytm-statement-banner-renderer[data-ad]',
    'ytd-ad-slot-renderer','ytd-promoted-sparkles-web-renderer','ytd-display-ad-renderer',
    '.ytp-ad-overlay-container:not(:has([class*="skip" i],[aria-label*="Skip ad" i],[aria-label*="Bỏ qua quảng cáo" i]))','.ytp-ad-overlay-slot:not(:has([class*="skip" i],[aria-label*="Skip ad" i],[aria-label*="Bỏ qua quảng cáo" i]))','.ytp-ad-image-overlay','.ytp-ad-text-overlay',
    '.ytp-ad-overlay-close-button','.ytp-ad-survey','#player-ads','#masthead-ad','#panels ytd-companion-slot-renderer',
    'ytm-reel-player-overlay-renderer ytm-ad-slot-renderer','ytm-shorts-ad-renderer .ad-banner',
    'ytm-reel-shelf-renderer ytm-promoted-video-renderer'
  ].filter(x=>!x.includes(':has(')||window.CSS?.supports?.('selector(:has(*))')).join(',')+'{display:none!important}';
  const cardList='ytm-rich-item-renderer,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytm-reel-item-renderer,ytm-shorts-lockup-view-model,ytm-item-section-renderer > ytm-promoted-video-renderer,ytm-shorts-lockup-view-model-v2';
  const badgeList='ytm-ad-slot-view-model,ytm-promoted-video-view-model,ytm-compact-promoted-video-renderer,ytm-ad-badge-renderer,.badge-style-type-ad,.yt-badge-shape--ad,yt-badge-shape,ytm-badge-supported-renderer,ytm-metadata-badge-renderer,ytm-ad-slot-renderer';
  const promo='ytm-open-app-button-renderer,ytm-app-promo-renderer,ytm-app-promo-dialog-renderer,ytm-open-in-app-button-renderer,.open-app-button,ytm-mobile-topbar-renderer [aria-label="Mở ứng dụng" i],ytm-mobile-topbar-renderer [aria-label="Open app" i]';
  const chromeStyle=document.createElement('style');
  const pendingCards=new Set();
  let renderedTheme='',focusedPlayer=null,pipVideo=null,pipChain=[];
  const visibilityStyle=document.createElement('style');
  // In dubbing mode hide YouTube's rendered subtitle layer, not its CC data.
  const sourceCaptionStyle=document.createElement('style');
  sourceCaptionStyle.textContent='html.vdub-on :is(.ytp-caption-window-container,.caption-window,.ytp-caption-segment,ytm-caption-window-container,.ytp-caption-window-bottom):not(.vdub-sub,.vdub-sub *){visibility:hidden!important;opacity:0!important;pointer-events:none!important}';
  
  visibilityStyle.textContent='html[data-sdub-dock] ytm-pivot-bar-renderer,html[data-sdub-dock] .pivot-bar-container,html[data-sdub-dock] ytm-pivot-bar-item-renderer{display:none!important}html[data-sdub-dock]{--ytm-pivot-bar-height:0px;--ytm-bottom-bar-height:0px}html[data-sdub-shorts] .vdub-sub{max-width:76%;left:44%;bottom:max(19%,var(--vdub-bottom,5%))} .vdub-sub {text-shadow:0 1px 2px #000;overflow-wrap:anywhere} .vdub-load{background:linear-gradient(transparent,#0009)}';

  const pendingTrees=new Set();
  const appLinks='ytm-mobile-topbar-renderer button,ytm-mobile-topbar-renderer a,ytm-topbar-renderer button,ytm-pivot-bar-renderer a,ytm-watch-topbar-renderer a';
  function pageLook(){
    const root=document.documentElement;
    if(!root)return;
    if(!visibilityStyle.isConnected)(document.head||root).append(visibilityStyle);
    if(!sourceCaptionStyle.isConnected)(document.head||root).append(sourceCaptionStyle);
    root.toggleAttribute('data-sdub-dock',!!settings.dock);
    root.toggleAttribute('data-sdub-shorts',location.pathname.startsWith('/shorts/'));
    const dark=settings.theme==='dark';
    root.toggleAttribute('dark',dark);root.toggleAttribute('dark-theme',dark);
    if(renderedTheme===settings.theme && chromeStyle.isConnected)return;
    renderedTheme=settings.theme;
    const fg=dark?'#f1f1f1':'#0f0f0f', bg=dark?'#0f0f0f':'#fff', secondary=dark?'#aaa':'#606060', panel=dark?'#212121':'#f2f2f2';
    const contrast=
      'html body :is(ytm-pivot-bar-renderer,ytm-mobile-topbar-renderer,ytm-topbar-renderer,ytm-searchbox,ytm-search-header-renderer,ytm-feed-filter-chip-bar-renderer,ytm-watch-metadata,ytm-slim-video-metadata-renderer,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytm-background-promo-renderer,.mobile-topbar-header,.page-header,.sticky-player-header){background-color:'+bg+'!important;color:'+fg+'!important}'+
      'html body :is(ytm-video-with-context-renderer,ytm-compact-video-renderer,ytm-watch-metadata,ytm-slim-video-metadata-renderer,ytm-video-owner-renderer,ytm-comment-renderer,ytm-background-promo-renderer,ytm-pivot-bar-renderer,ytm-rich-item-renderer,ytm-searchbox,ytm-mobile-topbar-renderer) :is(h1,h2,h3,h4,.media-item-headline,.compact-media-item-headline,.slim-video-information-title,.yt-lockup-metadata-view-model__title,.yt-core-attributed-string--link-inherit-color,.yt-content-metadata-view-model__metadata-text,.pivot-bar-item-title,.c3-pivot-bar-item-title,.slim-owner-channel-name,.comment-text,.background-promo-title,.yt-spec-icon-shape):not(button *,ytm-thumbnail-overlay-time-status-renderer *){color:'+fg+'!important}'+
      'html body :is(.media-item-byline,.compact-media-item-byline,.slim-video-information-content,.slim-owner-subscribe-count,.background-promo-subtitle,.yt-content-metadata-view-model__metadata-row){color:'+secondary+'!important}'+
      'html body :is(ytm-searchbox input,.searchbox-input,.searchbox-input-wrapper,ytm-chip-cloud-chip-renderer:not([aria-selected=true])){background-color:'+panel+'!important;color:'+fg+'!important}';
    const surfaces='html body :is(ytm-search-header-renderer,.searchbox,.searchbox-container,.mobile-topbar-header-content,ytm-feed-filter-chip-bar-renderer,ytm-menu-popup-renderer,ytm-engagement-panel-section-list-renderer,.dialog,.bottom-sheet-container,.bottom-sheet-header,.yt-list-view-model,.yt-sheet-view-model){background-color:'+bg+'!important;color:'+fg+'!important}'+
      'html body :is(.slim-video-information-title,.media-item-headline,.compact-media-item-headline,ytm-searchbox,ytm-comment-renderer,.yt-lockup-metadata-view-model__title,.slim-owner-channel-name,.mobile-topbar-header) :is(a,span,yt-formatted-string,yt-core-attributed-string):not(button *){color:inherit!important}'+
      'html body :is(ytm-mobile-topbar-renderer,ytm-searchbox,.mobile-topbar-header) :is(button,yt-icon):not([aria-pressed=true]){color:'+fg+'!important}';
    // Scope icon paint to navigation and search. Preserve logos, colored
    // channel artwork, thumbnail labels and the player's own overlays.
    const tools=':is(ytm-mobile-topbar-renderer,ytm-topbar-renderer,ytm-watch-topbar-renderer,ytm-searchbox,ytm-search-header-renderer,ytm-pivot-bar-renderer,.mobile-topbar-header,.searchbox,.searchbox-container,.searchbox-input-wrapper,.mobile-topbar-header-content,ytm-searchbox-input-renderer,ytm-search-suggestions-renderer,ytm-menu-popup-renderer,ytm-slim-video-action-bar-renderer)';
    const icons=':is(button,button-renderer,ytm-button-renderer,ytm-icon-button-renderer,yt-icon,ytm-icon,.icon-button,.yt-spec-icon-shape,.search-button,.topbar-menu-button,.searchbox-icon-wrapper,[role=button])';
    // Never paint brand marks: modern mobile headers can put them in a
    // button/yt-icon rather than the legacy ytm-logo element.
    const brand=':is(ytm-logo,ytm-logo-renderer,ytm-youtube-logo,ytd-logo,yt-icon#logo,#logo,#logo-icon,#logo-icon-container,.logo,.logo-icon,.mobile-topbar-logo,.mobile-topbar-logo-renderer,.topbar-logo,.yt-logo,.yt-logo-icon,.yt-logo-shape,.yt-spec-icon-shape--logo,[data-logo],a[aria-label="YouTube" i],a[aria-label*="YouTube Premium" i],button[aria-label="YouTube" i],button[aria-label*="YouTube Premium" i],[title="YouTube" i],[title="YouTube Premium" i])';
    const safe=':not('+brand+','+brand+' *,[aria-pressed=true] *,.yt-spec-button-shape-next--filled *)';
    const ink='html body '+tools+' '+icons+safe; // text/color for controls
    const iconControl=':is(button,button-renderer,ytm-button-renderer,ytm-icon-button-renderer,.icon-button,.search-button,.topbar-menu-button,.searchbox-icon-wrapper,[role=button])';
    const paint='html body '+tools+' '+iconControl+safe;
    const search='html body :is(button,a,[role=button]):is([aria-label*="search" i],[aria-label*="tìm kiếm" i])';
    const surfaces2=ink+','+search+'{color:'+fg+'!important;--yt-spec-icon-inactive:'+fg+'!important;--yt-spec-icon-active-other:'+fg+'!important;--yt-icon-color:'+fg+'!important}'+
      [paint,search].map(prefix=>prefix+' svg'+safe+':not([fill="none"]),'+prefix+' svg :is(path,circle,use)'+safe+':not([fill="none"])').join(',')+'{color:'+fg+'!important;fill:'+fg+'!important}'+
      paint+' svg[fill="none"]'+safe+'{fill:none!important}'+paint+' svg [stroke]:not([stroke="none"])'+safe+'{stroke:'+fg+'!important}'+
      'html body :is(ytm-chip-cloud-chip-renderer,.chip-container,.ytChipShapeChip,.yt-chip-shape__button,.yt-spec-chip-shape,.chip-bar-item) {background-color:'+panel+'!important;color:'+fg+'!important}'+
      'html body :is(ytm-chip-cloud-chip-renderer,.chip-container,.ytChipShapeChip,.yt-chip-shape__button,.yt-spec-chip-shape,.chip-bar-item) :is(button,a,span,div,yt-formatted-string){background-color:transparent!important;color:inherit!important}'+
      'html body :is(ytm-chip-cloud-chip-renderer[selected],ytm-chip-cloud-chip-renderer[aria-selected=true],.ytChipShapeSelected,.yt-chip-shape--selected,.chip-container[aria-selected=true]){color:'+bg+'!important;background-color:'+fg+'!important}'+
      'html body :is(ytm-search-suggestions-renderer,ytm-search-suggestion-renderer,.searchbox-input,.searchbox-input-wrapper,ytm-searchbox input,.searchbox input,.searchbox-dropdown,.searchbox-dropdown-item){color:'+fg+'!important;-webkit-text-fill-color:'+fg+'!important;background-color:'+bg+'!important;caret-color:'+fg+'}'+
      'html body '+tools+' input::placeholder{color:'+secondary+'!important;-webkit-text-fill-color:'+secondary+'!important;opacity:1}';
    // Current filter-bar variants have separate text and icon wrappers. Keep
    // selected chips inverted and never tint artwork or the video controls.
    const filterBar=':is(ytm-feed-filter-chip-bar-renderer,ytm-chip-cloud-renderer,yt-chip-cloud-renderer,.chip-bar-container,.feed-filter-chip-bar)';
    const chip=':is(ytm-chip-cloud-chip-renderer,yt-chip-cloud-chip-renderer,ytm-chip-renderer,.chip-container,.ytChipShapeChip,.yt-chip-shape__button,.yt-spec-chip-shape)';
    const selected=chip+':is([selected],[aria-selected=true],[aria-pressed=true],.ytChipShapeSelected,.yt-chip-shape--selected,.chip-container-selected)';
    const compass=':is(ytm-explore-button-renderer,ytm-guide-button-renderer,.explore-button,.explore-icon,.chip-bar-menu-button,button[aria-label*="Explore" i],button[aria-label*="Khám phá" i],button[aria-label*="La bàn" i])';
    const palette='html body '+filterBar+' '+chip+'{background:'+panel+'!important;color:'+fg+'!important}'+
      'html body '+filterBar+' '+chip+' :is(span,div,button,a,yt-formatted-string,yt-core-attributed-string){color:inherit!important;-webkit-text-fill-color:currentColor!important;background:transparent!important}'+
      'html body '+filterBar+' '+selected+'{background:'+fg+'!important;color:'+bg+'!important}'+
      'html body '+filterBar+' '+selected+' *{color:inherit!important;-webkit-text-fill-color:currentColor!important}'+
      'html body '+compass+'{background:'+panel+'!important;color:'+fg+'!important;opacity:1!important}'+
      'html body :is('+filterBar+','+compass+',ytm-mobile-topbar-renderer,ytm-search-header-renderer) :is(yt-icon,ytm-icon,.yt-spec-icon-shape,svg)'+safe+'{color:inherit!important;opacity:1!important}'+
      'html body '+compass+' svg :is(path,circle):not([fill="none"]),html body '+filterBar+' '+chip+' svg :is(path,circle):not([fill="none"]){fill:currentColor!important}'+
      'html body '+compass+' svg [stroke]:not([stroke="none"]),html body '+filterBar+' '+chip+' svg [stroke]:not([stroke="none"]){stroke:currentColor!important}';
    const suggestions=':is(yt-searchbox-suggestions,yt-searchbox-suggestion,ytm-suggestions-renderer,ytm-searchbox-suggestion-renderer,ytm-searchbox-suggestion-list,ytm-searchbox-suggestion-list-renderer,ytm-suggest-renderer,.ytSearchboxComponentSuggestionsContainer,.ytSuggestionComponentSuggestion,[class*=searchbox][class*=suggest i],[class*=search][class*=suggestions i],[class*=suggestion][class*=container i],ytm-search-suggestions-renderer,ytm-searchbox-suggestions,ytm-searchbox-suggestions-renderer,ytm-search-suggestion-list-renderer,ytm-search-suggestion-renderer,ytm-search-suggestion,ytm-suggestion-list-renderer,.search-suggestions,.search-suggestions-list,.search-suggestion-list,.search-suggestion,.search-suggestion-row,.searchbox-suggestions,.searchbox-suggestions-list,.searchbox-dropdown,.search-dropdown,.search-dropdown-item,.suggestion-list,.suggestion-row,.sbsb_a,.sbsb_b,.sbsb_c,.sbdd_b,.sbdd_a,[role=listbox][aria-label*="search" i],[role=listbox][aria-label*="tìm kiếm" i])';
    const listSurface='html body '+suggestions;
    const suggestionPalette=listSurface+'{background-color:'+bg+'!important;color:'+fg+'!important;-webkit-text-fill-color:currentColor!important;--yt-spec-text-primary:'+fg+'!important;--yt-spec-text-secondary:'+secondary+'!important;--yt-spec-base-background:'+bg+'!important;--yt-spec-raised-background:'+panel+'!important}'+
      listSurface+' :is(li,[role=option],a,button,yt-formatted-string,yt-core-attributed-string,span,b,strong,div):not(img *,svg *){background-color:transparent!important;color:'+fg+'!important;-webkit-text-fill-color:currentColor!important}'+
      listSurface+' :is(li,[role=option],a,button):is(:hover,:focus-visible,[aria-selected=true]){background-color:'+panel+'!important;color:'+fg+'!important}'+
      listSurface+' :is(yt-icon,ytm-icon,.yt-spec-icon-shape,svg){color:'+fg+'!important}'+
      listSurface+' svg :is(path,circle,use):not([fill="none"])'+safe+'{fill:currentColor!important}'+
      listSurface+' svg [stroke]:not([stroke="none"])'+safe+'{stroke:currentColor!important}';
    const activeSearch='html body :is(ytm-searchbox,ytm-search-header-renderer,yt-searchbox) ';
    const semanticSearch=activeSearch+':is([role=listbox],[role=option],[role=combobox] [role=listbox],ul[aria-label]){background:'+bg+'!important;color:'+fg+'!important}'+activeSearch+':is([role=listbox],[role=option],ul[aria-label]) *:not(svg *,img){color:'+fg+'!important;-webkit-text-fill-color:'+fg+'!important;background-color:transparent!important}';
    const watchArea=':is(ytm-watch-metadata,ytm-watch-metadata-renderer,ytm-slim-video-metadata-renderer,ytm-slim-video-action-bar-renderer,ytm-expandable-video-description-body-renderer,ytm-video-description-header-renderer,ytm-video-description-renderer,.slim-video-metadata-header,.slim-video-action-bar,.slim-video-action-bar-actions,.watch-metadata,.ytVideoMetadataCarouselViewModelHost,.ytSegmentedLikeDislikeButtonViewModelHost,ytm-segmented-like-dislike-button-renderer,ytm-video-description-header-renderer,ytm-playlist-panel-renderer,ytm-playlist-panel-video-renderer,ytm-comment-section-renderer,ytm-comments-entry-point-header-renderer,ytm-comment-thread-renderer,.playlist-panel,.comment-section,.ytCommentViewModelHost,.ytCommentsEntryPointViewModelHost)';
    const wa='html body '+watchArea;
    const btn=':is(button,[role=button],ytm-button-renderer,button-renderer,ytm-toggle-button-renderer,ytm-icon-button-renderer,yt-button-shape,.yt-spec-button-shape-next)';
    const unfilled=':not(.yt-spec-button-shape-next--filled,.yt-spec-button-shape-next--filled *,[aria-pressed=true],[aria-pressed=true] *)';
    const watchPalette=wa+'{background-color:'+bg+'!important;color:'+fg+'!important;--yt-spec-text-primary:'+fg+'!important;--yt-spec-text-secondary:'+secondary+'!important;--yt-spec-icon-active-other:'+fg+'!important;--yt-spec-badge-chip-background:'+panel+'!important}'+
      wa+' '+btn+unfilled+'{background-color:'+panel+'!important;color:'+fg+'!important;-webkit-text-fill-color:currentColor!important}'+
      wa+' '+btn+unfilled+' :is(span,yt-formatted-string,yt-core-attributed-string,yt-icon,ytm-icon,.yt-spec-icon-shape)'+unfilled+'{color:'+fg+'!important;-webkit-text-fill-color:currentColor!important}'+
      wa+' '+btn+unfilled+' svg :is(path,circle,use):not([fill="none"])'+safe+'{fill:currentColor!important}'+
      wa+' '+btn+unfilled+' svg [stroke]:not([stroke="none"])'+safe+'{stroke:currentColor!important}'+
      wa+' :is(.slim-video-information-title,.slim-video-metadata-title,.slim-video-metadata-description,.slim-video-metadata-description-text,.yt-core-attributed-string,.ytm-expandable-video-description-body-renderer,yt-formatted-string)'+unfilled+'{color:'+fg+'!important;-webkit-text-fill-color:currentColor!important}';
    const modernActions='html body :is(.slim-video-action-bar-actions,ytm-slim-video-action-bar-renderer,.ytVideoMetadataViewModelHost,ytm-watch-metadata,.ytVideoMetadataCarouselViewModelHost,.ytCommentViewModelHost,.playlist-engagement-panel-top-level-buttons,ytm-comments-entry-point-header-renderer)';
    const modernInk=':is(c3-icon,.ytSpecButtonShapeNextButtonTextContent,.yt-spec-button-shape-next__button-text-content,.ytAttributedStringHost)';
    const modernPalette=modernActions+' '+modernInk+safe+'{color:'+fg+'!important;-webkit-text-fill-color:currentColor!important;--yt-spec-icon-inactive:'+fg+'!important}'+
      modernActions+' :is(c3-icon,yt-icon) svg :is(path,use,circle)'+safe+':not([fill="none"]){fill:currentColor!important}'+
      modernActions+' :is(c3-icon,yt-icon) svg [stroke]:not([stroke="none"])'+safe+'{stroke:currentColor!important}'+
      'html body ytm-engagement-panel-section-list-renderer :is(.engagement-panel-container,.engagement-panel-content-wrapper,.playlist-engagement-panel-header-container,.ytm-playlist-panel-renderer-v2){background:'+bg+'!important;color:'+fg+'!important}'+
      'html body ytm-engagement-panel-section-list-renderer :is(.playlist-engagement-panel-header,.playlist-engagement-panel-mix-title,.playlist-engagement-panel-subhead,.YtmCompactMediaItemMetadataContent,.ytAttributedStringHost){color:'+fg+'!important;-webkit-text-fill-color:currentColor!important}'+
      'html body :is(.ytVideoMetadataCarouselViewModelTeaserText,.ytCommentViewModelCommentContent,.ytCommentViewModelContent,.slim-video-information-more){color:'+fg+'!important;-webkit-text-fill-color:currentColor!important}';
    const theme=surfaces2+surfaces+contrast+palette+suggestionPalette+semanticSearch+watchPalette+modernPalette+promo+',[data-sdub-applink]{display:none!important}'+
      'html,body,ytm-app,ytm-mobile-topbar-renderer,ytm-pivot-bar-renderer,ytm-watch,ytm-searchbox,ytm-browse,ytm-item-section-renderer,ytm-engagement-panel-section-list-renderer,ytm-comment-section-renderer{'+
      '--ytm-color-background:'+bg+'!important;--ytm-color-surface:'+panel+'!important;--ytm-color-text-primary:'+fg+'!important;--ytm-color-text-secondary:'+secondary+'!important;--yt-spec-base-background:'+bg+'!important;--yt-spec-general-background-a:'+bg+'!important;--yt-spec-general-background-b:'+bg+'!important;--yt-spec-raised-background:'+panel+'!important;--yt-spec-menu-background:'+panel+'!important;--yt-spec-brand-background-solid:'+bg+'!important;--yt-spec-text-primary:'+fg+'!important;--yt-spec-text-secondary:'+secondary+'!important;--yt-spec-icon-active-other:'+fg+'!important;--yt-spec-badge-chip-background:'+panel+'!important;--yt-spec-additive-background:'+panel+'!important}'+
      'html,body,ytm-app,ytm-browse,ytm-pivot-bar-renderer,ytm-mobile-topbar-renderer,ytm-watch-metadata,ytm-watch-metadata-renderer,ytm-watch .slim-video-metadata-header,ytm-searchbox{background-color:'+bg+'!important;color:'+fg+'!important}'+
      'ytm-app a,ytm-app button{-webkit-tap-highlight-color:transparent}html{overscroll-behavior-y:contain}';
    if(chromeStyle.textContent!==theme) chromeStyle.textContent=theme;
    if(!chromeStyle.isConnected) (document.head||root).append(chromeStyle);

    root.style.colorScheme=settings.theme;
  }
  function updateCard(el){
    if(!el?.isConnected)return;
    const promoted=filtering && [...el.querySelectorAll(badgeList)].some(b=>
      b.matches('ytm-ad-slot-view-model,ytm-promoted-video-view-model,ytm-compact-promoted-video-renderer,ytm-ad-slot-renderer,ytm-ad-badge-renderer,.badge-style-type-ad,.yt-badge-shape--ad') ||
      /^(ad|sponsored|được tài trợ|quảng cáo)(?:\s*[·•|:–—]\s*.*)?$/iu.test((b.getAttribute('aria-label')||b.textContent).trim()));
    el.toggleAttribute('data-sdub-sponsored',promoted);
  }
  const scanTargets=badgeList+','+appLinks;
  function visit(el){
    if(el.matches(appLinks)){
      const text=(el.getAttribute('aria-label')||el.textContent).trim();
      el.toggleAttribute('data-sdub-applink',/^(mở (trong )?(ứng dụng|app)( youtube)?|open (in )?(youtube )?app)$/iu.test(text));
    }
    if(filtering && el.matches(badgeList))pendingCards.add(el.closest(cardList));
  }
  function inspectPage(){
    if(!chromeStyle.isConnected || !visibilityStyle.isConnected || (document.documentElement && document.documentElement.hasAttribute('dark')!==(settings.theme==='dark')))pageLook();
    for(const root of pendingTrees){
      if(!root?.isConnected)continue;
      let ancestor=root.parentElement;
      while(ancestor && !pendingTrees.has(ancestor))ancestor=ancestor.parentElement;
      if(ancestor)continue;
      visit(root);
      if(root.firstElementChild)for(const el of root.querySelectorAll(filtering?scanTargets:appLinks))visit(el);
    }
    pendingTrees.clear();
    pendingCards.forEach(updateCard);pendingCards.clear();
  }
  function rescan(){
    pageLook();pendingTrees.clear();
    if(document.documentElement)pendingTrees.add(document.documentElement);
    inspectPage();
    if(!filtering)document.querySelectorAll('[data-sdub-sponsored]').forEach(e=>e.removeAttribute('data-sdub-sponsored'));
  }
  function shown(el){
    if(!el || !el.isConnected || el.closest('[hidden],[aria-hidden="true"]'))return false;
    const b=el.getBoundingClientRect();
    return b.width>0 && b.height>0 && b.bottom>0 && b.top<innerHeight && b.right>0 && b.left<innerWidth && (getComputedStyle(el).visibility==='visible' || (settings.pip && el.matches(skipSelector)));
  }
  if(document.documentElement)pageLook();
  document.addEventListener('DOMContentLoaded',rescan,{once:true});
  function css(){
    if(!filtering) style.remove();
    else if(!style.isConnected && document.documentElement) (document.head||document.documentElement).appendChild(style);
  }
  let clockDirty=false, stalled=false,checkpointAt=0;
  function report(force=false){
    const v=getVideo(), present=!!(v && videoId() && !v.ended);
    const playing=present && (!v.paused || !!S.hold?.resume || S.bufferPausedVideo===v);
    const id=videoId();
    let titleSource=document.title||'';
    if(id && (!titleSource || titleSource==='YouTube')){
      try{const info=getPlayer(v)?.getVideoData?.();if(info?.video_id===id && typeof info.title==='string')titleSource=info.title;}catch{}
    }
    const title=titleSource.replace(/ *[-–] *YouTube$/i,'').slice(0,170);
    const key=(playing?'play':present?'pause':'off')+'|'+id+'|'+(v?.videoWidth||0)+'x'+(v?.videoHeight||0);
    const duration=Number.isFinite(v?.duration)?Math.floor(v.duration*1000):0;
    const velocity=playing && !v.paused && !stalled && !v.seeking?v.playbackRate:0;
    const mark=id+'|'+!!v?.ended+'|'+(id?title+'|'+duration+'|'+velocity:'');
    // Reuse the existing watchdog; no independent timer and no remote history.
    const checkpoint=!!id && present && duration>0 && (mark!==lastItem || clockDirty || (playing && performance.now()-checkpointAt>=12000));
    if((mark!==lastItem || (id && clockDirty) || checkpoint) && !inAd()){
      lastItem=mark;clockDirty=false;
      if(checkpoint)checkpointAt=performance.now();
      void rpc({type:'item',video:id,title,ended:!!v?.ended,duration,velocity,pos:Math.floor((v?.currentTime||0)*1000),checkpoint,short:location.pathname.startsWith('/shorts/')}).catch(()=>{});
    }
    if(force||key!==last){
      last=key;
      void rpc({type:'media',present,playing}).catch(()=>{});
    }
  }
  function note(text){void rpc({type:'note',text}).catch(()=>{});}
  const modeStyle=document.createElement('style');
  function applyStudio(){
    pageLook();
    const v=getVideo();
    if(document.documentElement){
      if(document.documentElement.dataset.sdubTheme!==settings.theme)document.documentElement.dataset.sdubTheme=settings.theme;
      if(!modeStyle.isConnected){
        modeStyle.textContent=`html[data-sdub-focus-on] body{overflow:hidden!important}
          [data-sdub-focus]{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483600!important;background:#000!important}
          [data-sdub-focus] video{width:100%!important;height:100%!important;left:0!important;top:0!important;object-fit:contain!important}
          html[data-sdub-pip],html[data-sdub-pip] body{background:#000!important;overflow:hidden!important;overscroll-behavior:none!important}
          html[data-sdub-pip] body *{visibility:hidden!important}
          html[data-sdub-pip] [data-sdub-pip-chain]{transform:none!important;perspective:none!important;filter:none!important;contain:none!important;clip-path:none!important;overflow:visible!important}
          html[data-sdub-pip] [data-sdub-focus]{visibility:visible!important;overflow:hidden!important;pointer-events:none!important}
          html[data-sdub-pip] video[data-sdub-pip-video]{visibility:visible!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;object-fit:contain!important;transform:none!important;scale:1!important;background:#000!important;z-index:2147483601!important;pointer-events:none!important}
          html[data-sdub-pip] [data-sdub-focus] .vdub-sub:not([hidden]),html[data-sdub-pip] [data-sdub-focus] .vdub-sub:not([hidden]) *{visibility:visible!important}
          html[data-sdub-pip] [data-sdub-focus] .vdub-sub{position:fixed!important;left:50%!important;bottom:4%!important;max-width:92%!important;padding:2px 5px!important;margin:0!important;z-index:2147483602!important;overflow:hidden!important}
          html[data-sdub-pip] .vdub-sub .vdub-vi{font-size:clamp(9px,4.6vw,15px)!important;line-height:1.15!important;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
          html[data-sdub-pip] .vdub-sub .vdub-en:empty{display:none!important}
          html[data-sdub-pip] .vdub-sub .vdub-en{font-size:clamp(8px,3.5vw,11px)!important;line-height:1.1!important;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}`;
        (document.head||document.documentElement).append(modeStyle);
      }
      const enabled=!!(settings.focus||settings.pip);
      const target=enabled && v ? getPlayer(v):null;
      if(focusedPlayer!==target){
        focusedPlayer?.removeAttribute('data-sdub-focus');
        focusedPlayer=target;target?.setAttribute('data-sdub-focus','1');
      }
      const mini=settings.pip===true && target && v;
      const nextMini=mini?v:null;
      if(pipVideo!==nextMini){
        pipVideo?.removeAttribute('data-sdub-pip-video');
        for(const node of pipChain)node.removeAttribute('data-sdub-pip-chain');
        pipChain=[];pipVideo=nextMini;
        if(pipVideo){
          pipVideo.setAttribute('data-sdub-pip-video','1');
          for(let node=pipVideo.parentElement;node && node!==document.documentElement;node=node.parentElement){
            node.setAttribute('data-sdub-pip-chain','1');pipChain.push(node);
          }
        }
      }
      document.documentElement.toggleAttribute('data-sdub-pip',!!mini);
      document.documentElement.toggleAttribute('data-sdub-focus-on',!!target);
    }
    if(!v || !videoId() || inAd())return;
    lastVideo=v;lastId=videoId();
    if(pipVideo!==v && settings.zoom!==1) v.style.setProperty('scale',String(settings.zoom),'important');
    else v.style.removeProperty('scale');
    if(settings.speed>=.25 && settings.speed<=8){
      S.userRate=settings.speed;
      if(!S.adapting && v.playbackRate!==settings.speed){
        try{v.playbackRate=settings.speed;}catch{note('Trình phát không hỗ trợ tốc độ đã chọn.');}
      }
    }
    const enabled=settings.eq.some(n=>n!==0);
    if(!enabled && !nodes.has(v)) return;
    if(!v.currentSrc)return;
    try{
      if(v.mediaKeys || v.srcObject || new URL(v.currentSrc,location.href).origin!==location.origin)throw Error();
      if(!nodes.has(v)){
        context ||= new AudioContext({latencyHint:'playback'});
        const filters=[90,300,1000,3500,10000].map((f,i)=>{
          const b=context.createBiquadFilter();
          b.type=i===0?'lowshelf':i===4?'highshelf':'peaking';b.frequency.value=f;b.Q.value=1;
          return b;
        });
        const gain=context.createGain();
        gain.connect(context.destination);
        filters.reduce((a,b)=>{a.connect(b);return b;}).connect(gain);
        const input=context.createMediaElementSource(v);
        input.connect(filters[0]);
        nodes.set(v,{filters,gain,input});
      }
      void context.resume().catch(()=>note('Không khởi động được EQ.'));
      const n=nodes.get(v);
      n.filters.forEach((b,i)=>b.gain.setTargetAtTime(settings.eq[i],context.currentTime,.025));
      n.gain.gain.setTargetAtTime(10**(-Math.max(0,...settings.eq)/20),context.currentTime,.025);
    }catch{if(enabled) note('EQ không hỗ trợ nguồn âm thanh của video này.');}
  }
  // Leave page-hook in the fetch chain: it receives the original player data.
  // Only the application consuming a YouTube JSON response sees the filtered copy.
  const adKeys=['playerAds','adPlacements','adSlots','adBreakParams','adBreakHeartbeatParams','adSafetyReason','adFulfillmentSlots','adPlaybackContext','adBreaks','adPods','adLayouts','adPlacementRenderer','adOpportunities'];
  const adSet=new Set(adKeys);
  const cards=new Set(['inFeedAdLayoutViewModel','shortsAdRenderer','reelAdRenderer','adSlotViewModelRenderer','adSlotRenderer','promotedSparklesWebRenderer','promotedVideoRenderer',
    'displayAdRenderer','inFeedAdLayoutRenderer','promotedSparklesTextSearchRenderer',
    'searchPyvRenderer','videoMastheadAdV3Renderer','reelPlayerAdRenderer','adBreakServiceRenderer','promotedSparklesRenderer','adLayoutRenderer','compactPromotedVideoRenderer','promotedVideoViewModel','adSlotViewModel','promotedSparklesWebViewModel','playerLegacyDesktopWatchAdsRenderer']);
  const isLegitAction=k=>/(?:button(?:Renderer|ViewModel|Shape)|action(?:Bar|Button|Panel)|engagementPanel|watchMetadata|comment|playlist|ask|generative|conversational)/i.test(k);
  function cleanPayload(data,depth=0){
    if(!filtering || settings.adMode==='light' || !data || typeof data!=='object') return false;
    const seen=new WeakSet(), stack=[data];
    let changed=false;
    for(let budget=30000;stack.length && budget-->0;){
      const item=stack.pop();
      if(!item || typeof item!=='object'||seen.has(item))continue;
      seen.add(item);
      if(Array.isArray(item)){
        for(let i=item.length-1;i>=0;i--){
          const entry=item[i], value=entry?.richItemRenderer?.content || entry?.richSectionRenderer?.content || entry;
          if(value && typeof value==='object' && Object.keys(value).some(k=>cards.has(k))){
            const keys=Object.keys(value);
            if(keys.some(isLegitAction)){
              for(const k of keys)if(cards.has(k)){delete value[k];changed=true;}
              stack.push(entry);
            }else{item.splice(i,1);changed=true;}
          }else if(entry && typeof entry==='object')stack.push(entry);
        }
      }else{
        for(const key of Object.keys(item)){
          if(adSet.has(key)){delete item[key];changed=true;continue;}
          if(!depth && (key==='playerResponse'||key==='player_response'||key==='raw_player_response') && typeof item[key]==='string' && hasAds(item[key]) && item[key].length<4000000){
            try{const parsed=JSON.parse(item[key]);if(cleanPayload(parsed,1)){item[key]=JSON.stringify(parsed);changed=true;}}catch{}
          }
          if(key==='captions'||key==='streamingData'||key==='videoDetails'||key==='playbackTracking')continue;
          if(item[key] && typeof item[key]==='object')stack.push(item[key]);
        }
      }
    }
    return changed;
  }
  for(const key of ['ytInitialPlayerResponse','ytInitialData']){
    try{
      const canClean=()=>settings.adMode==='strong'||key==='ytInitialPlayerResponse';
      const d=Object.getOwnPropertyDescriptor(window,key);
      if(d && !d.configurable)continue;
      if(d?.set && d?.get && key==='ytInitialPlayerResponse'){
        if(canClean())cleanPayload(d.get.call(window));
        Object.defineProperty(window,key,{...d,set(value){
          try{if(canClean())cleanPayload(value);}catch{}
          d.set.call(this,value);
        }});
        continue;
      }
      if(d && (d.get || d.set || !d.writable))continue;
      let latest=window[key];
      if(canClean())cleanPayload(latest);
      Object.defineProperty(window,key,{configurable:true,enumerable:true,get(){return latest;},
        set(value){latest=value;try{if(canClean())cleanPayload(value);}catch{}}});
    }catch{}
  }
  function playerAPI(url){
    try {
      const u=new URL(url,location.href);
      if(settings.adMode==='medium' && !/^\/youtubei\/v1\/player\/?$/.test(u.pathname))return false;
      return ['https://m.youtube.com','https://www.youtube.com','https://youtube.com','https://youtubei.googleapis.com'].includes(u.origin)
        && /^\/youtubei\/v1\/(?:player|next|browse|search|reel\/reel_item_watch|reel\/reel_watch_sequence)\/?$/.test(u.pathname);
    } catch {return false;}
  }
  const xhrMemo=new WeakMap();
  for(const name of ['responseText','response']){
    const proto=XMLHttpRequest.prototype, desc=Object.getOwnPropertyDescriptor(proto,name);
    if(!desc?.get||!desc.configurable)continue;
    Object.defineProperty(proto,name,{...desc,get(){
      const value=desc.get.call(this);
      if(!filtering || settings.adMode==='light' || this.readyState!==4 || !playerAPI(this.responseURL))return value;
      try {
        if(this.responseType==='json'){cleanPayload(value);return value;}
        if(typeof value!=='string')return value;
        const memo=xhrMemo.get(this);
        if(memo?.value===value)return memo.result;
        if(!hasAds(value))return value;
        const start=value.startsWith(")]}'")?value.indexOf('\n')+1:0;
        const data=JSON.parse(value.slice(start));
        if(!cleanPayload(data))return value;
        const result=value.slice(0,start)+JSON.stringify(data);
        xhrMemo.set(this,{value,result});return result;
      } catch{return value;}
    }});
  }
  function hasAds(raw){
    return /adSlot|[Aa]dPlacements|playerAds|promoted|displayAdRenderer|inFeedAdLayoutRenderer|adBreak|reelPlayerAd|adFulfillment|adPlacement|adPlayback|adPod|adLayout|adOpportunit|shortsAdRenderer|reelAdRenderer|inFeedAdLayoutViewModel|videoMastheadAd|searchPyvRenderer/.test(raw);
  }
  const chained=window.fetch;
  window.fetch=async function(...args){
    const result=await chained.apply(this,args);
    if(!filtering||settings.adMode==='light'||!result.ok)return result;
    try{
      const address=result.url || args[0]?.url || args[0];
      if(!String(address).includes('youtubei/') || !playerAPI(address))return result;
      if(Number(result.headers.get('content-length'))>8000000)return result;
      const raw=await result.clone().text();
      if(!filtering || settings.adMode==='light' || !hasAds(raw))return result;
      const start=raw.startsWith(")]}'")?raw.indexOf('\n')+1:0;
      const parsed=JSON.parse(raw.slice(start));
      if(!cleanPayload(parsed))return result;
      const headers=new Headers(result.headers);
      for(const key of ['content-length','content-encoding','etag'])headers.delete(key);
      const filtered=new Response(raw.slice(0,start)+JSON.stringify(parsed),{status:result.status,statusText:result.statusText,headers});
      for(const key of ['url','redirected','type'])Object.defineProperty(filtered,key,{value:result[key]});
      return filtered;
    }catch{return result;}
  };
  let scheduled=0,adDirty=false;
  const adMarker=/ad-showing|ad-interrupting|ytp-(?:skip-ad|ad-)|ytm-ad-skip|skip-ad-button/;
  const isBadge=el=>el.localName==='yt-badge-shape'||el.localName?.includes('badge')||el.classList?.contains('yt-badge-shape--ad');
  function flushChanges(){
    scheduled=0;
    if(pendingTrees.size || pendingCards.size)inspectPage();
    if(!style.isConnected && filtering)css();
    const needsCheck=adDirty;adDirty=false;
    if(needsCheck || S.ad)check();
  }
  const changes=new MutationObserver(records=>{
    for(const m of records){
      const el=m.target.nodeType===1?m.target:m.target.parentElement;
      if(!el || el.localName==='script'||el.localName==='style')continue;
      if(m.type==='attributes'){
        const name=el.className;
        if(typeof name==='string' && (adMarker.test(name)||el.id==='movie_player'||el===lastPlayer||el.localName==='video'||m.attributeName==='disabled'||m.attributeName==='aria-disabled'||(m.attributeName==='aria-label' && el.matches(skipSelector))))adDirty=true;
        if(filtering && (isBadge(el)||el.hasAttribute('data-sdub-sponsored')))pendingCards.add(el.closest(cardList));
        continue;
      }
      if(m.type==='characterData'){
        if(!el.firstElementChild && (el.localName==='span'||isBadge(el)||el.localName==='div'||el.localName==='a'||el.localName==='button')){
          const match=el.closest(scanTargets);
          if(match)pendingTrees.add(match);
        }
        continue;
      }
      if(el.localName==='button'||el.localName==='a'||isBadge(el))pendingTrees.add(el);
      if(filtering && m.removedNodes.length){
        const old=el.closest('[data-sdub-sponsored]');
        if(old)pendingCards.add(old);
      }
      for(const n of m.addedNodes)if(n.nodeType===1 && n.localName!=='script' && n.localName!=='style'){
        if(n.localName==='video'||n.localName==='ytm-shorts-ad-renderer'||adMarker.test(n.className)||((el===lastPlayer||el.closest('#movie_player,.html5-video-player')) && n.querySelector(skipSelector)))adDirty=true;
        if(pendingTrees.size<256)pendingTrees.add(n);
        else {pendingTrees.clear();pendingTrees.add(document.documentElement);}
      }
    }
    if(!scheduled && (adDirty||pendingTrees.size||pendingCards.size||S.ad))scheduled=setTimeout(flushChanges,adDirty?22:76);
  });
  changes.observe(document,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','aria-disabled','aria-label','disabled','hidden']});
  let lastPlayer=null;
  const skipSelector='.ytp-ad-skip-button-modern,.ytp-ad-skip-button,.ytp-skip-ad-button,.ytp-skip-ad-button-modern,.ytp-ad-skip-button-container button,button.ytp-ad-skip-button-slot,button.ytm-ad-skip-button,button[aria-label^="Skip ad" i],button[aria-label^="Bỏ qua quảng cáo" i],button[aria-label^="Skip advertisement" i]';
  let lastWarningVideo='';
  function inspectAd(){
    if(!filtering) return;
    const warnings=[...document.querySelectorAll('ytm-enforcement-message-view-model,ytd-enforcement-message-view-model,[role=alertdialog],ytm-mealbar-promo-renderer')];
    if(warnings.some(e=>shown(e) && /(?:ad blockers? (?:are not allowed|violate)|disable (?:your )?ad blocker|trình chặn quảng cáo|tắt (?:trình )?chặn quảng cáo)/i.test(e.textContent||''))){
      const id=videoId();
      if(lastWarningVideo!==id){lastWarningVideo=id;note('YouTube đang cảnh báo. Chuyển Mức chặn sang Nhẹ hoặc tắt Chặn quảng cáo rồi tải lại nếu phát không được.');}
      return;
    }
    const v=getVideo(),player=getPlayer(v);
    lastPlayer=player;
    if(!videoId() && !v)return;
    const skip=[...document.querySelectorAll(skipSelector)].find(e=>shown(e) && !e.matches(':disabled,[disabled],[aria-disabled="true"]'));
    const confirmed=inAd(v) || [...document.querySelectorAll('.ad-showing,.ad-interrupting,ytm-shorts-ad-renderer,.ytp-ad-player-overlay,.ytp-ad-preview-container,.ytp-ad-simple-ad-badge,ytm-video-ad-renderer')].some(shown);
    // When opening a new player, a strongly identified ad-skip control inside
    // that player is evidence even before an ad-state class arrives.
    const preRollSkip=skip && player?.contains(skip) && skip.matches('.ytp-ad-skip-button-modern,.ytp-ad-skip-button,.ytp-skip-ad-button,.ytp-skip-ad-button-modern,button[aria-label^="Skip ad" i],button[aria-label^="Bỏ qua quảng cáo" i]');
    if(!confirmed && !preRollSkip)return;
    const now=Date.now();
    if(skip && !skip.disabled && skip.getAttribute('aria-disabled')!=='true' && skip.getClientRects().length && now-lastTap>850){
      lastTap=now;
      skip.click();
      return;
    }
    if(settings.adMode!=='strong')return;
    // Never seek a normal player or guess a boundary from duration alone.
    // Only advance a separate, positively identified video-ad element.
    if(!player || !v || !videoId() || !inAd() || now-lastSeek<1800 || v.seeking || v.paused || v.ended) return;
    const detached=v.closest('.video-ads,.ytp-ad-player-overlay,ytm-video-ad-renderer,ytm-shorts-ad-renderer');
    const indicator=player.querySelector('.ytp-ad-preview-container,.ytp-ad-simple-ad-badge,.ytp-ad-text.ytp-ad-preview-text,.ytp-ad-player-overlay');
    let state=null;
    try{state=player.getAdState?.();}catch{}
    if(!detached && !(indicator && indicator.getClientRects().length && state===1 && player.classList.contains('ad-showing')))return;
    if(Number.isFinite(v.duration) && v.duration>1 && v.duration<=180 && v.duration-v.currentTime>.4){
      lastSeek=now;
      try{v.currentTime=v.duration-.08;}catch{}
    }
  }
  let lastDuck=0, clock=0, lastUrl='', pausedPage=false;
  function check(){
    if(pausedPage)return;
    const id=videoId();
    if(lastUrl!==location.href){
      lastUrl=location.href;invalidateVideo();pageLook();lastVideo=null;
    }
    if(id!==S.vid || S.enabled || sdWantDub)watchPlayer();
    const video=id?getVideo():null, ad=!!id && inAd(video);
    if((video && !ad && (video!==lastVideo || lastId!==id)) || (settings.pip && (!video || pipVideo!==video)))applyStudio();
    if(ad){lastVideo=null;clockDirty=true;}
    if(S.enabled && performance.now()-lastDuck>=550){lastDuck=performance.now();applyDuck();}
    if(id || S.ad)inspectAd();
    report();
    clearTimeout(clock);
    // Events handle immediate changes. One watchdog covers silent SPA URL changes
    // and players that update class names without emitting media events.
    clock=setTimeout(check,ad?260:hidden?2100:S.enabled?520:!id?2100:!video?450:video.paused?1250:850);
  }
  let continueTimer=0;
  function seekBy(delta){
    const v=getVideo();
    if(!v || !videoId() || inAd(v) || !Number.isFinite(v.duration) || ![-10,10].includes(delta)){
      note('Không thể tua ở thời điểm này.');return;
    }
    try{v.currentTime=Math.min(Math.max(0,v.duration-.05),Math.max(0,v.currentTime+delta));}
    catch{note('Không thể tua video này.');}
  }
  function command(m){
    if(m.type==='studio'){
      const opts=m.options||{};
      if(opts.bookmark){
        const v=getVideo(),id=videoId();
        if(id!==opts.bookmark || !v || inAd(v) || !Number.isFinite(v.currentTime) || !Number.isFinite(v.duration)){
          note('Chờ video tải xong hoặc quảng cáo kết thúc rồi thử lại.');return true;
        }
        const short=location.pathname.startsWith('/shorts/');
        const title=(document.title||'').replace(/ *[-–] *YouTube$/i,'').slice(0,170);
        void rpc({type:'item',video:id,title,short,ended:false,savedAt:short?0:Math.max(0,Math.floor(v.currentTime))}).catch(()=>{});
        return true;
      }
      if(Object.prototype.hasOwnProperty.call(opts,'seekMs')){
        const v=getVideo();
        if(v && opts.forId===videoId() && !inAd(v) && Number.isFinite(v.duration) && Number.isFinite(opts.seekMs) && opts.seekMs>=0){
          try{v.currentTime=Math.max(0,Math.min(v.duration-.05,opts.seekMs/1000));}
          catch{note('Không thể tua video này.');}
        }
        return true;
      }
      if(opts.jump){seekBy(opts.jump);return true;}
      if(opts.continueDub){
        clearInterval(continueTimer);
        const expected=videoId();
        let remaining=60;
        const wait=continueTimer=setInterval(()=>{
          if(!remaining-- || S.enabled || videoId()!==expected){clearInterval(wait);return;}
          if(getVideo() && !inAd()){clearInterval(wait);sdDubIntent(true);toggle(true);}
        },250);
        return true;
      }
      if(opts.checkAi){
        const controls=[...document.querySelectorAll('button,[role=button],ytm-button-renderer,yt-button-shape,c3-icon')];
        const hasAsk=e=>/^(?:ask(?: youtube| ai)?|hỏi(?: youtube| ai)?|ai(?: video)?|ask about (?:this )?video|hỏi về video này)$/iu.test((e.getAttribute('aria-label')||e.getAttribute('title')||e.textContent||'').trim().replace(/\s+/g,' '));
        const hits=controls.filter(hasAsk);
        const visible=hits.some(e=>shown(e));
        note(visible?'Nút AI đã có trên trang.':hits.length?'Có nút AI trong trang nhưng chưa hiển thị.':'Chưa thấy nút AI trong dữ liệu giao diện YouTube của video này.');
        return true;
      }
      if(opts.clearSubs){void clearUserSubtitles().then(r=>note(r.error||'Đã dùng lại phụ đề YouTube.'));return true;}
      if(opts.replay){const v=getVideo();if(v){v.currentTime=0;v.play().catch(()=>{});}return true;}
      if(opts.autoplay){queued=true;const v=getVideo();if(v && !v.ended && v.readyState>=1) {queued=false;v.play().catch(()=>{});}return true;}
      Object.assign(settings,opts);
      applyStudio();
      return true;
    }
    if(m.type==='importSrt'){
      importUserSubtitles(m.text,m.name).then(r=>note(r.error||('Đã nạp '+r.count+' câu phụ đề.'))).catch(()=>note('Không thể đọc phụ đề.'));
      return true;
    }
    if(m.type!=='player') return false;
    const v=getVideo();
    switch(m.action){
      case 'filter':if(filtering!==!!m.value){filtering=!!m.value;css();rescan();inspectAd();}break;
      case 'pause':
        if(S.hold) S.hold.resume=false;
        if(S.delayedBufferGate){S.delayedBufferGate.cancel(false);S.delayedBufferGate=null;S.bufferPausedVideo=null;}
        v?.pause();
        if(S.isSpeaking) cancelCurrentSpeech();
        vdubPreviewStopCurrent();
        break;
      case 'play':
        if(S.hold) S.hold.resume=true;
        else if(v) v.play().catch(()=>{mobileStatus('Hãy mở lại video để tiếp tục phát.');report(true);});
        break;
      case 'hidden':
        hidden=!!m.value;
        if(hidden) vdubPreviewStopCurrent();
        if(S.enabled) applyDuck();
        break;
      case 'pulse':
        if(hidden){
          check();
          if(S.enabled)syncPlayback();
        }
        return true;
    }
    report(m.action==='filter');
    return true;
  }
  css();
  document.addEventListener('DOMContentLoaded',css,{once:true});
  for(const e of ['play','playing','pause','ended','loadedmetadata','emptied','seeked','waiting','ratechange','durationchange']){
    document.addEventListener(e,ev=>{
      if(ev.target instanceof HTMLVideoElement){
        if(ev.target!==getVideo())return;
        if(e==='waiting')stalled=true;
        if(['playing','emptied','loadedmetadata','seeked','play'].includes(e))stalled=false;
        if(e==='seeked')clockDirty=true;
        if(e==='loadedmetadata'){
          lastVideo=null;
          if(queued && ev.target===getVideo()){queued=false;ev.target.play().catch(()=>{});}
        }
        check();
      }
    },true);
  }
  document.addEventListener('DOMContentLoaded',applyStudio,{once:true});
  document.addEventListener('yt-navigate-start',()=>{queued=false;clearInterval(continueTimer);},true);
  document.addEventListener('yt-navigate-finish',check);
  window.addEventListener('yt-page-data-updated',check);
  window.addEventListener('popstate',check);
  window.addEventListener('pageshow',()=>{pausedPage=false;check();});
  window.addEventListener('pagehide',()=>{
    pausedPage=true;clearTimeout(clock);clearInterval(continueTimer);
    clearTimeout(scheduled);scheduled=0;pendingTrees.clear();pendingCards.clear();
  });
  clock=setTimeout(check,240);
  return {command,hidden:()=>hidden};
})();
function addonCommand(m){return playerTools.command(m);}
