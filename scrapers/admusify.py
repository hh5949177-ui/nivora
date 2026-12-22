"""Scraper musik ADMUSIFY (admusify.freebuff.site) — port Python dari vendor/admusify.js (Rin imup).

API JSON: /api/search, /api/section, /api/stream. Id lagu di aplikasi = base64url dari
[id, judul, artis, durasi, preview] sehingga /api/stream (butuh metadata) tetap bisa dipanggil
walau server restart / serverless.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import random
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

import requests

from .music import CATEGORIES  # hanya daftar kategori (warna & kata kunci)

log = logging.getLogger("admusify")
BASE = (os.getenv("ADMUSIFY_URL") or "https://admusify.freebuff.site").rstrip("/")
UA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36"
HEAD = {"User-Agent": UA, "Accept": "application/json", "Referer": BASE + "/"}
SECTIONS = [("trending", "Lagu Trending", "#ff5722"), ("pop", "Pop", "#e91e63"), ("galau", "Galau", "#5c6bc0"),
            ("dangdut", "Dangdut", "#9ccc65"), ("akustik", "Akustik", "#26a69a")]
_s = requests.Session()
_PROXY = os.getenv("MUSIC_PROXY") or os.getenv("YT_PROXY")
if _PROXY:
    _s.proxies.update({"http": _PROXY, "https": _PROXY})
_cache: dict[str, tuple[float, object]] = {}
_lock = threading.Lock()


class MusicError(Exception):
    def __init__(self, msg: str, code: int = 502):
        super().__init__(msg)
        self.code = code


def _clean(t) -> str:
    return re.sub(r"\s+", " ", str(t or "")).strip()


def _get(path: str, params: dict | None = None, timeout: int = 20):
    last = None
    for attempt in range(1 if os.getenv("VERCEL") else 2):
        try:
            r = _s.get(BASE + path, params=params, headers=HEAD, timeout=min(timeout, 9) if os.getenv("VERCEL") else timeout)
            if r.status_code != 200:
                try:
                    msg = (r.json() or {}).get("message")
                except ValueError:
                    msg = None
                raise MusicError(f"HTTP {r.status_code}: {_clean(msg or r.text[:140])}")
            return r.json()
        except requests.RequestException as e:
            last = MusicError(f"Server musik tidak bisa diakses ({e.__class__.__name__})")
            time.sleep(0.6)
        except MusicError as e:
            last = e
            if "HTTP 4" in str(e):
                break
            time.sleep(0.6)
    raise last or MusicError("Gagal menghubungi server musik")


def _cached(key: str, ttl: int, fn):
    now = time.time()
    with _lock:
        hit = _cache.get(key)
    if hit and now - hit[0] < ttl:
        return hit[1]
    v = fn()
    with _lock:
        _cache[key] = (now, v)
        if len(_cache) > 300:
            for k in sorted(_cache, key=lambda x: _cache[x][0])[:60]:
                _cache.pop(k, None)
    return v


# ------------------------------------------------------------------ id <-> lagu
def _enc(s: dict) -> str:
    raw = json.dumps([s.get("id") or "", s.get("title") or "", s.get("artist") or "", int(s.get("duration") or 0), s.get("preview") or ""],
                     ensure_ascii=False, separators=(",", ":"))
    return "a" + base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=")


def _dec(tid: str) -> dict:
    if not tid or tid[0] != "a" or len(tid) > 2000:
        raise MusicError("Id lagu tidak valid (lagu dari sumber lama). Cari ulang lagunya.", 400)
    try:
        arr = json.loads(base64.urlsafe_b64decode(tid[1:] + "=" * (-len(tid[1:]) % 4)))
        return {"id": arr[0], "title": arr[1], "artist": arr[2], "duration": arr[3], "preview": arr[4]}
    except Exception as e:  # noqa: BLE001
        raise MusicError("Id lagu rusak", 400) from e


def _track(s: dict) -> dict:
    return {"id": _enc(s), "title": s.get("title") or "Tanpa judul", "artist": s.get("artist") or "Artis",
            "duration": int(s.get("duration") or 0), "cover": s.get("cover") or "", "views": ""}


# ------------------------------------------------------------------ pencarian / beranda
def search(q: str, limit: int = 30, offset: int = 0, region: str = "ID", lang: str = "id") -> list[dict]:
    q = _clean(q)

    def go():
        data = _get("/api/search", {"q": q})
        out, seen = [], set()
        for s in data.get("songs") or []:
            if s.get("id") and s["id"] not in seen:
                seen.add(s["id"])
                out.append(_track(s))
        return out

    return _cached("s:" + q.lower(), 900, go)[offset: offset + limit]


def _section(key: str, limit: int = 14) -> list[dict]:
    def go():
        data = _get("/api/section", {"key": key, "limit": limit})
        return [_track(s) for s in (data.get("songs") or []) if s.get("id")]

    return _cached(f"sec:{key}:{limit}", 900, go)


def home(region: str = "ID", lang: str = "id", seed: str | None = None) -> list[dict]:
    rng = random.Random(seed)
    cats = rng.sample(CATEGORIES, 2)
    jobs = [("sec", c) for c in SECTIONS] + [("cat", c) for c in cats]

    def run(job):
        kind, c = job
        try:
            items = _section(c[0]) if kind == "sec" else search(c[2], 14, 0, region, lang)
        except MusicError as e:
            log.warning("rak %s gagal: %s", c[0], e)
            return None, str(e)
        if kind == "sec":
            rng2 = random.Random(f"{seed}{c[0]}")
            items = items[:]
            rng2.shuffle(items)
            return {"id": c[0], "title": c[1], "color": c[2], "items": items}, None
        return {"id": c[0], "title": c[1], "color": c[3], "items": items}, None

    with ThreadPoolExecutor(max_workers=4) as ex:
        res = list(ex.map(run, jobs))
    shelves = [r for r, _ in res if r and r["items"]]
    if not shelves:
        raise MusicError(next((e for _, e in res if e), "Tidak ada hasil dari server musik"))
    rng.shuffle(shelves)
    return shelves


def categories() -> list[dict]:
    return [{"id": c[0], "title": c[1], "query": c[2], "color": c[3]} for c in CATEGORIES]


# ------------------------------------------------------------------ audio
def _mime(u: str) -> str:
    p = urlparse(u).path.lower()
    return "audio/mp4" if p.endswith((".m4a", ".mp4", ".aac")) else "audio/ogg" if p.endswith((".ogg", ".opus")) else "audio/webm" if p.endswith(".webm") else "audio/mpeg"


def audio_info(tid: str, fresh: bool = False) -> dict:
    song = _dec(tid)

    def go():
        data = _get("/api/stream", {"id": song["id"], "title": song["title"], "artist": song["artist"],
                                     "duration": song["duration"], "preview": song["preview"]}, timeout=25)
        urls = [u for u in (data.get("urls") or []) if isinstance(u, str) and u.startswith("http")]
        if not urls:
            raise MusicError("Stream lagu kosong")
        return {"url": urls[0], "urls": urls, "mime": _mime(urls[0]), "bitrate": 0, "length": None, "full": data.get("full") is True}

    if fresh:
        with _lock:
            _cache.pop("au:" + tid, None)
    return _cached("au:" + tid, 1200, go)


def open_stream(tid: str, range_header: str | None):
    last = 0
    for attempt in range(2):
        info = audio_info(tid, fresh=attempt > 0)
        for u in info["urls"][:3]:
            h = {"User-Agent": UA, "Referer": BASE + "/"}
            if range_header:
                h["Range"] = range_header
            try:
                r = _s.get(u, headers=h, stream=True, timeout=20)
            except requests.RequestException:
                continue
            if r.status_code in (200, 206):
                return r
            last = r.status_code
            r.close()
    raise MusicError(f"Sumber audio menolak (HTTP {last})" if last else "Sumber audio tidak bisa diakses")
