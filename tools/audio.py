"""Kurs-Aufnahmen einmalig mit ElevenLabs erzeugen und als Dateien ins Repo legen.

Ergebnis: audio/<h>.mp3 (h = erste 16 Hex von sha256(Text)) + audio/index.json.
Die App spielt diese Dateien auf allen Geräten ohne Key ab (js/tts.js).
Texte müssen exakt denen entsprechen, die die App abspielt → Logik wie js/course.js courseTexts().

Aufrufe (im Projektordner, PowerShell):
  $env:ELEVENLABS_API_KEY = "..."           # Key nur für diese Sitzung setzen, nie ins Repo
  python tools/audio.py --dry               # nur zählen: Texte, Zeichen, Credits
  python tools/audio.py --voices            # spanische Stimmen des Accounts auflisten
  python tools/audio.py --limit 200         # erste 200 fehlende erzeugen (zum Probehören)
  python tools/audio.py                     # alles Fehlende erzeugen (fortsetzbar, Vorhandenes kostet nichts)
  python tools/audio.py --prune             # Dateien löschen, deren Text es nicht mehr gibt
Danach: config.js-Version erhöhen, committen, pushen.
"""
import argparse, concurrent.futures as cf, hashlib, json, os, re, sys, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'audio'
API = 'https://api.elevenlabs.io/v1'
FORMAT = 'mp3_22050_32'
DEFAULT_VOICE = 'JbrH2BtbUMVi3ngghEHo'  # „Dani – Calm, Clear, Educational“ (es-ES, ElevenLabs-Bibliothek)
DEFAULT_NAME = 'Dani'
TEST_TEXT = 'Hola, ¿cómo estás? Me gusta el español.'
FIELDS = {'vocab': ['id', 'es', 'de', 't', 'r', 'ex', 'exDe', 'u']}


def spoken(t):
    return re.sub(r'\s+', ' ', str(t or '')).strip()


def hash_of(t):
    return hashlib.sha256(spoken(t).encode('utf-8')).hexdigest()[:16]


def load_items():
    idx = json.loads((ROOT / 'data/index.json').read_text(encoding='utf-8'))
    for p in idx.get('p', []):
        ty = {'drills': 'drill', 'dialogs': 'dialog'}.get(p['ty'], p['ty'])
        j = json.loads((ROOT / 'data' / p['f']).read_text(encoding='utf-8'))
        rows = j if isinstance(j, list) else j.get('d', [])
        fields = (j.get('f') if isinstance(j, dict) else None) or FIELDS.get(ty)
        for row in rows:
            it = dict(zip(fields, row)) if isinstance(row, list) else dict(row)
            it['ty'] = ty
            yield it


def plain(ex):
    m = re.match(r'^(.*?)\[([^\]]+)\](.*)$', str(ex or ''), re.S)
    return m.group(1) + m.group(2) + m.group(3) if m else (ex or '')


def solved(x):
    s = x['q'].replace('___', x['a'], 1)
    s = re.sub(r'\s*\([^)]*\)\s*$', '', s)
    return re.sub(r'\s*→\s*', ', ', s, count=1)


def course_texts():
    out = []
    for it in load_items():
        ty = it['ty']
        if ty == 'vocab':
            out += [it.get('es'), it.get('ex')]
        elif ty == 'verb':
            f = it.get('f') or []
            out += [it.get('es'), plain(it.get('ex')), ', '.join(f), *f]
        elif ty == 'grammar':
            for s in it.get('sec') or []:
                out += [e[0] for e in s.get('ex') or []]
            out += [solved(x) for x in it.get('x') or []]
        elif ty == 'drill':
            out += [it.get('p'), *(it.get('a') or [])]
        elif ty == 'dialog':
            out += [l[1] for l in it.get('l') or []]
    mp_file = ROOT / 'data/minpairs.json'
    if mp_file.exists():
        mp = json.loads(mp_file.read_text(encoding='utf-8'))
        if not isinstance(mp, list):
            mp = mp.get('d', [])
        for p in mp:
            out += [p[0], p[1]]
    out.append(TEST_TEXT)
    seen, res = set(), []
    for t in map(spoken, out):
        if t and t not in seen:
            seen.add(t)
            res.append(t)
    return res


def request(url, key, body=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                                 headers={'xi-api-key': key, 'Content-Type': 'application/json'})
    return urllib.request.urlopen(req, timeout=60)


