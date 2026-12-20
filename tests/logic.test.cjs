const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../deploy/engine.js');

require('../deploy/dictionary.js');
const dict = new Set(WORDS);
const game = (answer) => ({ answer, guesses: [], draft: '' });

test('Исходный словарь сохранён; все слова уникальны и состоят из пяти русских букв', () => {
  assert.equal(dict.size, WORDS.length);
  assert(WORDS.every(E.valid));
  const original = fs
    .readFileSync(path.join(__dirname, 'fixtures/original-words.txt'), 'utf8')
    .trim()
    .split(/\s+/);

  assert(original.every((w) => dict.has(w)));
});
test('Повторения: пример из Go, точные позиции имеют приоритет', () => {
  assert.deepEqual(E.evaluate('отбор', 'около'), [
    'correct',
    'absent',
    'present',
    'absent',
    'absent',
  ]);
  assert.deepEqual(E.evaluate('ванна', 'банан'), [
    'absent',
    'correct',
    'correct',
    'present',
    'present',
  ]);
  assert.deepEqual(E.evaluate('сосна', 'насос'), [
    'present',
    'present',
    'correct',
    'present',
    'present',
  ]);
  assert.deepEqual(E.evaluate('актёр', 'актер'), [
    'correct',
    'correct',
    'correct',
    'absent',
    'correct',
  ]);
});
test('Для каждой пары слов количество цветных букв равно пересечению мультимножеств', () => {
  for (const answer of WORDS) {
    for (const guess of WORDS) {
      const marks = E.evaluate(answer, guess);

      for (const letter of new Set(guess)) {
        const count = (word) => [...word].filter((c) => c === letter).length;

        assert.equal(
          [...guess].filter((c, i) => c === letter && marks[i] !== 'absent').length,
          Math.min(count(answer), count(guess)),
        );
      }

      marks.forEach((mark, i) => assert.equal(mark === 'correct', guess[i] === answer[i]));
    }
  }
});
test('Неверные слова и повторы не расходуют попытку', () => {
  let g = game('арбуз');

  for (const word of ['мир', 'aaaaa', 'абвгд', 'арбyз', '']) {
    assert.throws(() => E.submit(g, word, dict));
  }

  assert.equal(g.guesses.length, 0);
  g = E.submit(g, ' ОЗЕРО ', dict);
  assert.deepEqual(g.guesses, ['озеро']);
  assert.throws(() => E.submit(g, 'озеро', dict));
  assert.equal(g.guesses.length, 1);
});
test('Победа, поражение на шестом ходу, запрет игры после окончания', () => {
  let g = game('арбуз');

  for (const word of ['озеро', 'город', 'ветер', 'холст', 'книга']) {
    g = E.submit(g, word, dict);
    assert.equal(E.status(g), 'playing');
  }

  const win = E.submit(g, 'арбуз', dict);
  const loss = E.submit(g, 'трава', dict);

  assert.equal(E.status(win), 'won');
  assert.equal(E.status(loss), 'lost');
  assert.throws(() => E.submit(win, 'трава', dict));
  assert.throws(() => E.submit(loss, 'арбуз', dict));
});
test('Статистика: распределение, серия побед, рекорд, сброс серии при поражении', () => {
  const won = E.submit(game('арбуз'), 'арбуз', dict);
  const loss = { answer: 'арбуз', guesses: ['озеро', 'город', 'ветер', 'холст', 'книга', 'трава'] };
  let stats = E.record(E.record(E.emptyStats(), won), won);

  assert.equal(stats.streak, 2);
  assert.equal(stats.best, 2);
  stats = E.record(stats, loss);
  assert.equal(stats.streak, 0);
  assert.equal(stats.best, 2);
  assert.equal(stats.wins, 2);
  assert.equal(stats.losses, 1);
  assert.deepEqual(stats.distribution, [2, 0, 0, 0, 0, 0]);
  assert.throws(() => E.record(stats, game('арбуз')));
});
test('Новая партия выбирает словарное слово без немедленного повтора', () => {
  for (const n of [0, 0.1, 0.5, 0.99999]) {
    const chosen = E.choose(WORDS, WORDS[0], () => n);

    assert(dict.has(chosen));
    assert.notEqual(chosen, WORDS[0]);
  }
});
