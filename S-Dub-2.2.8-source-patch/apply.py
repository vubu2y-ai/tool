from pathlib import Path
import hashlib,sys,re,shutil,os
root=Path(__file__).resolve().parent
d=Path(sys.argv[1])
def replace(path,old,new):
    text=path.read_text()
    assert text.count(old)==1,old
    path.write_text(text.replace(old,new))
y=d/'apktool.yml'
replace(y,'versionCode: 3','versionCode: 14')
replace(y,'versionName: 2.0.0','versionName: 2.2.8')
m=d/'AndroidManifest.xml'
is_test=os.environ.get("SDUB_TEST")=="1"
package="vn.slisten.sdub21.test223" if is_test else "vn.slisten.sdub21"
label="S-Dub 2.2.8 TEST" if is_test else "S-Dub 2.2"
replace(m,'package="vn.slisten.dubdemo"',f'package="{package}"')
replace(m,'android:label="S-Dub"',f'android:label="{label}"')
replace(m,'    <application','''    <queries>
        <intent>
            <action android:name="android.support.customtabs.action.CustomTabsService"/>
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW"/>
            <category android:name="android.intent.category.BROWSABLE"/>
            <data android:scheme="https"/>
        </intent>
    </queries>
    <application''')
replace(m,'        </activity>','''            <intent-filter>
                <action android:name="android.intent.action.SEND"/>
                <category android:name="android.intent.category.DEFAULT"/>
                <data android:mimeType="text/plain"/>
            </intent-filter>
        </activity>''')
sm=d/'smali/vn/slisten/dubdemo'
a=sm/'MainActivity.smali'
c=sm/'MainActivity$onCreate$5.smali'
cls='Lvn/slisten/dubdemo/MainActivity;'
hook='Lvn/slisten/webfix/Integration;'
for feed,flag in [('you',0),('subscriptions',1)]:
    replace(a,f'''    const-string v0, "https://m.youtube.com/feed/{feed}"

    invoke-static {{v1, v0, v9, v15, v9}}, {cls}->openPage$default({cls}Ljava/lang/String;Ljava/lang/String;ILjava/lang/Object;)V''',f'''    const/4 v0, 0x{flag}
    invoke-static {{v1, v0}}, {hook}->account(Landroid/app/Activity;Z)V''')
replace(a,'    new-instance v0, Lvn/slisten/dubdemo/Toolbox;',f'''    invoke-static {{v3}}, {hook}->button(Landroid/view/View;)V
    new-instance v0, Lvn/slisten/dubdemo/Toolbox;''')
replace(a,'''    const-string p0, "https://m.youtube.com"

    invoke-virtual {v2, p0}, Lvn/slisten/dubdemo/PlayerView;->loadUrl(Ljava/lang/String;)V''',f'''    invoke-virtual {{p0}}, Landroid/app/Activity;->getIntent()Landroid/content/Intent;
    move-result-object v1
    invoke-static {{p0, v1}}, {hook}->incoming(Landroid/app/Activity;Landroid/content/Intent;)Ljava/lang/String;
    move-result-object v0
    if-nez v0, :sdub_start
    const-string v0, "https://m.youtube.com"
    :sdub_start
    invoke-virtual {{v2, v0}}, Lvn/slisten/dubdemo/PlayerView;->loadUrl(Ljava/lang/String;)V''')
