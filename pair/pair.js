// The second of two people answers here, see PairRoutes.kt on the server. Everything typed on this page goes to
// api.thirdeyewhisper.com and nowhere else, and only after the box is ticked and the button pressed.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = (LOCAL && new URLSearchParams(location.search).get('api')) || 'https://api.thirdeyewhisper.com';
const BONDS = [['partner', 'Пара', 'Partner'], ['crush', 'Симпатия', 'Crush'], ['friend', 'Дружба', 'Friend'], ['family', 'Семья', 'Family'], ['work', 'Работа', 'Work']];
const ROMANTIC = ['partner', 'crush'];
const SCALES = [['warmth', 'Тепло', 'Warmth'], ['spark', 'Искра', 'Spark'], ['talk', 'Разговор', 'Talk']];
const TONES = { flow: ['легко', 'easy'], tension: ['трение', 'friction'], meet: ['слияние', 'fusion'] };
const NOTES = {
  gone: ['Эта ссылка больше не работает', 'Ей больше 30 дней, или её отменили. Попроси прислать новую.', 'This link no longer works', 'It is older than 30 days, or it was taken back. Ask for a new one.'],
  taken: ['По этой ссылке уже ответили', 'Одна ссылка для одного человека. Попроси прислать тебе свою.', 'This link has been answered already', 'One link is for one person. Ask for a link of your own.'],
  silence: ['Сервер не отвечает', 'Проверь связь и попробуй ещё раз.', 'The server does not answer', 'Check the connection and try again.'],
  erased: ['Всё стёрто', 'На нашем сервере и в этом браузере больше нет ни твоего имени, ни даты рождения.', 'All erased', 'Your name and birth date are gone from our server and from this browser.'],
};
const WRONG = {
  name: ['Напиши имя: в нём нужны буквы.', 'Enter a name: it needs letters.'],
  date: ['Впиши дату целиком: день, месяц и год.', 'Enter the whole date: day, month and year.'],
  age: ['Сравнивать по ссылке можно с 13 лет.', 'Comparing through a link is open from the age of 13.'],
  bond: ['Выбери, кто это для тебя.', 'Choose who this is to you.'],
  yes: ['Без разрешения сравнить не получится: отметь галочку.', 'There is no comparison without your permission: tick the box.'],
  silence: ['Сервер не отвечает. Проверь связь и попробуй ещё раз.', 'The server does not answer. Check the connection and try again.'],
};

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const ru = () => root.lang === 'ru';
const t = (russian, english) => (ru() ? russian : english);
const code = (LOCAL && new URLSearchParams(location.search).get('code')) || (location.pathname.match(/^\/p\/([\w-]{10,64})\/?$/) || [])[1];

// What this browser remembers of the link: the key that opens the result again, and who this is to the reader.
const PLACE = `tew_pair_${code}`;
let mine = {};
try { mine = JSON.parse(localStorage.getItem(PLACE)) || {}; } catch (e) {}
const remember = (more) => {
  mine = { ...mine, ...more };
  try { localStorage.setItem(PLACE, JSON.stringify(mine)); } catch (e) {}
};

let look = null, note = null, wrong = null, stage = 'looking', sending = false;

async function ask(method, path = '', body = null) {
  const headers = { 'Accept-Language': root.lang };
  if (mine.key) headers['X-Pair-Key'] = mine.key;
  if (body) headers['Content-Type'] = 'application/json';
  try {
    const answer = await fetch(`${API}/api/v1/pair/${code}${path}`, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout?.(20000) });
    const said = await answer.json().catch(() => ({}));
    return answer.ok ? { ok: said } : { no: ['gone', 'taken', 'own', 'name', 'date', 'age'].includes(said.error) ? said.error : 'silence' };
  } catch (e) {
    return { no: 'silence' };
  }
}

// ---------------------------------------------------------------- dates and Moons

