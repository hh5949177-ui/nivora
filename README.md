# Komik & Musik

Web baca komik + pemutar musik (tanpa video) dengan scraper dari `mixscrap` (Komiku) dan `ytscrape` (YouTube).

## Menjalankan
```bash
pip install -r requirements.txt
python app.py            # buka http://localhost:5000
```
Coba tampilan tanpa internet/scraper: `MOCK=1 python app.py` (data demo, bukan konten asli).

Opsional: `PORT=8080`, `KOMIKU=https://komiku.org`, `HTTPS_PROXY=...` bila IP diblokir.

## Struktur
- `app.py` — server Flask + API (`/api/comics/*`, `/api/music/*`, `/api/img` proxy gambar)
- `scrapers/komiku.py` — port `komiku-service.js` (selector sama) ke Python
- `scrapers/music.py` — memakai `vendor/ytscrape` (tanpa API key); audio diputar lewat YouTube IFrame tersembunyi
- `static/` — frontend (ES modules, tanpa build)

## Fitur
Beranda komik acak tiap refresh · strike api (hari beruntun, level api, poin, kalender 28 hari) · dock 4 tombol ·
musik bergaya Spotify/YT Music (cari, rak, antrean, timer tidur) · library (lagu disukai, playlist sendiri, bookmark komik, riwayat) ·
chapter 1 di paling atas · reader layar penuh · pemutar mini di atas tengah (hilang saat scroll) · kotak musik melayang saat layar penuh
(geser bebas, lepas → menempel ke pinggir, tap → tombol matikan) · 28 pengaturan · 76 tema (default Material You hitam-putih).

## Catatan
- Jika musik "Gagal memuat": pesan error asli dari YouTube kini ditampilkan. Bila IP diblokir, jalankan dengan `YT_PROXY=http://user:pass@host:port python app.py`.
- Pemblokir iklan: kartu paling atas di Settings, dan tombol perisai di bar atas reader.

## Musik (scraper auralys)
`scrapers/music.py` adalah port Python dari `vendor/auralys.js`: pencarian lewat YouTube Music, audio langsung lewat client VISIONOS.
Audio dialirkan oleh server (`/api/music/stream/<id>`) ke elemen `<audio>` — tanpa video/iframe. Bila lagu gagal diputar, alasan aslinya muncul di toast.
Server dan perangkat sebaiknya satu jaringan/IP, karena URL googlevideo terikat IP yang meminta.

## Komik (scraper komiku.js)
`scrapers/komiku.py` kini mengikuti `vendor/komiku.js`: gambar chapter diambil dari `<img class="klazy">`, daftar chapter dari `#Daftar_Chapter a[itemprop=url]`, dan URL asli dari hasil pencarian dipakai untuk membuka detail/chapter.

## Strike
Membaca chapter (sampai separuh) **dan** mendengarkan lagu (≥ 1 menit per lagu) sama-sama menambah strike, poin, dan target harian.

## Catatan perbaikan terbaru
- Detail komik kini memakai URL asli hasil scrape (dikirim sebagai `?u=`), lalu mencoba beberapa pola URL, lalu pencarian fuzzy. Pesan error menampilkan URL yang dicoba.
- Cover musik: dicoba lewat proxy server, lalu URL langsung, lalu thumbnail ytimg.

## Bahasa, gaya iOS, diagnosa
- Settings → Bahasa: Indonesia, English, Español, 日本語 (kamus di `static/js/i18n.js`; tambah bahasa dengan satu kolom baru).
- Settings → Gaya desain: Material / iOS. Grup tema "iOS" (22 tema) otomatis menyalakan gaya iOS.
- Settings → Diagnosa → Tes, atau buka `/api/diag`: menunjukkan apakah server bisa mengakses Komiku & YouTube Music, beserta pesan errornya.

## Anime (avanime.id)
- Tab **Anime** di dock: beranda, pencarian, detail + daftar episode, pemutar dengan pilihan server/kualitas dan subtitle.
- Scraper: `scrapers/avanime.py` (port dari `vendor/avanime.js`). Data diambil dari JSON di halaman (`anime-view-data`, `episodes-data`); URL `/play/...` ditukar saat server dipilih; video diputar lewat proxy server (`/api/anime/proxy`, Referer + Range + HLS).
- Alamat situs: Settings → Anime, atau env `ANIME_URLS`. Proxy keluar: env `ANIME_PROXY`.
- Beranda avanime tidak punya API daftar: halaman 1 = tautan anime di beranda, halaman berikutnya = hasil pencarian kata kunci populer.

