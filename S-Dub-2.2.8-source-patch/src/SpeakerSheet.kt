package vn.slisten.webfix

import android.app.AlertDialog
import android.app.Dialog
import android.widget.*
import android.view.View
import android.graphics.Typeface
import org.json.JSONObject
import org.json.JSONArray

interface SpeakerSettingsHost {
    fun speakerOption(key:String,value:Any)
}

object SpeakerSheet {
    // Existing voice IDs only. Configuration happens locally; the existing TTS engine
    // still needs connectivity for online voices. No new external service is used.
    private val ids=arrayOf("edge:vi-VN-NamMinhNeural","edge:vi-VN-NamMinh:DragonHDOmniLatestNeural","edge:vi-VN-HoaiMyNeural","edge:vi-VN-HoaiMy:DragonHDOmniLatestNeural","edge:vi-VN-Linh:MAI-Voice-2.1","edge:vi-VN-Linh:MAI-Voice-2.1-Flash","edge:vi-VN-Harper:MAI-Voice-2.1","edge:en-US-EmmaMultilingualNeural","custom:default")
    private val names=arrayOf("Nam 1","Nam 2","Nữ 1","Nữ 2","Nữ 3","Nữ 4","Nữ 5","Nữ 6","Server đã chọn")
    @JvmStatic fun attach(dialog:Dialog,group:LinearLayout,settings:JSONObject,host:SpeakerSettingsHost){
        val ctx=group.context
        val box=LinearLayout(ctx).apply{orientation=LinearLayout.VERTICAL}
        val title=TextView(ctx).apply{text="Chế độ giọng lồng tiếng";textSize=17f;setTypeface(null,Typeface.BOLD);setPadding(0,12,0,4)}
        val toggle=CheckBox(ctx).apply{text="Nhiều giọng theo người nói";isChecked=settings.optBoolean("multiSpeaker",false)}
        val hint=TextView(ctx).apply{text="Dùng tên hoặc nhãn người nói có trong phụ đề. Nếu chưa rõ người nói, dùng giọng chính. Chưa có tách giọng tự động từ âm thanh. Giọng trực tuyến hiện có vẫn cần mạng.";textSize=13f}
        val list=LinearLayout(ctx).apply{orientation=LinearLayout.VERTICAL}
        var count=settings.optInt("speakerSlotLimit",3).coerceIn(3,8)
        val defaults=arrayOf(ids[0],ids[2],ids[3],ids[1],ids[4],ids[5],ids[6],ids[7])
        val voices=Array(8){i->settings.optJSONArray("speakerVoices")?.optString(i)?.takeIf{it in ids}?:defaults[i]}
        fun display(rows:Boolean=true){
            list.visibility=if(toggle.isChecked)View.VISIBLE else View.GONE
            hint.visibility=if(toggle.isChecked)View.VISIBLE else View.GONE
            if(!rows)return
            list.removeAllViews()
            val countButton=Button(ctx).apply{
                text="Số người tối đa: $count ▾";isAllCaps=false
                setOnClickListener{
                    val choices=(3..8).map{"$it người"}.toTypedArray()
                    AlertDialog.Builder(ctx).setTitle("Số người tối đa").setSingleChoiceItems(choices,count-3){d,index->
                        count=index+3;host.speakerOption("speakerSlotLimit",count);d.dismiss();display()
                    }.setNegativeButton("Hủy",null).show()
                }
            }
            list.addView(countButton)
            for(i in 0 until count){
                val b=Button(ctx).apply{
                    text="Người nói ${i+1}: ${names[ids.indexOf(voices[i])]} ▾";isAllCaps=false
                    setOnClickListener{
                        AlertDialog.Builder(ctx).setTitle("Chọn giọng cho người nói ${i+1}")
                            .setSingleChoiceItems(names,ids.indexOf(voices[i])){d,index->
                                voices[i]=ids[index];host.speakerOption("speakerVoices",JSONArray(voices.toList()))
                                d.dismiss();display()
                            }.setNegativeButton("Hủy",null).show()
                    }
                }
                list.addView(b)
            }
        }
        box.addView(title);box.addView(toggle);box.addView(hint);box.addView(list)
        val place=(0 until group.childCount).indexOfFirst{(group.getChildAt(it) as? TextView)?.text=="Giọng đọc"}
        group.addView(box,if(place>=0)(place+1).coerceAtMost(group.childCount) else minOf(3,group.childCount))
        toggle.setOnCheckedChangeListener{_,on->if(on && settings.optJSONArray("speakerVoices")==null) host.speakerOption("speakerVoices",JSONArray(voices.toList()));host.speakerOption("multiSpeaker",on);display()}
        display()
    }
}
