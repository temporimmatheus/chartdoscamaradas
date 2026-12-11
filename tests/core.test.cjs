const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../chart-core.js');

test('all entry points reject out-of-range, missing and fractional dimensions', () => {
  for (const [cols, rows] of [[21,1],[-2,5],[0,5],['',5],[' ',5],[2.8,5],[5,Infinity],[5,'oops']]) {
    assert.throws(() => Core.dimensions(cols, rows));
    assert.throws(() => Core.config({ username:'user', period:'1month', cols, rows }));
    assert.throws(() => Core.exportLayout(cols, rows));
  }
  assert.deepEqual(Core.dimensions('20','20'), {cols:20, rows:20, limit:400});
});
test('every allowed grid fits the output pixel and edge limits', () => {
  for (const quality of ['standard','high']) for (let c=1;c<=20;c++) for (let r=1;r<=20;r++) {
    const layout = Core.exportLayout(c,r,quality);
    assert.ok(layout.width*layout.height <= (quality==='high'?4_000_000:2_000_000));
    assert.ok(Math.max(layout.width,layout.height) <= (quality==='high'?4096:2400));
    assert.ok(layout.width>0 && layout.height>0);
  }
});
test('newer searches invalidate old responses and cancellation invalidates the current one', () => {
  const gate=Core.createRequestGate(), first=gate.start('monthly'), second=gate.start('weekly');
  assert.equal(first.controller.signal.aborted,true);
  assert.equal(gate.isCurrent(first),false); assert.equal(gate.isCurrent(second),true);
  gate.finish(first); assert.equal(gate.active(),second);
  gate.cancel(); assert.equal(gate.isCurrent(second),false);
});
test('configuration identity and filenames use the loaded chart', () => {
  const config=Core.config({username:' User ',period:'7day',cols:'5',rows:'5'});
  assert.equal(Core.matches(config,{...config,username:'user'}),true);
  assert.equal(Core.matches(config,{...config,period:'1month'}),false);
  assert.match(Core.filename(config),/^lastfm-User-7day-5x5\.png$/);
  assert.throws(()=>Core.config({...config,username:'https://last.fm/user/x'}));
  assert.throws(()=>Core.config({...config,period:'invalid'}));
});
test('Story Summary V1 snapshot normalizes and bounds its independent payload',()=>{
  const makeAlbum=index=>({rank:index+1,name:`Album ${index}`,artist:`Artist ${index}`,image:`https://images.example/${index}.jpg`,playcount:'12',url:`https://www.last.fm/music/Artist+${index}/${index}`});
  const snapshot=Core.storySnapshot({username:' Listener ',period:'3month',topArtists:Array.from({length:7},(_,i)=>({name:`Artist ${i}`,playcount:String(10-i),url:`https://www.last.fm/music/Artist+${i}`})),
    topTracks:Array.from({length:12},(_,i)=>({name:`Track ${i}`,artist:{name:'Artist'},playcount:String(i),url:`https://www.last.fm/music/Artist/_/Track+${i}`})),
    totalScrobbles:'247',featuredAlbums:Array.from({length:6},(_,i)=>makeAlbum(i))});
  assert.equal(snapshot.kind,'story-summary');assert.equal(snapshot.version,1);assert.equal(snapshot.username,'Listener');assert.equal(snapshot.period,'3month');
  assert.equal(snapshot.topArtists.length,5);assert.equal(snapshot.topTracks.length,10);assert.equal(snapshot.totalScrobbles,247);assert.equal(snapshot.featuredAlbums.length,5);
  assert.equal(snapshot.topTracks[0].artist,'Artist');assert.equal(snapshot.featuredAlbums[0].image,'https://images.example/0.jpg');
  assert.equal(Core.storyFilename(snapshot),'lastfm-Listener-3month-recap.png');
  for(const quality of ['standard','high']) {
    const layout=Core.storyLayout(quality);
    assert.equal(layout.width*16,layout.height*9);assert.equal(layout.aspectRatio,'9:16');
  }
  assert.throws(()=>Core.storySnapshot({username:'user',period:'1month',totalScrobbles:0,featuredAlbums:[makeAlbum(0),makeAlbum(1)]}),/três capas/);
  assert.throws(()=>Core.storySnapshot({username:'user',period:'1month',totalScrobbles:-1,featuredAlbums:[makeAlbum(0),makeAlbum(1),makeAlbum(2)]}),/Total de scrobbles/);
  assert.equal(Core.exportLayout(3,3,'standard').width,1140,'the classic export layout remains independently available');
});
test('malformed or blocked saved preferences fall back safely', () => {
  assert.equal(Core.readPreferences({getItem(){throw new Error('blocked')}}).cols,5);
  assert.equal(Core.readPreferences({getItem:()=>'{broken'}).period,'1month');
  assert.equal(Core.readPreferences({getItem:()=>JSON.stringify({cols:999,rows:-2,period:'oops',view:'detail'})}).cols,5);
});
test('version 2 preferences restore valid settings and ignore transient or unknown values', () => {
  const saved = { username:'listener', period:'6month', cols:8, rows:4, view:'detail', quality:'high', zoom:2.5, scrollTop:320 };
  const restored = Core.readPreferences({ getItem:key => {
    assert.equal(key, 'chartgen.preferences.v2');
    return JSON.stringify(saved);
  }});
  assert.deepEqual(restored, { username:'listener', period:'6month', cols:8, rows:4, view:'detail', quality:'high' });
});
test('missing and individually invalid saved settings use established defaults', () => {
  const read = value => Core.readPreferences({ getItem:() => JSON.stringify(value) });
  assert.deepEqual(read({}), { username:'', period:'1month', cols:5, rows:5, view:'fit', quality:'standard' });
  assert.deepEqual(read({ username:7, period:'invalid', cols:2.5, rows:0, view:'invalid', quality:'invalid' }),
    { username:'', period:'1month', cols:5, rows:5, view:'fit', quality:'standard' });
});
test('unsafe external links and known missing covers do not enter the UI or export', () => {
  const album=Core.normalizeAlbum({name:'<b>Album</b>',artist:{name:'Artist'},playcount:'12',url:'javascript:alert(1)',image:[{size:'large','#text':'javascript:alert(1)'}]},0);
  assert.equal(album.image,''); assert.equal(album.url,''); assert.equal(album.name,'<b>Album</b>');
  assert.equal(Core.safeURL('https://last.fm.evil.example/a',true),'');
  assert.equal(Core.normalizeAlbum(null,0),null);
});
