const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const Exporter=require('../chart-export.js');
const Core=require('../chart-core.js');
function canvas(){const calls=[];const ctx=new Proxy({measureText:s=>({width:String(s).length*8})},{get(target,key){return target[key]||((...args)=>calls.push([key,...args]))}});return {width:0,height:0,calls,getContext:()=>ctx};}
const snapshot={username:'user',period:'1month',cols:5,rows:5,albums:Array.from({length:25},(_,i)=>({rank:i+1,name:'Album '+i,artist:'Artist',image:'https://example.com/'+i}))};
function measuredCanvas(){let operations=0;const drawings=[];const ctx=new Proxy({measureText:s=>({width:String(s).length*8})},{get(target,key){return target[key]||((...args)=>{operations++;if(key==='drawImage')drawings.push(args)})}});return {canvas:{width:0,height:0,getContext:()=>ctx},drawings,operations:()=>operations};}
function styledCanvas(){const state={},fillRects=[],fills=[],strokes=[],texts=[];const ctx=new Proxy({measureText:s=>({width:String(s).length*8})},{
  get(target,key){if(key in target)return target[key];return(...args)=>{
    if(key==='fillRect')fillRects.push({color:state.fillStyle,args});
    if(key==='fill')fills.push(state.fillStyle);
    if(key==='stroke')strokes.push(state.strokeStyle);
    if(key==='fillText')texts.push({text:args[0],color:state.fillStyle,font:state.font});
  }},set(target,key,value){state[key]=value;return true}
});return {canvas:{width:0,height:0,getContext:()=>ctx},fillRects,fills,strokes,texts};}
function duplicateSnapshot(count,unique,cols,rows){return {username:'user',period:'1month',cols,rows,albums:Array.from({length:count},(_,i)=>({rank:i+1,name:'Album '+i,artist:'Artist',image:`https://example.com/cover/${i%unique}`}))};}
function storyFixture(){return Core.storySnapshot({username:'listener',period:'1month',totalScrobbles:321,
  topArtists:Array.from({length:5},(_,i)=>({name:`Artist ${i+1}`,playcount:String(50-i)})),
  topTracks:Array.from({length:10},(_,i)=>({name:`Track ${i+1}`,artist:{name:`Artist ${i+1}`},playcount:String(20-i)})),
  featuredAlbums:Array.from({length:4},(_,i)=>({rank:i+1,name:`Album ${i+1}`,artist:`Artist ${i+1}`,image:`https://example.com/story/${i}`}))});}