with a.open('a') as f:f.write(f'''
.method protected onNewIntent(Landroid/content/Intent;)V
    .locals 2
    invoke-super {{p0, p1}}, Landroid/app/Activity;->onNewIntent(Landroid/content/Intent;)V
    invoke-static {{p0, p1}}, {hook}->incoming(Landroid/app/Activity;Landroid/content/Intent;)Ljava/lang/String;
    move-result-object v0
    if-eqz v0, :incoming_done
    const-string v1, ""
    invoke-direct {{p0, v0, v1}}, {cls}->openPage(Ljava/lang/String;Ljava/lang/String;)V
    :incoming_done
    return-void
.end method
''')
method='.method public shouldOverrideUrlLoading(Landroid/webkit/WebView;Landroid/webkit/WebResourceRequest;)Z'
old=c.read_text().split(method)[1].split('.end method')[0]
replace(c,method+old,method+f'''
    .locals 1
    iget-object v0, p0, Lvn/slisten/dubdemo/MainActivity$onCreate$5;->this$0:{cls}
    invoke-static {{v0, p1, p2}}, {hook}->navigate(Landroid/app/Activity;Landroid/webkit/WebView;Landroid/webkit/WebResourceRequest;)Z
    move-result v0
    return v0
''')
old='    sget-object p0, Lvn/slisten/dubdemo/AdRules;->INSTANCE:Lvn/slisten/dubdemo/AdRules;'
replace(c,old,'''    invoke-interface {p2}, Landroid/webkit/WebResourceRequest;->getUrl()Landroid/net/Uri;
    move-result-object v0
    invoke-virtual {v0}, Landroid/net/Uri;->getHost()Ljava/lang/String;
    move-result-object v0
    const-string v1, "youtubei.googleapis.com"
    invoke-virtual {v1, v0}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z
    move-result v1
    if-nez v1, :sdub_paths
    if-eqz v0, :sdub_rules
    const-string v1, ".youtube.com"
    invoke-virtual {v0, v1}, Ljava/lang/String;->endsWith(Ljava/lang/String;)Z
    move-result v1
    if-eqz v1, :sdub_rules
    :sdub_paths
    invoke-interface {p2}, Landroid/webkit/WebResourceRequest;->getUrl()Landroid/net/Uri;
    move-result-object v0
    invoke-virtual {v0}, Landroid/net/Uri;->getPath()Ljava/lang/String;
    move-result-object v0
'''+''.join('''    const-string v1, "'''+x+'''"
    invoke-virtual {v1, v0}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z
    move-result v1
    if-nez v1, :cond_2
''' for x in ['/youtubei/v1/player/ad_playback','/youtubei/v1/ad','/youtubei/v1/get_video_ads','/youtubei/v1/reel/get_ad_break','/youtubei/v1/player/get_ads'])+'    :sdub_rules\n'+old)
for name in ['console.html','player.js']:
    shutil.copyfile(root/'assets'/name,d/'assets'/name)
replace(d/'assets'/'console.html','/* S-Dub layout — inlined at build time */',(root/'assets'/'layout.css').read_text())
shutil.copyfile(root/'out/classes.dex',d/'classes2.dex')

for name in ('page-hook.js','content.js','mobile.js'):
    shutil.copyfile(root/'assets'/'sdub'/name,d/'assets'/'sdub'/name)

# The shell has typed methods; there is no dynamic JavascriptInterface.
shell='Lvn/slisten/webfix/BrowserShell;'
tools='Lvn/slisten/dubdemo/Toolbox;'
dub='Lvn/slisten/dubbing/Dubbing;'
act='Landroid/app/Activity;'
obj='Lorg/json/JSONObject;'
string='Ljava/lang/String;'
wv='Landroid/webkit/WebView;'
view='Landroid/view/View;'
frame='Landroid/widget/FrameLayout;'
replace(a,'.implements Lvn/slisten/dubbing/PlayerAddon;', '.implements Lvn/slisten/dubbing/PlayerAddon;\n.implements Lvn/slisten/webfix/ShellHost;')
replace(a,'S-Dub 2.0.0\\n','S-Dub 2.2.8\\n')
replace(m,'android:configChanges=', 'android:windowSoftInputMode="adjustResize" android:configChanges=')
def after(p,marker,code):replace(p,marker,marker+'\n'+code)
def before(p,marker,code):replace(p,marker,code+'\n'+marker)
# Register after all views are constructed. v2 is the PlayerView, p1 the root.
after(a,f'    iput-object v0, p0, {cls}->tools:{tools}',f'''
    iget-object v3, p0, {cls}->fab:Landroid/widget/ImageButton;
    invoke-direct {{p0}}, {cls}->getOptions(){obj}
    move-result-object v4
    invoke-static {{p0, p1, v2, v3, v4}}, {shell}->attach({act}{frame}{wv}{view}{obj})V''')
