const bound=(n,min,max)=>Math.min(max,Math.max(min,n));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
function projection(cam,width,height) {
  const ca=Math.cos(cam.yaw),sa=Math.sin(cam.yaw),se=Math.sin(cam.elev),ce=Math.cos(cam.elev);
  const scale=Math.max(.1,Math.min((width-24)/cam.span,height/(39*cam.span/107)));
  function project(x,y,z){
    const dx=x-cam.x,dz=z-cam.z,v=dx*sa+dz*ca;
    return [width/2+(dx*ca-dz*sa)*scale,height*.5+(v*se-y*ce)*scale,v*ce+y*se];
  }
  function ground(px,py){
    const u=(px-width/2)/scale,v=(py-height*.5)/(scale*se);
    return {x:cam.x+u*ca+v*sa,z:cam.z-u*sa+v*ca};
  }
  return {project,ground,scale,rotation:[ca,sa,se,ce]};
}
function createRenderer(container,data,forcePlan){
  let canvas=document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');container.prepend(canvas);
  let gl=forcePlan?null:canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:false});
  let ctx=null,program=null,buffer=null,locations={},scene,drawCount=0,colors,owner,flat,filter=null,lastProjection;
  let pixels,depths,packedColors=new Map();
  const words=rgb=>((255<<24)|(Math.round(rgb[2]*255)<<16)|(Math.round(rgb[1]*255)<<8)|Math.round(rgb[0]*255))>>>0;
  // Small orthographic software rasterizer for browsers without a GPU context.
  // The same mesh and depth test remain usable in 3D, with a lighter 2D plan.
  function raster(cam,pr,ratio){
    const w=canvas.width,h=canvas.height;
    if(!pixels||pixels.width!==w||pixels.height!==h){pixels=ctx.createImageData(w,h);depths=new Float32Array(w*h);}
    const out=new Uint32Array(pixels.data.buffer);out.fill(words(rgb(data.theme.background)));depths.fill(-Infinity);
    for(const f of scene.faces){
      const pts=f.points.map(p=>{const v=pr.project(...p);return [v[0]*ratio,v[1]*ratio,v[2]];});
      const a=pts[0],paint=packedColors.get(f);
      for(let j=1;j<pts.length-1;j++){
        const b=pts[j],c=pts[j+1];
        const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<.001)continue;
        const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
        const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
        const du=(b[1]-c[1])/den,dv=(c[1]-a[1])/den,uy=(c[0]-b[0])/den,vy=(a[0]-c[0])/den;
        for(let y=y0;y<=y1;y++){
          let u=du*(x0+.5-c[0])+uy*(y+.5-c[1]),v=dv*(x0+.5-c[0])+vy*(y+.5-c[1]),idx=y*w+x0;
          for(let x=x0;x<=x1;x++,idx++,u+=du,v+=dv){
            if(u<-.00001||v<-.00001||u+v>1.00001)continue;
            const depth=u*(a[2]-c[2])+v*(b[2]-c[2])+c[2];if(depth>=depths[idx]-.00001){out[idx]=paint;depths[idx]=depth;}
          }
        }
      }
    }
    ctx.putImageData(pixels,0,0);
  }
  if(gl){
    const shaders=[];
    try{
      for(const [type,source] of [[gl.VERTEX_SHADER,`attribute vec3 pos,col;uniform vec4 rot;uniform vec4 frame;uniform vec2 center;varying vec3 color;void main(){vec2 p=pos.xz-center;float u=dot(p,vec2(rot.x,-rot.y)),v=dot(p,rot.yx);gl_Position=vec4(u*frame.x,(-v*rot.z+pos.y*rot.w)*frame.y,-(v*rot.w+pos.y*rot.z)/256.0,1.0);color=col;}`],[gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 color;void main(){gl_FragColor=vec4(color,1.0);}']]){
        const sh=gl.createShader(type);shaders.push(sh);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error('Shader unavailable');
      }
      program=gl.createProgram();shaders.forEach(sh=>gl.attachShader(program,sh));gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Renderer unavailable');
      gl.useProgram(program);buffer=gl.createBuffer();
      for(const k of ['pos','col'])locations[k]=gl.getAttribLocation(program,k);
      for(const k of ['rot','frame','center'])locations[k]=gl.getUniformLocation(program,k);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
      shaders.forEach(sh=>gl.deleteShader(sh));
    } catch(e){if(program)gl.deleteProgram(program);shaders.forEach(sh=>gl.deleteShader(sh));gl=null;}
  }
  function switchToPlan(){
    const old=canvas;canvas=old.cloneNode(false);old.replaceWith(canvas);gl=null;ctx=canvas.getContext('2d');
  }
  if(!gl)switchToPlan();
  function setData(next){
    data=next;scene=makeScene(next);owner=new Map(next.destinations.map(d=>[d.id,d]));rebuild();
  }
  function tint(f){
    const c=rgb(f.color);
    if(filter&&f.id&&owner.get(f.id).category!==filter)return c.map((v,i)=>(v*.14+rgb(data.theme.paving)[i]*.86)*f.shade);
    return c.map(v=>v*f.shade);
  }
  function rebuild(){
    const packed=[];colors=new Map();packedColors=new Map();
    for(const f of scene.faces){
      const c=tint(f);packedColors.set(f,words(c));colors.set(f,'rgb('+c.map(v=>Math.round(v*255)).join(',')+')');
      if(gl)for(let i=1;i<f.points.length-1;i++)for(const p of [f.points[0],f.points[i],f.points[i+1]])packed.push(...p,...c);
    }
    flat=scene.faces.filter(f=>f.points.length>=3).slice().sort((a,b)=>Math.max(...a.points.map(v=>v[1]))-Math.max(...b.points.map(v=>v[1])));
    if(gl){drawCount=packed.length/6;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(packed),gl.STATIC_DRAW);}
  }
  function draw(cam,width,height){
    const ratio=Math.min(window.devicePixelRatio||1,gl?2:1.5);
    if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);}
    const pr=projection(cam,width,height);lastProjection=pr;
    if(gl){
      gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(...rgb(data.theme.background),1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      for(const [i,k] of ['pos','col'].entries()){gl.enableVertexAttribArray(locations[k]);gl.vertexAttribPointer(locations[k],3,gl.FLOAT,false,24,i*12);}
      gl.uniform4fv(locations.rot,pr.rotation);gl.uniform4f(locations.frame,2*pr.scale/width,2*pr.scale/height,0,0);gl.uniform2f(locations.center,cam.x,cam.z);gl.drawArrays(gl.TRIANGLES,0,drawCount);
    }else if(cam.elev<Math.PI/2-.0001){raster(cam,pr,ratio);}
    else{
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=data.theme.background;ctx.fillRect(0,0,width,height);
      for(const f of flat){ctx.beginPath();f.points.forEach((p,i)=>{const [x,y]=pr.project(...p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.closePath();ctx.fillStyle=colors.get(f);ctx.fill();}
    }
    return pr;
  }
  // Intersect the orthographic viewing ray with projected mesh triangles.
  // Interpolate depth so the closest visible surface wins, including context.
  function pick(x,y){
    if(!lastProjection)return null;
    let best=-Infinity,hit=null;
    for(const f of scene.faces){
      const pts=f.points.map(p=>lastProjection.project(...p)),a=pts[0];
      for(let i=1;i<pts.length-1;i++){
        const b=pts[i],c=pts[i+1],den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
        if(Math.abs(den)<.00001)continue;
        const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den,w=1-u-v;
        if(Math.min(u,v,w)<0)continue;
        const dep=u*a[2]+v*b[2]+w*c[2];
        if(dep>=best){best=dep;hit=f.id;}
      }
    }return hit;
  }
  setData(data);
  return {get canvas(){return canvas;},get is3D(){return !forcePlan&&(!!gl||!!ctx);},get backend(){return gl?"webgl":"canvas";},get scene(){return scene;},setData,draw,pick,switchToPlan,
    setFilter(f){filter=f;rebuild();},
    dispose(){if(gl){gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();}canvas.remove();}
  };
}