/** The date behind what is typed, or null while it is not one. */
function typed(text) {
  const [, d, m, y] = (text.match(/^(\d{2})\.(\d{2})\.(\d{4})$/) || []).map(Number);
  if (!y || y < 1900) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d && date < Date.now() + 864e5 ? date : null;
}
const iso = (date) => date.toISOString().slice(0, 10);
const spelled = (date) => date.toLocaleDateString(ru() ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const young = (date) => { const now = new Date(); return date > Date.UTC(now.getUTCFullYear() - 13, now.getUTCMonth(), now.getUTCDate() + 1); };

/** How far the Moon had gone from one new Moon to the next at noon of that day, 0 to 1. Good to half a day, which the eye does not see. */
const phase = (date) => ((((date.getTime() + 432e5 - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588853) % 1) + 1) % 1;

const face = new Image();
face.src = '/art/moon.webp';
function drawMoon(canvas, date) {
  const g = canvas.getContext('2d'), size = canvas.width, r = size / 2;
  g.clearRect(0, 0, size, size);
  if (face.complete && face.naturalWidth) g.drawImage(face, 0, 0, size, size);
  g.fillStyle = 'rgba(4,13,14,.93)';
  g.beginPath();
  if (!date) g.arc(r, r, r, 0, 2 * Math.PI);
  else {
    const p = phase(date), waxing = p < 0.5, edge = Math.cos(2 * Math.PI * p) * r;
    // The night side: half a circle on the side that is dark, and the edge of the light as half an ellipse.
    g.arc(r, r, r + 1, -Math.PI / 2, Math.PI / 2, waxing);
    g.ellipse(r, r, Math.abs(edge), r + 1, 0, Math.PI / 2, -Math.PI / 2, waxing === edge > 0);
  }
  if (date) g.filter = 'blur(5px)';
  g.fill();
  g.filter = 'none';
  // The blur must not reach over the rim.
  g.globalCompositeOperation = 'destination-in';
  g.beginPath(); g.arc(r, r, r - 1, 0, 2 * Math.PI); g.fillStyle = '#000'; g.fill();
  g.globalCompositeOperation = 'source-over';
  g.beginPath(); g.arc(r, r, r - 2, 0, 2 * Math.PI); g.lineWidth = 2; g.strokeStyle = 'rgba(232,197,122,.3)'; g.stroke();
}
function moons() {
  const both = look?.from && look?.answer;
  // The reader stands in front, the other person behind.
  drawMoon($('moonA'), both ? new Date(look.answer.birthDate) : typed($('date').value));
  drawMoon($('moonB'), both ? new Date(look.from.birthDate) : null);
}
face.addEventListener('load', moons);

// ---------------------------------------------------------------- what is on the page

const texts = {};
async function words() {
  const language = root.lang;
  texts[language] ??= await fetch(`/pair/words_${language}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return texts[language];
}
const part = (tag, text, className) => { const e = document.createElement(tag); e.textContent = text; if (className) e.className = className; return e; };
const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function show(next, why = null) {
  stage = next; note = why;
  document.querySelectorAll('[data-stage]').forEach((s) => { s.hidden = s.dataset.stage !== next; });
  paint();
}

function bonds() {
  document.querySelectorAll('[data-bonds]').forEach((row) => {
    row.replaceChildren(...BONDS.map(([key, russian, english]) => {
      const b = part('button', t(russian, english));
      b.type = 'button';
      b.setAttribute('aria-pressed', mine.bond === key);
      b.addEventListener('click', () => {
        remember({ bond: key });
        if (wrong === 'bond') wrong = null;
        paint();
        // The row is made anew, and the keyboard stays where it was.
        row.querySelector('[aria-pressed=true]')?.focus();
      });
      return b;
    }));
  });
}

async function result() {
  const { from, answer, seen } = look;
  $('names').textContent = t(`${answer.name} и ${from.name}`, `${answer.name} and ${from.name}`);
  const romantic = ROMANTIC.includes(mine.bond);
  $('scales').replaceChildren(...SCALES.map(([key, russian, english]) => {
    const row = document.createElement('div'), much = Math.round(seen[key] * 100);
    const name = key === 'spark' && !romantic ? t('Темп', 'Pace') : t(russian, english);
    const bar = document.createElement('i');
    bar.style.setProperty('--much', `${much}%`);
    row.append(part('b', name), part('span', `${much}`), bar);
    return row;
  }));
  $('same').textContent = t('Сравнение по двум датам рождения. У вас обоих одни и те же цифры. Это для размышления и развлечения.', 'A comparison of two birth dates. Both of you see the same numbers. It is for reflection and entertainment.');
  $('app').href = `thirdeyewhisper://app/pair/${code}?key=${encodeURIComponent(mine.key)}&as=${mine.bond || 'friend'}`;

  const pack = await words();
  if (!pack || stage !== 'result') return;
  const sun = (one, other) => [one, other].filter(Boolean).map((s) => pack.signs[s]).join(t(' или ', ' or '));
  $('suns').textContent = `${sun(seen.answerSun, seen.answerSunOr)} · ${sun(seen.fromSun, seen.fromSunOr)}`;
  const cards = seen.contacts.map(({ first, second, tone }) => {
    const text = pack.synastry[`${first}-${second}-${tone}`];
    if (!text) return null;
    const card = document.createElement('article');
    card.dataset.tone = tone;
    const points = part('div', '', 'points');
    points.append(part('span', `${upper(pack.bodies[first])} · ${upper(pack.bodies[second])}`), part('em', t(...TONES[tone])));
    card.append(points, part('h2', (!romantic && text.kinTitle) || text.title), ...(romantic ? text.love : text.kin).map((line) => part('p', line)));
    return card;
  }).filter(Boolean);
  $('contacts').replaceChildren(...(cards.length ? cards : [part('p', t(
    'Тесных контактов между вашими натальными картами нет. Это не хорошо и не плохо: не на что опереться и не обо что споткнуться.',
    'There are no close contacts between your charts. Neither good nor bad: nothing to lean on and nothing to trip over.'))]));
}

function paint() {
  document.querySelectorAll('[data-from]').forEach((e) => { e.textContent = look?.name || ''; });
  bonds();
  moons();
  $('have').href = `thirdeyewhisper://app/pair/${code}`;
  $('date').placeholder = t('ДД.ММ.ГГГГ', 'DD.MM.YYYY');
  const date = typed($('date').value);
  $('spelled').textContent = date ? spelled(date) : '';
  $('wrong').textContent = wrong ? t(...WRONG[wrong]) : '';
  $('name').setAttribute('aria-invalid', wrong === 'name');
  $('date').setAttribute('aria-invalid', wrong === 'date' || wrong === 'age');
  if (note) {
    const [title, why, titleEn, whyEn] = NOTES[note];
    $('noteTitle').textContent = t(title, titleEn);
    $('noteWhy').textContent = t(why, whyEn);
    $('again').hidden = note !== 'silence';
    $('home').hidden = note === 'silence';
  }
  if (stage === 'result') result();
}

async function open() {
  if (!code) return show('note', 'gone');
  show('looking');
  const { ok, no } = await ask('GET');
  if (no) return show('note', no === 'gone' ? 'gone' : 'silence');
  look = ok;
  show(ok.seen ? 'result' : ok.answered ? 'note' : 'form', ok.answered && !ok.seen ? 'taken' : null);
}

// ---------------------------------------------------------------- what the reader does

$('name').addEventListener('input', () => { if (wrong === 'name') { wrong = null; paint(); } });
$('date').addEventListener('input', (event) => {
  const field = event.target;
  // The dots come by themselves. Not while something is being deleted, or a dot could never be passed.
  if (!event.inputType?.startsWith('delete')) {
    const digits = field.value.replace(/\D/g, '').slice(0, 8);
    field.value = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter((p, i) => p || digits.length === [0, 2, 4][i] && i).join('.');
  }
  if (wrong === 'date' || wrong === 'age') wrong = null;
  paint();
});
$('yes').addEventListener('change', () => { if (wrong === 'yes') { wrong = null; paint(); } });

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sending) return;
  const name = $('name').value.trim(), date = typed($('date').value);
  wrong = !/[\p{L}\p{N}]/u.test(name) ? 'name' : !date ? 'date' : young(date) ? 'age' : !mine.bond ? 'bond' : !$('yes').checked ? 'yes' : null;
  paint();
  if (wrong) { ({ name: $('name'), date: $('date'), age: $('date'), yes: $('yes') })[wrong]?.focus(); return; }
  sending = true; $('send').disabled = true;
  const { ok, no } = await ask('POST', '/answer', { name, birthDate: iso(date) });
  sending = false; $('send').disabled = false;
  if (ok) {
    remember({ key: ok.key });
    look = ok;
    show('result');
    scrollTo({ top: 0 });
  } else if (no === 'gone' || no === 'taken') show('note', no);
  else { wrong = WRONG[no] ? no : 'silence'; paint(); }
});

$('again').addEventListener('click', open);
$('erase').addEventListener('click', async () => {
  if (!confirm(t('Стереть сравнение с сервера? Открыть его здесь снова не получится.', 'Erase the comparison from the server? It cannot be opened here again.'))) return;
  $('erase').disabled = true;
  const { no } = await ask('DELETE');
  $('erase').disabled = false;
  $('notErased').textContent = no ? t(...WRONG.silence) : '';
  if (no) return;
  try { localStorage.removeItem(PLACE); } catch (e) {}
  mine = {}; look = null; $('form').reset();
  show('note', 'erased');
  scrollTo({ top: 0 });
});
addEventListener('language', paint);
open();
