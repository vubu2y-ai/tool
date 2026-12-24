package vn.slisten.webfix

import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.widget.*
import android.view.View

/** User-authorized direct video files only. No watch-page extraction or audio capture. */
object VideoFile {
    private fun builder(a:Activity)=AlertDialog.Builder(a,if(BrowserShell.isLight(a))
        android.R.style.Theme_Material_Light_Dialog_Alert else android.R.style.Theme_Material_Dialog_Alert)
    fun show(a:Activity){
        val input=EditText(a).apply{
            hint="https://…/video.mp4"
            setSingleLine()
            inputType=android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI
            importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO
        }
        val d=builder(a).setTitle("Tải tệp video")
            .setMessage("Dán liên kết HTTPS trực tiếp đến tệp MP4 hoặc WebM mà bạn có quyền tải. Đường dẫn trang xem YouTube không phải tệp video.")
            .setView(input).setNegativeButton("Hủy",null).setNeutralButton("Hàng đợi"){_,_->jobs(a)}
            .setPositiveButton("Tải xuống",null).show()
        d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
            val raw=input.text.toString().trim()
            val ext=YoutubeRules.fileExtension(raw)
            if(ext==null){input.error="Cần liên kết tệp MP4/WebM trực tiếp được phép tải.";return@setOnClickListener}
            try{
                val name="SDub-${System.currentTimeMillis()}.$ext"
                val request=DownloadManager.Request(Uri.parse(raw)).setTitle(name).setMimeType("video/$ext")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,name)
                a.getSystemService(DownloadManager::class.java)!!.enqueue(request)
                d.dismiss()
                jobs(a)
            }catch(_:Exception){input.error="Không thể bắt đầu tải. Kiểm tra trình tải xuống của Android."}
        }
    }
    data class Job(val id:Long,val name:String,val status:Int,val done:Long,val total:Long,val reason:Int){
        val active get()=status==DownloadManager.STATUS_RUNNING || status==DownloadManager.STATUS_PENDING || status==DownloadManager.STATUS_PAUSED
        fun message():String=when(status){
            DownloadManager.STATUS_SUCCESSFUL->"Đã tải xong"
            DownloadManager.STATUS_FAILED->"Tải thất bại (mã $reason)"
            DownloadManager.STATUS_PAUSED->"Đang chờ kết nối"
            DownloadManager.STATUS_RUNNING->if(total>0)"Đang tải ${(done.coerceIn(0,total).toDouble()/total*100).toInt()}% · ${done/1048576} MB" else "Đang tải · ${done/1048576} MB"
            else->"Đang chờ"
        }
    }
    fun jobs(a:Activity){
        if(a.isFinishing||a.isDestroyed)return
        val dm=a.getSystemService(DownloadManager::class.java)?:return
        val main=Handler(Looper.getMainLooper())
        val rows=LinearLayout(a).apply{orientation=LinearLayout.VERTICAL;setPadding(24,12,24,12)}
        val scroll=ScrollView(a).apply{addView(rows)}
        val dialog=builder(a).setTitle("Tải xuống")
            .setView(scroll).setPositiveButton("Đóng",null)
            .setNeutralButton("Tệp mới"){_,_->show(a)}
            .setNegativeButton("Mở thư mục"){_,_->runCatching{a.startActivity(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS))}}.create()
        var last:List<Job>?=null
        var lastAt=android.os.SystemClock.elapsedRealtime()
        fun snapshot():List<Job> {
            val results=ArrayList<Job>()
            dm.query(DownloadManager.Query())?.use{c->
                fun col(name:String)=c.getColumnIndexOrThrow(name)
                while(c.moveToNext()&&results.size<100){
                    val title=c.getString(col(DownloadManager.COLUMN_TITLE))?:continue
                    if(!title.startsWith("SDub-"))continue
                    results.add(Job(c.getLong(col(DownloadManager.COLUMN_ID)),title,c.getInt(col(DownloadManager.COLUMN_STATUS)),c.getLong(col(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)),c.getLong(col(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)),c.getInt(col(DownloadManager.COLUMN_REASON))))
                }
            }
            return results.sortedByDescending{it.id}
        }
        val updater=object:Runnable{
            override fun run(){
                if(!dialog.isShowing||a.isDestroyed||a.isFinishing)return
                val data=runCatching{snapshot()}.getOrNull()
                val now=android.os.SystemClock.elapsedRealtime()
                val elapsed=(now-lastAt).coerceAtLeast(1)
                val previous=last?.associateBy{it.id}.orEmpty()
                if(data!=last || rows.childCount==0 || data.orEmpty().any{it.active}){
                    last=data;lastAt=now
                    rows.removeAllViews()
                    if(data==null || data.isEmpty()){
                        rows.addView(TextView(a).apply{text=if(data==null)"Không đọc được hàng đợi." else "Chưa có tệp tải. Nhấn Tệp mới để bắt đầu."})
                    }else data.forEach { job->
                        rows.addView(TextView(a).apply{text=job.name;setTypeface(null,android.graphics.Typeface.BOLD);setPadding(0,16,0,0)})
                        val old=previous[job.id]
                        val rate=if(job.status==DownloadManager.STATUS_RUNNING&&old!=null)
                            ((job.done-old.done).coerceAtLeast(0)/1048576.0)/(elapsed/1000.0) else null
                        rows.addView(TextView(a).apply{
                            text=job.message()+(rate?.let{" · "+String.format(java.util.Locale.US,"%.2f MB/s",it)}?:"")
                        })
                        if(job.active){
                            rows.addView(ProgressBar(a,null,android.R.attr.progressBarStyleHorizontal).apply{
                                isIndeterminate=job.total<=0;max=100
                                if(job.total>0) progress=(job.done.coerceIn(0,job.total).toDouble()/job.total*100).toInt()
                            })
                            rows.addView(Button(a).apply{text="Hủy tải";isAllCaps=false;setOnClickListener{
                                builder(a).setTitle("Hủy lượt tải này?").setMessage(job.name).setNegativeButton("Giữ",null)
                                    .setPositiveButton("Hủy tải"){_,_->runCatching{dm.remove(job.id)};last=null}.show()
                            }})
                        }else if(job.status==DownloadManager.STATUS_SUCCESSFUL){
                            rows.addView(Button(a).apply{text="Mở video";isAllCaps=false;setOnClickListener{
                                val uri=runCatching{dm.getUriForDownloadedFile(job.id)}.getOrNull()
                                val mime=runCatching{dm.getMimeTypeForDownloadedFile(job.id)}.getOrNull()
                                if(uri!=null && mime in setOf("video/mp4","video/webm")){
                                    if(runCatching{a.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri,mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))}.isFailure)
                                        Toast.makeText(a,"Không có trình phát phù hợp.",Toast.LENGTH_SHORT).show()
                                }else Toast.makeText(a,"Tệp không còn hoặc định dạng không phù hợp.",Toast.LENGTH_SHORT).show()
                            }})
                        }
                    }
                }
                main.postDelayed(this,1000)
            }
        }
        dialog.setOnDismissListener{main.removeCallbacks(updater)}
        dialog.show();main.post(updater)
    }
}
