// Hangman — guess the hidden word one letter at a time. Each wrong guess costs a life and
// draws another part of the stick figure. Fill in every letter before you run out of lives!
//
// HOW THIS FILE IS ORGANISED (top to bottom):
//   word list + saved data → sound → picking words → game rules → drawing the screen → controls
//
// KEY IDEA: all the state of the current round lives in one object called 'game'
// (the word, which letters were guessed, which were wrong…). render() redraws the whole screen from it,
// so after any change we simply update 'game' and call render().
// Everything is wrapped in (() => { ... })() so nothing leaks into the page's global scope.

(() => {
  // Number of wrong guesses allowed (this must match the number of '.part' pieces in the gallows SVG in index.html).
  const MAX_LIVES = 6;

  // Add or remove words freely. Lowercase letters only; spaces are allowed for phrases.
  const WORDS = {
    animals: ['elephant', 'giraffe', 'penguin', 'dolphin', 'kangaroo', 'butterfly', 'crocodile', 'squirrel', 'hamster', 'octopus', 'panda', 'tiger', 'zebra', 'rabbit', 'turtle', 'monkey', 'parrot', 'lizard', 'dragonfly', 'hedgehog', 'cheetah', 'gorilla', 'flamingo', 'jellyfish', 'polar bear'],
    food: ['pizza', 'spaghetti', 'sandwich', 'pancake', 'cheese', 'broccoli', 'strawberry', 'watermelon', 'popcorn', 'cookie', 'banana', 'pretzel', 'burrito', 'noodles', 'yogurt', 'carrot', 'pineapple', 'cereal', 'waffle', 'muffin', 'lemonade', 'ice cream', 'hot dog', 'apple pie', 'peanut butter'],
    school: ['teacher', 'homework', 'notebook', 'pencil', 'library', 'recess', 'backpack', 'calculator', 'eraser', 'scissors', 'science', 'history', 'classroom', 'playground', 'dictionary', 'marker', 'textbook', 'alphabet', 'geometry', 'computer', 'ruler', 'lunch box', 'field trip', 'principal', 'chalkboard'],
    nature: ['mountain', 'waterfall', 'volcano', 'rainbow', 'thunder', 'forest', 'island', 'desert', 'glacier', 'meadow', 'canyon', 'tornado', 'blizzard', 'sunshine', 'ocean', 'river', 'cactus', 'sunrise', 'earthquake', 'planet', 'comet', 'coral reef', 'full moon', 'lightning', 'seashell'],
    sports: ['soccer', 'basketball', 'baseball', 'swimming', 'gymnastics', 'volleyball', 'tennis', 'hockey', 'skateboard', 'football', 'archery', 'bowling', 'cycling', 'karate', 'surfing', 'badminton', 'wrestling', 'softball', 'skiing', 'jump rope', 'relay race', 'golf', 'rowing', 'trampoline', 'marathon'],
    places: ['library', 'museum', 'airport', 'hospital', 'stadium', 'bakery', 'aquarium', 'castle', 'farm', 'lighthouse', 'theater', 'supermarket', 'zoo', 'harbor', 'beach', 'village', 'pyramid', 'campground', 'fire station', 'post office', 'train station', 'park', 'bridge', 'amusement park', 'city hall']
  };
  // Display names for the category buttons. 'all' mixes every category.
  const LABELS = { all: 'All', animals: 'Animals', food: 'Food', school: 'School', nature: 'Nature', sports: 'Sports', places: 'Places' };
  // On-screen keyboard layout (QWERTY rows).
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

  // localStorage wrapper — try/catch keeps the game working if the browser blocks storage.
  /* ---------- storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  // 'prefs' = chosen category + sound on/off. 'stats' = the scoreboard (wins, losses, current and best win streak).
  const prefs = Object.assign({ cat: 'all', sound: true }, store.get('hm-prefs', {}));
  if (!LABELS[prefs.cat]) prefs.cat = 'all';
  const stats = Object.assign({ wins: 0, losses: 0, streak: 0, best: 0 }, store.get('hm-stats', {}));
  const savePrefs = () => store.set('hm-prefs', prefs);
  const saveStats = () => store.set('hm-stats', stats);

  // Shorthand for document.getElementById.
  const $ = id => document.getElementById(id);

  /* ---------- sound (Web Audio, no files needed) ---------- */
  // The AudioContext is created lazily because browsers only allow sound after a user gesture.
  let actx = null;
  function audio() {
    if (!prefs.sound) return null;
    try {
      if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  // Plays one synthesized note: frequency, duration, and options (wave type, volume, delay, pitch slide).
  function tone(freq, dur, o = {}) {
    const a = audio(); if (!a) return;
    const { type = 'sine', vol = .15, delay = 0, slide = null } = o;
    const t = a.currentTime + delay;
    const osc = a.createOscillator(), g = a.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + .01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(a.destination);
    osc.start(t); osc.stop(t + dur + .03);
  }
  // Named sound effects built from tone().
  const sfx = {
    click() { tone(480, .05, { type: 'square', vol: .04 }); },
    good()  { tone(660, .1, { type: 'triangle', vol: .18 }); tone(880, .14, { type: 'triangle', vol: .16, delay: .08 }); },
    bad()   { tone(220, .22, { type: 'sawtooth', vol: .1, slide: 120 }); },
    hint()  { tone(740, .12, { type: 'sine', vol: .14 }); tone(990, .16, { type: 'sine', vol: .12, delay: .1 }); },
    win()   { [523, 659, 784, 1047].forEach((f, i) => tone(f, .24, { type: 'triangle', vol: .2, delay: i * .12 })); },
    lose()  { [392, 330, 262, 196].forEach((f, i) => tone(f, .3, { type: 'sawtooth', vol: .09, delay: i * .18 })); }
  };
  // Unlock audio on the first tap/click (required by mobile browsers).
  document.addEventListener('pointerdown', () => audio(), { once: true });
  // Short vibration on phones that support it.
  const buzz = () => { try { navigator.vibrate && navigator.vibrate([40, 50, 40]); } catch (e) {} };

  /* ---------- word picking (shuffled bag so words don't repeat until all are used) ---------- */
  // Each category has a shuffled 'bag' of words; we draw from it until empty so words don't repeat until all have been used.
  // 'lastWord' stops the same word appearing twice in a row when a bag refills.
  const bags = {};
  let lastWord = null;
  // Collect the words for a category (or all categories) as {w: word, c: category} entries.
  function pool(cat) {
    const cats = cat === 'all' ? Object.keys(WORDS) : [cat];
    const out = [];
    cats.forEach(c => WORDS[c].forEach(w => out.push({ w, c })));
    return out;
  }
  // Fisher–Yates shuffle (randomly reorders an array in place).
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // Take the next word from the category's bag, refilling and reshuffling it when empty.
  function nextWord(cat) {
    if (!bags[cat] || !bags[cat].length) {
      bags[cat] = shuffle(pool(cat));
      if (bags[cat].length > 1 && bags[cat][bags[cat].length - 1].w === lastWord) bags[cat].unshift(bags[cat].pop());
    }
    const e = bags[cat].pop(); lastWord = e.w; return e;
  }

  /* ---------- game state ---------- */
  // 'game' holds the current round: {word, cat, guessed (Set of letters), wrong (array), penalty (lives lost to hints), hint (used?), status}.
  let game;
  // Helpers: lives left, the distinct letters in the word (spaces ignored), and whether every letter has been found.
  const lives = () => MAX_LIVES - game.wrong.length - game.penalty;
  const letters = () => [...new Set(game.word.replace(/ /g, '').split(''))];
  const solved = () => letters().every(l => game.guessed.has(l));

  // Start a new round with a fresh word.
  function newGame() {
    const e = nextWord(prefs.cat);
    game = { word: e.w, cat: e.c, guessed: new Set(), wrong: [], penalty: 0, hint: false, status: 'playing' };
    render();
  }

  // A letter was chosen (screen keyboard or real keyboard). Ignored if the round is over or the letter was already tried.
  function guess(l) {
    if (game.status !== 'playing' || game.guessed.has(l)) return;
    game.guessed.add(l);
    if (game.word.includes(l)) sfx.good();
    else { game.wrong.push(l); sfx.bad(); }
    afterMove(l);
  }

  // Reveal one random unguessed letter. It costs a life, can be used once per word, and is blocked when only one life is left.
  function useHint() {
    if (game.status !== 'playing' || game.hint || lives() <= 1) return;
    const hidden = letters().filter(l => !game.guessed.has(l));
    if (!hidden.length) return;
    const l = hidden[Math.floor(Math.random() * hidden.length)];
    game.hint = true; game.penalty++; game.guessed.add(l);
    sfx.hint(); toast(`Hint: the word has the letter ${l.toUpperCase()}`);
    afterMove(l);
  }

  // After every guess/hint: check for a win or loss (updating the scoreboard), redraw, then play the matching sound/animation.
  function afterMove(lastLetter) {
    if (solved()) { game.status = 'won'; stats.wins++; stats.streak++; stats.best = Math.max(stats.best, stats.streak); saveStats(); }
    else if (lives() <= 0) { game.status = 'lost'; stats.losses++; stats.streak = 0; saveStats(); }
    render(lastLetter);
    if (game.status === 'won') { sfx.win(); buzz(); bounceWord(); }
    else if (game.status === 'lost') { sfx.lose(); buzz(); }
  }

  /* ---------- rendering ---------- */
  // Build the parts of the page that never change: the category chips and the on-screen keyboard (done once at start-up).
  function buildStatic() {
    const cats = $('cats');
    Object.keys(LABELS).forEach(c => {
      const b = document.createElement('button');
      b.className = 'chip'; b.dataset.cat = c; b.textContent = LABELS[c];
      b.addEventListener('click', () => { if (prefs.cat === c) return; prefs.cat = c; savePrefs(); sfx.click(); newGame(); });
      cats.appendChild(b);
    });
    const kb = $('kb');
    ROWS.forEach(row => {
      const r = document.createElement('div'); r.className = 'kr';
      row.split('').forEach(l => {
        const b = document.createElement('button');
        b.className = 'key'; b.dataset.key = l; b.textContent = l;
        b.setAttribute('aria-label', `Letter ${l.toUpperCase()}`);
        r.appendChild(b);
      });
      kb.appendChild(r);
    });
    // Stops the keys stealing keyboard focus when clicked.
    kb.addEventListener('mousedown', e => e.preventDefault());   // keep focus off the keys
    kb.addEventListener('click', e => { const b = e.target.closest('.key'); if (b) guess(b.dataset.key); });
  }

  // Redraw everything from the 'game' object: lives (hearts), gallows parts, the word slots, status message,
  // wrong-letter list, keyboard key colours, and button states.
  function render(lastLetter) {
    document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.cat === prefs.cat)));
    $('catTag').textContent = 'Category: ' + LABELS[game.cat];
    const lv = Math.max(0, lives());
    $('lives').textContent = '❤️'.repeat(lv) + '🖤'.repeat(MAX_LIVES - lv);
    $('lives').setAttribute('aria-label', `${lv} lives left`);

    // Show one more gallows part for each life lost.
    const parts = document.querySelectorAll('#gallows .part');
    parts.forEach((p, i) => p.classList.toggle('on', i < MAX_LIVES - lv));
    $('gallows').classList.toggle('dead', game.status === 'lost');
    $('gallows').classList.toggle('won', game.status === 'won');

    // One slot per character: spaces become gaps, guessed letters show, and after a loss the missed letters are revealed in red.
    const wordEl = $('word'); wordEl.textContent = '';
    game.word.split('').forEach(ch => {
      const s = document.createElement('span'); s.className = 'slot';
      if (ch === ' ') { s.classList.add('gap'); s.setAttribute('aria-hidden', 'true'); }
      else if (game.guessed.has(ch)) { s.textContent = ch; if (ch === lastLetter) s.classList.add('hit'); }
      else if (game.status === 'lost') { s.textContent = ch; s.classList.add('miss'); }
      else s.setAttribute('aria-label', 'blank');
      wordEl.appendChild(s);
    });

    const st = $('status'); st.className = 'status';
    if (game.status === 'playing') st.textContent = 'Pick a letter';
    else if (game.status === 'won') { st.textContent = game.wrong.length === 0 && !game.hint ? 'Perfect! No mistakes! 🎉' : 'You got it! 🎉'; st.classList.add('win'); }
    else { st.textContent = `Out of lives! The word was “${game.word.toUpperCase()}”`; st.classList.add('lose'); }

    const w = $('wrong'); w.textContent = '';
    if (game.wrong.length) { w.append('Wrong: '); const b = document.createElement('b'); b.textContent = game.wrong.map(x => x.toUpperCase()).join(' '); w.appendChild(b); }
    else w.textContent = 'No wrong letters yet';

    document.querySelectorAll('.key').forEach(k => {
      const l = k.dataset.key, used = game.guessed.has(l);
      k.disabled = used || game.status !== 'playing';
      if (used) k.dataset.state = game.word.includes(l) ? 'right' : 'wrong'; else delete k.dataset.state;
    });

    const over = game.status !== 'playing';
    $('again').hidden = !over;
    $('hint').disabled = over || game.hint || lives() <= 1;
    $('hint').textContent = game.hint ? '💡 Hint used' : '💡 Hint (−1 life)';
    $('soundBtn').textContent = prefs.sound ? '🔊 Sound' : '🔇 Muted';
    $('soundBtn').setAttribute('aria-pressed', String(prefs.sound));
    renderStats();
  }

  // Rebuild the scoreboard tiles.
  function renderStats() {
    const box = $('stats'); box.textContent = '';
    [['Wins', stats.wins], ['Losses', stats.losses], ['Win streak 🔥', stats.streak], ['Best streak 🏆', stats.best]].forEach(([label, val]) => {
      const el = document.createElement('div'); el.className = 'stat';
      const b = document.createElement('b'); b.textContent = val;
      const sp = document.createElement('span'); sp.textContent = label;
      el.append(b, sp); box.appendChild(el);
    });
  }

  // Celebration animation — each letter bounces in turn (delay set by the --i CSS variable).
  function bounceWord() {
    document.querySelectorAll('#word .slot:not(.gap)').forEach((s, i) => { s.style.setProperty('--i', i); s.classList.add('bounce'); });
  }

  // Show a small temporary message (used for hints).
  function toast(msg, ms = 2200) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    $('toasts').prepend(t); setTimeout(() => t.remove(), ms);
  }

  // Button handlers.
  /* ---------- controls ---------- */
  $('again').addEventListener('click', () => { sfx.click(); newGame(); });
  $('newWord').addEventListener('click', () => { sfx.click(); newGame(); });
  $('hint').addEventListener('click', useHint);
  $('soundBtn').addEventListener('click', () => { prefs.sound = !prefs.sound; savePrefs(); render(); sfx.click(); });
  $('resetScores').addEventListener('click', () => {
    if (confirm('Reset your scoreboard?')) { stats.wins = stats.losses = stats.streak = stats.best = 0; saveStats(); renderStats(); }
  });

  // Physical keyboard: any letter guesses it; Enter starts a new word once the round is over.
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[a-zA-Z]$/.test(e.key)) guess(e.key.toLowerCase());
    else if (e.key === 'Enter' && game.status !== 'playing') {
      if (e.target.closest && e.target.closest('button')) return;
      e.preventDefault(); newGame();
    }
  });
  // Let the keyboard work right after clicking a button with the mouse or a finger
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && e.detail > 0) b.blur(); });

  // Start-up.
  buildStatic();
  newGame();
})();
