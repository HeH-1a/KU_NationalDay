// Axis-aligned clearance envelopes conservatively enclose rotated footprints.
// Access points follow their unit when it moves. Set navigationPoint to override.
function buildNavigation(data) {
  const {site,destinations}=data, end=site.upperWidth+site.roadWidth+site.lowerWidth;
  const top=site.upperWidth, bottom=top+site.roadWidth, clearance=.20;
  function envelope(item,angle=0){
    const {x,z}=item.position, {width,depth}=item.dimensions;
    const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    const w=(width*c+depth*s)/2+clearance,d=(depth*c+width*s)/2+clearance;
    return {left:x-w,right:x+w,top:z-d,bottom:z+d};
  }
  const obstacles=[], points=new Map();
  for(const d of destinations){
    const block=envelope(d,d.rotation*Math.PI/180);obstacles.push(block);
    const bounds=d.activityArea?envelope(d.activityArea):block;
    if(d.activityArea)obstacles.push(bounds);
    const center=d.activityArea?.position||d.position;
    const p={...center};
    if(d.approach==='north')p.z=bounds.top-.35;
    if(d.approach==='south')p.z=bounds.bottom+.35;
    if(d.approach==='west')p.x=bounds.left-.35;
    if(d.approach==='east')p.x=bounds.right+.35;
    points.set(d.id,d.navigationPoint||p);
  }
  const inside=(p,o)=>p.x>o.left && p.x<o.right && p.z>o.top && p.z<o.bottom;
  const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&p.x>=0&&p.x<=site.length&&p.z>=0&&p.z<=end&&!obstacles.some(o=>inside(p,o));
  function openSegment(a,b){
    return !obstacles.some(o=>a.x===b.x ? a.x>o.left&&a.x<o.right&&Math.max(a.z,b.z)>o.top&&Math.min(a.z,b.z)<o.bottom : a.z>o.top&&a.z<o.bottom&&Math.max(a.x,b.x)>o.left&&Math.min(a.x,b.x)<o.right);
  }
  const lanes=[top+.78,(top+bottom)/2,bottom-.78];
  function graph(extra=null){
    const stops=[...points.values(),...(extra?[extra]:[])].filter(valid);
    const xs=[...new Set(stops.map(p=>p.x))].sort((a,b)=>a-b);
    const nodes=[],lookup=new Map(), key=p=>p.x+'|'+p.z;
    function node(p){
      if(!valid(p))return null;
      if(!lookup.has(key(p))){lookup.set(key(p),nodes.length);nodes.push({...p,edges:[]});}
      return lookup.get(key(p));
    }
    function connect(a,b){
      if(a==null||b==null||a===b||!openSegment(nodes[a],nodes[b]))return;
      const w=Math.hypot(nodes[a].x-nodes[b].x,nodes[a].z-nodes[b].z);
      nodes[a].edges.push([b,w]);nodes[b].edges.push([a,w]);
    }
    for(const x of xs){
      const zs=[...new Set([...lanes,...stops.filter(p=>p.x===x).map(p=>p.z)])].sort((a,b)=>a-b);
      let prev=null;for(const z of zs){const id=node({x,z});connect(prev,id);prev=id;}
    }
    for(const z of lanes){let prev=null;for(const x of xs){const id=node({x,z});connect(prev,id);prev=id;}}
    return {nodes,lookup,key};
  }
  const base=graph();
  function route(start,destination){
    const a=typeof start==='string'?points.get(start):start,b=points.get(destination);
    if(!valid(a)||!valid(b))return null;
    const {nodes,lookup,key}=typeof start==='string'?base:graph(a),from=lookup.get(key(a)),to=lookup.get(key(b));
    const distances=new Float64Array(nodes.length).fill(Infinity),prev=new Int32Array(nodes.length).fill(-1),done=new Uint8Array(nodes.length);
    distances[from]=0;
    while(true){
      let n=-1,best=Infinity;
      for(let i=0;i<nodes.length;i++)if(!done[i]&&distances[i]<best){best=distances[i];n=i;}
      if(n===-1||n===to)break;
      done[n]=1;
      for(const [j,weight] of nodes[n].edges){if(best+weight<distances[j]){distances[j]=best+weight;prev[j]=n;}}
    }
    if(!Number.isFinite(distances[to]))return null;
    const path=[];for(let i=to;i!==-1;i=prev[i])path.unshift({x:nodes[i].x,z:nodes[i].z});
    return {path:path.filter((p,i)=>i===0||i===path.length-1||!(p.x===path[i-1].x&&p.x===path[i+1].x||p.z===path[i-1].z&&p.z===path[i+1].z)),distance:distances[to]};
  }
  return {route,points,obstacles,valid,openSegment,manual:p=>valid(p)&&p.z>=top+.3&&p.z<=bottom-.3};
}
