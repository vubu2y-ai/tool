import vn.slisten.webfix.YoutubeRules as R
fun main(){
    val host="https://m.youtube.com"
    val id="X1_B0-AB12z"
    var count=0
    fun expect(ok:Boolean) { count++; check(ok) { "Failed at case $count" } }
    listOf("/pagead/abc","/api/stats/ads?foo=1","/youtubei/v1/player/ad_break","/get_midroll_info").forEach {expect(R.block(host+it))}
    expect(R.block("https://googleads.g.doubleclick.net/pagead/a"))
    listOf("/api/timedtext?fmt=json3&pot=abc","/watch?v=$id&ad=1","/youtubei/v1/player","/youtubei/v1/next","/api/stats/adsfoo","/shorts/$id").forEach {expect(!R.block(host+it))}
    listOf("https://r1.googlevideo.com/videoplayback?ad=1","https://notdoubleclick.net/pagead","https://i.ytimg.com/vi/$id/default.jpg").forEach {expect(!R.block(it))}
    listOf("https://accounts.google.com/signin","$host/signin?next=1","https://www.youtube.com/login").forEach {expect(R.route(it)==R.Route.ACCOUNT)}
    listOf("http://m.youtube.com","https://m.youtube.com.evil.test","https://m.youtube.com@evil.test","https://evil.test@m.youtube.com","intent://watch","javascript:alert(0)","$host:444/watch","https://m.youtube.com\\@evil.test").forEach {expect(R.route(it)==R.Route.DENY)}
    expect(R.route("$host/watch?v=$id")==R.Route.PLAYER)
    val good="$host/watch?v=$id"
    expect(R.shared("Video https://youtu.be/$id?si=123")==good)
    expect(R.video("$good&next=https://example.com")==good)
    expect(R.video("$host/shorts/$id?feature=share")=="$host/shorts/$id")
    listOf("$good&v=$id","$host/watch?v=short","$host/watch?v=$id%2F","https://youtu.be.evil.test/$id","$host/redirect?q=$good","https://accounts.google.com/watch?v=$id").forEach{ expect(R.video(it)==null) }
    expect(R.bookmarkUrl(id,62,false)=="$good&t=62s")
    expect(R.bookmarkUrl(id,62,true)=="$host/shorts/$id")
    expect(R.bookmarkUrl(id,-1,false)==null)
    expect(R.bookmarkUrl("$id&a=b",20,false)==null)
    expect(R.bookmarkUrl(id,604801,true)==null)
    expect(R.fileExtension("https://example.org/a.MP4?dl=1")=="mp4")
    expect(R.fileExtension("https://example.org/a.webm")=="webm")
    expect(R.fileExtension("http://example.org/a.mp4")==null)
    expect(R.fileExtension("$host/watch?v=$id")==null)
    expect(R.fileExtension("https://example.org/x.exe")==null)
    println("Passed $count Kotlin cases")
}
