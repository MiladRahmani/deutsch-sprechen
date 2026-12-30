/* Pages and routing. */
const main = document.getElementById('main');
const TARGET = { B1: 60, B2: 90, C1: 120 };
const PARTS = [['sprechen', 'Sprechen'], ['gespraech', 'Gespräch'], ['nachsprechen', 'Nachsprechen'], ['hoeren', 'Hören'], ['lesen', 'Lesen'], ['schreiben', 'Schreiben'], ['woerter', 'Wörter']];
const lv = () => Store.data.level;
const topicOf = (id) => TOPICS.find((t) => t.id === id);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sampleOf = (u, i) => (i ? u.a[i - 1] : u.m);
const add = (...nodes) => { nodes.forEach((n) => main.append(n)); };

/* ---------- Home ---------- */
function home() {
  const L = lv(); const line = el('<p class="today"></p>');
  const count = () => { const m = Math.floor((Store.data.seconds[Store.day()] || 0) / 60); line.innerHTML = `Heute hast du <b>${m} ${m === 1 ? 'Minute' : 'Minuten'}</b> gesprochen. ${m >= 10 ? 'Sehr gut, dein Tagesziel ist geschafft.' : 'Dein Ziel sind 10 Minuten am Tag.'}`; };
  const open = TOPICS.filter((t) => !Store.isDone(L, t.id, 'sprechen')); let topic = pick(open.length ? open : TOPICS), q = pick(topic.levels[L].q);
  const hero = el('<section class="hero"></section>');
  const draw = () => {
    const u = topic.levels[L];
    hero.replaceChildren(el(`<div class="bubble"><p class="from">${esc(topic.name)}</p><h1 lang="de">${esc(q)}</h1><div class="row"><button data-say>${EAR} Vorlesen</button><button data-next>Andere Frage</button></div></div>`),
      speakBox({ task: q, level: L, seconds: TARGET[L], words: u.w.map((w) => w[0]), model: sampleOf(u, u.q.indexOf(q)), onDone: () => { Store.finish(L, topic.id, 'sprechen'); count(); } }));
    hero.querySelector('[data-say]').onclick = () => Voice.say(q);
    hero.querySelector('[data-next]').onclick = () => { Voice.cancel(); Voice.stop(); const old = q; while (q === old) { topic = pick(TOPICS); q = pick(topic.levels[L].q); } draw(); };
  };
  draw();
  count(); add(hero, line,
    el(`<section><h2>${TOPICS.length} Themen auf ${L}</h2><ul class="topics">${TOPICS.map((t) => { const n = PARTS.filter(([p]) => Store.isDone(L, t.id, p)).length; return `<li><a href="#/thema/${t.id}/sprechen"><b>${esc(t.name)}</b><span lang="de">${esc(t.levels[L].t)}</span><small>${n ? `${n} von ${PARTS.length} geübt` : esc(t.en)}</small></a></li>`; }).join('')}</ul></section>`));
}

/* ---------- Topic ---------- */
function topicPage(id, part) {
  const t = topicOf(id); if (!t) return notFound();
  if (!PARTS.some(([p]) => p === part)) part = 'sprechen';
  const L = lv(), u = t.levels[L];
  add(el(`<div class="head"><p><a href="#/">Themen</a> / ${esc(t.name)}</p><h1 lang="de">${esc(u.t)}</h1></div>`),
    el(`<nav class="tabs" aria-label="Übungen">${PARTS.map(([p, n]) => `<a href="#/thema/${id}/${p}"${p === part ? ' aria-current="page"' : ''}>${n}${Store.isDone(L, id, p) ? '<span class="tick"> ✓</span>' : ''}</a>`).join('')}</nav>`));
  const body = el('<div class="body"></div>'); add(body);
  ({ sprechen, gespraech, nachsprechen, hoeren, lesen, schreiben, woerter: unitWords })[part](body, u, L, () => Store.finish(L, id, part));
}