def tts(key, voice, model, text):
    body = {'text': text, 'model_id': model}
    if 'v2_5' in model or 'v3' in model:
        body['language_code'] = 'es'
    for tries in range(5):
        try:
            with request(f'{API}/text-to-speech/{voice}?output_format={FORMAT}', key, body) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise SystemExit(f'Abbruch: {e.code} {e.read()[:300]!r} (Key, Rechte oder Credits)')
            if e.code != 429 and e.code < 500:
                raise RuntimeError(f'{e.code} {e.read()[:200]!r}')
        except urllib.error.URLError:
            pass
        time.sleep(2 * 2 ** tries)
    raise RuntimeError('zu viele Fehlversuche')


def write_index(texts, voice, name, model):
    have = sorted(h for h in map(hash_of, texts) if (OUT / f'{h}.mp3').exists())
    (OUT / 'index.json').write_text(json.dumps({'voice': voice, 'name': name, 'model': model, 'h': have},
                                               separators=(',', ':')), encoding='utf-8')
    return len(have)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--voice', default=DEFAULT_VOICE)
    ap.add_argument('--name', default=None, help='Anzeigename der Stimme (Einstellungen)')
    ap.add_argument('--model', default='eleven_multilingual_v2')
    ap.add_argument('--limit', type=int, default=0, help='höchstens so viele neue Aufnahmen')
    ap.add_argument('--par', type=int, default=3)
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--voices', action='store_true')
    ap.add_argument('--prune', action='store_true')
    ap.add_argument('--mix', action='store_true', help='andere Stimme/Modell als vorhandene Aufnahmen erlauben')
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')

    key = os.environ.get('ELEVENLABS_API_KEY', '')
    if a.voices:
        if not key:
            raise SystemExit('ELEVENLABS_API_KEY fehlt')
        with request(f'{API}/voices', key) as r:
            for v in json.load(r).get('voices', []):
                lab = v.get('labels') or {}
                print(f"{v['voice_id']}  {v['name']}  {lab.get('language', '')} {lab.get('accent', '')}")
        return

    OUT.mkdir(exist_ok=True)
    texts = course_texts()
    todo = [t for t in texts if not (OUT / f'{hash_of(t)}.mp3').exists()]
    chars = sum(map(len, todo))
    factor = 0.5 if 'flash' in a.model else 1
    print(f'{len(texts)} Texte, {len(texts) - len(todo)} vorhanden, {len(todo)} fehlen: '
          f'{chars:,} Zeichen ≈ {int(chars * factor):,} Credits ({a.model}).'.replace(',', '.'))

    old = {}
    if (OUT / 'index.json').exists():
        old = json.loads((OUT / 'index.json').read_text(encoding='utf-8'))
    if old.get('h') and (old.get('voice'), old.get('model')) != (a.voice, a.model) and not a.mix:
        raise SystemExit(f"Vorhandene Aufnahmen: Stimme {old.get('voice')}, Modell {old.get('model')}. "
                         'Gleiche Werte angeben oder --mix.')
    name = a.name or old.get('name') or (DEFAULT_NAME if a.voice == DEFAULT_VOICE else '')

    if a.prune:
        keep = {hash_of(t) for t in texts}
        gone = [f for f in OUT.glob('*.mp3') if f.stem not in keep]
        for f in gone:
            f.unlink()
        print(f'{len(gone)} verwaiste Dateien gelöscht.')
    if a.dry:
        return
    if a.limit:
        todo = todo[:a.limit]
    if todo and not key:
        raise SystemExit('ELEVENLABS_API_KEY fehlt (nur für diese Sitzung setzen: $env:ELEVENLABS_API_KEY = "...")')

    done = failed = 0
    try:
        with cf.ThreadPoolExecutor(a.par) as ex:
            futs = {ex.submit(tts, key, a.voice, a.model, t): t for t in todo}
            for f in cf.as_completed(futs):
                t = futs[f]
                try:
                    (OUT / f'{hash_of(t)}.mp3').write_bytes(f.result())
                    done += 1
                except Exception as e:
                    failed += 1
                    print(f'  Fehler: {t[:50]} → {e}')
                if (done + failed) % 50 == 0:
                    print(f'  {done + failed}/{len(todo)} …')
    finally:
        n = write_index(texts, a.voice, name, a.model)
        print(f'Neu: {done}, Fehler: {failed}. audio/index.json: {n} Aufnahmen. Jetzt config.js-Version erhöhen.')


if __name__ == '__main__':
    main()
