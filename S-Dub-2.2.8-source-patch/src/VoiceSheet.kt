package vn.slisten.webfix

import android.app.Activity
import android.app.Dialog
import android.graphics.Color
import android.graphics.Typeface
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView

/** Only operates on the native controls. Never reads field values. */
object VoiceSheet {
    @JvmStatic fun style(host:Activity):Int =
        if(BrowserShell.isLight(host))android.R.style.Theme_Material_Light_Dialog_NoActionBar
        else android.R.style.Theme_Material_Dialog_NoActionBar

    @JvmStatic fun color(host:Activity,which:Int):Int {
        val light=BrowserShell.isLight(host)
        return when(which){
            0 -> if(light)0xff17171a.toInt() else 0xfffafafa.toInt()
            1 -> if(light)0xffbc1137.toInt() else 0xffff7990.toInt()
            2 -> if(light)0xfff1f1f4.toInt() else 0xff2d2d32.toInt()
            else -> if(light)Color.WHITE else 0xff18181b.toInt()
        }
    }
    @JvmStatic fun finish(dialog:Dialog,group:LinearLayout){
        val children=(0 until group.childCount).map { group.getChildAt(it) }
        fun heading(s:String)=children.indexOfFirst { it is TextView && it !is EditText && it !is Button && it.text==s }
        val dictionary=heading("Từ điển")
        val server=heading("Server riêng")
        if(dictionary>0 && server>dictionary && server<children.size-2){
            fun fold(start:Int,end:Int){
                val label=children[start] as TextView
                val name=label.text.toString()
                val rows=children.subList(start+1,end)
                var open=false
                fun show(){
                    rows.forEach { it.visibility=if(open)View.VISIBLE else View.GONE }
                    label.text=(if(open)"−   " else "+   ")+name
                    label.stateDescription=if(open)"Đã mở" else "Đã thu gọn"
                }
                label.textSize=17f
                label.minimumHeight=(50*group.resources.displayMetrics.density).toInt()
                label.setTypeface(null,Typeface.BOLD)
                label.gravity=android.view.Gravity.CENTER_VERTICAL
                label.isFocusable=true
                show()
                label.setOnClickListener { open=!open;show() }
            }
            fold(dictionary,server)
            fold(server,children.lastIndex)
        }
        @Suppress("DEPRECATION")
        dialog.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE or WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN)
    }
}
