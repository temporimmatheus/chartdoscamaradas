const test=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');
const Core=require('../chart-core.js');
class Element {
  constructor(tag='div'){this.tag=tag;this.children=[];this.attrs={};this.dataset={};this.events={};this._value='';this.hidden=false;this.disabled=false;this.style={setProperty(){}};this.clientWidth=300;this.clientHeight=260;this.offsetWidth=300;this.offsetHeight=300;this.scrollLeft=0;this.scrollTop=0;}
  set value(v){this._value=String(v)} get value(){return this._value}
  setAttribute(k,v){this.attrs[k]=String(v)}getAttribute(k){return this.attrs[k]??null}removeAttribute(k){delete this.attrs[k]}
  getBoundingClientRect(){return {left:0,top:0}}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn)}
  emit(k,extra={}){for(const fn of this.events[k]||[])fn({target:this,preventDefault(){},...extra})}
  append(...nodes){for(const node of nodes){if(node.tag==='#fragment'){this.append(...[...node.children]);node.children=[];}else{node.remove?.();node.parent=this;this.children.push(node)}}}
  replaceChildren(...nodes){for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes)}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null}}
  focus(options){this.focused=true;this.focusOptions=options}click(){this.clicked=(this.clicked||0)+1;this.emit('click')}showModal(){this.open=true}close(){this.open=false;this.emit('close')}
}
const tick=()=>new Promise(setImmediate);
const albums=count=>Array.from({length:count},(_,i)=>({rank:i+1,name:`Album ${i}`,artist:'Artist',image:'',url:'',playcount:4}));
function app(exporter,navigatorOptions={}){
  const html=fs.readFileSync(require.resolve('../index.html'),'utf8'),els={};
  for(const match of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*\bid="([^"]+)"[^>]*)>/g)){
    const element=new Element(match[1]);element.hidden=/\bhidden\b/.test(match[2]);els[match[3]]=element;
  }
  const presets=[3,5,10].map(n=>{const b=new Element('button');b.dataset.size=String(n);return b});
  const pending=[],storyPending=[],createdElements=[],window=new Element('window');window.scrollX=0;window.scrollY=0;window.scrollCalls=[];window.scrollTo=(x,y)=>{window.scrollCalls.push([x,y]);window.scrollX=x;window.scrollY=y};
  const body=new Element('body');
  const preferenceWrites=[];
  window.location={href:'https://example.com/chart'};
  const context={ChartCore:Core,ChartZoom:require('../chart-zoom.js'),LastfmClient:{createClient:()=>({getAlbums:config=>new Promise((resolve,reject)=>pending.push({config,resolve,reject})),
    getStoryData:config=>new Promise((resolve,reject)=>storyPending.push({config,resolve,reject}))})},
    ChartExporter:exporter||{},document:{body,getElementById:id=>els[id],querySelectorAll:()=>presets,createElement:tag=>{const element=new Element(tag);createdElements.push(element);return element},createDocumentFragment:()=>new Element('#fragment')},
    localStorage:{getItem:()=>null,setItem:(key,value)=>preferenceWrites.push([key,value])},window,navigator:navigatorOptions,URL,AbortController,DOMException,Intl,console,File,Blob};
  vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../script.js'),'utf8'),context);
  els.username.value='user';return {els,pending,storyPending,presets,window,body,preferenceWrites,createdElements,context};
}
async function generate(a,count=25){a.els['chart-form'].emit('submit');assert.ok(a.pending.length);a.pending.at(-1).resolve({albums:albums(count),total:count});await tick();}
const storyData=(tag='Story')=>({topArtists:Array.from({length:5},(_,i)=>({name:`${tag} artist ${i+1}`,playcount:String(50-i)})),
  topTracks:Array.from({length:10},(_,i)=>({name:`${tag} track ${i+1}`,artist:{name:`Artist ${i+1}`},playcount:String(20-i)})),totalScrobbles:4321});
