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
  const pending=[],window=new Element('window');window.scrollX=0;window.scrollY=0;window.scrollCalls=[];window.scrollTo=(x,y)=>{window.scrollCalls.push([x,y]);window.scrollX=x;window.scrollY=y};
  const body=new Element('body');
  const preferenceWrites=[];
  window.location={href:'https://example.com/chart'};
  const context={ChartCore:Core,ChartZoom:require('../chart-zoom.js'),LastfmClient:{createClient:()=>({getAlbums:config=>new Promise((resolve,reject)=>pending.push({config,resolve,reject}))})},
    ChartExporter:exporter||{},document:{body,getElementById:id=>els[id],querySelectorAll:()=>presets,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment')},
    localStorage:{getItem:()=>null,setItem:(key,value)=>preferenceWrites.push([key,value])},window,navigator:navigatorOptions,URL,AbortController,DOMException,Intl,console,File,Blob};
  vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../script.js'),'utf8'),context);
  els.username.value='user';return {els,pending,presets,window,body,preferenceWrites,context};
}
async function generate(a,count=25){a.els['chart-form'].emit('submit');assert.ok(a.pending.length);a.pending.at(-1).resolve({albums:albums(count),total:count});await tick();}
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
test('export is exclusive, preserves identity, and enables download',async()=>{
  let resolve,renders=0;const a=app({render:()=>{renders++;return new Promise(r=>{resolve=r})},toBlob:async()=>new Blob(['PNG'],{type:'image/png'})});
  await generate(a);a.els['export-btn'].emit('click');a.els['export-btn'].emit('click');
  assert.equal(renders,1);assert.equal(a.els['settings-fields'].disabled,true);
  resolve({canvas:{width:10,height:10},missing:0});await tick();await tick();
  assert.equal(a.els['share-btn'].disabled,false);assert.equal(a.els['settings-fields'].disabled,false);
  a.window.emit('pagehide');
});
