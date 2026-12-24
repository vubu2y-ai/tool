package vn.slisten.webfix

import android.app.Activity
import android.app.PictureInPictureParams
import android.graphics.Rect
import android.os.SystemClock
import android.util.Rational
import android.webkit.WebView
import android.widget.Toast
import org.json.JSONArray
import java.util.WeakHashMap
import kotlin.math.roundToInt

/** Use video metadata for window geometry; never change playback or move DOM nodes. */
object MiniWindow {
    private val pending = WeakHashMap<Activity, Long>()
    private const val script = """(()=>{const videos=Array.from(document.querySelectorAll('video'));
      let best=null,score=0;for(const v of videos){const r=v.getBoundingClientRect();
      const area=Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.left))*Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.top));
      const s=area+(area&&!v.paused&&!v.ended?innerWidth*innerHeight:0);
      if(s>score){score=s;best=v}}
      if(!best)return null;const r=best.getBoundingClientRect();
      return [best.videoWidth,best.videoHeight,r.left,r.top,r.right,r.bottom,innerWidth,innerHeight]})()"""

    private fun params(web:WebView?, raw:String?, fallback:Rational, auto:Boolean):PictureInPictureParams {
        val b=PictureInPictureParams.Builder().setAutoEnterEnabled(auto)
        val data=runCatching{JSONArray(raw.orEmpty())}.getOrNull()
        val width=data?.optInt(0,0)?:0
        val height=data?.optInt(1,0)?:0
        val ratio=if(width>0 && height>0)width.toDouble()/height else fallback.toDouble()
        val bounded=ratio.coerceIn(1.0/2.39,2.39)
        b.setAspectRatio(Rational((bounded*1000).roundToInt(),1000))
        if(data!=null && web!=null && data.length()==8) {
            val vw=data.optDouble(6); val vh=data.optDouble(7)
            if(vw.isFinite() && vh.isFinite() && vw>0 && vh>0) {
                val sx=web.width/vw; val sy=web.height/vh
                val loc=IntArray(2); web.getLocationOnScreen(loc)
                val visible=Rect()
                val coords=(2..5).map{data.optDouble(it)}
                if(coords.all{it.isFinite()} && web.getGlobalVisibleRect(visible)){
                    val rect=Rect(loc[0]+(coords[0]*sx).roundToInt(),loc[1]+(coords[1]*sy).roundToInt(),
                        loc[0]+(coords[2]*sx).roundToInt(),loc[1]+(coords[3]*sy).roundToInt())
                    if(rect.intersect(visible) && rect.width()>0 && rect.height()>0)b.setSourceRectHint(rect)
                }
            }
        }
        return b.build()
    }
    @JvmStatic fun playback(a:Activity,web:WebView?,present:Boolean,playing:Boolean){
        if(a.isFinishing || a.isDestroyed)return
        if(!a.packageManager.hasSystemFeature(android.content.pm.PackageManager.FEATURE_PICTURE_IN_PICTURE))return
        val active=present && playing
        val url=web?.url
        val portrait=runCatching{android.net.Uri.parse(url).path?.startsWith("/shorts/")==true}.getOrDefault(false)
        val fallback=if(portrait)Rational(9,16) else Rational(16,9)
        pending.remove(a)
        // Set synchronously while playing, not after Home has already taken focus.
        fun update(raw:String?){runCatching{a.setPictureInPictureParams(params(web,raw,fallback,active))}}
        update(null)
        if(!active || web==null || a.isInPictureInPictureMode)return
        val start=SystemClock.elapsedRealtime()
        pending[a]=start
        try{web.evaluateJavascript(script){raw->
            if(pending[a]==start && !a.isFinishing && !a.isDestroyed && web.url==url && !a.isInPictureInPictureMode){
                pending.remove(a);update(raw)
            }
        }}catch(_:RuntimeException){pending.remove(a)}
    }
    // Compatibility for the legacy action, no longer exposed in the menu.
    @JvmStatic fun enter(a:Activity,web:WebView?,fallback:Rational):Boolean {
        if(a.isFinishing || a.isDestroyed || a.isInPictureInPictureMode)return false
        return runCatching{a.enterPictureInPictureMode(params(web,null,fallback,false))}.getOrDefault(false)
    }
    private fun notifyFailure(a:Activity){
        Toast.makeText(a,"Không mở được cửa sổ nổi. Kiểm tra quyền Hình trong hình của ứng dụng.",Toast.LENGTH_LONG).show()
    }
}
