/**
ᘎ 𝗡𝗮𝗺𝗲 : ADMUSIFY Music Search, Stream & Lyrics
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Rin imup
ᘎ 𝗕𝗮𝘀𝗲 : https://admusify(.)freebuff(.)site
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
✎ 𝗖𝗮𝗿𝗮 𝗣𝗮𝗸𝗮𝗶 :
npm i axios cheerio
node scrape.js home
node scrape.js search Avenged Sevenfold
node scrape.js section trending
node scrape.js play Hail to the King Avenged Sevenfold
node scrape.js lyrics Hail to the King Avenged Sevenfold
**/

const axios = require('axios');

const creator = 'Rin imup';
const source = 'https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m';
const BASE = 'https://admusify.freebuff.site';
const HEAD = {
  'user-agent':
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
  accept: 'application/json',
  referer: BASE + '/'
};
const SECTION_KEYS = ['trending', 'pop', 'galau', 'dangdut', 'akustik'];

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (message) => ({
  ok: false,
  status: 500,
  creator,
  source,
  data: { message: String(message) }
});
const clean = (text) => String(text || '').replace(/\s+/g, ' ').trim();

const api = async (path, params) => {
  const response = await axios.get(BASE + path, {
    params,
    headers: HEAD,
    timeout: 25000,
    validateStatus: () => true
  });
  if (response.status !== 200) {
    throw new Error(
      'HTTP ' +
        response.status +
        ': ' +
        clean(
          response.data && response.data.message
            ? response.data.message
            : JSON.stringify(response.data).slice(0, 160)
        )
    );
  }
  return response.data;
};

const mapSong = (song) => ({
  id: song.id || '',
  title: song.title || '',
  artist: song.artist || '',
  album: song.album || '',
  cover: song.cover || '',
  duration: Number(song.duration || 0),
  year: song.year || '',
  preview: song.preview || '',
  source: song.source || ''
});

const searchSongs = async (keyword) => {
  const data = await api('/api/search', { q: keyword });
  return {
    query: data.query || keyword,
    songs: (data.songs || []).map(mapSong),
    albums: (data.albums || []).map((album) => ({
      id: album.id || '',
      title: album.title || '',
      artist: album.artist || '',
      cover: album.cover || '',
      year: album.year || '',
      trackCount: Number(album.trackCount || 0)
    })),
    artists: (data.artists || []).map((artist) => ({
      id: artist.id || '',
      name: artist.name || '',
      cover: artist.cover || '',
      count: Number(artist.count || 0)
    })),
    source: data.source || ''
  };
};

const firstSong = async (keyword) => {
  const result = await searchSongs(keyword);
  if (!result.songs.length) {
    throw new Error('Lagu tidak ditemukan: ' + keyword);
  }
  return result.songs[0];
};

const actions = {
  home: {
    sampleInput: '',
    run: async () => {
      const sections = await Promise.all(
        SECTION_KEYS.map(async (key) => {
          const data = await api('/api/section', { key, limit: 10 });
          return {
            key: data.key || key,
            label: data.label || key,
            total: (data.songs || []).length,
            songs: (data.songs || []).map(mapSong)
          };
        })
      );
      if (!sections.some((section) => section.total > 0)) {
        return err('Beranda kosong');
      }
      return ok({ totalSections: sections.length, sections });
    }
  },

  search: {
    sampleInput: 'Avenged Sevenfold',
    run: async (input) => {
      const keyword = clean(input);
      if (!keyword) return err('Isi kata kunci pencarian');
      const result = await searchSongs(keyword);
      if (!result.songs.length) {
        return err('Hasil pencarian kosong: ' + keyword);
      }
      return ok({
        keyword,
        total: result.songs.length,
        songs: result.songs,
        albums: result.albums,
        artists: result.artists,
        source: result.source
      });
    }
  },

  section: {
    sampleInput: 'trending',
    run: async (input, flags) => {
      const key = clean(input).toLowerCase() || 'trending';
      if (!SECTION_KEYS.includes(key)) {
        return err(
          'Section tidak dikenal: ' +
            key +
            '. Pilihan: ' +
            SECTION_KEYS.join(', ')
        );
      }
      const limit = Number(flags && flags.limit) || 10;
      const data = await api('/api/section', { key, limit });
      const songs = (data.songs || []).map(mapSong);
      if (!songs.length) return err('Section kosong: ' + key);
      return ok({
        key: data.key || key,
        label: data.label || key,
        total: songs.length,
        songs
      });
    }
  },

  play: {
    needs: ['search'],
    sampleInput: 'Hail to the King Avenged Sevenfold',
    run: async (input) => {
      const keyword = clean(input);
      if (!keyword) return err('Isi judul atau kata kunci lagu');
      const song = await firstSong(keyword);
      const data = await api('/api/stream', {
        id: song.id,
        title: song.title,
        artist: song.artist,
        duration: song.duration,
        preview: song.preview
      });
      const urls = (data.urls || []).filter(Boolean);
      if (!urls.length) return err('Stream lagu kosong');
      return ok({
        song,
        full: data.full === true,
        duration: Number(data.duration || song.duration),
        source: data.source || '',
        resolvedTitle: data.resolvedTitle || song.title,
        resolvedArtist: data.resolvedArtist || song.artist,
        audio: urls[0],
        urls
      });
    }
  },

  lyrics: {
    needs: ['search'],
    sampleInput: 'Hail to the King Avenged Sevenfold',
    run: async (input) => {
      const keyword = clean(input);
      if (!keyword) return err('Isi judul atau kata kunci lagu');
      const song = await firstSong(keyword);
      const data = await api('/api/lyrics', {
        title: song.title,
        artist: song.artist,
        album: song.album,
        duration: song.duration
      });
      const lines = (data.lines || [])
        .map((line) => ({
          time: Number(line.t || 0),
          text: clean(line.text)
        }))
        .filter((line) => line.text);
      if (!data.found || !lines.length) {
        return err('Lirik tidak ditemukan: ' + song.title);
      }
      return ok({
        song,
        synced: data.synced === true,
        total: lines.length,
        lines,
        text: lines.map((line) => line.text).join('\n')
      });
    }
  }
};