test('cover failures produce a complete PNG layout with bounded parallel work',async()=>{
  let active=0,max=0,done=0;const output=canvas();
  const result=await Exporter.render(snapshot,{createCanvas:()=>output,imageLoader:async()=>{active++;max=Math.max(max,active);await new Promise(setImmediate);active--;return null},onProgress:()=>done++});
  assert.equal(result.missing,25);assert.equal(done,25);assert.ok(max<=6);assert.ok(output.calls.some(c=>c[0]==='fillText'&&c[1]==='Album 0'));
  assert.ok(output.calls.some(c=>c[0]==='fillText'&&c[1]==='@user'));
  assert.ok(!output.calls.some(c=>c[0]==='fillText'&&c[1]==='chart.fm'));
});
test('PNG composition reads the interface palette and font tokens without changing its geometry',async()=>{
  const css=fs.readFileSync(path.join(__dirname,'..','style.css'),'utf8');
  const rootBlock=css.match(/:root\s*\{([^}]+)\}/s)[1];
  const tokens=Object.fromEntries([...rootBlock.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([,name,value])=>[name,value.trim()]));
  const previousDocument=globalThis.document,previousGetComputedStyle=globalThis.getComputedStyle;
  globalThis.document={documentElement:{}};
  globalThis.getComputedStyle=()=>({getPropertyValue:name=>tokens[name]||''});
  const output=styledCanvas(),data={...snapshot,cols:2,rows:1,albums:[{rank:1,name:'Album',artist:'Artist',image:''}]};
  try {
    const result=await Exporter.render(data,{createCanvas:()=>output.canvas});
    const layout=Core.exportLayout(2,1,'standard');
    assert.deepEqual([output.canvas.width,output.canvas.height],[layout.width,layout.height]);
    assert.equal(output.fillRects[0].color,tokens['--color-surface']);
    assert.equal(output.fillRects[1].color,tokens['--color-rose-soft']);
    assert.equal(output.fillRects[2].color,tokens['--color-surface']);
    assert.deepEqual(output.fills,[tokens['--color-ink'],tokens['--color-rose-soft']]);
    assert.deepEqual(output.strokes,[tokens['--color-ink-soft'],tokens['--color-ink-soft']]);
    assert.equal(output.texts.find(item=>item.text==='@user').color,tokens['--color-ink']);
    assert.equal(output.texts.find(item=>item.text==='#1').color,tokens['--color-rose-strong']);
    assert.equal(output.texts.find(item=>item.text==='Artist').color,tokens['--color-ink-soft']);
    assert.equal(output.texts.find(item=>item.text==='—').color,tokens['--color-ink-soft']);
    assert.ok(output.texts.every(item=>item.font.includes(tokens['--font-body'])));
    assert.deepEqual([result.layout.width,result.layout.height],[layout.width,layout.height]);
  } finally {
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
    if(previousGetComputedStyle===undefined)delete globalThis.getComputedStyle;else globalThis.getComputedStyle=previousGetComputedStyle;
  }
});
test('non-square covers are cropped to a square',async()=>{
  const output=canvas();await Exporter.render({...snapshot,cols:1,rows:1,albums:snapshot.albums.slice(0,1)},{createCanvas:()=>output,imageLoader:async()=>({naturalWidth:400,naturalHeight:200})});
  const drawing=output.calls.find(c=>c[0]==='drawImage');assert.deepEqual(drawing.slice(2,6),[100,0,200,200]);
});
test('cancel stops exporting and releases the canvas',async()=>{
  const controller=new AbortController(),output=canvas();
  await assert.rejects(Exporter.render(snapshot,{signal:controller.signal,createCanvas:()=>output,imageLoader:async()=>{controller.abort();return null}}),{name:'AbortError'});
  assert.equal(output.width,0);assert.equal(output.height,0);
});
test('a global cover deadline stops slow work and keeps placeholders',async()=>{
  const result=await Exporter.render(snapshot,{imageBudgetMs:5,createCanvas:canvas,imageLoader:(url,signal)=>new Promise(resolve=>signal.addEventListener('abort',()=>resolve(null),{once:true}))});
  assert.equal(result.missing,25);
});
test('empty export, unsupported canvas and null PNG blobs are recoverable',async()=>{
  await assert.rejects(Exporter.render({...snapshot,albums:[]}),/antes de exportar/);
  await assert.rejects(Exporter.render(snapshot,{createCanvas:()=>({getContext:()=>null})}),/navegador/);
  await assert.rejects(Exporter.toBlob({toBlob:callback=>callback(null)}),/qualidade padrão/);
});
test('export benchmark deduplicates identical URLs while preserving covers, operations, and dimensions',async()=>{
  const cases=[['P01',9,9,3],['P02',25,25,5],['P03',100,100,10],['P04',25,20,5],['P05',100,50,10],['P06',100,10,10],['P07',100,1,10]];
  const expectedOperations={9:158,25:430,100:1705};
  for(const [id,count,unique,side] of cases){
    let loads=0,active=0,max=0,closed=0;const output=measuredCanvas();
    const result=await Exporter.render(duplicateSnapshot(count,unique,side,side),{createCanvas:()=>output.canvas,imageLoader:async url=>{
      loads++;active++;max=Math.max(max,active);await new Promise(setImmediate);active--;
      return {id:url,naturalWidth:300,naturalHeight:300,close(){closed++}};
    }});
    const baselineLoads=count,expected=unique,baselineLayout=Core.exportLayout(side,side,'standard');
    assert.equal(loads,expected,`${id} loader calls`);assert.equal(output.drawings.length,count,`${id} covers drawn`);
    assert.equal(max,Math.min(6,unique),`${id} distinct URL concurrency`);
    assert.equal(closed,unique,`${id} each decoded image closed once`);
    assert.equal(output.operations(),expectedOperations[count],`${id} Canvas calls unchanged`);
    assert.deepEqual([result.layout.width,result.layout.height],[baselineLayout.width,baselineLayout.height]);
    assert.equal(baselineLoads-loads,count-unique,`${id} loader calls avoided versus one-per-album baseline`);
  }
});
test('repeated URLs draw at every original album position in chart order',async()=>{
  const output=measuredCanvas(),calls=[];
  const data={username:'user',period:'1month',cols:2,rows:2,albums:[
    {rank:1,name:'A1',artist:'Artist',image:'https://example.com/a'},
    {rank:2,name:'B',artist:'Artist',image:'https://example.com/b'},
    {rank:3,name:'A2',artist:'Artist',image:'https://example.com/a'},
    {rank:4,name:'C',artist:'Artist',image:'https://example.com/c'}
  ]};
  await Exporter.render(data,{createCanvas:()=>output.canvas,imageLoader:async url=>{calls.push(url);await new Promise(setImmediate);return {id:url,naturalWidth:400,naturalHeight:200}}});
  assert.deepEqual(calls,['https://example.com/a','https://example.com/b','https://example.com/c']);
  const at=new Map(output.drawings.map(([image,,,,,x,y])=>[`${x},${y}`,image.id]));
  assert.deepEqual([...at.entries()].sort((a,b)=>{const [ax,ay]=a[0].split(',').map(Number),[bx,by]=b[0].split(',').map(Number);return ay-by||ax-bx}),[
    ['28,132','https://example.com/a'],['262,132','https://example.com/b'],['28,450','https://example.com/a'],['262,450','https://example.com/c']
  ]);
});
test('a failed shared URL leaves placeholders for its albums and does not stop other covers',async()=>{
  const output=canvas();let done=0,calls=0,closed=0;
  const data=duplicateSnapshot(4,2,2,2);
  const result=await Exporter.render(data,{createCanvas:()=>output,imageLoader:async url=>{calls++;if(url.endsWith('/0'))throw new Error('offline');return {width:300,height:300,close(){closed++}}} ,onProgress:()=>done++});
  assert.equal(calls,2);assert.equal(result.missing,2);assert.equal(done,4);
  assert.equal(closed,1);
  assert.equal(output.calls.filter(call=>call[0]==='drawImage').length,2);
  assert.equal(output.calls.filter(call=>call[0]==='fillRect'&&call[3]===220).length,4);
});
test('URL deduplication is scoped to one export and quality dimensions remain unchanged',async()=>{
  let loads=0;
  for(const quality of ['standard','high'])for(const side of [3,5,10]){
    const output=canvas();const input={...duplicateSnapshot(1,1,side,side),albums:[{rank:1,name:'Album',artist:'Artist',image:'https://example.com/reused'}]};
    const result=await Exporter.render(input,{quality,createCanvas:()=>output,imageLoader:async()=>{loads++;return {naturalWidth:300,naturalHeight:300}}});
    const layout=Core.exportLayout(side,side,quality);assert.deepEqual([output.width,output.height],[layout.width,layout.height]);
    assert.deepEqual([result.layout.width,result.layout.height],[layout.width,layout.height]);
  }
  await Exporter.render({...snapshot,cols:1,rows:1,albums:[{rank:1,name:'Again',artist:'Artist',image:'https://example.com/reused'}]},
    {createCanvas:canvas,imageLoader:async()=>{loads++;return {naturalWidth:300,naturalHeight:300}}});
  assert.equal(loads,7); // Six separate size/quality exports and one fresh export of the same URL.
});
test('Story SVG drives both the responsive preview and 9:16 PNG export',async()=>{
  const story=storyFixture(),measure=canvas(),output=canvas();let rasterized='';
  const createCanvas=(()=>{let calls=0;return()=>calls++?output:measure})();
  const rendered=await Exporter.renderStory(story,{createCanvas,imageLoader:async()=>({width:200,height:100,naturalWidth:200,naturalHeight:100,close(){}}),
    imageToDataURL:()=> 'data:image/jpeg;base64,Y292ZXI=',rasterize:async(svg,target)=>{rasterized=svg;target.svg=svg}});
  assert.deepEqual([output.width,output.height],[900,1600]);assert.deepEqual([rendered.layout.width,rendered.layout.height],[900,1600]);
  assert.equal(rendered.missing,0);assert.equal(rendered.svg,rasterized);assert.match(rendered.svg,/@listener/);
  assert.match(rendered.svg,/scrobbles no per/);assert.match(rendered.svg,/top 10 m/);
  assert.match(rendered.svg,/scrobbles<\/text>/);
  assert.doesNotMatch(rendered.svg,/10 FAIXAS|DADOS DO LAST/);
  assert.match(rendered.svg,/x="64" y="1092" width="372" height="74"/);
  assert.match(rendered.svg,/x="464" y="1092" width="372" height="74"/);
  assert.doesNotMatch(rendered.svg,/font-style="italic"/);
  assert.equal((rendered.svg.match(/<image /g)||[]).length,4);assert.equal((rendered.svg.match(/<clipPath/g)||[]).length,4);
  const measureHigh=canvas(),outputHigh=canvas();
  const high=await Exporter.renderStory(story,{quality:'high',createCanvas:(()=>{let calls=0;return()=>calls++?outputHigh:measureHigh})(),
    imageLoader:async()=>({width:200,height:100,naturalWidth:200,naturalHeight:100,close(){}}),imageToDataURL:()=> 'data:image/jpeg;base64,Y292ZXI=',rasterize:async(svg,target)=>{target.svg=svg}});
  assert.deepEqual([outputHigh.width,outputHigh.height],[1350,2400]);assert.equal(high.svg,rendered.svg);
  const preview=await Exporter.renderStory(story,{format:'svg',createCanvas:canvas,imageLoader:async()=>({width:200,height:100,naturalWidth:200,naturalHeight:100}),imageToDataURL:()=> 'data:image/jpeg;base64,Y292ZXI='});
  assert.equal(preview.canvas,null);assert.equal(preview.svg.includes('chart.fm'),true);assert.equal(preview.svg,rendered.svg);
});
test('rasterizing a resolved Story SVG preserves embedded covers and standard/high output sizes',async()=>{
  const svg='<svg><image href="data:image/png;base64,already-resolved"/></svg>',drawn=[],created=[];
  const makeCanvas=()=>{const target=canvas();created.push(target);return target};
  const standard=await Exporter.rasterizeStorySVG(svg,{createCanvas:makeCanvas,rasterize:async(source,target)=>drawn.push({source,width:target.width,height:target.height})});
  const high=await Exporter.rasterizeStorySVG(svg,{quality:'high',createCanvas:makeCanvas,rasterize:async(source,target)=>drawn.push({source,width:target.width,height:target.height})});
  assert.deepEqual(drawn,[{source:svg,width:900,height:1600},{source:svg,width:1350,height:2400}]);
  assert.deepEqual([standard.layout.width,standard.layout.height],[900,1600]);assert.deepEqual([high.layout.width,high.layout.height],[1350,2400]);
  assert.equal(created.length,2);assert.equal(standard.missing,0);assert.equal(high.missing,0);
});
