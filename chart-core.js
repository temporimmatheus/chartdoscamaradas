(function (root) {
  'use strict';
  const PERIODS = Object.freeze({
    '7day': 'Últimos 7 dias', '1month': 'Último mês', '3month': 'Últimos 3 meses',
    '6month': 'Últimos 6 meses', '12month': 'Último ano', overall: 'Desde sempre'
  });

  function dimensions(cols, rows) {
    const values = [cols, rows].map(value => String(value).trim());
    const numbers = values.map(Number);
    if (values.some(value => !value) || numbers.some(value => !Number.isInteger(value) || value < 1 || value > 20)) {
      throw new Error('Use números inteiros de 1 a 20 para colunas e linhas.');
    }
    return { cols: numbers[0], rows: numbers[1], limit: numbers[0] * numbers[1] };
  }

  function config(values) {
    const size = dimensions(values.cols, values.rows);
    const username = String(values.username || '').trim();
    if (!username || username.length > 100 || /[\s/?#\\]/u.test(username)) {
      throw new Error('Informe apenas seu nome de usuário do Last.fm, sem espaços ou link.');
    }
    if (!Object.hasOwn(PERIODS, values.period)) throw new Error('Escolha um período válido.');
    return { username, period: values.period, ...size };
  }

  function identity(value) { return `${value.username.trim().toLowerCase()}|${value.period}`; }
  function requestKey(value) { return `${identity(value)}|${value.cols}x${value.rows}`; }
  function matches(a, b) { return Boolean(a && b && requestKey(a) === requestKey(b)); }

  function safeURL(value, lastfmOnly = false) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:') return '';
      if (lastfmOnly && url.hostname !== 'last.fm' && !url.hostname.endsWith('.last.fm')) return '';
      return url.href;
    } catch { return ''; }
  }

  function normalizeAlbum(album, index) {
    if (!album || typeof album.name !== 'string' || !album.name.trim()) return null;
    const images = Array.isArray(album.image) ? album.image : [];
    const preferred = ['extralarge', 'mega', 'large', 'medium', 'small']
      .map(size => images.find(image => image.size === size)?.['#text']);
    const image = [...preferred, ...images.map(item => item['#text'])].map(url => safeURL(url)).find(Boolean) || '';
    return {
      rank: index + 1, name: album.name,
      artist: (typeof album.artist === 'string' ? album.artist : album.artist?.name) || 'Artista desconhecido',
      image: image.includes('2a96cbd8b46e442fc41c2b86b821562f') ? '' : image,
      playcount: Math.max(0, Number.parseInt(album.playcount, 10) || 0), url: safeURL(album.url, true)
    };
  }

  function exportLayout(cols, rows, quality = 'standard') {
    dimensions(cols, rows);
    const cell = 220, gap = 14, margin = 28, header = 104, text = 84, footer = 44;
    const logicalWidth = margin * 2 + cols * cell + (cols - 1) * gap;
    const logicalHeight = margin * 2 + header + rows * (cell + text) + (rows - 1) * gap + footer;
    const maxEdge = quality === 'high' ? 4096 : 2400;
    const maxPixels = quality === 'high' ? 4_000_000 : 2_000_000;
    const scale = Math.min(2, maxEdge / logicalWidth, maxEdge / logicalHeight, Math.sqrt(maxPixels / (logicalWidth * logicalHeight)));
    return { cell, gap, margin, header, text, footer, logicalWidth, logicalHeight, scale,
      width: Math.max(1, Math.floor(logicalWidth * scale)), height: Math.max(1, Math.floor(logicalHeight * scale)) };
  }

  function storySnapshot(value) {
    const username = String(value?.username || '').trim();
    const period = value?.period;
    if (!username || username.length > 100 || /[\s/?#\\]/u.test(username)) throw new Error('Informe um nome de usuário válido para o Story.');
    if (!Object.hasOwn(PERIODS, period)) throw new Error('Escolha um período válido para o Story.');
    const totalValue = value?.totalScrobbles;
    const totalScrobbles = typeof totalValue === 'number' ? totalValue : /^\d+$/u.test(String(totalValue ?? '')) ? Number(totalValue) : NaN;
    if (!Number.isSafeInteger(totalScrobbles) || totalScrobbles < 0) throw new Error('Total de scrobbles inválido para o Story.');
    const imageURL = item => {
      const images = Array.isArray(item?.image) ? item.image : [];
      const preferred = ['extralarge', 'mega', 'large', 'medium', 'small']
        .map(size => images.find(image => image?.size === size)?.['#text']);
      return [...preferred, ...images.map(image => image?.['#text']), typeof item?.image === 'string' ? item.image : '']
        .map(url => safeURL(url)).find(Boolean) || '';
    };
    const topArtists = (Array.isArray(value.topArtists) ? value.topArtists : []).slice(0, 5).flatMap((artist, index) => {
      const name = typeof artist?.name === 'string' ? artist.name.trim() : '';
      if (!name) return [];
      return [{ rank: Number.parseInt(artist.rank ?? artist['@attr']?.rank, 10) || index + 1, name,
        playcount: Math.max(0, Number.parseInt(artist.playcount, 10) || 0), url: safeURL(artist.url, true), image: imageURL(artist) }];
    });
    const topTracks = (Array.isArray(value.topTracks) ? value.topTracks : []).slice(0, 10).flatMap((track, index) => {
      const name = typeof track?.name === 'string' ? track.name.trim() : '';
      const artistValue = typeof track?.artist === 'string' ? track.artist : track?.artist?.name;
      const artist = typeof artistValue === 'string' ? artistValue.trim() : '';
      if (!name || !artist) return [];
      return [{ rank: Number.parseInt(track.rank ?? track['@attr']?.rank, 10) || index + 1, name, artist,
        playcount: Math.max(0, Number.parseInt(track.playcount, 10) || 0), url: safeURL(track.url, true), image: imageURL(track) }];
    });
    const featuredAlbums = (Array.isArray(value.featuredAlbums) ? value.featuredAlbums : []).slice(0, 5).flatMap((album, index) => {
      const name = typeof album?.name === 'string' ? album.name.trim() : '';
      const artistValue = typeof album?.artist === 'string' ? album.artist : album?.artist?.name;
      const artist = typeof artistValue === 'string' ? artistValue.trim() : '';
      if (!name || !artist) return [];
      return [{ rank: Number.parseInt(album.rank, 10) || index + 1, name, artist,
        playcount: Math.max(0, Number.parseInt(album.playcount, 10) || 0), url: safeURL(album.url, true), image: imageURL(album) }];
    });
    if (featuredAlbums.length < 3) throw new Error('São necessárias ao menos três capas para gerar o Story.');
    return { version: 1, kind: 'story-summary', username, period, topArtists, topTracks, totalScrobbles, featuredAlbums };
  }

  function storyLayout(quality = 'standard') {
    const scale = quality === 'high' ? 1.5 : 1;
    const width = 900 * scale, height = 1600 * scale;
    return { logicalWidth: 900, logicalHeight: 1600, scale, width, height, aspectRatio: '9:16' };
  }

  function storyFilename(snapshot) {
    const username = String(snapshot.username || '').replace(/[^\p{L}\p{N}_.-]/gu, '_').slice(0, 100) || 'usuario';
    return `lastfm-${username}-${snapshot.period}-recap.png`;
  }

  function filename(snapshot) {
    const username = snapshot.username.replace(/[^\p{L}\p{N}_.-]/gu, '_').slice(0, 100) || 'usuario';
    return `lastfm-${username}-${snapshot.period}-${snapshot.cols}x${snapshot.rows}.png`;
  }

  // A new request invalidates every previous response, even when abort is ignored by a transport.
  function createRequestGate() {
    let current = null, sequence = 0;
    return {
      start(key) {
        current?.controller.abort();
        const ticket = { key, id: ++sequence, controller: new AbortController() };
        current = ticket;
        return ticket;
      },
      isCurrent: ticket => current === ticket && !ticket.controller.signal.aborted,
      active: () => current,
      finish(ticket) { if (current === ticket) current = null; },
      cancel() { current?.controller.abort(); current = null; }
    };
  }

  function readPreferences(storage) {
    const defaults = { username: '', period: '1month', cols: 5, rows: 5, view: 'fit', quality: 'standard' };
    try {
      const saved = JSON.parse(storage.getItem('chartgen.preferences.v2'));
      if (!saved || typeof saved !== 'object') return defaults;
      let size;
      try { size = dimensions(saved.cols, saved.rows); } catch { size = dimensions(5, 5); }
      return { username: typeof saved.username === 'string' ? saved.username.slice(0, 100) : '',
        period: Object.hasOwn(PERIODS, saved.period) ? saved.period : defaults.period,
        cols: size.cols, rows: size.rows, view: saved.view === 'detail' ? 'detail' : 'fit',
        quality: saved.quality === 'high' ? 'high' : 'standard' };
    } catch { return defaults; }
  }

  const api = { PERIODS, dimensions, config, identity, requestKey, matches, safeURL, normalizeAlbum, exportLayout,
    storySnapshot, storyLayout, storyFilename, filename, createRequestGate, readPreferences };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChartCore = api;
})(globalThis);
