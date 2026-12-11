(function (root) {
  'use strict';
  const Core = typeof module !== 'undefined' && module.exports ? require('./chart-core.js') : root.ChartCore;

  function designTokens() {
    let computed;
    try {
      if (typeof document !== 'undefined' && typeof getComputedStyle === 'function') computed = getComputedStyle(document.documentElement);
    } catch { /* Keep export usable when CSSOM is unavailable. */ }
    const read = (name, fallback) => computed?.getPropertyValue(name).trim() || fallback;
    return {
      background: read('--color-surface', '#fff9fc'),
      text: read('--color-ink', '#493c50'),
      secondaryText: read('--color-ink-soft', '#766a7b'),
      accent: read('--color-rose-strong', '#914467'),
      fontFamily: read('--font-body', 'system-ui, sans-serif'),
      displayFont: read('--font-display', '"Trebuchet MS", sans-serif'),
      monoFont: read('--font-mono', 'Consolas, monospace'),
      placeholders: {
        background: read('--color-rose-soft', '#e9b8d1'),
        record: read('--color-ink', '#493c50'),
        groove: read('--color-ink-soft', '#766a7b'),
        center: read('--color-rose-soft', '#e9b8d1'),
        emptyCell: read('--color-surface', '#fff9fc'),
        emptyText: read('--color-ink-soft', '#766a7b')
      }
    };
  }
  const abortError = () => new DOMException('Exportação cancelada.', 'AbortError');

  // CORS failures and timeouts resolve to a local placeholder, never a tainted canvas.
  function loadImage(url, signal, timeoutMs = 7000) {
    if (!url || signal?.aborted) return Promise.resolve(null);
    return new Promise(resolve => {
      const image = new Image();
      let settled = false;
      const finish = value => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
        image.onload = image.onerror = null;
        if (!value) image.removeAttribute('src');
        resolve(value);
      };
      const cancel = () => finish(null);
      const timer = setTimeout(cancel, timeoutMs);
      signal?.addEventListener('abort', cancel, { once: true });
      image.crossOrigin = 'anonymous';
      image.decoding = 'async';
      image.referrerPolicy = 'no-referrer';
      image.onload = () => finish(image.naturalWidth && image.naturalHeight ? image : null);
      image.onerror = () => finish(null);
      image.src = url;
    });
  }

  function fitText(ctx, value, width) {
    const chars = Array.from(String(value));
    if (ctx.measureText(chars.join('')).width <= width) return chars.join('');
    while (chars.length && ctx.measureText(chars.join('') + '…').width > width) chars.pop();
    return chars.join('') + '…';
  }

  function textLines(ctx, value, width, count = 2) {
    const words = String(value).trim().split(/\s+/u);
    const lines = [];
    let line = '';
    while (words.length) {
      const word = words.shift();
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= width) { line = candidate; continue; }
      if (!line) { line = fitText(ctx, word, width); }
      else words.unshift(word);
      lines.push(line); line = '';
      if (lines.length === count) {
        if (words.length) lines[count - 1] = fitText(ctx, lines[count - 1] + ' …', width);
        return lines;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function placeholder(ctx, x, y, size, colors) {
    ctx.fillStyle = colors.background; ctx.fillRect(x, y, size, size);
    const cx = x + size / 2, cy = y + size / 2;
    ctx.fillStyle = colors.record; ctx.beginPath(); ctx.arc(cx, cy, size * .33, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = colors.groove; ctx.lineWidth = size * .012;
    for (const radius of [.22, .28]) { ctx.beginPath(); ctx.arc(cx, cy, size * radius, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = colors.center; ctx.beginPath(); ctx.arc(cx, cy, size * .09, 0, Math.PI * 2); ctx.fill();
  }

  async function render(snapshot, options = {}) {
    const { quality = 'standard', signal, onProgress = () => {}, imageLoader = loadImage,
      createCanvas = () => document.createElement('canvas'), imageBudgetMs = 22000 } = options;
    Core.dimensions(snapshot.cols, snapshot.rows);
    if (!snapshot.albums?.length) throw new Error('Gere um chart com álbuns antes de exportar.');
    if (signal?.aborted) throw abortError();
    const layout = Core.exportLayout(snapshot.cols, snapshot.rows, quality);
    const canvas = createCanvas();
    canvas.width = layout.width; canvas.height = layout.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.width = canvas.height = 0; throw new Error('Não foi possível criar o PNG neste navegador.'); }
    const { margin, cell, gap, header, text, scale, logicalWidth, logicalHeight } = layout;
    const visual = designTokens();
    const covers = new AbortController();
    const cancel = () => covers.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    const deadline = setTimeout(cancel, imageBudgetMs);
    const imagePromises = new Map();
    const remainingUses = new Map();
    try {
      ctx.scale(scale, scale);
      ctx.fillStyle = visual.background; ctx.fillRect(0, 0, logicalWidth, logicalHeight);
      ctx.fillStyle = visual.text; ctx.font = `600 32px ${visual.fontFamily}`;
      ctx.fillText(fitText(ctx, `@${snapshot.username}`, logicalWidth - margin * 2), margin, margin + 32);
      ctx.font = `15px ${visual.fontFamily}`; ctx.fillStyle = visual.secondaryText;
      ctx.fillText(fitText(ctx, Core.PERIODS[snapshot.period], logicalWidth - margin * 2), margin, margin + 62);
      const albums = snapshot.albums.slice(0, snapshot.cols * snapshot.rows);
      for (const album of albums) if (album.image) {
        remainingUses.set(album.image, (remainingUses.get(album.image) || 0) + 1);
      }
      const position = index => ({ x: margin + (index % snapshot.cols) * (cell + gap),
        y: margin + header + Math.floor(index / snapshot.cols) * (cell + text + gap) });
      for (let index = 0; index < snapshot.cols * snapshot.rows; index++) {
        const { x, y } = position(index);
        const album = albums[index];
        if (!album) {
          ctx.fillStyle = visual.placeholders.emptyCell; ctx.fillRect(x, y, cell, cell);
          ctx.fillStyle = visual.placeholders.emptyText; ctx.font = `24px ${visual.fontFamily}`; ctx.fillText('—', x + cell / 2 - 12, y + cell / 2 + 8);
          continue;
        }
        placeholder(ctx, x, y, cell, visual.placeholders);
        ctx.fillStyle = visual.accent; ctx.font = `600 12px ${visual.fontFamily}`;
        ctx.fillText(`#${album.rank}`, x, y + cell + 17);
        ctx.fillStyle = visual.text; ctx.font = `600 17px ${visual.fontFamily}`;
        textLines(ctx, album.name, cell).forEach((line, lineIndex) => ctx.fillText(line, x, y + cell + 39 + lineIndex * 19));
        ctx.fillStyle = visual.secondaryText; ctx.font = `15px ${visual.fontFamily}`;
        ctx.fillText(fitText(ctx, album.artist, cell), x, y + cell + 78);
      }
      ctx.fillStyle = visual.secondaryText; ctx.font = `13px ${visual.fontFamily}`;
      ctx.fillText(fitText(ctx, `${snapshot.cols} × ${snapshot.rows} · ${albums.length} álbuns · Last.fm`, logicalWidth - margin * 2), margin, logicalHeight - margin);
      let next = 0, done = 0, missing = 0;
      const worker = async () => {
        while (next < albums.length) {
          if (signal?.aborted) throw abortError();
          const index = next++, album = albums[index];
          let image = null;
          if (album.image) {
            let pending = imagePromises.get(album.image);
            if (!pending) {
              try { pending = covers.signal.aborted ? Promise.resolve(null) : Promise.resolve(imageLoader(album.image, covers.signal)); }
              catch { pending = Promise.resolve(null); }
              pending = pending.catch(() => null);
              imagePromises.set(album.image, pending);
            }
            image = await pending;
          }
          if (signal?.aborted) throw abortError();
          if (image) {
            const { x, y } = position(index);
            const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
            const side = Math.min(width, height);
            ctx.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, x, y, cell, cell);
          } else missing++;
          if (album.image) {
            const uses = remainingUses.get(album.image) - 1;
            if (uses <= 0) {
              remainingUses.delete(album.image); imagePromises.delete(album.image);
              image?.close?.();
            } else remainingUses.set(album.image, uses);
          }
          onProgress(++done, albums.length);
        }
      };
      const results = await Promise.allSettled(Array.from({ length: Math.min(6, albums.length) }, worker));
      const failure = results.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
      if (signal?.aborted) throw abortError();
      return { canvas, layout, missing };
    } catch (error) {
      canvas.width = canvas.height = 0;
      throw error;
    } finally {
      clearTimeout(deadline); covers.abort(); signal?.removeEventListener('abort', cancel);
      const unresolved = await Promise.allSettled(imagePromises.values());
      const released = new Set();
      for (const result of unresolved) if (result.status === 'fulfilled' && result.value && !released.has(result.value)) {
        released.add(result.value);
        try { result.value.close?.(); } catch { /* Best-effort cleanup after cancellation or failure. */ }
      }
      imagePromises.clear(); remainingUses.clear();
    }
  }

  const escapeXML = value => String(value).replace(/[&<>"']/gu, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]);

  function sourceImageData(image) {
    const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
    if (!width || !height || typeof document === 'undefined') return '';
    const scratch = document.createElement('canvas');
    scratch.width = width; scratch.height = height;
    try {
      const context = scratch.getContext('2d');
      if (!context) return '';
      context.drawImage(image, 0, 0, width, height);
      return scratch.toDataURL('image/png');
    } catch { return ''; }
    finally { scratch.width = scratch.height = 0; }
  }

  async function rasterizeSVG(svg, canvas, signal) {
    if (typeof Image === 'undefined' || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') {
      throw new Error('Este navegador não consegue converter o SVG Story em PNG.');
    }
    if (signal?.aborted) throw abortError();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const image = new Image();
    try {
      await new Promise((resolve, reject) => {
        const abort = () => reject(abortError());
        image.onload = () => { signal?.removeEventListener('abort', abort); resolve(); };
        image.onerror = () => { signal?.removeEventListener('abort', abort); reject(new Error('Não foi possível preparar a arte SVG do Story.')); };
        signal?.addEventListener('abort', abort, { once: true });
        image.src = url;
      });
      if (signal?.aborted) throw abortError();
      if (typeof canvas.getContext('2d')?.drawImage !== 'function') throw new Error('Não foi possível criar o PNG Story neste navegador.');
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    } finally {
      image.onload = image.onerror = null; image.src = '';
      URL.revokeObjectURL(url);
    }
  }

  async function rasterizeStorySVG(svg, options = {}) {
    if (typeof svg !== 'string' || !svg.startsWith('<svg')) throw new Error('A arte do recap não está disponível para exportação.');
    const { quality = 'standard', signal, createCanvas = () => document.createElement('canvas'), rasterize = rasterizeSVG } = options;
    if (signal?.aborted) throw abortError();
    const layout = Core.storyLayout(quality), canvas = createCanvas();
    canvas.width = layout.width; canvas.height = layout.height;
    try {
      await rasterize(svg, canvas, signal);
      if (signal?.aborted) throw abortError();
      return { canvas, layout, missing: 0 };
    } catch (error) {
      canvas.width = canvas.height = 0;
      throw error;
    }
  }

  function buildStorySVG(story, visual, ctx, coverSources) {
    const esc = escapeXML, ink = esc(visual.text), muted = esc(visual.secondaryText), pink = esc(visual.accent);
    const font = esc(visual.displayFont), mono = esc(visual.monoFont), paper = esc(visual.background), lilac = '#d6c4e0', teal = '#78bfc4';
    const number = value => new Intl.NumberFormat('pt-BR').format(value);
    const txt = (value, x, y, size, color = ink, weight = 600, extra = '') =>
      `<text x="${x}" y="${y}" fill="${color}" font-family="${font}" font-size="${size}" font-weight="${weight}" font-style="normal" ${extra}>${esc(value)}</text>`;
    const n = story.featuredAlbums.length, side = n === 5 ? 148 : 164, gap = 10;
    const coverX = (900 - n * side - (n - 1) * gap) / 2, coverY = 522;
    const covers = story.featuredAlbums.map((album, i) => {
      const x = coverX + i * (side + gap), source = coverSources[i];
      const art = source ? `<image href="${esc(source)}" x="${x}" y="${coverY}" width="${side}" height="${side}" preserveAspectRatio="xMidYMid slice" clip-path="url(#cover-${i})"/>`
        : `<g><rect x="${x}" y="${coverY}" width="${side}" height="${side}" fill="#e9b8d1"/><circle cx="${x + side/2}" cy="${coverY + side/2}" r="47" fill="${ink}"/><circle cx="${x + side/2}" cy="${coverY + side/2}" r="30" fill="none" stroke="${lilac}" stroke-width="2"/><circle cx="${x + side/2}" cy="${coverY + side/2}" r="10" fill="#e9b8d1"/></g>`;
      ctx.font = `600 14px ${visual.fontFamily}`;
      const names = textLines(ctx, album.name.toLocaleLowerCase('pt-BR'), side - 4, 2);
      return `${art}${names.map((line,j)=>txt(line,x+side/2,coverY+side+20+j*16,14,ink,650,'text-anchor="middle"')).join('')}`;
    }).join('');
    const max = Math.max(1,...story.topArtists.map(a=>a.playcount));
    const artists = story.topArtists.slice(0,5).map((artist,i)=>{
      const y=795+i*43, length=Math.round(285*artist.playcount/max);
      ctx.font=`650 17px ${visual.fontFamily}`;
      return `<g><rect x="64" y="${y-17}" width="44" height="27" fill="#f29ac5"/>${txt(String(i+1).padStart(2,'0'),75,y+2,14,ink,700)}${txt(fitText(ctx,artist.name,310),128,y+3,17,ink,650)}<rect x="466" y="${y-11}" width="285" height="17" fill="${lilac}"/><rect x="466" y="${y-11}" width="${length}" height="17" fill="url(#tealbar)"/>${txt(number(artist.playcount),836,y+3,17,ink,700,'text-anchor="end"')}</g>`;
    }).join('');
    const tracks = story.topTracks.slice(0,10).map((track,i)=>{
      const x=i<5?64:464, y=1092+(i%5)*82;
      ctx.font=`650 16px ${visual.displayFont}`;
      const lines=textLines(ctx,track.name,232,2);
      const title=lines.map((line,j)=>txt(line,x+62,y+28+j*18,16,ink,650)).join('');
      ctx.font=`14px ${visual.fontFamily}`;
      const artist=fitText(ctx,track.artist,232);
      return `<g><rect x="${x}" y="${y}" width="372" height="74" rx="3" fill="${i<5?'#eee1ed':'#e9e1ef'}"/><text x="${x+13}" y="${y+35}" fill="${pink}" font-family="${mono}" font-size="17" font-weight="700" font-style="normal">${String(i+1).padStart(2,'0')}</text>${title}${txt(artist,x+62,y+(lines.length>1?65:50),14,ink,400)}${txt(number(track.playcount),x+352,y+31,17,ink,700,'text-anchor="end"')}${txt('scrobbles',x+352,y+51,10,muted,500,'text-anchor="end"')}</g>`;
    }).join('');
    const band=(label,y,color,w)=>`<g><path d="M44 ${y}H856" stroke="${ink}" stroke-width="2"/><rect x="${(900-w)/2}" y="${y-25}" width="${w}" height="48" fill="${color}"/>${txt(label.toLocaleLowerCase('pt-BR'),450,y+8,25,ink,700,'text-anchor="middle" letter-spacing="1.5"')}</g>`;
    ctx.font=`700 42px ${visual.displayFont}`;
    const username=fitText(ctx,`@${story.username}`.toLocaleLowerCase('pt-BR'),730);
    const period=Core.PERIODS[story.period].toLocaleLowerCase('pt-BR');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600" viewBox="0 0 900 1600" role="img" aria-label="Resumo musical de @${esc(story.username)}" text-rendering="geometricPrecision"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${paper}"/><stop offset=".55" stop-color="#fff6fb"/><stop offset="1" stop-color="#f7eff9"/></linearGradient><radialGradient id="aura-pink" cx="14%" cy="14%" r="70%"><stop stop-color="#f2cce3" stop-opacity=".58"/><stop offset="1" stop-color="#f2cce3" stop-opacity="0"/></radialGradient><radialGradient id="aura-cyan" cx="87%" cy="80%" r="68%"><stop stop-color="#c2e3e6" stop-opacity=".42"/><stop offset="1" stop-color="#c2e3e6" stop-opacity="0"/></radialGradient><pattern id="ambient-grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0V64" fill="none" stroke="#816995" stroke-width="1" opacity=".08"/></pattern><linearGradient id="tealbar" x1="0" x2="1"><stop stop-color="#50a6ad"/><stop offset="1" stop-color="#84c5c8"/></linearGradient>${story.featuredAlbums.map((_,i)=>`<clipPath id="cover-${i}"><rect x="${coverX+i*(side+gap)}" y="${coverY}" width="${side}" height="${side}"/></clipPath>`).join('')}</defs><rect width="900" height="1600" fill="url(#bg)"/><rect width="900" height="1600" fill="url(#aura-pink)"/><rect width="900" height="1600" fill="url(#aura-cyan)"/><rect width="900" height="1600" fill="url(#ambient-grid)"/>${txt('chart.fm',450,75,32,ink,700,'text-anchor="middle"')}<path d="M64 100H836" stroke="${ink}" stroke-width="2"/><rect x="112" y="119" width="676" height="62" fill="#ed99c3"/>${txt(username,450,163,42,ink,700,'text-anchor="middle"')}<rect x="342" y="202" width="216" height="40" fill="${teal}"/>${txt(period,450,230,20,ink,650,'text-anchor="middle"')}<rect x="64" y="263" width="772" height="162" fill="none" stroke="${ink}" stroke-width="2"/>${txt('scrobbles no período',450,301,20,ink,700,'text-anchor="middle" letter-spacing="3"')}${txt(number(story.totalScrobbles),450,399,96,ink,700,'text-anchor="middle"')}${band('ÁLBUNS EM DESTAQUE',481,'#ee9ac2',385)}${covers}${band('ARTISTAS MAIS OUVIDOS',747,teal,430)}${artists}${band('TOP 10 MÚSICAS',1048,'#ee9ac2',334)}${tracks}</svg>`;
  }

  async function renderStory(snapshot, options = {}) {
    const story = Core.storySnapshot(snapshot);
    const { quality = 'standard', format = 'png', signal, imageLoader = loadImage, imageToDataURL = sourceImageData,
      rasterize = rasterizeSVG, createCanvas = () => document.createElement('canvas'), onProgress = () => {} } = options;
    if (signal?.aborted) throw abortError();
    const layout = Core.storyLayout(quality), visual = designTokens(), measureCanvas = createCanvas();
    measureCanvas.width = measureCanvas.height = 1;
    const measureContext = measureCanvas.getContext('2d');
    if (!measureContext) { measureCanvas.width = measureCanvas.height = 0; throw new Error('Não foi possível preparar a arte SVG do Story.'); }
    const loadedImages = [];
    try {
      const sources = await Promise.all(story.featuredAlbums.map(async album => {
        if (!album.image) return '';
        let image = null;
        try { image = await imageLoader(album.image, signal); } catch { /* Use the vector placeholder if artwork cannot load. */ }
        if (!image) return '';
        loadedImages.push(image);
        try { return imageToDataURL(image) || ''; } catch { return ''; }
      }));
      if (signal?.aborted) throw abortError();
      let missing = 0;
      const coverSources = sources.map(source => { if (!source) missing++; return source; });
      const svg = buildStorySVG(story, visual, measureContext, coverSources);
      story.featuredAlbums.forEach((_, index) => onProgress(index + 1, story.featuredAlbums.length));
      if (signal?.aborted) throw abortError();
      if (format === 'svg') return { svg, canvas: null, layout, missing };
      const canvas = createCanvas();
      canvas.width = layout.width; canvas.height = layout.height;
      try {
        await rasterize(svg, canvas, signal);
        if (signal?.aborted) throw abortError();
        return { svg, canvas, layout, missing };
      } catch (error) {
        canvas.width = canvas.height = 0;
        throw error;
      }
    } finally {
      measureCanvas.width = measureCanvas.height = 0;
      const released = new Set();
      for (const image of loadedImages) if (!released.has(image)) {
        released.add(image);
        try { image.close?.(); } catch { /* Best-effort cleanup of Story covers. */ }
      }
    }
  }

  function toBlob(canvas, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Não foi possível finalizar o PNG. Tente a qualidade padrão.')), timeoutMs);
      try {
        canvas.toBlob(blob => {
          clearTimeout(timer);
          if (blob) resolve(blob); else reject(new Error('Não foi possível gerar o PNG. Tente a qualidade padrão.'));
        }, 'image/png');
      } catch (error) { clearTimeout(timer); reject(error); }
    });
  }
  const api = { render, renderStory, rasterizeStorySVG, toBlob, loadImage, fitText, textLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChartExporter = api;
})(globalThis);
