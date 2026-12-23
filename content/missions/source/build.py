import re,json,sys,glob,collections,tomllib
R='/home/user/deutsch-harness/'
plan={}; band=None; ch=0
for l in open('plan.txt',encoding='utf-8'):
    l=l.strip()
    if not l: continue
    m=re.fullmatch(r'([ABC][12]) (\S+)',l)
    if m: band,city=m.groups(); ch=0; continue
    name,ts=l.split(': ',1); ts=ts.split('; '); assert len(ts)==5,l
    for i,t in enumerate(ts): plan[f'{band}-{ch*5+i+1:03d}']=(t,name,ch+1)
    ch+=1
assert len(plan)==300 and len({v[0] for v in plan.values()})==300
src=open(R+'backend/seed_campaign.py').read()
J=re.findall(r'"([^"]+)"',src.split('FORBIDDEN_JARGON')[1].split('(\n',1)[1].split('\n)')[0])
JR=re.compile(r'\b('+'|'.join(map(re.escape,J))+r'|noun|verb|adjective|preposition|conjunction|infinitive|participle)s?\b',re.I)
RULES=set(tomllib.load(open(R+'context/grammar_rules.toml','rb'))['rules'])
errs=[]
def pair(s,w):
    p=s.split(' = ')
    if len(p)!=2 or not all(x.strip() for x in p): errs.append(f'{w}: bad pair: {s}'); return {'de':s,'en':''}
    return {'de':p[0].strip(),'en':p[1].strip()}
def F(s): return [x.strip() for x in s.split(' | ')]
def tt(s,w):
    f=F(s)
    if len(f)!=2: errs.append(f'{w}: title|text: {s[:60]}'); f=(f+[''])[:2]
    return {'title':f[0],'text_en':f[1]}
ms=[]
for fn in sorted(glob.glob('src/*.txt')):
    cur=None
    for n,l in enumerate(open(fn,encoding='utf-8'),1):
        l=l.rstrip('\n').strip()
        if not l: continue
        w=f'{fn}:{n}'
        try:
            if l.startswith('## '):
                i,de,scene,city,place=F(l[3:]); t,cn,c=plan[i]
                cur=dict(mission_id=i,cefr=i[:2],chapter=cn,chapter_index=c,title_en=t,title_de=de,city=city,place_en=place,scene=scene,goals=[],words=[],tricks=[],lukas_psychology=[],culture=[]); ms.append(cur); continue
            k,v=l[0],l[2:]; w=cur['mission_id']+' '+k
            if k=='N':
                a,g,t,p=F(v); cur['npc']=dict(name=a,gender=g,persona_en=p,tone={'du':'sweet_du','Sie':'strict_sie'}[t])
            elif k=='S': cur['story_en']=v
            elif k=='O': cur['opener']=pair(v,w)
            elif k=='G': a,b,c=F(v); cur['goals'].append(dict(goal_en=a,pass_if_en=b,example=pair(c,w)))
            elif k=='W': a,b,c,d=F(v); p=pair(b,w); cur['words'].append(dict(de=p['de'],en=p['en'],phonetic=c,emoji=a,sentence=pair(d,w)))
            elif k=='I': cur['picture_prompt_en']=v
            elif k in 'Pp': cur['lukas_psychology'].append(tt(v,w))
            elif k in 'Cc': cur['culture'].append(tt(v,w))
            elif k=='T': r,a,b,y,g,x=F(v); cur['tricks'].append(dict(rule_id=r,trigger=pair(a,w),snapped=pair(b,w),why_en=y,good=pair(g,w),bad=pair(x,w)))
            elif k=='V': cur['voicemail']=pair(v,w)
            elif k=='B': a,b,c,d=F(v); cur['blunder']=dict(wrong=pair(a,w),right=pair(b,w),reaction=pair(c,w),why_en=d)
            elif k=='Q': pass
            elif k=='A':
                a,b,c,d=F(v); g=cur['goals'][-1]; g.update(npc_ask=pair(a,w),npc_yes=pair(b,w),npc_push=pair(c,w),must_include=[[y.strip().lower() for y in x.split(',') if y.strip()] for x in d.split(';')])
                ex=g['example']['de'].lower()
                for grp in g['must_include']:
                    if not any(y in ex for y in grp): errs.append(f"{w}: example fails group {grp}: {ex}")
            elif k=='H': cur['viewers']=[pair(x,w) for x in F(v)]
            elif k=='X': cur['interruption']=pair(v,w)
            elif k=='L':
                a,q,o=F(v); o=[x.strip() for x in o.split(';')]; ci=[j for j,x in enumerate(o) if x.startswith('*')]
                if len(o)!=3 or len(ci)!=1: errs.append(w+' options')
                cur['listening']=dict(**pair(a,w),question_en=q,options=[x.lstrip('*') for x in o],correct_index=ci[0])
            elif k=='R':
                f=F(v); cl=f[1:]; ci=[j for j,x in enumerate(cl) if x.startswith('*')]
                if len(cl)!=3 or len(ci)!=1: errs.append(w+' clauses')
                cur['reading']=dict(title=pair(f[0],w),clauses=[pair(x.lstrip('*'),w) for x in cl],trap_index=ci[0])
            elif k=='Y': a,b,c=F(v); cur['writing']=dict(prompt_en=a,required_words=[x.strip() for x in b.split(',')],reference=pair(c,w))
            elif k=='E': a,b,c=F(v); cur['pattern']=dict(label_en=a,template=pair(b,w),options=[pair(x,w) for x in c.split('; ')])
            elif k=='K':
                a,b=F(v); ck=[pair(x,w) for x in b.split(' / ')]; de=' '.join(x['de'] for x in ck); de=re.sub(r' ([,.?!])',r'\1',de); cur['lego']=dict(en=a,chunks=ck,target=dict(de=de,en=a))
            else: errs.append(w+' unknown tag '+l[:40])
        except Exception as e: errs.append(f'{w}: {type(e).__name__} {e}: {l[:90]}')
