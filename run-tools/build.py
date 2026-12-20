from pathlib import Path
from urllib.parse import quote
import re
src=Path('exporter.js').read_text(encoding='utf-8-sig')
link='javascript:'+quote(src,safe="()!*-._~")
Path('Install.html').write_text("""<!doctype html><meta charset="utf-8"><title>IW • Illustration prompts</title>
<style>body{font:18px/1.6 system-ui;background:#132633;color:#ecf4fc;margin:10vh auto;max-width:640px;padding:20px}a,button{color:#143334;background:#93efd3;text-decoration:none;border-radius:8px;padding:12px 18px;font:bold 16px system-ui;border:0;cursor:pointer}li{margin-bottom:14px}small{color:#b9d5df}</style>
<small>INFINITE WORLDS &nbsp; / &nbsp; LOCAL EXPORT TOOL</small><h1>Illustration prompts</h1>
<p>Drag the green link to Chrome’s bookmarks bar (Ctrl+Shift+B).</p><br>
<a id="b" href='"""+link+"""' >IW Prompts</a> &nbsp; <button onclick="navigator.clipboard.writeText(document.querySelector('a').getAttribute('href')).then(()=>this.textContent='Copied')">Copy bookmark URL</button><br><br>
<ol><li>Open your game on infiniteworlds.app. Click the bookmark.</li>
<li>Try <b>Capture current</b> first. If the wrench doesn't open automatically, open it yourself and click Capture current again.</li>
<li>Or close the wrench, enter a total number of turns, and click <b>Capture backwards</b>. Keep the tab active. This uses Previous turn and leaves you on the oldest turn visited.</li>
<li>Choose <b>Save JSON</b> or <b>Save text</b> before closing or refreshing. Captures accumulate in this tab. Repeat captures of identical records are ignored.</li></ol>
<small>Reads the displayed image’s wrench fields. English UI. Batches require consecutively numbered image titles such as (8): Scene. Missing images can stop a batch. Only the selected image per turn is included. Open other variants yourself to capture them. No cost history, image files or hidden model instructions. No upload. Use one game per session.</small>""",encoding='utf8',newline='\n')
print(len(link))
