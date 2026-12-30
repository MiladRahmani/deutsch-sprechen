/* The record → transcript → feedback block used all over the site. */
const LINKERS = { B1: 'weil dass wenn aber denn deshalb trotzdem außerdem obwohl danach zuerst dann damit', B2: 'einerseits andererseits allerdings jedoch dennoch dadurch sodass während zudem sondern falls indem dagegen', C1: 'zwar sofern hingegen folglich insofern nichtsdestotrotz wohingegen demnach vielmehr gleichwohl somit ohnehin mithin' };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';
const EAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/></svg>';

function renderFeedback(box, f) {
  Store.addMistakes(f.mistakes);
  box.replaceChildren(el(`<div class="feedback">
    <p class="praise">${esc(f.praise)}</p>
    ${f.mistakes.length ? `<ul class="fixes">${f.mistakes.map((m) => `<li><del>${esc(m.wrong)}</del> <ins>${esc(m.right)}</ins><small>${esc(m.why)}</small></li>`).join('')}</ul>` : '<p>Keine wichtigen Fehler gefunden.</p>'}
    <h4>So klingt es natürlicher</h4><p lang="de">${esc(f.better)}</p><button class="quiet" data-say>${EAR} Anhören</button>
    <h4>Und weiter</h4><p lang="de">${esc(f.question)}</p></div>`));
  box.querySelector('[data-say]').onclick = () => Voice.say(f.better);
}
async function askFeedback(button, box, level, task, text, spoken) {
  if (wordsOf(text).length < 3) return toast('Das ist noch zu kurz. Sag oder schreib etwas mehr.');
  if (!AI.on) return copy(AI.prompts.check(level, task, text, spoken));
  button.disabled = true; box.replaceChildren(el('<p class="muted">Die KI liest deinen Text …</p>'));
  try { renderFeedback(box, await AI.feedback(level, task, text, spoken)); } catch (e) { box.replaceChildren(el(`<p class="warn">${esc(e.message)}</p>`)); }
  button.disabled = false;
}

