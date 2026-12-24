package vn.slisten.webfix

import android.app.Activity
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.os.SystemClock
import android.view.*
import android.view.inputmethod.InputMethodManager
import android.webkit.WebView
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference
import java.util.WeakHashMap
import kotlin.math.roundToInt

// Implemented by the owner's activity. These methods never become JS interfaces.
interface ShellHost {
    fun showSheet(name:String)
    fun refreshSheet()
    fun shellAction(key:String, payload:JSONObject)
    fun shellStudio(options:JSONObject)
    fun openSaved(link:String, id:String)
    fun openRecovery(link:String,id:String,dub:Boolean)
}

/** Chrome outside the navigating WebView. Instantiated once per activity. */
class BrowserShell private constructor(
    private val host:Activity, private val root:FrameLayout, private val web:WebView,
    private val fab:View, options:JSONObject
) : LinearLayout(host) {
    private val api = host as ShellHost
    private val prefs = host.getSharedPreferences("navigation22",Context.MODE_PRIVATE)
    private val density=resources.displayMetrics.density
    private fun dp(v:Int)=(v*density).roundToInt()
    private val barHeight=dp(58)
    private val progress=View(host)
    private val offline=LinearLayout(host)
    private val offlineTitle=TextView(host)
    private val offlineText=TextView(host)
    private val retry=Button(host)
    private var failed=false
    private var lastLoad=""
    private var dark=options.optString("theme","dark")!="light"
    private var dock=prefs.getBoolean("dock",true)
    private var adMode=prefs.getString("adMode","strong")?.takeIf{it in listOf("light","medium","strong")}?: "strong"
    private var custom=false
    private var focusMode=false
    private var dubbing=false
    private var section=0
    private var lastTap=0L
    private var selected=-1
    private val labels=arrayOf("Trang chủ","Shorts","S-Dub","Thư viện")
    private val items=ArrayList<TextView>(4)
    private val glyphs=ArrayList<Glyph>(4)
    private val bg get()=if(dark)0xff101012.toInt() else 0xffffffff.toInt()
    private val fg get()=if(dark)0xfffafafa.toInt() else 0xff19191b.toInt()
    private val dim get()=if(dark)0xffb9b9c0.toInt() else 0xff55555f.toInt()
    private val accent=0xffe52549.toInt()
    private val marks=runCatching{JSONArray(prefs.getString("marks","[]"))}.getOrDefault(JSONArray())
    private var recovery=runCatching{JSONObject(prefs.getString("recovery","{}") ?: "{}")}.getOrDefault(JSONObject())
    private var remember=prefs.getBoolean("rememberRecovery",true)
    private var expectId=""
    private var deadline=0L
    private val hideProgress=Runnable { progress.visibility=GONE }
    private val showProgress=Runnable { if(!failed && !host.isInPictureInPictureMode)progress.visibility=VISIBLE }
    private var loading=false

    init {
        MediaClock.reset(api)
        orientation=HORIZONTAL
        gravity=Gravity.CENTER
        for(i in labels.indices){
            val glyph=Glyph(host,i)
            glyphs.add(glyph)
            val cell=LinearLayout(host).apply {
                orientation=VERTICAL
                gravity=Gravity.CENTER
                isFocusable=true
                contentDescription=labels[i]
                background=RippleDrawable(ColorStateList.valueOf(0x33888888),null,GradientDrawable().apply {
                    setColor(Color.WHITE);cornerRadius=dp(22).toFloat()
                })
                addView(glyph, LayoutParams(dp(49),dp(30)))
                val title=TextView(host).apply {
                    text=labels[i];textSize=10.5f;includeFontPadding=false
                    isSingleLine=true;gravity=Gravity.CENTER;importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO
                    setAutoSizeTextTypeUniformWithConfiguration(9,11,1,android.util.TypedValue.COMPLEX_UNIT_SP)
                }
                items.add(title)
                addView(title,LayoutParams(LayoutParams.MATCH_PARENT,dp(18)))
                setOnClickListener { tap(i) }
                if(i==2) {
                    tooltipText="Giữ để chỉnh giọng đọc"
                    setOnLongClickListener { api.shellAction("dub",JSONObject());true }
                }
            }
            addView(cell,LayoutParams(0,LayoutParams.MATCH_PARENT,1f))
        }
        // Keep the touch targets outside the video. Neither overlay nor inset in PiP.
        root.addView(this,FrameLayout.LayoutParams(-1,barHeight,Gravity.BOTTOM))
        web.overScrollMode=OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled=false
        web.isHorizontalScrollBarEnabled=false
        progress.setBackgroundColor(accent)
        progress.pivotX=0f;progress.visibility=GONE
        root.addView(progress,FrameLayout.LayoutParams(-1,dp(2),Gravity.TOP))
        offline.apply {
            visibility=GONE
            isClickable=true
            gravity=Gravity.CENTER
            orientation=VERTICAL
            setPadding(dp(28),dp(6),dp(28),dp(6))
            offlineTitle.apply{ text="Không tải được trang";textSize=21f;gravity=Gravity.CENTER;setTypeface(null,Typeface.BOLD) }
            offlineText.apply{ text="Kiểm tra kết nối rồi thử lại.";gravity=Gravity.CENTER;textSize=15f;setPadding(0,dp(8),0,dp(18)) }
            retry.apply{
                text="Thử lại";isAllCaps=false;setTextColor(Color.WHITE);setPadding(dp(28),0,dp(28),0)
                background=RippleDrawable(ColorStateList.valueOf(0x33ffffff),GradientDrawable().apply{setColor(accent);cornerRadius=dp(30).toFloat()},null)
                setOnClickListener {
                    val url=lastLoad
                    if(YoutubeRules.route(url)==YoutubeRules.Route.PLAYER){
                        val canonical=YoutubeRules.video(url)
                        val id=canonical?.let{Uri.parse(it).getQueryParameter("v")?:Uri.parse(it).lastPathSegment}
                        if(id!=null && id==recovery.optString("id") && remember)recover() else web.loadUrl(url)
                    }else api.shellAction("home",JSONObject())
                }
            }
            addView(offlineTitle);addView(offlineText);addView(retry,LayoutParams(-2,dp(48)))
        }
        root.addView(offline,FrameLayout.LayoutParams(-1,-1))
        applyTheme()
        layoutChrome()
    }
    private fun paintTabs(){
        for(i in labels.indices){
            val active=i==section || (i==2 && dubbing)
            items[i].setTextColor(if(i==2 && dubbing) (if(dark)0xffff778d.toInt() else 0xffb80e33.toInt()) else if(active)fg else dim)
            items[i].typeface=if(active)Typeface.DEFAULT_BOLD else Typeface.DEFAULT
            getChildAt(i).isSelected=active
            glyphs[i].color=if(active)fg else dim
            glyphs[i].active=active
            glyphs[i].invalidate()
        }
        getChildAt(2).contentDescription=if(dubbing)"S-Dub, đang lồng tiếng" else "Mở điều khiển S-Dub"
    }
    private fun applyTheme(){
        setBackgroundColor(bg);web.setBackgroundColor(bg);root.setBackgroundColor(bg)
        offline.setBackgroundColor(bg);offlineTitle.setTextColor(fg);offlineText.setTextColor(dim)
        val light=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        host.window.insetsController?.setSystemBarsAppearance(if(dark)0 else light,light)
        paintTabs()
    }
    private fun layoutChrome(){
        val pip=host.isInPictureInPictureMode
        val bar=dock && !focusMode && !custom && !pip
        visibility=if(bar)VISIBLE else GONE
        fab.visibility=if(bar || pip)GONE else VISIBLE
        // Offline/loading overlays must not obscure the small video.
        offline.visibility=if(failed && !pip)VISIBLE else GONE
        if(pip)progress.visibility=GONE
        else if(loading && !failed)progress.postDelayed(showProgress,140)
        root.setBackgroundColor(if(pip)Color.BLACK else bg)
        web.setBackgroundColor(if(pip)Color.BLACK else bg)
        val margin=if(bar)barHeight else 0
        for(v in arrayOf(web,offline)){
            val lp=v.layoutParams as FrameLayout.LayoutParams
            if(lp.bottomMargin!=margin){lp.bottomMargin=margin;v.layoutParams=lp}
        }
    }
    private fun tap(i:Int){
        val now=SystemClock.elapsedRealtime()
        if(i==selected && now-lastTap<320L)return
        selected=i;lastTap=now
        when(i){
            0,1 -> {
                if(!failed && section==i && i==0){
                    web.evaluateJavascript("window.scrollTo({top:0,behavior:'smooth'})",null)
                    return
                }
                if(!failed && section==i && i==1)return
                // Use the site's existing router when available. No page-provided URI
                // crosses into a native navigation or an implicit Android intent.
                val action=if(i==0)"home" else "shorts"
                if(failed || web.url?.let(YoutubeRules::route)!=YoutubeRules.Route.PLAYER){
                    api.shellAction(action,JSONObject());return
                }
                val path=if(i==0)"u.pathname==='/'" else "u.pathname==='/shorts'||u.pathname.startsWith('/shorts/')"
                val code="""(()=>{try{for(const a of document.querySelectorAll('ytm-pivot-bar-renderer a[href]')){const u=new URL(a.href);if(u.origin===location.origin && ($path)){a.click();return true}}}catch{}return false})()"""
                web.evaluateJavascript(code){ result->
                    if(!host.isDestroyed && !host.isFinishing && lastTap==now && result!="true")api.shellAction(action,JSONObject())
                }
            }
            2 -> api.showSheet("main")
            3 -> api.showSheet("library")
        }
    }
    private fun visited(url:String?){
        val path=runCatching{Uri.parse(url.orEmpty()).path}.getOrNull().orEmpty()
        val idx=when{
            path=="/" || path.isEmpty()->0
            path=="/shorts" || path.startsWith("/shorts/")->1
            path=="/results" -> -1
            path.startsWith("/feed/")->3
            else -> -1
        }
        if(section!=idx){section=idx;paintTabs()}
    }
    private fun onStartUrl(url:String?){
        visited(url)
        MiniWindow.playback(host,web,false,false)
        MediaClock.reset(api)
        lastLoad=url.orEmpty()
        expectId=""
        failed=false;offline.visibility=GONE
        loading=true
        progress.removeCallbacks(showProgress);progress.removeCallbacks(hideProgress)
        progress.scaleX=.06f
        progress.postDelayed(showProgress,140)
    }
    private fun onProgress(value:Int){
        if(!loading || failed)return
        progress.scaleX=(value.coerceIn(6,100)/100f)
        if(value>=100){
            loading=false;progress.removeCallbacks(showProgress);progress.postDelayed(hideProgress,90)
        }
    }
    private fun onError(url:String?,error:Int){
        if(url.isNullOrEmpty() || (lastLoad!=url && web.url!=url) || YoutubeRules.route(url)!=YoutubeRules.Route.PLAYER)return
        failed=true;loading=false
        progress.removeCallbacks(showProgress);progress.visibility=GONE
        offlineText.text=if(error==-2||error==-6||error==-8)"Kiểm tra kết nối rồi thử lại." else "Trang này tạm thời không mở được."
        offline.visibility=if(host.isInPictureInPictureMode)GONE else VISIBLE
    }
    private fun indexOf(id:String):Int{
        for(i in 0 until marks.length())if(marks.optJSONObject(i)?.optString("id")==id)return i
        return -1
    }
    private fun persist(){
        prefs.edit().putString("marks",marks.toString()).apply()
        api.refreshSheet()
    }
    private fun save(id:String,title:String,data:JSONObject){
        if(id.isEmpty() || expectId!=id || SystemClock.elapsedRealtime()>deadline || !data.has("savedAt"))return
        expectId=""
        val time=data.optInt("savedAt",-1)
        if(time !in 0..604800 || !YoutubeRules.validId(id))return
        val at=indexOf(id)
        if(at>=0)marks.remove(at)
        // Oldest first. Only explicit saves are kept, no automatic browsing history.
        if(marks.length()>=100)marks.remove(0)
        marks.put(JSONObject().put("id",id).put("title",title.take(170)).put("at",time).put("short",data.optBoolean("short")))
        persist()
        Toast.makeText(host,if(at<0)"Đã lưu vào Thư viện" else "Đã cập nhật mốc xem",Toast.LENGTH_SHORT).show()
    }
    private fun clearRecovery(){
        recovery=JSONObject()
        prefs.edit().remove("recovery").apply()
    }
    private fun checkpoint(id:String,title:String,data:JSONObject){
        if(!remember || !YoutubeRules.validId(id))return
        if(data.optBoolean("ended")){
            if(recovery.optString("id")==id)clearRecovery()
            return
        }
        if(!data.optBoolean("checkpoint"))return
        val pos=data.optLong("pos",-1)
        val dur=data.optLong("duration",-1)
        if(pos<0L || dur !in 3000L..604800000L || pos>=dur || (pos<3000L && recovery.optString("id")!=id))return
        val record=JSONObject().put("id",id).put("title",title.take(170))
            .put("at",(pos/1000).toInt()).put("short",data.optBoolean("short")).put("dub",dubbing)
        if(record.toString()!=recovery.toString()){
            recovery=record;prefs.edit().putString("recovery",record.toString()).apply()
        }
    }
    private fun recover(){
        val id=recovery.optString("id")
        val url=YoutubeRules.bookmarkUrl(id,recovery.optInt("at",-1),recovery.optBoolean("short"))?:return
        api.openRecovery(url,id,recovery.optBoolean("dub"))
    }
    private fun handle(key:String,msg:JSONObject):Boolean{
        when(key){
            "resumeLast" -> {if(remember)recover()}
            "clearLast" -> {clearRecovery();api.refreshSheet()}
            "rememberLast" -> {
                remember=!remember
                prefs.edit().putBoolean("rememberRecovery",remember).apply()
                if(!remember)clearRecovery()
                api.refreshSheet()
            }
            "login" -> Integration.tab(host,false,true)
            "account" -> Integration.tab(host,false)
            "subscriptions" -> Integration.tab(host,true)
            "adMode" -> {
                val values=arrayOf("light","medium","strong")
                val labels=arrayOf("Nhẹ - ưu tiên ổn định","Vừa - giới hạn bộ lọc","Mạnh - lọc đầy đủ")
                android.app.AlertDialog.Builder(host).setTitle("Mức chặn quảng cáo")
                    .setSingleChoiceItems(labels,values.indexOf(adMode)){d,index->
                        adMode=values[index]
                        prefs.edit().putString("adMode",adMode).apply()
                        api.shellStudio(JSONObject().put("adMode",adMode))
                        api.refreshSheet()
                        d.dismiss()
                        Toast.makeText(host,"Đã chọn ${labels[index]}. Tải lại video để áp dụng đầy đủ.",Toast.LENGTH_LONG).show()
                    }.setNegativeButton("Hủy",null).show()
            }
            "checkAi" -> api.shellStudio(JSONObject().put("checkAi",true))
            "directFile" -> VideoFile.show(host)
            "downloads" -> VideoFile.jobs(host)
            "dock" -> {
                dock=!dock
                prefs.edit().putBoolean("dock",dock).apply()
                layoutChrome()
                api.shellStudio(JSONObject().put("dock",dock))
                api.refreshSheet()
            }
            "scrub" -> {
                val target=msg.optJSONObject("value")?:return true
                val id=target.optString("id")
                val ms=target.optLong("ms",-1)
                if(YoutubeRules.validId(id) && ms in 0L..604800000L)
                    api.shellStudio(JSONObject().put("seekMs",ms).put("forId",id))
            }
            "jump" -> {
                val by=msg.optInt("value")
                if(by==10 || by== -10)api.shellStudio(JSONObject().put("jump",by))
            }
            "savePoint" -> {
                val id=msg.optString("value")
                if(YoutubeRules.validId(id)){
                    expectId=id
                    deadline=SystemClock.elapsedRealtime()+3500
                    api.shellStudio(JSONObject().put("bookmark",id))
                }
            }
            "forget","resumePoint" -> {
                val id=msg.optString("value")
                val at=indexOf(id)
                if(at<0)return true
                if(key=="forget"){
                    marks.remove(at);persist()
                }else{
                    val item=marks.getJSONObject(at)
                    YoutubeRules.bookmarkUrl(id,item.optInt("at"),item.optBoolean("short"))?.let {api.openSaved(it,id)}
                }
            }
            "find" -> {
                val text=msg.optString("value").trim()
                val url=YoutubeRules.shared(text)
                if(url!=null)api.openSaved(url,Uri.parse(url).let{it.getQueryParameter("v")?:it.lastPathSegment.orEmpty()})
                else if(text.startsWith("http://",true)||text.startsWith("https://",true))
                    Toast.makeText(host,"Hãy nhập liên kết video YouTube hoặc Shorts hợp lệ.",Toast.LENGTH_SHORT).show()
                else return false
            }
            else -> return false
        }
        return true
    }
    companion object {
        private val shells=WeakHashMap<Activity,WeakReference<BrowserShell>>()
        private fun get(a:Any?)=shells[a as? Activity]?.get()
        @JvmStatic fun initialAdMode(a:Activity,script:String):String {
            val mode=a.getSharedPreferences("navigation22",Context.MODE_PRIVATE).getString("adMode","strong")?.takeIf{it in listOf("light","medium","strong")}?: "strong"
            return script.replace("/*initialAdMode*/'strong'","'${mode}'")
        }
        @JvmStatic fun allowNetworkFilter(w:WebView)=w.context.getSharedPreferences("navigation22",Context.MODE_PRIVATE).getString("adMode","strong")!="light"
        @JvmStatic fun isLight(a:Activity)=get(a)?.dark==false
        @JvmStatic fun attach(a:Activity,root:FrameLayout,web:WebView,fab:View,opts:JSONObject){
            shells[a]=WeakReference(BrowserShell(a,root,web,fab,opts))
        }
        @JvmStatic fun act(a:Activity,key:String,json:JSONObject)=get(a)?.handle(key,json)?:false
        @JvmStatic fun provide(a:Activity,state:JSONObject){
            get(a)?.let{state.put("adMode",it.adMode).put("dock",it.dock).put("marks",it.marks).put("rememberLast",it.remember).put("resume",it.recovery)}
            MediaClock.snapshot(state)
        }
        @JvmStatic fun configure(a:Activity,o:JSONObject,focus:Boolean){
            val s=get(a)?:return
            s.focusMode=focus
            val dark=o.optString("theme","dark")!="light"
            if(dark!=s.dark){s.dark=dark;s.applyTheme()}
            s.layoutChrome()
            o.put("dock",s.dock).put("adMode",s.adMode)
        }
        @JvmStatic fun custom(a:Activity,v:View?){
            val s=get(a)?:return
            s.custom=v!=null
            s.layoutChrome()
        }
        @JvmStatic fun status(a:Activity,on:Boolean){
            val s=get(a)?:return
            if(s.dubbing!=on){s.dubbing=on;s.paintTabs()}
        }
        @JvmStatic fun position(a:Any,id:String,title:String,data:JSONObject){
            if(a is ShellHost) MediaClock.receive(a,id,title,data)
            val shell=get(a)
            if(data.has("savedAt"))shell?.save(id,title,data)
            else shell?.checkpoint(id,title,data)
        }
        @JvmStatic fun stopCounter(panel:WebView){
            if(panel.isShown)panel.evaluateJavascript("typeof stopCounter==='function' && stopCounter()",null)
        }
        @JvmStatic fun start(w:WebView,url:String?){get(w.context)?.onStartUrl(url)}
        @JvmStatic fun progress(w:WebView,value:Int){get(w.context)?.onProgress(value)}
        @JvmStatic fun location(w:WebView,url:String?){get(w.context)?.visited(url)}
        @JvmStatic fun failure(w:WebView,r:android.webkit.WebResourceRequest,e:android.webkit.WebResourceError){
            if(r.isForMainFrame)get(w.context)?.onError(r.url.toString(),e.errorCode)
        }
        @JvmStatic fun keyboard(panel:WebView,page:String){
            if(page=="search")panel.postDelayed({
                if(panel.isShown && panel.hasFocus())panel.context.getSystemService(InputMethodManager::class.java)?.showSoftInput(panel,InputMethodManager.SHOW_IMPLICIT)
            },170)
        }
    }
    private class Glyph(context:Context,private val index:Int):View(context){
        var color=0
        var active=false
        private val pen=Paint(Paint.ANTI_ALIAS_FLAG).apply {strokeWidth=1.8f;strokeCap=Paint.Cap.ROUND;strokeJoin=Paint.Join.ROUND}
        private val path=Path().apply {
            when(index){
                0->{moveTo(3f,10f);lineTo(12f,3f);lineTo(21f,10f);lineTo(21f,21f);lineTo(15f,21f);lineTo(15f,14f);lineTo(9f,14f);lineTo(9f,21f);lineTo(3f,21f);close()}
                1->{moveTo(10f,8f);lineTo(16f,12f);lineTo(10f,16f);close()}
                3->{moveTo(4f,4f);lineTo(4f,20f);moveTo(9f,4f);lineTo(9f,20f);moveTo(14f,5f);lineTo(20f,4f);lineTo(22f,19f);lineTo(16f,20f);close()}
            }
        }
        override fun onDraw(c:Canvas){
            c.save()
            c.translate(width/2f,height/2f)
            val scale=height/30f;c.scale(scale,scale)
            pen.style=Paint.Style.FILL
            if(index==2||active){
                pen.color=if(index==2)if(active)0xffcb0b34.toInt() else 0xffeb244b.toInt() else (color and 0xffffff) or 0x20000000
                c.drawRoundRect(-23f,-14f,23f,14f,16f,16f,pen)
            }
            c.translate(-12f,-12f)
            pen.style=Paint.Style.STROKE;pen.color=color;pen.strokeWidth=if(active)2f else 1.8f
            when(index){
                0,3->c.drawPath(path,pen)
                1->{c.drawRoundRect(5f,2f,19f,22f,4f,4f,pen);pen.style=Paint.Style.FILL;c.drawPath(path,pen)}
                2->{pen.color=Color.WHITE;pen.strokeWidth=2.2f
                    for(j in 0..4){val x=4f+4f*j;val h=when(j){0,4->2f;1->6f;2->9f;else->5f}
                        c.drawLine(x,12-h,x,12+h,pen)}
                }

            }
            c.restore()
        }
    }
}