## Catatan terbaru
- Pemutar anime: tombol layar penuh sendiri ("mode bioskop") — tidak memicu pop-up "tarik dari atas layar" milik browser.
- Musik: lagu yang diputar di luar playlist akan lanjut ke lagu acak lain saat selesai; dari playlist/Lagu Disukai mengikuti antrean.
- Cover: ditampilkan utuh dengan latar blur dari gambar yang sama.

## Pemutar anime
- Kontrol kustom: ketuk = tampil/sembunyi, ketuk 2x kiri/kanan = ±10 dtk, **tahan layar = 2×** (lepas = normal).
- Layar penuh = "mode bioskop" (otomatis diputar ke landscape). Layar penuh asli browser: Settings → Anime.

## Ikon & splash
Ikon ada di `static/icons/`, manifest di `static/manifest.json`. Di Chrome Android: menu ⋮ → "Tambahkan ke layar utama" / "Instal aplikasi" agar memakai ikon ini, splash, dan tanpa bilah browser.

## Sumber anime: nontonanime.id
Scraper `scrapers/nonton.py` (port dari `vendor/nonton-anime.js`). ID anime = slug; episode diambil dari daftar di halaman detail. Alamat lain: env `NONTON_URLS` atau Settings → Anime.

## Hosting di Vercel
1. Unggah folder proyek ini ke GitHub, lalu di vercel.com → Add New → Project → pilih repo-nya (Framework: Other, tanpa build command). Atau: `npm i -g vercel && vercel --prod` dari folder ini.
2. Opsional (Settings → Environment Variables): `NONTON_URLS`, `ANIME_PROXY`.
3. Batasan Vercel: fungsi serverless dibatasi waktu (maks 60 dtk di konfigurasi ini) dan ukuran respons ±4,5 MB, sehingga **streaming musik (proxy YouTube) tidak bisa berjalan**, dan video anime diputar langsung dari sumbernya (tanpa proxy). Komik dan daftar anime berjalan normal. Untuk semua fitur gunakan VPS / Render / Railway / Fly.io (`python app.py` atau `gunicorn app:app`).
- Jika Komiku menolak IP Vercel ("Semua sumber Komiku tidak bisa diakses"): isi env `KOMIKU_PROXY` (mis. `http://user:pass@host:port`) atau jalankan di VPS/lokal. Wilayah fungsi diset ke Singapura (`sin1`).

## Hosting server biasa (Render / Koyeb / Railway / Docker) — disarankan untuk musik & video
Server ini mendukung streaming panjang (musik, video anime) yang tidak bisa di Vercel.
- **Render**: unggah ke GitHub → render.com → New → Blueprint (membaca `render.yaml`) atau Web Service dengan Start Command dari `Procfile`. Pilih region Singapore.
- **Koyeb / Railway / Fly.io**: deploy dari repo (memakai `Dockerfile`/`Procfile`).
- **Docker**: `docker build -t komik-musik . && docker run -p 8000:8000 komik-musik`
- Catatan: IP datacenter sering diblokir YouTube/Komiku/situs anime. Bila ya, isi env `YT_PROXY` (musik), `KOMIKU_PROXY` (komik), `ANIME_PROXY` (anime) dengan proxy residensial, atau jalankan di HP/PC sendiri.
- Jangan pakai `vercel.json`/folder `api` pada hosting ini (boleh dihapus).

## Akses dari mana saja tanpa Vercel (disarankan)
YouTube, Komiku dan situs anime memblokir IP datacenter (Vercel/Render). Jalankan di HP (Termux) lalu buka lewat Cloudflare Tunnel:
`APP_PASSWORD=rahasia123 sh tunnel.sh` → salin alamat `https://...trycloudflare.com`. Alamat berubah tiap dijalankan ulang.
`APP_PASSWORD` (opsional) menambah kata sandi dasar; wajib bila alamat dibagikan.

## Sumber musik: ADMUSIFY
`scrapers/admusify.py` (port dari `vendor/admusify.js`). Alamat lain: env `ADMUSIFY_URL`; proxy keluar: `MUSIC_PROXY`. Lagu lama di Library yang berasal dari YouTube tidak bisa diputar lagi — cari ulang. `scrapers/music.py` (YouTube) tidak lagi dipakai selain daftar kategori.
