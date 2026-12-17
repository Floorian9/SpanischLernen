// Anleitung: Tagesablauf, Kartentypen, Bewertung, Übungen, Audio/Offline, Installation, Backup.
import { h } from '../ui.js';
import { kvSet } from '../db.js';

const sec = (title, ...kids) => h('details', { class: 'card help' }, h('summary', {}, h('b', {}, title)), ...kids);
const p = (...t) => h('p', {}, ...t);
const ul = (...items) => h('ul', {}, items.map((i) => h('li', {}, i)));
const a = (href, t) => h('a', { href }, t);

export async function render(root) {
  kvSet('helpSeen', 1);
  root.append(
    h('h2', {}, 'Anleitung'),
    h('p', { class: 'muted' }, 'Spanisch für den Alltag in Spanien: hören, sprechen, verstehen. 15–20 Minuten am Tag reichen.'),
    sec('So läuft ein Tag',
      ul('Start öffnen → „Lernen“: erst fällige Wiederholungen, dann neue Karten (Anzahl unter Mehr → Neue Karten pro Tag).',
        'Danach eine Mini-Lektion (Grammatik oder Dialog) und 2 Minuten Shadowing.',
        'Das Tagesziel (Minuten oder Karten) füllt sich mit allem, was du übst. Erreicht = Streak-Tag 🔥.'),
      p('Tipp: Lieber jeden Tag kurz als einmal pro Woche lang – die Wiederholungen sind auf tägliches Lernen abgestimmt.')),
    sec('Kartentypen',
      ul(h('span', {}, h('b', {}, 'Hören: '), 'Audio hören, Bedeutung wählen.'),
        h('span', {}, h('b', {}, 'Sprechen: '), 'Deutsch sehen, laut auf Spanisch sagen (kommt, sobald du ein Wort gut hörst).'),
        h('span', {}, h('b', {}, 'Lesen: '), 'Spanischen Text verstehen (später).'),
        h('span', {}, h('b', {}, 'Konjugation: '), 'Verbform in Lückensatz und Tabelle tippen.'),
        h('span', {}, h('b', {}, 'Antwort-Drill: '), 'Frage hören und frei antworten.'))),
    sec('Bewerten',
      ul(h('span', {}, h('b', {}, 'Nochmal: '), 'nicht gewusst – kommt gleich wieder.'),
        h('span', {}, h('b', {}, 'Schwer: '), 'nur mit Mühe.'),
        h('span', {}, h('b', {}, 'Gut: '), 'gewusst – der Normalfall.'),
        h('span', {}, h('b', {}, 'Leicht: '), 'sofort und sicher.')),
      p('Spracherkennung und Tippprüfung schlagen eine Bewertung vor; du kannst sie immer ändern. Ehrlich bewerten – der Plan richtet sich danach. Karten, die oft scheitern, landen unter „Problemkarten“.')),
    sec('Übungen',
      ul(h('span', {}, a('#/vocab', 'Wörter'), ': Wortschatz nach Thema, Suche, Karte anlegen.'),
        h('span', {}, a('#/verbs', 'Verben'), ': Tabellen und freier Trainer.'),
        h('span', {}, a('#/grammar', 'Grammatik'), ': kurze Erklärung + Übungen.'),
        h('span', {}, a('#/dialog', 'Dialoge'), ': Alltagsszenen hören, lesen, nachsprechen, Rollen spielen.'),
        h('span', {}, a('#/shadow', 'Shadowing'), ': gleichzeitig mitsprechen, eigene Aufnahme vergleichen.'),
        h('span', {}, a('#/drill', 'Antwort-Drill'), ': auf typische Fragen reagieren.'),
        h('span', {}, a('#/minpairs', 'Minimalpaare'), ': pero/perro & Co. unterscheiden.'),
        h('span', {}, a('#/diktat', 'Diktat'), ': hören und aufschreiben (Tasten für á é í ó ú ñ ¿ ¡).'))),
    sec('Sprechen & Mikrofon',
      ul('Beim ersten Mal den Mikrofon-Zugriff erlauben.',
        'Die Erkennung läuft in Chrome meist über Google-Server → Internet nötig. Ohne Netz: Selbstbewertung.',
        'Klappt die Erkennung nicht: unter Mehr → Spracherkennung „Aus“.',
        'Variante Spanien/Lateinamerika unter Mehr → Sprechen.')),
    sec('Audio & offline',
      ul('Die Aufnahmen des Kurses kommen mit der App – kein Key nötig.',
        'Mehr → „Ganzen Kurs vorladen“ (im WLAN) speichert alle Aufnahmen auf dem Gerät. Danach funktioniert alles bis auf die Spracherkennung offline.',
        'Texte ohne Aufnahme spricht die Geräte-Stimme. Wer einen eigenen ElevenLabs-Key hat, kann ihn unter Mehr eintragen.',
        '🐢 spielt langsamer ab, ohne die Tonhöhe zu ändern.')),
    sec('App installieren',
      ul(h('span', {}, h('b', {}, 'Android (Chrome): '), 'Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.'),
        h('span', {}, h('b', {}, 'iPhone (Safari): '), 'Teilen → „Zum Home-Bildschirm“. Spracherkennung ist dort eingeschränkt.')),
      p('Bei „Update verfügbar“ auf „Neu laden“ tippen – dein Fortschritt bleibt erhalten.')),
    sec('Fortschritt sichern',
      p('Alles liegt nur auf diesem Gerät. Unter Mehr → Backup regelmäßig exportieren (z. B. in Google Drive). Auf einem neuen Gerät importieren. Der Browser-Speicher wird beim Löschen der Website-Daten mit gelöscht!')),
  );
}
