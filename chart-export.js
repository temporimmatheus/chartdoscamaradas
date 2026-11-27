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
  const api = { render, toBlob, loadImage, fitText, textLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChartExporter = api;
})(globalThis);
