// Mount inside an isolated shadow root. Supply your edited dataset as config.data.
function createNationalDayMap(host,config={}) {
  if(!(host instanceof Element))throw new TypeError('A mount element is required');
  let data=config.data||DEFAULT_DATA;
  // Language (KU site addition): config.locale 'ar' = Arabic text, right-to-left panels
  const lang=config.locale==='ar'?'ar':'en',T=STRINGS[lang],F=FORMAT[lang];
  const nameOf=d=>(lang==='ar'&&typeof d.nameAr==='string'&&d.nameAr.trim())?d.nameAr:d.name;
  const catName=k=>nameOf(data.categories[k]);
  function prepare(d){
    if(!d?.destinations?.length||!d?.site||!d.categories||!d.theme)throw Error('Incomplete event dataset');
    const ids=new Set();
    for(const v of d.destinations){
      if(ids.has(v.id)||!d.categories[v.category]||!v.name||(v.nameAr!==undefined&&typeof v.nameAr!=='string')||![v.position.x,v.position.z,v.dimensions.width,v.dimensions.depth,v.dimensions.height,v.rotation].every(Number.isFinite))throw Error('Invalid destination '+v.id);
      ids.add(v.id);
    }
    return buildNavigation(d);
  }
  let nav=prepare(data);
  const holder=document.createElement('div');holder.style.cssText='display:block;height:100%;width:100%;position:relative;min-height:0';host.append(holder);
  const shadow=holder.attachShadow({mode:'open'});
  const $=s=>shadow.querySelector(s), $$=s=>[...shadow.querySelectorAll(s)];
  const markup=(action,name,symbol)=>'<button type="button" class="tool" data-action="'+action+'" aria-label="'+name+'" title="'+name+'">'+icon(symbol)+'</button>';
  shadow.innerHTML='<style>'+STYLES+'</style>'+ `
  <section class="ku" dir="${lang==='ar'?'rtl':'ltr'}" lang="${lang}" aria-label="${T.region}">
    <div class="bar"><div class="identity"><div class="brand">${icon('map',26)}</div><div><p class="venue">${T.venue}</p><h1>${T.title}</h1></div></div>
    <div class="actions"><label class="searchwrap">${icon('search')}<input type="text" aria-label="${T.find}" aria-controls="ku-results" placeholder="${T.find}" autocomplete="off" spellcheck="false"><button type="button" class="clear" data-action="clear-search" aria-label="${T.clearSearch}" hidden>${icon('close',15)}</button></label>
    <button class="plain" data-action="directory" aria-expanded="false" aria-controls="ku-results">${icon('list')} ${T.directory}</button></div></div>
    <div class="stagewrap"><div class="viewport" tabindex="0" role="region" aria-label="${T.model}"><svg class="overlay" aria-hidden="true"></svg><div class="names" aria-hidden="true"></div></div>
    <div class="segment" role="group" aria-label="${T.mapView}"><button data-action="3d">${icon('cube',16)} ${T.view3d}</button><button data-action="plan">${icon('plan',16)} ${T.plan}</button></div>
    <button type="button" class="names-toggle" data-action="names" aria-pressed="false">${icon('pin',16)} ${T.allNames}</button>
    <div class="context"><div class="scale"><span>${F.metres(10)}</span><i></i></div><span class="hint">${icon('hand',14)} ${T.drag} <b>·</b> ${T.scroll}</span></div>
    <div class="controls"><div class="group">${markup('turn',T.rotate,'turn')}${markup('reset',T.reset,'reset')}${markup('full',T.full,'full')}</div><div class="group">${markup('minus',T.zoomOut,'minus')}${markup('plus',T.zoomIn,'plus')}</div></div>
    <aside class="drawer" id="ku-results" aria-label="${T.dirList}" hidden><header><h2>${T.directory}</h2><button class="dismiss" data-action="close-directory" aria-label="${T.closeDir}">${icon('close')}</button></header><div class="results"></div></aside>
    <aside class="mapcard" aria-label="${T.details}" hidden></aside></div>
    <div class="legend"><div class="legend-heading"><strong>${T.legend}</strong><button class="legend-toggle" data-action="legend" aria-expanded="false">${icon('layers',17)} ${T.legend} ${icon('chevron',15)}</button><span class="count"></span></div><div class="legend-items" role="group" aria-label="${T.filterBy}"></div></div>
    <div class="sr" role="status" aria-live="polite"></div></section>`;
  const ui=$('.ku'),view=$('.viewport'),card=$('.mapcard'),drawer=$('.drawer'),input=$('input'),overlay=$('.overlay'),names=$('.names'),status=$('.sr');
  const ac=new AbortController(),on=(el,type,fn,opts={})=>el.addEventListener(type,fn,{...opts,signal:ac.signal});
  let current=null,hover=null,category=null,isPlan=false,allNames=false,lookup,mode='',route=null,start=null,routeMessage='',dead=false,raf=0,hoverFrame=0,animation=null,pr=null,W=1,H=1;
  const renderer=createRenderer(view,data,!!config.force2D);
  const reduced=config.reducedMotion?{matches:true}:window.matchMedia('(prefers-reduced-motion: reduce)');
  const labelNodes=new Map(), pointers=new Map();let dragging=false,lastTouch=null,clickAt=null;
  function theme(){for(const [k,v] of Object.entries(data.theme))ui.style.setProperty('--'+k,v);}
  function updateLookup(){lookup=new Map(data.destinations.map(d=>[d.id,d]));}
  function overview(){
    const s=data.site, length=s.length;
    return {x:length/2,z:(s.upperWidth+s.roadWidth+s.lowerWidth)/2-4,yaw:isPlan?0:-.135,elev:isPlan?Math.PI/2:.84,span:length*1.16};
  }
  isPlan=!renderer.is3D;let cam=overview();theme();updateLookup();
  const find=id=>lookup.get(id);
  function color(d){return data.theme[d.colorOverride]||d.colorOverride||data.categories[d.category].color;}
  function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
  function swatch(c){const n=el('span','dot');n.style.backgroundColor=c;return n;}
  function svg(tag,attrs){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);overlay.append(n);return n;}
  function makeButton(text,action,cls){const b=el('button',cls,text);b.type='button';b.dataset.action=action;return b;}
  function announce(s){status.textContent=s;}
  function invalidate(){if(!dead&&!raf)raf=requestAnimationFrame(frame);}
  function target(next,instant=false){
    const n={...cam,...next};n.span=bound(n.span,8,data.site.length*1.32);n.x=bound(n.x,0,data.site.length);n.z=bound(n.z,-2,data.site.upperWidth+data.site.roadWidth+data.site.lowerWidth+2);
    if(instant||reduced.matches){animation=null;cam=n;}else{animation={from:{...cam},to:n,time:performance.now()};}
    invalidate();
  }
  function frame(time){
    raf=0;if(dead)return;
    if(animation){const k=bound((time-animation.time)/340,0,1),f=1-(1-k)**3;for(const key of Object.keys(cam))cam[key]=animation.from[key]+(animation.to[key]-animation.from[key])*f;if(k>=1)animation=null;}
    W=view.clientWidth;H=view.clientHeight;if(W<1||H<1)return;
    pr=renderer.draw(cam,W,H);drawOverlay();
    const metres=[1,2,5,10,20,50].filter(n=>n*pr.scale<=70).pop()||1;
    $('.scale i').style.width=(metres*pr.scale)+'px';$('.scale span').textContent=F.metres(metres);
    if(animation)invalidate();
  }
  function drawOverlay(){
    overlay.replaceChildren();for(const n of labelNodes.values())n.hidden=true;
    if(route){
      const pts=route.path.map(p=>pr.project(p.x,.27,p.z)),points=pts.map(p=>p.slice(0,2).join(',')).join(' ');
      for(const [stroke,width] of [[data.theme.surface,7],[data.theme.route,4]])svg('polyline',{points,fill:'none',stroke,'stroke-width':width,'stroke-linecap':'round','stroke-linejoin':'round'});
      for(const [i,p] of [pts[0],pts.at(-1)].entries())svg(i?'rect':'circle',i?{x:p[0]-5,y:p[1]-5,width:10,height:10,rx:2,fill:data.theme.route,stroke:data.theme.surface,'stroke-width':2}:{cx:p[0],cy:p[1],r:5,fill:data.theme.surface,stroke:data.theme.route,'stroke-width':3});
    }
    const units=renderer.scene.units;
    for(const id of [hover,current]){
      const u=units.find(o=>o.id===id);if(!u)continue;
      const points=u.polygon.map(([x,z])=>pr.project(x,u.h,z).slice(0,2).join(',')).join(' ');
      svg('polygon',{points,fill:'none',stroke:data.theme.surface,'stroke-width':4,'stroke-linejoin':'round'});
      svg('polygon',{points,fill:'none',stroke:data.theme.text,'stroke-width':1.7,'stroke-linejoin':'round'});
    }
    const priority=u=>u.id===current?0:u.id===hover?1:u.d.category==='stage'?2:u.d.category==='museum'?3:u.d.category==='experience'?4:u.d.row==='central'||u.d.category==='it'?5:6;
    const ordered=units.slice().sort((a,b)=>priority(a)-priority(b)),taken=[];
    if(data.entrance){
      const gate=data.entrance;
      const [tx,ty]=pr.project(gate.x,.24,3.65);
      const [sx,sy]=pr.project(gate.x,.24,-1.3);
      const angle=Math.atan2(ty-sy,tx-sx),dx=Math.cos(angle),dy=Math.sin(angle);
      const len=bound(Math.hypot(tx-sx,ty-sy),20,58);
      const ax=tx-dx*len,ay=ty-dy*len;
      if(tx>=0&&tx<=W&&ty>=0&&ty<=H){
        const path='M '+ax+' '+ay+' L '+tx+' '+ty+' m '+(-8*dx-5*dy)+' '+(-8*dy+5*dx)+' L '+tx+' '+ty+' l '+(-8*dx+5*dy)+' '+(-8*dy-5*dx);
        for(const [stroke,width] of [[data.theme.surface,6],[data.theme.accent,3.2]])svg('path',{d:path,fill:'none',stroke,'stroke-width':width,'stroke-linecap':'round','stroke-linejoin':'round'});
        let label=labelNodes.get('gate');
        if(!label){label=el('div','label',nameOf(gate));names.append(label);labelNodes.set('gate',label);}
        label.hidden=false;
        const w=label.offsetWidth,h=label.offsetHeight;
        const x=bound(ax-w/2,3,W-w-3),y=bound(ay+(dy>=0?-h-3:3),3,H-h-3);
        label.style.transform='translate('+x+'px,'+y+'px)';taken.push({x,y,w,h});
      }
    }
    for(const u of ordered){
      const d=u.d,important=priority(u)<6,active=d.id===current||d.id===hover;
      // Show all names (button): every location gets a label at any zoom (category filter still applies)
      if(!active&&((category&&d.category!==category)||(!important&&pr.scale<15&&!category&&!allNames)))continue;
      const [px,py]=pr.project(u.x,u.h,u.z);
      if(px<0||px>W||py<0||py>H)continue;
      let n=labelNodes.get(u.id);
      if(!n){n=el('div','label');n.append(swatch(color(d)),document.createTextNode(nameOf(d)));names.append(n);labelNodes.set(u.id,n);}
      n.hidden=false;n.classList.toggle('selected',active);
      const w=n.offsetWidth,h=n.offsetHeight, lower=d.row==='lower';
      const spots=allNames&&!active?(lower?[[0,22],[0,40],[0,58],[0,76],[0,94],[0,-28],[0,-46]]:[[0,-26],[0,-44],[0,-62],[0,-80],[0,-98],[0,24],[0,42]]):lower?[[0,25],[0,48],[0,-35]]:d.category==='graffiti'?[[0,-52],[0,36],[0,-28]]:d.category==='museum'?[[0,31],[0,-36],[18,52]]:d.category==='it'?[[0,30],[0,-33],[0,52],[0,-54],[-46,30],[46,30]]:[[0,-33],[0,-54],[0,30]];
      let chosen=null;
      for(const [dx,dy] of spots){
        const x=bound(px-w/2+dx,4,Math.max(4,W-w-4)),y=bound(py+dy-h/2,4,Math.max(4,H-h-4));
        if(!taken.some(r=>x<r.x+r.w+5&&x+w+5>r.x&&y<r.y+r.h+4&&y+h+4>r.y)){chosen={x,y,w,h};break;}
      }
      if(!chosen){if(!allNames){n.hidden=true;continue;}const [dx,dy]=spots[0];chosen={x:bound(px-w/2+dx,4,Math.max(4,W-w-4)),y:bound(py+dy-h/2,4,Math.max(4,H-h-4)),w,h};}
      taken.push(chosen);
      const {x,y}=chosen;n.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
      const lx=bound(px,x+4,x+w-4),ly=y>py?y:y+h;
      svg('line',{x1:px,y1:py,x2:lx,y2:ly,stroke:data.theme.muted,'stroke-width':.85});svg('circle',{cx:px,cy:py,r:1.65,fill:data.theme.text});
    }
  }
  function syncViews(){
    $('[data-action="3d"]').disabled=!renderer.is3D;
    $('[data-action="3d"]').setAttribute('aria-pressed',String(!isPlan));$('[data-action="plan"]').setAttribute('aria-pressed',String(isPlan));
    $('[data-action="full"]').hidden=!ui.requestFullscreen;
  }
  function setView(plan){isPlan=plan||!renderer.is3D;target({elev:isPlan?Math.PI/2:.84,yaw:isPlan?0:-.135});syncViews();}
  function reset(){isPlan=!renderer.is3D;target(overview());syncViews();}
  function legend(){
    const box=$('.legend-items');box.replaceChildren();
    for(const [k,label] of [[null,T.all],...Object.keys(data.categories).map(k=>[k,catName(k)])]){
      const b=el('button','chip');b.type='button';b.dataset.filter=k||'';b.setAttribute('aria-pressed',String(category===k));
      if(k)b.append(swatch(data.categories[k].color));else b.innerHTML=icon('layers',14);
      b.append(document.createTextNode(label));box.append(b);
    }
    const n=data.destinations.filter(d=>!category||d.category===category).length;
    $('.count').textContent=F.places(n);
  }
  function filter(k){
    if(k&&!data.categories[k])return false;category=k||null;hover=null;
    if(current&&category&&find(current).category!==category)closeCard();
    renderer.setFilter(category);legend();if(!drawer.hidden)results();invalidate();return true;
  }
  function hideDir(){drawer.hidden=true;$('[data-action="directory"]').setAttribute('aria-expanded','false');}
  function results(){
    const q=input.value.trim().toLocaleLowerCase(),box=$('.results');box.replaceChildren();
    const rows=data.destinations.filter(d=>(!category||d.category===category)&&[d.name,d.nameAr,data.categories[d.category].name,data.categories[d.category].nameAr,d.id].some(v=>typeof v==='string'&&v.toLocaleLowerCase().includes(q)));
    drawer.querySelector('h2').textContent=q?T.results:T.directory;
    for(const d of rows){const b=el('button','result');b.type='button';b.dataset.id=d.id;b.append(swatch(color(d)));const copy=el('span','copy');copy.append(el('strong',null,nameOf(d)),el('small',null,catName(d.category)));b.append(copy,el('span','id',d.id));box.append(b);}
    if(!rows.length)box.append(el('div','empty',category?T.noMatchCat:T.noMatch));
    $('.clear').hidden=!input.value;announce(F.found(rows.length));
  }
  function openDir(){drawer.hidden=false;$('[data-action="directory"]').setAttribute('aria-expanded','true');results();}
  function clearRoute(){route=null;start=null;mode='';routeMessage='';if(current)showCard();invalidate();}
  function closeCard(){current=null;hover=null;route=null;start=null;mode='';routeMessage='';card.hidden=true;ui.classList.remove('has-card');invalidate();}
  function select(id,focus=true){
    const d=find(id);if(!d)return false;
    if(category&&category!==d.category)filter(null);
    hideDir();input.value='';$('.clear').hidden=true;current=id;hover=null;route=null;start=null;mode='';routeMessage='';
    showCard();if(focus)target({x:d.position.x,z:d.position.z,span:Math.min(cam.span,W<620?30:52)});
    announce(nameOf(d)+(lang==='ar'?'، ':', ')+catName(d.category));return true;
  }
  function fitRoute(){
    const xs=route.path.map(p=>p.x),zs=route.path.map(p=>p.z),lo=Math.min(...xs),hi=Math.max(...xs),near=Math.min(...zs),far=Math.max(...zs);
    target({x:(lo+hi)/2,z:(near+far)/2,span:Math.max(26,(hi-lo)*1.18+8,(far-near)*1.5+8),yaw:isPlan?0:-.135});
  }
  function chooseStart(origin){
    if(origin===current){routeMessage=T.differentStart;showCard();return;}
    route=nav.route(origin,current);
    if(!route){routeMessage=T.noPath;mode='choose';showCard();return;}
    start=origin;mode='route';routeMessage='';hideDir();input.value='';$('.clear').hidden=true;showCard();fitRoute();announce(F.ready(Math.round(route.distance)));
  }
  function choose(id){if(mode==='choose'||mode==='pick')chooseStart(id);else select(id);}
  function showCard(){
    const d=find(current);if(!d)return;
    card.replaceChildren();card.hidden=false;ui.classList.add('has-card');
    const head=el('header'),lead=el('div'),eyeline=el('span','eyeline',d.id+'  ·  '+({upper:T.upper,lower:T.lower,central:T.central}[d.row]));
    const tag=el('div','tag');tag.append(swatch(color(d)),document.createTextNode(catName(d.category)));lead.append(eyeline,el('h2',null,nameOf(d)),tag);
    const close=makeButton('','close-card','dismiss');close.setAttribute('aria-label',T.closeCard);close.innerHTML=icon('close');head.append(lead,close);card.append(head);
    const body=el('div','cardbody');card.append(body);
    if(!mode){
      if(d.logo){
        try{const url=new URL(d.logo,document.baseURI);if(['https:','http:'].includes(url.protocol)){
          const logo=el('img','vendor-logo');logo.src=url.href;logo.alt=F.logo(nameOf(d));logo.loading='lazy';body.append(logo);
        }}catch{}
      }
      if(d.description)body.append(el('p',null,d.description));
      for(const [key,title] of [['menu',T.menu],['prices',T.prices],['phone',T.phone],['hours',T.hours],['schedule',T.schedule]]){
        if(typeof d[key]==='string'&&d[key].trim()){const line=el('p');line.append(el('strong',null,title+' '),document.createTextNode(d[key]));body.append(line);}
      }
      for(const key of ['website','instagram'])if(d[key]){try{const url=new URL(d[key]);if(['http:','https:'].includes(url.protocol)){const link=el('a',null,key==='website'?T.website:T.instagram);link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';body.append(link);}}catch{}}
      const b=makeButton('','directions','primary');b.innerHTML=icon('route');b.append(' '+T.directions);body.append(b);
    }else if(mode==='route'&&route){
      const line=el('div','route-summary');line.innerHTML=icon('route');line.append(el('strong',null,F.approx(Math.round(route.distance))));body.append(line,el('p',null,T.from+(typeof start==='string'?nameOf(find(start)):T.selectedPoint)),el('p','route-note',T.routeNote),makeButton(T.clearRoute,'clear-route','plain'));
    }else{
      const form=el('div','routeform'),label=el('label',null,T.start),sel=el('select');sel.setAttribute('aria-label',T.start);
      sel.append(new Option(T.chooseLoc,''));
      for(const v of data.destinations)if(v.id!==d.id)sel.append(new Option(nameOf(v),v.id));
      label.append(sel);form.append(label);body.append(form);
      if(mode==='pick')body.append(el('p','route-note',T.pickNote));
      else body.append(makeButton(T.chooseOnMap,'pick-start','textbtn'));
      if(routeMessage)body.append(el('p','route-note',routeMessage));
      body.append(makeButton(T.cancel,'clear-route','plain'));
    }
    syncCardSpace();invalidate();
  }
  function syncCardSpace(){ui.style.setProperty('--card-h',card.hidden?'0px':card.offsetHeight+'px');}
  function zoom(f){target({span:(animation?.to.span||cam.span)*f});}
  function pan(dx,dy){
    if(!pr)return;const a=pr.ground(W/2,H/2),b=pr.ground(W/2+dx,H/2+dy);
    target({x:cam.x+a.x-b.x,z:cam.z+a.z-b.z},true);
  }
  on(ui,'click',async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.filter!==undefined){filter(b.dataset.filter||null);return;}
    if(b.dataset.id){choose(b.dataset.id);if(!card.hidden)card.querySelector('button')?.focus({preventScroll:true});return;}
    switch(b.dataset.action){
      case 'directory':if(drawer.hidden){if(!mode)closeCard();openDir();}else hideDir();break;
      case 'clear-search':input.value='';input.focus();openDir();break;
      case 'close-directory':hideDir();$('[data-action="directory"]').focus();break;
      case 'close-card':closeCard();view.focus({preventScroll:true});break;
      case 'directions':mode='choose';showCard();card.querySelector('select').focus({preventScroll:true});break;
      case 'pick-start':mode='pick';showCard();target(overview());view.focus({preventScroll:true});break;
      case 'clear-route':clearRoute();break;
      case 'names':{allNames=!allNames;b.setAttribute('aria-pressed',String(allNames));$('.ku').classList.toggle('all-names',allNames);
        // On a small map (phones) the names need room: zoom in to about 10 px per metre; swipe along the strip to read the rest
        const fit=W/10;if(allNames&&(animation?.to.span||cam.span)>fit*1.05)target({span:fit});else invalidate();break;}
      case '3d':setView(false);break;case 'plan':setView(true);break;
      case 'turn':target({yaw:(animation?.to.yaw??cam.yaw)+Math.PI/8});break;
      case 'reset':reset();break;case 'plus':zoom(.76);break;case 'minus':zoom(1/.76);break;
      case 'legend':{const open=$('.legend').classList.toggle('open');b.setAttribute('aria-expanded',String(open));break;}
      case 'full':try{if(document.fullscreenElement)await document.exitFullscreen();else await ui.requestFullscreen();}catch{announce(T.fullNA);}break;
    }
  });
  on(card,'change',e=>{if(e.target.tagName==='SELECT'&&e.target.value)chooseStart(e.target.value);});
  on(input,'input',openDir);on(input,'focus',openDir);
  on(ui,'keydown',e=>{
    if(e.key==='Escape'){if(!drawer.hidden){hideDir();$('[data-action="directory"]').focus();}else{closeCard();view.focus();}return;}
    if(e.target===input&&['ArrowDown','Enter'].includes(e.key)){e.preventDefault();if(drawer.hidden)openDir();const first=drawer.querySelector('.result');if(e.key==='Enter'&&first){first.click();}else first?.focus();return;}
    if(e.target.closest('.results')&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();(e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling)?.focus();return;}
    if(e.target!==view)return;
    const steps={ArrowLeft:[30,0],ArrowRight:[-30,0],ArrowUp:[0,30],ArrowDown:[0,-30]};
    if(steps[e.key]){e.preventDefault();pan(...steps[e.key]);}else if(['+','=','-'].includes(e.key)){e.preventDefault();zoom(e.key==='-'?1.22:.82);}
  });
  function coords(e){const r=view.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  function pair(){const [a,b]=pointers.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,len:Math.hypot(a.x-b.x,a.y-b.y),angle:Math.atan2(b.y-a.y,b.x-a.x)};}
  on(view,'pointerdown',e=>{
    if(e.button!==0&&e.button!==2)return;hideDir();animation=null;
    const p=coords(e);if(e.isTrusted)view.setPointerCapture(e.pointerId);pointers.set(e.pointerId,p);hover=null;
    if(pointers.size===1){dragging=false;clickAt=p;}else{dragging=true;lastTouch=pair();}
  });
  on(view,'pointermove',e=>{
    const p=coords(e),prev=pointers.get(e.pointerId);
    if(!prev){if(e.pointerType==='mouse'&&!hoverFrame){hoverFrame=requestAnimationFrame(()=>{hoverFrame=0;if(pointers.size||dead)return;const id=renderer.pick(p.x,p.y);view.style.cursor=id?'pointer':'grab';if(id!==hover){hover=id;invalidate();}});}return;}
    pointers.set(e.pointerId,p);
    if(pointers.size>=2){
      const now=pair();if(lastTouch){const scale=bound(lastTouch.len/Math.max(now.len,1),.7,1.4);let angle=now.angle-lastTouch.angle;angle=Math.atan2(Math.sin(angle),Math.cos(angle));pan(now.x-lastTouch.x,now.y-lastTouch.y);target({span:cam.span*scale,yaw:cam.yaw-angle},true);}lastTouch=now;dragging=true;return;
    }
    if(clickAt&&Math.hypot(p.x-clickAt.x,p.y-clickAt.y)>4)dragging=true;
    if(!dragging)return;
    if(e.buttons===2||e.shiftKey)target({yaw:cam.yaw+(p.x-prev.x)*.008},true);else pan(p.x-prev.x,p.y-prev.y);
  });
  function release(e,cancel){
    if(!pointers.has(e.pointerId))return;const p=coords(e);pointers.delete(e.pointerId);lastTouch=null;
    if(!cancel&&!dragging&&!pointers.size&&pr){
      const id=renderer.pick(p.x,p.y);
      if(id)choose(id);else if(mode==='pick'){const pt=pr.ground(p.x,p.y);if(nav.manual(pt))chooseStart(pt);else{routeMessage=T.clearPoint;showCard();}}
      else closeCard();
    }
    if(!pointers.size){dragging=false;clickAt=null;}
  }
  on(view,'pointerup',e=>release(e,false));on(view,'pointercancel',e=>release(e,true));on(view,'pointerleave',()=>{if(!pointers.size){hover=null;invalidate();}});
  on(view,'contextmenu',e=>e.preventDefault());
  on(view,'wheel',e=>{e.preventDefault();zoom(Math.exp(bound(e.deltaY*(e.deltaMode===1?16:1),-180,180)*.0016));},{passive:false});
  on(renderer.canvas,'webglcontextlost',e=>{e.preventDefault();if(dead)return;renderer.switchToPlan();isPlan=true;target(overview(),true);syncViews();announce(T.planOn);});
  const ro=new ResizeObserver(()=>{syncCardSpace();invalidate();});ro.observe(view);ro.observe(card);ro.observe(ui);
  function updateData(next){const nextNav=prepare(next);closeCard();hideDir();input.value='';$('.clear').hidden=true;data=next;nav=nextNav;category=null;updateLookup();theme();renderer.setData(data);renderer.setFilter(null);labelNodes.clear();names.replaceChildren();legend();reset();}
  syncViews();legend();invalidate();
  return {selectDestination:select,filterCategory:filter,resetView:reset,clearRoute,resize:invalidate,updateData,
    setView:viewMode=>setView(viewMode==='plan'),getData:()=>JSON.parse(JSON.stringify(data)),
    unmount(){if(dead)return;dead=true;ac.abort();ro.disconnect();cancelAnimationFrame(raf);cancelAnimationFrame(hoverFrame);renderer.dispose();holder.remove();}
  };
}
