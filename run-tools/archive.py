from pathlib import Path
import base64,json,html,csv,re,sys,mimetypes
src=Path(sys.argv[1])
kit=json.loads(src.read_text(encoding='utf-8-sig'))
out=src.with_suffix('.html')
if '--offline' in sys.argv[2:]:
 import urllib.request,concurrent.futures
 class NoRedirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,*args): return None
 def fetch(url):
  if not re.fullmatch(r'https://infinite-worlds-images(?:-\d+)?\.[a-z0-9-]+\.linodeobjects\.com/[a-zA-Z0-9_.-]+',url):
   raise ValueError('Unexpected image host or filename')
  opener=urllib.request.build_opener(NoRedirect())
  with opener.open(url,timeout=20) as response:
   b=response.read(20000001)
   if len(b)>20000000: raise ValueError('Image exceeds 20 MB')
   if b[:4]==b'RIFF' and b[8:12]==b'WEBP': mime='webp'
   elif b[:3]==bytes.fromhex('ffd8ff'): mime='jpeg'
   elif b[:8]==bytes.fromhex('89504e470d0a1a0a'): mime='png'
   elif b[4:12]==b'ftypavif': mime='avif'
   else: raise ValueError('Unexpected image format')
   return 'data:image/'+mime+';base64,'+base64.b64encode(b).decode()
 fields=[(t,'image','Turn '+str(t['turn'])) for t in kit['turns']]
 if kit.get('character'): fields.append((kit['character'],'portrait','Character'))
 failures=[]
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
  jobs={}
  for obj,key,label in fields:
   url=obj.get(key) or obj.get(key+'Url') or ''
   if url.startswith('data:image/'): continue
   if not url: failures.append(label+' has no image'); continue
   obj[key+'Url']=url
   if url not in jobs: jobs[url]=pool.submit(fetch,url)
  for obj,key,label in fields:
   job=jobs.get(obj.get(key+'Url'))
   if job:
    try: obj[key]=job.result()
    except Exception as e: failures.append(label+' image unavailable: '+str(e))
 if not failures:
  kit['warnings']=[w for w in kit.get('warnings',[]) if w!='Some hosts allowed links only.']
 kit.setdefault('warnings',[]).extend(failures)
 dest=src.with_name(src.stem+'-offline.json')
 dest.write_text(json.dumps(kit,ensure_ascii=False),encoding='utf8')
 print('Images embedded:',len(fields)-len(failures),'of',len(fields),*failures,sep=' ')
 print(dest)

esc=lambda x:html.escape(str(x))
def image(url):
 if not url:return ''
 if url.startswith('https://') or url.startswith('data:image/'):return '<img loading="lazy" referrerpolicy="no-referrer" src="'+esc(url)+'">'
 p=src.parent/url
 if src.parent.resolve() not in p.resolve().parents or not p.is_file():return ''
 return '<img loading="lazy" src="data:'+mimetypes.guess_type(p)[0]+';base64,'+base64.b64encode(p.read_bytes()).decode()+'">'
def section(title,body):
 return '<details><summary>'+esc(title)+'</summary><pre>'+esc(body)+'</pre></details>' if body else ''
costs={c['turn']:c for c in kit['costs']}
rows=[]
h=['''<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>IW run archive</title>
<style>body{max-width:880px;margin:3em auto;padding:0 5%;background:#faf6ee;color:#292624;font:19px/1.6 Georgia}img{max-width:48%;float:right;margin:0 0 1em 1em;border-radius:8px}h2,details,hr{clear:both}pre,article{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}summary,nav,aside{font:16px/1.6 system-ui;color:#08645e;cursor:pointer}details{margin:10px 0;background:#eee7db;padding:9px 15px;border-radius:6px}h2{padding-top:1.4em}a{color:#08645e;margin-right:.6em}blockquote{font-style:italic;border-left:3px solid #ae8851;padding-left:1em}pre{font:16px/1.5 system-ui}@media(max-width:600px){img{float:none;max-width:100%;margin:0}}@media print{details{break-inside:avoid}h2{break-before:page}}</style>''']
h.append('<h1>'+esc(kit['title'])+'</h1><nav>'+''.join(f'<a href="#t{t["turn"]}">{t["turn"]}</a>' for t in kit['turns'])+'</nav>')
h.append('<article>'+esc('\n'.join(kit.get('warnings',[])))+'</article>')
h.append('<p>'+esc(kit.get('background',''))+'</p>')
if kit.get('character'):h.append(image(kit['character'].get('portrait'))+'<article>'+esc(kit['character']['details'])+'</article>')
for t in kit['turns']:
 n=t['turn'];c=costs.get(n,{});p=t.get('prompt',{})
 h.append(f'<h2 id="t{n}">'+esc(p.get('subject') or 'Turn '+str(n))+'</h2>')
 h.append('<aside>'+esc(c.get('date',''))+' · '+esc(c.get('model',''))+' · '+esc(c.get('total','?'))+' credits</aside>')
 h.append('<blockquote>'+esc(t['action'])+'</blockquote>'+image(t.get('image'))+'<article>'+esc(t['story'])+'</article>')
 for label,value in [('Suggested actions','\n'.join(t['options'])),('Illustration prompt','\n\n'.join(str(v) for k,v in p.items() if k!='turn' and v)),('Secret Info',t.get('secretInfo')),('Turn cost',c.get('raw'))]:
  h.append(section(label,value))
 for k,v in t.get('debug',{}).items():
  h.append(section({'evaluation':'Evaluation','triggers':'Triggers','pawScript':'PawScript','activeInstructions':'Active instruction names'}.get(k,k),v))
 h.append(section('Image details',t.get('imageDetails')))
 for k in ('trackers','hiddenTrackers'):
  h.append(section('Hidden trackers' if k=='hiddenTrackers' else 'Trackers','\n'.join(z['current']+(' (previous: '+(z.get('previousDisplay') or ', '.join(z['previous']))+')' if z.get('previousDisplay') or z['previous'] else '') for z in t.get(k,[]))))
 r=dict(turn=n,model=c.get('model'),date=c.get('date'),credits=c.get('total'),free=c.get('free'),prompt_words=len(p.get('appearance','').split()),story_words=len(t['story'].split()))
 for cat in ('Inputs','Outputs','Images'):
  for k,v in c.get(cat,{}).items():r[cat+' '+k]=v
 rows.append(r)
out.write_text('\n'.join(h),encoding='utf8')
with src.with_suffix('.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.DictWriter(f,list(dict.fromkeys(k for r in rows for k in r)));w.writeheader();w.writerows(rows)