/* opts: task (text given to the tutor), level, seconds (target), words (topic vocabulary), model (sample answer), onDone */
function speakBox({ task, level, seconds = 60, words = [], model = '', onDone }) {
  const root = el(`<div class="speakbox">
    <div class="recrow"><button class="rec" aria-label="Aufnahme starten">${MIC}</button><div><b class="time">0:00</b><span class="muted hint">Ziel: ${clock(seconds)} Minuten sprechen</span><progress max="${seconds}" value="0" aria-label="Sprechzeit"></progress></div></div>
    <p class="live" aria-live="off"></p>
    <div class="after" hidden>
      <audio controls hidden></audio>
      <label>Dein Text <span class="muted">(du kannst ihn verbessern)</span><textarea rows="4" lang="de"></textarea></label>
      <div class="stats"></div>
      <div class="row"><button class="main" data-fb></button><button data-again>Noch einmal sprechen</button></div>
      <div class="fb"></div>
    </div>
    <div class="row"><button class="quiet" data-type>Lieber tippen</button>${model ? '<button class="quiet" data-model>Beispielantwort zeigen</button>' : ''}</div>
    ${model ? `<div class="model" hidden><p lang="de">${esc(model)}</p><button class="quiet" data-say>${EAR} Anhören</button></div>` : ''}
  </div>`);
  const $ = (s) => root.querySelector(s); const btn = $('.rec'), area = $('textarea'), live = $('.live'), after = $('.after');
  let session = null, timer = 0, busy = false, lastUrl = '', spoken = true;
  $('[data-fb]').textContent = AI.on ? 'Feedback von der KI' : 'Feedback-Prompt kopieren';
  const paint = (s) => { $('.time').textContent = clock(s); $('progress').value = Math.min(s, seconds); if (s >= seconds) $('.hint').textContent = 'Ziel erreicht! Du kannst weitersprechen.'; };
  function stats(sec) {
    const w = wordsOf(area.value); const set = new Set(w);
    const linkers = LEVELS.slice(0, LEVELS.indexOf(level) + 1).flatMap((l) => LINKERS[l].split(' ')).filter((x) => set.has(x));
    const own = LINKERS[level].split(' ').filter((x) => !set.has(x)); const tips = shuffle(own).slice(0, 3);
    const hay = ` ${w.join(' ')}`;
    const used = words.filter((x) => { const stem = wordsOf(x.replace(/[,(/].*/, '')).sort((m, n) => n.length - m.length)[0] || ''; return stem.length > 3 && hay.includes(` ${stem.slice(0, Math.max(4, stem.length - 2))}`); });
    $('.stats').innerHTML = `<p><b>${w.length}</b> Wörter${sec >= 5 && w.length ? `, etwa <b>${Math.round(w.length / (sec / 60))}</b> pro Minute` : ''}</p>
      <p>Verbindungswörter: ${linkers.length ? linkers.map((x) => `<mark>${x}</mark>`).join(' ') : 'noch keine'}${tips.length ? `. Probiere beim nächsten Mal: ${tips.join(', ')}` : ''}</p>
      ${words.length ? `<p>Themenwörter: ${used.length ? used.map((x) => `<mark>${esc(x)}</mark>`).join(' ') : 'noch keine'}</p>` : ''}`;
  }
  let lastSec = 0;
  const showAfter = () => { after.hidden = false; $('[data-type]').hidden = true; stats(lastSec); };
  async function start() {
    busy = true; live.textContent = '';
    try { session = await Voice.listen({ onText: (t) => { live.textContent = t; }, onProblem: (m) => { live.textContent = m; } }); } catch (e) { busy = false; if (e.message !== 'cancelled') live.textContent = e.message; return; }
    busy = false; spoken = true; after.hidden = true; $('.fb').replaceChildren(); $('.hint').textContent = `Ziel: ${clock(seconds)} Minuten sprechen`;
    btn.classList.add('on'); btn.setAttribute('aria-label', 'Aufnahme beenden');
    const t0 = Date.now(), mine = session; paint(0);
    timer = setInterval(() => { if (!root.isConnected || mine.dead) { clearInterval(timer); btn.classList.remove('on'); if (session === mine) session = null; return; } paint((Date.now() - t0) / 1000); }, 250);
  }
  async function finish() {
    busy = true; clearInterval(timer); const s = session; session = null; btn.classList.remove('on'); btn.setAttribute('aria-label', 'Aufnahme starten');
    const r = await s.stop(); busy = false; live.textContent = ''; lastSec = r.seconds;
    if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = r.url;
    const a = $('audio'); a.hidden = !r.url; if (r.url) a.src = r.url;
    area.value = r.text; if (!r.text) area.placeholder = Voice.canRecognise ? 'Es wurde nichts erkannt. Hör deine Aufnahme an und schreib auf, was du gesagt hast.' : 'Dein Browser erkennt keine Sprache. Hör deine Aufnahme an und schreib auf, was du gesagt hast.';
    showAfter();
    if (r.seconds >= 5 && (r.text || r.url)) { Store.spoke(r.seconds); onDone?.(r); }
  }
  btn.onclick = () => { if (!busy) (session && !session.dead ? finish() : start()); };
  area.oninput = () => stats(lastSec);
  $('[data-again]').onclick = () => { if (!busy) start(); };
  $('[data-type]').onclick = () => { spoken = false; lastSec = 0; showAfter(); area.focus(); };
  $('[data-fb]').onclick = (e) => askFeedback(e.target, $('.fb'), level, task, area.value, spoken);
  if (model) {
    $('[data-model]').onclick = (e) => { const m = $('.model'); m.hidden = !m.hidden; e.target.textContent = m.hidden ? 'Beispielantwort zeigen' : 'Beispielantwort verstecken'; };
    $('.model [data-say]').onclick = () => Voice.say(model);
  }
  return root;
}