function sprechen(body, u, L, done) {
  let i = 0; const words = u.w.map((w) => w[0]);
  const draw = () => {
    body.replaceChildren(el(`<div class="bubble"><p class="from">Frage ${i + 1} von ${u.q.length}</p><h2 lang="de">${esc(u.q[i])}</h2><div class="row"><button data-say>${EAR} Vorlesen</button><button data-next>Nächste Frage</button></div></div>`),
      speakBox({ task: u.q[i], level: L, seconds: TARGET[L], words, model: sampleOf(u, i), onDone: done }),
      el(`<details><summary>Diese Wörter helfen dir</summary><ul class="chips">${u.w.map(([d, e]) => `<li><b lang="de">${esc(d)}</b> ${esc(e)}</li>`).join('')}</ul></details>`));
    body.querySelector('[data-say]').onclick = () => Voice.say(u.q[i]);
    body.querySelector('[data-next]').onclick = () => { Voice.cancel(); Voice.stop(); i = (i + 1) % u.q.length; draw(); };
  };
  draw();
}

function gespraech(body, u, L, done) {
  const intro = el(`<div><div class="bubble"><p class="from">Deine Situation</p><h2 lang="de">${esc(u.d.s)}</h2></div>
    <div class="modes"><button class="main" data-m="script">Gespräch mit Beispielen starten</button>${AI.on ? '<button data-m="ai">Freies Gespräch mit der KI</button>' : ''}<button data-m="copy">Prompt für Claude oder ChatGPT kopieren</button></div>
    <p class="muted">Mit dem Prompt kannst du dieses Gespräch im Sprachmodus einer KI-App frei führen. Das geht auch auf dem Handy.</p></div>`);
  body.append(intro); const log = el('<div class="chat"></div>');
  intro.querySelector('[data-m=copy]').onclick = () => copy(AI.prompts.talk(L, u.d.s, u.w.map((w) => w[0])));
  const begin = () => { intro.querySelector('.modes').remove(); intro.querySelector('.muted').remove(); body.append(log); };
  intro.querySelector('[data-m=script]').onclick = () => { begin(); scripted(log, u.d, done); };
  if (AI.on) intro.querySelector('[data-m=ai]').onclick = () => { begin(); freeTalk(log, u.d, L, done); };
}
/* One turn of talk: a round button that resolves with what was said. */
function micTurn(onText, extra = '') {
  const box = el(`<div class="mic"><div class="recrow"><button class="rec" aria-label="Antwort aufnehmen">${MIC}</button><p class="live">Tippe auf das Mikrofon und antworte.</p></div><form class="row"><input lang="de" aria-label="Antwort eintippen" placeholder="Oder hier tippen"><button>Senden</button>${extra}</form></div>`);
  const btn = box.querySelector('.rec'), live = box.querySelector('.live'); let s = null, busy = false;
  btn.onclick = async () => {
    if (busy) return; busy = true;
    if (s && !s.dead) { btn.classList.remove('on'); const r = await s.stop(); s = null; if (r.seconds >= 1) Store.spoke(r.seconds); busy = false; if (r.text || r.url) onText(r); else live.textContent = 'Ich habe nichts gehört. Versuch es noch einmal.'; return; }
    try { live.textContent = 'Ich höre zu …'; s = await Voice.listen({ onText: (t) => { live.textContent = t; }, onProblem: (m) => { live.textContent = m; } }); btn.classList.add('on'); btn.setAttribute('aria-label', 'Antwort beenden'); } catch (e) { live.textContent = e.message; }
    busy = false;
  };
  box.querySelector('form').onsubmit = (e) => { e.preventDefault(); const v = box.querySelector('input').value.trim(); if (v) { Voice.cancel(); onText({ text: v, url: '' }); } };
  return box;
}
const say2 = (who, text, extra = '') => el(`<div class="msg ${who}"><p lang="de">${esc(text)}</p>${extra}</div>`);
function mine(r) {
  const m = say2('me', r.text || 'Deine Aufnahme'); if (r.url) { const a = el('<audio controls></audio>'); a.src = r.url; m.append(a); } return m;
}
function scripted(log, { g, l: lines }, done) {
  let i = 0;
  const next = () => {
    if (i >= lines.length) { log.append(el('<p class="end">Geschafft! Spiel das Gespräch noch einmal und sag es diesmal anders.</p>'), again); done(); return; }
    const [them, sample] = lines[i]; log.append(say2('them', them)); Voice.say([[g, them]]);
    const mic = micTurn((r) => { answer(r); }, '<button type="button" data-skip>Beispiel zeigen</button>');
    const answer = (r) => {
      mic.remove(); if (r) log.append(mine(r));
      const s = el(`<div class="sample"><p class="muted">So könnte man es auch sagen:</p><p lang="de">${esc(sample)}</p><div class="row"><button class="quiet" data-say>${EAR} Anhören</button><button class="main" data-go>${i === lines.length - 1 ? 'Fertig' : 'Weiter'}</button></div></div>`);
      s.querySelector('[data-say]').onclick = () => Voice.say(sample);
      s.querySelector('[data-go]').onclick = () => { s.querySelector('[data-go]').remove(); i++; next(); };
      log.append(s); s.scrollIntoView({ block: 'nearest' });
    };
    mic.querySelector('[data-skip]').onclick = () => { Voice.cancel(); answer(null); };
    log.append(mic); mic.scrollIntoView({ block: 'nearest' });
  };
  const again = el('<button class="main">Noch einmal</button>'); again.onclick = () => { log.replaceChildren(); i = 0; next(); };
  next();
}
function freeTalk(log, { g, s: scene }, L, done) {
  const history = [{ role: 'user', content: '(Das Gespräch beginnt. Sag den ersten Satz deiner Rolle.)' }]; let turns = 0;
  const step = async () => {
    const wait = el('<p class="muted">…</p>'); log.append(wait);
    try {
      const r = await AI.turn(L, scene, history); wait.remove(); if (!log.isConnected) return;
      history.push({ role: 'assistant', content: r.reply });
      if (r.wrong && r.right && turns) { Store.addMistakes([r]); log.append(el(`<div class="fixline"><del>${esc(r.wrong)}</del> <ins>${esc(r.right)}</ins><small>${esc(r.why)}</small></div>`)); }
      log.append(say2('them', r.reply)); Voice.say([[g, r.reply]]); listen();
    } catch (e) { wait.remove(); const b = el(`<div class="warn"><p>${esc(e.message)}</p><button>Noch einmal versuchen</button></div>`); b.querySelector('button').onclick = () => { b.remove(); step(); }; log.append(b); }
  };
  const listen = () => {
    const mic = micTurn((r) => { if (!r.text) { toast('Es wurde kein Text erkannt. Tippe deine Antwort bitte ein.'); return; } mic.remove(); log.append(mine(r)); history.push({ role: 'user', content: r.text }); if (++turns >= 4) done(); step(); });
    log.append(mic); mic.scrollIntoView({ block: 'nearest' });
  };
  step();
}

