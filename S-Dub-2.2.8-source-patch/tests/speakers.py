import subprocess,sys,zipfile,re, tempfile
from pathlib import Path
with zipfile.ZipFile(sys.argv[1]) as z:
    c=z.read('assets/sdub/content.js').decode()
    f=re.search(r'function confirmedSpeakerFor\(i\) \{.*?\n\}',c,re.S).group()
    scripts='\n'.join(z.read('assets/sdub/'+n+'.js').decode() for n in ['defaults','segments'])
    cases=r'''
const assert=(x,msg)=>{if(!x)throw Error(msg);};
let S={sentences:[]};
const input=[{text:'Hello',label:'A',startTime:0,endTime:1},{text:'Goodbye',label:'B',startTime:1,endTime:2},{text:'Unknown',startTime:2,endTime:3}];
S.sentences=detectSpeakers(input,vdubCreateSpeakerRegistry({limit:3}));
const a=confirmedSpeakerFor(0),b=confirmedSpeakerFor(1),unknown=confirmedSpeakerFor(2);
assert(a!==b && Number.isInteger(a) && Number.isInteger(b),'distinct labels');
assert(unknown===undefined,'unlabeled falls back');
const voice='edge:vi-VN-NamMinhNeural',other='edge:vi-VN-HoaiMyNeural';
const cfg=vdubNormalizeCfg({voice,multiSpeaker:true,speakerVoices:[voice,other],speakerSlotLimit:3});
assert(vdubVoiceForSpeaker(cfg,a)!==vdubVoiceForSpeaker(cfg,b),'two configured voices');
assert(vdubVoiceForSpeaker(cfg,unknown)===voice,'main voice fallback');
assert(vdubVoiceForSpeaker({...cfg,multiSpeaker:false},b)===voice,'one voice mode');
S.sentences=detectSpeakers([{text:'No name',startTime:0,endTime:1},{text:'Next',startTime:1,endTime:2,turnStart:true}],vdubCreateSpeakerRegistry());
assert(confirmedSpeakerFor(0)===undefined && confirmedSpeakerFor(1)===undefined,'no blind alternation');
console.log('6 speaker routing assertions passed');
'''
    with tempfile.TemporaryDirectory() as t:
        p=Path(t)/'speaker.js'; p.write_text(scripts+'\n'+f+'\n'+cases)
        subprocess.run(['node',str(p)],check=True)