before(a,'    .line 184\n    const-string v3, "value"',f'''    invoke-static {{v1,v0,v2}}, {shell}->act({act}{string}{obj})Z
    move-result v3
    if-eqz v3, :legacy_action
    return-void
    :legacy_action''')
before(a,f'    iget-boolean p0, p0, {cls}->focused:Z',f'    invoke-static {{p0,v0}}, {shell}->provide({act}{obj})V')
before(a,f'    iget-boolean v2, p0, {cls}->focused:Z',f'''    iget-boolean v2, p0, {cls}->focused:Z
    invoke-static {{p0,v1,v2}}, {shell}->configure({act}{obj}Z)V
    invoke-virtual {{p0}}, Landroid/app/Activity;->isInPictureInPictureMode()Z
    move-result v2
    const-string v3, "pip"
    invoke-virtual {{v1,v3,v2}}, {obj}->put(Ljava/lang/String;Z){obj}''')
for value in ['p1','v1']:
    after(a,f'    iput-object {value}, p0, {cls}->customView:{view}',f'    invoke-static {{p0,{value}}}, {shell}->custom({act}{view})V')
before(a,f'    iput-boolean p1, p0, {cls}->dubbingOn:Z',f'''    iget-boolean v0, p0, {cls}->dubbingOn:Z
    if-ne v0, p1, :dub_changed
    return-void
    :dub_changed
    invoke-static {{p0,p1}}, {shell}->status({act}Z)V''')
# Include keyboard inset on edge-to-edge Android windows.
after(a,'''    invoke-static {}, Landroid/view/WindowInsets$Type;->displayCutout()I

    move-result v1

    or-int/2addr v0, v1''','''    invoke-static {}, Landroid/view/WindowInsets$Type;->ime()I
    move-result v1
    or-int/2addr v0, v1''')
with a.open('a') as f:f.write(f'''
.method public final showSheet({string})V
    .locals 1
    iget-object v0, p0, {cls}->tools:{tools}
    invoke-virtual {{v0,p1}}, {tools}->show({string})V
    return-void
.end method

.method public final refreshSheet()V
    .locals 2
    iget-object v0, p0, {cls}->tools:{tools}
    const-string v1, ""
    invoke-virtual {{v0,v1}}, {tools}->render({string})V
    return-void
.end method

.method public final shellAction({string}{obj})V
    .locals 0
    invoke-direct {{p0,p1,p2}}, {cls}->act({string}{obj})V
    return-void
.end method

.method public final shellStudio({obj})V
    .locals 1
    iget-object v0, p0, {cls}->dub:{dub}
    if-eqz v0, :done
    invoke-virtual {{v0,p1}}, {dub}->studio({obj})V
    :done
    return-void
.end method

.method public final openSaved({string}{string})V
    .locals 0
    invoke-direct {{p0,p1,p2}}, {cls}->openPage({string}{string})V
    return-void
.end method
''')
after(sm/'Toolbox.smali',f'    invoke-virtual {{v0}}, {wv}->requestFocus()Z',f'    invoke-static {{v0,p1}}, {shell}->keyboard({wv}{string})V')
after(c,'.method public onPageStarted(Landroid/webkit/WebView;Ljava/lang/String;Landroid/graphics/Bitmap;)V\n    .locals 0',f'    invoke-static {{p1,p2}}, {shell}->start({wv}{string})V')
with c.open('a') as f:f.write(f'''
.method public doUpdateVisitedHistory({wv}{string}Z)V
    .locals 0
    invoke-static {{p1,p2}}, {shell}->location({wv}{string})V
    return-void
.end method

.method public onReceivedError({wv}Landroid/webkit/WebResourceRequest;Landroid/webkit/WebResourceError;)V
    .locals 0
    invoke-static {{p1,p2,p3}}, {shell}->failure({wv}Landroid/webkit/WebResourceRequest;Landroid/webkit/WebResourceError;)V
    return-void
.end method
''')
with (sm/'MainActivity$onCreate$4.smali').open('a') as f:f.write(f'''
.method public onProgressChanged({wv}I)V
    .locals 0
    invoke-static {{p1,p2}}, {shell}->progress({wv}I)V
    return-void
.end method
''')
before(sm.parent/'dubbing'/'Dubbing.smali','    const-string v5, "ended"',f'    invoke-static {{v1,p1,v2,v4}}, {shell}->position(Ljava/lang/Object;{string}{string}{obj})V')

