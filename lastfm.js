(function (root) {
  'use strict';
  const Core = typeof module !== 'undefined' && module.exports ? require('./chart-core.js') : root.ChartCore;
  const ERRORS = {
    6: 'Usuário não encontrado. Confira o nome informado.', 10: 'A chave de acesso ao Last.fm não está válida.',
    11: 'O Last.fm está temporariamente indisponível. Tente novamente.',
    16: 'O Last.fm não conseguiu concluir a busca. Tente novamente.',
    26: 'O acesso desta aplicação ao Last.fm está suspenso.',
    29: 'Muitas buscas em pouco tempo. Aguarde um momento e tente novamente.'
  };
  const abortError = () => new DOMException('Busca cancelada.', 'AbortError');

  function createClient({ apiKey, fetchImpl = (...args) => fetch(...args), timeoutMs = 15000, ttlMs = 300000, now = Date.now } = {}) {
    const cache = new Map(), storyCache = new Map();

    async function request(params, signal, resource = 'topalbums') {
      if (signal?.aborted) throw abortError();
      const controller = new AbortController();
      const cancel = () => controller.abort();
      signal?.addEventListener('abort', cancel, { once: true });
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
      try {
        const responseKey = resource === 'info' ? 'user' : resource;
        const query = new URLSearchParams({ method: `user.get${resource}`, api_key: apiKey, format: 'json', ...params });
        const response = await fetchImpl(`https://ws.audioscrobbler.com/2.0/?${query}`, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (signal?.aborted) throw abortError();
        if (!response.ok) throw new Error(response.status === 429 ? ERRORS[29] : 'Não foi possível consultar o Last.fm. Tente novamente.');
        const data = await response.json();
        if (signal?.aborted) throw abortError();
        if (data?.error) throw new Error(ERRORS[data.error] || 'O Last.fm retornou um erro. Tente novamente.');
        if (!data?.[responseKey] || typeof data[responseKey] !== 'object') throw new Error('O Last.fm retornou dados inesperados. Tente novamente.');
        return data[responseKey];
      } catch (error) {
        if (signal?.aborted) throw abortError();
        if (timedOut) throw new Error('O Last.fm demorou para responder. Tente novamente.');
        if (error instanceof TypeError) throw new Error('Não foi possível conectar ao Last.fm. Confira sua conexão.');
        if (error instanceof SyntaxError) throw new Error('O Last.fm retornou uma resposta inválida. Tente novamente.');
        throw error;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
      }
    }

    async function getAlbums({ username, period, limit, signal, refresh = false }) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 400) throw new Error('Quantidade inválida de álbuns.');
      if (signal?.aborted) throw abortError();
      const key = Core.identity({ username, period });
      const saved = cache.get(key);
      if (!refresh && saved && now() - saved.time < ttlMs && (saved.albums.length >= limit || saved.exhausted)) {
        // Promote recently used entries without retaining an unbounded browsing history.
        cache.delete(key); cache.set(key, saved);
        return { ...saved, albums: saved.albums.slice(0, limit), cached: true };
      }
      const albums = [];
      const perPage = Math.min(100, limit);
      let total = null, exhausted = false;
      for (let page = 1; page <= Math.ceil(limit / perPage); page++) {
        const top = await request({ user: username, period, limit: String(perPage), page: String(page) }, signal);
        const raw = top.album == null ? [] : Array.isArray(top.album) ? top.album : [top.album];
        const attr = top['@attr'] || {};
        if (attr.total != null && Number.isFinite(Number(attr.total))) total = Math.max(0, Number(attr.total));
        raw.forEach((album, index) => {
          const item = Core.normalizeAlbum(album, (page - 1) * perPage + index);
          if (item) albums.push(item);
        });
        const pages = Number(attr.totalPages);
        exhausted = raw.length < perPage || (total !== null && page * perPage >= total) || (pages > 0 && page >= pages);
        if (exhausted || albums.length >= limit) break;
      }
      if (signal?.aborted) throw abortError();
      const entry = { albums, total, exhausted, time: now() };
      cache.delete(key); cache.set(key, entry);
      while (cache.size > 12) cache.delete(cache.keys().next().value);
      return { ...entry, albums: albums.slice(0, limit), cached: false };
    }

    function periodRange(period, timestamp) {
      const end = Math.floor(timestamp / 1000), start = new Date(timestamp);
      if (period === '7day') start.setUTCDate(start.getUTCDate() - 7);
      else {
        const months = { '1month': 1, '3month': 3, '6month': 6, '12month': 12 }[period];
        if (!months) throw new Error('Período inválido para contagem de scrobbles.');
        const day = start.getUTCDate();
        start.setUTCDate(1); start.setUTCMonth(start.getUTCMonth() - months);
        const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
        start.setUTCDate(Math.min(day, lastDay));
      }
      return { from: String(Math.floor(start.getTime() / 1000)), to: String(end) };
    }

    const items = value => value == null ? [] : Array.isArray(value) ? value : [value];
    const isNowPlaying = track => track?.['@attr']?.nowplaying === 'true' || track?.nowplaying === 'true';
    async function countRecentScrobbles({ username, period, signal }) {
      const range = periodRange(period, now());
      const params = { user: username, ...range, limit: '200' };
      const first = await request({ ...params, page: '1' }, signal, 'recenttracks');
      const attrs = first['@attr'] || {};
      const pages = Number(attrs.totalPages), pageSize = Number(attrs.perPage) || 200;
      const countScrobbles = value => items(value.track).filter(track => !isNowPlaying(track)).length;
      if (!Number.isInteger(pages) || pages < 0) throw new Error('O Last.fm não informou a paginação das reproduções.');
      if (pages === 0) return 0;
      if (pages === 1) return countScrobbles(first);
      const last = await request({ ...params, page: String(pages) }, signal, 'recenttracks');
      const totalRows = (pages - 1) * pageSize + countScrobbles(last);
      return Math.max(0, totalRows - (items(first.track).some(isNowPlaying) ? 1 : 0));
    }

    async function getStoryData({ username, period, signal, refresh = false }) {
      if (signal?.aborted) throw abortError();
      const key = Core.identity({ username, period }), saved = storyCache.get(key);
      if (!refresh && saved && now() - saved.time < ttlMs) {
        storyCache.delete(key); storyCache.set(key, saved);
        return { ...saved.data, topArtists: saved.data.topArtists.map(item => ({ ...item })), topTracks: saved.data.topTracks.map(item => ({ ...item })), cached: true };
      }
      const controller = new AbortController(), cancel = () => controller.abort();
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        const [artists, tracks, totalScrobbles] = await Promise.all([
          request({ user: username, period, limit: '5', page: '1' }, controller.signal, 'topartists'),
          request({ user: username, period, limit: '10', page: '1' }, controller.signal, 'toptracks'),
          period === 'overall'
            ? request({ user: username }, controller.signal, 'info').then(user => Math.max(0, Number.parseInt(user.playcount, 10) || 0))
            : countRecentScrobbles({ username, period, signal: controller.signal })
        ]);
        if (signal?.aborted) throw abortError();
        const data = { topArtists: items(artists.artist), topTracks: items(tracks.track), totalScrobbles };
        storyCache.delete(key); storyCache.set(key, { data, time: now() });
        while (storyCache.size > 12) storyCache.delete(storyCache.keys().next().value);
        return { ...data, topArtists: data.topArtists.map(item => ({ ...item })), topTracks: data.topTracks.map(item => ({ ...item })), cached: false };
      } catch (error) {
        controller.abort();
        throw error;
      } finally {
        signal?.removeEventListener('abort', cancel);
      }
    }
    return { getAlbums, getStoryData };
  }
  const api = { createClient };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LastfmClient = api;
})(globalThis);
