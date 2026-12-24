package vn.slisten.webfix

import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.widget.Toast
import java.lang.ref.WeakReference

object Integration {
    private const val OPEN="vn.slisten.sdub21.VIDEO"
    private const val TABS="android.support.customtabs."
    private var dialog=WeakReference<AlertDialog>(null)
    private var last= -2000L
    private fun toast(a:Activity,text:String) = Toast.makeText(a,text,Toast.LENGTH_SHORT).show()
    @JvmStatic fun button(v:View) { FloatingControl(v) }
    @JvmStatic fun incoming(a:Activity, intent:Intent?):String? {
        val url=when(intent?.action){
            OPEN -> YoutubeRules.video(intent.dataString.orEmpty())
            Intent.ACTION_SEND -> if(intent.type=="text/plain") runCatching {
                YoutubeRules.shared(intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString().orEmpty())
            }.getOrNull() else return null
            else -> return null
        }
        if(url==null) toast(a,"Hãy chọn video YouTube hoặc Shorts công khai.")
        return url
    }
    @JvmStatic fun navigate(a:Activity,view:WebView,r:WebResourceRequest):Boolean {
        if(!r.isForMainFrame) return false
        val raw=r.url.toString()
        return when(YoutubeRules.route(raw)){
            YoutubeRules.Route.ACCOUNT -> { account(a,false); true }
            YoutubeRules.Route.PLAYER -> false
            YoutubeRules.Route.DENY -> {
                val link=YoutubeRules.video(raw)
                if(link!=null) view.loadUrl(link)
                else if(r.hasGesture()) toast(a,"S-Dub chỉ mở liên kết YouTube.")
                true
            }
        }
    }
    @JvmStatic fun account(a:Activity,subs:Boolean) {
        if(a.isDestroyed || a.isFinishing || dialog.get()?.isShowing==true || SystemClock.elapsedRealtime()-last<1200L) return
        val d=AlertDialog.Builder(a)
            .setTitle(if(subs) "Kênh đã đăng ký" else "Tài khoản YouTube")
            .setMessage("Đăng nhập trong thẻ Google. Khi xem video công khai, nhấn ▶ trên thanh công cụ để trở về S-Dub. Trang chính S-Dub dùng phiên khách.")
            .setNegativeButton("Ở lại",null)
            .setNeutralButton("Dán liên kết"){_,_->
                val input=android.widget.EditText(a).apply {
                    hint="https://youtu.be/…"
                    setSingleLine()
                    inputType=android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI
                }
                val box=AlertDialog.Builder(a).setTitle("Mở video trong S-Dub").setView(input)
                    .setNegativeButton("Hủy",null).setPositiveButton("Mở",null).show()
                box.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                    val link=YoutubeRules.shared(input.text.toString().trim())
                    if(link==null) input.error="Cần liên kết video YouTube hoặc Shorts."
                    else {
                        box.dismiss()
                        a.startActivity(Intent(a,a.javaClass).setAction(OPEN).setData(Uri.parse(link)).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP))
                    }
                }
            }
            .setPositiveButton(if(subs)"Mở kênh" else "Đăng nhập"){_,_-> tab(a,subs,!subs)}
            .setOnDismissListener {last=SystemClock.elapsedRealtime()}.show()
        dialog=WeakReference(d)
    }
    @Suppress("DEPRECATION")
    fun tab(a:Activity,subs:Boolean,login:Boolean=false){
        try {
            val pm=a.packageManager
            val generic=Intent(Intent.ACTION_VIEW,Uri.parse("https://example.org/")).addCategory(Intent.CATEGORY_BROWSABLE)
            val preferred=pm.resolveActivity(generic,PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
            val service=Intent(TABS+"action.CustomTabsService")
            val pkg=(listOfNotNull(preferred)+pm.queryIntentServices(service,0).map{it.serviceInfo.packageName}).distinct().firstOrNull{
                pm.resolveService(Intent(service).setPackage(it),0)!=null && pm.resolveActivity(Intent(generic).setPackage(it),0)!=null
            }
            val url=when{
                subs -> "https://m.youtube.com/feed/subscriptions"
                login -> "https://www.youtube.com/signin?next=%2Ffeed%2Fyou"
                else -> "https://m.youtube.com/feed/you"
            }
            if(pkg==null){
                if(preferred!=null)a.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse(url)).setPackage(preferred))
                else toast(a,"Chưa có trình duyệt phù hợp.")
                return
            }
            val target=Intent(a,a.javaClass).setAction(OPEN).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            val back=PendingIntent.getActivity(a,210,target,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)
            val menu=Bundle().apply {
                putString(TABS+"customaction.MENU_ITEM_TITLE","Mở trong S-Dub")
                putParcelable(TABS+"customaction.PENDING_INTENT",back)
            }

            val tab=Intent(Intent.ACTION_VIEW,Uri.parse(url)).setPackage(pkg)
            tab.putExtras(Bundle().apply {
                putBinder(TABS+"extra.SESSION",null)
                val icon=android.graphics.Bitmap.createBitmap(72,72,android.graphics.Bitmap.Config.ARGB_8888)
                val triangle=android.graphics.Path().apply { moveTo(18f,8f);lineTo(62f,36f);lineTo(18f,64f);close() }
                android.graphics.Canvas(icon).drawPath(triangle,android.graphics.Paint(1).apply {color=android.graphics.Color.WHITE})
                putBundle(TABS+"extra.ACTION_BUTTON_BUNDLE",Bundle(menu).apply {
                    putParcelable(TABS+"customaction.ICON",icon)
                    putString(TABS+"customaction.DESCRIPTION","Mở video trong S-Dub")
                    putInt(TABS+"customaction.ID",0)
                })
                putBoolean(TABS+"extra.TINT_ACTION_BUTTON",true)
                putParcelableArrayList(TABS+"extra.MENU_ITEMS",arrayListOf(menu))
                putInt(TABS+"extra.TITLE_VISIBILITY",1)
            })
            a.startActivity(tab)
        } catch(_:Exception){ toast(a,"Không mở được thẻ. Hãy dùng Chia sẻ từ YouTube sang S-Dub.") }
    }
}
