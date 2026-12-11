(function () {
  'use strict';
  const Core = ChartCore;
  const client = LastfmClient.createClient({ apiKey: '8b2854f4f61653b88a4161656c020b46' });
  const $ = id => document.getElementById(id);
  const ui = Object.fromEntries(['chart-form','settings-fields','username','period','cols','rows','fetch-btn','export-btn','status','error','retry-btn','chart-grid','chart-stage','chart-container','chart-summary','chart-user','chart-meta','empty-state','empty-title','empty-description','loading-indicator','export-info','cancel-export','share-btn','site-share-btn','album-dialog','close-dialog','album-cover','album-rank','album-title','album-artist','album-plays','album-link','format-classic','format-story','classic-options','story-stage','story-empty'].map(id => [id, $(id)]));
  const gate = Core.createRequestGate();
  const storyGate = Core.createRequestGate();
  const storyState = { snapshot: null };
  const state = { snapshot: null, format: 'classic', classicScroll: { left: 0, top: 0 }, storySnapshot: null, storyPreviewURL: null, storySVGBlob: null, storyMissing: 0, storyRequestId: 0, storyController: null, storyLoading: false, loading: false, exporting: false, exportController: null,
    cards: new Map(), download: null };
  const zoom = ChartZoom.createZoom({ viewport: ui['chart-container'], stage: ui['chart-stage'], content: ui['chart-grid'] });
  let dialogReturn = null;
  const integerFormat = new Intl.NumberFormat('pt-BR');
  const rawConfig = () => ({ username: ui.username.value, period: ui.period.value, cols: ui.cols.value, rows: ui.rows.value });
  const getConfig = () => Core.config(rawConfig());
  const cloneStory = snapshot => snapshot && ({ ...snapshot,
    topArtists: snapshot.topArtists.map(item => ({ ...item })), topTracks: snapshot.topTracks.map(item => ({ ...item })),
    featuredAlbums: snapshot.featuredAlbums.map(item => ({ ...item })) });
  function clearStoryPreview() {
    const image = ui['story-stage'].querySelector?.('img');
    if (image) image.removeAttribute('src');
    if (state.storyPreviewURL) URL.revokeObjectURL(state.storyPreviewURL);
    state.storyPreviewURL = null;
    state.storySVGBlob = null; state.storyMissing = 0;
    ui['story-stage'].replaceChildren(ui['story-empty']);
    ui['story-empty'].hidden = false;
    state.storySnapshot = null;
  }
  function invalidateStory() {
    state.storyRequestId++;
    state.storyController?.abort(); state.storyController = null;
    storyGate.cancel(); storyState.snapshot = null; state.storyLoading = false; clearStoryPreview();
  }

  function applyPreviewFormat() {
    const story = state.format === 'story';
    ui['chart-summary'].hidden = story || !state.snapshot;
    ui['empty-state'].hidden = story || Boolean(state.snapshot?.albums.length);
    ui['chart-stage'].hidden = story || !state.snapshot?.albums.length;
    ui['story-stage'].hidden = !story;
    ui['story-empty'].hidden = storyMatchesSelection();
    ui['chart-container'].setAttribute('aria-label', story ? 'prévia do recap Summary' : 'prévia do chart');
    if (!story) zoom.refresh();
  }

  function setFormat(format) {
    const wasStory = state.format === 'story';
    if (format === 'story' && !wasStory) state.classicScroll = { left: ui['chart-container'].scrollLeft, top: ui['chart-container'].scrollTop };
    state.format = format === 'story' ? 'story' : 'classic';
    const story = state.format === 'story';
    ui['format-classic'].setAttribute('aria-pressed', String(!story));
    ui['format-story'].setAttribute('aria-pressed', String(story));
    ui['classic-options'].hidden = story;
    ui['fetch-btn'].textContent = story ? 'gerar recap' : 'gerar chart';
    ui['chart-container'].dataset.format = state.format;
    applyPreviewFormat();
    if (!story && wasStory) {
      ui['chart-container'].scrollLeft = state.classicScroll.left;
      ui['chart-container'].scrollTop = state.classicScroll.top;
    }
    controls();
  }

  async function generateStory(options = {}) {
    const config = Core.config({ username: options.username ?? ui.username.value, period: options.period ?? ui.period.value, cols: 1, rows: 1 });
    const featuredCount = options.featuredCount ?? 5;
    if (!Number.isInteger(featuredCount) || featuredCount < 3 || featuredCount > 5) throw new Error('Escolha de três a cinco capas para o recap.');
    const key = Core.identity(config), ticket = storyGate.start(key), signal = ticket.controller.signal;
    const cancel = () => ticket.controller.abort();
    options.signal?.addEventListener('abort', cancel, { once: true });
    if (options.signal?.aborted) cancel();
    try {
      const useCurrentAlbums = state.snapshot && Core.identity(state.snapshot) === key && state.snapshot.albums.length >= featuredCount;
      const albumsPromise = useCurrentAlbums
        ? Promise.resolve({ albums: state.snapshot.albums.slice(0, featuredCount) })
        : client.getAlbums({ username: config.username, period: config.period, limit: featuredCount, signal, refresh: options.refresh });
      const [albumResult, data] = await Promise.all([
        albumsPromise,
        client.getStoryData({ username: config.username, period: config.period, signal, refresh: options.refresh })
      ]);
      if (!storyGate.isCurrent(ticket) || signal.aborted) throw new DOMException('Geração do recap cancelada.', 'AbortError');
      const snapshot = Core.storySnapshot({ ...data, username: config.username, period: config.period,
        featuredAlbums: albumResult.albums.slice(0, featuredCount) });
      if (snapshot.topArtists.length < 5 || snapshot.topTracks.length < 10) throw new Error('Este perfil ainda não tem dados suficientes para preencher os cinco artistas e as dez músicas do recap.');
      if (!options.deferCommit) storyState.snapshot = snapshot;
      return cloneStory(snapshot);
    } catch (error) {
      if (!storyGate.isCurrent(ticket) || signal.aborted) throw new DOMException('Geração do recap cancelada.', 'AbortError');
      ticket.controller.abort();
      throw error;
    } finally {
      options.signal?.removeEventListener('abort', cancel);
      if (storyGate.active() === ticket) storyGate.finish(ticket);
    }
  }

  async function exportStoryPNG(options = {}) {
    const snapshot = cloneStory(options.snapshot || storyState.snapshot);
    if (!snapshot) throw new Error('Gere um recap Summary antes de exportar.');
    if (typeof ChartExporter.renderStory !== 'function') throw new Error('Exportação recap indisponível.');
    const controller = new AbortController(), externalSignal = options.signal;
    const cancel = () => controller.abort();
    externalSignal?.addEventListener('abort', cancel, { once: true });
    if (externalSignal?.aborted) cancel();
    let canvas;
    try {
      const rendered = typeof options.svg === 'string' && typeof ChartExporter.rasterizeStorySVG === 'function'
        ? await ChartExporter.rasterizeStorySVG(options.svg, { quality: options.quality || 'standard', signal: controller.signal })
        : await ChartExporter.renderStory(snapshot, { quality: options.quality || 'standard', signal: controller.signal });
      canvas = rendered.canvas;
      const blob = await ChartExporter.toBlob(canvas);
      if (controller.signal.aborted) throw new DOMException('Exportação recap cancelada.', 'AbortError');
      return { blob, filename: Core.storyFilename(snapshot), layout: rendered.layout, missing: rendered.missing ?? options.missing ?? 0 };
    } finally {
      externalSignal?.removeEventListener('abort', cancel);
      if (canvas) canvas.width = canvas.height = 0;
    }
  }

  function storyMatchesSelection() {
    if (!state.storySnapshot) return false;
    try { return Core.identity(state.storySnapshot) === Core.identity(Core.config({ username: ui.username.value, period: ui.period.value, cols: 1, rows: 1 })); }
    catch { return false; }
  }
  function currentStoryRequest(id, signal) { return id === state.storyRequestId && !signal.aborted; }

  async function loadStory({ refresh = false } = {}) {
    if (state.exporting || state.loading) return;
    state.storyController?.abort();
    const requestId = ++state.storyRequestId, controller = new AbortController();
    state.storyController = controller;
    state.storyLoading = true; clearError(); controls(); message('Buscando dados para seu recap.');
    try {
      const snapshot = await window.ChartStory.generate({ refresh, signal: controller.signal, deferCommit: true });
      if (!currentStoryRequest(requestId, controller.signal)) return;
      const rendered = await ChartExporter.renderStory(snapshot, { quality: 'standard', format: 'svg', signal: controller.signal });
      if (!currentStoryRequest(requestId, controller.signal) || Core.identity(Core.config({ username: ui.username.value, period: ui.period.value, cols: 1, rows: 1 })) !== Core.identity(snapshot)) {
        if (rendered.canvas) rendered.canvas.width = rendered.canvas.height = 0;
        return;
      }
      const image = document.createElement('img');
      image.className = 'story-artwork';
      const artists = snapshot.topArtists.map((artist, index) => `${index + 1}: ${artist.name}`).join('; ');
      const tracks = snapshot.topTracks.map((track, index) => `${index + 1}: ${track.name}, ${track.artist}`).join('; ');
      image.alt = `recap de @${snapshot.username}, ${Core.PERIODS[snapshot.period]}, ${integerFormat.format(snapshot.totalScrobbles)} scrobbles. Artistas: ${artists}. Músicas: ${tracks}.`;
      image.title = `recap Summary de @${snapshot.username}`;
      const nextSVGBlob = new Blob([rendered.svg], { type: 'image/svg+xml;charset=utf-8' });
      const nextPreviewURL = URL.createObjectURL(nextSVGBlob);
      const previousPreviewURL = state.storyPreviewURL;
      image.src = nextPreviewURL;
      state.storySVGBlob = nextSVGBlob;
      state.storyPreviewURL = nextPreviewURL;
      state.storyMissing = rendered.missing;
      state.storySnapshot = snapshot;
      storyState.snapshot = snapshot;
      ui['story-stage'].replaceChildren(image);
      if (previousPreviewURL) URL.revokeObjectURL(previousPreviewURL);
      applyPreviewFormat();
      message(rendered.missing ? `recap pronto. ${rendered.missing} capas indisponíveis aparecem como discos ilustrados.` : 'recap pronto para baixar ou compartilhar.');
    } catch (error) {
      if (!currentStoryRequest(requestId, controller.signal) || error.name === 'AbortError') return;
      if (!storyMatchesSelection()) clearStoryPreview();
      showError(error.message || 'Não foi possível gerar o recap.');
      message(storyMatchesSelection() ? 'Não foi possível atualizar o recap; a última versão válida continua disponível.' : 'A prévia do recap não foi gerada.');
    } finally {
      if (requestId === state.storyRequestId) { state.storyLoading = false; state.storyController = null; controls(); }
    }
  }

  function preferences() {
    try { localStorage.setItem('chartgen.preferences.v2', JSON.stringify(rawConfig())); } catch { /* Storage may be unavailable in private mode. */ }
  }
  function message(text) { ui.status.textContent = text; }
  function clearError() { ui.error.hidden = true; ui.error.textContent = ''; ui['retry-btn'].hidden = true; }
  function showError(text, retry = false) { ui.error.textContent = text; ui.error.hidden = false; ui['retry-btn'].hidden = !retry; }
  function selectionMatches() { try { return Core.matches(state.snapshot, getConfig()); } catch { return false; } }
  function clearDownload() {
    if (state.download) URL.revokeObjectURL(state.download.url);
    state.download = null;
  }
  function downloadPNG(url, filename) {
    const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  }
  function controls() {
    ui['fetch-btn'].disabled = state.loading || state.storyLoading || state.exporting;
    ui['settings-fields'].disabled = state.exporting;
    const hasExport = state.format === 'story'
      ? storyMatchesSelection() && !state.storyLoading
      : Boolean(state.snapshot?.albums.length) && selectionMatches();
    ui['export-btn'].disabled = state.exporting || state.loading || state.storyLoading || !hasExport;
    ui['share-btn'].disabled = state.exporting || state.loading || state.storyLoading || !hasExport;
    ui['cancel-export'].hidden = !state.exporting && !state.storyLoading;
    ui['loading-indicator'].hidden = !state.loading && !state.storyLoading;
    ui['chart-container'].setAttribute('aria-busy', String(state.loading || state.storyLoading));
    document.querySelectorAll('[data-size]').forEach(button => {
      const selected = Number(ui.cols.value) === Number(button.dataset.size) && Number(ui.rows.value) === Number(button.dataset.size);
      button.setAttribute('aria-pressed', String(selected));
    });
    if (!state.exporting) {
      if (state.format === 'story') {
        const layout = Core.storyLayout('high');
        ui['export-info'].textContent = `${layout.width} × ${layout.height} px · recap`;
      } else if (state.snapshot?.albums.length) {
        const layout = Core.exportLayout(state.snapshot.cols, state.snapshot.rows, 'standard');
        ui['export-info'].textContent = `${layout.width} × ${layout.height} px`;
      } else ui['export-info'].textContent = '';
    }
  }
  function empty(title, description) {
    ui['empty-title'].textContent = title; ui['empty-description'].textContent = description;
    ui['empty-state'].hidden = false; ui['chart-grid'].hidden = true;
  }
  function validation(focus = false) {
    ui.username.removeAttribute('aria-invalid');
    for (const field of [ui.cols, ui.rows]) {
      const number = Number(field.value);
      const invalid = !field.value.trim() || !Number.isInteger(number) || number < 1 || number > 20;
      field.setAttribute('aria-invalid', String(invalid));
    }
    try { return getConfig(); }
    catch (error) {
      const invalidSize = [ui.cols, ui.rows].find(field => field.getAttribute('aria-invalid') === 'true');
      if (!invalidSize) ui.username.setAttribute('aria-invalid', 'true');
      showError(error.message);
      if (focus) (invalidSize || ui.username).focus();
      return null;
    }
  }
  function makeCard(album, index) {
    const item = document.createElement('div'); item.className = 'cell'; item.setAttribute('role', 'listitem');
    const button = document.createElement('button'); button.className = 'album-card'; button.type = 'button';
    button.setAttribute('aria-label', `${album.rank}. ${album.name}, ${album.artist}. Ver detalhes.`);
    button.title = `${album.name} — ${album.artist}`;
    button.addEventListener('click', () => details(album, button));
    const cover = document.createElement('span'); cover.className = 'cover';
    const record = document.createElement('span'); record.className = 'cover-record'; record.setAttribute('aria-hidden', 'true'); cover.append(record);
    if (album.image) {
      const image = document.createElement('img');
      image.alt = ''; image.width = image.height = 300;
      image.loading = index < 10 ? 'eager' : 'lazy'; image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => { image.remove(); }, { once: true });
      image.src = album.image; cover.append(image);
    }
    button.append(cover);
    for (const [className, text] of [['rank', `#${album.rank}`], ['album-name', album.name], ['artist-name', album.artist]]) {
      const span = document.createElement('span'); span.className = className; span.textContent = text; button.append(span);
    }
    item.append(button); return item;
  }
  function render(snapshot) {
    clearDownload();
    ui['chart-summary'].hidden = false;
    ui['chart-user'].textContent = `@${snapshot.username}`;
    const shown = snapshot.albums.length, slots = snapshot.cols * snapshot.rows;
    ui['chart-meta'].textContent = `${Core.PERIODS[snapshot.period]} · ${snapshot.cols} × ${snapshot.rows} · ${integerFormat.format(shown)} ${shown === 1 ? 'álbum' : 'álbuns'}`;
    if (!shown) {
      ui['chart-grid'].replaceChildren(); state.cards.clear();
      ui['chart-stage'].hidden = true;
      empty('Nenhum álbum neste período', 'Escolha outro período ou confira se este perfil tem scrobbles de álbuns.');
      return;
    }
    const fragment = document.createDocumentFragment(), nextCards = new Map();
    snapshot.albums.forEach((album, index) => {
      const key = JSON.stringify([album.rank, album.name, album.artist, album.image, album.playcount, album.url]);
      const card = state.cards.get(key) || makeCard(album, index);
      fragment.append(card); nextCards.set(key, card);
    });
    for (let index = shown; index < slots; index++) {
      const key = `empty-${index}`;
      let card = state.cards.get(key);
      if (!card) { card = document.createElement('div'); card.className = 'empty-cell'; card.textContent = '—'; card.setAttribute('aria-hidden', 'true'); }
      fragment.append(card); nextCards.set(key, card);
    }
    state.cards = nextCards;
    ui['chart-grid'].replaceChildren(fragment);
    ui['chart-container'].style.setProperty('--cols', snapshot.cols);
    ui['chart-container'].dataset.dense = String(snapshot.cols > 7);
    ui['chart-stage'].hidden = false; ui['chart-grid'].hidden = false; ui['empty-state'].hidden = true;
  }
  async function loadChart({ focus = false, refresh = false } = {}) {
    if (state.exporting) return;
    const config = validation(focus);
    if (!config) { gate.cancel(); state.loading = false; controls(); return; }
    const key = Core.requestKey(config);
    if (gate.active()?.key === key) return;
    const ticket = gate.start(key);
    state.loading = true; clearError(); clearDownload(); preferences(); controls();
    message('Buscando álbuns no Last.fm…');
    try {
      const result = await client.getAlbums({ ...config, signal: ticket.controller.signal, refresh });
      if (!gate.isCurrent(ticket)) return;
      state.snapshot = { ...config, albums: result.albums, total: result.total };
      render(state.snapshot);
      zoom.setAvailable(state.snapshot.albums.length > 0);
      zoom.reset();
      state.classicScroll = { left: 0, top: 0 };
      applyPreviewFormat();
      if (!result.albums.length) message('Nenhum álbum encontrado neste período.');
      else if (result.albums.length < config.limit) message(`${result.albums.length} álbuns encontrados. Os espaços restantes ficarão vazios.`);
      else message(`${result.albums.length} álbuns carregados.${result.cached ? ' Resultado recente reutilizado.' : ''}`);
      if (focus && window.matchMedia?.('(max-width: 760px)').matches) {
        const preview = $('preview');
        preview.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        preview.focus({ preventScroll: true });
      }
    } catch (error) {
      if (!gate.isCurrent(ticket)) return;
      message('A busca não foi concluída.'); showError(error.message, true);
    } finally {
      if (gate.active() === ticket) { gate.finish(ticket); state.loading = false; controls(); }
    }
  }
  function identityEdited() {
    if (state.exporting) return;
    invalidateStory();
    gate.cancel(); state.loading = false; clearError(); clearDownload();
    ui.username.removeAttribute('aria-invalid'); preferences(); controls();
    if (state.format === 'story') message('Clique em Gerar recap para carregar este usuário e período.');
    else message(selectionMatches() && state.snapshot?.albums.length ? 'Chart pronto para exportar.' : 'Clique em Gerar chart para carregar este usuário e período.');
  }
  function cancelStoryRequest() {
    state.storyRequestId++;
    state.storyController?.abort(); state.storyController = null;
    storyGate.cancel(); state.storyLoading = false;
    if (storyMatchesSelection()) storyState.snapshot = cloneStory(state.storySnapshot);
    controls();
  }
  function sizeEdited() {
    if (state.exporting) return;
    preferences();
    const config = validation();
    if (!config) { gate.cancel(); state.loading = false; controls(); return; }
    clearError();
    if (state.snapshot && Core.identity(state.snapshot) === Core.identity(config)) loadChart();
    else { gate.cancel(); state.loading = false; controls(); message('Clique em Gerar chart para carregar esta configuração.'); }
  }
  function details(album, trigger) {
    ui['album-rank'].textContent = `ÁLBUM #${album.rank}`;
    ui['album-title'].textContent = album.name; ui['album-artist'].textContent = album.artist;
    ui['album-plays'].textContent = `${integerFormat.format(album.playcount)} scrobbles neste período`;
    ui['album-link'].hidden = !album.url;
    if (album.url) ui['album-link'].href = album.url; else ui['album-link'].removeAttribute('href');
    const image = ui['album-cover']; image.hidden = true; image.removeAttribute('src');
    image.onload = () => { image.hidden = false; }; image.onerror = () => { image.hidden = true; };
    if (album.image) image.src = album.image;
    const bodyStyle = document.body.style;
    dialogReturn = {
      trigger,
      x: window.scrollX,
      y: window.scrollY,
      bodyStyle: { position: bodyStyle.position, top: bodyStyle.top, left: bodyStyle.left, width: bodyStyle.width }
    };
    bodyStyle.position = 'fixed';
    bodyStyle.top = `${-dialogReturn.y}px`;
    bodyStyle.left = `${-dialogReturn.x}px`;
    bodyStyle.width = '100%';
    ui['album-dialog'].showModal();
  }
  function restoreDialogContext() {
    if (!dialogReturn) return;
    const saved = dialogReturn;
    dialogReturn = null;
    Object.assign(document.body.style, saved.bodyStyle);
    window.scrollTo(saved.x, saved.y);
    saved.trigger?.focus({ preventScroll: true });
    window.scrollTo(saved.x, saved.y);
  }
  async function exportChart(action = 'download') {
    if (state.exporting || state.loading || state.storyLoading || state.format !== 'classic' || !selectionMatches() || !state.snapshot?.albums.length) return;
    state.exporting = true; state.exportController = new AbortController(); clearError(); clearDownload(); controls();
    const snapshot = { ...state.snapshot, albums: state.snapshot.albums.map(album => ({ ...album })) };
    const controller = state.exportController;
    let canvas;
    try {
      message('Preparando PNG…');
      const rendered = await ChartExporter.render(snapshot, { quality: 'standard', signal: controller.signal,
        onProgress: (done, total) => { ui['export-info'].textContent = `Preparando capas: ${done} de ${total}`; } });
      canvas = rendered.canvas;
      ui['export-info'].textContent = 'Finalizando PNG…';
      const blob = await ChartExporter.toBlob(canvas);
      if (controller.signal.aborted) throw new DOMException('Exportação cancelada.', 'AbortError');
      const filename = Core.filename(snapshot), url = URL.createObjectURL(blob);
      state.download = { blob, url, filename };
      if (action === 'share') {
        let canShareFile = typeof navigator.share === 'function';
        let data;
        if (canShareFile) {
          try {
            data = { files: [new File([blob], filename, { type: 'image/png' })] };
            if (typeof navigator.canShare === 'function') canShareFile = navigator.canShare(data);
          } catch { canShareFile = false; }
        }
        if (!canShareFile) {
          downloadPNG(url, filename);
          message(rendered.missing ? `Este navegador não compartilha imagens. PNG baixado; ${rendered.missing} capas indisponíveis foram substituídas por um disco ilustrado.` : 'Este navegador não compartilha imagens. PNG baixado.');
          return;
        }
        await navigator.share(data);
        message(rendered.missing ? `PNG compartilhado. ${rendered.missing} capas indisponíveis foram substituídas por um disco ilustrado.` : 'PNG compartilhado.');
      } else {
        downloadPNG(url, filename);
        message(rendered.missing ? `PNG pronto. ${rendered.missing} capas indisponíveis foram substituídas por um disco ilustrado.` : 'PNG pronto.');
      }
    } catch (error) {
      if (error.name === 'AbortError' || controller.signal.aborted) message('Exportação cancelada.');
      else { showError(error.message || 'Não foi possível exportar. Tente a qualidade padrão.'); message('O chart continua disponível para uma nova tentativa.'); }
    } finally {
      if (canvas) canvas.width = canvas.height = 0;
      state.exporting = false; state.exportController = null; controls();
    }
  }

  async function exportStory(action = 'download') {
    if (state.exporting || state.loading || state.storyLoading || state.format !== 'story' || !state.storySnapshot) return;
    state.exporting = true; state.exportController = new AbortController(); clearError(); clearDownload(); controls();
    const controller = state.exportController;
    try {
      message('Preparando PNG recap.');
      const svg = await state.storySVGBlob?.text();
      const { blob, filename, missing } = await window.ChartStory.exportPNG({ snapshot: state.storySnapshot, svg, missing: state.storyMissing, quality: 'high', signal: controller.signal });
      if (controller.signal.aborted) throw new DOMException('Exportação cancelada.', 'AbortError');
      const url = URL.createObjectURL(blob);
      state.download = { blob, url, filename };
      if (action === 'share') {
        let canShareFile = typeof navigator.share === 'function', data;
        if (canShareFile) {
          try {
            data = { files: [new File([blob], filename, { type: 'image/png' })] };
            if (typeof navigator.canShare === 'function') canShareFile = navigator.canShare(data);
          } catch { canShareFile = false; }
        }
        if (!canShareFile) {
          downloadPNG(url, filename);
          message(missing ? `Este navegador não compartilha imagens. PNG recap baixado; ${missing} capas indisponíveis foram substituídas por discos ilustrados.` : 'Este navegador não compartilha imagens. PNG recap baixado.');
          return;
        }
        await navigator.share(data);
        message(missing ? `recap compartilhado. ${missing} capas indisponíveis foram substituídas por discos ilustrados.` : 'recap compartilhado.');
      } else {
        downloadPNG(url, filename);
        message(missing ? `PNG recap pronto. ${missing} capas indisponíveis foram substituídas por discos ilustrados.` : 'PNG recap pronto.');
      }
    } catch (error) {
      if (error.name === 'AbortError' || controller.signal.aborted) message('Exportação cancelada.');
      else { showError(error.message || 'Não foi possível exportar o recap.'); message('A prévia do recap continua disponível para uma nova tentativa.'); }
    } finally {
      state.exporting = false; state.exportController = null; controls();
    }
  }

  ui['chart-form'].addEventListener('submit', event => { event.preventDefault(); state.format === 'story' ? loadStory() : loadChart({ focus: true }); });
  ui['retry-btn'].addEventListener('click', () => state.format === 'story' ? loadStory({ refresh: true }) : loadChart({ focus: true, refresh: true }));
  ui['format-classic'].addEventListener('click', () => setFormat('classic'));
  ui['format-story'].addEventListener('click', () => setFormat('story'));
  ui.username.addEventListener('input', identityEdited);
  ui.period.addEventListener('change', () => {
    identityEdited();
    if (ui.username.value.trim()) state.format === 'story' ? loadStory() : loadChart();
  });
  for (const field of [ui.cols, ui.rows]) {
    field.addEventListener('input', () => {
      if (state.exporting) return;
      gate.cancel(); state.loading = false; clearDownload(); controls();
    });
    field.addEventListener('change', sizeEdited);
  }
  document.querySelectorAll('[data-size]').forEach(button => button.addEventListener('click', () => {
    if (state.exporting) return;
    ui.cols.value = ui.rows.value = button.dataset.size; sizeEdited();
  }));
  ui['export-btn'].addEventListener('click', () => state.format === 'story' ? exportStory('download') : exportChart('download'));
  ui['cancel-export'].addEventListener('click', () => { state.exportController?.abort(); if (state.storyLoading) cancelStoryRequest(); });
  ui['close-dialog'].addEventListener('click', () => ui['album-dialog'].close());
  ui['album-dialog'].addEventListener('close', restoreDialogContext);
  ui['album-dialog'].addEventListener('click', event => { if (event.target === ui['album-dialog']) {
    const rect = ui['album-dialog'].getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) ui['album-dialog'].close();
  } });
  ui['share-btn'].addEventListener('click', async () => {
    await (state.format === 'story' ? exportStory('share') : exportChart('share'));
  });
  async function shareSite() {
    const data = { title: 'chart generator', text: 'Crie seu chart com seus discos mais ouvidos no Last.fm.', url: window.location.href };
    if (navigator.share) {
      try { await navigator.share(data); return; }
      catch (error) { if (error.name === 'AbortError') return; }
    }
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(window.location.href); clearError(); message('Link copiado.'); return; }
      catch { /* Fall through to the address bar. */ }
    }
    showError('Não foi possível compartilhar o link.');
  }
  ui['site-share-btn'].addEventListener('click', shareSite);
  window.ChartStory = Object.freeze({ generate: generateStory, getSnapshot: () => cloneStory(storyState.snapshot),
    exportPNG: exportStoryPNG, cancel: cancelStoryRequest });
  let saved;
  try { saved = Core.readPreferences(localStorage); } catch { saved = Core.readPreferences({ getItem: () => null }); }
  ui.username.value = saved.username; ui.period.value = saved.period; ui.cols.value = saved.cols; ui.rows.value = saved.rows;
  setFormat('classic');
  window.addEventListener('pagehide', () => { gate.cancel(); storyGate.cancel(); state.exportController?.abort(); clearDownload(); if (state.storyPreviewURL) URL.revokeObjectURL(state.storyPreviewURL); });
  // Restore interactive controls when a browser resumes this page from its back/forward cache.
  window.addEventListener('pageshow', event => { if (event.persisted) { state.loading = false; state.storyLoading = false; controls(); } });
})();
