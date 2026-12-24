package vn.slisten.webfix

import android.content.Context
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import kotlin.math.hypot

/** Attach to the existing S-Dub button inside a full-size, inset-safe overlay. */
class FloatingControl(private val button: View) {
    private val prefs=button.context.getSharedPreferences("sdub_float", Context.MODE_PRIVATE)
    private val parent=button.parent as View
    private val margin=8*button.resources.displayMetrics.density
    private val slop=ViewConfiguration.get(button.context).scaledTouchSlop
    private val xRange get()=(parent.width-button.width-2*margin).coerceAtLeast(1f)
    private val yRange get()=(parent.height-button.height-2*margin).coerceAtLeast(1f)
    private val fade=Runnable { if(!button.isAccessibilityFocused) button.animate().alpha(.48f).setDuration(220).start() }
    private var x0=0f
    private var y0=0f
    private var downX=0f
    private var downY=0f
    private var dragging=false
    private val layout=View.OnLayoutChangeListener { _,_,_,_,_,_,_,_,_ -> restore() }
    private fun restore(){
        if(parent.width<=0 || button.width<=0) return
        button.x=margin+prefs.getFloat("x",1f).coerceIn(0f,1f)*xRange
        button.y=margin+prefs.getFloat("y",.68f).coerceIn(0f,1f)*yRange
    }
    private fun idle(){ button.removeCallbacks(fade);button.postDelayed(fade,3200) }
    init {
        parent.addOnLayoutChangeListener(layout)
        button.addOnLayoutChangeListener(layout)
        restore()
        idle()
        button.setOnTouchListener { v,e ->
            when(e.actionMasked){
                MotionEvent.ACTION_DOWN -> {
                    v.removeCallbacks(fade)
                    v.animate().cancel()
                    v.alpha=1f
                    x0=v.x; y0=v.y; downX=e.rawX; downY=e.rawY; dragging=false
                    v.parent.requestDisallowInterceptTouchEvent(true)
                    false
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx=e.rawX-downX
                    val dy=e.rawY-downY
                    if(!dragging && hypot(dx,dy)>slop){
                        dragging=true
                        v.cancelLongPress()
                        v.isPressed=false
                        val cancel=MotionEvent.obtain(e)
                        cancel.action=MotionEvent.ACTION_CANCEL
                        v.onTouchEvent(cancel)
                        cancel.recycle()
                    }
                    if(dragging){
                        v.x=(x0+dx).coerceIn(margin,margin+xRange)
                        v.y=(y0+dy).coerceIn(margin,margin+yRange)
                    }
                    dragging
                }
                MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL -> {
                    v.parent.requestDisallowInterceptTouchEvent(false)
                    if(dragging && e.actionMasked==MotionEvent.ACTION_UP)
                        prefs.edit().putFloat("x",(v.x-margin)/xRange).putFloat("y",(v.y-margin)/yRange).apply()
                    else if(dragging) restore()
                    idle()
                    dragging
                }
                else -> dragging
            }
        }
    }
    fun close(){
        parent.removeOnLayoutChangeListener(layout)
        button.removeOnLayoutChangeListener(layout)
        button.setOnTouchListener(null)
        button.removeCallbacks(fade)
        button.animate().cancel()
        button.alpha=1f
    }
}
