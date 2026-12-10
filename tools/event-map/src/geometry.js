// Coordinates are metres. Geometry records are shared by WebGL, plan view and picking.
function makeScene(data) {
  const t=data.theme, faces=[], units=[];
  const face=(points,color,shade=1,id=null)=>faces.push({points,color,shade,id});
  const rect=(x,z,w,d,a=0)=>[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([u,v])=>[x+u*Math.cos(a)-v*Math.sin(a),z+u*Math.sin(a)+v*Math.cos(a)]);
  function prism(poly,y,h,color,id=null) {
    const top=poly.map(([x,z])=>[x,y+h,z]);
    face(top,color,1,id);
    if(h<=0)return;
    poly.forEach(([x,z],i)=>{
      const j=(i+1)%poly.length, [xx,zz]=poly[j];
      const side=.82+.095*(zz-z)/Math.max(.001,Math.hypot(xx-x,zz-z));
      face([[x,y,z],[xx,y,zz],top[j],top[i]],color,side,id);
    });
  }
  function box(x,z,w,d,y,h,color,id=null,a=0){prism(rect(x,z,w,d,a),y,h,color,id);}
  function disc(x,z,r,n=12){return Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),z+r*Math.sin(i*2*Math.PI/n)]);}
  function building(x,z,w,d,h,a=0){
    box(x+.23,z+.34,w+.34,d+.32,.07,.025,t.shadow,null,a);
    box(x,z,w,d,.12,h,t.building,null,a);
    box(x,z,w+.15,d+.15,h+.12,.1,t.roof,null,a);
    box(x,z,w-.52,d-.52,h+.22,.03,t.building,null,a);
  }
  const len=data.site.length, up=data.site.upperWidth, edge=up+data.site.roadWidth, bottom=edge+data.site.lowerWidth;
  box(51,3,110,46,-.85,.85,t.base);
  box(51,up+data.site.roadWidth/2,110,data.site.roadWidth,0,.045,t.road);
  box(len/2,up/2,len,up,.02,.15,t.paving);
  box(51,(edge+bottom)/2,110,bottom-edge,.02,.15,t.paving);
  box(45.5,up,99,.16,.06,.12,t.curb);
  box(51,edge,110,.16,.06,.12,t.curb);
  for(let x=-2;x<107;x+=8.2)box(x,up+data.site.roadWidth/2,3.3,.13,.049,.009,t.line);
  // Upper-right road turning into the main spine. Each quad follows an arc.
  box(102.5,-9,7,22,.021,.175,t.road);
  // A quarter turn joins the 7 m site road tangentially. Only the north-east
  // context needs the raised road layer; the event apron remains unobstructed.
  function clipNorth(poly){
    const clipped=[];
    poly.forEach((p,i)=>{const q=poly[(i+1)%poly.length];if(p[1]<=up)clipped.push(p);
      if((p[1]<up)!==(q[1]<up)){const k=(up-p[1])/(q[1]-p[1]);clipped.push([p[0]+(q[0]-p[0])*k,up]);}});
    return clipped;
  }
  for(let i=0;i<28;i++){
    const p=(r,k)=>[95+r*Math.cos(k*Math.PI/56),2+r*Math.sin(k*Math.PI/56)];
    const segment=(r1,r2,color,y)=>{
      const poly=clipNorth([p(r1,i),p(r2,i),p(r2,i+1),p(r1,i+1)]);
      if(poly.length>=3)prism(poly,y,.009,color);
    };
    segment(4,11,t.road,.196);
    segment(3.87,4,t.curb,.208);
    if(i%10<5)segment(7.43,7.57,t.line,.208);
  }
  // Two planted courts and the small group of flat-roof buildings from the site aerial.
  [[16.8,23.8],[42.8,26.8]].forEach(([x,w])=>{
    box(x,-6.5,w,12.5,.01,.14,t.bed);
    box(x,-.28,w,.31,.16,.72,t.wall);
    box(x-w/2,-6.4,.3,12.5,.16,.74,t.wall);
  });
  box(56.35,-6.6,.32,12.9,.15,.83,t.wall);
  building(-.2,-8.3,10.3,16.4,3.9);
  building(32,-16.2,53.7,6.9,3.6,-.012);
  building(76.8,-16.1,36.5,7.4,4.45,-.03);
  building(65,-6.7,12.8,7.9,3.55,-.047);
  building(81.8,-7.6,13.2,9.1,3.85,-.045);
  const wallSegments=data.entrance
    ? [[58,data.entrance.x-data.entrance.gateWidth/2],[data.entrance.x+data.entrance.gateWidth/2,96.8]]
    : [[58,96.8]];
  for(const [left,right] of wallSegments)box((left+right)/2,-1.2,right-left,.23,.07,.36,t.wall);
  box(51,bottom+2.18,110,4.05,.02,.16,t.bed);
  box(51,bottom+4.25,110,.28,.06,.23,t.curb);
  // Low polygon trees and folded palm fronds. All vegetation is monochromatic.
  function tree(x,z,r,seed,palm=false){
    const trunkH=palm?1.8:1.13;
    prism(disc(x+.17,z+.18,r*.91),.19,.012,t.shadow);
    prism(disc(x,z,.14,7),.18,trunkH,t.trunk);
    if(palm){
      for(let i=0;i<9;i++){
        const ang=seed+i*2*Math.PI/9,c=Math.cos(ang),s=Math.sin(ang),base=[x,2.02,z],tip=[x+1.5*c,1.61,z+1.5*s],mid=[x+.66*c,2.53,z+.66*s];
        const l=[x+.63*c-.23*s,2.20,z+.63*s+.23*c],rr=[x+.63*c+.23*s,2.20,z+.63*s-.23*c];
        face([base,l,mid],t.leaf,.94);face([mid,l,tip],t.leaf,.88);face([base,mid,rr],t.foliage);face([mid,tip,rr],t.foliage,.97);
      }
    } else {
      const ring=(factor,h,offset)=>Array.from({length:8},(_,i)=>{const a=i*Math.PI/4+seed+offset;return [x+r*factor*Math.cos(a),h,z+r*factor*Math.sin(a)];});
      const a=ring(.53,1.11,0),b=ring(1,1.75,.18),c=ring(.75,2.35,.36);
      for(let i=0;i<8;i++){let j=(i+1)%8;const shade=.91+.07*Math.cos(i+seed);face([a[i],a[j],b[j],b[i]],t.leaf,shade);face([b[i],b[j],c[j],c[i]],t.foliage,shade);face([c[i],c[j],[x+.13,2.9,z-.09]],t.foliage,shade+.035);}
    }
  }
  [[7,-2],[9,-4.1],[14,-2.2],[21.3,-3],[27,-2.6],[31,-3.1],[40,-2.5],[52,-3.1],[54,-4.5],[7.7,-9],[19,-8.1],[25,-10.2],[34,-9],[47,-9.7],[53,-8],[62,-1.5],[65.8,-1.4],[69,-1.5],[79,-1.8],[83,-1.7],[87,-2.2],[92,-3.4],[95,-5.6]].forEach(([x,z],i)=>tree(x,z,1.00+.36*(i%4)/3,i*.71));
  [3.0,15.3,25.7,32.2,47.3,54.5,67.9,78.7,89.5,101.6].forEach((x,i)=>tree(x,bottom+2.02,1.24,i,true));
  for(const d of data.destinations){
    const {x,z}=d.position,{width:w,depth:b,height:h}=d.dimensions,y=d.row==='central'?.07:.175,a=d.rotation*Math.PI/180;
    if(d.activityArea){const v=d.activityArea;box(v.position.x,v.position.z,v.dimensions.width,v.dimensions.depth,.064,v.dimensions.height,t.stageArea,d.id);}
    const floor=d.activityArea?.dimensions.height||0;
    box(x+.08,z+.12,w+.16,b+.18,y+floor,.012,d.row==='central'?t.roadShadow:t.shadow,null,a);
    const color=t[d.colorOverride]||d.colorOverride||data.categories[d.category].color;
    box(x,z,w,b,y+floor+.015,h,color,d.id,a);
    units.push({id:d.id,x,z,h:y+floor+h+.02,d,polygon:rect(x,z,w,b,a)});
  }
  return {faces,units};
}
