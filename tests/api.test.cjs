const test=require('node:test');
const assert=require('node:assert/strict');
const {createClient}=require('../lastfm.js');
const response=top=>({ok:true,json:async()=>({topalbums:top})});
const resourceResponse=(key,value)=>({ok:true,json:async()=>({[key]:value})});
const album=i=>({name:`Album ${i}`,artist:{name:'Artist'},image:[],playcount:'1'});
test('growing a chart obtains missing albums and shrinking uses cached data',async()=>{
  const calls=[];const client=createClient({apiKey:'test',fetchImpl:async url=>{
    const q=new URL(url).searchParams; calls.push(q);const size=Number(q.get('limit'));
    return response({album:Array.from({length:size},(_,i)=>album(i)), '@attr':{total:'1000'}});
  }});
  const input={username:'user',period:'1month'};
  assert.equal((await client.getAlbums({...input,limit:25})).albums.length,25);
  assert.equal((await client.getAlbums({...input,limit:36})).albums.length,36);
  assert.equal((await client.getAlbums({...input,limit:9})).cached,true);
  assert.equal(calls.length,2);
});
test('400 albums are paginated with consistent page size and ranks',async()=>{
  const calls=[]; const client=createClient({apiKey:'test',fetchImpl:async url=>{
    const q=new URL(url).searchParams,page=Number(q.get('page'));calls.push(page);
    return response({album:Array.from({length:100},(_,i)=>album((page-1)*100+i)),'@attr':{total:'400',totalPages:'4'}});
  }});
  const result=await client.getAlbums({username:'user',period:'overall',limit:400});
  assert.equal(result.albums.length,400);assert.equal(result.albums[399].rank,400);assert.deepEqual(calls,[1,2,3,4]);
});
test('exhausted and empty results are cached without inventing albums',async()=>{
  let calls=0;const client=createClient({apiKey:'test',fetchImpl:async()=>{calls++;return response({album:[],'@attr':{total:'0'}})}});
  const input={username:'user',period:'7day'};
  assert.equal((await client.getAlbums({...input,limit:25})).albums.length,0);
  assert.equal((await client.getAlbums({...input,limit:400})).albums.length,0);assert.equal(calls,1);
});
test('a late aborted response cannot populate the cache',async()=>{
  let resolve,calls=0;const client=createClient({apiKey:'test',fetchImpl:()=>{calls++;return new Promise(r=>{resolve=r})}});
  const controller=new AbortController();const input={username:'user',period:'7day',limit:1};
  const pending=client.getAlbums({...input,signal:controller.signal});controller.abort();resolve(response({album:[album(1)]}));
  await assert.rejects(pending,{name:'AbortError'});
  const next=client.getAlbums(input);resolve(response({album:[album(2)]}));await next;assert.equal(calls,2);
});
test('request timeout is recovered as a useful error',async()=>{
  const client=createClient({apiKey:'test',timeoutMs:5,fetchImpl:(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError'))))});
  await assert.rejects(client.getAlbums({username:'user',period:'7day',limit:1}),/demorou/);
});
test('API, HTTP, malformed and offline errors are handled',async()=>{
  for(const [fetchImpl,pattern] of [
    [async()=>({ok:true,json:async()=>({error:29})}),/Muitas buscas/],
    [async()=>({ok:false,status:429}),/Muitas buscas/],
    [async()=>({ok:true,json:async()=>({})}),/inesperados/],
    [async()=>{throw new TypeError('offline')},/conexão/]
  ]) await assert.rejects(createClient({apiKey:'test',fetchImpl}).getAlbums({username:'user',period:'7day',limit:1}),pattern);
});
test('cache expires and explicit refresh bypasses it',async()=>{
  let now=0,calls=0;const client=createClient({apiKey:'test',now:()=>now,ttlMs:100,fetchImpl:async()=>{calls++;return response({album:[album(calls)]})}});
  const input={username:'user',period:'7day',limit:1};
  await client.getAlbums(input);await client.getAlbums(input);assert.equal(calls,1);
  now=101;await client.getAlbums(input);assert.equal(calls,2);
  await client.getAlbums({...input,refresh:true});assert.equal(calls,3);
});
test('Story API fetches top artists, top tracks and lifetime scrobbles with a bounded cache',async()=>{
  const calls=[];const client=createClient({apiKey:'test',fetchImpl:async url=>{
    const q=new URL(url).searchParams,method=q.get('method');calls.push({method,user:q.get('user'),period:q.get('period'),limit:q.get('limit')});
    if(method==='user.gettopartists')return resourceResponse('topartists',{artist:[{name:'A'}]});
    if(method==='user.gettoptracks')return resourceResponse('toptracks',{track:[{name:'T'}]});
    if(method==='user.getinfo')return resourceResponse('user',{playcount:'1234'});
    throw new Error(`Unexpected method ${method}`);
  }});
  const input={username:'listener',period:'overall'};
  const result=await client.getStoryData(input);
  assert.deepEqual(calls.map(call=>call.method),['user.gettopartists','user.gettoptracks','user.getinfo']);
  assert.ok(calls.slice(0,2).every(call=>call.user==='listener'&&call.period==='overall'));
  assert.equal(calls[0].limit,'5');assert.equal(calls[1].limit,'10');assert.equal(result.totalScrobbles,1234);
  result.topArtists[0].name='mutated';
  const cached=await client.getStoryData(input);
  assert.equal(cached.cached,true);assert.equal(cached.topArtists[0].name,'A');assert.equal(calls.length,3);
  await client.getStoryData({...input,username:'another'});assert.equal(calls.length,6);
});
test('period Story scrobble totals use UTC windows and recent-track pagination',async()=>{
  const now=Date.UTC(2026,11,11,12),calls=[];
  const client=createClient({apiKey:'test',now:()=>now,fetchImpl:async url=>{
    const q=new URL(url).searchParams,method=q.get('method'),page=q.get('page');calls.push(q);
    if(method==='user.gettopartists')return resourceResponse('topartists',{artist:[]});
    if(method==='user.gettoptracks')return resourceResponse('toptracks',{track:[]});
    if(method==='user.getrecenttracks') {
      if(page==='1')return resourceResponse('recenttracks',{'@attr':{totalPages:'2',perPage:'200'},track:[{nowplaying:'true'}]});
      return resourceResponse('recenttracks',{'@attr':{totalPages:'2',perPage:'200'},track:Array.from({length:4},()=>({name:'scrobble'}))});
    }
    throw new Error(`Unexpected method ${method}`);
  }});
  const result=await client.getStoryData({username:'listener',period:'1month'});
  assert.equal(result.totalScrobbles,203);
  const recent=calls.filter(q=>q.get('method')==='user.getrecenttracks');
  assert.deepEqual(recent.map(q=>q.get('page')),['1','2']);
  assert.equal(recent[0].get('from'),String(Math.floor(Date.UTC(2026,10,11,12)/1000)));
  assert.equal(recent[0].get('to'),String(Math.floor(now/1000)));
  assert.ok(calls.filter(q=>['user.gettopartists','user.gettoptracks'].includes(q.get('method'))).every(q=>q.get('period')==='1month'));
});
test('an aborted Story request does not cache a late API response',async()=>{
  const pending=[];let calls=0;
  const client=createClient({apiKey:'test',fetchImpl:(url,options)=>{calls++;return new Promise(resolve=>pending.push({url,options,resolve}))}});
  const controller=new AbortController();const request=client.getStoryData({username:'listener',period:'overall',signal:controller.signal});
  assert.equal(calls,3);controller.abort();
  for(const entry of pending) {
    const method=new URL(entry.url).searchParams.get('method');
    const data=method==='user.gettopartists'?{topartists:{artist:[]}}:method==='user.gettoptracks'?{toptracks:{track:[]}}:{user:{playcount:'1'}};
    entry.resolve({ok:true,json:async()=>data});
  }
  await assert.rejects(request,{name:'AbortError'});
  pending.length=0;
  const next=client.getStoryData({username:'listener',period:'overall'});assert.equal(calls,6);
  for(const entry of pending) {
    const method=new URL(entry.url).searchParams.get('method');
    const data=method==='user.gettopartists'?{topartists:{artist:[]}}:method==='user.gettoptracks'?{toptracks:{track:[]}}:{user:{playcount:'1'}};
    entry.resolve({ok:true,json:async()=>data});
  }
  assert.equal((await next).totalScrobbles,1);
});
