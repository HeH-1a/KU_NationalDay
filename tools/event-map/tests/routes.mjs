import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const text=f=>fs.readFileSync(new URL(f,root),'utf8');
const data=JSON.parse(text('src/event-data.json'));
const build=vm.runInNewContext(text('src/navigation.js')+'\nbuildNavigation');
const d=data.destinations,graph=build(data),ids=new Set(d.map(v=>v.id));
assert.equal(ids.size,39);
for(const [row,count] of Object.entries({upper:19,lower:18,central:2}))assert.equal(d.filter(v=>v.row===row).length,count);
for(const [cat,count] of Object.entries({food:10,coffee:10,carnival:7,business:7,experience:2,museum:1,it:1,stage:1}))assert.equal(d.filter(v=>v.category===cat).length,count);
assert.equal(data.site.length,102);assert.equal(data.site.upperWidth,6);assert.equal(data.site.roadWidth,7);assert.equal(data.site.lowerWidth,6);
let pairs=0;
for(const from of ids)for(const to of ids){
 if(from===to)continue;
 const r=graph.route(from,to);assert.ok(r,from+' to '+to);
 assert.ok(r.distance>0);assert.deepEqual(r.path[0],graph.points.get(from));assert.deepEqual(r.path.at(-1),graph.points.get(to));
 let dist=0;for(let i=1;i<r.path.length;i++){const a=r.path[i-1],b=r.path[i];assert.ok(graph.valid(a)&&graph.valid(b));assert.ok(a.x===b.x||a.z===b.z);assert.ok(graph.openSegment(a,b),from+' to '+to);dist+=Math.hypot(a.x-b.x,a.z-b.z);}
 assert.ok(Math.abs(dist-r.distance)<.00001);pairs++;
}
assert.ok(graph.manual({x:45,z:9}));assert.ok(!graph.manual({x:41,z:-3}));
assert.ok(graph.route({x:45,z:9},'ATR-01'));assert.equal(graph.route({x:-10,z:9},'ATR-01'),null);
// IT Table (IT-01) added and Live Graffiti (ATR-02) taken off the map on 11 Dec 2026; Nuy (FNB-08) and Ash (CAF-04) too
console.log('39 unique locations, 19/18/2 rows, 8 categories, 6/7/6 m bands, '+pairs+' ordered routes clear all expanded footprints.');
