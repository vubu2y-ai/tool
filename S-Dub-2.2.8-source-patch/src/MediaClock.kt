package vn.slisten.webfix

import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.SystemClock
import org.json.JSONObject
import java.lang.ref.WeakReference

// All callbacks run on the main looper. Only the current, public playback
// information is kept in memory; no content URL or caption enters metadata.
object MediaClock {
    private var owner=WeakReference<ShellHost>(null)
    private var bound=WeakReference<MediaSession>(null)
    private var id=""
    private var label=""
    private var length=0L
    private var anchor=0L
    private var stamp=0L
    private var speed=0f
    private var published=""
    private var active=false

    @JvmStatic fun title():String=label.ifBlank{"S-Dub"}
    @JvmStatic fun bind(session:MediaSession,playing:Boolean){
        if(bound.get()!==session){bound=WeakReference(session);published=""}
        active=playing
        publish(session)
    }
    @JvmStatic fun unbind(session:MediaSession){
        if(bound.get()===session){bound.clear();published=""}
    }
    fun reset(host:ShellHost){
        owner=WeakReference(host)
        label="";id="";length=0;anchor=0;speed=0f;stamp=SystemClock.elapsedRealtime()
        active=false;bound.get()?.let{publish(it)}
    }
    fun receive(host:ShellHost,video:String,title:String,data:JSONObject){
        if(owner.get()!==host || !data.has("pos"))return
        if(video.isEmpty()){reset(host);return}
        if(!YoutubeRules.validId(video))return
        id=video
        label=title.take(170).trim()
        length=data.optLong("duration").coerceIn(0,604800000)
        anchor=data.optLong("pos").coerceIn(0,length)
        speed=data.optDouble("velocity",0.0).takeIf{it.isFinite() && it in 0.0..8.0}?.toFloat()?:0f
        stamp=SystemClock.elapsedRealtime()
        bound.get()?.let{publish(it)}
    }
    private fun publish(session:MediaSession){
        val key="$id|$length|$label"
        if(key!=published){
            val info=MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE,title())
                .putString(MediaMetadata.METADATA_KEY_ARTIST,"S-Dub")
            if(length>0)info.putLong(MediaMetadata.METADATA_KEY_DURATION,length)
            session.setMetadata(info.build())
            published=key
        }
        val flags=PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_STOP
        val state=if(active)PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
        session.setPlaybackState(PlaybackState.Builder()
            .setActions(if(length>0)flags or PlaybackState.ACTION_SEEK_TO else flags)
            .setState(state,if(length>0)anchor else PlaybackState.PLAYBACK_POSITION_UNKNOWN,if(active)speed else 0f,stamp)
            .build())
    }
    @JvmStatic fun seek(position:Long){
        if(length>0 && id.isNotBlank() && position in 0L..length){
            owner.get()?.shellStudio(JSONObject().put("seekMs",position).put("forId",id))
        }
    }
    fun snapshot(o:JSONObject){
        if(id.isBlank() || id!=o.optString("id") || length==0L)return
        val elapsed=SystemClock.elapsedRealtime()-stamp
        o.put("position",(anchor+(elapsed*speed).toLong()).coerceIn(0,length))
            .put("duration",length).put("velocity",speed.toDouble())
    }
}
