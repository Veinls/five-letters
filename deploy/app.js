(() => {
  'use strict';

  const E = WordGame;
  const dictionary = new Set(WORDS);
  const $ = (id) => document.getElementById(id);
  const storageKey = 'five-letters.v1';
  const themeKey = 'five-letters.theme';
  const modal = $('modal');
  const board = $('board');
  const keyboard = $('keyboard');
  let busy = false;
  let storageWarning = false;
  let externalUpdate = false;
  const freshGame = (previous) => ({ answer: E.choose(WORDS, previous), guesses: [], draft: '' });
  const initial = () => ({ version: 1, stats: E.emptyStats(), game: freshGame() });

  function readState() {
    try {
      const raw = localStorage.getItem(storageKey);

      if (!raw) {
        return null;
      }

      const data = JSON.parse(raw);
      const s = data.stats;
      const g = data.game;
      const integer = (n) => Number.isSafeInteger(n) && n >= 0;

      if (
        data.version !== 1 ||
        !s ||
        !g ||
        !dictionary.has(g.answer) ||
        !Array.isArray(g.guesses) ||
        g.guesses.length > 6
      ) {
        return null;
      }

      if (
        !['wins', 'losses', 'streak', 'best'].every((key) => integer(s[key])) ||
        !Array.isArray(s.distribution) ||
        s.distribution.length !== 6 ||
        !s.distribution.every(integer)
      ) {
        return null;
      }

      if (
        s.streak > s.best ||
        s.best > s.wins ||
        s.distribution.reduce((a, b) => a + b, 0) !== s.wins
      ) {
        return null;
      }

      let replay = { answer: g.answer, guesses: [], draft: '' };

      for (const word of g.guesses) {
        replay = E.submit(replay, word, dictionary);
      }

      const draft = typeof g.draft === 'string' && /^[а-яё]{0,5}$/u.test(g.draft) ? g.draft : '';

      return {
        version: 1,
        stats: s,
        game: { ...replay, draft: E.status(replay) === 'playing' ? draft : '' },
      };
    } catch {
      return null;
    }
  }

  function warnStorage() {
    if (storageWarning) {
      return;
    }

    storageWarning = true;
    const note = document.createElement('div');

    note.className = 'storage-note';
    note.setAttribute('role', 'status');
    note.textContent = 'Хранилище недоступно. Прогресс сохранится только до закрытия страницы.';
    document.body.append(note);
    setTimeout(() => note.remove(), 8000);
  }

  let state = readState() || initial();

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      warnStorage();
    }
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const dark = theme === 'dark';

    $('theme-button')
      .querySelector('use')
      .setAttribute('href', dark ? '#i-sun' : '#i-moon');
    $('theme-button').setAttribute(
      'aria-label',
      dark ? 'Включить светлую тему' : 'Включить тёмную тему',
    );
    document.querySelector('meta[name="theme-color"]').content = dark ? '#191e1b' : '#f6f5f0';
  }

  let theme;

  try {
    theme = localStorage.getItem(themeKey);
  } catch {
    /* system preference remains available */
  }

  setTheme(
    ['light', 'dark'].includes(theme)
      ? theme
      : matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light',
  );
  $('theme-button').addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';

    setTheme(theme);

    try {
      localStorage.setItem(themeKey, theme);
    } catch {
      warnStorage();
    }
  });
  board.tabIndex = -1;
  const rows = [];

  for (let r = 0; r < 6; r++) {
    const row = document.createElement('div');

    row.className = 'row';
    row.setAttribute('role', 'group');

    for (let c = 0; c < 5; c++) {
      const tile = document.createElement('div');

      tile.className = 'tile';
      tile.setAttribute('aria-hidden', 'true');
      row.append(tile);
    }

    rows.push(row);
    board.append(row);
  }

  const keys = new Map();

  for (const letters of [
    'й ц у к е н г ш щ з х ъ',
    'ф ы в а п р о л д ж э',
    'Enter я ч с м и т ь б ю ё Backspace',
  ]) {
    const row = document.createElement('div');

    row.className = 'key-row';

    for (const letter of letters.split(' ')) {
      const button = document.createElement('button');

      button.className = 'key';
      button.type = 'button';

      if (letter === 'Enter') {
        button.textContent = 'ВВОД';
        button.classList.add('wide');
        button.setAttribute('aria-label', 'Проверить слово');
      } else if (letter === 'Backspace') {
        button.innerHTML = '<svg aria-hidden="true"><use href="#i-delete"/></svg>';
        button.classList.add('delete');
        button.setAttribute('aria-label', 'Удалить букву');
      } else {
        button.textContent = letter.toUpperCase();
        button.setAttribute('aria-label', 'Буква ' + letter.toUpperCase());
      }

      button.addEventListener('click', () => {
        input(letter);
        button.blur();
      });
      keys.set(letter, button);
      row.append(button);
    }

    keyboard.append(row);
  }

  const names = { correct: 'на своём месте', present: 'на другом месте', absent: 'нет в слове' };

  function message(text, error = false) {
    $('message').textContent = text;
    $('message').className = 'message' + (error ? ' error' : '');
  }

  function render() {
    const g = state.game;
    const outcome = E.status(g);
    const active = g.guesses.length;
    const keyMarks = {};
    const priority = { absent: 1, present: 2, correct: 3 };

    rows.forEach((row, i) => {
      const word = g.guesses[i] || (i === active && outcome === 'playing' ? g.draft : '');
      const marks = g.guesses[i] ? E.evaluate(g.answer, word) : [];

      row.className = 'row' + (i === active && outcome === 'playing' ? ' active' : '');
      row.setAttribute(
        'aria-label',
        'Попытка ' +
          (i + 1) +
          ': ' +
          (marks.length
            ? [...word]
                .map((letter, j) => letter.toUpperCase() + ' — ' + names[marks[j]])
                .join(', ')
            : word.toUpperCase() || 'пусто'),
      );
      [...row.children].forEach((tile, j) => {
        tile.textContent = word[j] || '';
        tile.className =
          'tile' +
          (marks[j] ? ' ' + marks[j] : word[j] ? ' filled' : '') +
          (i === active && outcome === 'playing' && j === word.length ? ' cursor' : '');
      });
      [...word].forEach((letter, j) => {
        if (marks[j] && (!keyMarks[letter] || priority[marks[j]] > priority[keyMarks[letter]])) {
          keyMarks[letter] = marks[j];
        }
      });
    });
    keys.forEach((button, letter) => {
      button.classList.remove('correct', 'present', 'absent');

      if (keyMarks[letter]) {
        button.classList.add(keyMarks[letter]);
      }

      button.disabled = outcome !== 'playing';

      if (letter.length === 1) {
        button.setAttribute(
          'aria-label',
          'Буква ' +
            letter.toUpperCase() +
            (keyMarks[letter] ? ': ' + names[keyMarks[letter]] : ''),
        );
      }
    });
    $('attempt-label').textContent =
      outcome === 'playing'
        ? `Попытка ${active + 1} из 6`
        : outcome === 'won'
          ? `Угадано за ${active} из 6`
          : '6 из 6 · партия завершена';
    $('streak-count').textContent = state.stats.streak;
    $('result').hidden = outcome === 'playing';
    $('restart').hidden = outcome !== 'playing';

    if (outcome === 'playing') {
      message(
        active ? 'Есть зацепки. Попробуйте следующее слово' : 'Начните с любого слова из пяти букв',
      );
    } else {
      message(
        outcome === 'won'
          ? `Сложилось! Это ${g.answer.toUpperCase()}.`
          : `В этот раз — ${g.answer.toUpperCase()}. Попробуем ещё?`,
      );
      $('message').classList.add('finished');
    }
  }

  function invalid(text) {
    message(text, true);
    const row = rows[state.game.guesses.length];

    row.classList.remove('shake');
    void row.offsetWidth;
    row.classList.add('shake');
  }

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function check() {
    let next;

    try {
      next = E.submit(state.game, state.game.draft, dictionary);
    } catch (error) {
      invalid(error.message);

      return;
    }

    busy = true;
    const index = state.game.guesses.length;
    const guess = state.game.draft;

    state.game = next;

    if (E.status(next) !== 'playing') {
      state.stats = E.record(state.stats, next);
    }

    save(); // Save the finished transaction before any animation can be interrupted.
    const marks = E.evaluate(next.answer, guess);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    rows[index].classList.remove('active');
    await Promise.all(
      [...rows[index].children].map(async (tile, i) => {
        if (!reduced) {
          await wait(i * 90);
        }

        tile.className = 'tile' + (reduced ? '' : ' flip');

        if (!reduced) {
          await wait(220);
        }

        tile.classList.add(marks[i]);

        if (!reduced) {
          await wait(220);
        }
      }),
    );
    busy = false;

    if (externalUpdate) {
      externalUpdate = false;
      state = readState() || state;
    }

    render();
  }

  function input(key) {
    if (busy || modal.open || E.status(state.game) !== 'playing') {
      return;
    }

    if (key === 'Enter') {
      void check();

      return;
    }

    if (key === 'Backspace') {
      state.game.draft = state.game.draft.slice(0, -1);
    } else if (/^[а-яё]$/u.test(key) && state.game.draft.length < 5) {
      state.game.draft += key;
    } else {
      return;
    }

    render();
    save();
    board.focus({ preventScroll: true });
  }

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || modal.open) {
      return;
    }

    if (event.target.closest('button, a') && (event.key === 'Enter' || event.key === ' ')) {
      return;
    }

    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

    if (key === 'Enter' || key === 'Backspace' || /^[а-яё]$/u.test(key)) {
      event.preventDefault();

      if (!event.repeat || key === 'Backspace') {
        input(key);
      }
    } else if (/^[a-z]$/i.test(key) && !busy && E.status(state.game) === 'playing') {
      message('Переключите клавиатуру на русскую раскладку', true);
    }
  });

  function open(content) {
    $('modal-content').innerHTML = content;

    if (!modal.open) {
      modal.showModal();
    }
  }

  function showHelp() {
    open(
      `<h2 id="modal-title">Всё начинается с буквы</h2><p>Угадайте русское слово из пяти букв за шесть попыток. Введите слово и нажмите Enter или «ВВОД».</p><div class="help-line"><span class="sample correct">А</span>Буква есть и стоит на своём месте.</div><div class="help-line"><span class="sample present">Б</span>Буква есть, но её место ещё нужно найти.</div><div class="help-line"><span class="sample absent">В</span>Буквы нет или все её повторения уже учтены.</div><p>Сначала учитываются точные совпадения. Каждая буква ответа даёт цвет только одной букве попытки. «Е» и «Ё» — разные буквы; «Ё» есть на экранной клавиатуре.</p><p class="modal-note">В локальном словаре ${WORDS.length} слов. Принимаются только слова из него. Ошибки ввода не тратят попытку, повторять уже проверенное слово нельзя.</p><p>Играйте сколько хотите. Статистика и текущая партия сохраняются в этом браузере. Начать новую партию после принятой попытки — значит засчитать поражение.</p>`,
    );
  }

  function showStats() {
    const s = state.stats;
    const total = s.wins + s.losses;
    const max = Math.max(1, ...s.distribution);

    open(
      `<h2 id="modal-title">Каждая попытка в счёт</h2><div class="stats-grid"><div class="stat"><strong>${total}</strong><span>сыграно</span></div><div class="stat"><strong>${s.wins}</strong><span>побед</span></div><div class="stat"><strong>${s.losses}</strong><span>поражений</span></div><div class="stat"><strong>${total ? Math.round((s.wins / total) * 100) : 0}%</strong><span>побед</span></div><div class="stat"><strong>${s.streak}</strong><span>серия сейчас</span></div><div class="stat"><strong>${s.best}</strong><span>лучшая серия</span></div></div><p class="distribution-title">ПОПЫТКИ ДО ПОБЕДЫ</p>${s.distribution.map((n, i) => `<div class="hist-row"><span>${i + 1}</span><div class="hist-track"><div class="hist-bar" style="width:${Math.max(8, (n / max) * 100)}%">${n}</div></div></div>`).join('')}<p>${total ? 'Прогресс — это тоже слово из попыток.' : 'Ваша история начнётся с первой завершённой партии.'}</p>`,
    );
  }

  function start() {
    if (busy) {
      return;
    }

    state.game = freshGame(state.game.answer);
    save();
    render();
    modal.close();
    board.focus({ preventScroll: true });
  }

  function restart() {
    if (busy) {
      return;
    }

    if (E.status(state.game) === 'playing' && state.game.guesses.length) {
      open(
        '<h2 id="modal-title">Начать с чистого листа?</h2><p>Текущая партия будет засчитана как поражение, а серия побед прервётся.</p><div class="modal-actions"><button class="primary" id="confirm-restart">Начать новую</button><button class="text-button" id="cancel-restart">Продолжить эту</button></div>',
      );

      $('confirm-restart').onclick = () => {
        state.stats = { ...state.stats, losses: state.stats.losses + 1, streak: 0 };
        start();
      };

      $('cancel-restart').onclick = () => modal.close();
    } else {
      start();
    }
  }

  $('help-button').onclick = showHelp;
  $('stats-button').onclick = showStats;
  $('result-stats').onclick = showStats;
  $('close-modal').onclick = () => modal.close();
  modal.addEventListener('click', (event) => {
    if (event.target === modal) {
      const r = modal.getBoundingClientRect();

      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      ) {
        modal.close();
      }
    }
  });
  $('restart').onclick = restart;
  $('play-again').onclick = start;
  window.addEventListener('storage', (event) => {
    if (event.key === themeKey && ['dark', 'light'].includes(event.newValue)) {
      setTheme(event.newValue);
    }

    if (event.key !== storageKey) {
      return;
    }

    if (busy) {
      externalUpdate = true;

      return;
    }

    state = readState() || initial();
    render();

    if (modal.open) {
      modal.close();
    }
  });
  render();
  save();
})();
