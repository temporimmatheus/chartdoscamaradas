const test=require('node:test');
const assert=require('node:assert/strict');
const Zoom=require('../chart-zoom.js');

class Target {
  constructor({width=200,height=120,contentWidth=200,contentHeight=300}={}){
    this.listeners={};this.style={};this.dataset={};this.clientWidth=width;this.clientHeight=height;
    this.offsetWidth=contentWidth;this.offsetHeight=contentHeight;this.scrollLeft=0;this.scrollTop=0;
    this.captures=new Set();this.parent=null;
  }
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn)}
  removeEventListener(type,fn){this.listeners[type]=(this.listeners[type]||[]).filter(listener=>listener!==fn)}
  listenerCount(){return Object.values(this.listeners).reduce((sum,list)=>sum+list.length,0)}
  emit(type,event={}){for(const fn of this.listeners[type]||[])fn({preventDefault(){},stopImmediatePropagation(){},...event})}
  getBoundingClientRect(){return {left:0,top:0}}
  setPointerCapture(id){this.captures.add(id)}
  releasePointerCapture(id){this.captures.delete(id)}
  dispatchClick({detail=1,pointerId=-1}={}){
    let stopped=false;
    const event={detail,pointerId,preventDefault(){this.defaultPrevented=true},stopImmediatePropagation(){stopped=true}};
    this.parent?.emit('click',event);
    if(!stopped)this.emit('click',event);
    return {...event,stopped};
  }
}
function create({available=true,eventTarget=new Target()}={}){
  const viewport=new Target(),stage=new Target(),content=new Target();
  const zoom=Zoom.createZoom({viewport,stage,content,available,eventTarget});
  return {viewport,stage,content,zoom,eventTarget};
}
function pointer(target,type,id,x,y){target.emit(type,{pointerId:id,pointerType:'touch',button:0,clientX:x,clientY:y})}
function endPointer(target,id){target.emit('pointerup',{pointerId:id});target.releasePointerCapture(id);target.emit('lostpointercapture',{pointerId:id})}
function pinchTo(a,scale){const distance=100*scale/a.zoom.scale;pointer(a.viewport,'pointerdown',1,50,50);pointer(a.viewport,'pointerdown',2,150,50);pointer(a.viewport,'pointermove',2,50+distance,50);endPointer(a.viewport,1);endPointer(a.viewport,2)}
function albumSelection(viewport){
  const album=new Target();album.parent=viewport;let selected=0;
  album.addEventListener('click',()=>{selected++});
  return {album,get selected(){return selected}};
}

test('zoom initializes at its minimum without a chart and supports keyboard enlargement',()=>{
  const a=create({available:false});
  assert.equal(a.zoom.scale,1);
  assert.equal(a.content.style.transform,'scale(1)');
  assert.equal(a.viewport.style.touchAction,'pan-x pan-y');
  a.zoom.setAvailable(true);a.viewport.emit('keydown',{key:'+'});assert.equal(a.zoom.scale,1.25);
  a.zoom.setAvailable(false);assert.equal(a.zoom.scale,1);
});

test('pinch changes scale from 100 to 300 percent within the supported range',()=>{
  const a=create();
  pinchTo(a,4);assert.equal(a.zoom.scale,3);
  pinchTo(a,.2);assert.equal(a.zoom.scale,1);
});

test('new chart reset returns scale and internal navigation to the initial position',()=>{
  const a=create();pinchTo(a,1.5);a.viewport.scrollLeft=70;a.viewport.scrollTop=35;
  a.zoom.reset();
  assert.equal(a.zoom.scale,1);assert.equal(a.viewport.scrollLeft,0);assert.equal(a.viewport.scrollTop,0);
});

test('pinch scales around its moving center and cancellation clears active pointers',()=>{
  const a=create();
  pointer(a.viewport,'pointerdown',1,50,50);pointer(a.viewport,'pointerdown',2,150,50);
  pointer(a.viewport,'pointermove',2,250,50);
  assert.equal(a.zoom.scale,2);
  assert.equal(a.viewport.scrollLeft,50);
  pointer(a.viewport,'pointermove',2,550,50);
  assert.equal(a.zoom.scale,3);
  pointer(a.viewport,'pointermove',2,60,50);
  assert.equal(a.zoom.scale,1);assert.equal(a.viewport.scrollLeft,0);assert.equal(a.viewport.scrollTop,0);
  a.viewport.emit('pointercancel',{pointerId:1});
  pointer(a.viewport,'pointermove',2,300,50);
  assert.equal(a.zoom.scale,1);
  a.viewport.emit('click');
});

test('zoom geometry uses the center and clamps focal points at both viewport edges',()=>{
  for(const centerX of [20,100,180]){
    const a=create();a.content.offsetWidth=400;
    const first=centerX-10,second=centerX+10;
    pointer(a.viewport,'pointerdown',1,first,60);pointer(a.viewport,'pointerdown',2,second,60);
    pointer(a.viewport,'pointermove',1,centerX-20,60);pointer(a.viewport,'pointermove',2,centerX+20,60);
    assert.equal(a.zoom.scale,2);
    assert.ok(Math.abs(a.viewport.scrollLeft-centerX)<0.001,`focal point ${centerX} moved`);
    a.zoom.destroy();
  }
});