/* Marks which words of the target were heard, in order. */
function compare(target, heard) {
  const shown = target.split(/\s+/), a = shown.map((w) => wordsOf(w).join('')), b = wordsOf(heard).map((w) => w.replace(/-/g, '')); const A = a.map((w) => w.replace(/-/g, ''));
  const t = Array.from({ length: A.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = A[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const hit = A.map((w) => !w); let i = 0, j = 0;
  while (i < A.length && j < b.length) { if (A[i] === b[j]) { hit[i] = true; i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++; }
  const real = A.filter(Boolean).length;
  return { html: shown.map((w, k) => (hit[k] ? esc(w) : `<mark class="miss">${esc(w)}</mark>`)).join(' '), ok: hit.filter((h, k) => h && A[k]).length, all: real };
}
function nachsprechen(body, u, L, done) {
  const list = u.m.split(/(?<=[.!?])\s+/); let i = 0; const tried = new Set();
  const draw = () => {
    const s = list[i];
    body.replaceChildren(el('<p class="muted">Hör den Satz, sprich ihn sofort nach und achte auf Melodie und Tempo. Die Erkennung zeigt, welche Wörter verstanden wurden. Sie bewertet nicht deine Aussprache.</p>'),
      el(`<div class="bubble"><p class="from">Satz ${i + 1} von ${list.length}</p><h2 lang="de" class="target">${esc(s)}</h2><div class="row"><button data-n>${EAR} Anhören</button><button data-s>Langsam</button></div></div>`),
      el('<div class="res"></div>'));
    const res = body.querySelector('.res');
    const mic = micTurn((r) => {
      tried.add(i); const c = compare(s, r.text);
      if (r.text) body.querySelector('.target').innerHTML = c.html;
      res.replaceChildren(el(`<p>${r.text ? `<b>${c.ok} von ${c.all}</b> Wörtern erkannt.${c.ok === c.all ? ' Perfekt!' : ' Markierte Wörter noch einmal üben.'}` : 'Vergleiche deine Aufnahme mit dem Original.'}</p>`));
      if (r.url) { const a = el('<audio controls></audio>'); a.src = r.url; res.append(a); }
      const m2 = body.querySelector('.mic'); m2.querySelector('.live').textContent = 'Noch einmal? Tippe auf das Mikrofon.';
      if (tried.size === list.length) done();
    });
    mic.querySelector('form').remove(); mic.querySelector('.live').textContent = 'Tippe auf das Mikrofon und sprich nach.';
    const nav = el(`<div class="row"><button data-p ${i ? '' : 'disabled'}>Zurück</button><button class="main" data-x ${i < list.length - 1 ? '' : 'disabled'}>Nächster Satz</button></div>`);
    body.append(mic, nav);
    body.querySelector('[data-n]').onclick = () => Voice.say(s); body.querySelector('[data-s]').onclick = () => Voice.say(s, { rate: 0.65 });
    const go = (d) => { Voice.cancel(); Voice.stop(); i += d; draw(); Voice.say(list[i]); };
    nav.querySelector('[data-p]').onclick = () => go(-1); nav.querySelector('[data-x]').onclick = () => go(1);
  };
  draw();
}

/* Three questions; the correct option is stored first and shuffled here. */
function quiz(items, onChecked) {
  const form = el(`<form class="quiz">${items.map(([q, opts], n) => `<fieldset><legend lang="de">${n + 1}. ${esc(q)}</legend>${shuffle(opts.map((o, k) => [o, k])).map(([o, k]) => `<label><input type="radio" name="q${n}" value="${k}" required> <span lang="de">${esc(o)}</span></label>`).join('')}</fieldset>`).join('')}<button class="main">Prüfen</button><p class="score" role="status"></p></form>`);
  form.onsubmit = (e) => {
    e.preventDefault(); let ok = 0;
    form.querySelectorAll('fieldset').forEach((f) => { const c = f.querySelector(':checked'); if (c.value === '0') ok++; f.querySelectorAll('label').forEach((l) => { const x = l.querySelector('input'); x.disabled = true; if (x.value === '0') l.classList.add('right'); else if (x.checked) l.classList.add('wrong'); }); });
    form.querySelector('button').remove(); form.querySelector('.score').textContent = `${ok} von ${items.length} richtig.`; onChecked();
  };
  return form;
}
const retell = (L, what, text) => { const d = el(`<section><h3>Und jetzt sprichst du</h3><p>Erzähl in eigenen Worten, worum es ${what} geht, und sag deine Meinung dazu.</p></section>`); d.append(speakBox({ task: `Nacherzählen und Meinung sagen. Originaltext: ${text}`, level: L, seconds: 60 })); return d; };
function hoeren(body, u, L, done) {
  const text = el(`<div class="script" hidden>${u.h.v.map(([, x]) => `<p lang="de">${esc(x)}</p>`).join('')}</div>`);
  const play = el(`<div class="player"><button class="main" data-play>${EAR} Abspielen</button><button data-stop>Stopp</button><label>Tempo <select aria-label="Tempo"><option value="0.75">langsam</option><option value="0.9">etwas langsamer</option><option value="1">normal</option></select></label></div>`);
  const sel = play.querySelector('select'); sel.value = String(Store.data.rate); if (!sel.value) sel.value = '0.9'; sel.onchange = () => Store.set('rate', +sel.value);
  play.querySelector('[data-play]').onclick = async () => { const ps = [...text.children]; await Voice.say(u.h.v, { onLine: (i) => { ps.forEach((p) => p.classList.remove('playing')); ps[i].classList.add('playing'); } }); ps.forEach((p) => p.classList.remove('playing')); };
  play.querySelector('[data-stop]').onclick = Voice.stop;
  body.append(el('<p>Lies zuerst die Fragen. Hör den Text dann zweimal und antworte. Der Text erscheint nach dem Prüfen.</p>'), play, quiz(u.h.q, () => { done(); text.hidden = false; body.append(retell(L, 'in der Aufnahme', u.h.v.map((x) => x[1]).join(' '))); }), text);
}
function lesen(body, u, L, done) {
  const b = el(`<div><article class="read" lang="de"><p>${esc(u.r.x)}</p></article><button class="quiet" data-say>${EAR} Vorlesen lassen</button></div>`); b.querySelector('[data-say]').onclick = () => Voice.say(u.r.x);
  body.append(b, quiz(u.r.q, () => { done(); body.append(retell(L, 'im Text', u.r.x)); }));
}
function schreiben(body, u, L, done) {
  const key = `${L}/${u.t}`;
  const box = el(`<div><div class="bubble"><h2 lang="de" class="small">${esc(u.s)}</h2></div><label>Dein Text<textarea rows="12" lang="de" spellcheck="false"></textarea></label><p class="muted count"></p><div class="row"><button class="main" data-fb>${AI.on ? 'Feedback von der KI' : 'Feedback-Prompt kopieren'}</button></div><div class="fb"></div></div>`);
  const a = box.querySelector('textarea'); a.value = Store.data.drafts[key] || '';
  const n = () => { box.querySelector('.count').textContent = `${wordsOf(a.value).length} Wörter. Dein Entwurf wird in diesem Browser gespeichert.`; }; n();
  a.oninput = () => { Store.data.drafts[key] = a.value; Store.save(); n(); };
  box.querySelector('[data-fb]').onclick = (e) => { if (wordsOf(a.value).length >= 30) done(); askFeedback(e.target, box.querySelector('.fb'), L, u.s, a.value, false); };
  body.append(box);
}
function unitWords(body, u, L, done) {
  body.append(el(`<ul class="wordlist">${u.w.map(([d, e], i) => `<li><button class="quiet" data-i="${i}" aria-label="${esc(d)} anhören">${EAR}</button><b lang="de">${esc(d)}</b><span>${esc(e)}</span></li>`).join('')}</ul>`));
  body.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => Voice.say(sayable(u.w[b.dataset.i][0])); });
  const start = el('<button class="main">Diese Wörter üben</button>'); start.onclick = () => { const box = el('<div></div>'); body.replaceChildren(box); cards(box, u.w.map((w) => [`${L}:${w[0]}`, w]), done); }; body.append(start);
}

/* ---------- Flashcards ---------- */
function cards(box, list, done) {
  let queue = shuffle(list); const total = queue.length; let known = 0;
  const draw = () => {
    if (!queue.length) { box.replaceChildren(el(`<p class="end">Fertig! ${total} Wörter geübt. Bilde jetzt laut drei Sätze mit neuen Wörtern.</p>`)); done?.(); return; }
    const [id, [de, en]] = queue[0];
    box.replaceChildren(el(`<div class="card"><p class="muted">${known} von ${total}</p><h2 lang="en">${esc(en)}</h2><p>Sag das deutsche Wort laut in einem Satz.</p><button class="main" data-show>Lösung zeigen</button></div>`));
    box.querySelector('[data-show]').onclick = () => {
      Voice.say(sayable(de));
      const c = box.querySelector('.card'); c.querySelector('[data-show]').remove();
      c.append(el(`<p class="answer" lang="de">${esc(de)}</p>`), el('<div class="row"><button data-no>Nicht gewusst</button><button class="main" data-yes>Gewusst</button></div>'));
      c.querySelector('[data-yes]').onclick = () => { Store.grade(id, true); known++; queue.shift(); draw(); };
      c.querySelector('[data-no]').onclick = () => { Store.grade(id, false); queue.push(queue.shift()); draw(); };
      c.querySelector('[data-yes]').focus();
    };
  };
  draw();
}
function wordsPage() {
  const L = lv(), all = [...new Map(TOPICS.flatMap((t) => t.levels[L].w.map((w) => [`${L}:${w[0]}`, w])))]; const C = Store.data.cards, now = Store.day();
  const due = all.filter(([id]) => C[id] && C[id].due <= now), fresh = all.filter(([id]) => !C[id]);
  const session = [...due.slice(0, 20), ...shuffle(fresh).slice(0, 10)];
  add(el(`<div class="head"><h1>Wörter auf ${L}</h1><p>${due.length} zum Wiederholen, ${fresh.length} neu, ${all.length} insgesamt. Was du weißt, kommt in größeren Abständen wieder.</p></div>`));
  const box = el('<div></div>'); add(box);
  if (!session.length) { box.append(el('<p class="end">Für heute ist alles wiederholt. Morgen geht es weiter.</p>')); return; }
  const b = el(`<button class="main">${session.length} Karten üben</button>`); b.onclick = () => cards(box, session); box.append(b);
}

/* ---------- Quick prompts ---------- */
function blitz() {
  const L = lv(); let q = pick(BLITZ[L]); let t = 0;
  add(el('<div class="head"><h1>Blitz</h1><p>Eine zufällige Aufgabe, 20 Sekunden zum Überlegen, dann eine Minute sprechen. Ohne Notizen, ohne Pause.</p></div>'));
  const box = el('<div></div>'); add(box);
  const draw = () => {
    clearInterval(t);
    box.replaceChildren(el(`<div class="bubble"><p class="from">Aufgabe auf ${L}</p><h2 lang="de">${esc(q)}</h2><div class="row"><button data-think>20 Sekunden überlegen</button><button data-next>Andere Aufgabe</button></div></div>`), speakBox({ task: q, level: L, seconds: 60 }));
    box.querySelector('[data-next]').onclick = () => { Voice.cancel(); const old = q; while (q === old) q = pick(BLITZ[L]); draw(); };
    const th = box.querySelector('[data-think]'); th.onclick = () => { let s = 20; th.disabled = true; th.textContent = `Noch ${s}`; clearInterval(t); t = setInterval(() => { s--; if (!th.isConnected) return clearInterval(t); th.textContent = s > 0 ? `Noch ${s}` : 'Los! Sprich jetzt.'; if (s <= 0) clearInterval(t); }, 1000); };
  };
  draw();
}

/* ---------- Phrases and transformations ---------- */
function phrases() {
  const L = lv();
  add(el(`<div class="head"><h1>Redemittel auf ${L}</h1><p>Tippe auf einen Satz, um ihn zu hören. Benutze heute drei davon in einer Aufnahme.</p></div>`),
    el(`<div class="phrases">${PHRASES.map((p) => `<section><h2>${esc(p.f)} <small lang="en">${esc(p.en)}</small></h2><ul>${p[L].map((x) => `<li><button class="phrase" lang="de">${esc(x)}</button></li>`).join('')}</ul></section>`).join('')}</div>`));
  main.querySelectorAll('.phrase').forEach((b) => { b.onclick = () => Voice.say(b.textContent.replace(/…/g, ',')); });
  add(el('<section><h2>Sag es anders</h2><p>Forme den Satz laut um. Decke dann die Lösung auf. Oft gibt es mehrere richtige Lösungen.</p></section>'),
    el(`<ol class="drills">${DRILLS[L].map(([s, h, a]) => `<li><p lang="de"><b>${esc(s)}</b></p><p>${esc(h)}</p><details><summary>Lösung</summary><p lang="de">${esc(a)}</p></details></li>`).join('')}</ol>`));
}

/* ---------- Progress and settings ---------- */
function me() {
  const D = Store.data; const names = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const week = [-6, -5, -4, -3, -2, -1, 0].map((o) => { const k = Store.day(o); return [o ? names[new Date(`${k}T12:00`).getDay()] : 'Heute', Math.floor((D.seconds[k] || 0) / 60)]; });
  add(el('<div class="head"><h1>Mein Lernen</h1></div>'),
    el(`<section><h2>Gesprochene Minuten</h2><table class="week"><tr>${week.map(([d]) => `<th scope="col">${d}</th>`).join('')}</tr><tr>${week.map(([, m]) => `<td class="${m >= 10 ? 'goal' : ''}">${m}</td>`).join('')}</tr></table><p class="muted">Ab 10 Minuten ist das Tagesziel erreicht.</p></section>`),
    el(`<section><h2>Meine Fehler</h2>${D.mistakes.length ? `<p>Sag den Satz richtig, bevor du die Lösung öffnest.</p><ul class="mist">${D.mistakes.slice(0, 40).map((m) => `<li><details><summary lang="de">${esc(m.wrong)}</summary><p><ins lang="de">${esc(m.right)}</ins><small>${esc(m.why)}</small></p></details></li>`).join('')}</ul>` : '<p class="muted">Korrekturen aus dem KI-Feedback sammeln sich hier.</p>'}</section>`));
  const s = el(`<section><h2>KI-Gespräche einrichten</h2>
    <p>Die KI ist freiwillig. Ohne sie funktioniert alles andere, und du kannst fertige Prompts in Claude oder ChatGPT einfügen.</p>
    <p>Mit einem eigenen Anthropic-API-Schlüssel sprichst und korrigierst du direkt auf dieser Seite. Die Nutzung bezahlst du bei Anthropic. Der Schlüssel bleibt in diesem Browser und wird nur an Anthropic geschickt. Nutze ihn nicht auf fremden Geräten.</p>
    <form class="row"><label>API-Schlüssel<input type="password" autocomplete="off" placeholder="${D.apiKey ? 'Gespeichert' : 'sk-ant-…'}"></label><button class="main">Speichern</button>${D.apiKey ? '<button type="button" data-del>Schlüssel löschen</button>' : ''}</form>
    <label>Erklärungen auf <select><option value="en">Englisch</option><option value="de">Deutsch</option></select></label>
    <h2>Datenschutz</h2><p>Dein Fortschritt und deine Aufnahmen bleiben auf deinem Gerät. Für die Spracherkennung schickt der Browser den Ton je nach Hersteller an dessen Server, zum Beispiel bei Chrome an Google.</p>
    <button data-reset>Fortschritt löschen</button></section>`);
  s.querySelector('form').onsubmit = (e) => { e.preventDefault(); const v = s.querySelector('input').value.trim(); if (!v) return; Store.set('apiKey', v); toast('Schlüssel gespeichert.'); render(); };
  const del = s.querySelector('[data-del]'); if (del) del.onclick = () => { Store.set('apiKey', ''); toast('Schlüssel gelöscht.'); render(); };
  const sel = s.querySelector('select'); sel.value = D.explain; sel.onchange = () => Store.set('explain', sel.value);
  s.querySelector('[data-reset]').onclick = () => { if (confirm('Fortschritt, Wörter, Fehler und Entwürfe wirklich löschen?')) { Store.reset(); render(); } };
  add(s);
}
const notFound = () => add(el('<div class="head"><h1>Diese Seite gibt es nicht.</h1><p><a href="#/">Zurück zu den Themen</a></p></div>'));

/* ---------- Router ---------- */
function render() {
  Voice.cancel(); Voice.stop(); main.replaceChildren(); document.body.dataset.level = lv();
  const [page = '', a, b] = location.hash.replace(/^#\/?/, '').split('/');
  document.querySelectorAll('[data-level]').forEach((x) => x.tagName === 'BUTTON' && x.setAttribute('aria-pressed', x.dataset.level === lv()));
  document.querySelectorAll('.top nav a').forEach((x) => { const p = x.hash.replace(/^#\//, ''); if (p === page || (p === '' && page === 'thema')) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  ({ '': home, thema: () => topicPage(a, b), blitz, saetze: phrases, woerter: wordsPage, ich: me }[page] || notFound)();
}
document.querySelectorAll('.levels button').forEach((b) => { b.onclick = () => { Store.set('level', b.dataset.level); render(); }; });
document.querySelector('.skip').onclick = (e) => { e.preventDefault(); main.focus(); };
let lastPage = '';
addEventListener('hashchange', () => { render(); const p = location.hash.split('/').slice(0, 3).join('/'); if (p !== lastPage) scrollTo(0, 0); lastPage = p; main.focus({ preventScroll: true }); });
addEventListener('pagehide', () => { Voice.cancel(); Voice.stop(); });
render();
