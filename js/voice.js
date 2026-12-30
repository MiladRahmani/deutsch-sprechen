/* Speaking out loud (browser voices), hearing you (speech recognition) and recording you. */
const Voice = (() => {
  const synth = window.speechSynthesis;
  const FEMALE = /anna|petra|katja|helena|hedda|amala|seraphina|louisa|elke|gisela|ingrid|klarissa|leni|maja|tanja|google|female|sandy|shelley/i;
  const MALE = /markus|viktor|martin|yannick|stefan|conrad|killian|florian|bernd|christoph|kasper|klaus|ralf|jonas|karsten|male|eddy|reed|rocko|flo\b/i;
  const NICE = /natural|online|premium|enhanced|google|siri|anna|petra|markus|viktor|yannick|katja|conrad/i;
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let token = 0;
  const german = () => (synth ? synth.getVoices().filter((v) => /^de/i.test(v.lang)).sort((a, b) => score(b) - score(a)) : []);
  const score = (v) => (NICE.test(v.name) ? 2 : 0) + (/de[-_]DE/i.test(v.lang) ? 1 : 0) - (/grandma|grandpa/i.test(v.name) ? 5 : 0);
  const ready = () => new Promise((ok) => {
    if (!synth || german().length) return ok(german());
    synth.addEventListener('voiceschanged', () => ok(german()), { once: true }); setTimeout(() => ok(german()), 1500);
  });
  function role(sex) {
    const all = german(); const f = all.find((v) => FEMALE.test(v.name)); const m = all.find((v) => !FEMALE.test(v.name) && MALE.test(v.name));
    return sex === 'm' ? { voice: m || all[0], pitch: m ? 1 : 0.7 } : { voice: f || all[0], pitch: 1 };
  }
  // Short pieces, because some browsers cut long utterances off.
  const pieces = (t) => (t.match(/[^.!?…]+[.!?…]*["“”]?\s*/g) || [t]).reduce((a, s) => { const l = a[a.length - 1]; if (l && (l.length + s.length < 100 || /\d\.\s*$/.test(l))) a[a.length - 1] = l + s; else a.push(s); return a; }, []);
  function stop() { token++; synth?.cancel(); document.querySelectorAll('.playing').forEach((e) => e.classList.remove('playing')); }
  /* lines: [['f'|'m', text], …]. Resolves 'done', 'stopped', 'novoice' or 'error'. */
  async function say(lines, { rate = Store.data.rate, onLine } = {}) {
    if (typeof lines === 'string') lines = [['f', lines]];
    stop(); const mine = token;
    if (!(await ready()).length) { toast('Dein Browser hat keine deutsche Stimme. Probiere Chrome, Edge oder Safari.'); return 'novoice'; }
    for (let i = 0; i < lines.length; i++) {
      if (mine !== token) return 'stopped';
      onLine?.(i); const r = role(lines[i][0]);
      for (const p of pieces(lines[i][1])) {
        const res = await new Promise((ok) => {
          const u = new SpeechSynthesisUtterance(p.trim()); u.voice = r.voice; u.lang = 'de-DE'; u.pitch = r.pitch; u.rate = rate;
          const guard = setTimeout(() => ok('error'), 5000 + (p.length * 170) / rate);
          u.onend = () => { clearTimeout(guard); ok('ok'); };
          u.onerror = (e) => { clearTimeout(guard); ok(['canceled', 'interrupted'].includes(e.error) ? 'stopped' : 'error'); };
          Voice._u = u; synth.speak(u); // keeping a reference stops Chrome from dropping it mid-sentence
        });
        if (mine !== token) return 'stopped';
        if (res === 'error') { toast('Die Sprachausgabe hat nicht funktioniert.'); return 'error'; }
      }
      if (i < lines.length - 1) await new Promise((r2) => setTimeout(r2, 350));
    }
    return mine === token ? 'done' : 'stopped';
  }

  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let active = null;
  const PROBLEMS = { 'not-allowed': 'Bitte erlaube das Mikrofon in den Browser-Einstellungen.', 'service-not-allowed': 'Die Spracherkennung ist in diesem Browser ausgeschaltet.', network: 'Die Spracherkennung ist gerade nicht erreichbar. Du kannst deinen Text eintippen.', 'audio-capture': 'Es wurde kein Mikrofon gefunden.' };
  /* Starts listening. Returns { stop() → {text, url, seconds} , cancel() }. Throws a readable message if nothing works. */
  async function listen({ onText = () => {}, onProblem = () => {} } = {}) {
    cancel(); stop();
    // Phones hand the microphone to one consumer only, so recognition gets priority there.
    const wantRecorder = !(mobile && Rec) && navigator.mediaDevices?.getUserMedia && window.MediaRecorder;
    if (!wantRecorder && !Rec) throw new Error('Dieser Browser kann nicht aufnehmen. Du kannst deinen Text eintippen.');
    const me = { dead: false }; active = me;
    let stream, recorder; const chunks = [];
    if (wantRecorder) {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { active = null; throw new Error(e.name === 'NotFoundError' ? PROBLEMS['audio-capture'] : PROBLEMS['not-allowed']); }
      if (me.dead) { stream.getTracks().forEach((t) => t.stop()); throw new Error('cancelled'); }
      recorder = new MediaRecorder(stream); recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data); recorder.start();
    }
    const t0 = Date.now(); let settled = '', session = '', rec = null, running = !!Rec, over = null;
    const join = (a, b) => `${a} ${b}`.replace(/\s+/g, ' ').trim();
    if (Rec) {
      rec = new Rec(); rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = !mobile;
      rec.onresult = (e) => { session = [...e.results].map((r) => r[0].transcript).join(' '); onText(join(settled, session)); };
      rec.onerror = (e) => { if (PROBLEMS[e.error]) { running = false; if (!me.dead) onProblem(PROBLEMS[e.error]); } };
      rec.onend = () => { settled = join(settled, session); session = ''; if (running && !me.dead) { try { rec.start(); return; } catch { running = false; } } over?.(); };
      try { rec.start(); } catch { running = false; }
    }
    const close = () => { running = false; stream?.getTracks().forEach((t) => t.stop()); if (active === me) active = null; };
    me.cancel = () => { me.dead = true; try { rec?.abort(); } catch { /* already ended */ } if (recorder?.state === 'recording') recorder.stop(); close(); };
    me.stop = async () => {
      const seconds = (Date.now() - t0) / 1000;
      // The last words arrive after stop(), so wait briefly for them.
      if (rec && running) { running = false; await new Promise((ok) => { over = ok; setTimeout(ok, 1800); try { rec.stop(); } catch { ok(); } }); }
      let url = '';
      if (recorder?.state === 'recording') { await new Promise((ok) => { recorder.onstop = ok; recorder.stop(); }); if (chunks.length) url = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType })); }
      close(); return { text: join(settled, session), url, seconds };
    };
    return me;
  }
  function cancel() { active?.cancel?.(); if (active) active.dead = true; active = null; }
  return { say, stop, listen, cancel, canRecognise: !!Rec, mobile };
})();
