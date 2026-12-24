package vn.slisten.webfix

import java.net.URI

object YoutubeRules {
    enum class Route { PLAYER, ACCOUNT, DENY }
    private val youtube = setOf("m.youtube.com","www.youtube.com","youtube.com")
    private val adHosts = listOf("doubleclick.net", "googlesyndication.com", "googleadservices.com",
        "adservice.google.com", "googleads.g.doubleclick.net", "googletagservices.com")
    private val adPaths = listOf("/pagead", "/ptracking/ads", "/api/stats/ads", "/api/stats/atr",
        "/get_midroll_info", "/youtubei/v1/player/ad_break", "/youtubei/v1/player/get_midroll_info",
        "/youtubei/v1/player/ad_playback", "/youtubei/v1/ad", "/youtubei/v1/ads")
    private fun parse(raw:String):URI? {
        if(raw.length>32768 || '\\' in raw || raw.any { it.code < 32 }) return null
        return runCatching { URI(raw) }.getOrNull()?.takeIf {
            it.scheme.equals("https", true) && it.rawUserInfo == null && it.host!=null &&
                it.port in setOf(-1,443) && it.rawAuthority.equals(it.host + if(it.port==443) ":443" else "",true)
        }
    }
    private fun String.at(prefix:String) = this==prefix || startsWith("$prefix/")
    fun block(raw:String):Boolean {
        val uri=parse(raw) ?: return false
        val host=uri.host.lowercase()
        if(adHosts.any {host==it || host.endsWith(".$it")}) return true
        if(host !in youtube && host!="youtubei.googleapis.com") return false
        val path=uri.normalize().path
        return adPaths.any {path.at(it)}
    }
    fun route(raw:String):Route {
        val uri=parse(raw) ?: return Route.DENY
        val host=uri.host.lowercase()
        val path=uri.normalize().path.lowercase()
        return when {
            host=="accounts.google.com" || host=="accounts.youtube.com" -> Route.ACCOUNT
            host !in youtube -> Route.DENY
            path.at("/signin") || path.at("/login") || path.at("/o/oauth2") -> Route.ACCOUNT
            else -> Route.PLAYER
        }
    }
    private val videoId=Regex("[a-zA-Z0-9_-]{11}")
    fun fileExtension(raw:String):String? {
        val u=parse(raw)?:return null
        if(u.host.lowercase() in youtube || u.host.equals("youtu.be",true))return null
        return u.rawPath.substringAfterLast('.',"").lowercase().takeIf{it=="mp4" || it=="webm"}
    }
    fun validId(id:String)=videoId.matches(id)
    fun bookmarkUrl(id:String,time:Int,short:Boolean):String? {
        if(!validId(id) || time !in 0..604800)return null
        return if(short)"https://m.youtube.com/shorts/$id" else "https://m.youtube.com/watch?v=$id&t=${time}s"
    }
    private val url=Regex("""https://[^\s<>"]+""", RegexOption.IGNORE_CASE)
    // Rebuild only a canonical video link, never forward redirect or account parameters.
    fun video(raw:String):String? {
        val uri=parse(raw) ?: return null
        val path=uri.rawPath
        val short=path.startsWith("/shorts/")
        val id=when {
            uri.host.equals("youtu.be",true) -> path.removePrefix("/").trimEnd('/')
            uri.host.lowercase() !in youtube -> return null
            path=="/watch" -> uri.rawQuery?.split('&')?.singleOrNull { it.startsWith("v=") }?.drop(2)
            short || path.startsWith("/live/") -> path.substringAfter('/',"").substringAfter('/',"").trimEnd('/')
            else -> null
        } ?: return null
        if(!videoId.matches(id)) return null
        return if(short) "https://m.youtube.com/shorts/$id" else "https://m.youtube.com/watch?v=$id"
    }
    fun shared(text:String):String? = url.findAll(text.take(8192)).mapNotNull { video(it.value) }.firstOrNull()
}