# Replace the generic timestamp and label with the current player's clock.
service=sm/'PlaybackService.smali'
clock='Lvn/slisten/webfix/MediaClock;'
session='Landroid/media/session/MediaSession;'
body=service.read_text()
start=body.index('    new-instance v6, Landroid/media/session/PlaybackState$Builder;')
end=body.index('    .line 128',start)
# v8 (2) remains live for the notification's two compact actions.
replace(service,body[start:end],f'''    const/4 v8, 0x2
    sget-boolean v7, Lvn/slisten/dubdemo/PlaybackService;->playing:Z
    invoke-static {{v2,v7}}, {clock}->bind({session}Z)V

''')
replace(service,'    const-string v7, "S-Dub"',f'''    invoke-static {{}}, {clock}->title(){string}
    move-result-object v7''')
for register,signature in [('v2','setActive(Z)V'),('v1','release()V')]:
    args='v2, v0' if register=='v2' else 'v1'
    before(service,f'    invoke-virtual {{{args}}}, {session}->{signature}',f'    invoke-static {{{register}}}, {clock}->unbind({session})V')
with (sm/'PlaybackService$onCreate$2.smali').open('a') as f:f.write(f'''
.method public onSeekTo(J)V
    .locals 0
    invoke-static {{p1,p2}}, {clock}->seek(J)V
    return-void
.end method
''')
# Stop the second counter when the drawer is dismissed (including native back).
before(sm/'Toolbox.smali',f'''    invoke-virtual {{v0, v1}}, {wv}->setVisibility(I)V

    iget-object p0, p0, {tools}->panel:{wv}''',f'''    invoke-static {{v0}}, {shell}->stopCounter({wv})V''')

panel=sm.parent/'dubbing'/'Panel.smali'
voice='Lvn/slisten/webfix/VoiceSheet;'
pcls='Lvn/slisten/dubbing/Panel;'
replace(panel,'    const v3, 0x1030228',f'''    invoke-static {{v0}}, {voice}->style({act})I
    move-result v3''')
for i,(params,reg) in enumerate([('v3, v4, v2','v2'),('v2, v3, v4','v2'),('v8, v3, v4','v3'),('v2, v8, v0','v0')]):
    replace(panel,f'''    invoke-static {{{params}}}, Landroid/graphics/Color;->rgb(III)I

    move-result {reg}''',f'''    iget-object {reg}, v9, {pcls}->host:{act}
    const/4 v4, 0x{i}
    invoke-static {{{reg}, v4}}, {voice}->color({act}I)I
    move-result {reg}''')
replace(panel,'''    invoke-static {v2, p2, v1}, Landroid/graphics/Color;->rgb(III)I

    move-result p2''','    const p2, -0x29e8be')
after(panel,'    invoke-virtual {v0, v1}, Landroid/app/Dialog;->setContentView(Landroid/view/View;)V',f'''    iget-object v1, v9, {pcls}->column:Landroid/widget/LinearLayout;
    invoke-static {{v0,v1}}, {voice}->finish(Landroid/app/Dialog;Landroid/widget/LinearLayout;)V''')
replace(a,'    const p1, -0x652001',f'''    const/4 p1, 0x1
    invoke-static {{p0,p1}}, {voice}->color({act}I)I
    move-result p1''')
replace(a,'    const p1, -0xe4c6a9',f'''    const/4 p1, 0x2
    invoke-static {{p0,p1}}, {voice}->color({act}I)I
    move-result p1''')