KEYS='viewers npc story_en opener picture_prompt_en voicemail blunder interruption listening reading writing pattern lego'.split()
norm=lambda s:re.sub(r'[^a-zäöüß ]','',s.lower())
stem=lambda x:re.sub('[äöüß]',lambda m:{'ä':'a','ö':'o','ü':'u','ß':'ss'}[m[0]],x)
heads={}; ids=set(); seen={'psy':{},'cul':{},'sent':{},'de':{}}; lt=[]; warn=[]
def head(d): return re.sub(r'^(der|die|das|sich) ','',d.lower()).strip()
FORM=re.compile(r"(?<![.?!:…] )(?<!^)(?<![„\"] )\b(Sie|Ihnen|Ihre?[nmrs]?)\b"); DU=re.compile(r'\b(du|dich|dir|deine?[nmrs]?|euch|eure?[nmrs]?)\b',re.I)
for m in ms:
    i=m['mission_id']
    if i in ids: errs.append(i+' duplicated'); 
    ids.add(i)
    for k in KEYS:
        if k not in m: errs.append(f'{i} missing {k}')
    if any(k not in m for k in KEYS): continue
    if len(m['viewers'])!=4: errs.append(i+' viewers')
    if any('npc_ask' not in g for g in m['goals']): errs.append(i+' goal without A line'); continue
    for k,n in dict(goals=3,words=10,tricks=2,lukas_psychology=2,culture=2).items():
        if len(m[k])!=n: errs.append(f'{i} {k}={len(m[k])}')
    if len(m['pattern']['options'])!=3: errs.append(i+' pattern options')
    if m['pattern']['template']['de'].count('___')!=1 or m['pattern']['template']['en'].count('___')!=1: errs.append(i+' pattern blanks')
    for t in m['tricks']:
        if t['rule_id'] not in RULES: errs.append(f"{i} rule {t['rule_id']}")
    pic=norm(m['picture_prompt_en'])
    for wd in m['words']:
        h=head(wd['de'])
        if h in heads: errs.append(f'{i} repeated word {h} (also {heads[h]})')
        heads[h]=i
        toks=h.split(); s=stem(norm(wd['sentence']['de'])); core=stem(toks[-1])
        if core[:max(3,min(len(core)-2,5))] not in s and stem(toks[0])[:4] not in s: warn.append(f"{i} word '{h}' not in: {wd['sentence']['de']}")
        en=[x for x in norm(re.sub(r'\(.*?\)','',wd['en'])).split() if x not in('to','the','a','an','of','be','for','sth','sb')]
        if en and not any(x[:max(3,len(x)-2)] in pic for x in en): warn.append(f"{i} picture lacks '{wd['en']}'")
        sd=wd['sentence']['de']
        if sd in seen['sent']: errs.append(f'{i} repeated sentence {sd}')
        seen['sent'][sd]=i
    for k,b in(('lukas_psychology','psy'),('culture','cul')):
        for x in m[k]:
            if x['title'].lower() in seen[b]: errs.append(f"{i} repeated {k} title {x['title']} ({seen[b][x['title'].lower()]})")
            seen[b][x['title'].lower()]=i
    ref=norm(m['writing']['reference']['de'])
    for r in m['writing']['required_words']:
        if norm(r) not in ref.split() and norm(r) not in ref: errs.append(f'{i} required {r} not in reference')
    inform=m['npc']['tone']=='sweet_du'
    texts=[m['opener'],*[g['example'] for g in m['goals']],m['blunder']['right'],m['blunder']['reaction'],*[g[k] for g in m['goals'] for k in ('npc_ask','npc_yes','npc_push')],m['listening']]
    for x in texts:
        hit=(FORM if inform else DU).findall(x['de'])
        if hit: warn.append(f"{i} register? {x['de']}")
    def walk(o,p=''):
        if isinstance(o,dict):
            if 'de' in o and 'en' in o and 'bad' not in p and 'wrong' not in p and 'trigger' not in p: lt.append((i+p,o['de']))
            for k,v in o.items(): walk(v,p+'.'+k)
        elif isinstance(o,list):
            for v in o: walk(v,p)
        elif isinstance(o,str) and not p.endswith(('.de','rule_id')):
            h=JR.findall(o)
            if h: errs.append(f'{i}{p} jargon {h}: {o[:70]}')
    walk(m)
    if re.search(r'\bLess\b',''): pass
