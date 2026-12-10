"""No runtime or build dependencies. Rebuild after editing src/event-data.json.

KU National Day site: also writes the module to js/map/event-map.mjs (the copy the Event Map
page loads; this tools/ folder is never served). src/strings.js holds the English and Arabic text."""
import json
from pathlib import Path
root=Path(__file__).resolve().parent
src=root/'src'
dist=root/'dist'
dist.mkdir(exist_ok=True)
bundle='const DEFAULT_DATA='+ (src/'event-data.json').read_text(encoding='utf-8')+';\nconst STYLES='+json.dumps((src/'styles.css').read_text(encoding='utf-8'))+';\n'
for fn in ['strings.js','icons.js','geometry.js','navigation.js','renderer.js','map.js']:
    bundle+='\n'+(src/fn).read_text(encoding='utf-8')
module=bundle+'\nexport {createNationalDayMap, DEFAULT_DATA as eventData};\n'
(dist/'map-component.mjs').write_text(module,encoding='utf-8',newline='\n')
site=root.parent.parent/'js'/'map'
site.mkdir(exist_ok=True)
(site/'event-map.mjs').write_text(module,encoding='utf-8',newline='\n')
html='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f4f5f7"><title>National Day event map · Kingdom University</title><style>html,body,#event-map{margin:0;width:100%;height:100%}body{min-height:360px}#event-map{min-height:360px}</style></head><body><main id="event-map"></main><script>\n(()=>{\n'''+bundle.replace('</script','<\\/script')+'''\nwindow.createNationalDayMap=createNationalDayMap;window.eventMap=createNationalDayMap(document.getElementById('event-map'));\n})();\n</script></body></html>'''
for name in ['index.html','ku-national-day-2026-map.html']:
    (dist/name).write_text(html,encoding='utf-8',newline='\n')
