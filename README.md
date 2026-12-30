# Klartext

Practise German at B1, B2 and C1, with the focus on speaking. Plain HTML, CSS and JavaScript: no build step, no server, no account.

**Use it:** https://miladrahmani.github.io/deutsch-sprechen/ (best in Chrome, Edge or Safari)

**Run it locally:** `python3 -m http.server 4173`, then open http://localhost:4173. Use Chrome, Edge or Safari. The microphone does not work reliably from a `file://` page.

## What is in it

20 topics, each at three levels (60 units). Every unit has:

- **Sprechen:** 5 questions, recording, transcript, speaking speed, linking words used, a sample answer to every question
- **Gespräch:** a role play with sample replies, or a free conversation with an AI
- **Nachsprechen:** repeat the sample answer sentence by sentence and see which words were recognised
- **Hören, Lesen:** a text with 3 questions, then retell it aloud
- **Schreiben:** a task with a saved draft
- **Wörter:** 8 words, repeated at growing intervals

Also 108 quick prompts (Blitz), phrases for 16 speaking situations, and 60 sentence transformations.

All texts are original. Levels are the author's estimate, not certified by an exam provider.

## AI feedback (optional)

- **Free:** copy a ready-made prompt into Claude, ChatGPT or another assistant. In its voice mode this is a real conversation.
- **Built in:** each person can enter their own Anthropic API key under "Mein Lernen". It is stored unencrypted in that browser's localStorage, sent only to api.anthropic.com, and billed to its owner. Other pages on the same web address (for example other sites under the same `github.io` name) could read it. Never put a key in this repository.

## Privacy

Progress and recordings stay in the browser. Speech recognition is done by the browser, and some browsers send the audio to their maker's servers (Chrome sends it to Google).

## Known limits

- Firefox has no speech recognition: you can record, listen and type.
- On phones there is a transcript but no recording to play back, because only one of the two can use the microphone.
- Recognition shows which words were understood. It is not a pronunciation score.

## Adding content

Copy a unit in `content/`. In multiple-choice questions the **first** option is the correct one, and the app shuffles them. Keys: `t` title, `q` questions, `m` sample answer to the first question, `a` sample answers to the other four (for the first twelve topics they are in `topics-9-answers.js`), `w` words, `d` role play (`g` voice of the partner, `s` situation, `l` partner line and sample reply), `h` listening (`v` lines with voice `f`/`m`, `q` questions), `r` reading (`x` text, `q` questions), `s` writing task. Load a new file in `index.html`, then run `node tools/validate.mjs`. It also complains if the length of the options gives the right answer away.
