// Sprechen: Spracherkennung (es-ES / es-MX), Vergleich mit Zieltext, Mikro-Panel.
import { h, prefs } from './ui.js';
import { norm, score } from './es.js';
import { stop as stopTts } from './tts.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = () => !!SR;
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

export const ERR = {
  'no-speech': 'Nichts gehört – bitte nochmal.',
  'audio-capture': 'Kein Mikrofon gefunden.',
  'not-allowed': 'Mikrofon nicht erlaubt (Chrome: Schloss-Symbol → Berechtigungen → Mikrofon).',
  'service-not-allowed': 'Spracherkennung ist in diesem Browser gesperrt.',
  network: 'Die Spracherkennung braucht Internet.',
  'language-not-supported': 'Spanisch wird von der Spracherkennung nicht unterstützt.',
  unsupported: 'Dieser Browser hat keine Spracherkennung (Chrome nutzen).',
};

let active = null;
/** Startet die Erkennung. → {done: Promise<string[]> (Alternativen, beste zuerst; [] = nichts gehört), stop()} */
export function listen({ onInterim, maxMs = 10000 } = {}) {
  if (!SR) { const e = new Error(ERR.unsupported); e.code = 'unsupported'; return { done: Promise.reject(e), stop() {} }; }
  active?.abort();
  const r = new SR();
  r.lang = prefs.lang || 'es-ES';
  r.interimResults = true;
  r.maxAlternatives = 5;
  r.continuous = false;
  active = r;
  let alts = [], interim = '', err = null;
  const done = new Promise((resolve, reject) => {
    r.onresult = (e) => {
      const fin = [];
      let tmp = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) fin.push(res); else tmp += res[0].transcript;
      }
      if (fin.length) {
        const prefix = fin.slice(0, -1).map((x) => x[0].transcript).join(' ');
        alts = [...fin.at(-1)].map((a) => (prefix ? prefix + ' ' : '') + a.transcript);
      }
      interim = [...fin.map((x) => x[0].transcript), tmp].filter(Boolean).join(' ');
      onInterim?.(interim);
    };
    r.onerror = (e) => { err = e.error; };
    r.onend = () => {
      clearTimeout(timer);
      if (active === r) active = null;
      if (!alts.length && interim) alts = [interim];
      if (alts.length || !err || err === 'aborted' || err === 'no-speech') return resolve([...new Set(alts)]);
      const e = new Error(ERR[err] || 'Spracherkennung: ' + err);
      e.code = err;
      reject(e);
    };
    try { r.start(); } catch (e) { reject(e); }
  });
  const timer = setTimeout(() => r.stop(), maxMs);
  return { done, stop: () => r.stop() };
}
export const abortListen = () => { active?.abort(); active = null; };

/** Bester Treffer über alle Ziele (z. B. Drill-Antworten) und alle Alternativen: {score, target, rec, words} */
export function bestMatch(targets, alts) {
  let best = null;
  for (const t of targets) for (const a of alts) {
    const s = score(t, a);
    if (!best || s > best.score) best = { score: s, target: t, rec: a };
  }
  if (best) {
    const heard = new Set(norm(best.rec).split(' '));
    best.words = best.target.split(/\s+/).map((w) => ({ w, ok: heard.has(norm(w)) || !norm(w) }));
  }
  return best;
}

/** Bewertungsvorschlag: ≥ 0,9 Gut, ≥ 0,7 Schwer, sonst Nochmal */
export const suggest = (s) => (s >= 0.9 ? 3 : s >= 0.7 ? 2 : 1);

/** Zielsatz mit markierten fehlenden Wörtern */
export const diffNodes = (res) => h('span', { lang: 'es', class: 'es diff' },
  res.words.map((x) => h('span', { class: x.ok ? 'd-ok' : 'd-bad' }, x.w + ' ')));

// ---------- Aufnahme (Shadowing) ----------
/** Startet eine Mikrofon-Aufnahme. → {stop(): Promise<Blob>} */
export async function record() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const rec = new MediaRecorder(stream);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.start();
  let p = null;
  return {
    stop: () => (p ??= new Promise((res) => {
      rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); res(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); };
      if (rec.state === 'inactive') rec.onstop(); else rec.stop();
    })),
  };
}

let mine = null;
/** Spielt eine eigene Aufnahme ab (Promise endet nach dem Abspielen) */
export function playBlob(blob) {
  stopPlayback();
  stopTts();
  const url = URL.createObjectURL(blob);
  const a = new Audio(url);
  return new Promise((res) => {
    const end = () => { URL.revokeObjectURL(url); if (mine?.a === a) mine = null; res(); };
    mine = { a, end };
    a.onended = a.onerror = end;
    a.play().catch(end);
  });
}
export function stopPlayback() {
  if (!mine) return;
  mine.a.pause();
  mine.end();
}

/** Mikrofon-Knopf mit Live-Text und Ergebnis. onResult(res) nach jeder Antwort. → {el, toggle(), busy()} */
export function micPanel(targets, { onResult, onError, showTarget = true } = {}) {
  const btn = h('button', { class: 'mic-btn', 'aria-label': 'Sprechen', onclick: () => toggle() }, '🎤');
  const live = h('p', { class: 'live', lang: 'es', 'aria-live': 'polite' });
  const out = h('div', { class: 'mic-res' });
  const el = h('div', { class: 'mic' }, btn, live, out);
  let cur = null;

  function toggle() {
    if (cur) { cur.stop(); return; }
    stopTts();
    stopPlayback();
    out.replaceChildren();
    live.textContent = 'Ich höre zu …';
    live.classList.add('muted');
    btn.classList.add('on');
    btn.setAttribute('aria-label', 'Aufnahme beenden');
    cur = listen({ onInterim: (t) => { live.classList.remove('muted'); live.textContent = t; } });
    cur.done.then((alts) => {
      if (!alts.length) { live.textContent = ERR['no-speech']; live.classList.add('muted'); return; }
      const res = bestMatch(targets, alts);
      live.textContent = '';
      const pct = Math.round(res.score * 100);
      const cls = res.score >= 0.9 ? 'good' : res.score >= 0.7 ? 'warn' : 'bad';
      out.replaceChildren(
        h('div', { class: 'score ' + cls }, `${pct} %`),
        showTarget ? diffNodes(res) : null,
        h('p', { class: 'muted small' }, 'Erkannt: ', h('span', { lang: 'es' }, res.rec)));
      onResult?.(res);
    }).catch((e) => {
      live.textContent = e.message;
      live.classList.add('muted');
      onError?.(e);
    }).finally(() => {
      cur = null;
      btn.classList.remove('on');
      btn.setAttribute('aria-label', 'Sprechen');
    });
  }
  return { el, toggle, busy: () => !!cur };
}
