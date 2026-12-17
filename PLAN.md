# Spanisch-PWA – Plan
Ziel: Deutschsprachiger kommt im spanischsprachigen Alltag zurecht (Essen, Einkaufen, Verkehr/Weg, Hotel, Gesundheit, Smalltalk, Zahlen/Zeit).
Festgelegt: Variante Spanien (es-ES, vosotros), keine Vorkenntnisse, Zielumfang ~3.000 Wörter (≈ B1). Hosting GitHub Pages (eigenes Repo, Vorschlag „Spanisch“), Android/Chrome.

## §1 Architektur (wie Japanisch-App)
Vanilla JS (ES-Module, kein Build), Hash-Router, SW cache-first (Version in config.js), IndexedDB (DB „es“: cards, log, audio, kv), FSRS-6 (srs.js), ElevenLabs-TTS mit Cache + speechSynthesis-Fallback (es-ES), Spracherkennung Web Speech (es-ES/es-MX).
Entfallen: Kana, Kanji, Furigana, Romaji, Strichfolge.

## §2 Inhalte
- Wortschatz: [id, es, de, thema, rang, ex, exDe, u]. Nomen immer mit Artikel („la mesa“), Artikel in der Anzeige nach Genus gefärbt (el blau, la rot). u=1 → unsicher. Keine unsicheren Einträge ohne Markierung.
- Survival-Sätze (p001…, Thema satz-*), stehen vor den Wörtern.
- Verben (Block 3): data/verbs: Infinitiv, Typ, Formen Präsens (yo/tú/él/nosotros/vosotros/ellos), Unregelmäßigkeit; Konjugationstrainer (Lücke/Tippen).
- Grammatik (Block 4): ser/estar, Artikel & Genus, Verneinung, Fragen, Vergangenheit (pretérito perfecto/indefinido), Zukunft (ir a + Inf.), gustar, hay, por/para.
- Dialoge (Block 5): Alltagssituationen mit Rollenspiel, Satz → Karte.
- Antwort-Drill (Block 6), Diktat (Block 7).

## §3 Karten
ID `<inhaltId>:<typ>`: h Hören (Audio → Bedeutung, Auswahl), s Sprechen (Deutsch → laut Spanisch, Erkennung schlägt Bewertung vor; ab Stabilität ≥ 7 Tage), l Lesen (Text → Bedeutung; ab ≥ 14 Tage). Verbkarten (c) kommen in Block 3.

## §4 Blöcke
0 Plan · 1 Grundgerüst + Wortschatz 1 (≈250 Einträge) ✔ · 2 Wortschatz 02–06 (nach Häufigkeit, Ziel ~1.500) · 3 Verben + Konjugationstrainer · 4 Grammatik · 5 Dialoge + Shadowing · 6 Antwort-Drill · 7 Diktat, Minimalpaare (b/v, r/rr, ñ/n, j, z/c) · 8 Wortschatz bis ~3.000 · 9 Feinschliff, Vorladen des Kurses, Anleitung.
Modelle: Wortschatz/Verben-Daten = Sonnet/Mittel; Grammatik, Dialoge, Drills, Gerüst-Änderungen = Opus/Mittel.

## §5 Hinweise
- Ränge bei Wörtern = Reihenfolge im Paket (keine echte Frequenzliste).
- Neue Ansichten mit speak() → Texte in js/course.js `courseTexts()` UND tools/audio.py `course_texts()` ergänzen (Vorladen, Repo-Aufnahmen).
- Neue JS-Dateien in sw.js SHELL eintragen, Version in config.js erhöhen.
