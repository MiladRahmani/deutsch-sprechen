/* Everything the learner does stays in this browser (localStorage). */
const Store = (() => {
  const KEY = 'klartext-v1';
  const blank = { level: 'B1', rate: 0.9, explain: 'en', apiKey: '', done: {}, seconds: {}, cards: {}, mistakes: [], drafts: {} };
  let data = { ...blank };
  try { data = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* unreadable: start fresh */ }
  let warned = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { if (!warned) { warned = true; toast('Dein Fortschritt kann in diesem Browser nicht gespeichert werden.'); } }
  }
  const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const GAPS = [0, 1, 3, 7, 16, 35]; // days until a card comes back, by box
  return {
    get data() { return data; }, day, save,
    set(k, v) { data[k] = v; save(); },
    finish(level, topic, part) { data.done[`${level}/${topic}/${part}`] = day(); save(); },
    isDone: (level, topic, part) => !!data.done[`${level}/${topic}/${part}`],
    spoke(sec) { data.seconds[day()] = (data.seconds[day()] || 0) + Math.round(sec); save(); },
    grade(id, ok) { const box = ok ? Math.min((data.cards[id]?.box ?? 0) + 1, GAPS.length - 1) : 0; data.cards[id] = { box, due: day(GAPS[box]) }; save(); },
    addMistakes(list) {
      for (const m of list) if (m.wrong && m.right && !data.mistakes.some((x) => x.wrong === m.wrong && x.right === m.right)) data.mistakes.unshift({ wrong: m.wrong, right: m.right, why: m.why, day: day() });
      data.mistakes = data.mistakes.slice(0, 200); save();
    },
    reset() { const { level, rate, explain, apiKey } = data; data = { ...structuredClone(blank), level, rate, explain, apiKey }; save(); },
  };
})();
const LEVELS = ['B1', 'B2', 'C1'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const toast = (msg) => { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3500); };
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const wordsOf = (s) => (s.toLowerCase().match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) || []);
/* A vocabulary entry as it should be read aloud: no plural ending or grammar note, abbreviations in full. */
const sayable = (de) => de.replace(/,\s*(?:¨|-).*|\(.*?\)/g, '').replace(/\bjdm\./g, 'jemandem').replace(/\bjdn\./g, 'jemanden').trim();
