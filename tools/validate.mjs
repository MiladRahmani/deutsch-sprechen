// Checks every unit for missing or malformed parts. Run: node tools/validate.mjs
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
const dir = new URL('../content/', import.meta.url);
const ctx = vm.createContext({}); ctx.window = ctx;
for (const f of readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) vm.runInContext(readFileSync(new URL(f, dir), 'utf8'), ctx, { filename: f });
const errors = []; let units = 0, questions = 0, words = 0;
const need = (ok, where, msg) => { if (!ok) errors.push(`${where}: ${msg}`); };
const count = (s) => s.trim().split(/\s+/).length;
const seen = new Set(); let longest = 0, shortest = 0;
const quiz = (q, where) => { need(q?.length === 3, where, 'needs 3 questions'); q?.forEach(([t, o]) => { questions++; need(t && o?.length === 3 && new Set(o).size === 3, where, `bad options: ${t}`); const [a, b, c] = o.map((x) => x.length); longest += a > Math.max(b, c); shortest += a < Math.min(b, c); }); };
const ids = new Set();
for (const t of ctx.TOPICS) {
  need(!ids.has(t.id), t.id, 'duplicate id'); ids.add(t.id);
  for (const L of ['B1', 'B2', 'C1']) {
    const u = t.levels[L], w = `${t.id}/${L}`; if (!u) { errors.push(`${w}: missing`); continue; } units++;
    need(u.t && u.s, w, 'title or writing task missing');
    need(u.q?.length === 5, w, 'needs 5 speaking questions');
    need(count(u.m) >= { B1: 60, B2: 80, C1: 90 }[L], w, `model answer too short (${count(u.m)})`);
    need(u.a?.length === 4 && u.a.every((x) => count(x) >= 35), w, 'needs 4 more sample answers of 35+ words');
    need('fm'.includes(u.d?.g ?? '?'), w, 'role play needs g: f or m');
    u.w?.forEach(([x]) => { need(!seen.has(L + x), w, `word already used on ${L}: ${x}`); seen.add(L + x); });
    need(u.w?.length === 8 && u.w.every((x) => x.length === 2 && x[0] && x[1]), w, 'needs 8 word pairs'); words += u.w.length;
    need(u.d?.s && u.d.l?.length === 4 && u.d.l.every((x) => x.length === 2), w, 'role play needs 4 turns');
    need(u.h?.v?.every(([v, x]) => 'fm'.includes(v) && x), w, 'bad listening voice'); quiz(u.h?.q, w + ' listening'); quiz(u.r?.q, w + ' reading');
    need(count(u.r.x) >= 80, w, 'reading text too short');
  }
}
for (const L of ['B1', 'B2', 'C1']) { need(ctx.BLITZ[L].length >= 20, L, 'blitz'); need(ctx.DRILLS[L].every((d) => d.length === 3), L, 'drills'); need(ctx.PHRASES.every((p) => p[L]?.length), L, 'phrases'); }
for (const [n, name] of [[longest, 'longest'], [shortest, 'shortest']]) need(n < questions * 0.45, 'quizzes', `the right answer is the ${name} option in ${n} of ${questions} questions, which gives it away`);
console.log(`${ctx.TOPICS.length} topics, ${units} units, ${questions} comprehension questions, ${words} words, ${Object.values(ctx.BLITZ).flat().length} quick prompts, ${Object.values(ctx.DRILLS).flat().length} drills`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
