const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const luminance=color=>color.slice(1).match(/../g).map(channel=>parseInt(channel,16)/255)
  .map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4)
  .reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
const contrastRatio=(first,second)=>{const values=[luminance(first),luminance(second)].sort((a,b)=>b-a);return (values[0]+.05)/(values[1]+.05)};
test('every app control and ARIA reference exists in the document',()=>{
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
  for(const match of html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g))for(const id of match[1].split(' '))assert.ok(ids.includes(id),`missing aria target ${id}`);
  const js=fs.readFileSync(path.join(root,'script.js'),'utf8');
  const controls=js.match(/Object\.fromEntries\(\[([^\]]+)\]/)[1];
  for(const match of controls.matchAll(/'([^']+)'/g))assert.ok(ids.includes(match[1]),`missing UI element ${match[1]}`);
});
test('all local script, style and icon references are packaged',()=>{
  for(const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)){
    const url=match[1];if(url.startsWith('https:')||url==='./')continue;
    assert.ok(fs.existsSync(path.join(root,url.split('?')[0])),`missing asset ${url}`);
  }
});
test('the page keeps chart.fm as its sole primary heading and removes the intro block',()=>{
  assert.match(html,/<header class="site-header">\s*<h1><a class="brand"[^>]*>[\s\S]*?<span>chart\.fm<\/span>[\s\S]*?<\/a><\/h1>/);
  assert.doesNotMatch(html,/class="intro"|<h1[^>]*>\s*chart generator\s*<\/h1>/);
  assert.equal([...html.matchAll(/<h1\b/g)].length,1);
  const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
  assert.match(css,/\.site-header h1\s*\{/);
  assert.doesNotMatch(css,/\.intro\s*\{|^h1\s*\{/m);
});
test('format selection and Story preview controls are present and accessible',()=>{
  for(const id of ['format-classic','format-story','classic-options','story-stage','story-empty'])assert.match(html,new RegExp(`\\bid="${id}"`));
  assert.match(html,/role="group" aria-labelledby="format-label"/);
  assert.match(html,/<button id="format-classic"[^>]*aria-pressed="true"/);
  assert.match(html,/<button id="format-story"[^>]*aria-pressed="false"/);
  const script=fs.readFileSync(path.join(root,'script.js'),'utf8');
  assert.match(script,/window\.ChartStory\.generate/);assert.match(script,/window\.ChartStory\.exportPNG/);
  assert.match(script,/ChartExporter\.renderStory/);
});
test('preview has no visual zoom controls and exposes keyboard zoom on the chart',()=>{
  for(const id of ['zoom-out','zoom-in','zoom-reset'])assert.doesNotMatch(html,new RegExp(`\\bid="${id}"`));
  assert.doesNotMatch(html,/ajustar à tela|id="view-detail"|zoom-level|zoom-controls/);
  assert.match(html,/aria-keyshortcuts="\+ -"/);
  const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
  assert.doesNotMatch(css,/zoom-controls|zoom-button|zoom-reset|zoom-level|preview-view-controls|view-switch/);
  assert.match(css,/\.chart-grid \{[^}]*transform-origin:\s*0 0;/);
  const script=fs.readFileSync(path.join(root,'script.js'),'utf8');
  assert.doesNotMatch(script,/zoom-(?:in|out|reset|level)|view-fit|view-detail/);
  assert.match(script,/zoom\.setAvailable\(state\.snapshot\.albums\.length > 0\)/);
});
test('UI uses lowercase copy and no redundant preview instructions',()=>{
  for(const match of html.matchAll(/>([^<>]+)</g))assert.equal(match[1],match[1].toLocaleLowerCase('pt-BR'));
  assert.doesNotMatch(html,/a visualização não altera|toque em um disco|sua trilha sonora|qual fase/i);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'script.js'),'utf8'),/preview-hint|renderViewHint/);
});
test('polished interface color pairings retain text and focus contrast',()=>{
  const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
  const rootBlock=css.match(/:root\s*\{([^}]+)\}/s)[1];
  const tokens=Object.fromEntries([...rootBlock.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([,name,value])=>[name,value.trim()]));
  assert.match(css,/\.primary\s*\{[^}]*background:\s*var\(--color-rose-strong\);[^}]*color:\s*#fff/s);
  assert.match(css,/\.rank\s*\{[^}]*color:\s*var\(--color-rose-strong\)/);
  assert.match(css,/\.artist-name\s*\{[^}]*color:\s*var\(--color-ink-soft\)/);
  assert.match(css,/\.empty-cell\s*\{[^}]*background:\s*var\(--color-surface\);[^}]*color:\s*var\(--color-ink-soft\)/);
  for(const pair of [
    [tokens['--color-ink'],tokens['--color-surface']],
    [tokens['--color-ink-soft'],tokens['--color-surface']],
    [tokens['--color-ink-soft'],tokens['--color-canvas']],
    [tokens['--color-rose-strong'],tokens['--color-surface']],
    [tokens['--color-rose-strong'],'#ffffff'],
    [tokens['--color-rose-hover'],'#ffffff']
  ]){
    assert.ok(contrastRatio(...pair)>=4.5,`${pair[0]} on ${pair[1]} must meet 4.5:1`);
  }
  assert.ok(contrastRatio(tokens['--color-focus'],tokens['--color-surface'])>=3,'focus ring must remain distinguishable from the surface');
});