test('scale and scroll extents stay consistent through 100, 200, 300 percent and zoom out',()=>{
  const a=create();a.content.offsetWidth=400;a.content.offsetHeight=300;a.zoom.refresh();
  pinchTo(a,2);
  assert.equal(a.zoom.scale,2);assert.equal(a.stage.style.width,'800px');assert.equal(a.stage.style.height,'600px');
  assert.equal(a.viewport.scrollLeft,50);assert.equal(a.viewport.scrollTop,50);
  pinchTo(a,3);
  assert.equal(a.zoom.scale,3);assert.equal(a.stage.style.width,'1200px');
  a.viewport.scrollLeft=1000;a.viewport.scrollTop=780;pinchTo(a,2.75);
  assert.ok(Math.abs(a.zoom.scale-2.75)<0.001);assert.ok(Math.abs(a.viewport.scrollLeft-900)<0.001);assert.ok(Math.abs(a.viewport.scrollTop-705)<0.001);
  pinchTo(a,1);
  assert.equal(a.zoom.scale,1);
  assert.equal(a.viewport.scrollLeft,0);assert.equal(a.viewport.scrollTop,0);
});

test('a drag at enlarged scale pans the viewport and suppresses the resulting click',()=>{
  const a=create();pinchTo(a,1.25);
  pointer(a.viewport,'pointerdown',1,100,80);pointer(a.viewport,'pointermove',1,75,60);
  assert.equal(a.viewport.scrollLeft,37.5);assert.equal(a.viewport.scrollTop,32.5);
  let prevented=false,stopped=false;
  a.viewport.emit('click',{preventDefault(){prevented=true},stopImmediatePropagation(){stopped=true}});
  assert.equal(prevented,true);assert.equal(stopped,true);
  assert.equal(a.zoom.scale,1.25);
});

test('a completed pinch suppresses its residual click instead of selecting an album',()=>{
  const a=create(),selection=albumSelection(a.viewport);
  pointer(a.viewport,'pointerdown',11,50,50);pointer(a.viewport,'pointerdown',12,150,50);
  pointer(a.viewport,'pointermove',12,250,50);endPointer(a.viewport,11);endPointer(a.viewport,12);
  selection.album.dispatchClick({pointerId:11});
  assert.equal(selection.selected,0);assert.equal(a.viewport.captures.size,0);
  a.zoom.destroy();
});

test('a completed pan suppresses its residual click instead of selecting an album',()=>{
  const a=create(),selection=albumSelection(a.viewport);pinchTo(a,1.25);
  pointer(a.viewport,'pointerdown',21,100,80);pointer(a.viewport,'pointermove',21,70,55);endPointer(a.viewport,21);
  selection.album.dispatchClick({pointerId:21});
  assert.equal(selection.selected,0);assert.equal(a.viewport.captures.size,0);
  a.zoom.destroy();
});

test('pointer cancellation clears gesture resources and the next album click is selectable',()=>{
  const a=create(),selection=albumSelection(a.viewport);
  pointer(a.viewport,'pointerdown',31,50,50);pointer(a.viewport,'pointerdown',32,150,50);
  pointer(a.viewport,'pointermove',32,250,50);
  assert.equal(a.viewport.captures.size,2);
  a.viewport.emit('pointercancel',{pointerId:31});
  assert.equal(a.viewport.captures.size,0);
  pointer(a.viewport,'pointerdown',31,100,80);endPointer(a.viewport,31);
  selection.album.dispatchClick({pointerId:31});
  assert.equal(selection.selected,1);
  a.zoom.destroy();
});

test('keyboard album activation is never consumed by pointer gesture suppression',()=>{
  const a=create(),selection=albumSelection(a.viewport);
  pointer(a.viewport,'pointerdown',41,50,50);pointer(a.viewport,'pointerdown',42,150,50);
  pointer(a.viewport,'pointermove',42,250,50);endPointer(a.viewport,41);endPointer(a.viewport,42);
  selection.album.dispatchClick({detail:0,pointerId:-1});
  assert.equal(selection.selected,1);
  a.zoom.destroy();
});

test('zoom only changes preview transforms and leaves chart data and export layout inputs alone',()=>{
  const a=create();
  const chart={cols:5,rows:5,albums:Array.from({length:25},(_,i)=>({rank:i+1,name:`Album ${i}`}))};
  const original=JSON.stringify(chart);pinchTo(a,2);
  assert.equal(JSON.stringify(chart),original);
  assert.equal(a.content.style.transform,'scale(2)');
  assert.deepEqual({width:a.content.offsetWidth,height:a.content.offsetHeight},{width:200,height:300});
});

test('destroy removes every listener and reinitialization does not duplicate events',()=>{
  const a=create(),initialZoom=a.zoom;
  assert.ok(a.viewport.listenerCount()>0);assert.equal(a.eventTarget.listenerCount(),1);
  initialZoom.destroy();initialZoom.destroy();
  assert.equal(a.viewport.listenerCount(),0);assert.equal(a.eventTarget.listenerCount(),0);
  assert.equal(a.viewport.style.touchAction,'');
  const restarted=Zoom.createZoom({viewport:a.viewport,stage:a.stage,content:a.content,available:true,eventTarget:a.eventTarget});
  assert.ok(a.viewport.listenerCount()>0);pinchTo({...a,zoom:restarted},1.25);assert.equal(restarted.scale,1.25);
  restarted.destroy();
});
