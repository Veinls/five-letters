/* Pure game rules. Exact matches consume letters before misplaced matches. */
(function (root) {
  'use strict';

  const normalize = (word) => String(word).trim().toLowerCase();
  const valid = (word) => /^[а-яё]{5}$/u.test(word);

  function evaluate(answer, guess) {
    if (!valid(answer) || !valid(guess)) {
      throw new Error('Ожидаются два русских слова по пять букв');
    }

    const result = Array(5).fill('absent');
    const remaining = {};

    for (let i = 0; i < 5; i++) {
      if (answer[i] === guess[i]) {
        result[i] = 'correct';
      } else {
        remaining[answer[i]] = (remaining[answer[i]] || 0) + 1;
      }
    }

    for (let i = 0; i < 5; i++) {
      if (result[i] !== 'correct' && remaining[guess[i]] > 0) {
        result[i] = 'present';
        remaining[guess[i]]--;
      }
    }

    return result;
  }

  function status(game) {
    if (game.guesses.includes(game.answer)) {
      return 'won';
    }

    return game.guesses.length >= 6 ? 'lost' : 'playing';
  }

  function submit(game, input, dictionary) {
    if (status(game) !== 'playing') {
      throw new Error('Эта партия уже завершена');
    }

    const word = normalize(input);

    if (!valid(word)) {
      throw new Error('Введите пять русских букв');
    }

    if (!dictionary.has(word)) {
      throw new Error('В локальном словаре нет этого слова');
    }

    if (game.guesses.includes(word)) {
      throw new Error('Вы уже пробовали это слово');
    }

    return { ...game, guesses: [...game.guesses, word], draft: '' };
  }

  function emptyStats() {
    return { wins: 0, losses: 0, streak: 0, best: 0, distribution: [0, 0, 0, 0, 0, 0] };
  }

  function record(stats, game) {
    const outcome = status(game);

    if (outcome === 'playing') {
      throw new Error('Партия ещё не завершена');
    }

    const next = { ...stats, distribution: [...stats.distribution] };

    if (outcome === 'won') {
      next.wins++;
      next.streak++;
      next.best = Math.max(next.best, next.streak);
      next.distribution[game.guesses.length - 1]++;
    } else {
      next.losses++;
      next.streak = 0;
    }

    return next;
  }

  function choose(words, previous, random = Math.random) {
    const pool = words.filter((word) => word !== previous);

    return pool[Math.floor(random() * pool.length)] || words[0];
  }

  const api = { normalize, valid, evaluate, status, submit, emptyStats, record, choose };

  root.WordGame = api;

  if (typeof module !== 'undefined') {
    module.exports = api;
  }
})(globalThis);
