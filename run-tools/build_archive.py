from pathlib import Path
from urllib.parse import quote
def load(f):return Path(f).read_text(encoding='utf-8-sig')
s=load('exporter.js').split('const records=[]')[0]
s=s[:s.index('<b>IW')] + '''<b>IW · Run archive</b>
<p id="status">Start on the latest turn. Stay on this tab.</p>
<input type="number" value="100" min="1"> recent turns<br>
<label><input id="cost" type="checkbox" checked>Include credit details</label><br>
<label><input id="embed" type="checkbox" checked>Embed images if allowed</label><br>
<button id="go">Collect</button><button id="stop" disabled>Stop</button>
<p id="count">0 turns</p><button id="json" disabled>Save JSON</button><button id="txt" disabled>Save text</button>
<small>Includes spoilers and hidden trackers if enabled. Save before closing.</small></section>`;
''' + s[s.index('const $='):]
base=load('exporter.js')
s=s.replace('iw-illustration-kit','iw-run-archive')+'let busy=false,stop=false;\n'+base[base.index('const pause='):base.index('function add(row)')]+load('costs.js')+load('capture.js')+load('story.js')
Path('run-exporter.js').write_text(s,encoding='utf8',newline='\n')
link='javascript:'+quote(s,safe="()!*-._~")
page=load('Install.html').replace('Illustration prompts','Run archive').split("<a id=")[0]+f"""<a id="b" href='{link}'>IW Run Archive 2</a>"""+load('Install.html').split('</a>')[1].split('<ol>')[0]+'''<ol><li>Open the latest turn. Enable Storyteller mode if you want secrets and hidden trackers. Close any dialogs.</li><li>Click IW Run Archive 2. The count defaults to the entire run. Reduce it for recent turns only. Click Collect. Leave this tab active while it browses backwards and returns to the present.</li><li>Save JSON for analysis or text for reading. Save before closing or refreshing.</li></ol><small>Private local export. Story, visible choices, character, available trackers, secrets, debug evaluation, triggers and PawScript logs, selected image links and wrench prompts. Images are embedded in JSON where the host allows it. Otherwise links may expire. For offline reading, drop the downloaded JSON onto Make-Offline.cmd in this folder. It fetches images from IW storage and saves an illustrated HTML reader, CSV and self-contained -offline.json next to the original. Share only with people who should see hidden details. Historical unchosen actions are unavailable. Costs use the latest matching sequence in Credit Activity by world title and turn number. Check dates if you have multiple games or rerolls. No account balance or unrelated history exported. English interface only.</small>'''
Path('Run-Archive.html').write_text(page,encoding='utf8',newline='\n')
print(len(link))