module.exports = { actions, creator, source };

if (require.main === module) {
  const argv = process.argv.slice(2);

  const parseFlags = (arr) => {
    const flags = {};
    const pos = [];
    for (let i = 0; i < arr.length; i++) {
      const arg = arr[i];
      if (arg.startsWith('--')) {
        const key = arg.slice(2);
        const next = arr[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      } else {
        pos.push(arg);
      }
    }
    return { flags, pos };
  };

  const fail = (error) => ({
    ok: false,
    status: 500,
    creator,
    source,
    data: { message: String((error && error.message) || error) }
  });

  const getSample = async (name, cache) => {
    const action = actions[name];
    if (typeof action.sampleInput !== 'function') {
      return action.sampleInput;
    }
    for (const need of action.needs || []) {
      if (!cache[need]) {
        cache[need] = await actions[need]
          .run(await getSample(need, cache), {})
          .catch(fail);
      }
    }
    return action.sampleInput(cache);
  };

  const actionName =
    argv[0] && !argv[0].startsWith('--') ? argv[0] : null;
  const rest = actionName ? argv.slice(1) : argv;
  const { flags, pos } = parseFlags(rest);

  (async () => {
    if (actionName && actions[actionName]) {
      const input = pos.length
        ? pos.join(' ')
        : await getSample(actionName, {}).catch(() => '');
      const result = await actions[actionName]
        .run(input, flags)
        .catch(fail);
      console.log(JSON.stringify(result, null, 2));
    } else if (!actionName) {
      const cache = {};
      let allOk = true;

      for (const name of Object.keys(actions)) {
        if (!cache[name]) {
          try {
            const input = await getSample(name, cache);
            cache[name] = await actions[name].run(input, {});
          } catch (error) {
            cache[name] = fail(error);
          }
        }
      }

      const data = {};
      for (const name of Object.keys(actions)) {
        const result = cache[name];
        if (!result || result.ok !== true) {
          allOk = false;
          data[name] = {
            message:
              (result && result.data && result.data.message) || 'gagal'
          };
        } else {
          data[name] = result.data;
        }
      }

      const allowEmpty = Object.keys(actions).filter(
        (name) => actions[name].allowEmpty
      );
      const out = {
        ok: allOk,
        status: allOk ? 200 : 500,
        creator,
        source,
        data
      };
      if (allowEmpty.length) out.allowEmpty = allowEmpty;
      console.log(JSON.stringify(out, null, 2));
    } else {
      console.log(
        JSON.stringify(
          {
            ok: false,
            status: 400,
            creator,
            source,
            data: {
              message:
                'Action tidak dikenal: ' +
                actionName +
                '. Pilihan: ' +
                Object.keys(actions).join(', ')
            }
          },
          null,
          2
        )
      );
    }
  })();
}