function zoomTo(a,percent=150){
  const viewport=a.els['chart-container'];
  const pointer=(type,id,x,y)=>viewport.emit(type,{pointerId:id,pointerType:'touch',button:0,clientX:x,clientY:y});
  const secondX=50+percent;
  pointer('pointerdown',1,50,50);pointer('pointerdown',2,150,50);pointer('pointermove',2,secondX,50);
  pointer('pointerup',1,50,50);pointer('pointerup',2,secondX,50);
}
function zoomByKey(a,key){a.els['chart-container'].emit('keydown',{key,preventDefault(){this.defaultPrevented=true}})}
test('generate reveals the grid, hides the empty state, and enables download',async()=>{
  const a=app();await generate(a);
  assert.equal(a.els['chart-grid'].hidden,false);assert.equal(a.els['empty-state'].hidden,true);
  assert.equal(a.els['chart-grid'].children.length,25);assert.equal(a.els['export-btn'].disabled,false);
  assert.equal(a.els['chart-user'].textContent,'@user');
});
test('keyboard zoom is available on the chart without visual controls',async()=>{
  const a=app();
  await generate(a,1);
  zoomByKey(a,'+');assert.equal(a.els['chart-grid'].style.transform,'scale(1.25)');
});
test('album details freeze page scroll and restore position, zoom and trigger focus on close',async()=>{
  const a=app();await generate(a,1);
  zoomTo(a);
  a.els['chart-container'].scrollLeft=38;a.els['chart-container'].scrollTop=22;
  a.window.scrollX=24;a.window.scrollY=860;
  a.body.style.position='relative';a.body.style.top='2px';a.body.style.left='3px';a.body.style.width='98%';
  const trigger=a.els['chart-grid'].children[0].children[0];trigger.click();
  assert.equal(a.els['album-dialog'].open,true);
  assert.equal(a.body.style.position,'fixed');assert.equal(a.body.style.top,'-860px');
  assert.equal(a.els['chart-grid'].style.transform,'scale(1.5)');assert.equal(a.els['chart-container'].scrollLeft,38);assert.equal(a.els['chart-container'].scrollTop,22);
  a.els['close-dialog'].click();
  assert.equal(a.els['album-dialog'].open,false);
  assert.equal(a.body.style.position,'relative');assert.equal(a.body.style.top,'2px');assert.equal(a.body.style.left,'3px');assert.equal(a.body.style.width,'98%');
  assert.deepEqual(a.window.scrollCalls,[[24,860],[24,860]]);
  assert.equal(trigger.focused,true);assert.equal(trigger.focusOptions.preventScroll,true);
  assert.equal(a.els['chart-grid'].style.transform,'scale(1.5)');assert.equal(a.els['chart-container'].scrollLeft,38);assert.equal(a.els['chart-container'].scrollTop,22);
});
test('older results cannot replace the currently selected period',async()=>{
  const a=app();a.els['chart-form'].emit('submit');a.els.period.value='7day';a.els.period.emit('change');
  a.pending[1].resolve({albums:[{...albums(1)[0],name:'Weekly'}]});await tick();
  a.pending[0].resolve({albums:[{...albums(1)[0],name:'Monthly'}]});await tick();
  const button=a.els['chart-grid'].children[0].children[0];
  assert.equal(button.children[2].textContent,'Weekly');assert.match(a.els['chart-meta'].textContent,/7 dias/);
});
test('duplicate submit is deduplicated even without native disabled-button handling',()=>{
  const a=app();a.els['chart-form'].emit('submit');a.els['chart-form'].emit('submit');assert.equal(a.pending.length,1);
});
test('an empty response keeps download disabled and explains the empty chart',async()=>{
  const a=app();await generate(a,0);assert.equal(a.els['export-btn'].disabled,true);assert.equal(a.els['empty-state'].hidden,false);assert.equal(a.els['chart-grid'].hidden,true);
  assert.equal(a.els['chart-grid'].style.transform,'scale(1)');
});
test('failed generation preserves the previous chart while preventing stale export',async()=>{
  const a=app();await generate(a);a.els.period.value='7day';a.els.period.emit('change');a.pending.at(-1).reject(new Error('offline'));await tick();
  assert.equal(a.els['chart-grid'].children.length,25);assert.equal(a.els['chart-user'].textContent,'@user');
  assert.equal(a.els['export-btn'].disabled,true);assert.equal(a.els.error.hidden,false);assert.equal(a.pending.length,2);
  assert.equal(a.els['chart-grid'].style.transform,'scale(1)');
});
test('a successful replacement chart resets zoom, but a failed request does not',async()=>{
  const a=app();await generate(a,1);zoomTo(a);a.els['chart-container'].scrollLeft=38;a.els['chart-container'].scrollTop=22;
  assert.equal(a.els['chart-grid'].style.transform,'scale(1.5)');
  a.els.period.value='7day';a.els.period.emit('change');a.pending.at(-1).resolve({albums:albums(1),total:1});await tick();
  assert.equal(a.els['chart-grid'].style.transform,'scale(1)');assert.equal(a.els['chart-container'].scrollLeft,0);assert.equal(a.els['chart-container'].scrollTop,0);
  zoomTo(a);a.els['chart-container'].scrollLeft=44;a.els.period.value='1month';a.els.period.emit('change');a.pending.at(-1).reject(new Error('offline'));await tick();
  assert.equal(a.els['chart-grid'].style.transform,'scale(1.5)');assert.equal(a.els['chart-grid'].children[0].children[0].children[2].textContent,'Album 0');
  assert.equal(a.els['chart-container'].scrollLeft,44);
});
test('zoom does not alter chart parameters passed to PNG export',async()=>{
  let exportedSnapshot,exportedCanvas;
  const exporter={render:async snapshot=>{exportedSnapshot=snapshot;return {canvas:{width:1200,height:1200},missing:0}},
    toBlob:async canvas=>{exportedCanvas={width:canvas.width,height:canvas.height};return new Blob(['PNG'],{type:'image/png'})}};
  const a=app(exporter);await generate(a,7);zoomTo(a,200);
  a.els['export-btn'].click();await tick();await tick();
  assert.equal(exportedSnapshot.cols,5);assert.equal(exportedSnapshot.rows,5);assert.equal(exportedSnapshot.albums.length,7);
  assert.deepEqual(exportedCanvas,{width:1200,height:1200});
  assert.deepEqual(Core.exportLayout(exportedSnapshot.cols,exportedSnapshot.rows,'standard'),Core.exportLayout(5,5,'standard'));
});
test('zoom scale is not persisted between sessions',async()=>{
  const a=app();await generate(a,1);zoomTo(a,200);
  assert.ok(a.preferenceWrites.length>0);
  assert.ok(a.preferenceWrites.every(([,value])=>!JSON.parse(value).zoom));
  assert.equal(a.els['chart-grid'].style.transform,'scale(2)');
});
test('changing identity disables exporting the previous user and cancels pending responses',async()=>{
  const a=app();await generate(a);a.els.username.value='different';a.els.username.emit('input');
  assert.equal(a.els['export-btn'].disabled,true);assert.equal(a.els['chart-user'].textContent,'@user');
});
test('growing the grid requests the required number of albums',async()=>{
  const a=app();await generate(a);a.els.cols.value='6';a.els.rows.value='6';a.els.cols.emit('change');
  assert.equal(a.pending.at(-1).config.limit,36);a.pending.at(-1).resolve({albums:albums(36)});await tick();
  assert.equal(a.els['chart-grid'].children.length,36);
});
test('invalid dimension changes cannot bypass the limit or enable export',async()=>{
  const a=app();await generate(a);a.els.cols.value='21';a.els.cols.emit('change');assert.equal(a.pending.length,1);assert.equal(a.els['export-btn'].disabled,true);assert.equal(a.els.error.hidden,false);
});
test('site sharing uses native share and clipboard fallback',async()=>{
  let shared, copied;
  const a=app(undefined,{share:async data=>{shared=data},clipboard:{writeText:async value=>{copied=value}}});
  a.els['site-share-btn'].emit('click');await tick();
  assert.equal(shared.title,'chart generator');
  assert.equal(shared.text,'Crie seu chart com seus discos mais ouvidos no Last.fm.');
  assert.equal(shared.url,'https://example.com/chart');
  assert.equal(copied,undefined);
  const fallback=app(undefined,{clipboard:{writeText:async value=>{copied=value}}});
  fallback.els['site-share-btn'].emit('click');await tick();
  assert.equal(copied,'https://example.com/chart');
  assert.equal(fallback.els.status.textContent,'Link copiado.');
});
test('sharing starts a new export without downloading first',async()=>{
  let resolve,renders=0;const a=app({render:()=>{renders++;return new Promise(r=>{resolve=r})},toBlob:async()=>new Blob(['PNG'],{type:'image/png'})});
  await generate(a);
  assert.equal(a.els['share-btn'].disabled,false);
  a.els['share-btn'].emit('click');
  assert.equal(renders,1);
  assert.equal(a.els['settings-fields'].disabled,true);
  resolve({canvas:{width:10,height:10},missing:0});await tick();await tick();
  assert.equal(a.els['settings-fields'].disabled,false);
});
test('chart sharing uses the latest generated 3x3, 5x5, and 10x10 snapshots',async()=>{
  const snapshots=[],shared=[];
  const exporter={render:async snapshot=>{
    snapshots.push({...snapshot,albums:snapshot.albums.map(album=>({...album}))});
    const layout=Core.exportLayout(snapshot.cols,snapshot.rows,'standard');
    const token=JSON.stringify({cols:snapshot.cols,rows:snapshot.rows,width:layout.width,height:layout.height,
      first:snapshot.albums[0].name,last:snapshot.albums.at(-1).name});
    return {canvas:{width:layout.width,height:layout.height,token},missing:0};
  },toBlob:async canvas=>new Blob([canvas.token],{type:'image/png'})};
  const a=app(exporter,{share:async data=>shared.push(data),canShare:()=>true});
  await generate(a,25);
  for (const size of [5,3,5,10]) {
    if (Number(a.els.cols.value) !== size) {
      const previousRequests=a.pending.length, previousExports=snapshots.length;
      a.presets.find(button=>button.dataset.size===String(size)).click();
      assert.equal(a.pending.length,previousRequests+1);
      assert.equal(a.pending.at(-1).config.limit,size*size);
      assert.equal(a.els['share-btn'].disabled,true);
      a.els['share-btn'].click();
      await tick();
      assert.equal(snapshots.length,previousExports,'the previous chart must not be shared while the new grid is loading');
      a.pending.at(-1).resolve({albums:albums(size*size).map((album,index)=>({...album,name:`Grid ${size} Album ${index+1}`})),total:size*size});
      await tick();
    }
    a.els['share-btn'].click();
    await tick();await tick();
    const snapshot=snapshots.at(-1), payload=shared.at(-1), file=payload.files[0];
    assert.equal(snapshot.cols,size);assert.equal(snapshot.rows,size);assert.equal(snapshot.albums.length,size*size);
    assert.equal(file.name,`lastfm-user-1month-${size}x${size}.png`);assert.equal(file.type,'image/png');
    const layout=Core.exportLayout(size,size,'standard');
    assert.deepEqual(JSON.parse(await file.text()),{cols:size,rows:size,width:layout.width,height:layout.height,
      first:snapshot.albums[0].name,last:snapshot.albums.at(-1).name});
  }
  assert.equal(shared.length,4);
});
test('unsupported image sharing downloads the generated chart instead of sharing generic content',async()=>{
  let shareCalls=0,renderedSnapshot;
  const exporter={render:async snapshot=>{renderedSnapshot=snapshot;return {canvas:{width:123,height:456},missing:0}},toBlob:async()=>new Blob(['current-chart-png'],{type:'image/png'})};
  const a=app(exporter,{share:async()=>{shareCalls++},canShare:()=>false});
  await generate(a,9);a.els.cols.value=a.els.rows.value='3';a.els.cols.emit('change');
  a.pending.at(-1).resolve({albums:albums(9).map((album,index)=>({...album,name:`Current ${index+1}`})),total:9});await tick();
  a.els['share-btn'].click();await tick();await tick();
  const download=a.createdElements.filter(element=>element.tag==='a').at(-1);
  assert.equal(shareCalls,0);assert.equal(renderedSnapshot.cols,3);assert.equal(renderedSnapshot.rows,3);
  assert.match(download.href,/^blob:/);assert.equal(download.download,'lastfm-user-1month-3x3.png');assert.equal(download.clicked,1);
  assert.match(a.els.status.textContent,/PNG baixado/);
  const desktop=app(exporter);await generate(desktop,25);desktop.els['share-btn'].click();await tick();await tick();
  const desktopDownload=desktop.createdElements.filter(element=>element.tag==='a').at(-1);
  assert.equal(desktopDownload.download,'lastfm-user-1month-5x5.png');assert.equal(desktopDownload.clicked,1);
  assert.match(desktop.els.status.textContent,/PNG baixado/);
});
test('Story and classic PNG exports coexist without changing the classic chart',async()=>{
  let classicSnapshot,storySnapshot;
  const exporter={render:async snapshot=>{classicSnapshot=snapshot;return {canvas:{width:1000,height:1500},missing:0}},
    renderStory:async snapshot=>{storySnapshot=snapshot;const layout=Core.storyLayout('standard');return {svg:'<svg></svg>',canvas:{width:layout.width,height:layout.height},layout,missing:0}},
    toBlob:async canvas=>new Blob([`${canvas.width}x${canvas.height}`],{type:'image/png'})};
  const a=app(exporter);await generate(a,25);
  const storyRequest=a.context.window.ChartStory.generate({featuredCount:3});
  assert.equal(a.storyPending.at(-1).config.username,'user');assert.equal(a.storyPending.at(-1).config.period,'1month');
  a.storyPending.at(-1).resolve(storyData());
  const story=await storyRequest;
  assert.equal(story.version,1);assert.equal(story.kind,'story-summary');assert.equal(story.topArtists.length,5);
  assert.equal(story.topTracks.length,10);assert.equal(story.totalScrobbles,4321);assert.equal(story.featuredAlbums.length,3);
  story.topArtists[0].name='mutated';assert.equal(a.context.window.ChartStory.getSnapshot().topArtists[0].name,'Story artist 1');
  const exported=await a.context.window.ChartStory.exportPNG();
  assert.equal(exported.filename,'lastfm-user-1month-recap.png');assert.deepEqual(exported.layout,Core.storyLayout('standard'));
  assert.equal(storySnapshot.username,'user');assert.equal(storySnapshot.featuredAlbums.length,3);
  a.els['export-btn'].click();await tick();await tick();
  assert.equal(classicSnapshot.cols,5);assert.equal(classicSnapshot.rows,5);assert.equal(classicSnapshot.albums.length,25);
  assert.equal(a.els['chart-grid'].children.length,25);
});
test('Story data uses requested user and period and input changes invalidate its snapshot',async()=>{
  const a=app();await generate(a,25);
  const request=a.context.window.ChartStory.generate({username:'other-user',period:'7day',featuredCount:4});
  assert.equal(a.pending.at(-1).config.limit,4);assert.equal(a.pending.at(-1).config.username,'other-user');
  assert.equal(a.storyPending.at(-1).config.username,'other-user');assert.equal(a.storyPending.at(-1).config.period,'7day');
  a.pending.at(-1).resolve({albums:albums(4),total:4});a.storyPending.at(-1).resolve(storyData('Weekly'));const snapshot=await request;
  assert.equal(snapshot.username,'other-user');assert.equal(snapshot.period,'7day');assert.equal(snapshot.featuredAlbums.length,4);
  a.els.username.value='edited-user';a.els.username.emit('input');
  assert.equal(a.context.window.ChartStory.getSnapshot(),null);
});
test('changing the selected period invalidates the previous Story snapshot',async()=>{
  const a=app();await generate(a,25);
  const request=a.context.window.ChartStory.generate();a.storyPending.at(-1).resolve(storyData());await request;
  a.els.period.value='7day';a.els.period.emit('change');
  assert.equal(a.context.window.ChartStory.getSnapshot(),null);
  a.pending.at(-1).resolve({albums:albums(25),total:25});await tick();
});
test('new Story generation cancels and rejects stale results',async()=>{
  const a=app();await generate(a,25);
  const oldRequest=a.context.window.ChartStory.generate();const oldPending=a.storyPending.at(-1);
  const oldRejected=assert.rejects(oldRequest,{name:'AbortError'});
  const currentRequest=a.context.window.ChartStory.generate();const currentPending=a.storyPending.at(-1);
  assert.equal(oldPending.config.signal.aborted,true);
  currentPending.resolve(storyData('Current'));
  assert.equal((await currentRequest).topArtists[0].name,'Current artist 1');
  oldPending.resolve(storyData('Stale'));await oldRejected;
  assert.equal(a.context.window.ChartStory.getSnapshot().topArtists[0].name,'Current artist 1');
});
test('format selector swaps the settings and preview, exports Story, and restores the classic chart',async()=>{
  let renderedStory,exportQuality;
  const exporter={render:async snapshot=>({canvas:{width:900,height:900},missing:0}),
    renderStory:async (snapshot,options)=>{renderedStory=snapshot;if(options.format!=='svg')exportQuality=options.quality;const canvas=new Element('canvas');canvas.width=900;canvas.height=1600;return {svg:'<svg></svg>',canvas,layout:Core.storyLayout('standard'),missing:0}},
    toBlob:async canvas=>new Blob([`${canvas.width}x${canvas.height}`],{type:'image/png'})};
  const a=app(exporter);await generate(a,25);a.els['chart-container'].scrollLeft=42;
  const classicGrid=a.els['chart-grid'];
  a.els['format-story'].click();
  assert.equal(a.els['classic-options'].hidden,true);assert.equal(a.els['format-story'].getAttribute('aria-pressed'),'true');
  assert.equal(a.els['chart-stage'].hidden,true);assert.equal(a.els['story-stage'].hidden,false);
  a.els['chart-form'].emit('submit');assert.equal(a.storyPending.length,1);a.storyPending[0].resolve(storyData());await tick();await tick();
  assert.equal(a.els['story-stage'].children[0].tag,'img');assert.match(a.els['story-stage'].children[0].alt,/recap de @user/);assert.match(a.els['story-stage'].children[0].src,/^blob:/);
  assert.equal(a.els['export-btn'].disabled,false);assert.equal(renderedStory.featuredAlbums.length,5);
  a.els['export-btn'].click();await tick();await tick();
  assert.equal(exportQuality,'high');
  assert.match(a.createdElements.at(-1).download,/recap\.png$/);
  a.els['format-classic'].click();
  assert.equal(a.els['classic-options'].hidden,false);assert.equal(a.els['chart-stage'].hidden,false);
  assert.equal(a.els['chart-grid'],classicGrid);assert.equal(a.els['chart-grid'].children.length,25);
  assert.equal(a.els['chart-container'].scrollLeft,42);
  assert.equal(a.els['format-classic'].getAttribute('aria-pressed'),'true');
});
test('Story mode reports insufficient lists and keeps export unavailable',async()=>{
  const a=app({renderStory:async()=>{throw new Error('must not render incomplete data')}});await generate(a,25);
  a.els['format-story'].click();a.els['chart-form'].emit('submit');
  a.storyPending[0].resolve({topArtists:storyData().topArtists.slice(0,3),topTracks:storyData().topTracks,totalScrobbles:42});
  await tick();await tick();
  assert.match(a.els.error.textContent,/dados suficientes/);assert.equal(a.els['export-btn'].disabled,true);
  assert.equal(a.els['story-stage'].children[0],a.els['story-empty']);
});
test('Story period changes cancel prior work and allow the newest rapid request to win',async()=>{
  const a=app({renderStory:async snapshot=>({svg:`<svg>${snapshot.topArtists[0].name}</svg>`,canvas:null,layout:Core.storyLayout('standard'),missing:0})});a.els['format-story'].click();a.els['chart-form'].emit('submit');
  assert.equal(a.storyPending.length,1);
  a.els.period.value='7day';a.els.period.emit('change');
  assert.equal(a.storyPending.length,2);assert.equal(a.storyPending[0].config.signal.aborted,true);
  a.els.period.value='3month';a.els.period.emit('change');
  assert.equal(a.storyPending.length,3);assert.equal(a.storyPending[1].config.signal.aborted,true);
  a.pending[2].resolve({albums:albums(5),total:5});a.storyPending[2].resolve(storyData('Newest'));await tick();await tick();
  a.pending[0].resolve({albums:albums(5),total:5});a.storyPending[0].resolve(storyData('Oldest'));await tick();
  a.pending[1].resolve({albums:albums(5),total:5});a.storyPending[1].resolve(storyData('Middle'));await tick();
  assert.match(a.els['story-stage'].children[0]?.alt||a.els.error.textContent,/Newest artist 1/);
  assert.equal(a.els['export-btn'].disabled,false);
});
test('changing user during Story work hides the old identity and exports only the replacement',async()=>{
  const a=app({renderStory:async snapshot=>({svg:`<svg>${snapshot.username}</svg>`,canvas:null,layout:Core.storyLayout('standard'),missing:0})});
  a.els['format-story'].click();a.els['chart-form'].emit('submit');
  a.els.username.value='different-user';a.els.username.emit('input');
  assert.equal(a.storyPending[0].config.signal.aborted,true);assert.equal(a.els['export-btn'].disabled,true);
  a.els['chart-form'].emit('submit');assert.equal(a.storyPending[1].config.username,'different-user');
  a.pending[1].resolve({albums:albums(5),total:5});a.storyPending[1].resolve(storyData('New user'));await tick();await tick();
  a.pending[0].resolve({albums:albums(5),total:5});a.storyPending[0].resolve(storyData('Old user'));await tick();
  assert.match(a.els['story-stage'].children[0].alt,/different-user/);
  assert.equal(a.els['export-btn'].disabled,false);
});
test('canceling Story generation unlocks controls and a new request can complete',async()=>{
  const a=app({renderStory:async snapshot=>({svg:`<svg>${snapshot.topArtists[0].name}</svg>`,canvas:null,layout:Core.storyLayout('standard'),missing:0})});a.els['format-story'].click();a.els['chart-form'].emit('submit');
  const first=a.storyPending[0];a.els['cancel-export'].click();
  assert.equal(first.config.signal.aborted,true);assert.equal(a.els['fetch-btn'].disabled,false);
  a.els['chart-form'].emit('submit');assert.equal(a.storyPending.length,2);
  a.pending[1].resolve({albums:albums(5),total:5});a.storyPending[1].resolve(storyData('After cancel'));await tick();await tick();
  assert.match(a.els['story-stage'].children[0]?.alt||a.els.error.textContent,/After cancel artist 1/);
});
test('failed same-identity Story refresh preserves the last valid preview and export snapshot',async()=>{
  const exporter={renderStory:async snapshot=>({svg:`<svg>${snapshot.topArtists[0].name}</svg>`,canvas:null,layout:Core.storyLayout('standard'),missing:0}),
    rasterizeStorySVG:async(svg,{quality})=>({canvas:{width:quality==='high'?1350:900,height:quality==='high'?2400:1600},layout:Core.storyLayout(quality),missing:0}),
    toBlob:async canvas=>new Blob([`${canvas.width}x${canvas.height}`],{type:'image/png'})};
  const a=app(exporter);a.els['format-story'].click();a.els['chart-form'].emit('submit');a.pending[0].resolve({albums:albums(5),total:5});a.storyPending[0].resolve(storyData('Valid'));await tick();await tick();
  const image=a.els['story-stage'].children[0],src=image.src;a.els['retry-btn'].click();a.storyPending[1].reject(new Error('offline'));await tick();
  assert.equal(a.els['story-stage'].children[0],image);assert.equal(image.src,src);assert.equal(a.els['export-btn'].disabled,false);
  assert.equal(a.context.window.ChartStory.getSnapshot().topArtists[0].name,'Valid artist 1');
  assert.match(a.els.status.textContent,/última versão válida/);
});
test('Story preview, download and share reuse one resolved SVG instead of loading covers again',async()=>{
  const rasterized=[],shared=[];let imageLoads=0;
  const exporter={renderStory:async()=>{imageLoads+=5;return {svg:'<svg><image href="data:image/png;base64,cover"/></svg>',canvas:null,layout:Core.storyLayout('standard'),missing:0}},
    rasterizeStorySVG:async(svg,{quality})=>{rasterized.push({svg,quality});return {canvas:{width:quality==='high'?1350:900,height:quality==='high'?2400:1600},layout:Core.storyLayout(quality),missing:0}},
    toBlob:async canvas=>new Blob([`${canvas.width}x${canvas.height}`],{type:'image/png'})};
  const a=app(exporter,{share:async payload=>shared.push(payload),canShare:()=>true});a.els['format-story'].click();a.els['chart-form'].emit('submit');a.pending[0].resolve({albums:albums(5),total:5});a.storyPending[0].resolve(storyData());await tick();await tick();
  a.els['export-btn'].click();await tick();await tick();a.els['share-btn'].click();await tick();await tick();
  assert.equal(imageLoads,5);assert.equal(rasterized.length,2);assert.deepEqual(rasterized.map(item=>item.svg),['<svg><image href="data:image/png;base64,cover"/></svg>','<svg><image href="data:image/png;base64,cover"/></svg>']);
  assert.ok(rasterized.every(item=>item.quality==='high'));assert.equal(shared.length,1);assert.equal(shared[0].files[0].type,'image/png');
});
test('export is exclusive, preserves identity, and enables download',async()=>{
  let resolve,renders=0;const a=app({render:()=>{renders++;return new Promise(r=>{resolve=r})},toBlob:async()=>new Blob(['PNG'],{type:'image/png'})});
  await generate(a);a.els['export-btn'].emit('click');a.els['export-btn'].emit('click');
  assert.equal(renders,1);assert.equal(a.els['settings-fields'].disabled,true);
  resolve({canvas:{width:10,height:10},missing:0});await tick();await tick();
  assert.equal(a.els['share-btn'].disabled,false);assert.equal(a.els['settings-fields'].disabled,false);
  a.window.emit('pagehide');
});