ms.sort(key=lambda m:(m['cefr'],m['mission_id']))
out=sys.argv[1] if len(sys.argv)>1 else 'out'
import os; os.makedirs(out,exist_ok=True)
for b in('A1','A2','B1','B2','C1','C2'):
    x=[m for m in ms if m['cefr']==b]
    if x: json.dump(x,open(f'{out}/{b}.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
open('heads.txt','w').write('\n'.join(f'{v}\t{k}' for k,v in heads.items()))
done=set(open('lt_done.txt',encoding='utf-8').read().split('\n')) if os.path.exists('lt_done.txt') else set()
open('lt.tsv','w',encoding='utf-8').write('\n'.join(f'{a}\t{b}' for a,b in lt if b not in done))
print(len(ms),'missions',len(heads),'words;',len(errs),'errors',len(warn),'warnings (new ones shown once)')
print('correct',collections.Counter(m['listening']['correct_index'] for m in ms if 'listening' in m),'trap',collections.Counter(m['reading']['trap_index'] for m in ms if 'reading' in m))
for e in errs: print('E',e)
ack=set(open('ack.txt',encoding='utf-8').read().split('\n')) if os.path.exists('ack.txt') else set()
for e in warn:
    if e not in ack: print('W',e)
open('ack.txt','a',encoding='utf-8').write('\n'.join(e for e in warn if e not in ack)+'\n')
