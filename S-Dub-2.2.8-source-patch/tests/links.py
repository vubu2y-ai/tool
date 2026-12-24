"""Checks cross-DEX method references in apktool output (not an Android runtime test)."""
import sys,re
from pathlib import Path
root=Path(sys.argv[1])
def source(name):
    for d in root.glob('smali*'):
        p=d/(name+'.smali')
        if p.exists():return p.read_text()
    raise FileNotFoundError(name)
def declared(name,signature):
    if name=='java/lang/Object':return False
    s=source(name)
    if re.search(r'^\.method [^\n]* '+re.escape(signature)+'$',s,re.M):return True
    parent=re.search(r'^\.super L(.*?);$',s,re.M)
    return parent and declared(parent[1],signature)
main=source('vn/slisten/dubdemo/MainActivity')
assert '.implements Lvn/slisten/webfix/ShellHost;' in main
refs=set()
for p in (root/'smali'/'vn/slisten').rglob('*.smali'):
    for name,sig in re.findall(r'invoke-static(?:/range)? .*?, L(vn/slisten/webfix/[^;]+);->(\S+)',p.read_text()):
        refs.add((name,sig))
for sig in re.findall(r'^\.method public abstract (\S+)',source('vn/slisten/webfix/ShellHost'),re.M):
    refs.add(('vn/slisten/dubdemo/MainActivity',sig))
for p in (root/'smali_classes2'/'vn/slisten').rglob('*.smali'):
    for name,sig in re.findall(r'invoke-\S+ .*?, L(kotlin/[^;]+);->(\S+)',p.read_text()):
        refs.add((name,sig))
for name,sig in sorted(refs):
    assert declared(name,sig),(name,sig)
print(len(refs),'cross-DEX method signatures found')