# Separate PiP from ordinary fullscreen and obtain actual source geometry.
replace(a,'.method private final applyOptions()V\n    .locals 3','.method private final applyOptions()V\n    .locals 4')
text=a.read_text()
begin=text.index('    new-instance v2, Landroid/app/PictureInPictureParams$Builder;')
end=text.index('    move-result v0',text.index('->enterPictureInPictureMode(Landroid/app/PictureInPictureParams;)Z',begin))
replace(a,text[begin:end],f"""    iget-object v2, v1, {cls}->browser:Lvn/slisten/dubdemo/PlayerView;
    invoke-static {{v1,v2,v0}}, Lvn/slisten/webfix/MiniWindow;->enter({act}{wv}Landroid/util/Rational;)Z

""")

with a.open('a') as f:f.write(f"""
.method public final openRecovery({string}{string}Z)V
    .locals 0
    invoke-direct {{p0,p1,p2}}, {cls}->openPage({string}{string})V
    iput-boolean p3, p0, {cls}->restoreDub:Z
    return-void
.end method
""")

after(a,'.method public onMedia(ZZ)V\n    .locals 1',f'''    iget-object v0, p0, {cls}->browser:Lvn/slisten/dubdemo/PlayerView;
    invoke-static {{p0,v0,p1,p2}}, Lvn/slisten/webfix/MiniWindow;->playback({act}{wv}ZZ)V''')
replace(a,'    const-wide/high16 v4, 0x4004000000000000L    # 2.5','    const-wide/high16 v4, 0x4020000000000000L    # 8.0')

# Expose existing multi-speaker configuration with explicitly limited settings.
st=sm.parent/'dubbing'/'Settings.smali'
replace(st,'    const/16 v0, 0xb\n\n    .line 58','    const/16 v0, 0xe\n\n    .line 58')
before(st,'    .line 58\n    invoke-static {v0}, Lkotlin/collections/SetsKt;->setOf([Ljava/lang/Object;)Ljava/util/Set;','''    const/16 p1, 0xb
    const-string v1, "multiSpeaker"
    aput-object v1, v0, p1
    const/16 p1, 0xc
    const-string v1, "speakerSlotLimit"
    aput-object v1, v0, p1
    const/16 p1, 0xd
    const-string v1, "speakerVoices"
    aput-object v1, v0, p1''')
replace(st,'''    .line 56
    const-string p0, "multiSpeaker"

    invoke-virtual {v0, p0, v1}, Lorg/json/JSONObject;->put(Ljava/lang/String;Z)Lorg/json/JSONObject;
''','')
replace(panel,'.source "Panel.kt"','.source "Panel.kt"\n\n.implements Lvn/slisten/webfix/SpeakerSettingsHost;')
replace(panel,f'    invoke-static {{v0,v1}}, {voice}->finish(Landroid/app/Dialog;Landroid/widget/LinearLayout;)V',f'''    invoke-static {{v0,v1}}, {voice}->finish(Landroid/app/Dialog;Landroid/widget/LinearLayout;)V
    iget-object v2, v9, {pcls}->values:{obj}
    invoke-static {{v0,v1,v2,v9}}, Lvn/slisten/webfix/SpeakerSheet;->attach(Landroid/app/Dialog;Landroid/widget/LinearLayout;{obj}Lvn/slisten/webfix/SpeakerSettingsHost;)V''')
with panel.open('a') as f:f.write(f'''
.method public final speakerOption({string}Ljava/lang/Object;)V
    .locals 0
    invoke-direct {{p0,p1,p2}}, {pcls}->set({string}Ljava/lang/Object;)V
    return-void
.end method
''')

after(c,'.method public shouldInterceptRequest(Landroid/webkit/WebView;Landroid/webkit/WebResourceRequest;)Landroid/webkit/WebResourceResponse;\n    .locals 7',f'''    invoke-static {{p1}}, {shell}->allowNetworkFilter({wv})Z
    move-result v0
    if-nez v0, :sdub_allow_network
    const/4 v0, 0x0
    return-object v0
    :sdub_allow_network''')

before(a,f'    .line 37\n    iget-boolean p0, p0, {cls}->filter:Z',f'''    invoke-static {{p0,v3}}, {shell}->initialAdMode({act}{string}){string}
    move-result-object v3''')
