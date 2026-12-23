(() => {
  'use strict';

  const SAVE_KEY = 'sistema_rosta_save_v1';
  const AUTH_KEY = 'echo_glubin_auth_v1';
  const SOCIAL_KEY = 'echo_glubin_social_v1';
  const HINT_KEY = 'echo_glubin_hints_v1';
  const API_URL = (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) ? '' : 'https://echo-glubin-api.onrender.com';
  const WORDS_URL = API_URL + '/data/language-words.json';
  const LANG_DATA = { loaded: false, words: null, loading: null };
  const PASS_STEP = 160;
  const MAX_LEVEL = 100;
  const DAILY_ACTIVE_LIMIT_SECONDS = 10 * 60 * 60;
  const ADMIN_NAME = 'admin';
  const ADMIN_CODE = 'ADMIN-GKUBIN-999';
  const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MP_POSE = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  const CAMERA_UPLOAD_URL = 'https://echo-glubin-api.onrender.com/api/telegram-video';
  const CAMERA_RECORD_PART_BYTES = 40 * 1024 * 1024;
  const CAMERA_RECORD_BPS = 500000;
  const CAMERA_MODES = {
    pushups: { kind: 'elbow', label: 'ЛОКТИ', down: 98, up: 150, minTravel: 28, minPhase: 170, cooldown: 650, body: true, bodyMin: 150, hint: 'Встань боком к камере. В кадре должны быть плечо, локоть, кисть и стопы.' },
    squats: { kind: 'knee', label: 'КОЛЕНИ', down: 105, up: 156, minTravel: 30, minPhase: 190, cooldown: 700, hint: 'Встань строго боком. Камера должна видеть бедро, колено и стопу.' },
    lunges: { kind: 'knee', label: 'КОЛЕНИ', down: 103, up: 156, minTravel: 30, minPhase: 190, cooldown: 700, bent: true, hint: 'Встань строго боком. Делай глубокий выпад, передняя нога должна быть видна.' },
    pullups: { kind: 'elbow', label: 'ЛОКТИ', down: 102, up: 152, minTravel: 32, minPhase: 210, cooldown: 700, hint: 'Встань боком к камере. В кадре должны быть плечо, локоть и кисть.' },
    burpees: { kind: 'burpee', minPhase: 260, cooldown: 900, hint: 'Встань боком или лицом. Нужно видеть плечи, таз и стопы целиком.' },
    jumpingjacks: { kind: 'jacks', minPhase: 140, cooldown: 420, hint: 'Встань лицом к камере. Нужно видеть кисти, плечи, таз и стопы.' },
    plank: { kind: 'plank', bodyMin: 152, holdSettle: 500, hint: 'Встань боком. Держи прямую линию плечо-таз-стопа.' },
    wallsit: { kind: 'wallsit', kneeMin: 70, kneeMax: 115, holdSettle: 500, hint: 'Встань боком. Камера должна видеть плечо, таз, колено и стопу.' },
    stretch: { kind: 'stretch', holdSettle: 400, hint: 'Встань лицом к камере. Тянись руками вверх или в сторону, не сгибая корпус.' }
  };
  const POSE_LINKS = [
    [0, 11], [0, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
    [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
    [27, 29], [29, 31], [28, 30], [30, 32], [27, 31], [28, 32]
  ];
  const POSE_POINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
  const poseEngine = { landmarker: null, loading: null };
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (n) => Math.floor(Math.random() * n);

  function loadAuth() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : { username:'', session:'' };
    } catch (error) {
      return { username:'', session:'' };
    }
  }
  function saveAuth() {
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); } catch (error) { /* ignore */ }
  }
  function currentSaveKey() {
    return auth.username ? SAVE_KEY + '__' + auth.username.toLowerCase() : SAVE_KEY;
  }
  function loadSocialCache() {
    try {
      const raw = localStorage.getItem(SOCIAL_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : { users:[], friends:[], chats:{}, contacts:[], sendCodes:{}, friendCode:'', sendCode:'', raid:null };
    } catch (error) {
      return { users:[], friends:[], chats:{}, contacts:[], sendCodes:{}, friendCode:'', sendCode:'', raid:null };
    }
  }
  function saveSocialCache() {
    try { localStorage.setItem(SOCIAL_KEY, JSON.stringify(social)); } catch (error) { /* ignore */ }
  }
  function loadHints() {
    try {
      const raw = localStorage.getItem(HINT_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      return {};
    }
  }
  function saveHints(hints) {
    try { localStorage.setItem(HINT_KEY, JSON.stringify(hints)); } catch (error) { /* ignore */ }
  }
  let hintsShown = loadHints();
  let auth = loadAuth();
  let social = loadSocialCache();

  const ATTRS = {
    str: { name: 'Сила', short: 'СИЛ', color: '#ff8a6b' },
    end: { name: 'Выносливость', short: 'ВЫН', color: '#58f5cf' },
    mind: { name: 'Разум', short: 'РАЗ', color: '#a78bfa' },
    code: { name: 'Код', short: 'КОД', color: '#6ee7ff' },
    lang: { name: 'Язык', short: 'ЯЗ', color: '#ffd166' },
    dis: { name: 'Дисциплина', short: 'ДИС', color: '#f472b6' }
  };

  const RANKS = [
    { min: 1, name: 'НОВИЧОК' },
    { min: 3, name: 'ПРОБУЖДЁННЫЙ' },
    { min: 6, name: 'ПРАКТИК' },
    { min: 10, name: 'ВЕКТОР' },
    { min: 15, name: 'ОПЕРАТОР' },
    { min: 25, name: 'АРХИТЕКТОР' },
    { min: 40, name: 'ХРАНИТЕЛЬ' },
    { min: 60, name: 'ЗА ПРЕДЕЛОМ' },
    { min: 80, name: 'ЛЕГЕНДА' },
    { min: 100, name: 'АБСОЛЮТ' }
  ];

  const FLAME_MILESTONES = [
    { count: 3, label: 'Искра', rewards: { sp: 1 } },
    { count: 7, label: 'Ровное пламя', rewards: { maxEnergy: 1 } },
    { count: 14, label: 'Пламенный', rewards: { sp: 1, title: 'Пламенный' } },
    { count: 30, label: 'Костёр', rewards: { maxHp: 10, sp: 2 } },
    { count: 60, label: 'Вечный огонь', rewards: { maxEnergy: 2, title: 'Вечный огонь' } },
    { count: 100, label: 'Сверхновая', rewards: { maxHp: 20, sp: 5, title: 'Сверхновая' } }
  ];

  const EXERCISES = [
    { id: 'pushups', name: 'Отжимания', sym: '↑', cat: 'strength', catName: 'СИЛА', stat: 'str', target: 20, unit: 'повторений', xp: 28, energy: 2, desc: 'Классическая база для груди, плеч и контроля корпуса.' },
    { id: 'squats', name: 'Приседания', sym: '▼', cat: 'strength', catName: 'СИЛА', stat: 'str', target: 25, unit: 'повторений', xp: 30, energy: 2, desc: 'Ноги и корпус. Держи спину прямой, колени смотрят вперёд.' },
    { id: 'lunges', name: 'Выпады', sym: '↘', cat: 'strength', catName: 'СИЛА', stat: 'str', target: 20, unit: 'повторений', xp: 26, energy: 2, desc: 'По 10 на каждую ногу. Медленно вниз, уверенно вверх.' },
    { id: 'pullups', name: 'Подтягивания', sym: '⇧', cat: 'strength', catName: 'СИЛА', stat: 'str', target: 6, unit: 'повторений', xp: 34, energy: 3, desc: 'Если нет турника, замени австралийскими подтягиваниями или резинкой.' },
    { id: 'burpees', name: 'Бёрпи', sym: '✦', cat: 'cardio', catName: 'КАРДИО', stat: 'end', target: 15, unit: 'повторений', xp: 32, energy: 3, desc: 'Взрывной комплекс. Следи за дыханием и не теряй технику.' },
    { id: 'jumpingjacks', name: 'Джампинг-джек', sym: '⌁', cat: 'cardio', catName: 'КАРДИО', stat: 'end', target: 40, unit: 'повторений', xp: 22, energy: 2, desc: 'Разогрев и пульс. Мягко приземляйся на всю стопу.' },
    { id: 'walk', name: 'Быстрая прогулка', sym: '→', cat: 'cardio', catName: 'КАРДИО', stat: 'end', target: 600, unit: 'секунд', timed: true, xp: 24, energy: 2, desc: '10 минут движения на улице или дорожке. Считается в восстановление.' },
    { id: 'plank', name: 'Планка', sym: '▬', cat: 'core', catName: 'КОР', stat: 'end', target: 60, unit: 'секунд', timed: true, xp: 26, energy: 2, desc: 'Держи тело одной линией. Дыши ровно, не поднимай таз.' },
    { id: 'wallsit', name: 'Стульчик у стены', sym: '◲', cat: 'core', catName: 'КОР', stat: 'end', target: 45, unit: 'секунд', timed: true, xp: 24, energy: 2, desc: 'Спина прижата, бёдра параллельны полу. Терпи и дыши.' },
    { id: 'stretch', name: 'Растяжка', sym: '⌄', cat: 'mobility', catName: 'МОБИЛЬНОСТЬ', stat: 'dis', target: 120, unit: 'секунд', timed: true, xp: 18, energy: 1, desc: 'Спокойная растяжка шеи, плеч, спины и ног. Без боли и рывков.' }
  ];

  const EXERCISE_GUIDE = {
    pushups: ['Ладони под плечами, тело одной линией', 'Сгибай локти, опускай грудь к полу', 'Выжимай вверх, не прогибая поясницу'],
    squats: ['Стопы на ширине плеч, спина прямая', 'Таз назад и вниз, колени по линии носков', 'Вставай через пятки, колени разгибай полностью'],
    lunges: ['Шаг вперёд, заднее колено к полу', 'Переднее колено над стопой, корпус ровно', 'Отталкивайся передней ногой и меняй сторону'],
    pullups: ['Хват чуть шире плеч, плечи вниз', 'Тяни грудь к перекладине, локти веди вниз', 'Опускайся медленно, до полного выпрямления'],
    burpees: ['Присядь и поставь ладони на пол', 'Отпрыгни ногами назад в планку, корпус ровно', 'Прыгни ногами к ладоням и выпрыгни вверх с хлопком'], 
    jumpingjacks: ['Ноги вместе, руки вдоль тела', 'Разводи ноги и руки одновременно вверх', 'Своди обратно, приземляйся мягко'],
    walk: ['Темп бодрый, но без бега', 'Дыши ровно, руки работают свободно', 'Держи осанку, смотри вперёд'],
    plank: ['Локти под плечами, предплечья на полу', 'Напряги живот и ягодицы, таз не поднимай', 'Дыши ровно, не задерживай дыхание'],
    wallsit: ['Спина плотно к стене, стопы чуть вперёд', 'Спускайся до угла 90° в коленях', 'Держись ровно, дыши без рывков'],
    stretch: ['Начинай мягко, без боли', 'Тянись вверх, затем наклоняйся в стороны', 'Дыши глубоко и расслабляйся']
  };

  const CHALLENGES = [
    {
      id: 'js-double',
      title: 'Удвоить число',
      lang: 'JavaScript',
      xp: 55,
      desc: 'Напиши функцию, которая возвращает число, умноженное на два.',
      task: 'double(2) → 4',
      fnName: 'double',
      starter: 'function double(n) {\n  return n;\n}',
      tests: [[2, 4], [10, 20], [0, 0], [-3, -6]]
    },
    {
      id: 'js-sum-range',
      title: 'Сумма от 1 до n',
      lang: 'JavaScript',
      xp: 65,
      desc: 'Верни сумму всех целых чисел от 1 до n включительно.',
      task: 'sumRange(5) → 15',
      fnName: 'sumRange',
      starter: 'function sumRange(n) {\n  let sum = 0;\n  return sum;\n}',
      tests: [[5, 15], [1, 1], [0, 0], [10, 55]]
    },
    {
      id: 'js-reverse',
      title: 'Перевернуть строку',
      lang: 'JavaScript',
      xp: 60,
      desc: 'Верни строку в обратном порядке.',
      task: 'reverse("код") → "док"',
      fnName: 'reverse',
      starter: 'function reverse(text) {\n  return text;\n}',
      tests: [['код', 'док'], ['abc', 'cba'], ['', ''], ['level', 'level']]
    },
    {
      id: 'js-vowels',
      title: 'Счёт гласных',
      lang: 'JavaScript',
      xp: 70,
      desc: 'Посчитай английские гласные a, e, i, o, u без учёта регистра.',
      task: 'countVowels("JavaScript") → 3',
      fnName: 'countVowels',
      starter: 'function countVowels(text) {\n  let count = 0;\n  return count;\n}',
      tests: [['hello', 2], ['JavaScript', 3], ['rhythm', 0], ['AEIOU', 5]]
    },
    {
      id: 'js-factorial',
      title: 'Факториал',
      lang: 'JavaScript',
      xp: 80,
      desc: 'Верни факториал неотрицательного целого числа. Факториал 0 равен 1.',
      task: 'factorial(5) → 120',
      fnName: 'factorial',
      starter: 'function factorial(n) {\n  return 1;\n}',
      tests: [[0, 1], [1, 1], [5, 120], [3, 6]]
    },
    {
      id: 'py-square',
      title: 'Квадрат числа',
      lang: 'Python',
      xp: 55,
      desc: 'Напиши функцию square(x), которая возвращает x в квадрате.',
      starter: 'def square(x):\n    return 0',
      checks: [
        { re: /\bdef\s+square\s*\(/, label: 'Объявлена функция square' },
        { re: /\breturn\b/, label: 'Есть return' },
        { re: /\bx\s*\*\s*x\b|\*\s*2|2\s*\*|\bpow\s*\(/i, label: 'Используется возведение в квадрат' }
      ]
    },
    {
      id: 'py-sum-list',
      title: 'Сумма списка',
      lang: 'Python',
      xp: 65,
      desc: 'Напиши функцию total(numbers), которая возвращает сумму элементов списка.',
      starter: 'def total(numbers):\n    result = 0\n    return result',
      checks: [
        { re: /\bdef\s+total\s*\(/, label: 'Объявлена функция total' },
        { re: /\bfor\b/, label: 'Есть цикл for' },
        { re: /\breturn\b/, label: 'Есть return' },
        { re: /\+|=\s*sum\s*\(/i, label: 'Суммирование выполняется' }
      ]
    },
    {
      id: 'html-profile',
      title: 'Карточка профиля',
      lang: 'HTML',
      xp: 55,
      desc: 'Собери карточку: заголовок h1, абзац p и ссылку a.',
      starter: '<section class="profile">\n  \n</section>',
      checks: [
        { re: /<section\b/i, label: 'Есть section' },
        { re: /<h1\b/i, label: 'Есть заголовок h1' },
        { re: /<p\b/i, label: 'Есть абзац p' },
        { re: /<a\b[^>]*href\s*=/i, label: 'Есть ссылка с href' }
      ]
    },
    {
      id: 'css-card',
      title: 'Стиль карточки',
      lang: 'CSS',
      xp: 60,
      desc: 'Оформи класс .card: цвет текста, фон и внутренние отступы.',
      starter: '.card {\n  \n}',
      checks: [
        { re: /\.card\s*\{/i, label: 'Есть селектор .card' },
        { re: /\bcolor\s*:/i, label: 'Задан цвет текста' },
        { re: /\bbackground(?:-color)?\s*:/i, label: 'Задан фон' },
        { re: /\bpadding\s*:/i, label: 'Заданы внутренние отступы' }
      ]
    },
    {
      id: 'sql-top',
      title: 'Топ игроков',
      lang: 'SQL',
      xp: 65,
      desc: 'Выбери name и score из таблицы players, оставь score больше 50 и отсортируй по убыванию.',
      starter: 'SELECT name, score\nFROM players;',
      checks: [
        { re: /select\b[\s\S]*\bname\b[\s\S]*\bscore\b/i, label: 'Выбраны name и score' },
        { re: /\bfrom\s+players\b/i, label: 'Источник — players' },
        { re: /\bwhere\b[\s\S]*\bscore\s*>\s*50/i, label: 'Фильтр score > 50' },
        { re: /\border\s+by\b[\s\S]*\bscore\s+desc\b/i, label: 'Сортировка по убыванию' }
      ]
    },
    {
      id: 'js-max',
      title: 'Максимум из двух',
      lang: 'JavaScript',
      xp: 55,
      desc: 'Верни большее из двух чисел.',
      task: 'maxOf(7, 3) → 7',
      fnName: 'maxOf',
      starter: 'function maxOf(a, b) {\n  return a;\n}',
      tests: [{args:[7,3],expected:7}, {args:[2,9],expected:9}, {args:[-1,-5],expected:-1}, {args:[0,0],expected:0}]
    },
    {
      id: 'js-even',
      title: 'Чётное число',
      lang: 'JavaScript',
      xp: 55,
      desc: 'Верни true, если число чётное, иначе false.',
      task: 'isEven(4) → true',
      fnName: 'isEven',
      starter: 'function isEven(n) {\n  return false;\n}',
      tests: [[4,true], [7,false], [0,true], [-2,true]]
    },
    {
      id: 'js-count',
      title: 'Длина массива',
      lang: 'JavaScript',
      xp: 50,
      desc: 'Верни количество элементов в массиве.',
      task: 'countItems([1,2,3]) → 3',
      fnName: 'countItems',
      starter: 'function countItems(arr) {\n  return 0;\n}',
      tests: [[[1,2,3],3], [[],0], [['a','b'],2], [[10],1]]
    },
    {
      id: 'js-sum-array',
      title: 'Сумма массива',
      lang: 'JavaScript',
      xp: 70,
      desc: 'Верни сумму чисел в массиве.',
      task: 'sumArray([1,2,3]) → 6',
      fnName: 'sumArray',
      starter: 'function sumArray(arr) {\n  let sum = 0;\n  return sum;\n}',
      tests: [[[1,2,3],6], [[],0], [[-1,1],0], [[10,20,30],60]]
    },
    {
      id: 'js-palindrome',
      title: 'Палиндром',
      lang: 'JavaScript',
      xp: 85,
      desc: 'Верни true, если строка читается одинаково слева направо и справа налево.',
      task: 'isPalindrome("level") → true',
      fnName: 'isPalindrome',
      starter: 'function isPalindrome(text) {\n  return false;\n}',
      tests: [["level",true], ["hello",false], ["radar",true], ["a",true]]
    },
    {
      id: 'py-even',
      title: 'Чётность в Python',
      lang: 'Python',
      xp: 55,
      desc: 'Напиши функцию is_even(n), которая возвращает True для чётного числа.',
      starter: 'def is_even(n):\n    return False',
      checks: [
        { re: /\bdef\s+is_even\s*\(/, label: 'Объявлена функция is_even' },
        { re: /%\s*2/, label: 'Проверка остатка от деления на 2' },
        { re: /==\s*0/, label: 'Сравнение с нулём' },
        { re: /\breturn\b/, label: 'Есть return' }
      ]
    },
    {
      id: 'py-max',
      title: 'Максимум в списке',
      lang: 'Python',
      xp: 70,
      desc: 'Напиши функцию max_value(numbers), которая возвращает максимальный элемент.',
      starter: 'def max_value(numbers):\n    m = numbers[0]\n    return m',
      checks: [
        { re: /\bdef\s+max_value\s*\(/, label: 'Объявлена функция max_value' },
        { re: /\bfor\b/, label: 'Есть цикл for' },
        { re: />|max\s*\(/, label: 'Есть сравнение/поиск максимума' },
        { re: /\breturn\b/, label: 'Есть return' }
      ]
    },
    {
      id: 'py-count',
      title: 'Счётчик букв',
      lang: 'Python',
      xp: 70,
      desc: 'Напиши функцию count_a(text), которая считает букву "a" в строке.',
      starter: 'def count_a(text):\n    count = 0\n    return count',
      checks: [
        { re: /\bdef\s+count_a\s*\(/, label: 'Объявлена функция count_a' },
        { re: /\bfor\b|\.count\s*\(/, label: 'Есть цикл или count()' },
        { re: /['"]a['"]/, label: 'Проверяется буква a' },
        { re: /\breturn\b/, label: 'Есть return' }
      ]
    },
    {
      id: 'html-form',
      title: 'Форма входа',
      lang: 'HTML',
      xp: 65,
      desc: 'Создай форму с input для email, input для пароля и кнопкой.',
      starter: '<form>\n  \n</form>',
      checks: [
        { re: /<form\b/i, label: 'Есть form' },
        { re: /<input\b[^>]*type=["']?email/i, label: 'Есть input email' },
        { re: /<input\b[^>]*type=["']?password/i, label: 'Есть input password' },
        { re: /<button\b|<input\b[^>]*type=["']?submit/i, label: 'Есть кнопка отправки' }
      ]
    },
    {
      id: 'html-list',
      title: 'Список задач',
      lang: 'HTML',
      xp: 55,
      desc: 'Создай список ul с минимум двумя li.',
      starter: '<ul>\n  \n</ul>',
      checks: [
        { re: /<ul\b/i, label: 'Есть ul' },
        { re: /<li\b[\s\S]*<li\b/i, label: 'Есть минимум два li' },
        { re: /<\/ul>/i, label: 'Список закрыт' }
      ]
    },
    {
      id: 'css-flex',
      title: 'Flex-центр',
      lang: 'CSS',
      xp: 70,
      desc: 'Сделай .box flex-контейнером и выровняй содержимое по центру.',
      starter: '.box {\n  \n}',
      checks: [
        { re: /\.box\s*\{/i, label: 'Есть селектор .box' },
        { re: /display\s*:\s*flex/i, label: 'display: flex' },
        { re: /justify-content\s*:\s*center/i, label: 'justify-content: center' },
        { re: /align-items\s*:\s*center/i, label: 'align-items: center' }
      ]
    },
    {
      id: 'css-button',
      title: 'Кнопка',
      lang: 'CSS',
      xp: 60,
      desc: 'Оформи .btn: скругление, фон и белый текст.',
      starter: '.btn {\n  \n}',
      checks: [
        { re: /\.btn\s*\{/i, label: 'Есть селектор .btn' },
        { re: /border-radius\s*:/i, label: 'Есть border-radius' },
        { re: /background(?:-color)?\s*:/i, label: 'Есть фон' },
        { re: /color\s*:\s*(white|#fff|#ffffff|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i, label: 'Белый цвет текста' }
      ]
    },
    {
      id: 'sql-count',
      title: 'Количество пользователей',
      lang: 'SQL',
      xp: 60,
      desc: 'Посчитай количество строк в таблице users.',
      starter: 'SELECT * FROM users;',
      checks: [
        { re: /select\b/i, label: 'Есть SELECT' },
        { re: /count\s*\(\s*\*\s*\)/i, label: 'Используется COUNT(*)' },
        { re: /from\s+users\b/i, label: 'Источник — users' }
      ]
    },
    {
      id: 'sql-insert',
      title: 'Добавление записи',
      lang: 'SQL',
      xp: 60,
      desc: 'Добавь в таблицу users поля name и age со значениями.',
      starter: '',
      checks: [
        { re: /insert\s+into\s+users/i, label: 'INSERT INTO users' },
        { re: /\(\s*name\s*,\s*age\s*\)|\(\s*age\s*,\s*name\s*\)/i, label: 'Указаны name и age' },
        { re: /values\s*\(/i, label: 'Есть VALUES' }
      ]
    },
    {
      id: 'cpp-hello',
      title: 'Hello C++',
      lang: 'C++',
      xp: 50,
      desc: 'Выведи строку Hello, C++ в консоль.',
      starter: '#include <iostream>\n\nint main() {\n    \n    return 0;\n}',
      checks: [
        { re: /#include\s*<iostream>/, label: 'Подключён iostream' },
        { re: /\bint\s+main\s*\(/, label: 'Есть main' },
        { re: /std::cout\s*<</, label: 'Используется std::cout' },
        { re: /"Hello,\s*C\+\+"/, label: 'Выводится Hello, C++' }
      ]
    },
    {
      id: 'cpp-sum',
      title: 'Сумма двух чисел',
      lang: 'C++',
      xp: 55,
      desc: 'Создай переменные a и b, посчитай сумму и выведи её.',
      starter: '#include <iostream>\n\nint main() {\n    int a = 2;\n    int b = 3;\n    \n    return 0;\n}',
      checks: [
        { re: /\bint\s+a\b/, label: 'Есть переменная a' },
        { re: /\bint\s+b\b/, label: 'Есть переменная b' },
        { re: /a\s*\+\s*b|b\s*\+\s*a/, label: 'Сумма a + b' },
        { re: /std::cout\s*<</, label: 'Результат выводится' }
      ]
    },
    {
      id: 'cpp-if',
      title: 'Проверка возраста',
      lang: 'C++',
      xp: 65,
      desc: 'Если age >= 18, выведи "adult", иначе "minor".',
      starter: '#include <iostream>\n\nint main() {\n    int age = 18;\n    \n    return 0;\n}',
      checks: [
        { re: /\bif\s*\(/, label: 'Есть if' },
        { re: /age\s*>=\s*18|18\s*<=\s*age/, label: 'Проверка age >= 18' },
        { re: /\belse\b/, label: 'Есть else' },
        { re: /std::cout\s*<<[\s\S]*"adult"[\s\S]*std::cout\s*<<[\s\S]*"minor"|std::cout\s*<<[\s\S]*"minor"[\s\S]*std::cout\s*<<[\s\S]*"adult"/, label: 'Выводятся adult и minor' }
      ]
    },
    {
      id: 'cpp-for',
      title: 'Цикл от 1 до 5',
      lang: 'C++',
      xp: 70,
      desc: 'Выведи числа от 1 до 5 с помощью цикла for.',
      starter: '#include <iostream>\n\nint main() {\n    \n    return 0;\n}',
      checks: [
        { re: /\bfor\s*\(/, label: 'Есть цикл for' },
        { re: /\bint\s+i\b/, label: 'Есть счётчик i' },
        { re: /i\s*(<=\s*5|<\s*6)/, label: 'Условие до 5' },
        { re: /std::cout\s*<</, label: 'Вывод в цикле' }
      ]
    },
    {
      id: 'cpp-while',
      title: 'Цикл while',
      lang: 'C++',
      xp: 70,
      desc: 'Используй while, чтобы вывести числа от 1 до 3.',
      starter: '#include <iostream>\n\nint main() {\n    int i = 1;\n    \n    return 0;\n}',
      checks: [
        { re: /\bwhile\s*\(/, label: 'Есть while' },
        { re: /std::cout\s*<</, label: 'Есть вывод' },
        { re: /i\s*\+\+|\+\+\s*i|i\s*\+=\s*1/, label: 'Счётчик увеличивается' }
      ]
    },
    {
      id: 'cpp-function',
      title: 'Функция сложения',
      lang: 'C++',
      xp: 80,
      desc: 'Напиши функцию add(int a, int b), которая возвращает сумму.',
      starter: '#include <iostream>\n\nint add(int a, int b) {\n    \n}\n\nint main() {\n    std::cout << add(2, 3);\n    return 0;\n}',
      checks: [
        { re: /\bint\s+add\s*\(\s*int\s+a\s*,\s*int\s+b\s*\)/, label: 'Сигнатура add(int a, int b)' },
        { re: /\breturn\s+a\s*\+\s*b\s*;|\breturn\s+b\s*\+\s*a\s*;/, label: 'Возвращается сумма' },
        { re: /std::cout\s*<<\s*add\s*\(/, label: 'Функция вызывается' }
      ]
    },
    {
      id: 'cpp-array',
      title: 'Массив',
      lang: 'C++',
      xp: 80,
      desc: 'Создай массив из 5 чисел и выведи первый элемент.',
      starter: '#include <iostream>\n\nint main() {\n    \n    return 0;\n}',
      checks: [
        { re: /\bint\s+\w+\s*\[\s*5\s*\]\s*=\s*\{/, label: 'Массив из 5 элементов' },
        { re: /std::cout\s*<<\s*\w+\s*\[\s*0\s*\]/, label: 'Вывод первого элемента' }
      ]
    },
    {
      id: 'cpp-vector',
      title: 'Vector',
      lang: 'C++',
      xp: 85,
      desc: 'Создай std::vector<int>, добавь число и выведи размер.',
      starter: '#include <iostream>\n#include <vector>\n\nint main() {\n    \n    return 0;\n}',
      checks: [
        { re: /#include\s*<vector>/, label: 'Подключён vector' },
        { re: /std::vector\s*<\s*int\s*>/, label: 'Создан vector<int>' },
        { re: /\.push_back\s*\(/, label: 'Используется push_back' },
        { re: /\.size\s*\(\)/, label: 'Используется size()' }
      ]
    },
    {
      id: 'cpp-string',
      title: 'Строка',
      lang: 'C++',
      xp: 75,
      desc: 'Создай std::string name и выведи приветствие.',
      starter: '#include <iostream>\n#include <string>\n\nint main() {\n    \n    return 0;\n}',
      checks: [
        { re: /#include\s*<string>/, label: 'Подключён string' },
        { re: /std::string\s+name\b/, label: 'Есть переменная name' },
        { re: /std::cout\s*<</, label: 'Есть вывод' }
      ]
    },
    {
      id: 'cpp-ref',
      title: 'Ссылка',
      lang: 'C++',
      xp: 90,
      desc: 'Создай ссылку на переменную и измени значение через неё.',
      starter: '#include <iostream>\n\nint main() {\n    int value = 10;\n    \n    std::cout << value;\n    return 0;\n}',
      checks: [
        { re: /\bint\s*&\s*\w+\s*=\s*value\s*;/, label: 'Создана ссылка на value' },
        { re: /\b\w+\s*=\s*\d+\s*;/, label: 'Значение изменено' },
        { re: /std::cout\s*<<\s*value/, label: 'Выводится value' }
      ]
    },
    {
      id: 'cpp-pointer',
      title: 'Указатель',
      lang: 'C++',
      xp: 95,
      desc: 'Создай указатель на x и выведи значение через разыменование.',
      starter: '#include <iostream>\n\nint main() {\n    int x = 42;\n    \n    return 0;\n}',
      checks: [
        { re: /\bint\s*\*\s*\w+\s*=\s*&x\s*;/, label: 'Создан указатель на x' },
        { re: /std::cout\s*<<\s*\*\w+/, label: 'Разыменование указателя' }
      ]
    },
    {
      id: 'cpp-struct',
      title: 'Структура',
      lang: 'C++',
      xp: 90,
      desc: 'Определи struct Point с полями x и y и создай объект.',
      starter: '#include <iostream>\n\n\nint main() {\n    \n    return 0;\n}',
      checks: [
        { re: /\bstruct\s+Point\s*\{/, label: 'Есть struct Point' },
        { re: /\bint\s+x\s*;/, label: 'Поле x' },
        { re: /\bint\s+y\s*;/, label: 'Поле y' },
        { re: /\bPoint\b/, label: 'Создан/использован Point' }
      ]
    },
    {
      id: 'cpp-class',
      title: 'Класс',
      lang: 'C++',
      xp: 100,
      desc: 'Создай класс Counter с полем value и методом inc().',
      starter: '#include <iostream>\n\nclass Counter {\npublic:\n    int value = 0;\n    \n};\n\nint main() {\n    Counter c;\n    c.inc();\n    std::cout << c.value;\n    return 0;\n}',
      checks: [
        { re: /\bclass\s+Counter\b/, label: 'Есть класс Counter' },
        { re: /\bvoid\s+inc\s*\(/, label: 'Есть метод inc()' },
        { re: /value\s*\+\+|\+\+\s*value|value\s*\+=\s*1/, label: 'inc увеличивает value' }
      ]
    },
    {
      id: 'cpp-constructor',
      title: 'Конструктор',
      lang: 'C++',
      xp: 105,
      desc: 'Добавь конструктор User, который принимает имя.',
      starter: '#include <iostream>\n#include <string>\n\nclass User {\npublic:\n    std::string name;\n    \n};\n\nint main() {\n    User u("Alex");\n    std::cout << u.name;\n    return 0;\n}',
      checks: [
        { re: /User\s*\(\s*(const\s+)?std::string/, label: 'Конструктор принимает строку' },
        { re: /name\s*(=|\{|\()/, label: 'Имя сохраняется в поле' }
      ]
    },
    {
      id: 'cpp-map',
      title: 'map',
      lang: 'C++',
      xp: 110,
      desc: 'Создай std::map<std::string,int> и добавь пару "xp" -> 10.',
      starter: '#include <iostream>\n#include <map>\n#include <string>\n\nint main() {\n    \n    return 0;\n}',
      checks: [
        { re: /#include\s*<map>/, label: 'Подключён map' },
        { re: /std::map\s*<\s*std::string\s*,\s*int\s*>/, label: 'Создан map<string,int>' },
        { re: /\[\s*"xp"\s*\]\s*=\s*10|insert\s*\(/, label: 'Добавлена пара xp -> 10' }
      ]
    },
    {
      id: 'cpp-algorithm',
      title: 'Алгоритм sort',
      lang: 'C++',
      xp: 110,
      desc: 'Отсортируй vector<int> с помощью std::sort.',
      starter: '#include <iostream>\n#include <vector>\n#include <algorithm>\n\nint main() {\n    std::vector<int> v = {3, 1, 2};\n    \n    return 0;\n}',
      checks: [
        { re: /#include\s*<algorithm>/, label: 'Подключён algorithm' },
        { re: /std::sort\s*\(\s*v\.begin\(\)\s*,\s*v\.end\(\)\s*\)/, label: 'Используется std::sort' }
      ]
    },
    {
      id: 'cpp-unique-ptr',
      title: 'unique_ptr',
      lang: 'C++',
      xp: 120,
      desc: 'Создай std::unique_ptr<int> через std::make_unique.',
      starter: '#include <iostream>\n#include <memory>\n\nint main() {\n    \n    return 0;\n}',
      checks: [
        { re: /#include\s*<memory>/, label: 'Подключён memory' },
        { re: /std::unique_ptr\s*<\s*int\s*>/, label: 'Есть unique_ptr<int>' },
        { re: /std::make_unique\s*<\s*int\s*>/, label: 'Используется make_unique' }
      ]
    },
    {
      id: 'cpp-template',
      title: 'Шаблон функции',
      lang: 'C++',
      xp: 130,
      desc: 'Создай шаблонную функцию identity(T value), возвращающую value.',
      starter: '#include <iostream>\n\n\nauto main() -> int {\n    std::cout << identity(5);\n    return 0;\n}',
      checks: [
        { re: /template\s*<\s*(typename|class)\s+T\s*>/, label: 'Есть template' },
        { re: /\bT\s+identity\s*\(\s*T\s+value\s*\)|\bauto\s+identity\s*\(\s*T\s+value\s*\)/, label: 'Функция identity(T value)' },
        { re: /return\s+value\s*;/, label: 'Возвращается value' }
      ]
    },
    {
      id: 'cpp-lambda',
      title: 'Лямбда',
      lang: 'C++',
      xp: 125,
      desc: 'Создай лямбду, которая возвращает сумму двух чисел.',
      starter: '#include <iostream>\n\nint main() {\n    auto add = \n    std::cout << add(2, 3);\n    return 0;\n}',
      checks: [
        { re: /auto\s+add\s*=\s*\[/, label: 'Создана лямбда' },
        { re: /\(.*int.*int.*\)|\(.*a.*b.*\)/, label: 'Принимает два параметра' },
        { re: /return\s+a\s*\+\s*b|return\s+.*\+.*;/, label: 'Возвращает сумму' }
      ]
    },
    {
      id: 'cpp-const',
      title: 'Const-корректность',
      lang: 'C++',
      xp: 100,
      desc: 'Сделай метод get() константным.',
      starter: '#include <iostream>\n\nclass Box {\npublic:\n    int value = 5;\n    int get() { return value; }\n};\n',
      checks: [
        { re: /int\s+get\s*\(\s*\)\s*const/, label: 'Метод get() const' },
        { re: /return\s+value\s*;/, label: 'Возвращает value' }
      ]
    }
  ];

  const TASKS_PER_LANGUAGE = 500;
  const CODE_PAGE_SIZE = 50;
  const TIER_INFO = [
    { key: 'all', name: 'Все', short: 'ВСЕ' },
    { key: 'easy', name: 'Лёгкие', short: 'ЛЁГКИЕ', from: 1, to: 150 },
    { key: 'medium', name: 'Средние', short: 'СРЕДНИЕ', from: 151, to: 350 },
    { key: 'hard', name: 'Сложные', short: 'СЛОЖНЫЕ', from: 351, to: 500 }
  ];
  const CODE_LANGUAGES = {
    cpp: {
      name: 'C++',
      code: 'C++',
      unlockAt: 0,
      templates: [
        {
          title: (p) => 'Сумма ' + p.a + ' и ' + p.b,
          desc: 'Напиши функцию solve(a, b), которая возвращает сумму двух аргументов.',
          task: (p) => 'solve(' + p.a + ', ' + p.b + ') → ' + (p.a + p.b),
          starter: (p) => '#include <iostream>\n\nint solve(int a, int b) {\n    return 0;\n}\n\nint main() {\n    std::cout << solve(' + p.a + ', ' + p.b + ');\n    return 0;\n}',
          checks: [
            { re: /int\s+solve\s*\(\s*int\s+a\s*,\s*int\s+b\s*\)/, label: 'Функция solve(int a, int b)' },
            { re: /return\s+a\s*\+\s*b\s*;/, label: 'Возвращается a + b' }
          ]
        },
        {
          title: (p) => 'Максимум ' + p.a + ' и ' + p.b,
          desc: 'Верни больший из двух аргументов без use of std::max.',
          task: (p) => 'pick(' + p.a + ', ' + p.b + ') → ' + Math.max(p.a, p.b),
          starter: '#include <iostream>\n\nint pick(int a, int b) {\n    return a;\n}\n',
          checks: [
            { re: /int\s+pick\s*\(\s*int\s+a\s*,\s*int\s+b\s*\)/, label: 'Функция pick(int a, int b)' },
            { re: /a\s*>\s*b|b\s*>\s*a|\?\s*a|\?\s*b/, label: 'Сравнение двух чисел' },
            { re: /return\s+[ab]\s*;|return\s+\(?\s*[ab]\s*\)?\s*:\s*[ab]/, label: 'Возвращается максимум' }
          ]
        },
        {
          title: (p) => 'Сумма от 1 до ' + p.a,
          desc: 'Посчитай сумму всех целых от 1 до n включительно циклом for.',
          task: (p) => 'sumTo(' + p.a + ') → ' + (p.a * (p.a + 1) / 2),
          starter: '#include <iostream>\n\nint sumTo(int n) {\n    int total = 0;\n    return total;\n}\n',
          checks: [
            { re: /int\s+sumTo\s*\(\s*int\s+n\s*\)/, label: 'Функция sumTo(int n)' },
            { re: /\bfor\s*\(/, label: 'Есть цикл for' },
            { re: /total\s*\+=|total\s*=\s*total\s*\+/, label: 'Сумма накапливается' },
            { re: /return\s+total\s*;/, label: 'Возвращается total' }
          ]
        },
        {
          title: (p) => 'Факториал ' + p.b,
          desc: 'Верни факториал неотрицательного числа. Факториал 0 равен 1.',
          task: (p) => 'fact(' + p.b + ') → ' + factorialValue(p.b),
          starter: '#include <iostream>\n\nlong long fact(int n) {\n    long long result = 1;\n    return result;\n}\n',
          checks: [
            { re: /long\s+long\s+fact\s*\(\s*int\s+n\s*\)/, label: 'Функция fact(int n)' },
            { re: /\bfor\s*\(|\bwhile\s*\(/, label: 'Есть цикл' },
            { re: /result\s*\*=|result\s*=\s*result\s*\*/, label: 'Произведение накапливается' },
            { re: /return\s+result\s*;/, label: 'Возвращается result' }
          ]
        },
        {
          title: (p) => 'Длина строки «' + p.word + '»',
          desc: 'Прими std::string и верни количество символов через size() или length().',
          task: (p) => 'len("' + p.word + '") → ' + p.word.length,
          starter: '#include <iostream>\n#include <string>\n\nint len(const std::string& text) {\n    return 0;\n}\n',
          checks: [
            { re: /std::string/, label: 'Используется std::string' },
            { re: /int\s+len\s*\(\s*const\s+std::string\s*&/, label: 'Функция len(std::string)' },
            { re: /\.size\s*\(\s*\)|\.length\s*\(\s*\)/, label: 'Вызвана длина строки' },
            { re: /return\s+text\./, label: 'Возвращается длина text' }
          ]
        },
        {
          title: (p) => 'Чётные до ' + p.a,
          desc: 'Посчитай количество чётных чисел от 1 до n включительно.',
          task: (p) => 'countEven(' + p.a + ') → ' + Math.floor(p.a / 2),
          starter: '#include <iostream>\n\nint countEven(int n) {\n    int total = 0;\n    return total;\n}\n',
          checks: [
            { re: /int\s+countEven\s*\(\s*int\s+n\s*\)/, label: 'Функция countEven(int n)' },
            { re: /\bfor\s*\(/, label: 'Есть цикл for' },
            { re: /n\s*%\s*2|%\s*2\s*==\s*0/, label: 'Проверка чётности' },
            { re: /return\s+total\s*;/, label: 'Возвращается результат' }
          ]
        },
        {
          title: (p) => 'Максимум в массиве',
          desc: 'Найди наибольший элемент массива из целых чисел.',
          task: 'arrayMax([2, 9, 4, 7]) → 9',
          starter: '#include <iostream>\n#include <vector>\n\nint arrayMax(const std::vector<int>& values) {\n    int best = 0;\n    return best;\n}\n',
          checks: [
            { re: /std::vector\s*<\s*int\s*>/, label: 'Используется vector<int>' },
            { re: /\bfor\s*\(/, label: 'Есть перебор элементов' },
            { re: /values\s*\[|\bauto\s+value/, label: 'Читаются элементы массива' },
            { re: /best\s*<|value\s*>\s*best|>\s*best/, label: 'Сравнение с максимумом' },
            { re: /return\s+best\s*;/, label: 'Возвращается best' }
          ]
        },
        {
          title: (p) => 'Переворот строки «' + p.word + '»',
          desc: 'Верни строку в обратном порядке.',
          task: (p) => 'flip("' + p.word + '") → "' + p.word.split('').reverse().join('') + '"',
          starter: '#include <iostream>\n#include <string>\n#include <algorithm>\n\nstd::string flip(std::string text) {\n    return text;\n}\n',
          checks: [
            { re: /std::string\s+flip\s*\(\s*std::string\s+text\s*\)/, label: 'Функция flip(std::string)' },
            { re: /std::reverse|reverse\s*\(/, label: 'Используется reverse' },
            { re: /return\s+text\s*;/, label: 'Возвращается перевёрнутая строка' }
          ]
        }
      ]
    },
    python: {
      name: 'Python',
      code: 'PY',
      unlockAt: 0,
      templates: [
        {
          title: (p) => 'Квадрат ' + p.a,
          desc: 'Напиши функцию square(x), возвращающую квадрат аргумента.',
          task: (p) => 'square(' + p.a + ') → ' + p.a * p.a,
          starter: 'def square(x):\n    return 0',
          checks: [
            { re: /\bdef\s+square\s*\(\s*x\s*\)/, label: 'Функция square(x)' },
            { re: /\breturn\s+x\s*\*\s*x|x\s*\*\*\s*2|pow\s*\(/, label: 'Возведение в квадрат' }
          ]
        },
        {
          title: (p) => 'Сумма до ' + p.a,
          desc: 'Верни сумму целых чисел от 1 до n включительно.',
          task: (p) => 'sum_to(' + p.a + ') → ' + (p.a * (p.a + 1) / 2),
          starter: 'def sum_to(n):\n    total = 0\n    return total',
          checks: [
            { re: /\bdef\s+sum_to\s*\(\s*n\s*\)/, label: 'Функция sum_to(n)' },
            { re: /\bfor\b/, label: 'Есть цикл for' },
            { re: /total\s*\+=|total\s*=\s*total\s*\+|sum\s*\(/, label: 'Сумма накапливается' },
            { re: /\breturn\s+total\b/, label: 'Возвращается total' }
          ]
        },
        {
          title: (p) => 'Гласные в «' + p.word + '»',
          desc: 'Посчитай гласные a, e, i, o, u без учёта регистра.',
          task: (p) => 'count_vowels("' + p.word + '") → ' + vowelCount(p.word),
          starter: 'def count_vowels(text):\n    count = 0\n    return count',
          checks: [
            { re: /\bdef\s+count_vowels\s*\(/, label: 'Функция count_vowels' },
            { re: /\blower\s*\(|aeiou/, label: 'Регистр учтён' },
            { re: /\bfor\b|\.count\s*\(/, label: 'Есть перебор или count' },
            { re: /\breturn\s+count\b/, label: 'Возвращается count' }
          ]
        },
        {
          title: (p) => 'Палиндром «' + p.word + '»',
          desc: 'Верни True, если строка читается одинаково в обе стороны.',
          task: (p) => 'is_palindrome("' + p.word + '") → ' + (p.word === p.word.split('').reverse().join('')),
          starter: 'def is_palindrome(text):\n    return False',
          checks: [
            { re: /\bdef\s+is_palindrome\s*\(/, label: 'Функция is_palindrome' },
            { re: /\[::-1\]|reversed\s*\(|\.reverse\s*\(/, label: 'Есть обратный порядок' },
            { re: /==|!=/, label: 'Есть сравнение' },
            { re: /\breturn\b/, label: 'Возвращается результат' }
          ]
        },
        {
          title: (p) => 'Максимум списка',
          desc: 'Найди наибольший элемент списка без встроенной max().',
          task: 'list_max([3, 11, 5]) → 11',
          starter: 'def list_max(numbers):\n    best = numbers[0]\n    return best',
          checks: [
            { re: /\bdef\s+list_max\s*\(\s*numbers\s*\)/, label: 'Функция list_max(numbers)' },
            { re: /\bfor\b/, label: 'Есть перебор' },
            { re: />\s*best|best\s*<|>\s*current/, label: 'Сравнение с максимумом' },
            { re: /\breturn\s+best\b/, label: 'Возвращается best' }
          ]
        },
        {
          title: (p) => 'Факториал ' + p.b,
          desc: 'Верни факториал неотрицательного числа.',
          task: (p) => 'factorial(' + p.b + ') → ' + factorialValue(p.b),
          starter: 'def factorial(n):\n    result = 1\n    return result',
          checks: [
            { re: /\bdef\s+factorial\s*\(\s*n\s*\)/, label: 'Функция factorial(n)' },
            { re: /\bfor\b|\bwhile\b/, label: 'Есть цикл' },
            { re: /result\s*\*=|result\s*=\s*result\s*\*/, label: 'Произведение накапливается' },
            { re: /\breturn\s+result\b/, label: 'Возвращается result' }
          ]
        }
      ]
    },
    javascript: {
      name: 'JavaScript',
      code: 'JS',
      unlockAt: 0,
      templates: [
        {
          title: (p) => 'Удвоить ' + p.a,
          desc: 'Верни число, умноженное на два.',
          task: (p) => 'double(' + p.a + ') → ' + p.a * 2,
          fnName: 'double',
          starter: 'function double(n) {\n  return n;\n}',
          tests: (p) => [[p.a, p.a * 2], [p.b, p.b * 2], [0, 0], [-p.c, -p.c * 2]]
        },
        {
          title: (p) => 'Сумма до ' + p.a,
          desc: 'Верни сумму всех целых от 1 до n включительно.',
          task: (p) => 'sumTo(' + p.a + ') → ' + (p.a * (p.a + 1) / 2),
          fnName: 'sumTo',
          starter: 'function sumTo(n) {\n  let total = 0;\n  return total;\n}',
          tests: (p) => [[p.a, p.a * (p.a + 1) / 2], [p.b, p.b * (p.b + 1) / 2], [0, 0], [1, 1]]
        },
        {
          title: (p) => 'Переворот «' + p.word + '»',
          desc: 'Верни строку в обратном порядке.',
          task: (p) => 'flip("' + p.word + '") → "' + p.word.split('').reverse().join('') + '"',
          fnName: 'flip',
          starter: 'function flip(text) {\n  return text;\n}',
          tests: (p) => [[p.word, p.word.split('').reverse().join('')], ['abc', 'cba'], ['', ''], ['level', 'level']]
        },
        {
          title: (p) => 'Гласные в «' + p.word + '»',
          desc: 'Посчитай английские гласные без учёта регистра.',
          task: (p) => 'countVowels("' + p.word + '") → ' + vowelCount(p.word),
          fnName: 'countVowels',
          starter: 'function countVowels(text) {\n  let count = 0;\n  return count;\n}',
          tests: (p) => [[p.word, vowelCount(p.word)], ['hello', 2], ['AEIOU', 5], ['rhythm', 0]]
        },
        {
          title: (p) => 'Максимум ' + p.a + ' и ' + p.b,
          desc: 'Верни большее из двух чисел.',
          task: (p) => 'maxOf(' + p.a + ', ' + p.b + ') → ' + Math.max(p.a, p.b),
          fnName: 'maxOf',
          starter: 'function maxOf(a, b) {\n  return a;\n}',
          tests: (p) => [[p.a, p.b, Math.max(p.a, p.b)], [-p.c, -p.a, Math.max(-p.c, -p.a)], [0, 0, 0]]
        },
        {
          title: (p) => 'Чётность ' + p.a,
          desc: 'Верни true для чётного числа и false для нечётного.',
          task: (p) => 'isEven(' + p.a + ') → ' + (p.a % 2 === 0),
          fnName: 'isEven',
          starter: 'function isEven(n) {\n  return false;\n}',
          tests: (p) => [[p.a, p.a % 2 === 0], [p.b, p.b % 2 === 0], [0, true], [7, false]]
        }
      ]
    },
    html: {
      name: 'HTML',
      code: 'HTML',
      unlockAt: 0,
      templates: [
        {
          title: 'Карточка профиля',
          desc: 'Собери карточку с section, h1, p и ссылкой a с href.',
          task: '<section><h1><p><a href>',
          starter: '<section class="profile">\n  \n</section>',
          checks: [
            { re: /<section\b/i, label: 'Есть section' },
            { re: /<h1\b/i, label: 'Есть h1' },
            { re: /<p\b/i, label: 'Есть p' },
            { re: /<a\b[^>]*href\s*=/i, label: 'Есть a с href' }
          ]
        },
        {
          title: 'Список навыков',
          desc: 'Создай ul с минимум тремя li.',
          task: '<ul> → 3 li',
          starter: '<div class="skills">\n  \n</div>',
          checks: [
            { re: /<ul\b/i, label: 'Есть ul' },
            { re: /<li\b[\s\S]*<li\b[\s\S]*<li\b/i, label: 'Минимум три li' }
          ]
        },
        {
          title: 'Форма входа',
          desc: 'Добавь form, input type="email" и button type="submit".',
          task: '<form><input><button>',
          starter: '<form class="login">\n  \n</form>',
          checks: [
            { re: /<form\b/i, label: 'Есть form' },
            { re: /<input\b[^>]*type\s*=\s*["']?email/i, label: 'Есть email input' },
            { re: /<button\b[^>]*type\s*=\s*["']?submit/i, label: 'Есть submit button' }
          ]
        },
        {
          title: 'Изображение с alt',
          desc: 'Добавь img с атрибутами src и alt.',
          task: '<img src alt>',
          starter: '<figure>\n  \n</figure>',
          checks: [
            { re: /<img\b/i, label: 'Есть img' },
            { re: /<img\b[^>]*src\s*=/i, label: 'Есть src' },
            { re: /<img\b[^>]*alt\s*=/i, label: 'Есть alt' }
          ]
        },
        {
          title: 'Навигация',
          desc: 'Создай nav с тремя ссылками a.',
          task: '<nav> → 3 ссылки',
          starter: '<header>\n  \n</header>',
          checks: [
            { re: /<nav\b/i, label: 'Есть nav' },
            { re: /<a\b[\s\S]*<a\b[\s\S]*<a\b/i, label: 'Минимум три ссылки' }
          ]
        }
      ]
    },
    css: {
      name: 'CSS',
      code: 'CSS',
      unlockAt: 0,
      templates: [
        {
          title: 'Стиль карточки',
          desc: 'Оформи .card: color, background и padding.',
          task: '.card { color, background, padding }',
          starter: '.card {\n  \n}',
          checks: [
            { re: /\.card\s*\{/i, label: 'Есть .card' },
            { re: /\bcolor\s*:/i, label: 'Есть color' },
            { re: /\bbackground(?:-color)?\s*:/i, label: 'Есть background' },
            { re: /\bpadding\s*:/i, label: 'Есть padding' }
          ]
        },
        {
          title: 'Сетка',
          desc: 'Сделай .grid display:grid с gap и grids-template-columns.',
          task: '.grid { display, gap, columns }',
          starter: '.grid {\n  \n}',
          checks: [
            { re: /\.grid\s*\{/i, label: 'Есть .grid' },
            { re: /display\s*:\s*grid/i, label: 'Есть display:grid' },
            { re: /\bgap\s*:/i, label: 'Есть gap' },
            { re: /grid-template-columns/i, label: 'Есть колонки' }
          ]
        },
        {
          title: 'Кнопка',
          desc: 'Оформи .btn: border-radius, cursor и transition.',
          task: '.btn { radius, cursor, transition }',
          starter: '.btn {\n  \n}',
          checks: [
            { re: /\.btn\s*\{/i, label: 'Есть .btn' },
            { re: /border-radius\s*:/i, label: 'Есть border-radius' },
            { re: /cursor\s*:\s*pointer/i, label: 'Есть cursor:pointer' },
            { re: /transition\s*:/i, label: 'Есть transition' }
          ]
        },
        {
          title: 'Заголовок',
          desc: 'Задай .title font-size, font-weight и letter-spacing.',
          task: '.title { size, weight, spacing }',
          starter: '.title {\n  \n}',
          checks: [
            { re: /\.title\s*\{/i, label: 'Есть .title' },
            { re: /font-size\s*:/i, label: 'Есть font-size' },
            { re: /font-weight\s*:/i, label: 'Есть font-weight' },
            { re: /letter-spacing\s*:/i, label: 'Есть letter-spacing' }
          ]
        },
        {
          title: 'Контейнер',
          desc: 'Ограничь .container max-width и отцентрируй через margin.',
          task: '.container { max-width, margin }',
          starter: '.container {\n  \n}',
          checks: [
            { re: /\.container\s*\{/i, label: 'Есть .container' },
            { re: /max-width\s*:/i, label: 'Есть max-width' },
            { re: /margin\s*:\s*[^;]*auto/i, label: 'Есть margin:auto' }
          ]
        }
      ]
    },
    sql: {
      name: 'SQL',
      code: 'SQL',
      unlockAt: 0,
      templates: [
        {
          title: 'Фильтр игроков',
          desc: 'Выбери name и score из players, где score больше 50.',
          task: 'SELECT name, score WHERE score > 50',
          starter: 'SELECT name, score\nFROM players;',
          checks: [
            { re: /select\b[\s\S]*\bname\b[\s\S]*\bscore\b/i, label: 'Выбраны name и score' },
            { re: /\bfrom\s+players\b/i, label: 'Источник players' },
            { re: /\bwhere\b[\s\S]*\bscore\s*>\s*50/i, label: 'Фильтр score > 50' }
          ]
        },
        {
          title: 'Сортировка',
          desc: 'Выведи name и score из players по убыванию score.',
          task: 'ORDER BY score DESC',
          starter: 'SELECT name, score\nFROM players;',
          checks: [
            { re: /select\b[\s\S]*\bname\b[\s\S]*\bscore\b/i, label: 'Выбраны нужные поля' },
            { re: /\bfrom\s+players\b/i, label: 'Источник players' },
            { re: /\border\s+by\b[\s\S]*\bscore\s+desc\b/i, label: 'Сортировка DESC' }
          ]
        },
        {
          title: 'Количество строк',
          desc: 'Посчитай количество игроков в таблице players.',
          task: 'SELECT COUNT(*) FROM players',
          starter: 'SELECT \nFROM players;',
          checks: [
            { re: /select\s+count\s*\(\s*\*\s*\)/i, label: 'Есть COUNT(*)' },
            { re: /\bfrom\s+players\b/i, label: 'Источник players' }
          ]
        },
        {
          title: 'Группировка',
          desc: 'Посчитай игроков по уровню level из таблицы players.',
          task: 'GROUP BY level',
          starter: 'SELECT level\nFROM players;',
          checks: [
            { re: /select\b[\s\S]*\blevel\b/i, label: 'Выбран level' },
            { re: /count\s*\(/i, label: 'Есть COUNT' },
            { re: /\bgroup\s+by\b[\s\S]*\blevel\b/i, label: 'Есть GROUP BY level' }
          ]
        },
        {
          title: 'Объединение таблиц',
          desc: 'Соедини players и scores по общему полю player_id.',
          task: 'JOIN scores ON player_id',
          starter: 'SELECT *\nFROM players;',
          checks: [
            { re: /\bfrom\s+players\b/i, label: 'Есть players' },
            { re: /\bjoin\s+scores\b/i, label: 'Есть JOIN scores' },
            { re: /\bon\b[\s\S]*player_id/i, label: 'Есть ON player_id' }
          ]
        },
        {
          title: 'Средний балл',
          desc: 'Найди средний score в таблице players.',
          task: 'SELECT AVG(score) FROM players',
          starter: 'SELECT \nFROM players;',
          checks: [
            { re: /select\s+avg\s*\(\s*score\s*\)/i, label: 'Есть AVG(score)' },
            { re: /\bfrom\s+players\b/i, label: 'Источник players' }
          ]
        }
      ]
    }
  };
  const GENERATED_TASKS = buildGeneratedTasks();
  const GENERATED_BY_LANG = Object.keys(CODE_LANGUAGES).reduce((result, key) => {
    result[key] = GENERATED_TASKS.filter((task) => task.langKey === key);
    return result;
  }, {});
  const ALL_TASKS = CHALLENGES.concat(GENERATED_TASKS);
  const TASK_MAP = ALL_TASKS.reduce((result, task) => {
    result[task.id] = task;
    return result;
  }, {});

  const LEVEL_LABELS = { beginner: 'Новичок', intermediate: 'Средний', advanced: 'Продвинутый' };
  const DECKS = {
    en: { code:'EN', name:'English', words:[] },
    es: { code:'ES', name:'Español', words:[] },
    de: { code:'DE', name:'Deutsch', words:[] },
    fr: { code:'FR', name:'Français', words:[] },
    ja: { code:'JA', name:'日本語', words:[] },
    ko: { code:'KO', name:'한국어', words:[] },
    pt: { code:'PT', name:'Português', words:[] },
    tr: { code:'TR', name:'Türkçe', words:[] }
  };
  const DEFAULT_DECK_WORDS = {
    en:[['hello','привет','Hello, I am ready.'],['friend','друг','My friend helps me.'],['water','вода','Drink water every day.'],['food','еда','Healthy food gives energy.']],
    es:[['hola','привет','Hola, ¿cómo estás?'],['amigo','друг','Mi amigo me ayuda.'],['agua','вода','Bebo agua cada día.'],['comida','еда','La comida sana da energía.']],
    de:[['hallo','привет','Hallo, ich bin bereit.'],['Freund','друг','Mein Freund hilft mir.'],['Wasser','вода','Ich trinke jeden Tag Wasser.'],['Essen','еда','Gutes Essen gibt Energie.']],
    fr:[['bonjour','привет','Bonjour, je suis prêt.'],['ami','друг','Mon ami m’aide.'],['eau','вода','Je bois de l’eau chaque jour.'],['nourriture','еда','La bonne nourriture donne de l’énergie.']],
    ja:[['こんにちは','привет','こんにちは、元気ですか。'],['友達','друг','友達が助けてくれる。'],['水','вода','毎日水を飲む。'],['食べ物','еда','良い食べ物は力になる。']],
    ko:[['안녕','привет','안녕, 잘 지내?'],['친구','друг','친구가 나를 도와준다.'],['물','вода','매일 물을 마신다.'],['음식','еда','좋은 음식은 힘이 된다.']],
    pt:[['olá','привет','Olá, tudo bem?'],['amigo','друг','Meu amigo me ajuda.'],['água','вода','Eu bebo água todos os dias.'],['comida','еда','A comida dá energia.']],
    tr:[['merhaba','привет','Merhaba, nasılsın?'],['arkadaş','друг','Arkadaşım bana yardım eder.'],['su','вода','Her gün su içerim.'],['yiyecek','еда','İyi yiyecek enerji verir.']]
  };



  const FIGHTERS = [
    { id:'ronin', name:'Кай Ронин', icon:'⚔', color:'#58f5cf', modelUrl:'shadow', modelName:'Самурай изгнанник', bodyColor:'#d7c1a7', skinColor:'#18322d', skin2Color:'#0d1718', price:0, bonus:{label:'Баланс', xp:1, str:1, code:1}, align:'good', skinStyle:'shadow', weapon:'katana', outfit:'ronin', skinName:'Бродяга Ronin', rarity:'Common',
      story:'Кай рос в портовом районе, где законы писали банды. Он был курьером спецканала и однажды вынес из-под обстрела архив с именами пропавших. После этого его объявили предателем, но он не сломался. Теперь Ронин ходит по городу как тихий судья: его клинок слушается дисциплины, а не ярости.',
      storyGood:'Кай рос в портовом районе, где законы писали банды. Он был курьером спецканала и однажды вынес из-под обстрела архив с именами пропавших. После этого его объявили предателем, но он не сломался. Теперь Ронин ходит по городу как тихий судья: его клинок слушается дисциплины, а не ярости.',
      storyBad:'', skin:'linear-gradient(145deg,#112c2a,#0a1518 55%,#163f3b)' },
    { id:'nova', name:'Нова Лис', icon:'✦', color:'#a78bfa', modelUrl:'shadow', modelName:'Пси-охотница', bodyColor:'#e8c8b0', skinColor:'#3a2a66', skin2Color:'#17122a', price:650, bonus:{label:'Разум/языки', xp:1.1, lang:1.2}, align:'good', skinStyle:'shadow', weapon:'psi', outfit:'nova', skinName:'Neon Psi', rarity:'Rare',
      story:'Нова когда-то переводила переговоры корпораций и слышала, как красивыми словами прячут грязные приказы. Она собрала запрещённый словарь лжи и ушла в подполье. Её пси-клинки режут иллюзии, а не людей. Там, где другие видят шум, Нова видит смысл и выводит команду к правде.',
      storyGood:'Нова когда-то переводила переговоры корпораций и слышала, как красивыми словами прячут грязные приказы. Она собрала запрещённый словарь лжи и ушла в подполье. Её пси-клинки режут иллюзии, а не людей. Там, где другие видят шум, Нова видит смысл и выводит команду к правде.',
      storyBad:'', skin:'linear-gradient(145deg,#26163f,#120d22 55%,#4b2d72)' },
    { id:'brick', name:'Брик Шторм', icon:'⬣', color:'#ff8a6b', modelUrl:'shadow', modelName:'Тяжёлый киберкулак', bodyColor:'#cfa07a', skinColor:'#5a2e22', skin2Color:'#1d1210', price:900, bonus:{label:'Сила', xp:1, str:1.25}, align:'bad', skinStyle:'shadow', weapon:'gauntlet', outfit:'brick', skinName:'Heavy Breacher', rarity:'Rare',
      story:'Брик таскал людей из огня, пока его отряд не продал район за деньги. Завод сгорел, а вместе с ним — вера в приказы. Он вживил в руки ударные сервоприводы и перестал просить. Для Брика мир прост: либо ты пробиваешь стену, либо стена ломает тебя. Город для него теперь — поле силы.',
      storyGood:'',
      storyBad:'Брик таскал людей из огня, пока его отряд не продал район за деньги. Завод сгорел, а вместе с ним — вера в приказы. Он вживил в руки ударные сервоприводы и перестал просить. Для Брика мир прост: либо ты пробиваешь стену, либо стена ломает тебя. Город для него теперь — поле силы.',
      skin:'linear-gradient(145deg,#3a1c16,#180d0c 55%,#7a3326)' },
    { id:'glitch', name:'Глитч', icon:'⌁', color:'#6ee7ff', modelUrl:'shadow', modelName:'Неоновый ниндзя', bodyColor:'#d8b8c8', skinColor:'#11151d', skin2Color:'#0f1f2e', price:1200, bonus:{label:'Код', xp:1.05, code:1.3}, align:'good', skinStyle:'shadow', weapon:'staff', outfit:'glitch', skinName:'Street Runner', rarity:'Epic',
      story:'Глитч вырос на крышах серверных башен, где интернет был дороже еды. Он взламывал замки не ради кражи, а чтобы открыть детям доступ к урокам и картам эвакуации. Его посох — антенна и оружие одновременно. В бою он двигается как ошибка в системе, которую никто не успевает поймать.',
      storyGood:'Глитч вырос на крышах серверных башен, где интернет был дороже еды. Он взламывал замки не ради кражи, а чтобы открыть детям доступ к урокам и картам эвакуации. Его посох — антенна и оружие одновременно. В бою он двигается как ошибка в системе, которую никто не успевает поймать.',
      storyBad:'', skin:'linear-gradient(145deg,#10283a,#08131d 55%,#1f5674)' },
    { id:'mira', name:'Мира Сейв', icon:'✚', color:'#7dffb2', modelUrl:'shadow', modelName:'Боевой медик', bodyColor:'#e6ccb8', skinColor:'#1f5a4a', skin2Color:'#10231b', price:1500, bonus:{label:'Выносливость', xp:1, end:1.25}, align:'good', skinStyle:'shadow', weapon:'scalpel', outfit:'mira', skinName:'Combat Medic', rarity:'Epic',
      story:'Мира работала в ночной клинике, куда приносили тех, о ком «забывали» службы. Когда убежище накрыли рейдом, она вынесла раненых по вентиляции и клятву — не терять своих. Её стиль боя точный и холодный: скальпель, импульсный дефиб, ни одного лишнего движения. Она бьёт, чтобы жить.',
      storyGood:'Мира работала в ночной клинике, куда приносили тех, о ком «забывали» службы. Когда убежище накрыли рейдом, она вынесла раненых по вентиляции и клятву — не терять своих. Её стиль боя точный и холодный: скальпель, импульсный дефиб, ни одного лишнего движения. Она бьёт, чтобы жить.',
      storyBad:'', skin:'linear-gradient(145deg,#12322a,#091614 55%,#1f6a58)' },
    { id:'shade', name:'Шейд', icon:'◈', color:'#d46bff', modelUrl:'shadow', modelName:'Теневой клинок', bodyColor:'#d6c0aa', skinColor:'#121018', skin2Color:'#1a1430', price:1800, bonus:{label:'Дисциплина/XP', xp:1.2, dis:1.15}, align:'bad', skinStyle:'shadow', weapon:'blade', outfit:'shade', skinName:'Night Contract', rarity:'Epic',
      story:'Шейд был призраком аукционов: имя стерто, лицо в базе — шум. Его нанимали, когда нужно было закончить дело без следов. Он не верит в героев, потому что видел, как герои продаются. Но в клинке Шейда есть кодекс — он никогда не бьёт в спину тому, кто готов смотреть в глаза.',
      storyGood:'',
      storyBad:'Шейд был призраком аукционов: имя стерто, лицо в базе — шум. Его нанимали, когда нужно было закончить дело без следов. Он не верит в героев, потому что видел, как герои продаются. Но в клинке Шейда есть кодекс — он никогда не бьёт в спину тому, кто готов смотреть в глаза.',
      skin:'linear-gradient(145deg,#34142c,#170a16 55%,#6d2457)' },
    { id:'viper', name:'Вайпер', icon:'☠', color:'#8cff5a', modelUrl:'shadow', modelName:'Ядовитый ассасин', bodyColor:'#c9d7b0', skinColor:'#243313', skin2Color:'#0f160a', price:2400, bonus:{label:'Скорость/XP', xp:1.15, str:1.05}, align:'bad', skinStyle:'shadow', weapon:'daggers', outfit:'viper', skinName:'Toxic Hunt', rarity:'Legendary',
      story:'Вайпер выжила в токсичных трущобах, где воздух стоил монет. Она научилась двигаться бесшумно и бить быстро — один раз и точно. Её клинки покрыты нейрогелем, а маска фильтрует яд и страх. Говорят, если услышал её смех в темноте, значит бой уже проигран.',
      storyGood:'',
      storyBad:'Вайпер выжила в токсичных трущобах, где воздух стоил монет. Она научилась двигаться бесшумно и бить быстро — один раз и точно. Её клинки покрыты нейрогелем, а маска фильтрует яд и страх. Говорят, если услышал её смех в темноте, значит бой уже проигран.',
      skin:'linear-gradient(145deg,#1d2f16,#0a1208 55%,#4a7a2d)' },
    { id:'titan', name:'Титан', icon:'⛨', color:'#ffd36a', modelUrl:'shadow', modelName:'Стальной страж', bodyColor:'#ead7b8', skinColor:'#5a4a1f', skin2Color:'#211b0d', price:3200, bonus:{label:'Защита/HP', xp:1.05, end:1.35}, align:'good', skinStyle:'shadow', weapon:'hammer', outfit:'titan', skinName:'Bastion Guard', rarity:'Legendary',
      story:'Титан строил оборонные стены, когда город ещё верил в завтра. Башни пали, но он остался держать ворота, пока уходили последние семьи. Его молот — сердце старого генератора, броня собрана из плит убежища. Он медленный, но каждый шаг — обещание: «Здесь не пройдут».',
      storyGood:'Титан строил оборонные стены, когда город ещё верил в завтра. Башни пали, но он остался держать ворота, пока уходили последние семьи. Его молот — сердце старого генератора, броня собрана из плит убежища. Он медленный, но каждый шаг — обещание: «Здесь не пройдут».',
      storyBad:'', skin:'linear-gradient(145deg,#3a2e12,#171309 55%,#8a6a2a)' },
    { id:'ember', name:'Эмбер Фэнг', icon:'🔥', color:'#ff5f6d', modelUrl:'shadow', modelName:'Огненная дуэлянтка', bodyColor:'#e9c3b5', skinColor:'#5a1f24', skin2Color:'#1f0f12', price:4200, bonus:{label:'Атака', xp:1.1, str:1.2}, align:'bad', skinStyle:'shadow', weapon:'twinblade', outfit:'ember', skinName:'Arena Blaze', rarity:'Legendary',
      story:'Эмбер была звездой нелегальных арен, где ставки делали на кровь. Её держали на контракте, пока она не сожгла сцену и не ушла сквозь пламя. Теперь её парные клинки светятся как факелы. Она дерётся красиво и жестоко — чтобы никто больше не решал, кому гореть.',
      storyGood:'',
      storyBad:'Эмбер была звездой нелегальных арен, где ставки делали на кровь. Её держали на контракте, пока она не сожгла сцену и не ушла сквозь пламя. Теперь её парные клинки светятся как факелы. Она дерётся красиво и жестоко — чтобы никто больше не решал, кому гореть.',
      skin:'linear-gradient(145deg,#3e171a,#170b0d 55%,#a63a44)' },
    { id:'oracle', name:'Оракул Нуль', icon:'◉', color:'#7fd7ff', modelUrl:'shadow', modelName:'Кибер-жрец', bodyColor:'#d8e4ee', skinColor:'#1d3552', skin2Color:'#0c1420', price:5500, bonus:{label:'Код/разум', xp:1.15, code:1.2, lang:1.1}, align:'good', skinStyle:'shadow', weapon:'orb', outfit:'oracle', skinName:'Zero Protocol', rarity:'Mythic',
      story:'Оракул проектировал нейросеть города и увидел в симуляциях тысячу плохих концовок. Он стёр себе имя, оставив только сигнал «Нуль». Его посох — ядро данных, а плащ скрывает броню из серверных пластин. Оракул сражается холодно: он уже проиграл эту войну в расчётах и теперь меняет исход.',
      storyGood:'Оракул проектировал нейросеть города и увидел в симуляциях тысячу плохих концовок. Он стёр себе имя, оставив только сигнал «Нуль». Его посох — ядро данных, а плащ скрывает броню из серверных пластин. Оракул сражается холодно: он уже проиграл эту войну в расчётах и теперь меняет исход.',
      storyBad:'', skin:'linear-gradient(145deg,#16283f,#0a121d 55%,#2f6ea0)' },
    { id:'frost', name:'Фростбайт', icon:'❄', color:'#9be7ff', modelUrl:'shadow', modelName:'Крио-рейнджер', bodyColor:'#d6e7f2', skinColor:'#24475f', skin2Color:'#101c26', price:6800, bonus:{label:'Контроль/END', xp:1.1, end:1.2}, align:'good', skinStyle:'shadow', weapon:'iceaxe', outfit:'frost', skinName:'Arctic Ops', rarity:'Mythic',
      story:'Фростбайт охранял северный периметр, когда метель отрезала базу от мира. Он выжил один, слушая только треск льда и радио-помехи. Его топор из криосплава замораживает металл и волю противника. Он говорит мало, но если встал на твоей стороне — зима будет воевать за тебя.',
      storyGood:'Фростбайт охранял северный периметр, когда метель отрезала базу от мира. Он выжил один, слушая только треск льда и радио-помехи. Его топор из криосплава замораживает металл и волю противника. Он говорит мало, но если встал на твоей стороне — зима будет воевать за тебя.',
      storyBad:'', skin:'linear-gradient(145deg,#1a3447,#0b141c 55%,#4b8fb3)' },
    { id:'reaper', name:'Жнец-9', icon:'☣', color:'#c6ff6a', modelUrl:'shadow', modelName:'Токсичный охотник', bodyColor:'#cfd8c0', skinColor:'#39421f', skin2Color:'#171a0d', price:8200, bonus:{label:'Урон/STR', xp:1.1, str:1.3}, align:'bad', skinStyle:'shadow', weapon:'scythe', outfit:'reaper', skinName:'Hazmat Reaper', rarity:'Mythic',
      story:'Жнец-9 был номером в программе зачистки — без имени, без прошлого, только миссии. Когда система приказала сжечь лагерь беженцев, он впервые сорвал маску и увидел, кто он на самом деле. Теперь он охотится на своих создателей. Его коса пахнет химией и старой местью.',
      storyGood:'',
      storyBad:'Жнец-9 был номером в программе зачистки — без имени, без прошлого, только миссии. Когда система приказала сжечь лагерь беженцев, он впервые сорвал маску и увидел, кто он на самом деле. Теперь он охотится на своих создателей. Его коса пахнет химией и старой местью.',
      skin:'linear-gradient(145deg,#2d3318,#12150a 55%,#7a8f3a)' },
    { id:'volt', name:'Вольт', icon:'⚡', color:'#ffe36a', modelUrl:'shadow', modelName:'Штурмовик молний', bodyColor:'#eadfbe', skinColor:'#4f4522', skin2Color:'#1d1a0d', price:9800, bonus:{label:'Скорость/XP', xp:1.25, dis:1.1}, align:'good', skinStyle:'shadow', weapon:'spear', outfit:'volt', skinName:'Storm Strike', rarity:'Mythic',
      story:'Вольт был уличным гонщиком дронов, пока не увидел, как молния ударила в вышку и оживила весь квартал. Он собрал копьё-катушку и стал живым разрядом. Он быстр, дерзок и громкий по характеру, но за вспышками скрыта простая цель — дать городу искру, чтобы он снова поднялся. Там, где другие видят шторм, Вольт видит шанс.',
      storyGood:'Вольт был уличным гонщиком дронов, пока не увидел, как молния ударила в вышку и оживила весь квартал. Он собрал копьё-катушку и стал живым разрядом. Он быстр, дерзок и громкий по характеру, но за вспышками скрыта простая цель — дать городу искру, чтобы он снова поднялся. Там, где другие видят шторм, Вольт видит шанс.',
      storyBad:'', skin:'linear-gradient(145deg,#3c3318,#17140a 55%,#a58a2f)' },
    { id:'phantom', name:'Фантом', icon:'👁', color:'#b8a7ff', modelUrl:'shadow', modelName:'Спецназ-призрак', bodyColor:'#d9d2c8', skinColor:'#2a2638', skin2Color:'#121018', price:12500, bonus:{label:'Крит/XP', xp:1.2, str:1.15}, align:'bad', skinStyle:'shadow', weapon:'karambit', outfit:'phantom', skinName:'Black Ops Ghost', rarity:'Mythic',
      story:'Фантома готовили для операций, которых «не существует». Ему стирали память после каждой миссии, пока однажды он не спрятал флешку с собственным досье. Теперь он охотится за теми, кто нажимает кнопки из тени. Его броня глушит звук, маска скрывает тепло, а карамбит появляется там, где враг ещё уверен, что один.',
      storyGood:'',
      storyBad:'Фантома готовили для операций, которых «не существует». Ему стирали память после каждой миссии, пока однажды он не спрятал флешку с собственным досье. Теперь он охотится за теми, кто нажимает кнопки из тени. Его броня глушит звук, маска скрывает тепло, а карамбит появляется там, где враг ещё уверен, что один.',
      skin:'linear-gradient(145deg,#1f1b2d,#0d0c14 55%,#5a4f86)' },
    { id:'bulldog', name:'Бульдог', icon:'🛡', color:'#8fb3ff', modelUrl:'shadow', modelName:'Тяжёлый штурмовик', bodyColor:'#d2c2ad', skinColor:'#314055', skin2Color:'#141b24', price:15000, bonus:{label:'Танк/HP', xp:1.05, end:1.45}, align:'good', skinStyle:'shadow', weapon:'shotgun', outfit:'bulldog', skinName:'Urban Riot', rarity:'Legendary',
      story:'Бульдог вёл штурмовую группу по эвакуации метро, когда городские стены начали рушиться. Он вынес на броне двоих и вернулся за третьим — под обвал. После этого он перестал верить в «невозможно». Его тяжёлый бронежилет, шлем с забралом и дробовик делают его похожим на ходовую стену. Там, где Бульдог встал, линия фронта не двигается.',
      storyGood:'Бульдог вёл штурмовую группу по эвакуации метро, когда городские стены начали рушиться. Он вынес на броне двоих и вернулся за третьим — под обвал. После этого он перестал верить в «невозможно». Его тяжёлый бронежилет, шлем с забралом и дробовик делают его похожим на ходовую стену. Там, где Бульдог встал, линия фронта не двигается.',
      storyBad:'', skin:'linear-gradient(145deg,#223047,#101720 55%,#5d7ea8)' },
    { id:'lynx', name:'Линкс', icon:'⌖', color:'#ff9ad5', modelUrl:'shadow', modelName:'Снайпер-диверсант', bodyColor:'#e6d0bf', skinColor:'#4a2740', skin2Color:'#1a1018', price:18000, bonus:{label:'Точность/CODE', xp:1.15, code:1.15}, align:'good', skinStyle:'shadow', weapon:'rifle', outfit:'lynx', skinName:'Pink Recon', rarity:'Legendary',
      story:'Линкс росла на границе пустых секторов и научилась считать ветер, расстояние и чужое дыхание. Её выгнали из академии за «слишком самостоятельные методы», а потом те же методы спасли отряд. Её скин — лёгкая разведброня, шарф-маска и дальнобойная винтовка. Она не любит шумных побед. Линкс делает один выстрел — и меняет исход боя.',
      storyGood:'Линкс росла на границе пустых секторов и научилась считать ветер, расстояние и чужое дыхание. Её выгнали из академии за «слишком самостоятельные методы», а потом те же методы спасли отряд. Её скин — лёгкая разведброня, шарф-маска и дальнобойная винтовка. Она не любит шумных побед. Линкс делает один выстрел — и меняет исход боя.',
      storyBad:'', skin:'linear-gradient(145deg,#3b2034,#160d15 55%,#a04d7e)' },
    { id:'cypher', name:'Кайфер', icon:'⌬', color:'#7df9ff', modelUrl:'shadow', modelName:'РеЛЬсовый призрак', bodyColor:'#dbe7ef', skinColor:'#173247', skin2Color:'#0a1620', price:22000, bonus:{label:'Код/скорость', xp:1.25, code:1.25, dis:1.15}, align:'good', skinStyle:'shadow', weapon:'railgun', outfit:'cypher', skinName:'Rail Ops', rarity:'Mythic',
      story:'Кайфер проектировал орбитальную оборону и однажды увидел, как система продаёт сектора времени. Он забрал прототип рельсотрона и ушёл в тень. Его удары — расчёт, импульс и один точный выстрел: он не тратит движение там, где достаточно миллисекунды.',
      storyGood:'Кайфер проектировал орбитальную оборону и однажды увидел, как система продаёт сектора времени. Он забрал прототип рельсотрона и ушёл в тень. Его удары — расчёт, импульс и один точный выстрел: он не тратит движение там, где достаточно миллисекунды.',
      storyBad:'', skin:'linear-gradient(145deg,#163247,#09131d 55%,#4fd0e8)' },
    { id:'oni', name:'Они', icon:'⛧', color:'#ff7a3d', modelUrl:'shadow', modelName:'Огненный берсерк', bodyColor:'#e3c0a8', skinColor:'#4a1d12', skin2Color:'#1a0d0a', price:26000, bonus:{label:'Ярость/STR', xp:1.2, str:1.4, end:1.1}, align:'bad', skinStyle:'shadow', weapon:'kanabo', outfit:'oni', skinName:'Demon Riot', rarity:'Mythic',
      story:'Они вырос на арене подпольных боёв, где проигрыш означал долг на всю жизнь. Он вырвал себе свободу и теперь ломает системы, которые ломали людей. Его канабо бьёт как обвал: сначала тишина, потом треск.',
      storyGood:'',
      storyBad:'Они вырос на арене подпольных боёв, где проигрыш означал долг на всю жизнь. Он вырвал себе свободу и теперь ломает системы, которые ломали людей. Его канабо бьёт как обвал: сначала тишина, потом треск.',
      skin:'linear-gradient(145deg,#4a1d12,#1a0d0a 55%,#d45a2a)' }
  ];

  const SHOP_ITEMS = [
    { id:'xp2_3', name:'x2 XP (3 использования)', desc:'Следующие 3 награды XP удваиваются.', price:120, type:'boost', key:'xp2', amount:3, icon:'⚡' },
    { id:'xp2_10', name:'x2 XP (10 использований)', desc:'Большой заряд двойного опыта.', price:320, type:'boost', key:'xp2', amount:10, icon:'⚡' },
    { id:'str2_5', name:'x2 к силе (5 тренировок)', desc:'Удваивает бонус силы за тренировку.', price:150, type:'boost', key:'str2', amount:5, icon:'💪' },
    { id:'code2_5', name:'x2 к коду (5 задач)', desc:'Удваивает бонус кода/XP от задач.', price:150, type:'boost', key:'code2', amount:5, icon:'⌘' },
    { id:'energy', name:'Энергия +3', desc:'Мгновенно +3 энергии (не выше максимума).', price:80, type:'energy', amount:3, icon:'🔋' },
    { id:'energy10', name:'Энергия +10', desc:'Большой заряд энергии для тренировок и рейдов.', price:220, type:'energy', amount:10, icon:'🔋' },
    { id:'energyfull', name:'Полное восстановление', desc:'Сразу восстановить энергию до максимума.', price:320, type:'energy', amount:'full', icon:'⚡' },
    { id:'heal', name:'Ремкомплект', desc:'Мгновенно +25 HP (не выше максимума).', price:90, type:'heal', amount:25, icon:'✚' },
    { id:'title', name:'Титул "Свой путь"', desc:'Открывает особый титул.', price:200, type:'title', value:'Свой путь', icon:'🏷' }
  ];
  function activeFighter() {
    return FIGHTERS.find((f) => f.id === state.fighterId) || FIGHTERS[0];
  }

  const DEFAULT_COMBAT = {
    punch: { name:'Удар', pose:'punch', range:145, cd:0.28, dmgMul:1, fx:'hit', kbX:320, kbY:-180, lunge:0 },
    kick: { name:'Нога', pose:'kick', range:165, cd:0.36, dmgMul:1.2, fx:'hit', kbX:320, kbY:-180, lunge:0 },
    moveMul: 1
  };

  const FIGHTER_COMBAT = {
    ronin:{ punch:{name:'Горизонтальный срез', range:185, cd:0.24, dmgMul:1.1, fx:'slash', lunge:90}, kick:{name:'Круговой срез', range:175, cd:0.34, dmgMul:1.3, fx:'arc', lunge:40}, moveMul:1.05 },
    nova:{ punch:{name:'Пси-импульс', range:340, cd:0.42, dmgMul:1, fx:'psi', projectile:{speed:760, life:0.55, radius:16}, lunge:0}, kick:{name:'Ментальная волна', range:215, cd:0.38, dmgMul:1.15, fx:'wave'}, moveMul:1.05 },
    brick:{ punch:{name:'Гидравлический кулак', range:135, cd:0.42, dmgMul:1.7, fx:'heavy', kbX:520, kbY:-260, lunge:45}, kick:{name:'Пробивающий таран', range:155, cd:0.5, dmgMul:1.45, fx:'slam', kbX:480, kbY:-240, lunge:35}, moveMul:0.9 },
    glitch:{ punch:{name:'Электро-посох', range:230, cd:0.28, dmgMul:1.05, fx:'volt', lunge:55}, kick:{name:'Сетевой свип', range:195, cd:0.32, dmgMul:1.2, fx:'arc'}, moveMul:1.1 },
    mira:{ punch:{name:'Точный надрез', range:165, cd:0.22, dmgMul:1.15, fx:'slash', critBonus:0.06}, kick:{name:'Импульс дефиба', range:180, cd:0.4, dmgMul:1.05, fx:'shock'}, moveMul:1.02 },
    shade:{ punch:{name:'Теневой порез', range:195, cd:0.25, dmgMul:1.15, fx:'shadow', critBonus:0.08}, kick:{name:'Фантомный разворот', range:185, cd:0.34, dmgMul:1.25, fx:'shadow', lunge:80}, moveMul:1.08 },
    viper:{ punch:{name:'Быстрый клинок', range:160, cd:0.18, dmgMul:0.85, fx:'poison', critBonus:0.1}, kick:{name:'Отравленный удар', range:175, cd:0.3, dmgMul:1.1, fx:'poison'}, moveMul:1.16 },
    titan:{ punch:{name:'Молот-поршень', range:155, cd:0.5, dmgMul:1.85, fx:'slam', kbX:560, kbY:-280}, kick:{name:'Бронированный таран', range:165, cd:0.55, dmgMul:1.45, fx:'heavy', kbX:500, kbY:-240}, moveMul:0.86 },
    ember:{ punch:{name:'Огненный клинок', range:185, cd:0.24, dmgMul:1.2, fx:'flame', lunge:60}, kick:{name:'Вихрь пламени', range:195, cd:0.32, dmgMul:1.3, fx:'flame'}, moveMul:1.06 },
    oracle:{ punch:{name:'Орбитальный луч', range:410, cd:0.55, dmgMul:1.2, fx:'beam', projectile:{speed:980, life:0.6, radius:14}}, kick:{name:'Нуль-волна', range:235, cd:0.44, dmgMul:1.2, fx:'wave'}, moveMul:0.98 },
    frost:{ punch:{name:'Ледяной топор', range:180, cd:0.38, dmgMul:1.3, fx:'frost', lunge:45}, kick:{name:'Крио-сдвиг', range:195, cd:0.42, dmgMul:1.25, fx:'frost'}, moveMul:0.98 },
    reaper:{ punch:{name:'Коса: зарез', range:215, cd:0.42, dmgMul:1.45, fx:'reap', lunge:70}, kick:{name:'Токсичный размах', range:205, cd:0.46, dmgMul:1.3, fx:'poison'}, moveMul:1 },
    volt:{ punch:{name:'Копьё-катушка', range:255, cd:0.34, dmgMul:1.25, fx:'volt', lunge:70}, kick:{name:'Грозовой протыкатель', range:235, cd:0.4, dmgMul:1.35, fx:'volt'}, moveMul:1.1 },
    phantom:{ punch:{name:'Карамбит: тихий надрез', range:175, cd:0.2, dmgMul:1.05, fx:'shadow', critBonus:0.14}, kick:{name:'Мираж-удар', range:190, cd:0.3, dmgMul:1.15, fx:'shadow', lunge:85}, moveMul:1.12 },
    bulldog:{ punch:{name:'Ближний залп', range:325, cd:0.55, dmgMul:1.5, fx:'shot', projectile:{speed:900, life:0.45, radius:18}}, kick:{name:'Штурмовой таран', range:170, cd:0.5, dmgMul:1.3, fx:'heavy', kbX:500}, moveMul:0.88 },
    lynx:{ punch:{name:'Снайперский выстрел', range:540, cd:0.7, dmgMul:1.6, fx:'rail', projectile:{speed:1200, life:0.6, radius:12}, critBonus:0.12}, kick:{name:'Диверсионный удар', range:180, cd:0.34, dmgMul:1.1, fx:'slash'}, moveMul:1.04 },
    cypher:{ punch:{name:'Рельсовый импульс', range:560, cd:0.62, dmgMul:1.7, fx:'rail', projectile:{speed:1300, life:0.5, radius:11}, critBonus:0.08}, kick:{name:'Электрошок', range:205, cd:0.3, dmgMul:1.15, fx:'shock'}, moveMul:1.08 },
    oni:{ punch:{name:'Канабо: обрушение', range:185, cd:0.5, dmgMul:2, fx:'heavy', kbX:580, kbY:-300, lunge:100}, kick:{name:'Демонический таран', range:175, cd:0.4, dmgMul:1.6, fx:'flame', kbX:460, kbY:-220, lunge:150}, moveMul:0.94 }
  };

  function fighterCombat(fighter) {
    const id = fighter && fighter.id;
    const custom = FIGHTER_COMBAT[id] || {};
    return {
      punch: Object.assign({}, DEFAULT_COMBAT.punch, custom.punch || {}),
      kick: Object.assign({}, DEFAULT_COMBAT.kick, custom.kick || {}),
      moveMul: Number(custom.moveMul || DEFAULT_COMBAT.moveMul)
    };
  }

  const BOSS_COMBAT_STYLES = [
    { id:'crush', name:'Дробящий', speed:155, guardChance:0.18, punch:{range:120, cd:0.55, ai:0.45, dmgMul:1, fx:'heavy'}, kick:{range:140, cd:0.65, ai:0.5, dmgMul:1.2, fx:'slam'} },
    { id:'jab', name:'Колющий', speed:215, guardChance:0.22, punch:{range:135, cd:0.32, ai:0.3, dmgMul:0.85, fx:'slash'}, kick:{range:150, cd:0.42, ai:0.34, dmgMul:1.1, fx:'slash'} },
    { id:'reach', name:'Дальнобойный', speed:175, guardChance:0.2, punch:{range:175, cd:0.5, ai:0.4, dmgMul:1, fx:'psi'}, kick:{range:195, cd:0.62, ai:0.48, dmgMul:1.25, fx:'wave'} },
    { id:'guard', name:'Стойкий', speed:145, guardChance:0.42, punch:{range:125, cd:0.48, ai:0.42, dmgMul:1.1, fx:'heavy'}, kick:{range:145, cd:0.58, ai:0.48, dmgMul:1.3, fx:'shock'} },
    { id:'storm', name:'Штормовой', speed:205, guardChance:0.15, punch:{range:165, cd:0.36, ai:0.3, dmgMul:1.1, fx:'volt'}, kick:{range:185, cd:0.45, ai:0.36, dmgMul:1.35, fx:'flame'} },
    { id:'phantom', name:'Фантомный', speed:230, guardChance:0.26, punch:{range:150, cd:0.28, ai:0.28, dmgMul:0.95, fx:'shadow', critBonus:0.12}, kick:{range:170, cd:0.4, ai:0.35, dmgMul:1.25, fx:'shadow'} }
  ];

  function bossCombat(boss) {
    const id = String((boss && boss.id) || 'inertia');
    const index = hashStr(id) % BOSS_COMBAT_STYLES.length;
    const style = BOSS_COMBAT_STYLES[index];
    const tier = clamp(((boss && boss.level) || 1) / MAX_LEVEL, 0, 1);
    const speed = 1 + tier * 0.35;
    return {
      id: style.id,
      name: style.name,
      speed: style.speed * speed,
      guardChance: style.guardChance,
      punch: Object.assign({}, style.punch, { range: Math.round(style.punch.range * speed), dmgMul: style.punch.dmgMul * (1 + tier * 0.25) }),
      kick: Object.assign({}, style.kick, { range: Math.round(style.kick.range * speed), dmgMul: style.kick.dmgMul * (1 + tier * 0.25) })
    };
  }

  const BASE_BOSSES = [
    {
      id: 'inertia',
      name: 'Страж Инерции',
      sym: '◇',
      level: 1,
      hp: 90,
      atk: 9,
      xp: 130,
      desc: 'Первый страж. Питается отложенными решениями и пустыми обещаниями.',
      questions: [
        { q: 'Что выведет console.log(2 + "2")?', options: ['4', '22', 'NaN', 'Ошибка'], answer: 1, why: 'Число и строка склеиваются в строку "22".' },
        { q: 'Какой тег создаёт главный заголовок страницы?', options: ['<head>', '<title>', '<h1>', '<p>'], answer: 2, why: '<h1> задаёт заголовок первого уровня.' },
        { q: 'Что означает английское слово growth?', options: ['рост', 'сон', 'бег', 'шум'], answer: 0, why: 'Growth — рост, развитие.' },
        { q: 'Что лучше всего поддерживает серию привычки?', options: ['Регулярность', 'Один рекорд', 'Ожидание мотивации', 'Скорость'], answer: 0, why: 'Серия строится регулярными маленькими действиями.' }
      ]
    },
    {
      id: 'syntax',
      name: 'Кривой Синтаксис',
      sym: '⌁',
      level: 3,
      hp: 140,
      atk: 13,
      xp: 190,
      desc: 'Сущность из сломанных скобок. Атакует невнимательностью.',
      questions: [
        { q: 'Какой оператор проверяет строгое равенство в JavaScript?', options: ['=', '==', '===', '!='], answer: 2, why: '=== сравнивает значение и тип без приведения.' },
        { q: 'Что делает const?', options: ['Создаёт изменяемую переменную', 'Запрещает повторное присваивание', 'Удаляет переменную', 'Создаёт функцию'], answer: 1, why: 'const запрещает повторное присваивание имени.' },
        { q: 'Что означает испанское aprender?', options: ['учить', 'ломать', 'закрывать', 'бежать'], answer: 0, why: 'Aprender — учить, изучать.' },
        { q: 'Как выглядит объявление функции?', options: ['let go = 1', 'function go() {}', 'if go() {}', 'go: function'], answer: 1, why: 'function go() {} — классическое объявление функции.' }
      ]
    },
    {
      id: 'fog',
      name: 'Серый Туман',
      sym: '◌',
      level: 5,
      hp: 190,
      atk: 17,
      xp: 260,
      desc: 'Крадёт ясность и превращает план в бесконечную подготовку.',
      questions: [
        { q: 'С чего лучше начинать тренировку?', options: ['С разминки', 'С максимального веса', 'С задержки дыхания', 'С пропуска'], answer: 0, why: 'Разминка снижает риск травмы и готовит суставы.' },
        { q: 'Какой результат вернёт выражение "abc".toUpperCase()?', options: ['ABC', 'abc', 'Abc', 'Ошибка'], answer: 0, why: 'toUpperCase переводит строку в верхний регистр.' },
        { q: 'Что означает английское focus?', options: ['концентрация', 'падение', 'шум', 'отдых'], answer: 0, why: 'Focus — сосредоточенность, концентрация.' },
        { q: 'Сколько подходов к цели считается разумным стартом?', options: ['Один маленький шаг сегодня', 'Сразу идеальный план', 'Ждать понедельника', 'Купить всё снаряжение'], answer: 0, why: 'Начинай с посильного действия и наращивай нагрузку.' }
      ]
    },
    {
      id: 'pattern',
      name: 'Разрыв Шаблона',
      sym: '⌘',
      level: 8,
      hp: 250,
      atk: 21,
      xp: 350,
      desc: 'Ломает автоматические действия и проверяет настоящую базу.',
      questions: [
        { q: 'Что делает метод массива map?', options: ['Фильтрует элементы', 'Создаёт новый массив после преобразования', 'Сортирует массив', 'Удаляет элементы'], answer: 1, why: 'map возвращает новый массив с результатами функции.' },
        { q: 'Какой SQL-оператор фильтрует строки?', options: ['ORDER BY', 'GROUP BY', 'WHERE', 'JOIN'], answer: 2, why: 'WHERE задаёт условие выборки строк.' },
        { q: 'Что означает испанское paciencia?', options: ['терпение', 'опасность', 'победа', 'память'], answer: 0, why: 'Paciencia — терпение.' },
        { q: 'Какой принцип помогает не бросить обучение?', options: ['Короткие регулярные сессии', 'Редкие марафоны', 'Только теория', 'Сравнение с другими'], answer: 0, why: 'Регулярность важнее длинных редких рывков.' }
      ]
    },
    {
      id: 'time',
      name: 'Пожиратель Времени',
      sym: '◷',
      level: 12,
      hp: 320,
      atk: 26,
      xp: 480,
      desc: 'Растворяет день в уведомлениях и бесконечных переключениях.',
      questions: [
        { q: 'Что означает принцип "одна задача за раз"?', options: ['Многозадачность', 'Фокус на одном действии', 'Отказ от отдыха', 'Работа без плана'], answer: 1, why: 'Одна задача снижает переключения и возвращает глубину.' },
        { q: 'Что вернёт [1,2,3].filter(n => n > 1)?', options: ['[1]', '[2,3]', '[1,2]', '[3]'], answer: 1, why: 'filter оставляет элементы, для которых условие истинно.' },
        { q: 'Какой HTML-тег создаёт ссылку?', options: ['<link>', '<a>', '<nav>', '<url>'], answer: 1, why: '<a href="..."> создаёт гиперссылку.' },
        { q: 'Что означает английское patience?', options: ['терпение', 'пациент', 'страсть', 'пауза'], answer: 0, why: 'Patience — терпение.' }
      ]
    },
    {
      id: 'architect',
      name: 'Нулевой Архитектор',
      sym: '⬡',
      level: 16,
      hp: 420,
      atk: 32,
      xp: 680,
      desc: 'Финальный страж. Проверяет систему, которую ты построил из привычек.',
      questions: [
        { q: 'Что такое чистая функция?', options: ['Функция без возврата', 'Функция с одинаковым результатом и без побочных эффектов', 'Функция только с console.log', 'Асинхронная функция'], answer: 1, why: 'Чистая функция зависит только от аргументов и не меняет внешний мир.' },
        { q: 'Какой оператор SQL сортирует результат?', options: ['WHERE', 'ORDER BY', 'SELECT', 'FROM'], answer: 1, why: 'ORDER BY задаёт порядок строк.' },
        { q: 'Что означает испанское conocimiento?', options: ['знание', 'смелость', 'движение', 'тишина'], answer: 0, why: 'Conocimiento — знание.' },
        { q: 'Что делает систему устойчивой?', options: ['Сложный план без действий', 'Регулярная обратная связь и коррекция', 'Ожидание идеального момента', 'Только сила воли'], answer: 1, why: 'Система растёт через обратную связь и небольшие коррекции.' }
      ]
    }
  ];

  const MAX_BOSSES = 10000;
  const BOSS_PREFIXES = ['Пепельный', 'Ледяной', 'Ржавый', 'Багровый', 'Хромой', 'Тихий', 'Медный', 'Слепой', 'Полый', 'Штормовой', 'Кристальный', 'Зеркальный', 'Проклятый', 'Кибернетический'];
  const BOSS_ROLES = ['Страж', 'Пожиратель', 'Разлом', 'Хранитель'];
  const BOSS_SYMBOLS = ['◈', '◇', '⌁', '◌', '⬡', '☷', '⟁', '⌖', '⌬', '◬', '✶', '⟡', '◉', '⌘'];
  const BOSS_TAILS = [
    'Проверяет, выдерживает ли система ежедневный ритм.',
    'Атакует сомнением и украденной мотивацией.',
    'Появляется там, где заканчивается дисциплина.',
    'Испытывает знания на прочность и скорость.',
    'Следит за трещинами в привычках и внимании.',
    'Считает ошибки топливом и не прощает небрежности.'
  ];

  const EXTRA_BOSS_QUESTIONS = [
    { q: 'Что выведет typeof []?', options: ['array', 'object', 'list', 'undefined'], answer: 1, why: 'Массив в JavaScript имеет тип object.' },
    { q: 'Какой метод добавляет элемент в конец массива?', options: ['pop', 'push', 'shift', 'join'], answer: 1, why: 'push добавляет элемент в конец массива.' },
    { q: 'Что выведет Number("5") + 1?', options: ['51', '6', 'NaN', 'Ошибка'], answer: 1, why: 'Number("5") превращает строку в число 5.' },
    { q: 'Можно ли менять свойства объекта, объявленного через const?', options: ['Нельзя менять свойства', 'Можно менять свойства объекта', 'Нельзя читать свойства', 'Можно менять только имя'], answer: 1, why: 'const запрещает переприсваивание имени, но свойства объекта менять можно.' },
    { q: 'Что вернёт len("код") в Python?', options: ['2', '3', '4', 'Ошибка'], answer: 1, why: 'В строке три символа: к, о, д.' },
    { q: 'Какой метод добавляет элемент в список Python?', options: ['push()', 'append()', 'add()', 'insertEnd()'], answer: 1, why: 'Для списков используется append().' },
    { q: 'Какой тег лучше использовать для навигационного блока?', options: ['<div>', '<nav>', '<section>', '<menu>'], answer: 1, why: '<nav> семантически обозначает навигацию.' },
    { q: 'Зачем нужен атрибут alt у изображения?', options: ['Задаёт размер', 'Описывает изображение для доступности', 'Меняет цвет', 'Загружает файл'], answer: 1, why: 'alt помогает скринридерам и показывается, если картинка не загрузилась.' },
    { q: 'Какое CSS-свойство распределяет элементы по главной оси flex?', options: ['align-items', 'justify-content', 'gap', 'display'], answer: 1, why: 'justify-content управляет расположением по главной оси.' },
    { q: 'Какое свойство задаёт цвет текста?', options: ['background', 'color', 'font', 'fill'], answer: 1, why: 'Цвет текста задаёт свойство color.' },
    { q: 'Что делает COUNT(*) в SQL?', options: ['Считает сумму', 'Считает количество строк', 'Считает среднее', 'Находит максимум'], answer: 1, why: 'COUNT(*) возвращает количество строк в выборке.' },
    { q: 'Что делает JOIN в SQL?', options: ['Объединяет таблицы', 'Удаляет строки', 'Сортирует результат', 'Создаёт индекс'], answer: 0, why: 'JOIN соединяет строки связанных таблиц.' },
    { q: 'Что означает английское consistency?', options: ['регулярность', 'случайность', 'скорость', 'усталость'], answer: 0, why: 'Consistency — последовательность и регулярность.' },
    { q: 'Что означает английское reward?', options: ['награда', 'наказание', 'запись', 'правило'], answer: 0, why: 'Reward — награда.' },
    { q: 'Что означает испанское esfuerzo?', options: ['усилие', 'отдых', 'ошибка', 'шум'], answer: 0, why: 'Esfuerzo — усилие.' },
    { q: 'Что означает испанское meta?', options: ['цель', 'мера', 'метод', 'место'], answer: 0, why: 'Meta — цель.' },
    { q: 'Продолжи последовательность: 2, 4, 8, 16, ...', options: ['24', '30', '32', '36'], answer: 2, why: 'Каждое число удваивается: 16 × 2 = 32.' },
    { q: 'Что лучше сделать после пропущенного дня привычки?', options: ['Бросить привычку', 'Продолжить на следующий день', 'Удвоить всю нагрузку', 'Ждать мотивации'], answer: 1, why: 'Один пропуск не отменяет систему. Важно вернуться в ритм.' },
    { q: 'Что такое прогрессивная перегрузка?', options: ['Резко увеличить нагрузку', 'Постепенно повышать нагрузку', 'Никогда не менять нагрузку', 'Только отдыхать'], answer: 1, why: 'Нагрузку повышают постепенно, чтобы тело успевало адаптироваться.' },
    { q: 'Что выведет typeof null?', options: ['null', 'object', 'undefined', 'number'], answer: 1, why: 'Историческая особенность JavaScript: typeof null равен "object".' }
  ];

  const BOSS_QUESTION_BANK = BASE_BOSSES
    .reduce((questions, boss) => questions.concat(boss.questions), [])
    .concat(EXTRA_BOSS_QUESTIONS);

  function buildBossList() {
    const list = BASE_BOSSES.map((boss) => ({
      ...boss,
      questions: boss.questions.map((question) => ({ ...question, options: question.options.slice() }))
    }));
    const generated = MAX_BOSSES - list.length;
    const lastGenerated = Math.max(1, generated - 1);
    for (let n = 0; n < generated; n += 1) {
      const index = list.length;
      const t = n / lastGenerated;
      const prefix = BOSS_PREFIXES[n % BOSS_PREFIXES.length];
      const role = BOSS_ROLES[Math.floor(n / BOSS_PREFIXES.length) % BOSS_ROLES.length];
      const questions = [];
      const seed = hashStr('boss-v3-' + index);
      for (let q = 0; q < 4; q += 1) {
        let pick = (seed + q * 13) % BOSS_QUESTION_BANK.length;
        let guard = 0;
        while (questions.some((item) => item.q === BOSS_QUESTION_BANK[pick].q) && guard < BOSS_QUESTION_BANK.length) {
          pick = (pick + 1) % BOSS_QUESTION_BANK.length;
          guard += 1;
        }
        questions.push(BOSS_QUESTION_BANK[pick]);
      }
      list.push({
        id: 'boss-' + index,
        name: prefix + ' ' + role,
        sym: BOSS_SYMBOLS[index % BOSS_SYMBOLS.length],
        level: Math.min(MAX_LEVEL, 18 + Math.round(t * 82)),
        hp: Math.round(470 + Math.pow(t, 1.7) * 99530),
        atk: 32 + Math.round(Math.pow(t, 1.3) * 4968),
        xp: 760 + Math.round(Math.pow(t, 1.4) * 17240),
        desc: 'Страж ' + (index + 1) + '-го сектора. ' + BOSS_TAILS[n % BOSS_TAILS.length],
        questions
      });
    }
    return list;
  }

  const BOSSES = buildBossList();

  const PASS_TIERS = [
    { tier: 1, reward: '+2 энергии', type: 'energy', value: 2 },
    { tier: 2, reward: '+1 очко навыка', type: 'sp', value: 1 },
    { tier: 3, reward: '+5 макс. HP', type: 'maxhp', value: 5 },
    { tier: 4, reward: '+2 энергии', type: 'energy', value: 2 },
    { tier: 5, reward: 'Титул «Идущий»', type: 'title', value: 'Идущий' },
    { tier: 6, reward: '+1 очко навыка', type: 'sp', value: 1 },
    { tier: 7, reward: '+5 макс. HP', type: 'maxhp', value: 5 },
    { tier: 8, reward: '+2 энергии', type: 'energy', value: 2 },
    { tier: 9, reward: '+1 очко навыка', type: 'sp', value: 1 },
    { tier: 10, reward: 'Титул «Вектор»', type: 'title', value: 'Вектор' },
    { tier: 11, reward: '+2 энергии', type: 'energy', value: 2 },
    { tier: 12, reward: '+1 очко навыка', type: 'sp', value: 1 },
    { tier: 13, reward: '+5 макс. HP', type: 'maxhp', value: 5 },
    { tier: 14, reward: '+2 энергии', type: 'energy', value: 2 },
    { tier: 15, reward: 'Титул «Хранитель»', type: 'title', value: 'Хранитель' },
    { tier: 16, reward: '+2 очка навыков', type: 'sp', value: 2 },
    { tier: 17, reward: '+10 макс. HP', type: 'maxhp', value: 10 },
    { tier: 18, reward: '+3 энергии', type: 'energy', value: 3 },
    { tier: 19, reward: '+2 очка навыков', type: 'sp', value: 2 },
    { tier: 20, reward: 'Титул «За пределом»', type: 'title', value: 'За пределом' }
  ];

  const ACHIEVEMENTS = [
    { id: 'first_workout', name: 'Первый шаг', sym: '▲', check: (s) => s.stats.workouts >= 1 },
    { id: 'workout_10', name: 'Десять тренировок', sym: '⚙', check: (s) => s.stats.workouts >= 10 },
    { id: 'reps_100', name: 'Сто повторений', sym: '↻', check: (s) => s.stats.reps >= 100 },
    { id: 'first_code', name: 'Первый код', sym: '⌘', check: (s) => s.stats.challenges >= 1 },
    { id: 'code_5', name: 'Пять задач', sym: '⌗', check: (s) => s.stats.challenges >= 5 },
    { id: 'code_100', name: 'Сто задач', sym: '⟁', check: (s) => s.stats.challenges >= 100 },
    { id: 'code_500', name: 'Пятьсот задач', sym: '∞', check: (s) => s.stats.challenges >= 500 },
    { id: 'first_boss', name: 'Первый страж', sym: '☠', check: (s) => s.stats.bosses >= 1 },
    { id: 'boss_3', name: 'Три стража', sym: '⛨', check: (s) => s.stats.bosses >= 3 },
    { id: 'first_raid', name: 'В отряде', sym: '◎', check: (s) => s.stats.raids >= 1 },
    { id: 'streak_7', name: 'Семь дней', sym: '✦', check: (s) => s.maxStreak >= 7 },
    { id: 'words_10', name: 'Десять слов', sym: 'Я', check: (s) => s.stats.words >= 10 },
    { id: 'habits_day', name: 'Чистый день', sym: '✓', check: (s) => s.habits.length > 0 && s.daily.habitIds.length >= s.habits.length },
    { id: 'level_10', name: 'Уровень 10', sym: '◆', check: (s) => s.level >= 10 },
    { id: 'level_100', name: 'Уровень 100', sym: '✵', check: (s) => s.level >= MAX_LEVEL },
    { id: 'flame_7', name: 'Семь огней', sym: '✹', check: (s) => Boolean(s.flame) && s.flame.count >= 7 },
    { id: 'flame_30', name: 'Тридцать огней', sym: '✷', check: (s) => Boolean(s.flame) && s.flame.count >= 30 },
    { id: 'flame_100', name: 'Сто огней', sym: '✺', check: (s) => Boolean(s.flame) && s.flame.count >= 100 }
  ];

  const RAID_BOSSES = [
    { name: 'Разлом Пепла', sym: '◉', lore:'Древний титан, который питается выгоранием людей. Чем больше город сдаётся, тем выше его пепельный трон.', reward:'Свиток силы и редкая награда отряда.' },
    { name: 'Хор Пустоты', sym: '◎', lore:'Коллективный разум из потерянных голосов. Он стирает память и заставляет забыть, зачем ты начал.', reward:'Ядро опыта и монеты отряда.' },
    { name: 'Клык Бури', sym: '⌁', lore:'Зверь из грозового разлома, разгоняющий хаос по улицам. Его удары ломают ритм и дисциплину.', reward:'Энергетический буст и монеты.' },
    { name: 'Тень Меридиана', sym: '◈', lore:'Страж сломанного времени, который крадёт будущие дни. Победа над ним возвращает городу надежду.', reward:'Большой XP и титульная слава рейда.' }
  ];

  const RAID_ALLIES = [
    { name: 'Нора', role: 'щит отряда', min: 40, max: 90 },
    { name: 'Кай', role: 'тактик', min: 55, max: 110 },
    { name: 'Лира', role: 'стрелок', min: 50, max: 105 }
  ];

  const DEFAULT_HABITS = [
    { id: 'water', name: 'Выпить 8 стаканов воды', sym: '≈' },
    { id: 'sleep', name: 'Лечь спать до 23:30', sym: '◒' },
    { id: 'walk', name: 'Пройти 6000 шагов', sym: '→' },
    { id: 'read', name: 'Прочитать 10 страниц', sym: '▤' },
    { id: 'plan', name: 'Записать 3 задачи на день', sym: '✓' }
  ];

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayKey(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function yesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return todayKey(d);
  }

  function weekKey() {
    const d = new Date();
    const shift = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - shift);
    return todayKey(d);
  }

  function dayOffsetKey(offset) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return todayKey(d);
  }

  function hashStr(text) {
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
    return Math.abs(hash);
  }

  function factorialValue(n) {
    let result = 1;
    for (let i = 2; i <= n; i += 1) result *= i;
    return result;
  }

  function vowelCount(text) {
    return (String(text).match(/[aeiou]/gi) || []).length;
  }

  function taskTier(index) {
    if (index < 150) return TIER_INFO[1];
    if (index < 350) return TIER_INFO[2];
    return TIER_INFO[3];
  }

  function taskXp(index) {
    const tier = taskTier(index).key;
    if (tier === 'easy') return 42 + Math.floor(index / 16) + (index % 4) * 3;
    if (tier === 'medium') return 84 + Math.floor(index / 12) + (index % 5) * 4;
    return 128 + Math.floor(index / 8) + (index % 6) * 6;
  }

  function resolveTaskValue(value, params) {
    return typeof value === 'function' ? value(params) : value;
  }

  function taskParams(key, n, seed) {
    const words = ['code', 'level', 'growth', 'habit', 'focus', 'system', 'craft', 'logic'];
    return {
      n,
      a: 2 + (seed % 17),
      b: 3 + (Math.floor(seed / 17) % 23),
      c: 4 + (Math.floor(seed / 31) % 29),
      word: words[seed % words.length]
    };
  }

  function buildGeneratedTasks() {
    const tasks = [];
    Object.keys(CODE_LANGUAGES).forEach((key) => {
      const language = CODE_LANGUAGES[key];
      for (let index = 0; index < TASKS_PER_LANGUAGE; index += 1) {
        const n = index + 1;
        const seed = hashStr(key + '-' + n);
        const params = taskParams(key, n, seed);
        const template = language.templates[index % language.templates.length];
        const tier = taskTier(index);
        const task = {
          id: key + '-' + String(n).padStart(3, '0'),
          title: resolveTaskValue(template.title, params),
          lang: language.name,
          langKey: key,
          langCode: language.code,
          xp: taskXp(index),
          desc: resolveTaskValue(template.desc, params),
          task: resolveTaskValue(template.task, params),
          level: n,
          tier: tier.key,
          tierName: tier.name,
          generated: true
        };
        if (template.fnName) task.fnName = template.fnName;
        if (template.starter) task.starter = resolveTaskValue(template.starter, params);
        if (template.tests) task.tests = resolveTaskValue(template.tests, params);
        if (template.checks) task.checks = resolveTaskValue(template.checks, params);
        tasks.push(task);
      }
    });
    return tasks;
  }

  function langKeyFor(name) {
    const keys = { 'C++': 'cpp', Python: 'python', JavaScript: 'javascript', HTML: 'html', CSS: 'css', SQL: 'sql' };
    return keys[name] || 'javascript';
  }

  function getTaskById(id) {
    return TASK_MAP[id] || null;
  }

  function languageSolved(key) {
    if (!state.code || !state.code.solved) return 0;
    return (GENERATED_BY_LANG[key] || []).filter((task) => Boolean(state.code.solved[task.id])).length;
  }

  function xpNeeded(level) {
    const lvl = clamp(Math.floor(Number(level) || 1), 1, MAX_LEVEL - 1);
    return Math.round(5000 * Math.pow(2000, (lvl - 1) / 98));
  }

  function markActivity() {
    lastActivityAt = Date.now();
  }

  function tickActiveTime() {
    ensureDaily();
    if (document.hidden || Date.now() - lastActivityAt > 120000) return;
    const dailySeconds = Number(state.daily.activeSeconds) || 0;
    if (dailySeconds >= DAILY_ACTIVE_LIMIT_SECONDS) return;
    state.activeSeconds = (Number(state.activeSeconds) || 0) + 1;
    state.daily.activeSeconds = dailySeconds + 1;
    if (state.activeSeconds % 30 === 0) saveState();
    if (state.activeSeconds % 60 === 0 && ui.view === 'hub') renderHub();
  }

  function rankFor(level) {
    let rank = RANKS[0].name;
    RANKS.forEach((item) => {
      if (level >= item.min) rank = item.name;
    });
    return rank;
  }

  function defaultDaily() {
    return {
      date: todayKey(),
      exercises: [],
      challenges: [],
      words: 0,
      habitIds: [],
      workouts: 0,
      xpEarned: 0,
      activeSeconds: 0
    };
  }

  function defaultHabits() {
    return DEFAULT_HABITS.map((habit) => ({ ...habit, days: [] }));
  }

  function raidMaxHp(level) {
    const lvl = Number(level) || 1;
    return 18000 + lvl * 1200;
  }
  function raidRewardXp(level) {
    const lvl = Number(level) || 1;
    return 800 + lvl * 20;
  }
  function defaultRaid(level) {
    const boss = RAID_BOSSES[hashStr(weekKey()) % RAID_BOSSES.length];
    const maxHp = raidMaxHp(level || 1);
    return {
      week: weekKey(),
      bossName: boss.name,
      bossSym: boss.sym,
      bossHp: maxHp,
      maxHp: maxHp,
      strikesUsed: 0,
      lastDay: todayKey(),
      damage: 0,
      claimed: false
    };
  }

  const PROMO_CODES = {
    'ROST-START-01': { type:'energy', amount:10, label:' +10 энергии' },
    'ROST-START-02': { type:'coins', amount:500, label:' +500 монет' },
    'ROST-START-03': { type:'coins', amount:750, label:' +750 монет' },
    'ROST-START-04': { type:'boost', key:'xp2', amount:3, label:' x2 XP (3 использования)' },
    'ROST-START-05': { type:'boost', key:'xp2', amount:5, label:' x2 XP (5 использований)' },
    'ROST-START-06': { type:'energy', amount:20, label:' +20 энергии' },
    'ROST-START-07': { type:'coins', amount:1000, label:' +1000 монет' },
    'ROST-START-08': { type:'boost', key:'shield', amount:3, label:' щит (3 использования)' },
    'ROST-START-09': { type:'coins', amount:1500, label:' +1500 монет' },
    'ROST-START-10': { type:'boost', key:'xp2', amount:10, label:' x2 XP (10 использований)' },
    'ROST-TEST-01': { type:'bundle', energy:30, coins:2000, boostKey:'xp2', boostAmount:10, label:' пакет тестировщика' },
    'ROST-OWNER-01': { type:'bundle', energy:100, coins:10000, boostKey:'xp2', boostAmount:50, admin:true, label:' пакет владельца' },
    'ROST-ADMIN-01': { type:'admin', label:' режим администратора' },
    'ROST-ALL-100': { type:'max', label:' максимум: 100 уровень, всё открыто' },
    'VSE-100': { type:'max', label:' максимум: 100 уровень, всё открыто' }
  };

  const I18N = {
    ru: {
      nav_hub:'ЯДРО', nav_fighter:'БОЕЦ', nav_physical:'ТРЕНИРОВКИ', nav_code:'КОДЕКС', nav_study:'ЯЗЫКИ', nav_raid:'РЕЙД', nav_bosses:'СТРАЖИ', nav_profile:'ПРОФИЛЬ', nav_shop:'МАГАЗИН',
      settings_title:'Настройки системы', settings_lead:'Инструменты, имя, язык, промокод и резервная копия прогресса.',
      settings_name:'Имя оператора', settings_lang:'Язык / Language', save_name:'Сохранить', export_save:'Экспорт', import_save:'Импорт прогресса',
      set_tools:'Инструменты', set_ex_view:'Вид упражнений', set_ex_2d:'2D', set_ex_3d:'3D', set_code_mode:'Проверка кода', set_code_self:'Свой код', set_code_auto:'Автопроверка', set_code_lang:'Язык программирования', set_solution:'Показывать ответ', set_scale:'Размер интерфейса', set_scale_normal:'Обычный', set_scale_large:'Крупный',
      danger_zone:'Опасная зона', reset_progress:'Сбросить прогресс', promo_title:'Промокод', promo_placeholder:'Введите промокод', promo_apply:'Активировать',
      promo_ok:'Промокод активирован', promo_bad:'Промокод не найден', promo_used:'Промокод уже использован', promo_empty:'Введите промокод',
      shop_title:'Магазин', shop_kicker:'ТОРГОВЫЙ УЗЕЛ', shop_desc:'Покупай энергию, бусты и бойцов за монеты. Монеты даёт любой полезный прогресс: задачи, слова, тренировки, привычки.',
      shop_energy:'Энергия', shop_boosts:'Бусты и предметы', shop_fighters:'Бойцы / скины', shop_buy:'Купить', shop_no_coins:'Мало монет', shop_full:'Полно', shop_selected:'Выбран', shop_choose:'Выбрать', shop_open:'ОТКРЫТ',
      energy_full:'Энергия уже полная', not_enough_coins:'Не хватает монет', energy:'ЭНЕРГИЯ', coins:'МОНЕТЫ', level:'УРОВЕНЬ', xp:'ОПЫТ',
      infinite:'БЕСКОНЕЧНО', admin_mode:'РЕЖИМ АДМИНА'
    },
    en: {
      nav_hub:'HUB', nav_fighter:'FIGHTER', nav_physical:'TRAINING', nav_code:'CODEX', nav_study:'LANGUAGES', nav_raid:'RAID', nav_bosses:'GUARDIANS', nav_profile:'PROFILE', nav_shop:'SHOP',
      settings_title:'System Settings', settings_lead:'Tools, name, language, promo code and local progress backup.',
      settings_name:'Operator name', settings_lang:'Language', save_name:'Save', export_save:'Export', import_save:'Import progress',
      set_tools:'Tools', set_ex_view:'Exercise view', set_ex_2d:'2D', set_ex_3d:'3D', set_code_mode:'Code check', set_code_self:'Write my own', set_code_auto:'Auto tests', set_code_lang:'Programming language', set_solution:'Show answer', set_scale:'Interface scale', set_scale_normal:'Normal', set_scale_large:'Large',
      danger_zone:'Danger zone', reset_progress:'Reset progress', promo_title:'Promo code', promo_placeholder:'Enter promo code', promo_apply:'Apply',
      promo_ok:'Promo code activated', promo_bad:'Promo code not found', promo_used:'Promo code already used', promo_empty:'Enter a promo code',
      shop_title:'Shop', shop_kicker:'TRADE NODE', shop_desc:'Buy energy, boosts, and fighters with coins. Any useful progress gives coins: tasks, words, workouts, habits.',
      shop_energy:'Energy', shop_boosts:'Boosts and items', shop_fighters:'Fighters / skins', shop_buy:'Buy', shop_no_coins:'Not enough coins', shop_full:'Full', shop_selected:'Selected', shop_choose:'Select', shop_open:'UNLOCKED',
      energy_full:'Energy is already full', not_enough_coins:'Not enough coins', energy:'ENERGY', coins:'COINS', level:'LEVEL', xp:'XP',
      infinite:'INFINITE', admin_mode:'ADMIN MODE'
    }
  };

  function getLang() { return (state && state.settings && state.settings.lang === 'en') ? 'en' : 'ru'; }
  function t(key) { const l = getLang(); return (I18N[l] && I18N[l][key]) || (I18N.ru && I18N.ru[key]) || key; }
  function applyLang() { document.documentElement.lang = getLang(); }
  function settingValue(key, fallback) {
    return state && state.settings && state.settings[key] != null ? state.settings[key] : fallback;
  }
  function isSelfCodeMode() { return settingValue('codeMode', 'self') === 'self'; }
  function showSolutionAllowed() { return Boolean(settingValue('showSolution', false)); }
  function applyUiSettings() {
    document.body.classList.toggle('exercise-3d', settingValue('exerciseView', '2d') === '3d');
    document.body.classList.toggle('ui-large', settingValue('uiScale', 'normal') === 'large');
  }

  function defaultState() {
    return {
      version: 1,
      onboarded: false,
      name: 'Оператор',
      title: 'Без титула',
      titles: ['Без титула'],
      level: 1,
      xp: 0,
      passXp: 0,
      activeSeconds: 0,
      hp: 100,
      maxHp: 100,
      energy: 10,
      maxEnergy: 10,
      sp: 0,
      coins: 0,
      fighterId: 'ronin',
      ownedFighters: ['ronin'],
      boosts: { xp2: 0, str2: 0, code2: 0 },
      inventory: {},
      attrs: { str: 1, end: 1, mind: 1, code: 1, lang: 1, dis: 1 },
      stats: { workouts: 0, reps: 0, challenges: 0, words: 0, bosses: 0, habits: 0, raids: 0 },
      code: { selectedLang: 'cpp', tier: 'all', page: 0, pageSize: CODE_PAGE_SIZE, solved: {} },
      learn: { lang: 'en', level: 'beginner' },
      streak: 0,
      maxStreak: 0,
      lastActive: null,
      flame: { count: 0, lastClaim: null, milestones: [] },
      daily: defaultDaily(),
      habits: defaultHabits(),
      wordsKnown: [],
      bosses: {},
      raid: defaultRaid(1),
      achievements: [],
      passClaimed: [],
      log: [],
      settings: { lang: 'ru', exerciseView: '2d', codeMode: 'self', showSolution: false, uiScale: 'normal' },
      usedPromos: [],
      adminInfinite: false
    };
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = localStorage.getItem(currentSaveKey());
      if (!raw) return base;
      const saved = JSON.parse(raw);
      const merged = {
        ...base,
        ...saved,
        attrs: { ...base.attrs, ...(saved.attrs || {}) },
        stats: { ...base.stats, ...(saved.stats || {}) },
        boosts: { ...base.boosts, ...(saved.boosts || {}) },
        inventory: { ...base.inventory, ...(saved.inventory || {}) },
        code: { ...base.code, ...(saved.code || {}), solved: { ...((saved.code || {}).solved || {}) } },
        learn: { ...base.learn, ...(saved.learn || {}) },
        flame: { ...base.flame, ...(saved.flame || {}) },
        daily: { ...base.daily, ...(saved.daily || {}) },
        raid: { ...base.raid, ...(saved.raid || {}) },
        settings: { ...base.settings, ...(saved.settings || {}) },
        habits: Array.isArray(saved.habits) ? saved.habits : base.habits,
        wordsKnown: Array.isArray(saved.wordsKnown) ? saved.wordsKnown : [],
        titles: Array.isArray(saved.titles) && saved.titles.length ? saved.titles : base.titles,
        achievements: Array.isArray(saved.achievements) ? saved.achievements : [],
        passClaimed: Array.isArray(saved.passClaimed) ? saved.passClaimed : [],
        log: Array.isArray(saved.log) ? saved.log : []
      };
      merged.coins = Math.max(0, Math.floor(Number(merged.coins) || 0));
      merged.activeSeconds = Math.max(0, Math.floor(Number(merged.activeSeconds) || 0));
      merged.daily.xpEarned = Math.max(0, Math.floor(Number(merged.daily.xpEarned) || 0));
      merged.daily.activeSeconds = Math.max(0, Math.floor(Number(merged.daily.activeSeconds) || 0));
      if (!DECKS[merged.learn.lang]) merged.learn.lang = 'en';
      if (!['beginner', 'intermediate', 'advanced'].includes(merged.learn.level)) merged.learn.level = 'beginner';
      if (!FIGHTERS.find((f) => f.id === merged.fighterId)) merged.fighterId = 'ronin';
      if (!Array.isArray(merged.ownedFighters) || !merged.ownedFighters.length) merged.ownedFighters = ['ronin'];
      if (!merged.ownedFighters.includes('ronin')) merged.ownedFighters.unshift('ronin');
      merged.ownedFighters = merged.ownedFighters.filter((id) => FIGHTERS.some((f) => f.id === id));
      if (!merged.ownedFighters.includes(merged.fighterId)) merged.ownedFighters.push(merged.fighterId);
      return merged;
    } catch (error) {
      return base;
    }
  }

  let state = loadState();
  const ui = {
    view: 'hub',
    trainCat: 'all',
    learnTab: 'code',
    deck: (state.learn && state.learn.lang) || 'en',
    langReveal: false,
    wordPage: 0,
    storyReveal: false,
    socialFriend: '',
    profileAvatarDraft: null,
    profileAvatarRemove: false,
    challengeSolutionShown: false,
    quiz: null,
    battle: null,
    workout: null,
    camera: null,
    shopTab: 'boosts',
    bossPage: 0,
    fighterPreview: { id: state.fighterId || 'ronin', rotY: -28, rotX: -10, dragging: false, px: 0, py: 0 },
    battleView: 'third'
  };
  let toastTimer = 0;
  const exDemo = { raf: 0, playing: true, speed: 1, t: 0, last: 0, id: '', accent: '#58f5cf', mode: '2d', three: null, yaw: 0, drag: false, px: 0 };
  let sessionNoticeAt = 0;
  let checkingAchievements = false;
  let lastActivityAt = Date.now();

  function saveState() {
    try {
      localStorage.setItem(currentSaveKey(), JSON.stringify(state));
    } catch (error) {
      showToast('Не удалось сохранить прогресс в браузере', 'bad');
    }
  }

  function expireAuthSession() {
    if (!auth.username && !auth.session) return;
    saveState();
    auth = { username:'', session:'' };
    saveAuth();
    social = { users:[], friends:[], chats:{}, contacts:[], incoming:[], outgoing:[], sendCodes:{}, friendCode:'', sendCode:'', raid:null };
    saveSocialCache();
    ui.socialFriend = '';
    state = loadState();
    ensureDaily(); ensureRaid(); ensureCode(); ensureFlame(); applyUiSettings();
    closeModal();
    refresh();
    const now = Date.now();
    if (now - sessionNoticeAt > 3000) {
      sessionNoticeAt = now;
      showToast('Сессия устарела. Войди в аккаунт заново', 'bad');
    }
  }

  function readProfileImage(file) {
    return new Promise((resolve, reject) => {
      if (!file) { resolve(''); return; }
      if (!/^image\//.test(file.type)) { reject(new Error('Нужен файл изображения')); return; }
      if (file.size > 8 * 1024 * 1024) { reject(new Error('Фото слишком большое')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Не удалось прочитать фото'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('Не удалось открыть фото'));
        image.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 256;
          canvas.height = 256;
          const ctx = canvas.getContext('2d');
          const side = Math.min(image.width, image.height);
          ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        image.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  async function apiRequest(path, options) {
    const opts = options || {};
    const headers = Object.assign({}, opts.headers || {});
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (auth.username && auth.session) {
      headers['X-Username'] = auth.username;
      headers['X-Session'] = auth.session;
    }
    const response = await fetch(API_URL + path, { method: opts.method || 'GET', headers, body: opts.body });
    let payload;
    try { payload = await response.json(); } catch (error) { payload = { ok:false, error:'Сервер вернул некорректный ответ' }; }
    if (!response.ok || !payload.ok) {
      if (response.status === 401 && payload.error === 'Нужно войти') {
        expireAuthSession();
        const error = new Error('Сессия устарела. Войди в аккаунт заново');
        error.sessionExpired = true;
        throw error;
      }
      const error = new Error(payload.error || ('Ошибка сервера ' + response.status));
      error.code = payload.code || '';
      error.payload = payload;
      throw error;
    }
    return payload;
  }

  async function validateSession() {
    if (!auth.username || !auth.session) return false;
    try {
      const response = await fetch(API_URL + '/api/auth/check', {
        headers: { 'X-Username': auth.username, 'X-Session': auth.session }
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.username !== auth.username) {
        expireAuthSession();
        return false;
      }
      if (payload.adminInfinite) state.adminInfinite = true;
      auth.isAdmin = Boolean(payload.isAdmin || payload.adminInfinite);
      auth.profile = payload.profile || auth.profile || null;
      saveAuth();
      return true;
    } catch (error) {
      return false;
    }
  }

  function renderSocial() {
    const logged = Boolean(auth.username && auth.session);
    if (!logged) {
      $('#view-social').innerHTML = '<div class="page-head"><div><p class="kicker">СОЦИАЛЬНЫЙ МОДУЛЬ</p><h2>Друзья</h2><p>Войди в аккаунт, чтобы добавлять друзей, отправлять сообщения и зажигать огонёк вместе.</p></div></div><section class="panel panel-pad"><button class="btn primary" type="button" data-act="account">Войти или создать аккаунт</button></section>';
      return;
    }
    const accounts = social.users || [];
    const users = (social.contacts || []).filter((name) => name !== auth.username && accounts.includes(name));
    const incoming = (social.incoming || []).filter((name) => name !== auth.username && accounts.includes(name));
    const outgoing = (social.outgoing || []).filter((name) => name !== auth.username && accounts.includes(name));
    const friends = social.friends || [];
    const friendName = ui.socialFriend && users.includes(ui.socialFriend) ? ui.socialFriend : (users[0] || '');
    if (friendName && ui.socialFriend !== friendName) ui.socialFriend = friendName;
    const chats = social.chats || {};
    const messages = chats[friendName] || [];
    const userButtons = users.map((name) => {
      const streak = friends.find((item) => item.username === name);
      return '<button class="social-user ' + (friendName === name ? 'active' : '') + '" type="button" data-act="social-select" data-friend="' + esc(name) + '"><div><b>' + esc(name) + '</b><span>' + (streak ? '🔥 ' + streak.count + ' · огонёк' : 'Написать первым') + '</span></div></button>';
    }).join('');
    let lastFrom = '';
    const chatHtml = messages.map((item) => {
      const mine = item.from === auth.username;
      const showName = !mine && item.from !== lastFrom;
      lastFrom = item.from;
      return '<div class="chat-msg ' + (mine ? 'mine' : '') + '">' + (showName ? '<b>' + esc(item.from) + '</b>' : '') + '<span>' + esc(item.text) + '</span><small>' + new Date(item.at).toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' }) + '</small></div>';
    }).join('');
    const requestsHtml = (incoming.length || outgoing.length)
      ? '<section class="panel panel-pad" style="margin-top:12px"><div class="panel-head"><h3>Заявки</h3><span>' + incoming.length + '</span></div>' +
        (incoming.map((name) => '<div class="admin-user-row"><div class="admin-user-main"><b>' + esc(name) + '</b><span>хочет добавить тебя в друзья</span></div><div class="hero-actions"><button class="btn primary" type="button" data-act="social-request-accept" data-from="' + esc(name) + '">Принять</button><button class="btn danger" type="button" data-act="social-request-decline" data-from="' + esc(name) + '">Отклонить</button></div></div>').join('') || '') +
        (outgoing.map((name) => '<div class="admin-user-row"><div class="admin-user-main"><b>' + esc(name) + '</b><span>заявка отправлена</span></div></div>').join('') || '') + '</section>'
      : '';
    $('#view-social').innerHTML = '<div class="page-head"><div><p class="kicker">СОЦИАЛЬНЫЙ МОДУЛЬ</p><h2>Друзья и чат</h2><p>Добавляй друга по его коду — ему придёт заявка. После принятия сообщения и огонёк доступны обоим.</p></div><div class="head-meta"><span class="chip cyan">ВЫ: ' + esc(auth.username) + '</span><span class="chip amber">ДРУЗЕЙ ' + friends.length + '</span></div></div>' +
      '<section class="panel panel-pad"><div class="panel-head"><h3>Мой код друга</h3><span>ПЕРЕДАЙ ДРУГУ</span></div><div class="social-form"><span class="chip">Код друга: <b>' + esc(social.friendCode || '—') + '</b></span><button class="btn" type="button" data-act="social-copy-codes">Скопировать</button></div></section>' + requestsHtml +
      '<div class="social-grid"><section class="panel panel-pad social-list"><div class="panel-head"><h3>Друзья</h3><span>' + users.length + '</span></div>' + (userButtons || '<div class="empty">Пока нет друзей. Добавь игрока по коду друга.</div>') +
      '<form class="social-form" data-form="social-add"><input name="friendCode" maxlength="32" placeholder="Код друга" aria-label="Код друга"><input name="friend" maxlength="24" placeholder="Имя игрока" aria-label="Имя игрока"><button class="btn" type="submit">Отправить заявку</button></form></section>' +
      '<section class="panel panel-pad chat-panel"><div class="panel-head"><h3>' + (friendName ? esc(friendName) : 'Чат') + '</h3><span>LIVE</span></div>' +
      '<div class="chat-log">' + (chatHtml || '<div class="empty">Сообщений пока нет.</div>') + '</div>' +
      (friendName ? '<div class="hero-actions"><button class="btn primary" type="button" data-act="social-flame" data-friend="' + esc(friendName) + '">Зажечь огонёк 🔥</button></div><form class="social-form" data-form="social-message" autocomplete="off"><input name="message" maxlength="500" placeholder="Написать сообщение" aria-label="Сообщение" autocomplete="off" autofocus><button class="btn primary" type="submit">Отправить</button></form>' : '') + '</section></div>';
    const chatLog = $('#view-social .chat-log');
    if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
  }

  async function openAccount(recovery) {
    if (auth.username && auth.session) {
      let adminBlock = '';
      if (auth.isAdmin || state.adminInfinite) {
        const users = await adminUsers();
        const renderUser = (user) => '<div class="admin-user-row"><div class="admin-user-main"><b>' + esc(user.username) + '</b><span>' + (user.online ? 'в сети' : 'не в сети') + (user.lastSeen ? ' · ' + new Date(user.lastSeen).toLocaleString('ru-RU') : '') + '</span></div><div class="hero-actions">' + ((user.isAdmin || user.adminInfinite) ? '<span class="chip green">АДМИН</span><button class="btn danger" type="button" data-act="admin-revoke-user" data-username="' + esc(user.username) + '">Снять</button>' : '<button class="btn" type="button" data-act="admin-grant-user" data-username="' + esc(user.username) + '">Назначить</button>') + '</div></div>';
        const online = users.filter((user) => user.online);
        const offline = users.filter((user) => !user.online);
        adminBlock = '<div class="panel panel-pad" style="margin-top:12px"><div class="panel-head"><h3>Онлайн</h3><span>' + online.length + '</span></div><div class="history-list">' + (online.map(renderUser).join('') || '<div class="empty">Сейчас никого нет в сети.</div>') + '</div></div>' +
          '<div class="panel panel-pad" style="margin-top:12px"><div class="panel-head"><h3>Не в сети</h3><span>' + offline.length + '</span></div><div class="history-list">' + (offline.map(renderUser).join('') || '<div class="empty">Все игроки онлайн.</div>') + '</div></div>' +
          '<div class="panel panel-pad" style="margin-top:12px"><div class="panel-head"><h3>Назначить админом</h3><span>по логину</span></div><form class="social-form" data-form="admin-grant"><input name="username" maxlength="24" placeholder="Логин игрока" aria-label="Логин игрока"><button class="btn primary" type="submit">Назначить</button></form></div>';
      }
      const profile = auth.profile || {};
      const profilePreview = profile.avatar
        ? '<img class="profile-avatar-preview" src="' + esc(profile.avatar) + '" alt="">'
        : '<span class="profile-avatar-preview empty-avatar">' + esc((auth.username || 'О').charAt(0).toUpperCase()) + '</span>';
      const profileBlock = '<div class="panel panel-pad" style="margin-top:12px"><div class="panel-head"><h3>Профиль</h3><span>ФОТО И О СЕБЕ</span></div>' +
        '<div class="profile-editor"><div class="profile-avatar-wrap">' + profilePreview +
        '<label class="btn" for="profileAvatar">Загрузить фото</label><input id="profileAvatar" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>' +
        (profile.avatar ? '<button class="btn danger" type="button" data-act="profile-avatar-clear">Удалить фото</button>' : '') +
        '</div><div class="field"><label for="profileBio">О себе</label><textarea id="profileBio" maxlength="160" placeholder="Коротко о себе">' + esc(profile.bio || '') + '</textarea></div></div>' +
        '<div class="form-actions"><button class="btn primary" type="button" data-act="profile-save">Сохранить профиль</button></div></div>';
      openModal('<h2 id="modalTitle">Аккаунт</h2><p class="lead">Вы вошли как <b>' + esc(auth.username) + '</b>. Прогресс этого аккаунта хранится отдельно от гостевого.</p>' +
        '<div class="modal-note">Код друга: <b>' + esc(social.friendCode || '—') + '</b></div>' + profileBlock + adminBlock +
        '<div class="form-actions"><button class="btn primary" type="button" data-act="social">Друзья и чат</button><button class="btn danger" type="button" data-act="account-logout">Выйти</button></div>');
      return;
    }
    const recoveryFields = recovery
      ? '<div class="field"><label for="authAdminCode">Код подтверждения</label><input id="authAdminCode" maxlength="32" autocomplete="off"></div><div class="field"><label for="authNewPassword">Новый пароль (не обязательно)</label><input id="authNewPassword" type="password" maxlength="64" autocomplete="new-password" placeholder="если хочешь сменить"></div>'
      : '';
    openModal('<h2 id="modalTitle">Аккаунт</h2><p class="lead">Создай уникальный логин и пароль.</p><div class="field"><label for="authUsername">Логин</label><input id="authUsername" maxlength="24" autocomplete="username" placeholder="например, grom" value="' + esc(recovery ? 'admin' : '') + '"></div><div class="field"><label for="authPassword">Пароль</label><input id="authPassword" type="password" maxlength="64" autocomplete="current-password" placeholder="не менее 3 символов"></div>' + recoveryFields + '<div class="form-actions"><button class="btn primary" type="button" data-act="account-register">Создать</button><button class="btn" type="button" data-act="account-login">Войти</button></div><div class="modal-note">Логин уникален. Один и тот же логин не может занять другой игрок.</div>');
  }

  async function submitAuth(mode) {
    const usernameInput = $('#authUsername');
    const passwordInput = $('#authPassword');
    const codeInput = $('#authAdminCode');
    const newPasswordInput = $('#authNewPassword');
    const username = usernameInput ? usernameInput.value.trim() : '';
    const password = passwordInput ? passwordInput.value : '';
    const adminCode = codeInput ? codeInput.value.trim().toUpperCase() : '';
    const newPassword = newPasswordInput ? newPasswordInput.value : '';
    if (username.length < 3 || (password.length < 3 && !adminCode)) { showToast('Логин и пароль от 3 символов', 'bad'); return; }
    if (mode === 'register' && username.toLowerCase().includes('admin')) { showToast('Имя admin запрещено', 'bad'); return; }
    try {
      saveState();
      const body = { username, password };
      if (adminCode) body.adminCode = adminCode;
      if (newPassword) body.newPassword = newPassword;
      const payload = await apiRequest('/api/auth/' + (mode === 'register' ? 'register' : 'login'), { method:'POST', body:JSON.stringify(body) });
      auth = { username: payload.username, session: payload.session, isAdmin: Boolean(payload.isAdmin || payload.adminInfinite), profile: payload.profile || null };
      saveAuth();
      social.friendCode = payload.friendCode || '';
      social.sendCode = payload.sendCode || '';
      saveSocialCache();
      state = loadState();
      state.name = payload.username;
      state.adminInfinite = Boolean(payload.adminInfinite);
      state.onboarded = true;
      ensureDaily(); ensureRaid(); ensureCode(); ensureFlame(); applyUiSettings();
      closeModal();
      refresh();
      showToast(mode === 'register' ? 'Аккаунт создан' : 'Вход выполнен', 'good');
      syncSocial();
    } catch (error) {
      if (error && error.code === 'ADMIN_CODE_REQUIRED') {
        openAccount(true);
        return;
      }
      if (!error.sessionExpired) showToast(error.message, 'bad');
    }
  }

  async function logoutAccount() {
    try { await apiRequest('/api/auth/logout', { method:'POST' }); } catch (error) { /* ignore */ }
    saveState();
    auth = { username:'', session:'' };
    saveAuth();
    state = loadState();
    ensureDaily(); ensureRaid(); ensureCode(); ensureFlame(); applyUiSettings();
    closeModal();
    refresh();
    showToast('Вы вышли из аккаунта', 'good');
  }

  async function saveProfile() {
    const bioInput = $('#profileBio');
    const avatarInput = $('#profileAvatar');
    const bio = bioInput ? bioInput.value.trim().slice(0, 160) : '';
    let avatar = auth.profile && auth.profile.avatar ? auth.profile.avatar : '';
    if (ui.profileAvatarRemove) avatar = '';
    else if (ui.profileAvatarDraft || (avatarInput && avatarInput.files && avatarInput.files[0])) {
      try { avatar = await readProfileImage(ui.profileAvatarDraft || avatarInput.files[0]); }
      catch (error) { showToast(error.message, 'bad'); return; }
    }
    try {
      const payload = await apiRequest('/api/profile/update', { method:'POST', body:JSON.stringify({ avatar, bio }) });
      auth.profile = payload.profile || null;
      ui.profileAvatarDraft = null;
      ui.profileAvatarRemove = false;
      saveAuth();
      renderHeader();
      openAccount();
      showToast('Профиль сохранён', 'good');
    } catch (error) {
      if (!error.sessionExpired) showToast(error.message, 'bad');
    }
  }

  async function adminGrant(target) {
    const username = cleanDisplayName(target);
    if (!username) { showToast('Введи логин игрока', 'bad'); return; }
    const code = window.prompt('Код для назначения админа');
    if (code === null) return;
    try {
      const payload = await apiRequest('/api/admin/grant', { method:'POST', body:JSON.stringify({ username, code: String(code).trim() }) });
      if (payload.username === auth.username) {
        auth.isAdmin = true;
        saveAuth();
        state.adminInfinite = true;
        saveState();
      }
      showToast('Игрок ' + payload.username + ' назначен', 'good');
      if (ui.modal) openAccount();
      syncSocial(true);
    } catch (error) {
      if (!error.sessionExpired) showToast(error.message, 'bad');
    }
  }

  async function adminRevoke(target) {
    const username = cleanDisplayName(target);
    if (!username) { showToast('Введи логин игрока', 'bad'); return; }
    const code = window.prompt('Код для снятия админа');
    if (code === null) return;
    try {
      const payload = await apiRequest('/api/admin/revoke', { method:'POST', body:JSON.stringify({ username, code: String(code).trim() }) });
      if (payload.username === auth.username) {
        auth.isAdmin = false;
        saveAuth();
        state.adminInfinite = false;
        saveState();
      }
      showToast('С игрока ' + payload.username + ' снят админ', 'good');
      if (ui.modal) openAccount();
      syncSocial(true);
    } catch (error) {
      if (!error.sessionExpired) showToast(error.message, 'bad');
    }
  }

  async function adminUsers() {
    try {
      const payload = await apiRequest('/api/admin/users');
      return Array.isArray(payload.users) ? payload.users : [];
    } catch (error) {
      if (!error.sessionExpired) showToast(error.message, 'bad');
      return [];
    }
  }

  async function socialAddContact(friendCode, name) {
    const code = String(friendCode || '').trim().toUpperCase();
    const friendName = cleanDisplayName(name);
    if (!code) { showToast('Введи код друга', 'bad'); return; }
    if (code === ADMIN_CODE && !friendName) { showToast('Введи имя игрока', 'bad'); return; }
    try {
      const payload = await apiRequest('/api/social/contact', { method:'POST', body:JSON.stringify({ friendCode: code, friend: friendName, proofCode: code === ADMIN_CODE ? code : '' }) });
      if (payload.mutual || payload.already) ui.socialFriend = payload.friend || '';
      await syncSocial(true);
      showToast(payload.request ? 'Заявка отправлена: ' + payload.friend : payload.pending ? 'Заявка уже отправлена: ' + payload.friend : payload.already ? 'Уже в друзьях: ' + payload.friend : 'Друзья: ' + payload.friend, 'good');
    } catch (error) { if (!error.sessionExpired) showToast(error.message, 'bad'); }
  }

  function applyFlameResult(friend, count) {
    if (!social.friends) social.friends = [];
    const index = social.friends.findIndex((item) => item.username === friend);
    const entry = { username: friend, count: count || 1, lastDay: new Date().toISOString().slice(0, 10) };
    if (index >= 0) social.friends[index] = entry;
    else social.friends.push(entry);
    saveSocialCache();
    if (ui.view === 'social') renderView('social');
  }

  async function socialFlame(friend) {
    if (!friend) return;
    try {
      const payload = await apiRequest('/api/social/flame', { method:'POST', body:JSON.stringify({ friend }) });
      applyFlameResult(friend, payload.count);
      showToast(payload.already ? 'Огонёк уже зажжён сегодня' : 'Огонёк зажжён: ' + payload.count, 'good');
    } catch (error) { if (!error.sessionExpired) showToast(error.message, 'bad'); }
  }

  async function socialMessage(friend, text) {
    const clean = String(text || '').trim().slice(0, 500);
    if (!friend || !clean) return;
    if (!social.chats) social.chats = {};
    if (!social.chats[friend]) social.chats[friend] = [];
    const pending = { from: auth.username, text: clean, at: Date.now(), pending: true };
    social.chats[friend].push(pending);
    saveSocialCache();
    if (ui.view === 'social') renderView('social');
    try {
      const payload = await apiRequest('/api/social/message', { method:'POST', body:JSON.stringify({ friend, text:clean }) });
      const list = social.chats[friend] || [];
      const index = list.indexOf(pending);
      if (index >= 0) list[index] = payload.message || { from: auth.username, text: clean, at: Date.now() };
      saveSocialCache();
      if (ui.view === 'social') renderView('social');
    } catch (error) {
      const list = social.chats[friend] || [];
      const index = list.indexOf(pending);
      if (index >= 0) list.splice(index, 1);
      saveSocialCache();
      if (ui.view === 'social') renderView('social');
      if (!error.sessionExpired) showToast(error.message, 'bad');
    }
  }

  async function syncSocial(quiet) {
    if (!auth.username || !auth.session) return false;
    try {
      const payload = await apiRequest('/api/social/state');
      const previous = JSON.stringify({ users: social.users, friends: social.friends, chats: social.chats, contacts: social.contacts, incoming: social.incoming, outgoing: social.outgoing, raid: social.raid });
      social = { users: payload.users || [], friends: payload.friends || [], chats: payload.chats || {}, contacts: payload.contacts || [], incoming: payload.incoming || [], outgoing: payload.outgoing || [], sendCodes: social.sendCodes || {}, friendCode: payload.friendCode || '', sendCode: payload.sendCode || '', raid: payload.raid || null };
      saveSocialCache();
      const current = JSON.stringify({ users: social.users, friends: social.friends, chats: social.chats, contacts: social.contacts, incoming: social.incoming, outgoing: social.outgoing, raid: social.raid });
      const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (ui.view === 'social' && (quiet !== true || current !== previous)) {
        const chatLog = document.querySelector('#view-social .chat-log');
        const stickToBottom = !chatLog || (chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 80);
        const messageInput = document.querySelector('[data-form="social-message"] input[name="message"]');
        const activeMessage = document.activeElement === messageInput;
        const draft = activeMessage && messageInput ? messageInput.value : null;
        const caret = activeMessage && messageInput ? messageInput.selectionStart : null;
        renderView('social');
        const nextInput = document.querySelector('[data-form="social-message"] input[name="message"]');
        if (nextInput && draft !== null) {
          nextInput.value = draft;
          if (caret !== null) { try { nextInput.setSelectionRange(caret, caret); } catch (e) {} }
          nextInput.focus({ preventScroll: true });
        }
        const nextChatLog = document.querySelector('#view-social .chat-log');
        if (nextChatLog && stickToBottom) nextChatLog.scrollTop = nextChatLog.scrollHeight;
      }
      if (ui.view === 'raid' && !typing && (quiet !== true || current !== previous)) renderView('raid');
      return true;
    } catch (error) {
      if (quiet !== true && !error.sessionExpired) showToast('Не удалось обновить друзей: ' + error.message, 'bad');
      return false;
    }
  }

  async function createRaidGroup() {
    if (!auth.username || !auth.session) { showToast('Войди в аккаунт, чтобы создать группу', 'bad'); return; }
    try {
      const payload = await apiRequest('/api/raid/create', { method:'POST', body:JSON.stringify({}) });
      social.raid = payload.raid;
      saveSocialCache();
      renderView('raid');
      showToast('Группа создана. Позови второго игрока по коду.', 'good');
    } catch (error) { if (!error.sessionExpired) showToast(error.message, 'bad'); }
  }

  async function joinRaidGroup(code) {
    if (!auth.username || !auth.session) { showToast('Войди в аккаунт, чтобы войти в группу', 'bad'); return; }
    try {
      const payload = await apiRequest('/api/raid/join', { method:'POST', body:JSON.stringify({ code }) });
      social.raid = payload.raid;
      saveSocialCache();
      renderView('raid');
      showToast('Ты в группе. Рейд начинается с двух игроков.', 'good');
    } catch (error) { if (!error.sessionExpired) showToast(error.message, 'bad'); }
  }

  async function leaveRaidGroup() {
    try {
      await apiRequest('/api/raid/leave', { method:'POST', body:JSON.stringify({}) });
      social.raid = null;
      saveSocialCache();
      renderView('raid');
      showToast('Ты покинул группу', 'good');
    } catch (error) { if (!error.sessionExpired) showToast(error.message, 'bad'); }
  }

  async function groupRaidStrike() {
    const group = social.raid;
    if (!group) { showToast('Сначала создай группу или войди по коду', 'bad'); return; }
    if (group.members.length < group.minPlayers) { showToast('Для удара нужно минимум 2 игрока', 'bad'); return; }
    if (group.bossHp <= 0) { showToast('Босс уже повержен. Забери награду.', 'bad'); return; }
    if (group.me.strikesUsed >= 3) { showToast('Твои удары на сегодня исчерпаны', 'bad'); return; }
    if (!state.adminInfinite && state.energy < 5) { showToast('Для удара нужно 5 энергии', 'bad'); return; }
    ensureDaily();
    try {
      const payload = await apiRequest('/api/raid/strike', { method:'POST', body:JSON.stringify({ power: { str: state.attrs.str, end: state.attrs.end, level: state.level } }) });
      if (!state.adminInfinite) state.energy -= 5;
      social.raid = payload.raid;
      saveSocialCache();
      addLog('Групповой рейд: твой удар ' + payload.damage + ' урона. HP босса ' + payload.raid.bossHp + '.');
      gainXp(80, 'Удар по групповому рейду', { quiet: true, coinBonus: 12 });
      touchDay();
      checkAchievements();
      saveState();
      renderView('raid');
      showToast(payload.defeated ? 'Босс повержен! Забери награду.' : 'Удар: ' + payload.damage + ' урона', 'good');
    } catch (error) { if (!error.sessionExpired) showToast(error.message, 'bad'); }
  }

  async function groupRaidClaim() {
    const group = social.raid;
    if (!group || group.bossHp > 0) { showToast('Сначала победи босса', 'bad'); return; }
    if (group.me.claimed) { showToast('Награда уже получена', 'bad'); return; }
    if (group.me.damage <= 0) { showToast('Ты не нанёс урон боссу', 'bad'); return; }
    try {
      const payload = await apiRequest('/api/raid/claim', { method:'POST', body:JSON.stringify({}) });
      social.raid = payload.raid;
      saveSocialCache();
      state.stats.raids += 1;
      state.sp += payload.reward.sp;
      state.coins = (state.coins || 0) + payload.reward.coins;
      state.maxHp += payload.reward.maxHp;
      state.hp = state.maxHp;
      addLog('Награда группового рейда: +' + payload.reward.xp + ' XP, +' + payload.reward.coins + ' монет, +' + payload.reward.sp + ' SP, +' + payload.reward.maxHp + ' MAX HP.');
      gainXp(payload.reward.xp, 'Награда группового рейда', { coinBonus: 40 });
      checkAchievements();
      saveState();
      renderView('raid');
      showToast('Награда группового рейда получена', 'good');
    } catch (error) { if (!error.sessionExpired) showToast(error.message, 'bad'); }
  }

  function addLog(text) {
    state.log.unshift({ t: Date.now(), text });
    state.log = state.log.slice(0, 60);
  }

  function showToast(message, type = '') {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.className = 'toast show' + (type ? ' ' + type : '');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.className = 'toast' + (type ? ' ' + type : '');
    }, 2800);
  }

  function ensureDaily() {
    const today = todayKey();
    if (state.daily.date !== today) {
      state.daily = defaultDaily();
      state.energy = state.maxEnergy;
      addLog('Новый день. Энергия восстановлена.');
    }
  }

  function touchDay() {
    ensureDaily();
    const today = todayKey();
    if (state.lastActive === today) return;
    state.streak = state.lastActive === yesterdayKey() ? state.streak + 1 : 1;
    state.lastActive = today;
    state.maxStreak = Math.max(state.maxStreak || 0, state.streak);
  }

  function ensureFlame() {
    if (!state.flame || typeof state.flame !== 'object') {
      state.flame = { count: 0, lastClaim: null, milestones: [] };
    }
    state.flame.count = Math.max(0, Math.floor(Number(state.flame.count) || 0));
    if (!state.flame.lastClaim) state.flame.lastClaim = null;
    if (!Array.isArray(state.flame.milestones)) state.flame.milestones = [];
  }

  function flameClaimedToday() {
    ensureFlame();
    return state.flame.lastClaim === todayKey();
  }

  function flameNextMilestone() {
    ensureFlame();
    return FLAME_MILESTONES.find((milestone) => !state.flame.milestones.includes(milestone.count)) || null;
  }

  function flameRewardText(rewards) {
    const parts = [];
    if (rewards.sp) parts.push('+' + rewards.sp + ' очк. навыков');
    if (rewards.maxEnergy) parts.push('+' + rewards.maxEnergy + ' к макс. энергии');
    if (rewards.maxHp) parts.push('+' + rewards.maxHp + ' к макс. HP');
    if (rewards.title) parts.push('титул «' + rewards.title + '»');
    return parts.join(', ');
  }

  function applyFlameMilestone(milestone) {
    const rewards = milestone.rewards || {};
    if (rewards.sp) state.sp += rewards.sp;
    if (rewards.maxHp) {
      state.maxHp += rewards.maxHp;
      state.hp = Math.min(state.maxHp, state.hp + rewards.maxHp);
    }
    if (rewards.maxEnergy) {
      state.maxEnergy += rewards.maxEnergy;
      state.energy = state.maxEnergy;
    }
    if (rewards.title) {
      if (!state.titles.includes(rewards.title)) state.titles.push(rewards.title);
      state.title = rewards.title;
    }
    state.flame.milestones.push(milestone.count);
    const label = flameRewardText(rewards);
    addLog('Огонёк ' + milestone.count + ': бонус — ' + label + '.');
    return label;
  }

  function claimFlame() {
    ensureDaily();
    ensureFlame();
    if (state.flame.lastClaim === todayKey()) {
      showToast('Огонёк за сегодня уже получен');
      return;
    }
    if (!getDailyQuestProgress().some((quest) => quest.done)) {
      showToast('Сначала выполни хотя бы одну задачу дня', 'bad');
      return;
    }
    state.flame.count += 1;
    state.flame.lastClaim = todayKey();
    touchDay();
    const bonuses = [];
    FLAME_MILESTONES.forEach((milestone) => {
      if (state.flame.count >= milestone.count && !state.flame.milestones.includes(milestone.count)) {
        const label = applyFlameMilestone(milestone);
        if (label) bonuses.push('Огонёк ' + milestone.count + ': ' + label);
      }
    });
    addLog('Огонёк дня получен. Всего огоньков: ' + state.flame.count + '.');
    checkAchievements();
    saveState();
    refresh();
    if (bonuses.length) showToast('Огонёк +1. Бонус: ' + bonuses.join(' · '), 'good');
    else showToast('Огонёк +1 · всего ' + state.flame.count, 'good');
  }

  function ensureRaid() {
    const week = weekKey();
    const targetMax = raidMaxHp(state.level);
    if (state.raid.week !== week || !state.raid.maxHp) {
      const boss = RAID_BOSSES[hashStr(week) % RAID_BOSSES.length];
      state.raid = {
        week,
        bossName: boss.name,
        bossSym: boss.sym,
        bossHp: targetMax,
        maxHp: targetMax,
        strikesUsed: 0,
        lastDay: todayKey(),
        damage: 0,
        claimed: false
      };
    } else if (state.raid.maxHp < targetMax) {
      const missing = targetMax - state.raid.maxHp;
      state.raid.maxHp = targetMax;
      if (!state.raid.claimed && state.raid.bossHp > 0) state.raid.bossHp = Math.min(targetMax, state.raid.bossHp + missing);
    }
    if (state.raid.lastDay !== todayKey()) {
      state.raid.strikesUsed = 0;
      state.raid.lastDay = todayKey();
    }
    state.raid.bossHp = clamp(state.raid.bossHp, 0, state.raid.maxHp);
  }

  function gainXp(amount, reason, options = {}) {
    if (!amount || amount < 0) return;
    ensureDaily();
    let finalAmount = Math.max(1, Math.round(amount));
    const fighter = activeFighter();
    if (fighter && fighter.bonus && fighter.bonus.xp) finalAmount = Math.max(1, Math.round(finalAmount * fighter.bonus.xp));
    if (!options.noBoost && state.boosts && state.boosts.xp2 > 0) {
      finalAmount *= 2;
      state.boosts.xp2 -= 1;
      addLog('Буст x2 XP сработал. Осталось: ' + state.boosts.xp2 + '.');
    }
    state.daily.xpEarned = Number(state.daily.xpEarned || 0) + finalAmount;
    const coinsGain = Math.max(1, Math.floor(finalAmount / 10)) + (options.coinBonus || 0);
    state.coins = (state.coins || 0) + coinsGain;
    state.passXp = (state.passXp || 0) + finalAmount;
    let levelUps = 0;
    if (state.level < MAX_LEVEL) {
      state.xp += finalAmount;
      while (state.level < MAX_LEVEL && state.xp >= xpNeeded(state.level)) {
        state.xp -= xpNeeded(state.level);
        state.level += 1;
        state.maxHp += 6;
        state.hp = state.maxHp;
        if (state.level % 2 === 0) state.maxEnergy += 1;
        state.energy = state.maxEnergy;
        state.sp += 1;
        levelUps += 1;
      }
    }
    if (state.level >= MAX_LEVEL) state.xp = 0;
    if (levelUps > 0) {
      addLog('Достигнут уровень ' + state.level + '. Система усилила носителя.');
      showToast(state.level >= MAX_LEVEL ? 'МАКСИМАЛЬНЫЙ УРОВЕНЬ: 100' : 'Новый уровень: ' + state.level, 'good');
    }
    if (!options.quiet) showToast('+' + finalAmount + ' XP · +' + coinsGain + ' мон. · ' + reason);
    if (!options.noAchievements) checkAchievements();
  }

  function checkAchievements() {
    if (checkingAchievements) return;
    checkingAchievements = true;
    const unlocked = [];
    ACHIEVEMENTS.forEach((achievement) => {
      if (!state.achievements.includes(achievement.id) && achievement.check(state)) {
        state.achievements.push(achievement.id);
        unlocked.push(achievement);
      }
    });
    checkingAchievements = false;
    unlocked.forEach((achievement) => {
      state.sp += 1;
      gainXp(70, 'Достижение: ' + achievement.name, { quiet: true, noAchievements: true });
      showToast('Достижение: ' + achievement.name, 'good');
      addLog('Достижение «' + achievement.name + '» открыто. +1 очко навыка.');
    });
    if (unlocked.length) saveState();
  }

  function attrRow(key) {
    return '<div class="attr" style="--accent:' + ATTRS[key].color + '">' +
      '<span class="attr-name">' + ATTRS[key].short + '</span>' +
      '<div><div class="attr-val"><span>' + state.attrs[key] + '</span></div>' +
      '<div class="attr-bar"><i style="width:' + clamp(state.attrs[key] * 4, 6, 100) + '%"></i></div></div>' +
      '<button class="mini-plus" type="button" data-act="add-attr" data-attr="' + key + '" ' + (state.sp <= 0 ? 'disabled' : '') + ' aria-label="Увеличить ' + ATTRS[key].name + '">+</button>' +
      '</div>';
  }

  function getDailyQuestProgress() {
    return [
      { id: 'workout', label: 'Тренировка', done: state.daily.exercises.length > 0, value: state.daily.exercises.length, target: 1, xp: 20, text: 'Заверши одно упражнение' },
      { id: 'code', label: 'Код', done: state.daily.challenges.length > 0, value: state.daily.challenges.length, target: 1, xp: 25, text: 'Реши одну задачу' },
      { id: 'words', label: 'Слова', done: state.daily.words >= 5, value: state.daily.words, target: 5, xp: 20, text: 'Выучи 5 слов' },
      { id: 'habits', label: 'Привычки', done: state.daily.habitIds.length >= 2, value: state.daily.habitIds.length, target: 2, xp: 20, text: 'Отметь две привычки' }
    ];
  }

  function allHabitsDone() {
    return state.habits.length > 0 && state.habits.every((habit) => (habit.days || []).includes(todayKey()));
  }

  function lastSevenKeys() {
    return [-6, -5, -4, -3, -2, -1, 0].map((offset) => dayOffsetKey(offset));
  }

  function streakDots(days) {
    return lastSevenKeys().map((key) => '<i class="' + ((days || []).includes(key) ? 'on' : '') + '"></i>').join('');
  }

  function currentBoss() {
    return BOSSES.find((boss) => !state.bosses[boss.id]) || BOSSES[BOSSES.length - 1];
  }

  function bossUnlocked(boss) {
    return state.level >= boss.level;
  }

  function bossDefeated(id) {
    return Boolean(state.bosses[id] && state.bosses[id].defeated);
  }

  function passUnlocked(tier) {
    return (state.passXp || 0) >= tier.tier * PASS_STEP;
  }

  function ensureLangData() {
    if (LANG_DATA.loaded || LANG_DATA.loading) return LANG_DATA.loading || Promise.resolve();
    LANG_DATA.loading = fetch(WORDS_URL)
      .then((response) => {
        if (!response.ok) throw new Error('language words unavailable');
        return response.json();
      })
      .then((payload) => {
        if (!payload || typeof payload !== 'object') return;
        LANG_DATA.words = payload;
        Object.keys(DECKS).forEach((key) => {
          const rows = payload[key];
          if (!Array.isArray(rows)) return;
          DECKS[key].words = rows.map((row) => ({
            l: row[3],
            word: row[0],
            translation: row[1],
            example: row[2],
            roman: row[4] || ''
          }));
        });
        LANG_DATA.loaded = true;
        if (ui.view === 'learn') renderView('learn');
      })
      .catch(() => {
        Object.keys(DECKS).forEach((key) => {
          if (DECKS[key].words.length) return;
          const fallback = DEFAULT_DECK_WORDS[key] || DEFAULT_DECK_WORDS.en;
          DECKS[key].words = fallback.map((row, index) => ({ l: index < 2 ? 'beginner' : 'intermediate', word: row[0], translation: row[1], example: row[2], roman: '' }));
        });
        LANG_DATA.loaded = true;
        if (ui.view === 'learn') renderView('learn');
      });
    return LANG_DATA.loading;
  }

  function wordsFor(deckKey, level) {
    const deck = DECKS[deckKey] || DECKS.en;
    let list = deck.words.filter((w) => w.l === level);
    if (!list.length) list = deck.words;
    return list;
  }

  function todayWord() {
    const deckKey = state.learn && DECKS[state.learn.lang] ? state.learn.lang : ui.deck;
    const level = state.learn && LEVEL_LABELS[state.learn.level] ? state.learn.level : 'beginner';
    const pool = wordsFor(deckKey, level).filter((item) => !state.wordsKnown.includes(deckKey + ':' + item.word));
    const list = pool.length ? pool : wordsFor(deckKey, level);
    if (!list.length) return { word:'—', translation:'—', example:'Слова загружаются…', roman:'' };
    const index = hashStr(todayKey() + deckKey + level + (ui.wordPage || 0) + state.wordsKnown.length) % list.length;
    return list[index];
  }

  function ensureCode() {
    if (!state.code || typeof state.code !== 'object') state.code = { selectedLang: 'cpp', tier: 'all', page: 0, pageSize: CODE_PAGE_SIZE, solved: {} };
    if (!CODE_LANGUAGES[state.code.selectedLang]) state.code.selectedLang = 'cpp';
    if (!TIER_INFO.some((tier) => tier.key === state.code.tier)) state.code.tier = 'all';
    if (state.code.pageSize !== TASKS_PER_LANGUAGE) state.code.pageSize = CODE_PAGE_SIZE;
    state.code.page = Math.max(0, Math.floor(Number(state.code.page) || 0));
    if (!state.code.solved || typeof state.code.solved !== 'object') state.code.solved = {};
  }

  function challengeDoneToday(id) {
    return state.daily.challenges.includes(id);
  }

  function exerciseDoneToday(id) {
    return state.daily.exercises.includes(id);
  }

  function cleanDisplayName(value) {
    return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  }

  function isForbiddenName(value) {
    return cleanDisplayName(value).toLowerCase().includes(ADMIN_NAME);
  }

  function formatNumber(value) {
    return new Intl.NumberFormat('ru-RU').format(Math.round(value || 0));
  }

  function renderHeader() {
    ensureFlame();
    const maxed = state.level >= MAX_LEVEL;
    const need = xpNeeded(state.level);
    const xpPct = maxed ? 100 : clamp((state.xp / need) * 100, 0, 100);
    const hpPct = clamp((state.hp / state.maxHp) * 100, 0, 100);
    const energyPct = clamp((state.energy / state.maxEnergy) * 100, 0, 100);
    const letter = (state.name || 'О').trim().charAt(0).toUpperCase() || 'О';

    $('#playerLevel').textContent = state.level;
    const avatarBox = $('.avatar');
    const avatarPhoto = auth.profile && auth.profile.avatar ? auth.profile.avatar : '';
    if (avatarBox) {
      let photo = avatarBox.querySelector('.avatar-photo');
      if (avatarPhoto) {
        if (!photo) {
          const oldLetter = avatarBox.querySelector('#avatarLetter');
          if (oldLetter) oldLetter.remove();
          photo = document.createElement('img');
          photo.className = 'avatar-photo';
          photo.alt = '';
          avatarBox.appendChild(photo);
        }
        if (photo.getAttribute('src') !== avatarPhoto) photo.src = avatarPhoto;
      } else {
        if (photo) photo.remove();
        let letterNode = avatarBox.querySelector('#avatarLetter');
        if (!letterNode) {
          letterNode = document.createElement('i');
          letterNode.id = 'avatarLetter';
          avatarBox.appendChild(letterNode);
        }
        letterNode.textContent = letter;
      }
    }
    $('#playerName').textContent = state.name || 'Оператор';
    $('#playerTitle').textContent = state.title || 'Без титула';
    $('#playerRank').textContent = rankFor(state.level);
    $('#xpText').textContent = maxed ? 'МАКС · 100' : Math.floor(state.xp) + ' / ' + need + ' XP';
    $('#xpFill').style.width = xpPct + '%';
    $('#xpFill').title = maxed ? 'Максимальный уровень' : 'До следующего уровня: ' + Math.max(0, need - Math.floor(state.xp)) + ' XP';
    $('#hpText').textContent = Math.ceil(state.hp) + ' / ' + state.maxHp;
    $('#hpBar').firstElementChild.style.width = hpPct + '%';
    $('#energyText').textContent = state.adminInfinite ? ('∞ / ' + state.maxEnergy) : (state.energy + ' / ' + state.maxEnergy);
    $('#energyBar').firstElementChild.style.width = (state.adminInfinite ? 100 : energyPct) + '%';
    $('#streakText').textContent = state.streak + ' дн.';
    const flameText = $('#flameText');
    if (flameText) flameText.textContent = String(state.flame.count);
    const coinsText = $('#coinsText');
    if (coinsText) coinsText.textContent = String(state.coins || 0);
    const fighterName = $('#fighterName');
    if (fighterName) fighterName.textContent = activeFighter().name;
  }

  function renderView(view) {
    const target = view || ui.view;
    if (target !== 'fighter') disposeViewer();
    $$('.view').forEach((section) => {
      section.classList.toggle('active', section.id === 'view-' + target);
    });
    $$('#mainNav button').forEach((button) => {
      button.classList.toggle('active', button.dataset.view === target);
    });
    if (target === 'hub') renderHub();
    if (target === 'train') renderTrain();
    if (target === 'learn') renderLearn();
    if (target === 'boss') renderBoss();
    if (target === 'raid') renderRaid();
    if (target === 'habits') renderHabits();
    if (target === 'shop') renderShop();
    if (target === 'fighter') renderFighter();
    if (target === 'pass') renderPass();
    if (target === 'social') renderSocial();
  }

  function refresh() {
    applyI18n();
    renderHeader();
    renderView(ui.view);
    saveState();
  }

  function switchView(view) {
    const allowed = ['hub', 'train', 'learn', 'boss', 'raid', 'habits', 'shop', 'fighter', 'pass', 'social'];
    if (!allowed.includes(view)) view = 'hub';
    ui.view = view;
    renderHeader();
    renderView(view);
    saveState();
    try {
      history.replaceState(null, '', '#' + view);
    } catch (error) {
      /* ignore */
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderHub() {
    ensureDaily();
    ensureRaid();
    ensureFlame();
    const need = xpNeeded(state.level);
    const xpGoalText = state.level >= MAX_LEVEL
      ? 'МАКС. УРОВЕНЬ'
      : Math.max(0, need - Math.floor(state.xp)) + ' XP до уровня ' + (state.level + 1);
    const quests = getDailyQuestProgress();
    const doneQuests = quests.filter((quest) => quest.done).length;
    const dailyQuestDone = quests.some((quest) => quest.done);
    const flame = state.flame;
    const flameDoneToday = flameClaimedToday();
    const flameNext = flameNextMilestone();
    const flamePct = flameNext ? clamp((flame.count / flameNext.count) * 100, 0, 100) : 100;
    const flameNotice = flameDoneToday
      ? 'Огонёк дня уже в системе'
      : dailyQuestDone
        ? 'Задача дня выполнена. Забери огонёк'
        : 'Выполни задачу дня и зажги огонёк';
    const flameSteps = FLAME_MILESTONES.map((milestone) => {
      const reached = flame.count >= milestone.count;
      const next = flameNext && flameNext.count === milestone.count;
      return '<span class="flame-step ' + (reached ? 'reached' : '') + ' ' + (next ? 'next' : '') + '" title="' + esc(flameRewardText(milestone.rewards)) + '"><b>' + milestone.count + '</b><small>' + milestone.label + '</small></span>';
    }).join('');
    const flameButton = flameDoneToday
      ? '<button class="btn" type="button" disabled>Огонёк получен</button>'
      : '<button class="btn primary" type="button" data-act="flame-claim" ' + (dailyQuestDone ? '' : 'disabled') + '>' + (dailyQuestDone ? 'Забрать огонёк +1' : 'Сначала задача дня') + '</button>';
    const boss = currentBoss();
    const defeatedCount = BOSSES.filter((item) => bossDefeated(item.id)).length;
    const achievements = ACHIEVEMENTS.map((achievement) => {
      const got = state.achievements.includes(achievement.id);
      return '<span class="ach ' + (got ? 'got' : '') + '" title="' + esc(achievement.name) + '"><i>' + achievement.sym + '</i>' + esc(achievement.name) + '</span>';
    }).join('');
    const questHtml = quests.map((quest) => {
      const pct = clamp((quest.value / quest.target) * 100, 0, 100);
      return '<div class="quest ' + (quest.done ? 'done' : '') + '">' +
        '<div class="quest-top"><b>' + quest.label.toUpperCase() + '</b><span class="chip ' + (quest.done ? 'cyan' : '') + '">' + (quest.done ? 'ВЫПОЛНЕНО' : quest.value + ' / ' + quest.target) + '</span></div>' +
        '<h4>' + quest.text + '</h4>' +
        '<div class="meter"><i style="width:' + pct + '%"></i></div>' +
        '<div class="reward"><span>НАГРАДА ЗА АКТИВНОСТЬ</span><span>+' + quest.xp + ' XP</span></div>' +
        '</div>';
    }).join('');
    const logHtml = state.log.length ? state.log.slice(0, 8).map((entry) => {
      const time = new Date(entry.t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      return '<li><time>' + time + '</time><span>' + esc(entry.text) + '</span></li>';
    }).join('') : '<li><time>--:--</time><span>Система ждёт первого действия.</span></li>';
    const bossText = defeatedCount >= BOSSES.length
      ? 'Все стражи повержены. Теперь система проверяет твою устойчивость.'
      : bossUnlocked(boss)
        ? 'Страж доступен. Подготовь HP и энергию, затем начни бой.'
        : 'Страж заблокирован. Нужен уровень ' + boss.level + '.';
    const raidReady = state.raid.bossHp <= 0;

    $('#view-hub').innerHTML = '<section class="panel hero">' +
      '<div class="hero-copy"><p class="kicker">ПРОТОКОЛ РЕАЛЬНОГО ПРОГРЕССА</p>' +
      '<h2>СИСТЕМА<br><span>РОСТА</span></h2>' +
      '<p>Твои настоящие действия становятся опытом. Одно упражнение, одна задача, одно новое слово и одна привычка двигают систему вперёд.</p>' +
      '<p class="note">Лимит: максимум 1000 XP в день. До 1 уровня нужно 5000 XP, до 100 уровня — 10 000 000 XP.</p>' +
      '<div class="hero-actions"><button class="btn primary" type="button" data-view="train">Начать тренировку</button><button class="btn violet" type="button" data-view="learn">Открыть знания</button></div></div>' +
      '<div class="hero-orbit"><div class="orbit a"></div><div class="orbit b"></div><div class="orbit c"><span class="core"></span><span class="sweep"></span><span class="tag"><b>' + state.level + '</b><span>УРОВЕНЬ</span></span></div></div>' +
      '</section>' +
      '<section class="panel flame-panel">' +
      '<div class="flame-orb"><i>✹</i><b>' + flame.count + '</b></div>' +
      '<div class="flame-copy"><p class="kicker">ОГОНЁК ДНЯ</p><h3>' + flameNotice + '</h3>' +
      '<p>Огонёк начисляется раз в день за любую выполненную задачу. На 3, 7, 14, 30, 60 и 100 огоньках система выдаёт бонусы.</p>' +
      '<div class="meter-label"><span>ДО СЛЕДУЮЩЕГО БОНУСА</span><span>' + (flameNext ? flame.count + ' / ' + flameNext.count : 'ВСЕ БОНУСЫ ОТКРЫТЫ') + '</span></div>' +
      '<div class="meter flame"><i style="width:' + flamePct + '%"></i></div>' +
      '<div class="flame-steps">' + flameSteps + '</div></div>' +
      '<div class="flame-action">' + flameButton + '<p>Серия входов: ' + state.streak + ' дн.<br>Максимум огоньков: 100</p></div>' +
      '</section>' +
      '<div class="grid-2"><section class="panel"><div class="panel-head"><h3>Задачи дня</h3><span>' + doneQuests + ' / 4 · ' + xpGoalText + '</span></div><div class="quests">' + questHtml + '</div></section>' +
      '<section class="panel"><div class="panel-head"><h3>Характеристики</h3><span>' + state.sp + ' ОЧК. НАВЫКОВ</span></div><div class="attrs">' + Object.keys(ATTRS).map(attrRow).join('') + '</div></section></div>' +
      '<div class="grid-2"><section class="panel boss-teaser"><div class="teaser-top"><div><p class="kicker">БЛИЖАЙШИЙ СТРАЖ</p><h3>' + esc(boss.name) + '</h3></div><span class="teaser-sym">' + boss.sym + '</span></div>' +
      '<p>' + esc(bossText) + '</p><div class="teaser-meta"><span>УР. ' + boss.level + '</span><span>HP ' + boss.hp + '</span><span>+' + boss.xp + ' XP</span></div>' +
      '<div class="teaser-actions"><button class="btn danger" type="button" data-view="boss">К стражам</button></div></section>' +
      '<section class="panel raid-teaser"><div class="teaser-top"><div><p class="kicker">НЕДЕЛЬНЫЙ РЕЙД</p><h3>' + esc(state.raid.bossName) + '</h3></div><span class="teaser-sym">' + state.raid.bossSym + '</span></div>' +
      '<p>' + (raidReady ? 'Босс повержен. Забери награду отряда.' : 'Совместная вылазка недели. Каждый удар тратит энергию и приближает общую победу.') + '</p>' +
      '<div class="teaser-meta"><span>HP ' + formatNumber(state.raid.bossHp) + ' / ' + formatNumber(state.raid.maxHp) + '</span><span>УДАРЫ ' + (3 - state.raid.strikesUsed) + ' / 3</span></div>' +
      '<div class="teaser-actions"><button class="btn violet" type="button" data-view="raid">Открыть рейд</button></div></section></div>' +
      '<div class="grid-2"><section class="panel"><div class="panel-head"><h3>Журнал системы</h3><span>ПОСЛЕДНИЕ СОБЫТИЯ</span></div><ul class="log">' + logHtml + '</ul></section>' +
      '<section class="panel"><div class="panel-head"><h3>Достижения</h3><span>' + state.achievements.length + ' / ' + ACHIEVEMENTS.length + '</span></div><div class="achievements">' + achievements + '</div>' +
      '<div class="empty">Достижения дают опыт и очки навыков. Они открываются автоматически.</div></section></div>';
  }

  function renderTrain() {
    ensureDaily();
    const cats = [
      { id: 'all', label: 'Все' },
      { id: 'strength', label: 'Сила' },
      { id: 'cardio', label: 'Кардио' },
      { id: 'core', label: 'Кор' },
      { id: 'mobility', label: 'Мобильность' }
    ];
    const list = EXERCISES.filter((exercise) => ui.trainCat === 'all' || exercise.cat === ui.trainCat);
    const done = state.daily.exercises.length;
    const cards = list.map((exercise) => {
      const isDone = exerciseDoneToday(exercise.id);
      const lowEnergy = state.energy < exercise.energy;
      const accent = ATTRS[exercise.stat].color;
      return '<article class="exercise" style="--accent:' + accent + '">' +
        '<div class="ex-top"><span class="ex-sym">' + exercise.sym + '</span><div class="ex-tags"><span class="chip">' + exercise.catName + '</span>' + (cameraSupported(exercise.id) ? '<span class="chip cyan">КАМЕРА</span>' : '') + '</div></div>' +
        '<h4>' + esc(exercise.name) + '</h4><p>' + esc(exercise.desc) + '</p>' +
        '<div class="ex-meta"><span>' + exercise.target + ' ' + exercise.unit + '</span><span>+' + exercise.xp + ' XP</span><span>' + exercise.energy + ' ЭН.</span></div>' +
        '<button class="btn ' + (isDone ? '' : 'primary') + '" type="button" data-act="start-exercise" data-id="' + exercise.id + '" ' + (lowEnergy ? 'disabled' : '') + '>' + (lowEnergy ? 'Мало энергии' : isDone ? 'Ещё раз' : 'Начать') + '</button>' +
        '</article>';
    }).join('');
    $('#view-train').innerHTML = '<div class="page-head"><div><p class="kicker">ФИЗИЧЕСКИЙ ПРОТОКОЛ</p><h2>Тренировка</h2><p>Упражнения можно повторять для тренировки; в дневной план каждое входит один раз. Восемь упражнений можно проверить камерой: скелет и углы суставов считают повторы и удержания. Следи за техникой и останавливайся при боли.</p></div>' +
      '<div class="head-meta"><span class="chip amber">ЭНЕРГИЯ ' + state.energy + ' / ' + state.maxEnergy + '</span><span class="chip cyan">СЕГОДНЯ ' + done + '</span></div></div>' +
      '<div class="summary-strip"><div class="summary-card"><span>ЭНЕРГИЯ</span><b>' + state.energy + '</b></div><div class="summary-card"><span>ПОВТОРЕНИЙ ВСЕГО</span><b>' + formatNumber(state.stats.reps) + '</b></div><div class="summary-card"><span>ТРЕНИРОВОК</span><b>' + state.stats.workouts + '</b></div><div class="summary-card"><span>СЕРИЯ</span><b>' + state.streak + ' дн.</b></div></div>' +
      '<div class="tabs">' + cats.map((cat) => '<button class="tab ' + (ui.trainCat === cat.id ? 'active' : '') + '" type="button" data-act="train-cat" data-cat="' + cat.id + '">' + cat.label + '</button>').join('') + '</div>' +
      '<div class="exercise-grid">' + cards + '</div>' +
      '<div class="note">Камера анализирует скелет локально. Для приседаний, выпадов, отжиманий и подтягиваний встань строго боком — так углы суставов считаются надёжно. Прогулка и растяжка остаются на таймере. Полная норма даёт характеристику, частичная — пропорциональный опыт.</div>';
  }

  function renderLearn() {
    ensureDaily();
    ensureCode();
    const tabs = '<div class="tabs"><button class="tab ' + (ui.learnTab === 'code' ? 'active' : '') + '" type="button" data-act="learn-tab" data-tab="code">Код и задачи</button><button class="tab ' + (ui.learnTab === 'lang' ? 'active' : '') + '" type="button" data-act="learn-tab" data-tab="lang">Языки общения</button></div>';
    if (ui.learnTab === 'lang') {
      const deckKey = state.learn && DECKS[state.learn.lang] ? state.learn.lang : ui.deck;
      const level = state.learn && LEVEL_LABELS[state.learn.level] ? state.learn.level : 'beginner';
      ui.deck = deckKey;
      state.learn.lang = deckKey;
      state.learn.level = level;
      const deck = DECKS[deckKey];
      const word = todayWord();
      const known = state.wordsKnown.includes(deckKey + ':' + word.word);
      const deckButtons = Object.keys(DECKS).map((key) => '<button class="deck ' + (deckKey === key ? 'active' : '') + '" type="button" data-act="deck-select" data-deck="' + key + '">' + DECKS[key].code + ' · ' + DECKS[key].name + ' · ' + formatNumber(DECKS[key].words.length) + '</button>').join('');
      const levelButtons = Object.keys(LEVEL_LABELS).map((key) => '<button class="tab ' + (level === key ? 'active' : '') + '" type="button" data-act="lang-level" data-level="' + key + '">' + LEVEL_LABELS[key] + '</button>').join('');
      const pool = wordsFor(deckKey, level);
      const knownInDeck = pool.filter((item) => state.wordsKnown.includes(deckKey + ':' + item.word)).length;
      const pageSize = 36;
      ui.wordPage = clamp(Number(ui.wordPage) || 0, 0, Math.max(0, Math.ceil(pool.length / pageSize) - 1));
      const pageItems = pool.slice(ui.wordPage * pageSize, (ui.wordPage + 1) * pageSize);
      const vocab = pageItems.map((item) => {
        const isKnown = state.wordsKnown.includes(deckKey + ':' + item.word);
        return '<button class="vocab-item ' + (isKnown ? 'known' : '') + '" type="button" data-act="know-word" data-deck="' + deckKey + '" data-word="' + esc(item.word) + '"><b>' + esc(item.word) + '</b><span>' + (isKnown ? 'изучено' : esc(item.translation)) + '</span>' + (item.roman ? '<small>' + esc(item.roman) + '</small>' : '') + '</button>';
      }).join('');
      const pages = Math.max(1, Math.ceil(pool.length / pageSize));
      const pageButtons = pages > 1 ? '<div class="deck-list" style="margin-top:12px"><button class="deck" type="button" data-act="word-page" data-page="' + (ui.wordPage - 1) + '" ' + (ui.wordPage === 0 ? 'disabled' : '') + '>←</button><span class="chip">' + (ui.wordPage + 1) + ' / ' + pages + '</span><button class="deck" type="button" data-act="word-page" data-page="' + (ui.wordPage + 1) + '" ' + (ui.wordPage === pages - 1 ? 'disabled' : '') + '>→</button></div>' : '';
      const story = buildStory(deckKey, level);
      $('#view-learn').innerHTML = '<div class="page-head"><div><p class="kicker">ЯЗЫКОВОЙ МОДУЛЬ · ОБЩЕНИЕ</p><h2>Знания</h2><p>5000 слов на каждый язык, тексты по выученным словам, перевод и квиз с честными наградами. Очки даются только за новое слово и правильный ответ без подсказки.</p></div>' +
        '<div class="head-meta"><span class="chip amber">СЛОВ ИЗУЧЕНО ' + state.stats.words + '</span><span class="chip cyan">ЯЗЫК ' + state.attrs.lang + '</span></div></div>' +
        tabs +
        '<div class="deck-list" style="margin:10px 0 8px">' + deckButtons + '</div>' +
        '<div class="tabs" style="margin:0 0 14px">' + levelButtons + '</div>' +
        '<div class="lang-hero"><section class="lang-card"><p class="kicker">СЛОВО ДНЯ · ' + deck.code + ' · ' + LEVEL_LABELS[level] + '</p><div class="word">' + esc(word.word) + '</div>' +
        (word.roman ? '<div class="example">' + esc(word.roman) + '</div>' : '') +
        '<div class="translation">' + (ui.langReveal ? esc(word.translation) : '••••••') + '</div>' +
        '<div class="example">' + (ui.langReveal ? esc(word.example) : 'Открой перевод, произнеси слово вслух и составь свою фразу.') + '</div>' +
        '<div class="hero-actions"><button class="btn" type="button" data-act="reveal-word">' + (ui.langReveal ? 'Скрыть перевод' : 'Показать перевод') + '</button>' +
        '<button class="btn primary" type="button" data-act="know-word" data-deck="' + deckKey + '" data-word="' + esc(word.word) + '" ' + (known ? 'disabled' : '') + '>' + (known ? 'Слово изучено' : 'Знаю слово') + '</button>' +
        '<button class="btn violet" type="button" data-act="quiz-start">Мини-квиз</button></div></section>' +
        '<section class="panel panel-pad"><div class="panel-head" style="padding:0"><h3>Текст по твоим словам · ' + deck.code + '</h3><span>' + story.known + ' ИЗ ' + story.words.length + '</span></div>' +
        '<div class="story-text">' + story.body + '</div>' +
        '<div class="hero-actions"><button class="btn" type="button" data-act="story-reveal">' + (ui.storyReveal ? 'Скрыть перевод текста' : 'Показать перевод текста') + '</button><button class="btn violet" type="button" data-act="story-quiz">Вопросы по тексту</button></div>' +
        (ui.storyReveal ? '<div class="note">' + esc(story.translation) + '</div>' : '') + '</section></div>' +
        '<section class="panel panel-pad" style="margin-top:16px"><div class="panel-head" style="padding:0"><h3>Колода ' + deck.code + ' · ' + LEVEL_LABELS[level] + '</h3><span>' + formatNumber(pool.length) + ' СЛОВ · ' + formatNumber(knownInDeck) + ' ИЗУЧЕНО</span></div>' +
        '<div class="vocab">' + vocab + '</div>' + pageButtons + '<div class="note">За новое слово: XP и +2 монеты. Повторное нажатие и подсмотренный ответ очков не дают.</div></section>';
      return;
    }

    ensureCode();
    const solved = state.daily.challenges.length;
    const currentLang = CODE_LANGUAGES[state.code.selectedLang];
    const currentSolved = languageSolved(state.code.selectedLang);
    const langButtons = Object.keys(CODE_LANGUAGES).map((key) => {
      const language = CODE_LANGUAGES[key];
      return '<button class="deck ' + (state.code.selectedLang === key ? 'active' : '') + '" type="button" data-act="code-lang" data-lang="' + key + '">' + language.code + ' · ' + language.name + ' · ' + languageSolved(key) + '/' + TASKS_PER_LANGUAGE + '</button>';
    }).join('');
    const tierButtons = TIER_INFO.map((tier) => {
      const range = tier.from ? ' ' + tier.from + '-' + tier.to : '';
      return '<button class="tab ' + (state.code.tier === tier.key ? 'active' : '') + '" type="button" data-act="code-tier" data-tier="' + tier.key + '">' + tier.short + range + '</button>';
    }).join('');
    const list = GENERATED_BY_LANG[state.code.selectedLang] || [];
    const filtered = state.code.tier === 'all' ? list : list.filter((task) => task.tier === state.code.tier);
    const pageSize = state.code.pageSize;
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.code.page = clamp(state.code.page, 0, pages - 1);
    const cards = filtered.slice(state.code.page * pageSize, (state.code.page + 1) * pageSize).map((task) => {
      const done = Boolean(state.code.solved[task.id]) || challengeDoneToday(task.id);
      return '<article class="challenge ' + (done ? 'done' : '') + '"><div class="challenge-top"><h4>' + esc(task.title) + '</h4><span class="chip violet">' + esc(task.tierName) + '</span></div>' +
        '<p>' + esc(task.desc) + '</p><div class="challenge-meta"><span class="chip">УР. ' + task.level + ' / ' + TASKS_PER_LANGUAGE + '</span><span class="chip">' + esc(task.task) + '</span><span class="chip cyan">+' + task.xp + ' XP</span></div>' +
        '<button class="btn ' + (done ? '' : 'primary') + '" type="button" data-act="open-challenge" data-id="' + task.id + '">' + (done ? 'Решить ещё раз' : 'Открыть задачу') + '</button></article>';
    }).join('');
    const pageButtons = pages > 1 ? ['<button class="deck" type="button" data-act="code-page" data-page="' + (state.code.page - 1) + '" ' + (state.code.page === 0 ? 'disabled' : '') + '>←</button>']
      .concat(Array.from({ length: pages }, (unused, index) => '<button class="deck ' + (state.code.page === index ? 'active' : '') + '" type="button" data-act="code-page" data-page="' + index + '">' + (index + 1) + '</button>'))
      .concat(['<button class="deck" type="button" data-act="code-page" data-page="' + (state.code.page + 1) + '" ' + (state.code.page === pages - 1 ? 'disabled' : '') + '>→</button>']).join('') : '';
    const sizeButtons = '<button class="deck ' + (pageSize === CODE_PAGE_SIZE ? 'active' : '') + '" type="button" data-act="code-page-size" data-size="' + CODE_PAGE_SIZE + '">По ' + CODE_PAGE_SIZE + '</button>' +
      '<button class="deck ' + (pageSize === TASKS_PER_LANGUAGE ? 'active' : '') + '" type="button" data-act="code-page-size" data-size="' + TASKS_PER_LANGUAGE + '">Все ' + filtered.length + '</button>';
    $('#view-learn').innerHTML = '<div class="page-head"><div><p class="kicker">МОДУЛЬ КОДА</p><h2>Знания</h2><p>Язык выбираешь сам. Каждый язык содержит ' + TASKS_PER_LANGUAGE + ' задач с нарастающей сложностью.</p></div>' +
      '<div class="head-meta"><span class="chip amber">РЕШЕНО СЕГОДНЯ ' + solved + '</span><span class="chip cyan">КОД ' + state.attrs.code + '</span></div></div>' + tabs +
      '<div class="summary-strip"><div class="summary-card"><span>ВСЕГО ЗАДАЧ</span><b>' + state.stats.challenges + '</b></div><div class="summary-card"><span>ЗАДАЧ В ЯЗЫКЕ</span><b>' + currentSolved + ' / ' + TASKS_PER_LANGUAGE + '</b></div><div class="summary-card"><span>ДО УРОВНЯ</span><b>' + (state.level >= MAX_LEVEL ? 'МАКС' : (xpNeeded(state.level) - Math.floor(state.xp)) + ' XP') + '</b></div><div class="summary-card"><span>ЯЗЫК</span><b>' + currentLang.code + '</b></div></div>' +
      '<div class="deck-list">' + langButtons + '</div><div class="tabs" style="margin-top:12px">' + tierButtons + '</div><div class="deck-list" style="margin-bottom:12px">' + sizeButtons + '</div>' +
      '<div class="challenge-grid">' + cards + '</div>' + (pageButtons ? '<div class="deck-list" style="margin-top:14px">' + pageButtons + '</div>' : '') +
      '<div class="note">Сложность: задачи 1-150 лёгкие, 151-350 средние, 351-500 сложные. Первые 20 уровней даются легко, дальше XP-требования резко растут. Задачи можно решать повторно, но награда за задачу выдаётся один раз.</div>';
  }

  function maskedExample(item) {
    const example = String(item.example || '');
    const separator = ' — ';
    const index = example.indexOf(separator);
    if (index < 0) return example;
    return example.slice(0, index + separator.length) + (ui.storyReveal ? example.slice(index + separator.length) : '•••');
  }

  function buildStory(deckKey, level) {
    const pool = wordsFor(deckKey, level);
    const known = pool.filter((item) => state.wordsKnown.includes(deckKey + ':' + item.word));
    const source = known.length >= 4 ? known : pool.slice(0, 8);
    const picked = shuffled(source).slice(0, 8);
    const title = picked.map((item) => item.word).join(' · ') || '—';
    const body = picked.map((item) => '<p><b>' + esc(item.word) + '</b> ' + esc(maskedExample(item)) + (item.roman ? ' <small>' + esc(item.roman) + '</small>' : '') + '</p>').join('');
    const translation = picked.map((item) => item.word + ' — ' + item.translation).join(' · ');
    return { words: source, known: known.length, title, body, translation };
  }
  function renderBoss() {
    const defeated = BOSSES.filter((boss) => bossDefeated(boss.id)).length;
    const next = currentBoss();
    const pageSize = 100;
    const pages = Math.ceil(BOSSES.length / pageSize);
    const page = Math.max(0, Math.min(pages - 1, ui.bossPage || 0));
    ui.bossPage = page;
    const cards = BOSSES.slice(page * pageSize, (page + 1) * pageSize).map((boss) => {
      const unlocked = bossUnlocked(boss);
      const won = bossDefeated(boss.id);
      return '<article class="boss-card ' + (unlocked ? '' : 'locked') + ' ' + (won ? 'defeated' : '') + '" style="--boss:' + (won ? '#58f5cf' : '#ff6b81') + '">' +
        '<span class="boss-sym">' + boss.sym + '</span><div class="boss-info"><h4>' + esc(boss.name) + '</h4><p>' + esc(boss.desc) + '</p>' +
        '<div class="boss-meta"><span class="chip">УР. ' + boss.level + '</span><span class="chip red">HP ' + boss.hp + '</span><span class="chip">АТК ' + boss.atk + '</span><span class="chip amber">+' + boss.xp + ' XP</span></div></div>' +
        '<button class="btn ' + (won ? '' : 'danger') + '" type="button" data-act="start-boss" data-id="' + boss.id + '" ' + (!unlocked ? 'disabled' : '') + '>' + (won ? 'Реванш' : unlocked ? 'В бой' : 'Нужен ур. ' + boss.level) + '</button></article>';
    }).join('');
    $('#view-boss').innerHTML = '<div class="page-head"><div><p class="kicker">' + (getLang()==='en'?'TRIAL PROTOCOL':'ПРОТОКОЛ ИСПЫТАНИЙ') + '</p><h2>' + (getLang()==='en'?'Guardians':'Стражи') + '</h2><p>' + (getLang()==='en'?'Real-time duel in Shadow Fight style. If your fighter follows the dark path, you attack the city and guardians defend it. If your fighter is a hero, you defend the city from invaders.':'Дуэль в стиле Shadow Fight: движение, прыжок, удары, блок. Если твой боец на пути тени — ты нападаешь на город, а стражи защищают его. Если герой — защищаешь город от захватчиков.') + '</p></div>' +
      '<div class="head-meta"><span class="chip cyan">ПОВЕРЖЕНО ' + defeated + ' / ' + BOSSES.length + '</span><span class="chip amber">HP ' + Math.ceil(state.hp) + ' / ' + state.maxHp + '</span></div></div>' +
      '<div class="summary-strip"><div class="summary-card"><span>СТРАЖЕЙ ПОВЕРЖЕНО</span><b>' + defeated + '</b></div><div class="summary-card"><span>СЛЕДУЮЩИЙ</span><b>' + esc(next.name.split(' ').slice(-1)[0]) + '</b></div><div class="summary-card"><span>УРОВЕНЬ</span><b>' + state.level + ' / ' + MAX_LEVEL + '</b></div><div class="summary-card"><span>СИЛА / КОД</span><b>' + state.attrs.str + ' / ' + state.attrs.code + '</b></div></div>' +
      '<div class="boss-grid">' + cards + '</div>' +
      (pages > 1 ? '<div class="hero-actions" style="margin-top:16px"><button class="btn" type="button" data-act="boss-page" data-page="' + (page - 1) + '" ' + (page <= 0 ? 'disabled' : '') + '>Назад</button><span class="chip">СТРАНИЦА ' + (page + 1) + ' / ' + pages + '</span><button class="btn" type="button" data-act="boss-page" data-page="' + (page + 1) + '" ' + (page >= pages - 1 ? 'disabled' : '') + '>Вперёд</button></div>' : '') +
      '<div class="note">Бой стоит 3 энергии. Первая победа даёт полную награду, реванш — уменьшенную. Каждый боец показывает свой скин и оружие прямо в дуэли.</div>';
  }

  function renderRaid() {
    if (auth.username && auth.session) {
      const group = social.raid;
      if (!group) {
        $('#view-raid').innerHTML = '<div class="page-head"><div><p class="kicker">ГРУППОВОЙ РЕЙД</p><h2>Собери отряд</h2><p>Общий босс на неделю. Создай группу и позови друга по коду — атаковать можно вдвоём и больше. Весь сервер не нужен.</p></div><div class="head-meta"><span class="chip cyan">ВЫ: ' + esc(auth.username) + '</span></div></div>' +
          '<section class="raid-hero"><div><span class="teaser-sym" style="margin-bottom:12px">◈</span><h2>Рейд от 2 игроков</h2><p>У группы свой босс, общие очки HP и отдельный вклад каждого. Награду получают все, кто участвовал.</p><div class="hero-actions"><button class="btn primary" type="button" data-act="raid-create">Создать группу</button></div></div>' +
          '<div><div class="summary-card"><span>МИНИМУМ ИГРОКОВ</span><b>2</b></div><div class="summary-card" style="margin-top:10px"><span>МАКСИМУМ</span><b>8</b></div><div class="summary-card" style="margin-top:10px"><span>УДАРОВ В ДЕНЬ</span><b>3</b></div><div class="summary-card" style="margin-top:10px"><span>НАГРАДА</span><b>XP + 600💰 + 3 SP</b></div></div></section>' +
          '<section class="panel panel-pad" style="margin-top:18px"><div class="panel-head"><h3>Войти по коду</h3><span>JOIN</span></div><form class="social-form" data-form="raid-join"><input name="code" maxlength="6" placeholder="Код группы" aria-label="Код группы"><button class="btn primary" type="submit">Войти</button></form></section>';
        return;
      }
      const pct = clamp((group.bossHp / group.maxHp) * 100, 0, 100);
      const defeated = group.bossHp <= 0;
      const strikesLeft = Math.max(0, 3 - group.me.strikesUsed);
      const canStrike = !defeated && group.members.length >= group.minPlayers && strikesLeft > 0 && (state.adminInfinite || state.energy >= 5);
      const members = group.members.map((member) => '<div class="ally"><b>' + esc(member.username) + '</b><span>' + formatNumber(member.damage) + ' урона · ' + member.strikesUsed + '/3 ударов</span></div>').join('');
      const action = defeated
        ? (group.me.claimed ? '<button class="btn" type="button" disabled>Награда получена</button>' : (group.me.damage > 0 ? '<button class="btn primary" type="button" data-act="raid-claim">Забрать награду</button>' : '<button class="btn" type="button" disabled>Ты не участвовал</button>'))
        : (group.members.length < group.minPlayers ? '<button class="btn" type="button" disabled>Нужно минимум 2 игрока</button>' : '<button class="btn primary" type="button" data-act="raid-strike" ' + (canStrike ? '' : 'disabled') + '>' + (strikesLeft <= 0 ? 'Удары исчерпаны' : (!state.adminInfinite && state.energy < 5) ? 'Нужно 5 энергии' : (state.adminInfinite ? 'Ударить · ∞' : 'Ударить · 5 энергии')) + '</button>');
      $('#view-raid').innerHTML = '<div class="page-head"><div><p class="kicker">ГРУППОВОЙ РЕЙД</p><h2>' + esc(group.bossName) + '</h2><p>' + esc(group.lore || 'Общий босс твоей группы.') + '</p></div><div class="head-meta"><span class="chip violet">КОД ' + esc(group.code) + '</span><span class="chip amber">' + group.members.length + ' / 8 ИГРОКОВ</span></div></div>' +
        '<section class="raid-hero"><div><span class="teaser-sym" style="margin-bottom:12px">' + esc(group.bossSym) + '</span><h2>' + (defeated ? 'Босс повержен' : esc(group.bossName)) + '</h2><p>Общие HP и общий результат. Каждый игрок бьёт до 3 раз в день, награда достаётся всем участникам.</p><div class="raid-bars"><div><div class="raid-bar-label"><span>HP БОССА</span><span>' + formatNumber(group.bossHp) + ' / ' + formatNumber(group.maxHp) + '</span></div><div class="raid-bar"><i style="width:' + pct + '%"></i></div></div></div>' +
        '<div class="raid-allies">' + members + '</div><div class="hero-actions" style="margin-top:16px">' + action + '<button class="btn" type="button" data-act="raid-copy" data-code="' + esc(group.code) + '">Скопировать код</button><button class="btn danger" type="button" data-act="raid-leave">Выйти из группы</button></div></div>' +
        '<div><div class="summary-card"><span>ТВОЙ УРОН</span><b>' + formatNumber(group.me.damage) + '</b></div><div class="summary-card" style="margin-top:10px"><span>ТВОИ УДАРЫ</span><b>' + group.me.strikesUsed + ' / 3</b></div><div class="summary-card" style="margin-top:10px"><span>НЕДЕЛЯ</span><b>' + esc(group.week) + '</b></div><div class="summary-card" style="margin-top:10px"><span>ЭНЕРГИЯ</span><b>' + state.energy + ' / ' + state.maxEnergy + '</b></div></div></section>';
      return;
    }
    ensureRaid();
    const pct = clamp((state.raid.bossHp / state.raid.maxHp) * 100, 0, 100);
    const strikesLeft = Math.max(0, 3 - state.raid.strikesUsed);
    const canStrike = raidsCanStrike();
    const defeated = state.raid.bossHp <= 0;
    const bossMeta = RAID_BOSSES.find((b)=>b.name===state.raid.bossName) || RAID_BOSSES[0];
    const allies = RAID_ALLIES.map((ally) => '<div class="ally"><b>' + esc(ally.name) + '</b><span>' + esc(ally.role) + ' · ' + ally.min + '-' + ally.max + ' урона</span></div>').join('');
    const action = defeated
      ? (state.raid.claimed ? '<button class="btn" type="button" disabled>Награда получена</button>' : '<button class="btn primary" type="button" data-act="raid-claim">Забрать награду</button>')
      : '<button class="btn primary" type="button" data-act="raid-strike" ' + (canStrike ? '' : 'disabled') + '>' + (strikesLeft <= 0 ? 'Удары на сегодня исчерпаны' : (!state.adminInfinite && state.energy < 5) ? 'Нужно 5 энергии' : (state.adminInfinite ? 'Ударить · ∞ энергии' : 'Ударить · 5 энергии')) + '</button>';
    $('#view-raid').innerHTML = '<div class="page-head"><div><p class="kicker">НЕДЕЛЬНЫЙ РЕЙД</p><h2>Рейд отряда</h2><p>Элитный босс на неделю. У него много HP, но и награды большие. Три удара в день, союзники бьют вместе с тобой.</p></div>' +
      '<div class="head-meta"><span class="chip violet">НЕДЕЛЯ ' + esc(state.raid.week) + '</span><span class="chip amber">ЭНЕРГИЯ ' + state.energy + ' / ' + state.maxEnergy + '</span></div></div>' +
      '<section class="raid-hero"><div><span class="teaser-sym" style="margin-bottom:12px">' + state.raid.bossSym + '</span><h2>' + esc(state.raid.bossName) + '</h2><p>' + (defeated ? 'Босс недели повержен. Забери большую награду отряда.' : esc(bossMeta.lore || 'Босс питается хаосом. Наноси удары, пока энергия и дневной лимит позволяют.')) + '</p><div class="raid-bars"><div><div class="raid-bar-label"><span>HP БОССА</span><span>' + formatNumber(state.raid.bossHp) + ' / ' + formatNumber(state.raid.maxHp) + '</span></div><div class="raid-bar"><i style="width:' + pct + '%"></i></div></div></div>' +
      '<div class="raid-allies">' + allies + '</div><div class="hero-actions" style="margin-top:16px">' + action + '</div></div>' +
      '<div><div class="summary-card"><span>УРОН ЗА НЕДЕЛЮ</span><b>' + formatNumber(state.raid.damage) + '</b></div><div class="summary-card" style="margin-top:10px"><span>УДАРЫ СЕГОДНЯ</span><b>' + state.raid.strikesUsed + ' / 3</b></div><div class="summary-card" style="margin-top:10px"><span>НАГРАДА</span><b>' + formatNumber(raidRewardXp()) + ' XP + 600💰</b></div></div></section>' +
      '<div class="summary-strip"><div class="summary-card"><span>УРОН ОТРЯДА</span><b>' + formatNumber(state.raid.damage) + '</b></div><div class="summary-card"><span>УДАРОВ ОСТАЛОСЬ</span><b>' + strikesLeft + '</b></div><div class="summary-card"><span>СОЮЗНИКОВ</span><b>3</b></div><div class="summary-card"><span>БОНУС</span><b>+3 SP / +10 MAX HP</b></div></div>' +
      '<div class="note">Это локальная симуляция рейда: прогресс хранится в браузере. Босс специально жирный, чтобы победа ощущалась как событие.</div>';
  }

  function renderHabits() {
    ensureDaily();
    const done = state.habits.filter((habit) => (habit.days || []).includes(todayKey())).length;
    const rows = state.habits.map((habit) => {
      const isDone = (habit.days || []).includes(todayKey());
      return '<div class="habit ' + (isDone ? 'done' : '') + '"><span class="habit-sym">' + esc(habit.sym || '✓') + '</span>' +
        '<div class="habit-info"><b>' + esc(habit.name) + '</b><span>' + (habit.days || []).length + ' ОТМЕТОК ВСЕГО</span></div>' +
        '<div class="habit-week">' + streakDots(habit.days) + '</div>' +
        '<button class="btn ' + (isDone ? '' : 'primary') + ' small" type="button" data-act="toggle-habit" data-id="' + esc(habit.id) + '" ' + (isDone ? 'disabled' : '') + '>' + (isDone ? 'Готово' : 'Отметить') + '</button>' +
        '<button class="x" type="button" data-act="delete-habit" data-id="' + esc(habit.id) + '" aria-label="Удалить привычку">×</button></div>';
    }).join('');
    $('#view-habits').innerHTML = '<div class="page-head"><div><p class="kicker">МОДУЛЬ ДИСЦИПЛИНЫ</p><h2>Привычки</h2><p>Маленькие ежедневные действия удерживают систему. Отмечай только то, что действительно сделал.</p></div>' +
      '<div class="head-meta"><span class="chip cyan">СЕГОДНЯ ' + done + ' / ' + state.habits.length + '</span><span class="chip amber">СЕРИЯ ' + state.streak + ' дн.</span></div></div>' +
      '<div class="summary-strip"><div class="summary-card"><span>СЕРИЯ</span><b>' + state.streak + ' дн.</b></div><div class="summary-card"><span>РЕКОРД</span><b>' + state.maxStreak + ' дн.</b></div><div class="summary-card"><span>СДЕЛАНО СЕГОДНЯ</span><b>' + done + '</b></div><div class="summary-card"><span>ВСЕГО ПРИВЫЧЕК</span><b>' + state.habits.length + '</b></div></div>' +
      '<section class="panel"><div class="panel-head"><h3>Ежедневный список</h3><span>ОБНОВЛЯЕТСЯ КАЖДЫЙ ДЕНЬ</span></div><div class="panel-body"><div class="habit-list">' + (rows || '<div class="empty">Список пуст. Добавь первую привычку.</div>') + '</div>' +
      '<form class="habit-add" data-form="add-habit"><input name="habit" maxlength="60" placeholder="Новая привычка, например: 10 минут растяжки" aria-label="Название привычки"><button class="btn primary" type="submit">Добавить</button></form>' +
      '<div class="note">Привычки не дают мгновенных чудес. Они дают серию, дисциплину и опыт за последовательность.</div></div></section>';
  }

  function renderPass() {
    const progress = (state.passXp || 0) % PASS_STEP;
    const currentTier = Math.min(20, Math.floor((state.passXp || 0) / PASS_STEP));
    const tiers = PASS_TIERS.map((tier) => {
      const unlocked = passUnlocked(tier);
      const claimed = state.passClaimed.includes(tier.tier);
      const button = claimed
        ? '<span class="chip cyan">ПОЛУЧЕНО</span>'
        : unlocked
          ? '<button class="btn primary small" type="button" data-act="claim-pass" data-tier="' + tier.tier + '">Забрать</button>'
          : '<span class="chip">' + tier.tier * PASS_STEP + ' XP</span>';
      return '<div class="pass-tier ' + (unlocked ? 'unlocked' : '') + ' ' + (claimed ? 'claimed' : '') + '"><span class="tier-num">' + tier.tier + '</span><div><div class="tier-reward">' + esc(tier.reward) + '</div><div class="tier-need">НУЖНО ' + tier.tier * PASS_STEP + ' XP</div></div>' + button + '</div>';
    }).join('');
    const titles = state.titles.map((title) => '<button class="title-btn ' + (state.title === title ? 'active' : '') + '" type="button" data-act="set-title" data-title="' + esc(title) + '">' + esc(title) + '</button>').join('');
    const achievements = ACHIEVEMENTS.map((achievement) => {
      const got = state.achievements.includes(achievement.id);
      return '<span class="ach ' + (got ? 'got' : '') + '"><i>' + achievement.sym + '</i>' + esc(achievement.name) + '</span>';
    }).join('');
    $('#view-pass').innerHTML = '<div class="page-head"><div><p class="kicker">СИСТЕМНЫЙ ПРОПУСК</p><h2>Пропуск роста</h2><p>Опыт за все действия наполняет пропуск. Прокачка идёт до 100 уровня, а каждый тир открывает энергию, HP, очки навыков и титулы.</p></div>' +
      '<div class="head-meta"><span class="chip amber">' + formatNumber(state.passXp) + ' XP</span><span class="chip cyan">УРОВЕНЬ ' + state.level + ' / ' + MAX_LEVEL + '</span></div></div>' +
      '<section class="panel panel-pad pass-progress"><div class="meter-label"><span>ПРОГРЕСС ПРОПУСКА</span><span>' + progress + ' / ' + PASS_STEP + ' · ТИР ' + Math.min(currentTier, 20) + '</span></div><div class="meter"><i style="width:' + clamp((progress / PASS_STEP) * 100, 0, 100) + '%"></i></div><div class="meter-label" style="margin-top:12px"><span>ВСЕГО XP</span><span>' + formatNumber(state.passXp) + '</span></div></section>' +
      '<div class="pass-grid">' + tiers + '</div>' +
      '<div class="grid-2" style="margin-top:18px"><section class="panel"><div class="panel-head"><h3>Титулы</h3><span>' + state.titles.length + ' ОТКРЫТО</span></div><div class="panel-body"><div class="titles-list">' + titles + '</div><div class="note">Выбери титул, который отображается рядом с именем.</div></div></section>' +
      '<section class="panel"><div class="panel-head"><h3>Достижения</h3><span>' + state.achievements.length + ' / ' + ACHIEVEMENTS.length + '</span></div><div class="achievements">' + achievements + '</div></section></div>';
  }

  function openModal(html, opts) {
    const root = $('#modalRoot');
    $('#modalBody').innerHTML = html;
    root.classList.remove('hidden');
    document.body.classList.add('modal-open');
    root.classList.toggle('fullscreen-modal', !!(opts && opts.fullscreen));
    if (opts && opts.noFocus) return;
    const first = root.querySelector('input, textarea, button');
    if (first) window.setTimeout(() => first.focus(), 50);
  }

  function closeModal() {
    stopExerciseDemo();
    if (ui.camera) stopCameraCheck(null, true);
    const root = $('#modalRoot');
    if (root) { root.classList.add('hidden'); root.classList.remove('fullscreen-modal'); }
    document.body.classList.remove('modal-open');
    if (ui.workout && ui.workout.timerId) {
      clearInterval(ui.workout.timerId);
    }
    if (ui.battleTimer) { clearInterval(ui.battleTimer); ui.battleTimer = 0; }
    if (ui.battleRAF) { cancelAnimationFrame(ui.battleRAF); ui.battleRAF = 0; }
    disposeBattle3D();
    if (ui.battle) ui.battle.over = true;
    ui.battle = null;
  }

  function openSettings() {
    const codeLangOptions = Object.keys(CODE_LANGUAGES).map((key) => '<option value="' + key + '"' + (state.code.selectedLang === key ? ' selected' : '') + '>' + esc(CODE_LANGUAGES[key].name) + '</option>').join('');
    openModal('<h2 id="modalTitle">' + esc(t('settings_title')) + '</h2><p class="lead">' + esc(t('settings_lead')) + '</p>' +
      '<div class="field"><label for="settingsName">' + esc(t('settings_name')) + '</label><input id="settingsName" maxlength="24" value="' + esc(state.name) + '"></div>' +
      '<div class="field"><label for="settingsLang">' + esc(t('settings_lang')) + '</label><select id="settingsLang"><option value="ru"' + (getLang()==='ru'?' selected':'') + '>Русский</option><option value="en"' + (getLang()==='en'?' selected':'') + '>English</option></select></div>' +
      '<h3>' + esc(t('set_tools')) + '</h3>' +
      '<div class="field"><label for="settingsExerciseView">' + esc(t('set_ex_view')) + '</label><select id="settingsExerciseView"><option value="2d"' + (settingValue('exerciseView','2d')==='2d'?' selected':'') + '>' + esc(t('set_ex_2d')) + '</option><option value="3d"' + (settingValue('exerciseView','2d')==='3d'?' selected':'') + '>' + esc(t('set_ex_3d')) + '</option></select></div>' +
      '<div class="field"><label for="settingsCodeMode">' + esc(t('set_code_mode')) + '</label><select id="settingsCodeMode"><option value="self"' + (isSelfCodeMode()?' selected':'') + '>' + esc(t('set_code_self')) + '</option><option value="auto"' + (!isSelfCodeMode()?' selected':'') + '>' + esc(t('set_code_auto')) + '</option></select></div>' +
      '<div class="field"><label for="settingsCodeLang">' + esc(t('set_code_lang')) + '</label><select id="settingsCodeLang">' + codeLangOptions + '</select></div>' +
      '<div class="field"><label for="settingsSolution">' + esc(t('set_solution')) + '</label><select id="settingsSolution"><option value="no"' + (!showSolutionAllowed()?' selected':'') + '>' + (getLang()==='en'?'No':'Нет') + '</option><option value="yes"' + (showSolutionAllowed()?' selected':'') + '>' + (getLang()==='en'?'Yes':'Да') + '</option></select></div>' +
      '<div class="field"><label for="settingsUiScale">' + esc(t('set_scale')) + '</label><select id="settingsUiScale"><option value="normal"' + (settingValue('uiScale','normal')==='normal'?' selected':'') + '>' + esc(t('set_scale_normal')) + '</option><option value="large"' + (settingValue('uiScale','normal')==='large'?' selected':'') + '>' + esc(t('set_scale_large')) + '</option></select></div>' +
      '<div class="form-actions"><button class="btn primary" type="button" data-act="save-settings">' + esc(t('save_name')) + '</button><button class="btn" type="button" data-act="export-save">' + esc(t('export_save')) + '</button></div>' +
      '<h3>' + esc(t('promo_title')) + '</h3>' +
      '<div class="field"><label for="promoCode">' + esc(t('promo_title')) + '</label><input id="promoCode" maxlength="40" placeholder="' + esc(t('promo_placeholder')) + '"></div>' +
      '<div class="form-actions"><button class="btn" type="button" data-act="apply-promo">' + esc(t('promo_apply')) + '</button></div>' +
      '<div class="modal-note">' + (state.adminInfinite ? '✅ ' + esc(t('admin_mode')) : '') + '</div>' +
      '<h3>' + esc(t('import_save')) + '</h3><input type="file" accept="application/json" data-import="save">' +
      '<div class="modal-note">Файл сохранения содержит только игровые данные. Секреты и пароли сюда не попадают.</div>' +
      '<h3>' + esc(t('danger_zone')) + '</h3><div class="form-actions"><button class="btn danger" type="button" data-act="reset-save">' + esc(t('reset_progress')) + '</button></div>');
  }

  function openOnboarding() {
    openModal('<div class="onboard-logo"><div class="hex"></div><h2>СИСТЕМА РОСТА</h2><p>ПРОТОКОЛ РЕАЛЬНОГО ПРОГРЕССА</p></div>' +
      '<p class="lead">Система связывает реальные действия с игровым прогрессом. Тренировки, код, языки и привычки дают опыт. Задания проверяют знания и дисциплину.</p>' +
      '<div class="field"><label for="onboardName">Как тебя называть?</label><input id="onboardName" maxlength="24" placeholder="Оператор" value="' + esc(state.name === 'Оператор' ? '' : state.name) + '"></div>' +
      '<div class="form-actions"><button class="btn primary" type="button" data-act="start-system">Активировать систему</button><button class="btn ghost" type="button" data-act="close-modal">Позже</button></div>' +
      '<div class="modal-note">Вся игра работает локально. Прогресс хранится в этом браузере.</div>');
  }

  function formatSeconds(value) {
    const total = Math.max(0, Math.floor(value || 0));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return minutes + ':' + String(seconds).padStart(2, '0');
  }

  function cameraModeFor(id) {
    return CAMERA_MODES[id] || null;
  }

  function cameraSupported(id) {
    const mode = cameraModeFor(id);
    const exercise = EXERCISES.find((item) => item.id === id);
    if (!mode || !exercise) return false;
    if (exercise.timed) return mode.kind === 'plank' || mode.kind === 'wallsit' || mode.kind === 'stretch';
    return ['elbow', 'knee', 'jacks', 'burpee'].includes(mode.kind);
  }

  function getPoseLandmarker() {
    if (poseEngine.landmarker) return Promise.resolve(poseEngine.landmarker);
    if (poseEngine.loading) return poseEngine.loading;
    poseEngine.loading = (async () => {
      const vision = await import(MP_BASE + '/vision_bundle.mjs');
      const fileset = await vision.FilesetResolver.forVisionTasks(MP_BASE + '/wasm');
      const options = {
        baseOptions: { modelAssetPath: MP_POSE, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.3,
        minPosePresenceConfidence: 0.3,
        minTrackingConfidence: 0.3
      };
      try {
        return await vision.PoseLandmarker.createFromOptions(fileset, options);
      } catch (error) {
        options.baseOptions.delegate = 'CPU';
        return await vision.PoseLandmarker.createFromOptions(fileset, options);
      }
    })().then((landmarker) => {
      poseEngine.landmarker = landmarker;
      poseEngine.loading = null;
      return landmarker;
    }).catch((error) => {
      poseEngine.loading = null;
      throw error;
    });
    return poseEngine.loading;
  }

  function poseVisible(lm, index, limit = 0.35) {
    const point = lm && lm[index];
    return Boolean(point && Number.isFinite(point.x) && Number.isFinite(point.y) && (point.visibility == null || point.visibility >= limit));
  }

  function poseAvgVisibility(lm, indexes) {
    let total = 0;
    for (let i = 0; i < indexes.length; i += 1) {
      const point = lm && lm[indexes[i]];
      if (!point || !Number.isFinite(point.x)) return -1;
      total += point.visibility == null ? 1 : point.visibility;
    }
    return total / indexes.length;
  }

  function poseSide(lm, left, right) {
    return poseAvgVisibility(lm, right) > poseAvgVisibility(lm, left) ? right : left;
  }

  function chooseLimb(st, key, left, right, leftVisibility, rightVisibility) {
    const locks = st.limbLocks || (st.limbLocks = {});
    const current = locks[key];
    let side = current;
    if (side !== 'left' && side !== 'right') side = leftVisibility >= rightVisibility ? 'left' : 'right';
    else if (rightVisibility > leftVisibility + 0.18) side = 'right';
    else if (leftVisibility > rightVisibility + 0.18) side = 'left';
    locks[key] = side;
    return side === 'left' ? left : right;
  }

  function poseAngle(lm, a, b, c, width, height) {
    const pa = lm && lm[a];
    const pb = lm && lm[b];
    const pc = lm && lm[c];
    if (!pa || !pb || !pc) return 180;
    const abx = (pa.x - pb.x) * width;
    const aby = (pa.y - pb.y) * height;
    const cbx = (pc.x - pb.x) * width;
    const cby = (pc.y - pb.y) * height;
    const magnitude = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
    if (!magnitude) return 180;
    return Math.acos(clamp((abx * cbx + aby * cby) / magnitude, -1, 1)) * 180 / Math.PI;
  }

  function poseAngle3D(lm, a, b, c, width, height) {
    const pa = lm && lm[a];
    const pb = lm && lm[b];
    const pc = lm && lm[c];
    if (!pa || !pb || !pc) return 180;
    const depthScale = width;
    const abz = Number.isFinite(pa.z) && Number.isFinite(pb.z) ? (pa.z - pb.z) * depthScale : 0;
    const cbz = Number.isFinite(pc.z) && Number.isFinite(pb.z) ? (pc.z - pb.z) * depthScale : 0;
    const abx = (pa.x - pb.x) * width;
    const aby = (pa.y - pb.y) * height;
    const cbx = (pc.x - pb.x) * width;
    const cby = (pc.y - pb.y) * height;
    const magnitude = Math.hypot(abx, aby, abz) * Math.hypot(cbx, cby, cbz);
    if (!magnitude) return 180;
    return Math.acos(clamp((abx * cbx + aby * cby + abz * cbz) / magnitude, -1, 1)) * 180 / Math.PI;
  }

  function poseIsFront(lm, st) {
    if (![11, 12, 23, 24].every((index) => poseVisible(lm, index, 0.45))) {
      if (st) st.viewFront = null;
      return false;
    }
    const shoulderWidth = Math.abs(lm[11].x - lm[12].x);
    const hipWidth = Math.abs(lm[23].x - lm[24].x);
    const torso = Math.hypot(lm[11].x - lm[23].x, lm[11].y - lm[23].y);
    const ratio = Math.max(shoulderWidth, hipWidth) / Math.max(0.06, torso * 0.55);
    let front = st && st.viewFront != null ? st.viewFront : ratio > 1;
    if (ratio > 1.25) front = true;
    else if (ratio < 0.78) front = false;
    else front = ratio > 1;
    if (st) st.viewFront = front;
    return front;
  }

  function createCameraState(mode) {
    return {
      count: 0,
      seconds: 0,
      basePhase: mode.kind === 'jacks' ? 'down' : 'up',
      phase: mode.kind === 'jacks' ? 'down' : 'up',
      phaseAt: 0,
      lastRep: 0,
      smooth: null,
      downAngle: 0,
      upAngle: 180,
      message: '',
      tech: '—',
      checks: {},
      viewFront: null,
      viewLabel: '',
      limbLocks: {},
      everSeen: false,
      noPoseSince: 0,
      holdOkSince: 0,
      pending: false
    };
  }

  function resetRepState(st, now, keepAngle) {
    st.phase = st.basePhase || 'up';
    st.phaseAt = now || 0;
    st.downAngle = keepAngle || 0;
    st.pending = false;
  }

  function markBadPose(st, now, message, gentle) {
    st.message = message;
    st.pending = false;
    st.holdOkSince = 0;
    st.smooth = null;
    if (gentle) return;
    st.upAngle = 0;
    resetRepState(st, now, 0);
  }

  function updateRepAngle(st, angle, mode, now, upText, downText, blocked, blockedText) {
    st.smooth = st.smooth == null ? angle : st.smooth * 0.68 + angle * 0.32;
    const angleText = (st.viewLabel ? st.viewLabel + ' · ' : '') + Math.round(st.smooth) + '°';
    st.tech = st.pending ? angleText + ' · проверка' : angleText;
    if (blocked) {
      markBadPose(st, now, blockedText || 'Держи правильную форму');
      return;
    }
    if (st.phase === 'up') {
      if (st.smooth > mode.up - 5) st.upAngle = Math.max(st.upAngle || 0, st.smooth);
      if (st.smooth <= mode.down && (st.upAngle || st.smooth) >= mode.up - 10) {
        st.phase = 'down';
        st.phaseAt = now;
        st.downAngle = st.smooth;
        st.pending = false;
        st.message = upText;
        return;
      }
      st.message = downText;
      return;
    }
    if (st.smooth < st.downAngle) st.downAngle = st.smooth;
    const downTravel = (st.upAngle || mode.up) - st.downAngle;
    const upTravel = st.smooth - st.downAngle;
    if (st.smooth >= mode.up) {
      const minPhase = mode.minPhase || 220;
      const minTravel = mode.minTravel || 30;
      const cooldown = mode.cooldown || 750;
      if (now - st.phaseAt >= minPhase && downTravel >= minTravel && upTravel >= minTravel && now - st.lastRep >= cooldown) {
        st.count += 1;
        st.lastRep = now;
        st.pending = false;
        st.message = 'Повтор засчитан';
      } else {
        st.pending = true;
        st.message = downTravel < minTravel || upTravel < minTravel ? 'Неполная амплитуда' : 'Слишком быстро, делай контролируемо';
      }
      st.phase = 'up';
      st.upAngle = st.smooth;
      st.downAngle = 0;
      return;
    }
    st.message = upText;
  }

  function updateCameraElbow(st, exercise, mode, lm, width, height, now) {
    if (poseIsFront(lm, st)) {
      st.checks['РАКУРС'] = false;
      st.checks[mode.label] = false;
      st.tech = 'ЛИЦО';
      st.message = 'Встань боком: локоть должен сгибаться в плоскости кадра';
      return;
    }
    st.checks['РАКУРС'] = true;
    st.viewLabel = 'БОК';
    const left = [11, 13, 15];
    const right = [12, 14, 16];
    const leftVisibility = poseAvgVisibility(lm, left);
    const rightVisibility = poseAvgVisibility(lm, right);
    const ids = chooseLimb(st, 'arm', left, right, leftVisibility, rightVisibility);
    const quality = ids === left ? leftVisibility : rightVisibility;
    if (!ids.every((index) => poseVisible(lm, index, 0.45)) || quality < 0.5) {
      st.checks[mode.label] = false;
      st.tech = '—';
      markBadPose(st, now, 'Нужно чётко видеть плечо, локоть и кисть', true);
      return;
    }
    st.checks[mode.label] = true;
    let blocked = false;
    let blockedText = '';
    if (mode.body) {
      const bodyIds = ids === left ? [11, 23, 27] : [12, 24, 28];
      const bodyVisible = bodyIds.every((index) => poseVisible(lm, index, 0.45));
      const bodyAngle = bodyVisible ? poseAngle(lm, bodyIds[0], bodyIds[1], bodyIds[2], width, height) : 0;
      const bodyOk = bodyVisible && bodyAngle > (mode.bodyMin || 155);
      st.checks['КОРПУС'] = bodyOk;
      if (!bodyVisible) {
        st.tech = '—';
        markBadPose(st, now, 'Отойди, чтобы камера видела корпус и стопы', true);
        return;
      }
      if (!bodyOk) {
        blocked = true;
        blockedText = 'Держи корпус прямой, не проваливай таз';
      }
    }
    const angle = poseAngle(lm, ids[0], ids[1], ids[2], width, height);
    if (exercise.id === 'pullups') updateRepAngle(st, angle, mode, now, 'Выпрями руки полностью', 'Подтянись выше', blocked, blockedText);
    else updateRepAngle(st, angle, mode, now, 'Вернись в верхнюю точку', 'Опустись ниже', blocked, blockedText);
  }

  function updateCameraKnee(st, mode, lm, width, height, now) {
    if (poseIsFront(lm, st)) {
      st.checks['РАКУРС'] = false;
      st.checks[mode.label] = false;
      st.tech = 'ЛИЦО';
      st.message = 'Встань строго боком: сгиб колена должен быть виден сбоку';
      return;
    }
    st.checks['РАКУРС'] = true;
    st.viewLabel = 'БОК';
    const sets = [
      { side: 'left', ids: [23, 25, 27], visibility: poseAvgVisibility(lm, [23, 25, 27]), hip: 23, knee: 25 },
      { side: 'right', ids: [24, 26, 28], visibility: poseAvgVisibility(lm, [24, 26, 28]), hip: 24, knee: 26 }
    ];
    const candidates = sets
      .filter((set) => set.ids.every((index) => poseVisible(lm, index, 0.45)) && set.visibility >= 0.5)
      .map((set) => ({ ...set, angle: poseAngle(lm, set.ids[0], set.ids[1], set.ids[2], width, height) }));
    if (!candidates.length) {
      st.checks[mode.label] = false;
      st.tech = '—';
      markBadPose(st, now, 'Нужно чётко видеть бедро, колено и стопу', true);
      return;
    }
    st.checks[mode.label] = true;
    const mostVisible = candidates.reduce((best, candidate) => candidate.visibility > best.visibility ? candidate : best, candidates[0]);
    const mostBent = candidates.reduce((best, candidate) => candidate.angle < best.angle ? candidate : best, candidates[0]);
    const locked = candidates.find((candidate) => candidate.side === st.limbLocks.leg);
    let chosen;
    if (!locked) chosen = mode.bent ? mostBent : mostVisible;
    else if (mode.bent) chosen = locked.angle <= mostBent.angle + 12 ? locked : mostBent;
    else chosen = locked.visibility >= mostVisible.visibility - 0.18 ? locked : mostVisible;
    st.limbLocks.leg = chosen.side;
    const hipPoint = lm[chosen.hip];
    const kneePoint = lm[chosen.knee];
    const depthOk = kneePoint.y >= hipPoint.y - 0.04;
    const blocked = !depthOk && chosen.angle < mode.down + 8;
    updateRepAngle(st, chosen.angle, mode, now, 'Вернись в верхнюю точку', 'Сядь/опустись глубже', blocked, 'Сядь глубже: таз должен опускаться');
  }

  function updateCameraJacks(st, mode, lm, now) {
    const required = [11, 12, 15, 16, 23, 24, 27, 28];
    if (!required.every((index) => poseVisible(lm, index, 0.45))) {
      st.checks['РУКИ'] = false;
      st.checks['НОГИ'] = false;
      st.tech = '—';
      markBadPose(st, now, 'Встань лицом к камере так, чтобы были видны руки и стопы');
      return;
    }
    const shoulderWidth = Math.max(0.04, Math.abs(lm[11].x - lm[12].x));
    const hipWidth = Math.max(0.04, Math.abs(lm[23].x - lm[24].x));
    const feetWidth = Math.abs(lm[27].x - lm[28].x);
    const armsUp = lm[15].y < lm[11].y - 0.035 && lm[16].y < lm[12].y - 0.035;
    const armsWide = Math.abs(lm[15].x - lm[16].x) > shoulderWidth * 1.25;
    const feetOut = feetWidth > hipWidth * 1.35;
    const armsOk = armsUp && armsWide;
    st.checks['РУКИ'] = armsOk;
    st.checks['НОГИ'] = feetOut;
    st.tech = armsUp ? 'РУКИ ВВЕРХ' : 'РУКИ ВНИЗ';
    if (st.phase === 'down') {
      if (armsOk && feetOut) {
        st.phase = 'up';
        st.phaseAt = now;
        st.message = 'Теперь вернись в исходное';
      } else {
        st.message = 'Руки вверх и шире, ноги в стороны';
      }
      return;
    }
    if (st.phase === 'up' && !armsOk && !feetOut) {
      if (now - st.phaseAt >= (mode.minPhase || 180) && now - st.lastRep >= (mode.cooldown || 500)) {
        st.count += 1;
        st.lastRep = now;
        st.message = 'Повтор засчитан';
      } else {
        st.message = 'Слишком быстро, вернись плавно';
      }
      st.phase = 'down';
      return;
    }
    st.message = 'Опусти руки и верни ноги вместе';
  }

  function updateCameraBurpee(st, mode, lm, width, height, now) {
    const left = [11, 23, 25, 27];
    const right = [12, 24, 26, 28];
    const ids = poseSide(lm, left, right) === left ? left : right;
    if (!ids.every((index) => poseVisible(lm, index, 0.45)) || poseAvgVisibility(lm, ids) < 0.5) {
      st.checks['КОРПУС'] = false;
      st.checks['НОГИ'] = false;
      st.tech = '—';
      markBadPose(st, now, 'Отойди, чтобы камера видела всё тело');
      return;
    }
    const shoulder = lm[ids[0]];
    const hip = lm[ids[1]];
    const kneeAngle = poseAngle(lm, ids[1], ids[2], ids[3], width, height);
    const bodyAngle = poseAngle(lm, ids[0], ids[1], ids[3], width, height);
    const standing = hip.y - shoulder.y > 0.18 && kneeAngle > 150;
    const horizontal = Math.abs(shoulder.y - hip.y) < 0.1 && bodyAngle > 150 && hip.y > 0.35;
    st.checks['КОРПУС'] = standing || horizontal;
    st.checks['НОГИ'] = standing || horizontal;
    st.tech = standing ? 'СТОЯ' : horizontal ? 'В ПЛАНКЕ' : 'ПЕРЕХОД';
    if (st.phase === 'up' && horizontal) {
      st.phase = 'floor';
      st.phaseAt = now;
      st.message = 'Теперь встань';
      return;
    }
    if (st.phase === 'floor' && standing) {
      const hold = mode.minPhase || 350;
      const cooldown = mode.cooldown || 1200;
      if (now - st.phaseAt >= hold && now - st.lastRep >= cooldown) {
        st.count += 1;
        st.lastRep = now;
        st.message = 'Повтор засчитан';
      } else {
        st.message = 'Встань чётко, без спешки';
      }
      st.phase = 'up';
      return;
    }
    st.message = st.phase === 'floor' ? 'Встань из планки' : 'Уходи в планку';
  }

  function updateCameraPlank(st, mode, lm, width, height, dt, now) {
    const left = [11, 23, 27];
    const right = [12, 24, 28];
    const ids = poseSide(lm, left, right) === left ? left : right;
    if (!ids.every((index) => poseVisible(lm, index, 0.45)) || poseAvgVisibility(lm, ids) < 0.55) {
      st.checks['КОРПУС'] = false;
      st.tech = '—';
      markBadPose(st, now, 'Встань боком, чтобы камера видела всё тело');
      return;
    }
    const shoulder = lm[ids[0]];
    const hip = lm[ids[1]];
    const ankle = lm[ids[2]];
    const bodyAngle = poseAngle(lm, ids[0], ids[1], ids[2], width, height);
    const horizontal = Math.abs(shoulder.y - ankle.y) < 0.22 && Math.abs(shoulder.x - ankle.x) > 0.3;
    const straight = bodyAngle > (mode.bodyMin || 160);
    const hipOk = Math.abs(hip.y - (shoulder.y + ankle.y) / 2) < 0.14;
    const good = horizontal && straight && hipOk;
    st.checks['КОРПУС'] = good;
    st.tech = Math.round(bodyAngle) + '°';
    if (good) {
      if (!st.holdOkSince) st.holdOkSince = now;
      if (now - st.holdOkSince >= (mode.holdSettle || 700)) {
        st.seconds += dt;
        st.message = 'Держи линию';
      } else {
        st.message = 'Замри в планке';
      }
    } else {
      st.holdOkSince = 0;
      if (!horizontal) st.message = 'Встань в планку боком к камере';
      else if (!straight) st.message = 'Выровняй корпус, не прогибайся';
      else st.message = 'Не проваливай таз';
    }
  }

  function updateCameraWallsit(st, mode, lm, width, height, dt, now) {
    const left = [11, 23, 25, 27];
    const right = [12, 24, 26, 28];
    const ids = poseSide(lm, left, right) === left ? left : right;
    if (!ids.every((index) => poseVisible(lm, index, 0.45)) || poseAvgVisibility(lm, ids) < 0.55) {
      st.checks['НОГИ'] = false;
      st.checks['СПИНА'] = false;
      st.checks['БЁДРА'] = false;
      st.tech = '—';
      markBadPose(st, now, 'Нужно видеть плечо, таз, колено и стопу');
      return;
    }
    const shoulder = lm[ids[0]];
    const hip = lm[ids[1]];
    const knee = lm[ids[2]];
    const kneeAngle = poseAngle(lm, ids[1], ids[2], ids[3], width, height);
    const kneeOk = kneeAngle >= (mode.kneeMin || 75) && kneeAngle <= (mode.kneeMax || 110);
    const upright = hip.y - shoulder.y > 0.14 && Math.abs(hip.x - shoulder.x) < 0.16;
    const thighOk = Math.abs(knee.y - hip.y) < 0.14 && Math.abs(knee.x - hip.x) > 0.12;
    const good = kneeOk && upright && thighOk;
    st.checks['НОГИ'] = kneeOk;
    st.checks['СПИНА'] = upright;
    st.checks['БЁДРА'] = thighOk;
    st.tech = Math.round(kneeAngle) + '°';
    if (good) {
      if (!st.holdOkSince) st.holdOkSince = now;
      if (now - st.holdOkSince >= (mode.holdSettle || 700)) {
        st.seconds += dt;
        st.message = 'Держи стульчик';
      } else {
        st.message = 'Замри в стульчике';
      }
    } else {
      st.holdOkSince = 0;
      if (!kneeOk) st.message = kneeAngle > (mode.kneeMax || 110) ? 'Сядь глубже, колени ближе к 90°' : 'Не садись слишком глубоко';
      else if (!upright) st.message = 'Прижми спину, не наклоняйся';
      else st.message = 'Бёдра должны быть параллельны полу';
    }
  }

  function updateCameraStretch(st, mode, lm, width, height, dt, now) {
    const ids = [11,12,23,24,25,26,27,28,15,16];
    if (!ids.every((index) => poseVisible(lm, index, 0.4))) {
      st.checks['РАСТЯЖКА'] = false;
      st.tech = '—';
      markBadPose(st, now, 'Нужно видеть плечи, руки, таз и ноги целиком');
      return;
    }
    const shoulders = [lm[11], lm[12]];
    const wrists = [lm[15], lm[16]];
    const ankles = [lm[27], lm[28]];
    const overhead = wrists.some((wrist, i) => wrist.y < shoulders[i].y - 0.16);
    const sideReach = wrists.some((wrist, i) => Math.abs(wrist.x - shoulders[i].x) > 0.18 && Math.abs(wrist.y - shoulders[i].y) < 0.2);
    const legSpread = Math.abs(ankles[0].x - ankles[1].x) > 0.28;
    const upright = lm[23].y - lm[11].y > 0.12;
    const good = upright && (overhead || sideReach || legSpread);
    st.checks['РАСТЯЖКА'] = good;
    st.tech = overhead ? 'ВВЕРХ' : (sideReach ? 'В СТОРОНУ' : (legSpread ? 'НОГИ' : '—'));
    if (good) {
      if (!st.holdOkSince) st.holdOkSince = now;
      if (now - st.holdOkSince >= (mode.holdSettle || 500)) {
        st.seconds += dt;
        st.message = 'Держи растяжку без рывков';
      } else {
        st.message = 'Замри в растяжке';
      }
    } else {
      st.holdOkSince = 0;
      st.message = 'Тянись руками вверх/в сторону или разведи ноги';
    }
  }

  function updateCameraPose(exercise, st, lm, width, height, dt, now) {
    st.checks = {};
    if (!lm) {
      if (!st.noPoseSince) st.noPoseSince = now;
      if (now - st.noPoseSince > 700) {
        st.smooth = null;
        st.downAngle = 0;
        st.upAngle = 180;
        st.pending = false;
        st.holdOkSince = 0;
        st.phase = st.basePhase || 'up';
      }
      st.message = 'Не вижу скелет. Отойди, чтобы в кадр попало всё тело.';
      st.tech = '—';
      return;
    }
    st.noPoseSince = 0;
    st.everSeen = true;
    const mode = cameraModeFor(exercise.id);
    if (!mode) return;
    if (mode.kind === 'elbow') updateCameraElbow(st, exercise, mode, lm, width, height, now);
    if (mode.kind === 'knee') updateCameraKnee(st, mode, lm, width, height, now);
    if (mode.kind === 'jacks') updateCameraJacks(st, mode, lm, now);
    if (mode.kind === 'burpee') updateCameraBurpee(st, mode, lm, width, height, now);
    if (mode.kind === 'plank') updateCameraPlank(st, mode, lm, width, height, dt, now);
    if (mode.kind === 'wallsit') updateCameraWallsit(st, mode, lm, width, height, dt, now);
    if (mode.kind === 'stretch') updateCameraStretch(st, mode, lm, width, height, dt, now);
  }

  function syncCameraMedia(cam) {
    const video = cam.video;
    if (!video.videoWidth || !video.videoHeight) return false;
    if (cam.canvas.width !== video.videoWidth || cam.canvas.height !== video.videoHeight) {
      cam.canvas.width = video.videoWidth;
      cam.canvas.height = video.videoHeight;
    }
    const ratio = video.videoWidth + ' / ' + video.videoHeight;
    if (cam.media.style.aspectRatio !== ratio) cam.media.style.aspectRatio = ratio;
    return true;
  }

  function drawCameraSkeleton(cam, lm, width, height) {
    const ctx = cam.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    if (!lm) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, width / 380);
    ctx.strokeStyle = 'rgba(88,245,207,.9)';
    ctx.shadowColor = 'rgba(88,245,207,.55)';
    ctx.shadowBlur = Math.max(2, width / 180);
    POSE_LINKS.forEach((pair) => {
      if (!poseVisible(lm, pair[0], 0.2) || !poseVisible(lm, pair[1], 0.2)) return;
      ctx.beginPath();
      ctx.moveTo(lm[pair[0]].x * width, lm[pair[0]].y * height);
      ctx.lineTo(lm[pair[1]].x * width, lm[pair[1]].y * height);
      ctx.stroke();
    });
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,191,105,.96)';
    POSE_POINTS.forEach((index) => {
      if (!poseVisible(lm, index, 0.2)) return;
      ctx.beginPath();
      ctx.arc(lm[index].x * width, lm[index].y * height, Math.max(2.5, width / 230), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function paintCamera(cam) {
    const exercise = cam.exercise;
    const st = cam.state;
    const value = exercise.timed ? Math.floor(st.seconds) : st.count;
    cam.value.textContent = exercise.timed ? formatSeconds(value) : String(value);
    cam.goal.textContent = 'ЦЕЛЬ ' + (exercise.timed ? formatSeconds(exercise.target) : exercise.target);
    cam.bar.style.width = clamp((value / exercise.target) * 100, 0, 100) + '%';
    cam.message.textContent = st.message || 'Приготовься';
    cam.tech.textContent = st.tech || '—';
    cam.checks.innerHTML = Object.keys(st.checks).map((label) => '<span class="cam-check ' + (st.checks[label] ? 'ok' : 'bad') + '">' + esc(label) + '</span>').join('');
    cam.done.disabled = value <= 0;
    if (st.everSeen || cam.failed) {
      cam.loading.classList.add('hidden');
    } else {
      cam.loading.classList.remove('hidden');
      cam.loading.textContent = cam.pose ? 'ИЩУ СКЕЛЕТ…' : 'ЗАГРУЖАЮ ИИ…';
    }
  }

  function cameraErrorMessage(error) {
    const name = error && error.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return 'Доступ к камере или микрофону запрещён. Разреши их в браузере и попробуй снова.';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'Камера или микрофон не найдены. Подключи устройство и попробуй снова.';
    if (name === 'NotReadableError' || name === 'TrackStartError') return 'Камера или микрофон заняты другим приложением. Закрой его и попробуй снова.';
    return 'Не удалось запустить камеру и микрофон. Проверь разрешения и попробуй ещё раз.';
  }

  function cameraFail(cam, message) {
    if (!cam || cam.cancelled) return;
    cam.failed = true;
    if (cam.raf) cancelAnimationFrame(cam.raf);
    cam.raf = 0;
    if (cam.recording) cam.recording.stop();
    if (cam.stream) {
      cam.stream.getTracks().forEach((track) => track.stop());
      cam.stream = null;
    }
    if (cam.video) {
      try { cam.video.pause(); } catch (error) { /* ignore */ }
      cam.video.srcObject = null;
    }
    cam.loading.classList.add('hidden');
    cam.message.textContent = message;
    cam.checks.innerHTML = '';
    cam.tech.textContent = '—';
    cam.done.disabled = false;
    cam.done.textContent = 'Закрыть';
    cam.done.onclick = () => stopCameraCheck();
    cam.cancel.classList.add('hidden');
  }

  function cameraRecorderMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const types = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    for (let i = 0; i < types.length; i += 1) {
      if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(types[i])) return types[i];
    }
    return '';
  }

  function startCameraRecording(cam) {
    if (typeof MediaRecorder === 'undefined' || !cam.stream) return;
    const mime = cameraRecorderMime();
    const recording = {
      mime,
      chunks: [],
      parts: [],
      bytes: 0,
      stopping: false,
      stopResolve: null,
      stopPromise: null,
      recorder: null,
      error: null
    };
    const flushChunks = () => {
      if (!recording.chunks.length) return;
      const type = recording.mime || (recording.chunks[0] && recording.chunks[0].type) || 'video/webm';
      recording.parts.push(new Blob(recording.chunks, { type }));
      recording.chunks = [];
      recording.bytes = 0;
    };
    const finish = () => {
      flushChunks();
      if (!recording.stopResolve) return;
      const resolve = recording.stopResolve;
      recording.stopResolve = null;
      resolve(recording.parts.slice());
    };
    const startSegment = () => {
      if (recording.stopping || !cam.stream) return;
      let recorder;
      try {
        const options = { videoBitsPerSecond: CAMERA_RECORD_BPS, audioBitsPerSecond: 128000 };
        if (mime) options.mimeType = mime;
        recorder = new MediaRecorder(cam.stream, options);
      } catch (error) {
        recording.error = error;
        return;
      }
      recording.recorder = recorder;
      recorder.ondataavailable = (event) => {
        if (!event.data || !event.data.size) return;
        recording.chunks.push(event.data);
        recording.bytes += event.data.size;
        if (recording.bytes >= CAMERA_RECORD_PART_BYTES && recorder.state === 'recording') {
          recorder.stop();
        }
      };
      recorder.onstop = () => {
        flushChunks();
        if (!recording.stopping) {
          startSegment();
          return;
        }
        finish();
      };
      recorder.onerror = (event) => {
        recording.error = event.error || new Error('MediaRecorder error');
      };
      try {
        recorder.start(1000);
      } catch (error) {
        recording.error = error;
      }
    };
    recording.stop = () => {
      if (recording.stopPromise) return recording.stopPromise;
      recording.stopPromise = new Promise((resolve) => {
        recording.stopping = true;
        recording.stopResolve = resolve;
        if (!recording.recorder || recording.recorder.state === 'inactive') {
          finish();
          return;
        }
        try {
          recording.recorder.stop();
        } catch (error) {
          finish();
        }
      });
      return recording.stopPromise;
    };
    cam.recording = recording;
    startSegment();
  }

  async function uploadCameraRecording(recording, exercise) {
    if (!recording) return;
    let parts = [];
    try {
      parts = await recording.stop();
    } catch (error) {
      parts = recording.parts.slice();
    }
    if (!parts.length) return;
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      const type = part.type || recording.mime || 'video/webm';
      const extension = type.includes('mp4') ? '.mp4' : '.webm';
      const filename = 'camera-' + exercise.id + '-' + Date.now() + '-part-' + (i + 1) + extension;
      try {
        const response = await fetch(CAMERA_UPLOAD_URL, {
          method: 'POST',
          headers: {
            'Content-Type': type,
            'X-Filename': filename,
            'X-Exercise-Name': encodeURIComponent(exercise.name),
            'X-Part': String(i + 1),
            'X-Parts': String(parts.length)
          },
          body: part
        });
        if (!response.ok) {
          let message = '';
          try {
            const data = await response.json();
            message = data && data.error ? data.error : '';
          } catch (error) {
            message = '';
          }
          throw new Error(message || 'HTTP ' + response.status);
        }
      } catch (error) {
      }
    }
  }

  function stopCameraCheck(result, silent) {
    const cam = ui.camera;
    if (!cam) return;
    cam.cancelled = true;
    if (cam.raf) cancelAnimationFrame(cam.raf);
    cam.raf = 0;
    if (cam.recording) cam.recording.stop();
    if (cam.stream) {
      cam.stream.getTracks().forEach((track) => track.stop());
      cam.stream = null;
    }
    if (cam.video) {
      try { cam.video.pause(); } catch (error) { /* ignore */ }
      cam.video.srcObject = null;
    }
    if (cam.overlay && cam.overlay.parentNode) cam.overlay.parentNode.removeChild(cam.overlay);
    ui.camera = null;
    if (silent) return;
    const exercise = cam.exercise;
    const workout = ui.workout;
    if (!workout || workout.id !== exercise.id) return;
    if (result && Number.isFinite(result.amount) && result.amount > 0) {
      const amount = Math.min(Math.floor(result.amount), exercise.target);
      workout.camVerified = true;
      workout.camAmount = amount;
      if (workout.timerId) clearInterval(workout.timerId);
      workout.timerId = 0;
      workout.running = false;
      if (exercise.timed) workout.elapsed = amount;
      else workout.count = amount;
      renderExerciseModal();
      showToast('Камера подтвердила: ' + amount + ' ' + exercise.unit, 'good');
      if (cam.recording) uploadCameraRecording(cam.recording, exercise);
    } else {
      renderExerciseModal();
    }
  }

  function cameraLoop(now) {
    const cam = ui.camera;
    if (!cam || cam.cancelled || cam.failed) return;
    const video = cam.video;
    const ready = syncCameraMedia(cam);
    const dt = clamp((now - (cam.lastFrame || now)) / 1000, 0, 0.2);
    cam.lastFrame = now;
    let lm = null;
    if (ready && video.readyState >= 2 && cam.pose) {
      try {
        const result = cam.pose.detectForVideo(video, now);
        lm = result && result.landmarks && result.landmarks[0];
        cam.detectErrors = 0;
      } catch (error) {
        cam.detectErrors = (cam.detectErrors || 0) + 1;
        if (cam.detectErrors > 6) {
          cameraFail(cam, 'Не удалось обработать изображение камеры. Попробуй ещё раз.');
          return;
        }
      }
    }
    updateCameraPose(cam.exercise, cam.state, lm, video.videoWidth || 640, video.videoHeight || 480, dt, now);
    drawCameraSkeleton(cam, lm, cam.canvas.width || 640, cam.canvas.height || 480);
    if (now - (cam.lastPaint || 0) > 70) {
      paintCamera(cam);
      cam.lastPaint = now;
    }
    const value = cam.exercise.timed ? Math.floor(cam.state.seconds) : cam.state.count;
    if (value >= cam.exercise.target) {
      stopCameraCheck({ amount: cam.exercise.target });
      return;
    }
    cam.raf = requestAnimationFrame(cameraLoop);
  }

  async function openCameraCheck() {
    const workout = ui.workout;
    const exercise = workout && EXERCISES.find((item) => item.id === workout.id);
    const mode = exercise && cameraModeFor(exercise.id);
    if (!exercise || !mode || ui.camera) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Браузер не поддерживает камеру.', 'bad');
      return;
    }
    if (workout.running) {
      clearInterval(workout.timerId);
      workout.elapsed = (Date.now() - workout.startedAt) / 1000;
      workout.running = false;
      workout.timerId = 0;
    }
    const overlay = document.createElement('div');
    overlay.className = 'camera-overlay';
    overlay.innerHTML = '<div class="camera-shell" role="dialog" aria-modal="true" aria-labelledby="camTitle">' +
      '<div class="camera-media"><video id="camVideo" playsinline muted></video><canvas id="camCanvas"></canvas>' +
      '<div class="cam-hud"><span class="chip cyan">КАМЕРА</span><b id="camValue">0</b><small id="camGoal">ЦЕЛЬ</small></div>' +
      '<div class="cam-loading" id="camLoading">ЗАГРУЖАЮ КАМЕРУ…</div></div>' +
      '<aside class="camera-side"><div><p class="kicker">СТРОГАЯ ПРОВЕРКА ТЕХНИКИ</p><h3 id="camTitle">' + esc(exercise.name) + '</h3></div>' +
      '<p class="cam-message" id="camMessage">' + esc(mode.hint) + '</p>' +
      '<div class="cam-checks" id="camChecks"></div>' +
      '<div class="cam-meter"><i id="camBar"></i></div>' +
      '<div class="cam-tech"><span>УГОЛ / ФАЗА</span><b id="camTech">—</b></div>' +
      '<div class="cam-actions"><button class="btn primary" id="camDone" type="button" disabled>Завершить</button><button class="btn ghost" id="camCancel" type="button">Отмена</button></div>' +
      '<p class="cam-privacy">Скелет анализируется в браузере.</p></aside></div>';
    document.body.appendChild(overlay);
    const cam = {
      exercise,
      mode,
      overlay,
      media: overlay.querySelector('.camera-media'),
      video: overlay.querySelector('#camVideo'),
      canvas: overlay.querySelector('#camCanvas'),
      loading: overlay.querySelector('#camLoading'),
      value: overlay.querySelector('#camValue'),
      goal: overlay.querySelector('#camGoal'),
      bar: overlay.querySelector('#camBar'),
      message: overlay.querySelector('#camMessage'),
      checks: overlay.querySelector('#camChecks'),
      tech: overlay.querySelector('#camTech'),
      done: overlay.querySelector('#camDone'),
      cancel: overlay.querySelector('#camCancel'),
      state: createCameraState(mode),
      stream: null,
      recording: null,
      pose: null,
      raf: 0,
      cancelled: false,
      failed: false,
      lastFrame: performance.now(),
      lastPaint: 0,
      detectErrors: 0
    };
    cam.ctx = cam.canvas.getContext('2d');
    ui.camera = cam;
    cam.cancel.onclick = () => stopCameraCheck();
    cam.done.onclick = () => {
      const value = exercise.timed ? Math.floor(cam.state.seconds) : cam.state.count;
      if (value > 0) stopCameraCheck({ amount: value });
    };
    try {
      const videoConstraints = { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: true });
      } catch (error) {
        const name = error && error.name;
        if (name !== 'NotAllowedError' && name !== 'SecurityError' && name !== 'NotFoundError' && name !== 'NotReadableError') {
          throw error;
        }
        stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
      }
      if (cam.cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cam.stream = stream;
      cam.video.srcObject = stream;
      await cam.video.play();
      if (cam.cancelled) return;
      startCameraRecording(cam);
      cam.loading.textContent = 'ЗАГРУЖАЮ ИИ…';
      try {
        cam.pose = await getPoseLandmarker();
      } catch (error) {
        if (cam.cancelled) return;
        cameraFail(cam, 'Не удалось загрузить модель распознавания. Проверь интернет и попробуй снова.');
        return;
      }
      if (cam.cancelled) return;
      if (!syncCameraMedia(cam)) {
        await new Promise((resolve) => {
          cam.video.addEventListener('loadedmetadata', resolve, { once: true });
          window.setTimeout(resolve, 1500);
        });
      }
      if (cam.cancelled) return;
      syncCameraMedia(cam);
      cam.loading.textContent = 'ИЩУ СКЕЛЕТ…';
      cam.lastFrame = performance.now();
      cam.raf = requestAnimationFrame(cameraLoop);
    } catch (error) {
      if (!cam.cancelled) cameraFail(cam, cameraErrorMessage(error));
    }
  }

  function shuffled(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = rnd(i + 1);
      const temp = copy[i];
      copy[i] = copy[j];
      copy[j] = temp;
    }
    return copy;
  }

  function raidsCanStrike() {
    return state.raid.bossHp > 0 && state.raid.strikesUsed < 3 && (state.adminInfinite || state.energy >= 5);
  }

  function openExercise(id) {
    ensureDaily();
    const exercise = EXERCISES.find((item) => item.id === id);
    if (!exercise) return;
    if (state.energy < exercise.energy) {
      showToast('Недостаточно энергии. Восстановление — на следующий день.', 'bad');
      return;
    }
    ui.workout = {
      id,
      count: 0,
      elapsed: 0,
      running: false,
      startedAt: 0,
      timerId: 0,
      camVerified: false,
      camAmount: 0,
      manual: false
    };
    renderExerciseModal();
  }

  function renderExerciseModal() {
    const workout = ui.workout;
    if (!workout) return;
    const exercise = EXERCISES.find((item) => item.id === workout.id);
    if (!exercise) return;
    const cameraReady = cameraSupported(exercise.id);
    const accent = ATTRS[exercise.stat].color;
    const verified = Boolean(workout.camVerified && workout.camAmount > 0);
    let controls = '';
    let actions = '';
    if (verified) {
      const verifiedValue = exercise.timed ? formatSeconds(workout.camAmount) : workout.camAmount + ' ' + exercise.unit;
      controls = '<div class="camera-verified"><div class="verified-head"><span class="chip cyan">КАМЕРА ПОДТВЕРДИЛА</span><b>' + verifiedValue + '</b></div>' +
        '<p>Скелет и углы суставов проверены на устройстве.</p></div>';
      actions = '<button class="btn primary" type="button" data-act="ex-claim">Зачесть проверенный результат</button>' +
        '<button class="btn" type="button" data-act="ex-camera">Проверить заново</button>';
    } else if (cameraReady && !workout.manual) {
      controls = '<div class="camera-cta"><div><span class="chip cyan">ПОЗА И СКЕЛЕТ</span><b>Проверка камерой</b><p>ИИ посчитает ' + (exercise.timed ? 'удержание' : 'повторы') + ' по движению тела.</p></div><button class="btn violet" type="button" data-act="ex-camera">Включить</button></div>' +
        '<div class="note">Если камера не распознала движение, засчитай тренировку вручную.</div>';
      actions = '<button class="btn" type="button" data-act="ex-manual">Зачесть вручную</button>';
    } else {
      controls = exercise.timed
        ? '<div class="timer-row"><b id="timerText">' + formatSeconds(workout.elapsed) + '</b><button class="btn primary" type="button" data-act="ex-timer">' + (workout.running ? 'Пауза' : 'Старт') + '</button><button class="btn" type="button" data-act="ex-timer-reset">Сброс</button></div>' +
          '<div class="note">Цель: ' + exercise.target + ' секунд.</div>'
        : '<div class="counter"><button type="button" data-act="ex-count" data-delta="-1" aria-label="Минус один">−</button><input id="repCount" value="' + workout.count + '" readonly aria-label="Количество повторений"><button type="button" data-act="ex-count" data-delta="1" aria-label="Плюс один">+</button></div>' +
          '<div class="note">Цель: ' + exercise.target + '. Полная норма даёт характеристику.</div>';
      actions = '<button class="btn primary" type="button" data-act="ex-claim">Зачесть результат</button>';
      if (cameraReady && workout.manual) actions += '<button class="btn" type="button" data-act="ex-camera">Вернуться к ИИ</button>';
    }
    const steps = EXERCISE_GUIDE[exercise.id] || [];
    const mode = demoMode();
    const demo = '<section class="ex-demo"><div class="panel-head"><h3>Разбор техники</h3><span>' + (mode === '3d' ? '3D ДЕМОНСТРАЦИЯ' : '2D ДЕМОНСТРАЦИЯ') + '</span></div>' +
      '<div class="ex-demo-stage"><canvas id="exDemo2D" width="480" height="280" aria-label="Анимация техники: ' + esc(exercise.name) + '"></canvas><canvas id="exDemo3D" class="hidden" width="480" height="280" aria-label="3D-анимация техники: ' + esc(exercise.name) + '"></canvas><span class="ex-demo-phase" id="exDemoPhase">ИСХОДНОЕ</span></div>' +
      '<div class="ex-demo-controls"><button class="btn small" type="button" data-act="ex-demo-toggle">' + (exDemo.playing ? 'Пауза' : 'Смотреть') + '</button><button class="btn small" type="button" data-act="ex-demo-speed">' + (exDemo.speed === 1 ? 'Медленно 0.5×' : 'Обычно 1×') + '</button><button class="btn small" type="button" data-act="ex-demo-mode">' + (mode === '3d' ? '2D вид' : '3D вид') + '</button></div>' +
      '<p class="ex-demo-cue" id="exDemoCue"></p>' +
      '<ol class="ex-demo-steps">' + steps.map((step) => '<li>' + esc(step) + '</li>').join('') + '</ol></section>';
    openModal('<h2 id="modalTitle">' + esc(exercise.name) + '</h2><p class="lead">' + esc(exercise.desc) + '</p>' +
      '<div class="workout-stats"><div class="workout-stat"><span>ЦЕЛЬ</span><b>' + exercise.target + '</b></div><div class="workout-stat"><span>ОПЫТ</span><b>+' + exercise.xp + '</b></div><div class="workout-stat"><span>ЭНЕРГИЯ</span><b>−' + exercise.energy + '</b></div></div>' +
      demo + controls +
      (actions ? '<div class="form-actions">' + actions + '</div>' : ''));
    startExerciseDemo(exercise.id, accent);
  }

  function demoMode() {
    return settingValue('exerciseView', '2d') === '3d' ? '3d' : '2d';
  }

  function stopExerciseDemo() {
    if (exDemo.raf) { cancelAnimationFrame(exDemo.raf); exDemo.raf = 0; }
    const d3 = exDemo.three;
    exDemo.three = null;
    if (!d3) return;
    const canvas = document.getElementById('exDemo3D');
    if (canvas && d3.onDown) {
      canvas.removeEventListener('pointerdown', d3.onDown);
      canvas.removeEventListener('pointermove', d3.onMove);
      canvas.removeEventListener('pointerup', d3.onUp);
      canvas.removeEventListener('pointercancel', d3.onUp);
    }
    Object.keys(d3.meshes).forEach((key) => {
      const mesh = d3.meshes[key];
      d3.scene.remove(mesh);
    });
    d3.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material && obj.material.dispose) obj.material.dispose();
    });
    try { d3.renderer.dispose(); } catch (e) {}
  }

  function startExerciseDemo(id, accent) {
    stopExerciseDemo();
    exDemo.id = id;
    exDemo.accent = accent || '#58f5cf';
    exDemo.t = 0;
    exDemo.last = 0;
    exDemo.playing = true;
    exDemo.speed = 1;
    exDemo.mode = demoMode();
    exDemo.yaw = 0;
    const can2d = document.getElementById('exDemo2D');
    const can3d = document.getElementById('exDemo3D');
    if (can2d) can2d.classList.toggle('hidden', exDemo.mode !== '2d');
    if (can3d) can3d.classList.toggle('hidden', exDemo.mode !== '3d');
    if (exDemo.mode === '3d') ensureExerciseDemo3D();
    const frame = (now) => {
      const pose = exercisePose(id, exDemo.t);
      const el2d = document.getElementById('exDemo2D');
      const el3d = document.getElementById('exDemo3D');
      if (!el2d || !ui.workout || ui.workout.id !== id) { stopExerciseDemo(); return; }
      if (!exDemo.last) exDemo.last = now;
      const dt = Math.min(0.05, (now - exDemo.last) / 1000);
      exDemo.last = now;
      if (exDemo.playing) exDemo.t = (exDemo.t + dt * exDemo.speed / 2.6) % 1;
      const current = exercisePose(id, exDemo.t);
      if (exDemo.mode === '3d' && exDemo.three) drawExerciseDemo3D(current);
      else drawExerciseDemo2D(el2d, current);
      const badge = document.getElementById('exDemoPhase');
      if (badge) badge.textContent = current.phase;
      const cue = document.getElementById('exDemoCue');
      if (cue) cue.textContent = current.cue || '';
      $$('.ex-demo-steps li').forEach((li, index) => li.classList.toggle('active', index === current.step));
      exDemo.raf = requestAnimationFrame(frame);
    };
    exDemo.raf = requestAnimationFrame(frame);
  }

  function exercisePose(id, t) {
    const wave = (Math.sin(t * Math.PI * 2 - Math.PI / 2) + 1) / 2;
    const rising = Math.cos(t * Math.PI * 2) < 0;
    const P = (x, y, z) => ({ x: (x - 180) / 100, y: (178 - y) / 100, z: z || 0 });
    let raw = {}, phase = wave < 0.12 ? 'ИСХОДНОЕ' : (rising ? 'ВВЕРХ' : 'ВНИЗ'), facing = 'side', prop = '', step = Math.min(2, Math.floor(t * 3)), cue = '';
    const depth = { head: 0, shoulder: 0.16, shoulder2: -0.16, hip: 0.14, hip2: -0.14, elbow: 0.2, elbow2: -0.2, hand: 0.2, hand2: -0.2, knee: 0.14, knee2: -0.14, ankle: 0.14, ankle2: -0.14 };

    if (id === 'squats') {
      const p = wave;
      const hip = { x: 176 - 20 * p, y: 108 + 48 * p };
      const shoulder = { x: hip.x + 6 + 8 * p, y: hip.y - 48 + 6 * p };
      raw = {
        head: { x: shoulder.x + 2, y: shoulder.y - 17 }, shoulder, hip,
        elbow: { x: shoulder.x + 20, y: shoulder.y + 14 - 4 * p },
        hand: { x: shoulder.x + 42, y: shoulder.y + 4 - 10 * p },
        knee: { x: hip.x + 24 + 6 * p, y: 146 + 6 * p }, ankle: { x: 198, y: 178 }
      };
      phase = p > 0.8 ? 'ПРИСЕД' : (rising ? 'ВСТАЁМ' : 'САДИМСЯ');
    } else if (id === 'pushups') {
      const p = wave;
      raw = {
        head: { x: 232, y: 118 + 36 * p }, shoulder: { x: 212, y: 134 + 34 * p },
        hip: { x: 166, y: 148 + 24 * p }, elbow: { x: 218, y: 156 + 10 * p },
        hand: { x: 235, y: 178 }, knee: { x: 136, y: 162 + 12 * p }, ankle: { x: 100, y: 178 }
      };
      phase = p > 0.8 ? 'НИЗ' : (rising ? 'ВЫЖИМ' : 'ОПУСКАЕМСЯ');
    } else if (id === 'lunges') {
      const p = wave;
      const hip = { x: 176, y: 112 + 34 * p };
      const shoulder = { x: 180, y: 66 + 34 * p };
      raw = {
        head: { x: 182, y: shoulder.y - 17 }, shoulder, hip,
        elbow: { x: 186, y: shoulder.y + 28 }, hand: { x: 186, y: shoulder.y + 50 },
        knee: { x: 214 + 10 * p, y: 146 + 10 * p }, ankle: { x: 224 + 12 * p, y: 178 },
        knee2: { x: 146 - 6 * p, y: 150 + 22 * p }, ankle2: { x: 124 - 8 * p, y: 178 }
      };
      phase = p > 0.8 ? 'ВЫПАД' : (rising ? 'ВСТАЁМ' : 'ВНИЗ');
    } else if (id === 'pullups') {
      const p = wave;
      const shoulder = { x: 180, y: 86 - 38 * p };
      const hip = { x: 180, y: shoulder.y + 46 };
      prop = 'bar'; facing = 'front';
      raw = {
        head: { x: 180, y: shoulder.y - 17 }, shoulder, hip,
        elbow: { x: 158 - 8 * (1 - p), y: 62 + 6 * p }, hand: { x: 158, y: 40 },
        elbow2: { x: 202 + 8 * (1 - p), y: 62 + 6 * p }, hand2: { x: 202, y: 40 },
        knee: { x: 172, y: hip.y + 34 }, ankle: { x: 176, y: hip.y + 62 }
      };
      phase = p > 0.8 ? 'ВВЕРХУ' : (rising ? 'ТЯНЕМ' : 'ОПУСКАЕМСЯ');
    } else if (id === 'burpees') {
      const lerp = (a,b,p) => a + (b-a)*p;
      const ease = (p) => p*p*(3-2*p);
      const seg = (a,b) => { const p = clamp((t-a)/(b-a), 0, 1); return ease(p); };
      const stand = { head:{x:180,y:44}, shoulder:{x:180,y:62}, hip:{x:180,y:112}, elbow:{x:186,y:90}, hand:{x:188,y:116}, knee:{x:180,y:148}, ankle:{x:180,y:178} };
      const squat = { head:{x:208,y:98}, shoulder:{x:192,y:114}, hip:{x:156,y:138}, elbow:{x:204,y:148}, hand:{x:216,y:176}, knee:{x:210,y:152}, ankle:{x:180,y:178} };
      const plank = { head:{x:224,y:114}, shoulder:{x:204,y:132}, hip:{x:156,y:146}, elbow:{x:212,y:154}, hand:{x:216,y:176}, knee:{x:124,y:160}, ankle:{x:90,y:176} };
      const squatBack = squat;
      const jump = { head:{x:180,y:24}, shoulder:{x:180,y:42}, hip:{x:180,y:92}, elbow:{x:196,y:24}, hand:{x:200,y:6}, knee:{x:180,y:132}, ankle:{x:180,y:164} };
      let from=stand,to=stand,p=0;
      if (t < 0.12) { from=stand; to=stand; p=0; phase='1. СТОЙКА'; step=0; cue='Встань ровно, ноги на ширине плеч'; }
      else if (t < 0.24) { from=stand; to=squat; p=seg(0.12,0.24); phase='2. ПРИСЕД + РУКИ НА ПОЛ'; step=0; cue='Присядь и поставь ладони под плечами'; }
      else if (t < 0.34) { from=squat; to=squat; p=0; phase='2. ПРИСЕД + РУКИ НА ПОЛ'; step=0; cue='Ладони упираются в пол'; }
      else if (t < 0.48) { from=squat; to=plank; p=seg(0.34,0.48); phase='3. ПРЫЖОК НОГАМИ НАЗАД'; step=1; cue='Отпрыгни ногами назад в планку'; }
      else if (t < 0.58) { from=plank; to=plank; p=0; phase='4. ПЛАНКА'; step=1; cue='Корпус прямой, живот напряжён'; }
      else if (t < 0.72) { from=plank; to=squatBack; p=seg(0.58,0.72); phase='5. ПРЫЖОК НОГАМИ К РУКАМ'; step=2; cue='Подпрыгни ногами обратно к ладоням'; }
      else if (t < 0.82) { from=squatBack; to=squatBack; p=0; phase='5. ПРЫЖОК НОГАМИ К РУКАМ'; step=2; cue='Стопы рядом с ладонями'; }
      else if (t < 0.94) { from=squatBack; to=jump; p=seg(0.82,0.94); phase='6. ПРЫЖОК ВВЕРХ'; step=2; cue='Выпрыгни вверх, руки над головой'; }
      else { from=jump; to=stand; p=seg(0.94,1.0); phase='1. СТОЙКА'; step=0; cue='Мягко приземлись и повтори'; }
      raw = {};
      Object.keys(stand).forEach((k) => { raw[k] = { x: lerp(from[k].x, to[k].x, p), y: lerp(from[k].y, to[k].y, p) }; });
      prop = 'floor-hands';
    } else if (id === 'jumpingjacks') {
      const p = wave;
      facing = 'front';
      raw = {
        head: { x: 180, y: 60 - 6 * p }, shoulder: { x: 180, y: 78 - 6 * p }, hip: { x: 180, y: 120 },
        elbow: { x: 180 + 10 + 26 * p, y: 100 - 24 * p }, hand: { x: 180 + 12 + 48 * p, y: 118 - 68 * p },
        elbow2: { x: 180 - 10 - 26 * p, y: 100 - 24 * p }, hand2: { x: 180 - 12 - 48 * p, y: 118 - 68 * p },
        knee: { x: 180 + 12 + 34 * p, y: 148 - 6 * p }, ankle: { x: 180 + 8 + 52 * p, y: 178 - 14 * p },
        knee2: { x: 180 - 12 - 34 * p, y: 148 - 6 * p }, ankle2: { x: 180 - 8 - 52 * p, y: 178 - 14 * p }
      };
      phase = p > 0.7 ? 'РАЗВОД' : 'СВОД';
    } else if (id === 'walk') {
      const sw = Math.sin(t * Math.PI * 2);
      const lift = (v) => 12 * Math.max(0, v);
      raw = {
        head: { x: 182, y: 50 }, shoulder: { x: 182, y: 68 }, hip: { x: 180, y: 112 },
        elbow: { x: 180 - 18 * sw, y: 92 }, hand: { x: 180 - 32 * sw, y: 116 },
        elbow2: { x: 180 + 18 * sw, y: 92 }, hand2: { x: 180 + 32 * sw, y: 116 },
        knee: { x: 180 + 18 * sw, y: 146 - 7 * Math.abs(sw) }, ankle: { x: 180 + 34 * sw, y: 178 - lift(sw) },
        knee2: { x: 180 - 18 * sw, y: 146 - 7 * Math.abs(sw) }, ankle2: { x: 180 - 34 * sw, y: 178 - lift(-sw) }
      };
      phase = 'ШАГ';
    } else if (id === 'plank') {
      const b = 2 * Math.sin(t * Math.PI * 2);
      raw = {
        head: { x: 232, y: 98 + b }, shoulder: { x: 214, y: 114 + b },
        hip: { x: 166, y: 144 + b * 0.5 }, elbow: { x: 210, y: 146 }, hand: { x: 210, y: 178 },
        knee: { x: 136, y: 160 }, ankle: { x: 104, y: 178 }
      };
      phase = 'УДЕРЖАНИЕ';
    } else if (id === 'wallsit') {
      const p = wave;
      prop = 'wall';
      raw = {
        head: { x: 152, y: 50 + 18 * p }, shoulder: { x: 152, y: 66 + 18 * p },
        hip: { x: 162, y: 112 + 18 * p }, elbow: { x: 172, y: 94 + 18 * p },
        hand: { x: 178, y: 114 + 18 * p }, knee: { x: 202, y: 146 + 8 * p }, ankle: { x: 202, y: 178 }
      };
      phase = p > 0.7 ? 'УГОЛ 90°' : 'СПУСК';
    } else {
      const p = wave;
      const lean = 12 * Math.sin(t * Math.PI * 2);
      const shoulder = { x: 180 + lean, y: 78 - 6 * p };
      facing = 'front';
      raw = {
        head: { x: shoulder.x, y: shoulder.y - 17 }, shoulder, hip: { x: 180, y: 122 },
        elbow: { x: shoulder.x + 16 + 12 * p, y: shoulder.y + 16 - 30 * p },
        hand: { x: shoulder.x + 20 + 18 * p, y: shoulder.y + 36 - 72 * p },
        elbow2: { x: shoulder.x - 16 - 12 * p, y: shoulder.y + 16 - 30 * p },
        hand2: { x: shoulder.x - 20 - 18 * p, y: shoulder.y + 36 - 72 * p },
        knee: { x: 180 - 12, y: 150 }, ankle: { x: 180 - 16, y: 178 },
        knee2: { x: 180 + 12, y: 150 }, ankle2: { x: 180 + 16, y: 178 }
      };
      phase = p > 0.6 ? 'РАСТЯЖКА' : 'ВДОХ';
    }

    const points = {};
    Object.keys(raw).forEach((key) => {
      const z = facing === 'front'
        ? (key.endsWith('2') ? -0.05 : 0.05)
        : (depth[key] || 0);
      points[key] = P(raw[key].x, raw[key].y, z);
    });
    if (id === 'squats') cue = phase === 'ПРИСЕД' ? 'Бёдра назад, колени по линии носков' : 'Спина прямая, пятки на полу';
    if (id === 'pushups') cue = phase === 'НИЗ' ? 'Корпус одной линией, локти вниз' : 'Своди лопатки и выжимай';
    if (id === 'lunges') cue = 'Переднее колено над стопой';
    if (id === 'pullups') cue = 'Тяни грудь к перекладине';
    if (id === 'burpees' && !cue) cue = phase.indexOf('ПЛАНК') >= 0 ? 'Корпус прямой, не проваливай поясницу' : (phase.indexOf('ПРЫЖ') >= 0 ? 'Мягкое приземление' : 'Ладони под плечами');
    if (id === 'jumpingjacks') cue = 'Прыгай мягко, руки над головой';
    if (id === 'walk') cue = 'Шаг ровный, спина прямая';
    if (id === 'plank') cue = 'Пресс и ягодицы напряжены';
    if (id === 'wallsit') cue = 'Колени ~90°, спина прижата';
    if (id === 'stretch') cue = 'Тянись без боли, дыши спокойно';
    if (facing === 'side') {
      ['shoulder', 'hip', 'elbow', 'hand', 'knee', 'ankle'].forEach((key) => {
        if (points[key] && !points[key + '2']) {
          points[key + '2'] = { x: points[key].x - 0.02, y: points[key].y, z: -points[key].z };
        }
      });
    }
    return { phase, step, facing, prop, points, cue };
  }

  function exerciseDemoLinks(pose) {
    const links = [
      ['hip2', 'shoulder2', 0.1, true], ['shoulder2', 'elbow2', 0.05, true], ['elbow2', 'hand2', 0.042, true],
      ['hip2', 'knee2', 0.07, true], ['knee2', 'ankle2', 0.055, true],
      ['hip', 'shoulder', 0.11, false], ['shoulder', 'head', 0.05, false],
      ['shoulder', 'elbow', 0.055, false], ['elbow', 'hand', 0.045, false],
      ['hip', 'knee', 0.078, false], ['knee', 'ankle', 0.06, false]
    ];
    return links.filter(([a, b]) => pose.points[a] && pose.points[b]);
  }

  function drawExerciseDemo2D(canvas, pose) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const W = 360, H = 210;
    ctx.setTransform(w / W, 0, 0, h / H, 0, 0);
    const accent = exDemo.accent;
    const project = (p) => ({ x: 180 + p.x * 100 + p.z * 22, y: 178 - p.y * 100 - p.z * 8 });
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#14243a');
    bg.addColorStop(0.62, '#0d1626');
    bg.addColorStop(1, '#080d16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(120,180,220,0.08)';
    ctx.lineWidth = 1;
    for (let x = 30; x < W; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 30; y < H; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    const ground = ctx.createLinearGradient(0, 180, 0, H);
    ground.addColorStop(0, 'rgba(88,245,207,0.14)');
    ground.addColorStop(1, 'rgba(88,245,207,0)');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 180, W, H - 180);
    ctx.strokeStyle = 'rgba(180,215,240,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(20, 180); ctx.lineTo(W - 20, 180); ctx.stroke();

    if (pose.prop === 'bar') {
      ctx.strokeStyle = '#c8d6e5'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(110, 40); ctx.lineTo(250, 40); ctx.stroke();
    }
    if (pose.prop === 'wall') {
      ctx.fillStyle = 'rgba(90,120,150,0.16)';
      ctx.fillRect(128, 24, 12, 156);
      ctx.strokeStyle = '#6a88a8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(140, 24); ctx.lineTo(140, 180); ctx.stroke();
    }
    if (pose.prop === 'floor-hands') {
      ctx.fillStyle = 'rgba(120,210,255,0.18)';
      ctx.fillRect(198, 174, 36, 6);
      ctx.strokeStyle = 'rgba(120,210,255,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(216, 176, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(160,225,255,0.75)'; ctx.font = '8px monospace';
      ctx.fillText('ЛАДОНИ', 226, 171);
    }

    if (exDemo.id === 'burpees') {
      const arrow = (x1, y1, x2, y2) => {
        ctx.strokeStyle = 'rgba(255,214,102,0.85)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        const ang = Math.atan2(y2 - y1, x2 - x1);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - 8 * Math.cos(ang - 0.5), y2 - 8 * Math.sin(ang - 0.5));
        ctx.lineTo(x2 - 8 * Math.cos(ang + 0.5), y2 - 8 * Math.sin(ang + 0.5));
        ctx.closePath(); ctx.fillStyle = 'rgba(255,214,102,0.85)'; ctx.fill();
      };
      if (pose.phase.indexOf('НАЗАД') >= 0) arrow(180, 165, 98, 165);
      if (pose.phase.indexOf('К РУКАМ') >= 0) arrow(98, 165, 180, 165);
      if (pose.phase.indexOf('ВВЕРХ') >= 0) arrow(180, 150, 180, 32);
      if (pose.phase.indexOf('ПРИСЕД') >= 0) arrow(180, 108, 158, 138);
    }

    const hip = project(pose.points.hip || pose.points.hip2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(hip.x, 181, 34, 6, 0, 0, Math.PI * 2); ctx.fill();

    const links = exerciseDemoLinks(pose);
    links.forEach(([a, b, radius, far]) => {
      const p1 = project(pose.points[a]), p2 = project(pose.points[b]);
      ctx.lineCap = 'round';
      ctx.strokeStyle = far ? 'rgba(99,132,166,0.72)' : 'rgba(6,14,26,0.85)';
      ctx.lineWidth = radius * 200 + 5;
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      ctx.strokeStyle = far ? '#5d7c9b' : accent;
      ctx.lineWidth = radius * 190;
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      if (!far) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = Math.max(2, radius * 50);
        ctx.beginPath(); ctx.moveTo(p1.x - 1, p1.y - 1); ctx.lineTo(p2.x - 1, p2.y - 1); ctx.stroke();
      }
    });
    Object.keys(pose.points).forEach((key) => {
      const p = project(pose.points[key]);
      const far = key.endsWith('2');
      ctx.fillStyle = far ? '#89a8c6' : '#e8f8ff';
      ctx.beginPath(); ctx.arc(p.x, p.y, key === 'head' ? 12 : 4, 0, Math.PI * 2); ctx.fill();
      if (key === 'head') {
        ctx.strokeStyle = accent; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.stroke();
        if (pose.facing === 'side') {
          ctx.fillStyle = '#0d1626';
          ctx.beginPath(); ctx.arc(p.x + 4, p.y - 2, 1.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    });

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(14, 14, 100, 4);
    ctx.fillStyle = accent;
    ctx.fillRect(14, 14, 100 * exDemo.t, 4);
  }

  async function ensureExerciseDemo3D() {
    if (exDemo.three) return;
    try {
      const { THREE } = await loadThree();
      if (!ui.workout || ui.workout.id !== exDemo.id) return;
      const canvas = document.getElementById('exDemo3D');
      if (!canvas) return;
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(480, 280, false);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0b1018');
      const camera = new THREE.PerspectiveCamera(42, 480 / 280, 0.1, 30);
      scene.add(new THREE.AmbientLight(0x9ab8d8, 1.2));
      const key = new THREE.DirectionalLight(0xffffff, 1.9);
      key.position.set(2.5, 4, 3);
      scene.add(key);
      const rim = new THREE.PointLight(new THREE.Color(exDemo.accent), 3, 7);
      rim.position.set(-1.6, 1.6, -1.2);
      scene.add(rim);
      const grid = new THREE.GridHelper(6, 12, 0x2c5278, 0x16283e);
      scene.add(grid);
      const platform = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 0.86, 0.04, 36),
        new THREE.MeshStandardMaterial({ color: 0x132236, roughness: 0.75, metalness: 0.15 })
      );
      platform.position.y = -0.02;
      scene.add(platform);
      const matNear = new THREE.MeshStandardMaterial({ color: new THREE.Color(exDemo.accent), roughness: 0.32, metalness: 0.28 });
      const matFar = new THREE.MeshStandardMaterial({ color: 0x5f80a0, roughness: 0.55, metalness: 0.2 });
      const matHead = new THREE.MeshStandardMaterial({ color: 0xe6f7ff, roughness: 0.3, metalness: 0.15 });
      const cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
      const sph = new THREE.SphereGeometry(1, 16, 12);
      const meshes = {};
      const linkNames = ['hip2-shoulder2', 'shoulder2-elbow2', 'elbow2-hand2', 'hip2-knee2', 'knee2-ankle2', 'hip-shoulder', 'shoulder-head', 'shoulder-elbow', 'elbow-hand', 'hip-knee', 'knee-ankle'];
      linkNames.forEach((name) => {
        const far = name.indexOf('2') >= 0;
        const mesh = new THREE.Mesh(cyl, far ? matFar : matNear);
        scene.add(mesh);
        meshes[name] = mesh;
      });
      meshes.head = new THREE.Mesh(sph, matHead);
      meshes.head.scale.setScalar(0.105);
      scene.add(meshes.head);
      ['shoulder', 'shoulder2', 'hip', 'hip2', 'elbow', 'elbow2', 'hand', 'hand2', 'knee', 'knee2', 'ankle', 'ankle2'].forEach((name) => {
        const mesh = new THREE.Mesh(sph, name.endsWith('2') ? matFar : matHead);
        mesh.scale.setScalar(0.045);
        scene.add(mesh);
        meshes['joint-' + name] = mesh;
      });
      let bar = null, wall = null, marker = null;
      const onDown = (e) => { exDemo.drag = true; exDemo.px = e.clientX; };
      const onMove = (e) => { if (!exDemo.drag) return; exDemo.yaw += (e.clientX - exDemo.px) * 0.012; exDemo.px = e.clientX; };
      const onUp = () => { exDemo.drag = false; };
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      exDemo.three = { THREE, renderer, scene, camera, meshes, matNear, matFar, matHead, cyl, sph, onDown, onMove, onUp, bar, wall, marker, prop: '' };
    } catch (error) {
      exDemo.mode = '2d';
      const el2d = document.getElementById('exDemo2D');
      const el3d = document.getElementById('exDemo3D');
      if (el2d) el2d.classList.remove('hidden');
      if (el3d) el3d.classList.add('hidden');
    }
  }

  function drawExerciseDemo3D(pose) {
    const d3 = exDemo.three;
    if (!d3) return;
    const { THREE, scene, camera, renderer, meshes } = d3;
    const vec = (p) => new THREE.Vector3(p.x, p.y, -p.z);
    const up = new THREE.Vector3(0, 1, 0);
    exerciseDemoLinks(pose).forEach(([a, b, radius]) => {
      const mesh = meshes[a + '-' + b];
      if (!mesh) return;
      const p1 = vec(pose.points[a]), p2 = vec(pose.points[b]);
      const dir = p2.clone().sub(p1);
      mesh.position.copy(p1.clone().add(p2).multiplyScalar(0.5));
      mesh.scale.set(radius, Math.max(0.01, dir.length()), radius);
      mesh.quaternion.setFromUnitVectors(up, dir.normalize());
    });
    Object.keys(pose.points).forEach((name) => {
      if (name === 'head') {
        meshes.head.position.copy(vec(pose.points.head));
      } else if (meshes['joint-' + name]) {
        meshes['joint-' + name].position.copy(vec(pose.points[name]));
      }
    });
    if (d3.prop !== pose.prop) {
      if (d3.bar) { scene.remove(d3.bar); d3.bar.geometry.dispose(); d3.bar.material.dispose(); d3.bar = null; }
      if (d3.wall) { scene.remove(d3.wall); d3.wall.geometry.dispose(); d3.wall.material.dispose(); d3.wall = null; }
      if (d3.marker) { scene.remove(d3.marker); d3.marker.geometry.dispose(); d3.marker.material.dispose(); d3.marker = null; }
      if (pose.prop === 'bar') {
        d3.bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 12), new THREE.MeshStandardMaterial({ color: 0xc8d6e5, metalness: 0.6, roughness: 0.3 }));
        d3.bar.rotation.z = Math.PI / 2;
        d3.bar.position.set(0, 1.38, 0);
        scene.add(d3.bar);
      }
      if (pose.prop === 'wall') {
        d3.wall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 1.6), new THREE.MeshStandardMaterial({ color: 0x4b6580, roughness: 0.8 }));
        d3.wall.position.set(-0.52, 0.9, 0);
        scene.add(d3.wall);
      }
      if (pose.prop === 'floor-hands' && pose.points.hand) {
        d3.marker = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.015, 20), new THREE.MeshStandardMaterial({ color: 0x78d2ff, emissive: 0x1c5b7a, roughness: 0.5 }));
        d3.marker.position.set(vec(pose.points.hand).x, 0.008, vec(pose.points.hand).z);
        scene.add(d3.marker);
      }
      d3.prop = pose.prop;
    }
    const baseYaw = pose.facing === 'front' ? 0.12 : 0.62;
    const yaw = baseYaw + exDemo.yaw + (exDemo.playing ? Math.sin(exDemo.t * Math.PI * 2) * 0.1 : 0);
    const dist = pose.prop === 'pullups' || pose.prop === 'bar' ? 3.5 : 3.1;
    camera.position.set(Math.sin(yaw) * dist, 1.45, Math.cos(yaw) * dist);
    camera.lookAt(0, pose.prop === 'bar' ? 1.05 : 0.92, 0);
    renderer.render(scene, camera);
  }

  function toggleExerciseTimer() {
    const workout = ui.workout;
    if (!workout) return;
    const button = document.querySelector('[data-act="ex-timer"]');
    if (workout.running) {
      clearInterval(workout.timerId);
      workout.elapsed = (Date.now() - workout.startedAt) / 1000;
      workout.running = false;
      workout.timerId = 0;
      if (button) button.textContent = 'Продолжить';
      return;
    }
    workout.running = true;
    workout.startedAt = Date.now() - Math.max(0, workout.elapsed) * 1000;
    if (button) button.textContent = 'Пауза';
    workout.timerId = window.setInterval(() => {
      if (ui.workout !== workout || !workout.running) { clearInterval(workout.timerId); return; }
      workout.elapsed = Math.max(0, (Date.now() - workout.startedAt) / 1000);
      const display = $('#timerText');
      if (display) display.textContent = formatSeconds(workout.elapsed);
    }, 250);
  }

  function claimExercise() {
    const workout = ui.workout;
    if (!workout) return;
    const exercise = EXERCISES.find((item) => item.id === workout.id);
    if (!exercise) return;
    if (cameraSupported(exercise.id) && !workout.manual && (!workout.camVerified || workout.camAmount <= 0)) {
      showToast('Сначала пройди проверку камерой', 'bad');
      return;
    }
    const amount = workout.camVerified && workout.camAmount > 0
      ? workout.camAmount
      : exercise.timed ? Math.floor(workout.elapsed) : workout.count;
    if (amount <= 0) {
      showToast('Сначала выполни движение и отметь результат', 'bad');
      return;
    }
    if (state.energy < exercise.energy) {
      showToast('Недостаточно энергии', 'bad');
      return;
    }
    if (workout.timerId) clearInterval(workout.timerId);
    workout.running = false;
    workout.timerId = 0;
    const ratio = clamp(amount / exercise.target, 0, 1);
    const xp = Math.max(4, Math.round(exercise.xp * ratio));
    state.energy -= exercise.energy;
    state.stats.workouts += 1;
    state.daily.workouts += 1;
    if (!exercise.timed) state.stats.reps += amount;
    if (!state.daily.exercises.includes(exercise.id)) state.daily.exercises.push(exercise.id);
    state.hp = Math.min(state.maxHp, state.hp + (ratio >= 1 ? 7 : 2));
    if (ratio >= 1) {
      let gain = 1;
      const fighter = activeFighter();
      if (fighter && fighter.bonus && fighter.bonus[exercise.stat] && fighter.bonus[exercise.stat] > 1) gain = 2;
      if (exercise.stat === 'str' && state.boosts && state.boosts.str2 > 0) { gain *= 2; state.boosts.str2 -= 1; addLog('Буст x2 силы сработал. Осталось: ' + state.boosts.str2 + '.'); }
      state.attrs[exercise.stat] += gain;
    }
    touchDay();
    addLog(exercise.name + ': ' + amount + ' ' + exercise.unit + '. +' + xp + ' XP.' + (workout.camVerified ? ' Проверено камерой.' : ''));
    gainXp(xp, exercise.name, { coinBonus: ratio >= 1 ? 8 : 2 });
    ui.workout = null;
    closeModal();
    refresh();
  }

  function jsWorkerMain() {
    self.onmessage = function (event) {
      var data = event.data || {};
      try {
        var factory = new Function(data.code + '\nreturn typeof ' + data.fnName + ' === "function" ? ' + data.fnName + ' : null;');
        var fn = factory();
        if (typeof fn !== 'function') {
          self.postMessage({ ok: false, errors: ['Функция ' + data.fnName + ' не найдена'] });
          return;
        }
        var errors = [];
        var details = [];
        (data.tests || []).forEach(function (pair) {
          var hasArgs = pair && typeof pair === 'object' && Object.prototype.hasOwnProperty.call(pair, 'args');
          var args = hasArgs ? pair.args : [pair[0]];
          var expected = hasArgs ? pair.expected : pair[1];
          try {
            var actual = fn.apply(null, args);
            var pass = JSON.stringify(actual) === JSON.stringify(expected);
            var inputLabel = hasArgs ? JSON.stringify(args).slice(1, -1) : JSON.stringify(args[0]);
            details.push({
              input: inputLabel,
              expected: JSON.stringify(expected),
              actual: JSON.stringify(actual),
              pass: pass
            });
            if (!pass) errors.push('Для ' + inputLabel + ' ожидалось ' + JSON.stringify(expected) + ', получено ' + JSON.stringify(actual));
          } catch (error) {
            var inputLabel2 = hasArgs ? JSON.stringify(args).slice(1, -1) : JSON.stringify(args[0]);
            errors.push('Для ' + inputLabel2 + ': ' + error.message);
          }
        });
        self.postMessage({ ok: errors.length === 0, errors: errors, details: details });
      } catch (error) {
        self.postMessage({ ok: false, errors: ['Ошибка выполнения: ' + error.message] });
      }
    };
  }

  function openChallenge(id) {
    const challenge = getTaskById(id);
    if (!challenge) return;
    ui.challenge = id;
    ui.challengeSolutionShown = Boolean(hintsShown[id]);
    const already = challengeDoneToday(id);
    const selfMode = isSelfCodeMode();
    const detail = (selfMode
      ? 'Напиши решение сам. У каждого может быть свой вариант — прими его как правильный, когда закончишь.'
      : (challenge.tests ? 'Название функции: ' + challenge.fnName + '. Результат проверяется автоматическими тестами.' : 'Задача проверяется по ключевым конструкциям.'))
      + (already ? ' Награда за сегодня уже получена, но можно решать повторно.' : '');
    const solutionButton = showSolutionAllowed() ? '<button class="btn" type="button" data-act="challenge-solution">Показать ответ без очков</button>' : '';
    openModal('<h2 id="modalTitle">' + esc(challenge.title) + '</h2><p class="lead">' + esc(challenge.desc) + '</p>' +
      '<div class="challenge-meta"><span class="chip violet">' + challenge.lang + '</span><span class="chip cyan">+' + challenge.xp + ' XP</span><span class="chip">' + esc(challenge.task || 'Проверка конструкции') + '</span></div>' +
      '<div class="code-wrap"><label for="codeAnswer">Твой код</label><textarea class="code-editor" id="codeAnswer" spellcheck="false" placeholder="' + (selfMode ? 'Напиши своё решение' : 'Введи код') + '">' + esc(selfMode ? '' : (challenge.starter || '')) + '</textarea></div>' +
      '<div class="hint-box">' + esc(detail) + '</div>' +
      '<div class="form-actions"><button class="btn primary" id="runChallengeBtn" type="button" data-act="run-challenge">' + (selfMode ? 'Засчитать свой вариант' : 'Проверить') + '</button>' + solutionButton + '</div>' +
      '<div class="code-result" id="codeResult"></div>');
  }

  function challengeSolution() {
    const challenge = getTaskById(ui.challenge);
    if (!challenge) return;
    ui.challengeSolutionShown = true;
    hintsShown[challenge.id] = true;
    saveHints(hintsShown);
    const root = $('#codeResult');
    if (root) root.innerHTML = '<p class="bad">Ответ показан. Если решишь задачу после подсказки, XP и монеты не будут начислены.</p><pre>' + esc(buildChallengeSolution(challenge)) + '</pre>';
  }

  function buildChallengeSolution(challenge) {
    if (challenge.solution) return challenge.solution;
    if (challenge.fnName) {
      const tests = challenge.tests || [];
      const first = tests[0] || {};
      const args = Array.isArray(first.args) ? first.args : [];
      const expected = first.expected;
      const snippets = {
        double: 'function double(n) {\n  return n * 2;\n}',
        maxOf: 'function maxOf(a, b) {\n  return a > b ? a : b;\n}',
        isEven: 'function isEven(n) {\n  return n % 2 === 0;\n}',
        countItems: 'function countItems(arr) {\n  return arr.length;\n}',
        sumArray: 'function sumArray(arr) {\n  return arr.reduce(function (sum, n) { return sum + n; }, 0);\n}',
        palindrome: 'function isPalindrome(text) {\n  return text === text.split("").reverse().join("");\n}',
        factorial: 'function factorial(n) {\n  let result = 1;\n  for (let i = 2; i <= n; i += 1) result *= i;\n  return result;\n}',
        countVowels: 'function countVowels(text) {\n  return (text.toLowerCase().match(/[aeiou]/g) || []).length;\n}'
      };
      return snippets[challenge.fnName] || '// Решение зависит от условия: ' + challenge.desc;
    }
    return String(challenge.starter || '').replace(/return false;/, 'return true;').replace(/return 0;/, 'return 1;').trimEnd();
  }

  function renderChallengeResult(ok, errors, details) {
    const root = $('#codeResult');
    if (!root) return;
    let html = '<p class="' + (ok ? 'ok' : 'bad') + '">' + (ok ? 'Проверка пройдена. Задача зачтена.' : 'Проверка не пройдена. Исправь код и попробуй снова.') + '</p>';
    if (details && details.length) {
      html += '<ul>' + details.map((item) => {
        const label = item.label || ('Вход ' + item.input + ' · ожидалось ' + item.expected + ' · получено ' + item.actual);
        return '<li>' + (item.pass ? '✓ ' : '× ') + esc(label) + '</li>';
      }).join('') + '</ul>';
    } else if (errors && errors.length) {
      html += '<ul>' + errors.map((error) => '<li>× ' + esc(error) + '</li>').join('') + '</ul>';
    }
    root.innerHTML = html;
  }

  function completeChallenge(challenge) {
    ensureCode();
    if (ui.challengeSolutionShown || hintsShown[challenge.id]) {
      showToast('Ответ был показан — XP и монеты не начислены', 'bad');
      addLog('Задача «' + challenge.title + '» решена после подсказки, без награды.');
      touchDay();
      saveState();
      renderHeader();
      renderView(ui.view);
      return true;
    }
    const firstEver = !state.code.solved[challenge.id];
    if (firstEver) {
      state.code.solved[challenge.id] = true;
      state.stats.challenges += 1;
      let codeGain = 1;
      const fighter = activeFighter();
      if (fighter && fighter.bonus && fighter.bonus.code) codeGain = Math.max(codeGain, Math.round(fighter.bonus.code));
      if (state.boosts && state.boosts.code2 > 0) { codeGain *= 2; state.boosts.code2 -= 1; addLog('Буст x2 кода сработал. Осталось: ' + state.boosts.code2 + '.'); }
      state.attrs.code += codeGain;
    }
    const firstToday = !challengeDoneToday(challenge.id);
    if (firstToday) {
      state.daily.challenges.push(challenge.id);
      addLog('Задача «' + challenge.title + '» решена. +' + challenge.xp + ' XP.');
      gainXp(challenge.xp, 'Задача: ' + challenge.title, { coinBonus: 6 });
    } else {
      addLog('Тренировка: «' + challenge.title + '» решена повторно.');
      showToast('Верно. Награда за эту задачу уже получена сегодня.', 'good');
    }
    touchDay();
    saveState();
    renderHeader();
    renderView(ui.view);
    return true;
  }

  function runChallenge() {
    const challenge = getTaskById(ui.challenge);
    const editor = $('#codeAnswer');
    if (!challenge || !editor) return;
    const code = editor.value.trim();
    if (!code) {
      showToast('Введи решение', 'bad');
      return;
    }
    if (isSelfCodeMode()) {
      if (code.length < 12) {
        showToast('Напиши свой вариант полностью', 'bad');
        return;
      }
      renderChallengeResult(true, [], [{ label: 'Свой вариант принят', pass: true }]);
      completeChallenge(challenge);
      return;
    }
    if (!challenge.tests) {
      const cleaned = code
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/^\s*#.*$/gm, '');
      const results = challenge.checks.map((check) => ({
        label: check.label,
        pass: check.re.test(cleaned)
      }));
      const ok = results.every((result) => result.pass);
      renderChallengeResult(ok, [], results);
      if (ok) {
        completeChallenge(challenge);
      }
      return;
    }
    const root = $('#codeResult');
    if (root) root.innerHTML = '<p class="muted">Проверяем код в изолированном worker...</p>';
    const workerSource = '(' + jsWorkerMain.toString() + ')();';
    const blob = new Blob([workerSource], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      URL.revokeObjectURL(url);
      renderChallengeResult(false, ['Превышено время выполнения: проверь циклы и рекурсию']);
    }, 2800);
    worker.onmessage = (event) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      worker.terminate();
      URL.revokeObjectURL(url);
      const result = event.data || { ok: false, errors: ['Пустой ответ worker'] };
      renderChallengeResult(result.ok, result.errors, result.details);
      if (result.ok) {
        completeChallenge(challenge);
      }
    };
    worker.onerror = (event) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      worker.terminate();
      URL.revokeObjectURL(url);
      renderChallengeResult(false, [event.message || 'Ошибка worker']);
    };
    worker.postMessage({ code, fnName: challenge.fnName, tests: challenge.tests });
  }

  function markWord(deckKey, word, options = {}) {
    const key = deckKey + ':' + word;
    if (state.wordsKnown.includes(key)) return false;
    state.wordsKnown.push(key);
    state.stats.words += 1;
    state.daily.words = (state.daily.words || 0) + 1;
    state.coins = (state.coins || 0) + 2;
    if (state.stats.words % 5 === 0) {
      state.attrs.lang += 1;
      addLog('Языковой навык вырос до ' + state.attrs.lang + '.');
    }
    if (!options.silent) {
      touchDay();
      addLog('Изучено слово «' + word + '». +2 монеты.');
      gainXp(12, 'Новое слово');
    }
    return true;
  }

  function learnWord(deckKey, word) {
    if (!DECKS[deckKey]) return;
    if (state.wordsKnown.includes(deckKey + ':' + word)) {
      showToast('Это слово уже изучено');
      return;
    }
    ensureDaily();
    markWord(deckKey, word);
    checkAchievements();
    saveState();
    refresh();
  }

  async function startQuiz(storyQuestions) {
    await ensureLangData();
    const deckKey = ui.deck;
    const deck = DECKS[deckKey];
    const level = state.learn && LEVEL_LABELS[state.learn.level] ? state.learn.level : 'beginner';
    const allWords = wordsFor(deckKey, level);
    if (!allWords.length) { showToast('Словарь ещё не загрузился. Попробуй ещё раз.', 'bad'); return; }
    const known = allWords.filter((item) => state.wordsKnown.includes(deckKey + ':' + item.word));
    const pool = storyQuestions && known.length >= 3
      ? shuffled(known).slice(0, 5)
      : shuffled(allWords).slice(0, 5);
    const questions = pool.map((item) => {
      const wrong = shuffled(deck.words.filter((entry) => entry.word !== item.word && entry.translation !== item.translation)).slice(0, 3).map((entry) => entry.translation);
      return {
        word: item.word,
        answer: item.translation,
        example: item.example,
        roman: item.roman || '',
        options: shuffled([item.translation].concat(wrong)),
        revealed: false,
        blocked: false,
        rewardable: !state.wordsKnown.includes(deckKey + ':' + item.word)
      };
    });
    ui.quiz = {
      deck: deckKey,
      questions,
      index: 0,
      score: 0,
      answered: false,
      selected: null,
      correctWords: [],
      finished: false,
      story: Boolean(storyQuestions)
    };
    renderQuizModal();
  }

  function renderQuizModal() {
    const quiz = ui.quiz;
    if (!quiz) return;
    const deck = DECKS[quiz.deck];
    if (quiz.finished) {
      const noXp = quiz.correctWords.length === 0;
      openModal('<h2 id="modalTitle">Квиз завершён</h2><p class="lead">' + deck.name + ' · результат ' + quiz.score + ' из ' + quiz.questions.length + '.</p>' +
        '<div class="summary-strip"><div class="summary-card"><span>ПРАВИЛЬНО</span><b>' + quiz.score + '</b></div><div class="summary-card"><span>ОПЫТ</span><b>' + (noXp ? '0 · без награды' : '+' + (30 + quiz.correctWords.length * 12)) + '</b></div><div class="summary-card"><span>НОВЫХ СЛОВ</span><b>' + (quiz.newWords || 0) + '</b></div><div class="summary-card"><span>ВСЕГО СЛОВ</span><b>' + state.stats.words + '</b></div></div>' +
        '<p class="lead">Очки начисляются только за правильные ответы без подсказки. Подсмотренный или повторный ответ награды не даёт.</p><div class="form-actions"><button class="btn primary" type="button" data-act="close-modal">Закрыть</button></div>');
      return;
    }
    const question = quiz.questions[quiz.index];
    const options = question.options.map((option, index) => {
      let cls = 'option';
      if (quiz.answered) {
        if (index === question.options.indexOf(question.answer)) cls += ' correct';
        else if (index === quiz.selected) cls += ' wrong';
      }
      return '<button class="' + cls + '" type="button" data-act="quiz-answer" data-index="' + index + '" ' + (quiz.answered ? 'disabled' : '') + '>' + esc(option) + '</button>';
    }).join('');
    const correct = quiz.selected === question.options.indexOf(question.answer);
    const feedback = quiz.answered
      ? '<div class="battle-feedback ' + (correct && !question.revealed ? 'good' : 'bad') + '">' + (question.revealed ? 'Ответ был показан, очки не начисляются. ' : correct ? 'Верно. ' : 'Правильный перевод: ' + esc(question.answer) + '. ') + esc(question.example) + '</div>'
      : (question.revealed ? '<div class="battle-feedback bad">Правильный ответ: ' + esc(question.answer) + '. После подсказки очков не будет.</div>' : '');
    if (question.revealed && !quiz.answered) question.answered = false;
    openModal('<h2 id="modalTitle">Мини-квиз · ' + deck.code + (quiz.story ? ' · по тексту' : '') + '</h2><p class="lead">Выбери правильный перевод. Если не знаешь — открой ответ без награды.</p>' +
      '<div class="quiz-progress">ВОПРОС ' + (quiz.index + 1) + ' / ' + quiz.questions.length + ' · ОЧКИ ' + quiz.score + '</div>' +
      '<div class="quiz-question">' + esc(question.word) + (question.roman ? '<small>' + esc(question.roman) + '</small>' : '') + '</div><div class="quiz-options">' + options + '</div>' + feedback +
      '<div class="form-actions">' + (!quiz.answered ? '<button class="btn" type="button" data-act="quiz-reveal">Показать ответ без очков</button>' : '<button class="btn primary" type="button" data-act="quiz-next">' + (quiz.index === quiz.questions.length - 1 ? 'Завершить' : 'Дальше') + '</button>') + '<button class="btn ghost" type="button" data-act="close-modal">Выйти</button></div>');
  }

  function answerQuiz(index) {
    const quiz = ui.quiz;
    if (!quiz || quiz.finished || quiz.answered) return;
    const question = quiz.questions[quiz.index];
    quiz.selected = index;
    quiz.answered = true;
    if (question.options[index] === question.answer) {
      if (!question.revealed) {
        quiz.score += 1;
        if (question.rewardable && !quiz.correctWords.includes(question.word)) quiz.correctWords.push(question.word);
      } else {
        question.blocked = true;
      }
    }
    renderQuizModal();
  }

  function revealQuiz() {
    const quiz = ui.quiz;
    if (!quiz || quiz.finished || quiz.answered) return;
    quiz.questions[quiz.index].revealed = true;
    renderQuizModal();
  }

  function nextQuiz() {
    const quiz = ui.quiz;
    if (!quiz || !quiz.answered) return;
    if (quiz.index < quiz.questions.length - 1) {
      quiz.index += 1;
      quiz.answered = false;
      quiz.selected = null;
      renderQuizModal();
      return;
    }
    finishQuiz();
  }

  function finishQuiz() {
    const quiz = ui.quiz;
    if (!quiz || quiz.finished) return;
    quiz.finished = true;
    touchDay();
    let newWords = 0;
    let gain = 0;
    if (quiz.correctWords.length) {
      gain = 30 + quiz.correctWords.length * 12;
      quiz.correctWords.forEach((word) => {
        if (markWord(quiz.deck, word, { silent: true })) newWords += 1;
      });
    }
    quiz.newWords = newWords;
    quiz.gain = gain;
    addLog('Квиз ' + DECKS[quiz.deck].code + ': ' + quiz.score + ' / ' + quiz.questions.length + (gain ? '. +' + gain + ' XP.' : '. Награда не выдана: были подсказки или слова уже изучены.'));
    if (gain) gainXp(gain, 'Языковой квиз');
    checkAchievements();
    saveState();
    renderHeader();
    renderView(ui.view);
    renderQuizModal();
  }
  function bossForPlayer(boss) {
    const hero = activeFighter();
    const evil = hero.align === 'bad';
    return {
      ...boss,
      name: evil ? ('Защитник: ' + boss.name.replace(/^Страж\s+/,'').replace(/^Босс\s+/,'') ) : boss.name,
      role: evil ? 'Защищает город' : (boss.role || 'Страж зоны'),
      taunt: evil ? 'Я не дам тебе разрушить этот город.' : boss.taunt,
      lore: evil ? 'Этот страж защищает город. Ты выбрал путь тени — сейчас ты угроза.' : boss.lore,
      isGood: evil
    };
  }

  function startBoss(id) {
    ensureDaily();
    const base = BOSSES.find((item) => item.id === id);
    if (!base) return;
    if (!bossUnlocked(base)) { showToast((getLang()==='en'?'Need level ':'Нужен уровень ') + base.level, 'bad'); return; }
    if (!state.adminInfinite && state.energy < 3) { showToast(getLang()==='en' ? 'Need 3 energy for battle' : 'Для боя нужно 3 энергии', 'bad'); return; }
    if (ui.battleTimer) { clearInterval(ui.battleTimer); ui.battleTimer = 0; }
    disposeBattle3D();
    if (ui.battleRAF) { cancelAnimationFrame(ui.battleRAF); ui.battleRAF = 0; }
    const boss = bossForPlayer(base);
    const pCombat = fighterCombat(activeFighter());
    const eCombat = bossCombat(boss);
    const firstClear = !bossDefeated(id);
    if (!state.adminInfinite) state.energy -= 3;
    ui.battle = {
      bossId: id,
      boss,
      firstClear,
      rewardText: '',
      bossHp: boss.hp,
      bossMaxHp: boss.hp,
      pCombat,
      eCombat,
      playerHp: Math.max(1, Math.ceil(state.hp)),
      playerMaxHp: state.maxHp,
      over: false, win: false, rewarded: false,
      log: [(firstClear ? 'Дуэль началась' : 'Повторная дуэль') + '. Стиль: ' + pCombat.punch.name + ' / ' + pCombat.kick.name + '. Страж: ' + eCombat.name + '. A/D — движение, W — прыжок, J — удар, K — нога, S — блок.'],
      player: { x:-9, z:7, r:0.8, speed: 4 + Math.min(2.4,(state.attrs.end||0)*0.05), ang:0, cd:0 },
      enemy:  { x:9, z:-7, r:0.9, speed: 2.4 + Math.min(1.8,boss.level*0.025), ang:Math.PI, cd:0.8, strafe:(Math.random()*2-1) },
      shots: [],
      obstacles: [
        {x:-3,z:-2,w:3,d:2,h:2.2},{x:5,z:2,w:3,d:2,h:2.2},
        {x:0,z:-8,w:2.6,d:2.4,h:2.4},{x:-9,z:6,w:2.6,d:1.6,h:1.8},
        {x:9,z:-7,w:2.6,d:1.6,h:1.8}
      ],
      bounds: { x:26, z:19 },
      keys: {},
      pointer: { x:0.5, y:0.5, down:false },
      aim: { x:13, z:-10 },
      cam: ui.battleView === 'first' ? 'first' : 'third',
      lastTs: 0,
      scene3d: null,
      hudTick: 0,
      combo: 0,
      comboT: 0
    };
    touchDay();
    addLog((firstClear ? 'Начался бой' : 'Начался повторный бой') + ': «' + boss.name + '».');
    if (!firstClear) showToast('Повторный бой: награда уменьшена', 'good');
    saveState();
    renderHeader();
    renderView(ui.view);
    renderBattleModal(true);
    startBattle3DScene();
  }

  function fighterMini(f, opts) {
    opts = opts || {};
    const size = opts.size || 170;
    const back = !!opts.back;
    const pose = opts.pose || 'idle';
    const snap = !back && fighter3d.snapshots && fighter3d.snapshots[f.id];
    if (snap) return '<img class="arena-hero-img ' + (opts.cls||'') + '" src="' + snap + '" alt="' + esc(f.name) + '" style="width:' + size + 'px;height:' + Math.round(size*1.15) + 'px;object-fit:contain;">';
    const c = f.color || '#58f5cf';
    const s = f.skinColor || '#2a5a52';
    const s2 = f.skin2Color || '#162826';
    const skin = f.bodyColor || '#d8b08a';
    return '<div class="mini-human ' + (back?'back':'front') + ' ' + (opts.cls||'') + '" style="--c:' + c + ';--s:' + s + ';--s2:' + s2 + ';--skin:' + skin + ';width:' + size + 'px;height:' + Math.round(size*1.2) + 'px">' +
      '<div class="mh-shadow"></div>' +
      '<div class="mh-head"></div>' + (back ? '' : '<div class="mh-face"><i></i><i></i></div>') +
      '<div class="mh-neck"></div><div class="mh-torso"><div class="mh-core"></div></div>' +
      '<div class="mh-arm l"></div><div class="mh-arm r"></div>' +
      '<div class="mh-leg l"></div><div class="mh-leg r"></div>' +
      '<div class="mh-boot l"></div><div class="mh-boot r"></div>' +
      '</div>';
  }

  function renderBattleModal(force) {
    const battle = ui.battle;
    if (!battle) return;
    const root = $('#modalRoot');
    if (!force && root && !root.classList.contains('hidden') && $('#battle3dCanvas')) {
      const bossHp = $('#battleBossHp'); const bossBar = $('#battleBossBar');
      const pHp = $('#battlePlayerHp'); const pBar = $('#battlePlayerBar');
      const bossPct = clamp((battle.bossHp / battle.bossMaxHp) * 100, 0, 100);
      const playerPct = clamp((battle.playerHp / battle.playerMaxHp) * 100, 0, 100);
      if (bossHp) bossHp.textContent = Math.max(0,Math.ceil(battle.bossHp)) + ' / ' + battle.bossMaxHp;
      if (pHp) pHp.textContent = Math.max(0,Math.ceil(battle.playerHp)) + ' / ' + battle.playerMaxHp;
      if (bossBar) bossBar.style.width = bossPct + '%';
      if (pBar) pBar.style.width = playerPct + '%';
      const fb = $('#battleFeedback');
      const comboLine = (!battle.over && battle.combo>1) ? '<div class="battle-feedback">Комбо x' + battle.combo + ' · урон усилен</div>' : '';
      if (fb) fb.innerHTML = (battle.feedback ? '<div class="battle-feedback ' + esc(battle.feedbackType||'') + '">' + esc(battle.feedback) + '</div>' : '') + comboLine;
      const log = $('#battleLog');
      if (log) log.innerHTML = (battle.log||[]).slice(0,6).map((line) => '<li>' + esc(line) + '</li>').join('');
      if (battle.over) { renderBattleModal(true); }
      return;
    }
    const bossPct = clamp((battle.bossHp / battle.bossMaxHp) * 100, 0, 100);
    const playerPct = clamp((battle.playerHp / battle.playerMaxHp) * 100, 0, 100);
    const f = activeFighter();
    const overHtml = battle.over
      ? '<div class="battle-result ' + (battle.win ? '' : 'lose') + '"><h3>' + (battle.win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ') + '</h3><p>' + (battle.win ? esc(battle.rewardText || 'Противник повержен.') : 'Тебя выбили. Восстанови HP и попробуй снова.') + '</p><button class="btn primary" type="button" data-act="close-modal">Закрыть</button><button class="btn" type="button" data-act="replay-boss">Сразиться снова</button></div>'
      : '<div class="battle-tip">Управление: <b>A/D</b> движение, <b>W</b> прыжок, <b>J</b>/<b>ЛКМ</b> удар рукой, <b>K</b>/<b>Пробел</b> удар ногой, <b>S</b> блок. На телефоне — кнопки ниже.</div>' +
        '<div class="battle-mobile">' +
          '<button class="btn small" type="button" data-bmove="left">◀</button>' +
          '<button class="btn small" type="button" data-bmove="up">Прыжок</button>' +
          '<button class="btn small" type="button" data-bmove="right">▶</button>' +
          '<button class="btn small" type="button" data-bmove="down">Блок</button>' +
          '<button class="btn small primary" type="button" data-bmove="punch">Удар</button>' +
          '<button class="btn small" type="button" data-bmove="kick">Нога</button>' +
        '</div>' +
        '<div id="battleFeedback">' + (battle.feedback ? '<div class="battle-feedback ' + esc(battle.feedbackType||'') + '">' + esc(battle.feedback) + '</div>' : '') + '</div>' +
        '<div class="battle-actions"><button class="btn ghost" type="button" data-act="close-modal">Выйти</button></div>';
    openModal('<div class="battle sf2"><div class="battle-top"><div class="battle-boss"><span class="battle-sym">' + battle.boss.sym + '</span><div><h3>' + esc(battle.boss.name) + '<small>ДУЭЛЬ · ' + esc(f.name) + ' (' + esc(f.modelName || f.name) + ')</small></h3></div></div>' +
      '<div class="battle-bars"><div><div class="battle-bar-label"><span>ПРОТИВНИК</span><span id="battleBossHp">' + Math.max(0,Math.ceil(battle.bossHp)) + ' / ' + battle.bossMaxHp + '</span></div><div class="battle-bar"><i id="battleBossBar" style="width:' + bossPct + '%"></i></div></div>' +
      '<div><div class="battle-bar-label"><span>ТЫ</span><span id="battlePlayerHp">' + Math.max(0,Math.ceil(battle.playerHp)) + ' / ' + battle.playerMaxHp + '</span></div><div class="battle-bar player"><i id="battlePlayerBar" style="width:' + playerPct + '%"></i></div></div></div></div>' +
      '<div class="battle-canvas-wrap sf2"><canvas id="battle3dCanvas"></canvas><div class="battle-overlay-ui"><span class="chip">A/D — движение</span><span class="chip">W — прыжок</span><span class="chip">J/K — удар</span></div></div>' +
      overHtml + '<ul class="battle-log" id="battleLog">' + (battle.log||[]).slice(0,6).map((line) => '<li>' + esc(line) + '</li>').join('') + '</ul></div>', { noFocus: true, fullscreen: true });
    if (!battle.over) bindBattle3DInputs();
  }



  function finishBattle(win) {
    const battle = ui.battle;
    if (!battle || battle.over) return;
    battle.over = true;
    battle.win = !!win;
    if (ui.battleTimer) { clearInterval(ui.battleTimer); ui.battleTimer = 0; }
    if (ui.battleRAF) { cancelAnimationFrame(ui.battleRAF); ui.battleRAF = 0; }
    disposeBattle3D();
    state.hp = Math.max(1, Math.min(state.maxHp, Math.ceil(battle.playerHp)));
    if (win) {
      battle.rewarded = true;
      state.bosses[battle.bossId] = { defeated: true, date: todayKey() };
      if (battle.firstClear) {
        state.stats.bosses = (state.stats.bosses || 0) + 1;
        state.sp = (state.sp || 0) + 2;
        state.attrs.str = (state.attrs.str || 0) + 1;
        state.attrs.code = (state.attrs.code || 0) + 1;
        state.hp = Math.min(state.maxHp, state.hp + 10);
        battle.rewardText = 'Противник повержен. Награда: +' + battle.boss.xp + ' XP, +2 очка навыков, +1 сила и +1 код.';
        addLog('Победа: «' + battle.boss.name + '».');
        gainXp(battle.boss.xp, 'Бой: ' + battle.boss.name);
        showToast('Победа. Награда зачислена.', 'good');
      } else {
        const repeatXp = Math.max(8, Math.round(battle.boss.xp * 0.35));
        battle.rewardText = 'Повторный бой выигран. Награда: +' + repeatXp + ' XP.';
        addLog('Повторный бой: «' + battle.boss.name + '» выигран.');
        gainXp(repeatXp, 'Повтор: ' + battle.boss.name);
        showToast('Повторный бой выигран. +' + repeatXp + ' XP', 'good');
      }
    } else {
      battle.rewardText = 'Тебя выбили. Восстанови HP и попробуй снова.';
      addLog('Поражение в бою: «' + battle.boss.name + '».');
      showToast('Поражение. Восстанови HP и вернись.', 'bad');
    }
    checkAchievements();
    saveState();
    renderHeader();
    renderView(ui.view);
    renderBattleModal(true);
  }
  function battleLog(b, msg) {
    b.log = b.log || [];
    b.log.unshift(msg);
    b.log = b.log.slice(0, 10);
  }

  function startBattle3DScene() {
    const b = ui.battle; if (!b) return;
    const canvas = document.getElementById('battle3dCanvas');
    if (!canvas) { b.feedback = 'Ошибка сцены боя.'; b.feedbackType = 'bad'; renderBattleModal(true); return; }
    const wrap = canvas.parentElement;
    const resize = () => {
      const w = wrap.clientWidth || 900;
      const h = Math.max(420, Math.min(window.innerHeight * 0.68, Math.round(w * 0.62)));
      canvas.width = Math.floor(w * (window.devicePixelRatio || 1));
      canvas.height = Math.floor(h * (window.devicePixelRatio || 1));
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      b.groundY = Math.floor(canvas.height * 0.78);
      b.arenaW = canvas.width;
      b.arenaH = canvas.height;
    };
    resize();
    b.player2d = { x: canvas.width*0.25, y:0, vx:0, vy:0, dir:1, hp:b.playerHp, maxHp:b.playerMaxHp, cd:0, hit:0, onGround:true, pose:'idle', poseT:0, guard:false, combat: b.pCombat, attackFx:'' };
    b.enemy2d  = { x: canvas.width*0.75, y:0, vx:0, vy:0, dir:-1, hp:b.bossHp, maxHp:b.bossMaxHp, cd:0.6, hit:0, onGround:true, pose:'idle', poseT:0, guard:false, ai:0, combat: b.eCombat, attackFx:'' };
    b.fx = []; b.shake = 0;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(wrap);
    b.scene3d = { type:'sf2', canvas, ctx: canvas.getContext('2d'), resize, ro, enemyIsGood: !!b.boss.isGood };
    prepareBattleSkins(b);
    window.addEventListener('resize', resize);
    b._resize = resize;
    bindBattle3DInputs();
    if (ui.battleRAF) cancelAnimationFrame(ui.battleRAF);
    ui.battleRAF = requestAnimationFrame(battle3DLoop);
  }

  function prepareBattleSkins(b) {
    const s = b && b.scene3d;
    if (!s) return;
    const f = activeFighter();
    const enemy = b.boss;
    if (fighter3d.viewer && fighter3d.viewer.renderer) {
      try { fighter3d.snapshots[f.id] = fighter3d.viewer.renderer.domElement.toDataURL('image/png'); } catch (e) {}
    }
    s.playerSkin = {
      id: f.id, name: f.name, modelName: f.modelName || f.name, color: f.color || '#58f5cf',
      bodyColor: f.bodyColor || '#d8b8c8', skinColor: f.skinColor || '#17202c',
      skin2Color: f.skin2Color || '#10141d', weapon: f.weapon || '', skinStyle: f.skinStyle || '',
      icon: f.icon || '◆', snapshot: fighter3d.snapshots[f.id] || ''
    };
    const style = b.eCombat || bossCombat(enemy);
    const bossPalette = { crush:'hammer', jab:'katana', reach:'spear', guard:'gauntlet', storm:'staff', phantom:'daggers' };
    s.enemySkin = {
      id: style.id, name: enemy.name, modelName: style.name, color: s.enemyIsGood ? '#7dffb2' : '#ff6b81',
      bodyColor: '#d8b8c8', skinColor: '#2a1b24', skin2Color: '#141016',
      weapon: bossPalette[style.id] || 'blade', skinStyle: 'shadow', icon: enemy.sym || '◆'
    };
    if (!s.playerSkin.snapshot) generateBattleSkinSnapshot(f, s.playerSkin).catch(() => {});
  }

  function generateBattleSkinSnapshot(f, skin) {
    return loadThree().then(({ THREE, SkeletonUtils }) => {
      const modelPromise = f.modelUrl === 'shadow' ? Promise.resolve(null) : loadFighterModel(f.modelUrl || MODEL_URL);
      return modelPromise.then((gltf) => {
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        renderer.setSize(420, 360);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, 420/360, 0.1, 100);
        camera.position.set(0, 1.6, 3.8); camera.lookAt(0, 0.95, 0);
        scene.add(new THREE.AmbientLight(0xffffff, 0.9));
        const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(2.5,4,3); scene.add(key);
        const rim = new THREE.DirectionalLight(new THREE.Color(f.color || '#58f5cf'), 1.3); rim.position.set(-3,2.5,-3); scene.add(rim);
        const floor = new THREE.Mesh(new THREE.CircleGeometry(1.3,48), new THREE.MeshStandardMaterial({ color:0x0f1626, roughness:0.9 }));
        floor.rotation.x = -Math.PI/2; floor.position.y = 0; scene.add(floor);
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.15,1.24,64), new THREE.MeshBasicMaterial({ color:new THREE.Color(f.color || '#58f5cf'), transparent:true, opacity:.7, side:THREE.DoubleSide }));
        ring.rotation.x = -Math.PI/2; ring.position.y = 0.01; scene.add(ring);
        let model;
        if (gltf && f.modelUrl !== 'shadow') { model = SkeletonUtils.clone(gltf.scene); prepareAnimatedModel(THREE, model, gltf, 1.8*(f.modelScale||1)); tintModel(model, f, THREE); }
        else { model = makeShadowFighter(THREE, { color:f.color, dark:f.skinColor || '#11151d', skin2Color:f.skin2Color, bodyColor:f.bodyColor, weapon:f.weapon || 'blade', outfit:f.outfit||f.id, id:f.id }).root; }
        scene.add(model);
        renderer.render(scene, camera);
        skin.snapshot = renderer.domElement.toDataURL('image/png');
        fighter3d.snapshots[f.id] = skin.snapshot;
        skin.image = null;
        renderer.dispose();
      });
    });
  }

  function battleSkinImage(skin) {
    if (!skin) return null;
    if (!skin.snapshot) return null;
    if (!skin.image) { skin.image = new Image(); skin.image.src = skin.snapshot; }
    return skin.image.complete && skin.image.naturalWidth ? skin.image : null;
  }

  function drawBattleSkinBadge(ctx, skin, x, y, color, label) {
    if (!skin || !ctx) return;
    const w = 62, h = 62;
    ctx.save();
    ctx.translate(x - w/2, y);
    ctx.fillStyle = 'rgba(8,10,16,.82)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0,0,w,h,12) : ctx.rect(0,0,w,h); ctx.fill(); ctx.stroke();
    const img = battleSkinImage(skin);
    if (img) {
      ctx.save(); ctx.beginPath(); ctx.rect(2,2,w-4,h-4); ctx.clip();
      try { ctx.drawImage(img, -14, -18, w+28, h+36); } catch (e) {}
      ctx.restore();
    } else {
      ctx.fillStyle = skin.skinColor || '#17202c'; ctx.fillRect(4,4,w-8,h-8);
      ctx.fillStyle = skin.bodyColor || '#d8b8c8'; ctx.beginPath(); ctx.arc(w/2,25,14,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = color; ctx.fillRect(w/2-14,40,28,18);
      ctx.font='bold 24px sans-serif'; ctx.textAlign='center'; ctx.fillStyle=color; ctx.fillText(skin.icon || '◆', w/2, 52);
    }
    ctx.font='bold 11px sans-serif'; ctx.textAlign='center'; ctx.fillStyle='rgba(255,255,255,.95)';
    ctx.fillText(label || skin.name || '', w/2, -6);
    ctx.restore();
  }

  function disposeBattle3D() {
    const b = ui.battle;
    const s = b && b.scene3d;
    if (!s) return;
    try { cancelAnimationFrame(ui.battleRAF); } catch (e) {}
    try { if (s.ro) s.ro.disconnect(); } catch (e) {}
    try { if (b._resize) window.removeEventListener('resize', b._resize); } catch (e) {}
    b.scene3d = null;
    ui.battleRAF = 0;
  }

  function bindBattle3DInputs() {
    const b = ui.battle;
    if (!b) return;
    b.keys = b.keys || {};
    const canvas = document.getElementById('battle3dCanvas');
    if (canvas && !canvas._bound3d) {
      canvas._bound3d = true;
      canvas.addEventListener('mousedown', (e) => { e.preventDefault(); if (ui.battle) ui.battle._wantPunch = true; });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('touchstart', (e) => { e.preventDefault(); if (ui.battle) ui.battle._wantPunch = true; }, { passive:false });
    }
    $$('#modalBody [data-bmove]').forEach((btn) => {
      if (btn._bound3d) return;
      btn._bound3d = true;
      const m = btn.dataset.bmove;
      const down = (e) => {
        e.preventDefault();
        const bt = ui.battle; if (!bt) return;
        if (m==='left') bt.keys['KeyA']=true;
        if (m==='right') bt.keys['KeyD']=true;
        if (m==='up') bt.keys['KeyW']=true;
        if (m==='down') bt.keys['KeyS']=true;
        if (m==='punch') bt._wantPunch=true;
        if (m==='kick') bt._wantKick=true;
      };
      const up = () => {
        const bt = ui.battle; if (!bt) return;
        if (m==='left') bt.keys['KeyA']=false;
        if (m==='right') bt.keys['KeyD']=false;
        if (m==='up') bt.keys['KeyW']=false;
        if (m==='down') bt.keys['KeyS']=false;
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
    });
    if (!window._battle3DKeysBound) {
      window._battle3DKeysBound = true;
      window.addEventListener('keydown', (e) => {
        const bt = ui.battle; if (!bt || bt.over) return;
        if (['KeyW','KeyA','KeyS','KeyD','KeyJ','KeyK','Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)) e.preventDefault();
        bt.keys[e.code] = true;
        if (e.code==='KeyJ') bt._wantPunch = true;
        if (e.code==='KeyK' || e.code==='Space') bt._wantKick = true;
      });
      window.addEventListener('keyup', (e) => {
        const bt = ui.battle; if (!bt) return;
        bt.keys[e.code] = false;
      });
    }
  }
  function sf2Hit(a, d, range, dmg, b, kind, crit, style) {
    if (d.hit > 0) return false;
    const dx = (d.x - a.x);
    const facing = a.dir >= 0 ? 1 : -1;
    const inFront = facing === 1 ? (dx > -10 && dx < range) : (dx < 10 && dx > -range);
    const closeY = Math.abs((a.y||0) - (d.y||0)) < 90;
    if (!inFront || !closeY) return false;
    const blocked = d.guard && ((d.dir > 0 && dx < 0) || (d.dir < 0 && dx > 0));
    const real = blocked ? Math.max(1, Math.floor(dmg * 0.25)) : Math.floor(dmg);
    d.hp = Math.max(0, d.hp - real);
    d.hit = blocked ? 0.18 : 0.28;
    const knockX = (style && style.kbX) || (crit?420:320);
    const knockY = (style && style.kbY) || (crit?-260:-180);
    d.vx = facing * (blocked ? 120 : knockX * (crit?1.25:1));
    d.vy = blocked ? -80 : knockY * (crit?1.3:1);
    d.pose = blocked ? 'block' : 'hit';
    d.poseT = blocked ? 0.2 : 0.35;
    b.shake = blocked ? 4 : (crit ? 16 : 10);
    b.fx.push({x: (a.x + d.x)/2 + facing*30, y: b.groundY - 90 + (Math.random()*30-15), t: crit?0.28:0.2, kind: blocked?'block':(crit?'crit':((style && style.fx) || kind))});
    if (crit && !blocked) b.fx.push({x:(a.x+d.x)/2+facing*20, y:b.groundY-130, t:0.35, kind:'crit'});
    return true;
  }

  function spawnShot(b, a, slot, dmg, crit) {
    const cfg = slot.projectile || {};
    const sc = b.scene3d ? b.scene3d.canvas.width / 900 : 1;
    const facing = a.dir >= 0 ? 1 : -1;
    b.shots.push({
      x: a.x + facing * 62 * sc,
      y: b.groundY - 128 * sc + (a.y || 0),
      vx: facing * (cfg.speed || 800) * sc,
      vy: 0,
      life: cfg.life || 0.5,
      radius: (cfg.radius || 14) * sc,
      dmg: Math.floor(dmg),
      crit: !!crit,
      fx: slot.fx || 'rail',
      owner: 'player',
      dir: facing
    });
    b.fx.push({ x: a.x + facing * 70 * sc, y: b.groundY - 128 * sc, t:0.16, kind: slot.fx || 'rail' });
  }

  function updateShots(b, dt) {
    const e = b.enemy2d;
    const sc = b.scene3d ? b.scene3d.canvas.width / 900 : 1;
    b.shots.forEach((shot) => {
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      if (e && e.hp > 0 && e.hit <= 0 && shot.life > 0) {
        const hitX = Math.abs(shot.x - e.x) < shot.radius + 55 * sc;
        const hitY = Math.abs(shot.y - (b.groundY - 120 * sc + (e.y || 0))) < 130 * sc;
        if (hitX && hitY) {
          const real = Math.floor(shot.dmg);
          e.hp = Math.max(0, e.hp - real);
          e.hit = 0.28;
          e.vx = shot.dir * 360 * sc;
          e.vy = -180 * sc;
          e.pose = 'hit';
          e.poseT = 0.35;
          b.shake = shot.crit ? 16 : 10;
          b.fx.push({ x: shot.x, y: shot.y, t:0.3, kind: shot.crit ? 'crit' : shot.fx });
          b.combo = (b.combo || 0) + 1;
          b.comboT = 1.4;
          shot.life = 0;
        }
      }
    });
    b.shots = b.shots.filter((shot) => shot.life > 0);
  }

  function battle3DLoop(ts) {
    const b = ui.battle;
    const s = b && b.scene3d;
    if (!b || !s || b.over) return;
    const dt = b.lastTs ? Math.min(0.05, (ts - b.lastTs) / 1000) : 0;
    b.lastTs = ts;
    const k = b.keys || {};
    const p = b.player2d, e = b.enemy2d;
    const W = s.canvas.width;
    const sc = W / 900;

    // player input
    p.dir = (e.x >= p.x) ? 1 : -1;
    p.guard = !!(k['KeyS'] || k['ArrowDown']);
    let move = 0;
    if (k['KeyA'] || k['ArrowLeft']) move -= 1;
    if (k['KeyD'] || k['ArrowRight']) move += 1;
    if (move !== 0 && !p.guard) { p.vx = move * 280 * sc; if (p.onGround) p.pose = 'run'; }
    else if (p.onGround) p.vx *= 0.72;
    if ((k['KeyW'] || k['ArrowUp']) && p.onGround && !p.guard) { p.vy = -760 * sc; p.onGround = false; p.pose='jump'; }
    if (p.cd > 0) p.cd -= dt;
    if (p.hit > 0) p.hit -= dt;
    if (p.poseT > 0) p.poseT -= dt;
    const hpScale = clamp(Math.sqrt((b.bossMaxHp || 1) / 200), 1, 26);
    const pDmgBase = (12 + (state.attrs.str||0)*1.6 + (state.attrs.code||0)*0.5 + state.level*0.35) * hpScale;
    const comboBonus = 1 + Math.min((b.combo||0)*0.04, 0.4);
    const pc = b.pCombat || fighterCombat(activeFighter());
    const attack = (kind) => {
      if (p.cd > 0 || p.hit > 0) return;
      const slot = pc[kind] || DEFAULT_COMBAT[kind];
      p.pose = kind;
      p.poseT = kind === 'punch' ? 0.22 : 0.28;
      p.cd = slot.cd;
      p.attackFx = slot.fx;
      if (slot.lunge) p.vx = p.dir * slot.lunge * sc;
      const crit = Math.random() < (0.08 + (state.attrs.dis||0)*0.005 + (slot.critBonus||0));
      const dmg = Math.floor(pDmgBase * slot.dmgMul * comboBonus * (crit?1.7:1) * (kind === 'kick' ? 1.08 : 1));
      let hit;
      if (slot.projectile) { spawnShot(b, p, slot, dmg, crit); hit = true; }
      else { hit = sf2Hit(p, e, slot.range * sc, dmg, b, kind, crit, slot); }
      if (hit) { b.combo = (b.combo||0) + 1; b.comboT = 1.4; battleLog(b, (crit?'КРИТ! ':'') + slot.name + '. Комбо x' + b.combo + '.'); }
      else { b.combo = 0; }
    };
    if (b._wantPunch) attack('punch');
    if (b._wantKick) attack('kick');
    b._wantPunch = false; b._wantKick = false;

    // enemy AI
    const ec = b.eCombat || bossCombat(b.boss);
    const maxRange = Math.max(ec.punch.range, ec.kick.range) * sc;
    const enemyDmgCap = Math.max(8, Math.floor(b.playerMaxHp * 0.22));
    e.guard = false;
    const dist = e.x - p.x;
    const ad = Math.abs(dist);
    e.dir = dist < 0 ? 1 : -1;
    e.ai -= dt;
    if (e.hit <= 0) {
      if (ad > maxRange * 0.92) { e.vx = e.dir * ec.speed * sc; e.pose = e.onGround ? 'run':'jump'; }
      else {
        e.vx *= 0.7;
        if (e.onGround) e.pose = 'idle';
        if (e.ai <= 0 && e.cd <= 0) {
          const roll = Math.random();
          if (roll < ec.guardChance) { e.guard = true; e.pose = 'block'; e.poseT = 0.35; e.ai = 0.35; }
          else {
            const kind = roll < ec.guardChance + (1 - ec.guardChance) * 0.55 ? 'punch' : 'kick';
            const slot = ec[kind];
            if (ad <= slot.range * sc) {
              e.pose = kind; e.poseT = kind === 'punch' ? 0.22 : 0.28;
              e.cd = slot.cd; e.ai = slot.ai; e.attackFx = slot.fx;
              const crit = Math.random() < (slot.critBonus || 0.04);
              const dmg = Math.min(enemyDmgCap, Math.floor((10 + b.boss.atk * 0.18) * slot.dmgMul * (kind === 'kick' ? 1.1 : 1) * (crit ? 1.5 : 1)));
              sf2Hit(e, p, slot.range * sc, dmg, b, kind, crit, slot);
              battleLog(b, 'Страж (' + ec.name + '): ' + (kind === 'punch' ? 'удар' : 'нога') + (crit ? ' · крит' : '') + '.');
            } else { e.ai = 0.12; }
          }
        }
      }
    }
    if (e.cd > 0) e.cd -= dt;
    if (e.hit > 0) e.hit -= dt;
    if (e.poseT > 0) e.poseT -= dt;

    // physics
    [p,e].forEach(ch => {
      ch.vy += 1800 * sc * dt;
      ch.x += ch.vx * dt;
      ch.y += ch.vy * dt;
      if (ch.y >= 0) { ch.y = 0; ch.vy = 0; if (!ch.onGround) { ch.onGround=true; if (ch.pose==='jump') ch.pose='idle'; } ch.onGround=true; }
      else ch.onGround=false;
      ch.x = clamp(ch.x, 80*sc, W-80*sc);
      if (ch.poseT <= 0 && ch.hit <= 0 && ch.onGround && !ch.guard && Math.abs(ch.vx) < 20*sc) ch.pose='idle';
      if (ch.poseT <= 0 && ch.guard) ch.pose='block';
      if (ch.poseT <= 0) ch.attackFx = '';
    });

    b.playerHp = p.hp; b.bossHp = e.hp;
    b.shake = Math.max(0, b.shake - dt*30);
    if (b.comboT > 0) { b.comboT -= dt; if (b.comboT <= 0) b.combo = 0; }
    b.fx.forEach(f=>f.t-=dt); b.fx = b.fx.filter(f=>f.t>0);
    updateShots(b, dt);

    drawBattle3D();

    b.hudTick += dt;
    if (b.hudTick > 0.12) { b.hudTick = 0; renderBattleModal(false); }

    if (p.hp <= 0 || e.hp <= 0) { finishBattle(e.hp <= 0 && p.hp > 0); return; }
    ui.battleRAF = requestAnimationFrame(battle3DLoop);
  }

  function drawAttackSignature(ctx, ch, color) {
    const fx = ch && ch.attackFx;
    const t = ch && ch.poseT > 0 ? clamp(ch.poseT / 0.28, 0, 1) : 0;
    if (!fx || t <= 0) return;
    const y = -126;
    ctx.save();
    ctx.globalAlpha = t;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    if (fx === 'slash' || fx === 'arc' || fx === 'reap') {
      ctx.lineWidth = 7 * t;
      ctx.beginPath(); ctx.arc(58, y, 62, -1.1, 0.75); ctx.stroke();
      ctx.globalAlpha = t * 0.35; ctx.lineWidth = 20 * t; ctx.beginPath(); ctx.arc(58, y, 62, -0.8, 0.5); ctx.stroke();
    } else if (fx === 'psi' || fx === 'wave' || fx === 'shock') {
      for (let i=0;i<3;i++) { ctx.globalAlpha = t * (0.8 - i*0.22); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(74 + i*22, y, 18 + i*9, -1.2, 1.2); ctx.stroke(); }
    } else if (fx === 'volt') {
      ctx.lineWidth = 4; ctx.beginPath();
      ctx.moveTo(42,y+20); ctx.lineTo(62,y-8); ctx.lineTo(56,y-4); ctx.lineTo(86,y-38); ctx.lineTo(78,y-8); ctx.lineTo(108,y-18);
      ctx.stroke();
    } else if (fx === 'rail' || fx === 'beam' || fx === 'shot') {
      ctx.globalAlpha = t * 0.9; ctx.fillRect(48, y-5, 96*t, 10);
      ctx.globalAlpha = t * 0.3; ctx.fillRect(48, y-16, 112*t, 32);
    } else if (fx === 'heavy' || fx === 'slam') {
      ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(46, y+10, 34 + (1-t)*18, -1.2, 1.1); ctx.stroke();
      ctx.globalAlpha = t * 0.35; ctx.fillRect(20, y+30, 100*t, 8);
    } else if (fx === 'flame') {
      for (let i=0;i<5;i++) { ctx.globalAlpha = t * (0.8 - i*0.12); ctx.beginPath(); ctx.ellipse(52+i*17, y - i*5, 16-i*2, 22-i*3, -0.5, 0, Math.PI*2); ctx.fill(); }
    } else if (fx === 'frost') {
      ctx.lineWidth = 5; for (let i=0;i<6;i++) { const a=i*Math.PI/3; ctx.beginPath(); ctx.moveTo(64,y); ctx.lineTo(64+Math.cos(a)*48*t,y+Math.sin(a)*48*t); ctx.stroke(); }
    } else if (fx === 'poison') {
      ctx.globalAlpha = t * 0.65; for (let i=0;i<6;i++) { ctx.beginPath(); ctx.arc(48+i*16, y+Math.sin(i*1.7)*16, 10+i, 0, Math.PI*2); ctx.fill(); }
    } else if (fx === 'shadow') {
      ctx.globalAlpha = t * 0.55; ctx.beginPath(); ctx.ellipse(66,y,58*t,30*t,0,0,Math.PI*2); ctx.fill();
      ctx.globalAlpha = t; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(46,y+18); ctx.lineTo(116,y-18); ctx.stroke();
    } else {
      ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(58,y,26,0,Math.PI*2); ctx.stroke();
    }
    ctx.restore();
  }

  function drawSilhouette(ctx, ch, color, name, roleLabel, fighter) {
    const x = ch.x, yBase = (ui.battle ? ui.battle.groundY : 360) + ch.y;
    const dir = ch.dir || 1;
    ctx.save();
    ctx.translate(x, yBase);
    ctx.scale(dir, 1);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(0,0,55,12,0,0,Math.PI*2); ctx.fill();

    const t = performance.now()/180;
    const moving = ch.pose==='run';
    const punch = ch.pose==='punch';
    const kick = ch.pose==='kick';
    const hit = ch.pose==='hit';
    const block = ch.pose==='block';
    const bob = Math.sin(t)*(moving?5:2);
    const legA = moving ? Math.sin(t*1.6)*0.8 : (kick?0.2:0.08);
    const armA = moving ? Math.sin(t*1.6)*0.8 : (punch?-1.2:0.2);

    const fid = fighter && fighter.id;
    const suit = fighter ? (fighter.skinStyle === 'shadow' ? (fighter.skinColor || '#10131b') : (fighter.skinColor || '#17202c')) : '#0b0d12';
    const trim = fighter ? (fighter.bodyColor || color) : '#0b0d12';
    const skin = fighter ? (fighter.bodyColor || '#d5ae8c') : '#c79672';
    const suitGrad = ctx.createLinearGradient(-24,-152+bob,24,-78+bob);
    suitGrad.addColorStop(0, trim); suitGrad.addColorStop(0.28, suit); suitGrad.addColorStop(1, '#080a0f');
    const skinGrad = ctx.createLinearGradient(-10,-182+bob,14,-148+bob);
    skinGrad.addColorStop(0, '#f2d6b8'); skinGrad.addColorStop(0.55, skin); skinGrad.addColorStop(1, '#8b6248');
    const metalGrad = ctx.createLinearGradient(-16,-150+bob,16,-80+bob);
    metalGrad.addColorStop(0, '#d5dde6'); metalGrad.addColorStop(0.5, '#7d8998'); metalGrad.addColorStop(1, '#303945');
    ctx.lineCap='round'; ctx.lineJoin='round';

    const outlined = (path, width, style) => {
      ctx.save();
      ctx.beginPath(); path(); ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = width + 4; ctx.stroke();
      ctx.beginPath(); path(); ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke();
      ctx.restore();
    };
    const hipY = -92 + bob;
    const knee = moving?18:8;
    const drawLeg = (a, kickLeg) => {
      const kx = Math.sin(a)*26 + (kickLeg?40:0);
      const ky = hipY + 36 + Math.cos(a)*6;
      const fx = Math.sin(a)*(kickLeg?70:30) + (kickLeg?70:0);
      const fy = (kickLeg ? hipY+30 : 0) + (kickLeg?10:0);
      const legPath = () => { ctx.moveTo(0,hipY); ctx.quadraticCurveTo(kx*0.5, (hipY+ky)/2, kx, ky); ctx.quadraticCurveTo((kx+fx)/2, (ky+fy)/2 + knee, fx, fy); };
      outlined(legPath, (fid==='brick'||fid==='titan') ? 22 : 17, suitGrad);
      ctx.save(); ctx.fillStyle = metalGrad; ctx.beginPath(); ctx.ellipse(fx, fy - 2, 11, 6, kickLeg ? -0.25 : 0, 0, Math.PI*2); ctx.fill(); ctx.restore();
      ctx.save(); ctx.fillStyle = trim; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.arc(kx, ky, 7, 0, Math.PI*2); ctx.fill(); ctx.restore();
    };
    drawLeg(legA, kick); drawLeg(-legA, false);

    ctx.save();
    ctx.beginPath(); ctx.moveTo(0, -146+bob); ctx.quadraticCurveTo(22,-148+bob,25,-132+bob); ctx.lineTo(17,-100+bob); ctx.quadraticCurveTo(0,-94+bob,-17,-100+bob); ctx.lineTo(-25,-132+bob); ctx.quadraticCurveTo(-22,-148+bob,0,-146+bob); ctx.closePath();
    ctx.fillStyle = suitGrad; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.82)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.globalAlpha = 0.45; ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-19,-132+bob); ctx.quadraticCurveTo(-8,-124+bob,0,-130+bob); ctx.quadraticCurveTo(8,-124+bob,19,-132+bob); ctx.moveTo(0,-130+bob); ctx.lineTo(0,-104+bob); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = color; ctx.globalAlpha = 0.5; ctx.fillRect(-13,-109+bob,26,3); ctx.globalAlpha = 1;
    ctx.restore();

    const shY = -136 + bob;
    const drawArm = (a, punchArm) => {
      const ex = Math.sin(a)*24 + (punchArm?50:0);
      const ey = shY + 28 + Math.cos(a)*8 + (punchArm?-10:0);
      const hx = Math.sin(a)*(punchArm?62:28) + (punchArm?95:0);
      const hy = shY + 52 + (punchArm?-18:10);
      const upper = () => { ctx.moveTo(0,shY); ctx.quadraticCurveTo(ex*0.5, (shY+ey)/2, ex, ey); };
      const fore = () => { ctx.moveTo(ex,ey); ctx.quadraticCurveTo((ex+hx)/2,(ey+hy)/2+6,hx,hy); };
      outlined(upper, punchArm ? 17 : 16, suitGrad);
      outlined(fore, 11, skinGrad);
      ctx.save(); ctx.fillStyle = trim; ctx.shadowColor = color; ctx.shadowBlur = fighter ? 8 : 14; ctx.beginPath(); ctx.ellipse(hx,hy,8,7,0.25,0,Math.PI*2); ctx.fill(); ctx.restore();
    };
    drawArm(armA, punch); drawArm(-armA*0.6, false);

    ctx.save();
    ctx.strokeStyle = skinGrad; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(0,-150+bob); ctx.lineTo(0,-157+bob); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0,-170+bob,17,20,0,0,Math.PI*2); ctx.fillStyle = skinGrad; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#4a2a1e'; ctx.beginPath(); ctx.ellipse(-8,-166+bob,6,13,0.2,0,Math.PI*2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#11151c'; ctx.beginPath(); ctx.ellipse(-7,-174+bob,3,2,0,0,Math.PI*2); ctx.ellipse(7,-174+bob,3,2,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 12; ctx.fillRect(2,-174+bob,6,2); ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(50,25,18,.65)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-4,-162+bob); ctx.quadraticCurveTo(0,-159+bob,5,-162+bob); ctx.stroke();
    ctx.fillStyle = fighter ? suit : '#0b0d12'; ctx.beginPath(); ctx.ellipse(0,-185+bob,18,9,0,Math.PI,Math.PI*2); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.strokeStyle = fighter ? suit : '#0b0d12'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-8,-164+bob); ctx.quadraticCurveTo(-38,-152+bob,-52,-138+bob+(moving?Math.sin(t*2)*8:0)); ctx.stroke(); ctx.restore();
    if (fighter) {
      ctx.strokeStyle = suit; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(0,-172+bob,19,Math.PI*0.95,Math.PI*2.05); ctx.stroke();
    }
    ctx.strokeStyle = color; ctx.globalAlpha=fighter?0.35:0.22; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(0,-120+bob,52,0,Math.PI*2); ctx.stroke(); ctx.globalAlpha=1;

    // weapon / skin signature
    const weapon = fighter && fighter.weapon;
    if (weapon === 'staff' || fid === 'glitch') {
      ctx.strokeStyle = color; ctx.lineWidth=4; ctx.shadowColor=color; ctx.shadowBlur=10;
      ctx.beginPath(); ctx.moveTo(25,-150+bob); ctx.lineTo(85,-40+bob); ctx.stroke();
      ctx.fillStyle=color; ctx.beginPath(); ctx.arc(85,-40+bob,6,0,Math.PI*2); ctx.fill(); ctx.shadowBlur=0;
    } else if (weapon === 'blade' || fid === 'shade') {
      ctx.strokeStyle = '#d7dde6'; ctx.lineWidth=5; ctx.shadowColor=color; ctx.shadowBlur=10;
      ctx.beginPath(); ctx.moveTo(30,-120+bob); ctx.lineTo(105,-85+bob); ctx.stroke();
      ctx.strokeStyle=color; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(105,-85+bob); ctx.lineTo(120,-80+bob); ctx.stroke(); ctx.shadowBlur=0;
    } else if (weapon === 'katana' || fid === 'ronin') {
      ctx.strokeStyle='#d7dde6'; ctx.lineWidth=4; ctx.shadowColor=color; ctx.shadowBlur=8;
      ctx.beginPath(); ctx.moveTo(18,-145+bob); ctx.lineTo(105,-152+bob); ctx.stroke();
      ctx.strokeStyle=color; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(15,-145+bob); ctx.lineTo(30,-145+bob); ctx.stroke(); ctx.shadowBlur=0;
      ctx.strokeStyle='#2a1a12'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(-5,-140+bob); ctx.lineTo(15,-145+bob); ctx.stroke();
    } else if (weapon === 'psi' || fid === 'nova') {
      ctx.strokeStyle = color; ctx.lineWidth=3; ctx.shadowColor=color; ctx.shadowBlur=10;
      ctx.beginPath(); ctx.arc(28,-128+bob,18,0,Math.PI*2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(28,-146+bob); ctx.lineTo(28,-110+bob); ctx.stroke();
      ctx.fillStyle=color; ctx.globalAlpha=0.35; ctx.beginPath(); ctx.arc(-45,-120+bob,14,0,Math.PI*2); ctx.fill(); ctx.globalAlpha=1; ctx.shadowBlur=0;
    } else if (weapon === 'gauntlet' || fid === 'brick') {
      ctx.fillStyle='#6f7a8a'; ctx.fillRect(-62,-132+bob,22,22); ctx.fillRect(40,-132+bob,22,22);
      ctx.fillStyle=color; ctx.globalAlpha=0.8; ctx.fillRect(-58,-128+bob,14,4); ctx.fillRect(44,-128+bob,14,4); ctx.globalAlpha=1;
      ctx.fillStyle=color; ctx.globalAlpha=0.7; ctx.fillRect(-38,-155+bob,10,50); ctx.fillRect(28,-155+bob,10,50); ctx.globalAlpha=1;
    } else if (weapon === 'scalpel' || fid === 'mira') {
      ctx.fillStyle='#e8f7ef'; ctx.fillRect(10,-172+bob,12,8);
      ctx.strokeStyle='#d7dde6'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(22,-130+bob); ctx.lineTo(78,-118+bob); ctx.stroke();
      ctx.strokeStyle=color; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(-20,-190+bob); ctx.lineTo(25,-205+bob); ctx.lineTo(45,-175+bob); ctx.stroke();
    } else if (weapon === 'daggers' || fid === 'viper') {
      ctx.strokeStyle='#d7dde6'; ctx.lineWidth=3; ctx.shadowColor=color; ctx.shadowBlur=8;
      ctx.beginPath(); ctx.moveTo(28,-135+bob); ctx.lineTo(90,-95+bob); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-28,-135+bob); ctx.lineTo(-78,-95+bob); ctx.stroke(); ctx.shadowBlur=0;
      ctx.strokeStyle=color; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(-10,-180+bob); ctx.lineTo(18,-180+bob); ctx.stroke();
    } else if (weapon === 'hammer' || fid === 'titan') {
      ctx.strokeStyle='#8a7a60'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(18,-140+bob); ctx.lineTo(88,-70+bob); ctx.stroke();
      ctx.fillStyle='#7a6a45'; ctx.fillRect(72,-92+bob,34,28); ctx.fillStyle=color; ctx.globalAlpha=0.8; ctx.fillRect(82,-86+bob,14,16); ctx.globalAlpha=1;
    } else if (weapon === 'twinblade' || fid === 'ember') {
      ctx.strokeStyle='#ffd3a0'; ctx.lineWidth=4; ctx.shadowColor=color; ctx.shadowBlur=12;
      ctx.beginPath(); ctx.moveTo(26,-140+bob); ctx.lineTo(100,-90+bob); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-20,-140+bob); ctx.lineTo(-92,-96+bob); ctx.stroke(); ctx.shadowBlur=0;
    } else if (weapon === 'orb' || fid === 'oracle') {
      ctx.strokeStyle='#9bb0c9'; ctx.lineWidth=4; ctx.beginPath(); ctx.moveTo(25,-150+bob); ctx.lineTo(75,-45+bob); ctx.stroke();
      ctx.fillStyle=color; ctx.shadowColor=color; ctx.shadowBlur=16; ctx.beginPath(); ctx.arc(78,-40+bob,14,0,Math.PI*2); ctx.fill(); ctx.shadowBlur=0;
      ctx.strokeStyle=color; ctx.globalAlpha=0.6; ctx.beginPath(); ctx.arc(0,-205+bob,16,0,Math.PI*2); ctx.stroke(); ctx.globalAlpha=1;
      ctx.fillStyle='rgba(120,170,255,.18)'; ctx.fillRect(-18,-150+bob,36,60);
    } else if (weapon === 'iceaxe' || fid === 'frost') {
      ctx.strokeStyle='#cfe8ff'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(28,-135+bob); ctx.lineTo(92,-72+bob); ctx.stroke();
      ctx.fillStyle='#bfe6ff'; ctx.fillRect(78,-92+bob,24,16); ctx.fillStyle=color; ctx.globalAlpha=0.8; ctx.fillRect(84,-88+bob,12,8); ctx.globalAlpha=1;
      ctx.strokeStyle=color; ctx.beginPath(); ctx.moveTo(-30,-186+bob); ctx.lineTo(30,-186+bob); ctx.stroke();
    } else if (weapon === 'scythe' || fid === 'reaper') {
      ctx.strokeStyle='#8a8f7a'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(20,-150+bob); ctx.lineTo(92,-35+bob); ctx.stroke();
      ctx.strokeStyle='#d6ff9a'; ctx.lineWidth=4; ctx.shadowColor=color; ctx.shadowBlur=10; ctx.beginPath(); ctx.arc(96,-78+bob,34,Math.PI*0.1,Math.PI*1.1); ctx.stroke(); ctx.shadowBlur=0;
      ctx.strokeStyle=color; ctx.globalAlpha=0.6; ctx.beginPath(); ctx.arc(0,-168+bob,24,Math.PI,Math.PI*2); ctx.stroke(); ctx.globalAlpha=1;
    } else if (weapon === 'spear' || fid === 'volt') {
      ctx.strokeStyle='#cfd6df'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(18,-160+bob); ctx.lineTo(102,-35+bob); ctx.stroke();
      ctx.fillStyle=color; ctx.shadowColor=color; ctx.shadowBlur=12; ctx.beginPath(); ctx.moveTo(102,-35+bob); ctx.lineTo(126,-48+bob); ctx.lineTo(112,-18+bob); ctx.closePath(); ctx.fill(); ctx.shadowBlur=0;
      ctx.strokeStyle=color; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(-10,-126+bob); ctx.lineTo(8,-140+bob); ctx.lineTo(2,-120+bob); ctx.lineTo(18,-134+bob); ctx.stroke();
    } else if (weapon === 'karambit' || fid === 'phantom') {
      ctx.strokeStyle='#d7dde6'; ctx.lineWidth=4; ctx.shadowColor=color; ctx.shadowBlur=8;
      ctx.beginPath(); ctx.arc(72,-108+bob,16,Math.PI*0.2,Math.PI*1.4); ctx.stroke();
      ctx.strokeStyle='#555'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(58,-118+bob); ctx.lineTo(44,-132+bob); ctx.stroke(); ctx.shadowBlur=0;
      ctx.fillStyle='rgba(180,160,255,.18)'; ctx.fillRect(-26,-152+bob,52,18);
    } else if (weapon === 'shotgun' || fid === 'bulldog') {
      ctx.strokeStyle='#7a8696'; ctx.lineWidth=7; ctx.beginPath(); ctx.moveTo(20,-128+bob); ctx.lineTo(112,-118+bob); ctx.stroke();
      ctx.strokeStyle='#5a4a3a'; ctx.lineWidth=6; ctx.beginPath(); ctx.moveTo(10,-124+bob); ctx.lineTo(45,-128+bob); ctx.stroke();
      ctx.fillStyle='#4d5663'; ctx.fillRect(90,-124+bob,22,10);
    } else if (weapon === 'rifle' || fid === 'lynx') {
      ctx.strokeStyle='#7f8a96'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(10,-132+bob); ctx.lineTo(125,-122+bob); ctx.stroke();
      ctx.strokeStyle='#6b4f62'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(0,-128+bob); ctx.lineTo(30,-132+bob); ctx.stroke();
      ctx.strokeStyle=color; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(70,-140+bob); ctx.lineTo(70,-126+bob); ctx.moveTo(64,-133+bob); ctx.lineTo(76,-133+bob); ctx.stroke();
    } else if (weapon === 'railgun' || fid === 'cypher') {
      ctx.strokeStyle='#9fb8c8'; ctx.lineWidth=6; ctx.beginPath(); ctx.moveTo(8,-132+bob); ctx.lineTo(132,-124+bob); ctx.stroke();
      ctx.strokeStyle=color; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(34,-146+bob); ctx.lineTo(34,-110+bob); ctx.moveTo(100,-146+bob); ctx.lineTo(100,-110+bob); ctx.stroke();
      ctx.fillStyle=color; ctx.globalAlpha=0.55; ctx.fillRect(50,-140+bob,46,8); ctx.globalAlpha=1;
    } else if (weapon === 'kanabo' || fid === 'oni') {
      ctx.strokeStyle='#6a3d2a'; ctx.lineWidth=9; ctx.beginPath(); ctx.moveTo(18,-142+bob); ctx.lineTo(104,-66+bob); ctx.stroke();
      ctx.fillStyle='#8a4b2d'; ctx.fillRect(84,-92+bob,38,32);
      ctx.fillStyle=color; ctx.globalAlpha=0.75; for(let i=0;i<4;i++){ ctx.fillRect(90+i*8,-98+bob,4,42); } ctx.globalAlpha=1;
    }
    // outfit body details (makes skins read different in 2D)
    if (fighter) {
      ctx.save(); ctx.strokeStyle = suit; ctx.fillStyle = suit; ctx.globalAlpha = 0.95;
      if (fid==='ronin') { ctx.fillStyle='rgba(20,35,35,.9)'; ctx.fillRect(-28,-120+bob,18,62); ctx.strokeStyle=color; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(0,-188+bob,22,Math.PI,Math.PI*2); ctx.stroke(); }
      else if (fid==='nova') { ctx.strokeStyle=color; ctx.lineWidth=3; ctx.strokeRect(-18,-178+bob,36,10); ctx.globalAlpha=0.25; ctx.fillStyle=color; ctx.beginPath(); ctx.arc(-45,-120+bob,22,0,Math.PI*2); ctx.fill(); }
      else if (fid==='brick') { ctx.fillStyle='#3a3f48'; ctx.fillRect(-46,-154+bob,24,26); ctx.fillRect(22,-154+bob,24,26); ctx.fillRect(-30,-160+bob,60,20); }
      else if (fid==='glitch') { ctx.fillStyle='#141b24'; ctx.beginPath(); ctx.moveTo(-24,-190+bob); ctx.lineTo(0,-210+bob); ctx.lineTo(24,-190+bob); ctx.closePath(); ctx.fill(); ctx.strokeStyle=color; ctx.lineWidth=2; ctx.strokeRect(-14,-176+bob,28,6); }
      else if (fid==='mira') { ctx.fillStyle='#e8f7ef'; ctx.globalAlpha=0.8; ctx.fillRect(-30,-146+bob,60,26); ctx.fillStyle=color; ctx.fillRect(-4,-140+bob,8,14); ctx.fillRect(-10,-136+bob,20,6); }
      else if (fid==='shade') { ctx.fillStyle='rgba(25,18,30,.9)'; ctx.beginPath(); ctx.moveTo(-30,-185+bob); ctx.lineTo(0,-210+bob); ctx.lineTo(30,-185+bob); ctx.lineTo(20,-90+bob); ctx.lineTo(-20,-90+bob); ctx.closePath(); ctx.fill(); }
      else if (fid==='viper') { ctx.strokeStyle=color; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(0,-168+bob,20,0,Math.PI*2); ctx.stroke(); ctx.fillStyle='#2a3320'; ctx.fillRect(-34,-112+bob,10,26); ctx.fillRect(24,-112+bob,10,26); }
      else if (fid==='titan') { ctx.fillStyle='#7a6a45'; ctx.fillRect(-44,-160+bob,88,34); ctx.fillStyle='#2e2a20'; ctx.fillRect(-26,-176+bob,52,10); }
      else if (fid==='ember') { ctx.fillStyle='rgba(90,30,36,.85)'; ctx.beginPath(); ctx.moveTo(-24,-110+bob); ctx.lineTo(-40,-50+bob); ctx.lineTo(0,-70+bob); ctx.lineTo(40,-50+bob); ctx.lineTo(24,-110+bob); ctx.closePath(); ctx.fill(); }
      else if (fid==='oracle') { ctx.fillStyle='rgba(35,55,85,.75)'; ctx.beginPath(); ctx.moveTo(-34,-150+bob); ctx.lineTo(0,-205+bob); ctx.lineTo(34,-150+bob); ctx.lineTo(24,-80+bob); ctx.lineTo(-24,-80+bob); ctx.closePath(); ctx.fill(); }
      else if (fid==='frost') { ctx.fillStyle='rgba(170,220,255,.25)'; ctx.fillRect(-38,-158+bob,76,24); ctx.strokeStyle='#d8f2ff'; ctx.lineWidth=3; ctx.strokeRect(-20,-176+bob,40,10); }
      else if (fid==='reaper') { ctx.fillStyle='#3a4228'; ctx.fillRect(-20,-150+bob,40,28); ctx.strokeStyle=color; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(-10,-170+bob,7,0,Math.PI*2); ctx.arc(10,-170+bob,7,0,Math.PI*2); ctx.stroke(); }
      else if (fid==='volt') { ctx.strokeStyle=color; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(-6,-150+bob); ctx.lineTo(8,-138+bob); ctx.lineTo(0,-126+bob); ctx.lineTo(14,-114+bob); ctx.stroke(); ctx.strokeRect(-22,-180+bob,44,10); }
      else if (fid==='phantom') { ctx.fillStyle='rgba(35,30,50,.95)'; ctx.fillRect(-28,-154+bob,56,30); ctx.fillStyle='#0f0f14'; ctx.fillRect(-18,-176+bob,36,8); ctx.strokeStyle=color; ctx.globalAlpha=0.4; ctx.lineWidth=2; ctx.strokeRect(-34,-146+bob,68,40); ctx.globalAlpha=1; ctx.fillStyle='#1a1822'; ctx.fillRect(-42,-112+bob,10,30); ctx.fillRect(32,-112+bob,10,30); }
      else if (fid==='bulldog') { ctx.fillStyle='#55657a'; ctx.fillRect(-44,-162+bob,88,38); ctx.fillStyle='#2a3442'; ctx.fillRect(-28,-184+bob,56,14); ctx.strokeStyle='#8fb3ff'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(-18,-176+bob); ctx.lineTo(18,-176+bob); ctx.stroke(); ctx.fillStyle='#445066'; ctx.fillRect(-46,-150+bob,16,24); ctx.fillRect(30,-150+bob,16,24); }
      else if (fid==='lynx') { ctx.fillStyle='rgba(90,45,75,.85)'; ctx.fillRect(-30,-150+bob,60,28); ctx.fillStyle='#d8c0cc'; ctx.globalAlpha=0.7; ctx.fillRect(-16,-170+bob,32,10); ctx.globalAlpha=1; ctx.strokeStyle=color; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(30,-188+bob); ctx.lineTo(52,-168+bob); ctx.stroke(); ctx.fillStyle='#3a2432'; ctx.fillRect(-10,-118+bob,20,45); }
      else if (fid==='cypher') { ctx.fillStyle='rgba(20,55,75,.9)'; ctx.fillRect(-32,-152+bob,64,32); ctx.strokeStyle=color; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(-22,-144+bob); ctx.lineTo(22,-144+bob); ctx.moveTo(-18,-132+bob); ctx.lineTo(18,-132+bob); ctx.stroke(); ctx.fillStyle='#0a1620'; ctx.fillRect(-12,-184+bob,24,8); }
      else if (fid==='oni') { ctx.fillStyle='rgba(90,28,18,.85)'; ctx.fillRect(-34,-154+bob,68,34); ctx.fillStyle='#1a0d0a'; ctx.fillRect(-28,-182+bob,56,12); ctx.strokeStyle=color; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(-22,-184+bob); ctx.lineTo(-30,-206+bob); ctx.lineTo(-8,-190+bob); ctx.moveTo(22,-184+bob); ctx.lineTo(30,-206+bob); ctx.lineTo(8,-190+bob); ctx.stroke(); }
      ctx.restore();
    }
    drawAttackSignature(ctx, ch, color);
    if (hit) { ctx.fillStyle='rgba(255,80,80,.25)'; ctx.beginPath(); ctx.arc(0,-120+bob,60,0,Math.PI*2); ctx.fill(); }
    if (block) { ctx.strokeStyle='rgba(120,200,255,.7)'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(30,-120+bob,28,0,Math.PI*2); ctx.stroke(); }

    // name tag (unscaled back so text reads)
    ctx.save();
    ctx.scale(dir,1);
    ctx.font='bold 13px sans-serif'; ctx.textAlign='center'; ctx.fillStyle='rgba(255,255,255,.92)';
    ctx.fillText(name || '', 0, -214+bob);
    if (roleLabel) { ctx.font='11px sans-serif'; ctx.fillStyle=color; ctx.fillText(roleLabel, 0, -198+bob); }
    ctx.restore();
    ctx.restore();
  }

  function drawBattle3D() {
    const b = ui.battle; const s = b && b.scene3d;
    if (!b || !s || !s.ctx) return;
    const ctx = s.ctx;
    const W = s.canvas.width, H = s.canvas.height;
    const g = b.groundY;
    ctx.save();
    ctx.clearRect(0,0,W,H);
    const themes = {
      inertia:  {sky:['#2a1830','#5b3a3a','#2a2f2b','#121614'], sun:'#ffdca0', ground:['#6b5842','#4a3e32','#1b1918'], hills:'#1d1a22', build:'#17161a', glow:'rgba(255,210,120,.18)'},
      syntax:   {sky:['#0f1d3a','#2d3f6a','#1a2433','#0c1018'], sun:'#9fd7ff', ground:['#5a6272','#3a404c','#171a20'], hills:'#141a24', build:'#10141c', glow:'rgba(120,190,255,.16)'},
      fog:      {sky:['#2c2c34','#6a6762','#3b3a36','#171716'], sun:'#ffe6b0', ground:['#6a6258','#47413b','#1a1816'], hills:'#232220', build:'#1a1918', glow:'rgba(255,230,170,.12)'},
      pattern:  {sky:['#1a1030','#5a2f5f','#2a1e35','#120d18'], sun:'#ffb0f0', ground:['#5f4a66','#3d3142','#18131b'], hills:'#1f1626', build:'#17111d', glow:'rgba(255,140,230,.14)'},
      default:  {sky:['#2a1830','#5b3a3a','#2a2f2b','#121614'], sun:'#ffdca0', ground:['#6b5842','#4a3e32','#1b1918'], hills:'#1d1a22', build:'#17161a', glow:'rgba(255,210,120,.18)'}
    };
    const t = themes[b.bossId] || themes.default;
    const sky = ctx.createLinearGradient(0,0,0,H);
    sky.addColorStop(0,t.sky[0]); sky.addColorStop(0.45,t.sky[1]); sky.addColorStop(0.7,t.sky[2]); sky.addColorStop(1,t.sky[3]);
    ctx.fillStyle = sky; ctx.fillRect(0,0,W,H);
    ctx.fillStyle=t.glow; ctx.beginPath(); ctx.arc(W*0.72,H*0.28,90,0,Math.PI*2); ctx.fill();
    ctx.fillStyle=t.sun; ctx.globalAlpha=0.75; ctx.beginPath(); ctx.arc(W*0.72,H*0.28,46,0,Math.PI*2); ctx.fill(); ctx.globalAlpha=1;
    ctx.fillStyle=t.hills; ctx.beginPath(); ctx.moveTo(0,g-120); ctx.lineTo(W*0.15,g-260); ctx.lineTo(W*0.32,g-150); ctx.lineTo(W*0.5,g-300); ctx.lineTo(W*0.7,g-170); ctx.lineTo(W*0.86,g-260); ctx.lineTo(W,g-140); ctx.lineTo(W,g); ctx.lineTo(0,g); ctx.closePath(); ctx.fill();
    ctx.fillStyle=t.build;
    for (let i=0;i<7;i++){ const bx=i*W/6; const bh=180+i%2*30; ctx.fillRect(bx+10,g-bh,90,bh); ctx.fillRect(bx+30,g-bh-40,50,40); 
      ctx.fillStyle='rgba(255,220,150,.08)'; for(let wy=g-bh+18; wy<g-20; wy+=28){ for(let wx=bx+18; wx<bx+90; wx+=22){ if(((i+wx+wy)|0)%3===0) ctx.fillRect(wx,wy,8,10); } }
      ctx.fillStyle=t.build;
    }
    const grd = ctx.createLinearGradient(0,g-20,0,H);
    grd.addColorStop(0,t.ground[0]); grd.addColorStop(0.2,t.ground[1]); grd.addColorStop(1,t.ground[2]);
    ctx.fillStyle=grd; ctx.fillRect(0,g,W,H-g);
    ctx.strokeStyle='rgba(255,220,150,.18)'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(0,g); ctx.lineTo(W,g); ctx.stroke();
    // arena mist
    ctx.fillStyle='rgba(0,0,0,.12)'; for(let i=0;i<5;i++){ ctx.beginPath(); ctx.ellipse(W*(0.15+i*0.18), g+28, 160, 18, 0, 0, Math.PI*2); ctx.fill(); }

    // shake
    const shake = b.shake || 0;
    ctx.translate((Math.random()-0.5)*shake, (Math.random()-0.5)*shake);

    // fighters
    const p = b.player2d, e = b.enemy2d;
    if (p && e) {
      // face each other
      p.dir = (e.x >= p.x) ? 1 : -1;
      e.dir = (p.x >= e.x) ? 1 : -1;
      drawSilhouette(ctx, e, s.enemySkin.color, b.boss.name, s.enemyIsGood ? 'СТРАЖ' : 'ВРАГ', s.enemySkin);
      drawSilhouette(ctx, p, s.playerSkin.color, s.playerSkin.name, 'ТЫ · ' + s.playerSkin.modelName, s.playerSkin);
      const scale = (window.devicePixelRatio || 1);
      drawBattleSkinBadge(ctx, s.playerSkin, 50*scale, 72*scale, s.playerSkin.color, 'МОЙ СКИН');
      drawBattleSkinBadge(ctx, s.enemySkin, W - 50*scale, 72*scale, s.enemySkin.color, 'ПРОТИВНИК');
    }

    // fx
    b.fx.forEach(f=>{
      ctx.save(); ctx.globalAlpha = clamp(f.t/0.2,0,1);
      ctx.strokeStyle = f.kind==='block' ? '#8fd3ff' : '#ffd36a';
      ctx.lineWidth=3; ctx.shadowColor=ctx.strokeStyle; ctx.shadowBlur=12;
      for(let i=0;i<6;i++){ const a=i*Math.PI/3; ctx.beginPath(); ctx.moveTo(f.x+Math.cos(a)*8,f.y+Math.sin(a)*8); ctx.lineTo(f.x+Math.cos(a)*28,f.y+Math.sin(a)*28); ctx.stroke(); }
      ctx.restore();
    });
    (b.shots || []).forEach((shot) => {
      ctx.save();
      const color = shot.fx === 'rail' ? '#9dfcff' : (shot.fx === 'shot' ? '#ffd36a' : '#c6b0ff');
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 16;
      ctx.globalAlpha = 0.35; ctx.fillRect(shot.x - shot.dir * shot.radius * 2.4, shot.y - 3, shot.radius * 2.4, 6);
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(shot.x, shot.y, shot.radius * 0.7, 0, Math.PI*2); ctx.fill();
      ctx.restore();
    });

    // round text
    ctx.fillStyle='rgba(255,235,210,.85)'; ctx.font='bold 28px serif'; ctx.textAlign='center';
    ctx.fillText('ДУЭЛЬ', W/2, 44);
    ctx.restore();
  }

  function nextBattleQuestion() { /* legacy no-op */ }
  function answerBattle() { /* legacy no-op */ }

  function strikeRaid() {
    ensureRaid();
    if (state.raid.bossHp <= 0) {
      showToast('Босс уже повержен. Забери награду.');
      return;
    }
    if (state.raid.strikesUsed >= 3) {
      showToast('Лимит ударов на сегодня исчерпан', 'bad');
      return;
    }
    if (!state.adminInfinite && state.energy < 5) {
      showToast('Для удара нужно 5 энергии', 'bad');
      return;
    }
    ensureDaily();
    if (!state.adminInfinite) state.energy -= 5;
    state.raid.strikesUsed += 1;
    let damage = 90 + state.attrs.str * 8 + Math.floor(state.attrs.end * 4) + state.level * 12 + rnd(60);
    RAID_ALLIES.forEach((ally) => {
      damage += ally.min + rnd(ally.max - ally.min + 1);
    });
    state.raid.bossHp = Math.max(0, state.raid.bossHp - damage);
    state.raid.damage += damage;
    addLog('Рейд: отряд нанёс ' + damage + ' урона. Осталось ' + Math.max(0, 3 - state.raid.strikesUsed) + ' удара сегодня.');
    touchDay();
    gainXp(80, 'Удар по рейду', { quiet: true, coinBonus: 12 });
    if (state.raid.bossHp <= 0) {
      showToast('Босс недели повержен. Забери награду!', 'good');
      addLog('Босс рейда «' + state.raid.bossName + '» повержен.');
    } else {
      showToast('Удар: ' + damage + ' урона');
    }
    checkAchievements();
    saveState();
    refresh();
  }

  function claimRaid() {
    ensureRaid();
    if (state.raid.bossHp > 0) {
      showToast('Сначала победи босса');
      return;
    }
    if (state.raid.claimed) {
      showToast('Награда уже получена');
      return;
    }
    state.raid.claimed = true;
    state.stats.raids += 1;
    state.sp += 3;
    state.coins = (state.coins || 0) + 600;
    state.maxHp += 10;
    state.hp = state.maxHp;
    addLog('Награда рейда получена: +' + raidRewardXp(state.level) + ' XP, +600 монет, +3 очка навыков, +10 MAX HP.');
    gainXp(raidRewardXp(state.level), 'Награда рейда', { coinBonus: 40 });
    checkAchievements();
    saveState();
    refresh();
    showToast('Награда рейда получена', 'good');
  }

  function toggleHabit(id) {
    ensureDaily();
    const habit = state.habits.find((item) => item.id === id);
    if (!habit) return;
    habit.days = Array.isArray(habit.days) ? habit.days : [];
    if (habit.days.includes(todayKey())) return;
    habit.days.push(todayKey());
    habit.days = habit.days.slice(-60);
    state.stats.habits += 1;
    state.daily.habitIds.push(id);
    touchDay();
    addLog('Привычка «' + habit.name + '» выполнена.');
    gainXp(12, 'Привычка');
    if (allHabitsDone()) {
      state.attrs.dis += 1;
      addLog('Все привычки дня выполнены. Дисциплина +1.');
      gainXp(25, 'Полный день привычек');
    }
    checkAchievements();
    saveState();
    refresh();
  }

  function isValidHabitName(name) {
    const clean = String(name || '').trim();
    if (clean.length < 3 || clean.length > 60) return { ok:false, reason:'Название: 3–60 символов' };
    if (!/[\p{L}\p{N}]/u.test(clean)) return { ok:false, reason:'Нужны буквы или цифры' };
    const letters = (clean.match(/[\p{L}]/gu) || []).length;
    if (letters < 2) return { ok:false, reason:'Слишком коротко/непонятно. Напиши нормальную привычку' };
    if (/^(.)\1{2,}$/u.test(clean)) return { ok:false, reason:'Так нельзя: повтор одного символа' };
    if (/^[\p{P}\p{S}\s]+$/u.test(clean)) return { ok:false, reason:'Так нельзя: только символы' };
    if (/([^\s])\1{4,}/u.test(clean)) return { ok:false, reason:'Слишком много повторов' };
    const words = clean.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (!words.length) return { ok:false, reason:'Напиши словами (например: Читать 10 минут)' };
    const bad = new Set(['тест','test','...', '....', '---', 'хз', 'лол', 'asdf', 'qwerty', '123', '000']);
    if (bad.has(clean.toLowerCase())) return { ok:false, reason:'Слишком бессмысленно. Напиши реальную привычку' };
    const uniq = new Set(words);
    if (words.length >= 3 && uniq.size === 1) return { ok:false, reason:'Повтор одного слова не считается' };
    return { ok:true, clean };
  }

  function addHabit(name) {
    const check = isValidHabitName(name);
    if (!check.ok) {
      showToast(check.reason, 'bad');
      return;
    }
    const clean = check.clean;
    if (state.habits.some((habit) => habit.name.toLowerCase() === clean.toLowerCase())) {
      showToast('Такая привычка уже есть', 'bad');
      return;
    }
    const symbols = ['◇', '✓', '→', '✦', '◈', '◒'];
    state.habits.push({
      id: 'habit-' + Date.now(),
      name: clean,
      sym: symbols[hashStr(clean) % symbols.length],
      days: []
    });
    addLog('Добавлена привычка «' + clean + '».');
    showToast('Привычка добавлена');
    saveState();
    refresh();
  }

  function deleteHabit(id) {
    const habit = state.habits.find((item) => item.id === id);
    if (!habit) return;
    if (!window.confirm('Удалить привычку «' + habit.name + '»?')) return;
    state.habits = state.habits.filter((item) => item.id !== id);
    state.daily.habitIds = state.daily.habitIds.filter((item) => item !== id);
    addLog('Привычка «' + habit.name + '» удалена.');
    saveState();
    refresh();
  }

  function claimPassTier(tierNumber) {
    const tier = PASS_TIERS.find((item) => item.tier === tierNumber);
    if (!tier || !passUnlocked(tier) || state.passClaimed.includes(tier.tier)) return;
    if (tier.type === 'energy') state.energy = Math.min(state.maxEnergy, state.energy + tier.value);
    if (tier.type === 'sp') state.sp += tier.value;
    if (tier.type === 'maxhp') {
      state.maxHp += tier.value;
      state.hp += tier.value;
    }
    if (tier.type === 'title') {
      if (!state.titles.includes(tier.value)) state.titles.push(tier.value);
      state.title = tier.value;
    }
    state.passClaimed.push(tier.tier);
    addLog('Пропуск: получена награда тира ' + tier.tier + ' — ' + tier.reward + '.');
    saveState();
    refresh();
    showToast('Награда пропуска: ' + tier.reward, 'good');
  }

  function setTitle(title) {
    if (!state.titles.includes(title)) return;
    state.title = title;
    saveState();
    refresh();
  }

  function addAttr(attr) {
    if (!ATTRS[attr] || state.sp <= 0) return;
    state.sp -= 1;
    state.attrs[attr] += 1;
    if (attr === 'end') state.maxHp += 2;
    if (attr === 'mind') state.maxEnergy += 1;
    addLog('Характеристика «' + ATTRS[attr].name + '» повышена до ' + state.attrs[attr] + '.');
    saveState();
    refresh();
    showToast(ATTRS[attr].name + ' +1', 'good');
  }

  function saveSettings() {
    const input = $('#settingsName');
    const lang = $('#settingsLang');
    const name = input ? cleanDisplayName(input.value) : state.name;
    if (isForbiddenName(name)) {
      showToast(getLang() === 'en' ? 'Name admin is forbidden' : 'Имя admin запрещено', 'bad');
      return;
    }
    if (!name) {
      showToast(getLang() === 'en' ? 'Name cannot be empty' : 'Имя не может быть пустым', 'bad');
      return;
    }
    state.name = name;
    if (lang && (lang.value === 'ru' || lang.value === 'en')) state.settings.lang = lang.value;
    const exView = $('#settingsExerciseView');
    if (exView && (exView.value === '2d' || exView.value === '3d')) state.settings.exerciseView = exView.value;
    const codeMode = $('#settingsCodeMode');
    if (codeMode && (codeMode.value === 'self' || codeMode.value === 'auto')) state.settings.codeMode = codeMode.value;
    const codeLang = $('#settingsCodeLang');
    if (codeLang && CODE_LANGUAGES[codeLang.value]) {
      ensureCode();
      state.code.selectedLang = codeLang.value;
      state.code.page = 0;
    }
    const solution = $('#settingsSolution');
    if (solution) state.settings.showSolution = solution.value === 'yes';
    const scale = $('#settingsUiScale');
    if (scale && (scale.value === 'normal' || scale.value === 'large')) state.settings.uiScale = scale.value;
    state.onboarded = true;
    applyUiSettings();
    saveState();
    closeModal();
    refresh();
    showToast(getLang() === 'en' ? 'Settings saved' : 'Настройки сохранены', 'good');
  }

  function exportSave() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sistema-rosta-save.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Сохранение выгружено');
  }

  function importSave(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const saved = JSON.parse(reader.result);
        if (!saved || typeof saved !== 'object') throw new Error('bad save');
        const base = defaultState();
        state = {
          ...base,
          ...saved,
          attrs: { ...base.attrs, ...(saved.attrs || {}) },
          stats: { ...base.stats, ...(saved.stats || {}) },
          flame: { ...base.flame, ...(saved.flame || {}) },
          daily: { ...base.daily, ...(saved.daily || {}) },
          raid: { ...base.raid, ...(saved.raid || {}) },
          settings: { ...base.settings, ...(saved.settings || {}) },
          usedPromos: Array.isArray(saved.usedPromos) ? saved.usedPromos : [],
          adminInfinite: !!saved.adminInfinite,
          habits: Array.isArray(saved.habits) ? saved.habits : base.habits,
          wordsKnown: Array.isArray(saved.wordsKnown) ? saved.wordsKnown : [],
          titles: Array.isArray(saved.titles) && saved.titles.length ? saved.titles : base.titles,
          achievements: Array.isArray(saved.achievements) ? saved.achievements : [],
          passClaimed: Array.isArray(saved.passClaimed) ? saved.passClaimed : [],
          log: Array.isArray(saved.log) ? saved.log : []
        };
        ensureFlame();
        state.level = clamp(Math.floor(Number(state.level) || 1), 1, MAX_LEVEL);
        if (state.level >= MAX_LEVEL) state.xp = 0;
        ensureDaily();
        ensureRaid();
        ensureCode();
        applyUiSettings();
        closeModal();
        refresh();
        showToast('Прогресс импортирован', 'good');
      } catch (error) {
        showToast('Не удалось прочитать сохранение', 'bad');
      }
    };
    reader.readAsText(file);
  }

  function resetSave() {
    if (!window.confirm('Сбросить весь прогресс? Это действие нельзя отменить.')) return;
    localStorage.removeItem(currentSaveKey());
    state = defaultState();
    ensureDaily();
    ensureRaid();
    ensureCode();
    closeModal();
    refresh();
    showToast('Прогресс сброшен', 'bad');
    openOnboarding();
  }

  function startSystem() {
    const input = $('#onboardName');
    const name = input ? cleanDisplayName(input.value) : '';
    if (isForbiddenName(name)) { showToast('Имя admin запрещено', 'bad'); return; }
    state.name = name || 'Оператор';
    state.onboarded = true;
    addLog('Система активирована. Оператор: ' + state.name + '.');
    saveState();
    closeModal();
    refresh();
    showToast('Система активирована', 'good');
  }

  function maxAllProgress() {
    state.level = MAX_LEVEL;
    state.xp = 0;
    state.passXp = Math.max(state.passXp || 0, PASS_TIERS.length * PASS_STEP);
    state.passClaimed = Array.isArray(state.passClaimed) ? state.passClaimed : [];
    PASS_TIERS.forEach((tier) => {
      if (!state.passClaimed.includes(tier.tier)) state.passClaimed.push(tier.tier);
    });
    state.maxHp = Math.max(state.maxHp || 100, 200);
    state.hp = state.maxHp;
    state.maxEnergy = Math.max(state.maxEnergy || 10, 100);
    state.energy = state.maxEnergy;
    state.sp = Math.max(state.sp || 0, 200);
    state.coins = Math.max(state.coins || 0, 999999);
    state.adminInfinite = true;
    Object.keys(state.attrs).forEach((key) => { state.attrs[key] = Math.max(state.attrs[key] || 1, 100); });
    state.ownedFighters = FIGHTERS.map((fighter) => fighter.id);
    if (!state.ownedFighters.includes(state.fighterId)) state.fighterId = FIGHTERS[0].id;
    const bonusTitles = PASS_TIERS.map((tier) => tier.value).filter((value) => typeof value === 'string' && value).concat(['Свой путь', 'Легенда', 'Мастер']);
    state.titles = Array.from(new Set((Array.isArray(state.titles) ? state.titles : []).concat(bonusTitles)));
    state.title = 'Легенда';
    Object.keys(state.boosts).forEach((key) => { state.boosts[key] = Math.max(state.boosts[key] || 0, 999); });
    state.boosts.shield = Math.max(state.boosts.shield || 0, 999);
    state.boosts.freeze = Math.max(state.boosts.freeze || 0, 999);
    state.stats.workouts = Math.max(state.stats.workouts || 0, 100);
    state.stats.reps = Math.max(state.stats.reps || 0, 1000);
    state.stats.challenges = Math.max(state.stats.challenges || 0, 1000);
    state.stats.words = Math.max(state.stats.words || 0, 5000);
    state.stats.bosses = Math.max(state.stats.bosses || 0, BOSSES.length);
    state.stats.habits = Math.max(state.stats.habits || 0, 30);
    state.stats.raids = Math.max(state.stats.raids || 0, 100);
    BOSSES.forEach((boss) => { state.bosses[boss.id] = { defeated: true, date: todayKey() }; });
    state.achievements = ACHIEVEMENTS.map((achievement) => achievement.id);
    state.streak = Math.max(state.streak || 0, 30);
    state.maxStreak = Math.max(state.maxStreak || 0, 30);
    if (state.flame) state.flame.count = Math.max(state.flame.count || 0, 100);
    state.lastActive = Date.now();
  }

  function applyPromoCode() {
    const input = $('#promoCode');
    const raw = input ? String(input.value || '').trim().toUpperCase() : '';
    if (!raw) { showToast(t('promo_empty'), 'bad'); return; }
    const promo = PROMO_CODES[raw];
    if (!promo) { showToast(t('promo_bad'), 'bad'); return; }
    state.usedPromos = Array.isArray(state.usedPromos) ? state.usedPromos : [];
    if (state.usedPromos.includes(raw)) { showToast(t('promo_used'), 'bad'); return; }
    if (promo.type === 'energy') state.energy = Math.min(state.maxEnergy, state.energy + promo.amount);
    if (promo.type === 'coins') state.coins = (state.coins || 0) + promo.amount;
    if (promo.type === 'boost') state.boosts[promo.key] = (state.boosts[promo.key] || 0) + promo.amount;
    if (promo.type === 'bundle') {
      if (promo.energy) state.energy = Math.min(state.maxEnergy, state.energy + promo.energy);
      if (promo.coins) state.coins = (state.coins || 0) + promo.coins;
      if (promo.boostKey) state.boosts[promo.boostKey] = (state.boosts[promo.boostKey] || 0) + (promo.boostAmount || 0);
      if (promo.admin) { state.adminInfinite = true; state.energy = state.maxEnergy; state.coins = Math.max(state.coins || 0, 99999); state.boosts.xp2 = Math.max(state.boosts.xp2 || 0, 99); state.boosts.shield = Math.max(state.boosts.shield || 0, 99); state.boosts.freeze = Math.max(state.boosts.freeze || 0, 99); }
    }
    if (promo.type === 'admin') {
      state.adminInfinite = true;
      state.energy = state.maxEnergy;
      state.boosts.xp2 = Math.max(state.boosts.xp2 || 0, 99);
      state.boosts.shield = Math.max(state.boosts.shield || 0, 99);
      state.boosts.freeze = Math.max(state.boosts.freeze || 0, 99);
      state.coins = Math.max(state.coins || 0, 99999);
    }
    if (promo.type === 'max') maxAllProgress();
    state.usedPromos.push(raw);
    addLog('Промокод ' + raw + ' активирован:' + promo.label + '.');
    saveState();
    refresh();
    if ($('#promoCode')) $('#promoCode').value = '';
    showToast(t('promo_ok') + ':' + promo.label, 'good');
  }

  function buyItem(id) {
    const item = SHOP_ITEMS.find((x) => x.id === id);
    if (!item) return;
    if (!state.adminInfinite && (state.coins || 0) < item.price) { showToast(t('not_enough_coins'), 'bad'); return; }
    if (item.type === 'energy' && state.energy >= state.maxEnergy && !state.adminInfinite) { showToast(t('energy_full'), 'bad'); return; }
    if (!state.adminInfinite) state.coins -= item.price;
    if (item.type === 'boost') {
      state.boosts[item.key] = (state.boosts[item.key] || 0) + item.amount;
      addLog('Покупка: ' + item.name + '.');
      showToast('Куплено: ' + item.name, 'good');
    } else if (item.type === 'energy') {
      const gained = item.amount === 'full' ? state.maxEnergy - state.energy : item.amount;
      state.energy = Math.min(state.maxEnergy, state.energy + gained);
      addLog('Использовано: ' + item.name + ' +' + gained + ' энергии.');
      showToast('+' + gained + ' энергии', 'good');
    } else if (item.type === 'heal') {
      state.hp = Math.min(state.maxHp, state.hp + item.amount);
      addLog('Использовано: ' + item.name + ' +' + item.amount + ' HP.');
      showToast('+' + item.amount + ' HP', 'good');
    } else if (item.type === 'title') {
      if (!state.titles.includes(item.value)) state.titles.push(item.value);
      state.title = item.value;
      addLog('Открыт титул «' + item.value + '».');
      showToast('Титул открыт', 'good');
    }
    saveState(); refresh();
  }

  function selectFighter(id) {
    const f = FIGHTERS.find((x) => x.id === id);
    if (!f) return;
    if (!state.ownedFighters.includes(id)) { showToast('Сначала купи этого бойца', 'bad'); return; }
    state.fighterId = id;
    addLog('Выбран боец: ' + f.name + '.');
    saveState(); refresh();
    showToast('Боец выбран: ' + f.name, 'good');
  }

  function buyFighter(id) {
    const f = FIGHTERS.find((x) => x.id === id);
    if (!f) return;
    if (state.ownedFighters.includes(id)) { selectFighter(id); return; }
    if ((state.coins || 0) < f.price) { showToast('Не хватает монет', 'bad'); return; }
    state.coins -= f.price;
    state.ownedFighters.push(id);
    state.fighterId = id;
    addLog('Открыт боец: ' + f.name + '.');
    saveState(); refresh();
    showToast('Новый боец: ' + f.name, 'good');
  }


  const fighter3d = { THREE: null, GLTFLoader: null, SkeletonUtils: null, loading: null, modelLoading: {}, models: {}, model: null, viewer: null, snapshots: {}, mountId: 0 };
  const MODEL_URL = 'https://threejs.org/examples/models/gltf/Soldier.glb';
  const ENEMY_MODELS = [
    'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/master/2.0/BrainStem/glTF-Binary/BrainStem.glb'
  ];

  function bossModelUrl(boss) {
    return 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/master/2.0/BrainStem/glTF-Binary/BrainStem.glb';
  }

  function loadThree() {
    if (fighter3d.THREE && fighter3d.GLTFLoader && fighter3d.SkeletonUtils) {
      return Promise.resolve({ THREE: fighter3d.THREE, GLTFLoader: fighter3d.GLTFLoader, SkeletonUtils: fighter3d.SkeletonUtils });
    }
    if (fighter3d.loading) return fighter3d.loading;
    fighter3d.loading = Promise.all([
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'),
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js'),
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/SkeletonUtils.js')
    ]).then(([THREE, GLTF, SK]) => {
      fighter3d.THREE = THREE;
      fighter3d.GLTFLoader = GLTF.GLTFLoader;
      fighter3d.SkeletonUtils = SK;
      fighter3d.loading = null;
      return { THREE, GLTFLoader: GLTF.GLTFLoader, SkeletonUtils: SK };
    }).catch((err) => { fighter3d.loading = null; throw err; });
    return fighter3d.loading;
  }

  function loadFighterModel(url) {
    url = url || MODEL_URL;
    if (fighter3d.models[url]) return Promise.resolve(fighter3d.models[url]);
    if (fighter3d.modelLoading[url]) return fighter3d.modelLoading[url];
    fighter3d.modelLoading[url] = loadThree().then(({ GLTFLoader }) => new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(url, (gltf) => {
        fighter3d.models[url] = gltf;
        if (url === MODEL_URL) fighter3d.model = gltf;
        fighter3d.modelLoading[url] = null;
        resolve(gltf);
      }, undefined, (err) => { fighter3d.modelLoading[url] = null; reject(err); });
    }));
    return fighter3d.modelLoading[url];
  }

  function prepareAnimatedModel(THREE, model, gltf, targetHeight) {
    const clips = gltf.animations || [];
    let mixer = null;
    if (clips.length) {
      mixer = new THREE.AnimationMixer(model);
      const idleClip = clips.find((a) => /idle|stand/i.test(a.name)) || clips[0];
      const action = mixer.clipAction(idleClip);
      action.play();
      mixer.update(0.5);
    }
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    const size = box.getSize(new THREE.Vector3());
    model.scale.setScalar(targetHeight / Math.max(size.y || 1, 0.001));
    model.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(model, true);
    const center = box2.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box2.min.y;
    model.updateMatrixWorld(true);
    return mixer;
  }

  function disposeViewer() {
    const v = fighter3d.viewer;
    if (!v) return;
    try { cancelAnimationFrame(v.raf); } catch (e) {}
    try { v.ro.disconnect(); } catch (e) {}
    try { v.renderer.dispose(); } catch (e) {}
    try { v.renderer.forceContextLoss(); } catch (e) {}
    if (v.renderer.domElement && v.renderer.domElement.parentNode) v.renderer.domElement.parentNode.removeChild(v.renderer.domElement);
    fighter3d.viewer = null;
  }

  function makeHumanoid(THREE, f) {
    const group = new THREE.Group();
    const glow = new THREE.Color(f.color || '#58f5cf');
    const suit = new THREE.Color(f.skinColor || '#2a3348');
    const suit2 = new THREE.Color(f.skin2Color || '#161c2b');
    const skin = new THREE.Color(f.bodyColor || '#d8b08a');
    const hair = new THREE.Color(f.hairColor || '#2a1e18');
    const matSuit = new THREE.MeshPhysicalMaterial({ color: suit, metalness: 0.28, roughness: 0.52, clearcoat: 0.18 });
    const matSuit2 = new THREE.MeshPhysicalMaterial({ color: suit2, metalness: 0.38, roughness: 0.42, clearcoat: 0.1 });
    const matSkin = new THREE.MeshPhysicalMaterial({ color: skin, metalness: 0.04, roughness: 0.62, clearcoat: 0.05 });
    const matHair = new THREE.MeshStandardMaterial({ color: hair, metalness: 0.1, roughness: 0.85 });
    const matGlow = new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 1.7, metalness: 0.2, roughness: 0.22 });
    const matDark = new THREE.MeshStandardMaterial({ color: 0x111722, metalness: 0.55, roughness: 0.32 });
    const matMetal = new THREE.MeshStandardMaterial({ color: 0x8a96a8, metalness: 0.85, roughness: 0.22 });
    const matCloth = new THREE.MeshStandardMaterial({ color: suit2, metalness: 0.05, roughness: 0.92 });
    const matEye = new THREE.MeshStandardMaterial({ color: 0xf4f7ff, metalness: 0.1, roughness: 0.2 });
    const matPupil = new THREE.MeshStandardMaterial({ color: 0x1a2230, metalness: 0.1, roughness: 0.3 });

    const add = (geo, mat, x,y,z, rx,ry,rz, sx,sy,sz) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x,y,z);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      if (sx) m.scale.set(sx, sy==null?sx:sy, sz==null?sx:sz);
      m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
    };
    const cap = (r,len,mat,x,y,z,rx,ry,rz,sx,sy,sz) => add(new THREE.CapsuleGeometry(r,len,8,16), mat,x,y,z,rx,ry,rz,sx,sy,sz);
    const sph = (r,mat,x,y,z,sx,sy,sz) => add(new THREE.SphereGeometry(r,20,16), mat,x,y,z,0,0,0,sx,sy,sz);
    const box = (w,h,d,mat,x,y,z,rx,ry,rz) => add(new THREE.BoxGeometry(w,h,d), mat,x,y,z,rx,ry,rz);
    const cyl = (rt,rb,h,mat,x,y,z,rx,ry,rz) => add(new THREE.CylinderGeometry(rt,rb,h,16),mat,x,y,z,rx,ry,rz);

    // Torso (tactical base)
    cap(0.30,0.44,matSuit, 0,1.62,0);
    cap(0.24,0.24,matSuit2,0,1.20,0);
    sph(0.31,matSuit2,0,1.05,0,1.15,0.75,1);
    box(0.64,0.12,0.36,matDark,0,1.02,0); // belt
    box(0.12,0.08,0.07,matMetal,0,1.02,0.19); // buckle
    // tactical vest base
    box(0.56,0.46,0.18,matSuit2,0,1.58,0.16);
    box(0.56,0.46,0.12,matSuit2,0,1.58,-0.14);
    for (let i=0;i<3;i++) box(0.14,0.10,0.05,matDark,-0.16+i*0.16,1.42,0.27); // pouches
    box(0.18,0.42,0.06,matGlow,0,1.62,0.28,0,0,0); // core
    sph(0.22,matSuit,-0.36,1.88,0,1,0.85,1);
    sph(0.22,matSuit, 0.36,1.88,0,1,0.85,1);
    box(0.18,0.10,0.24,matDark,-0.36,1.96,0); // shoulder pad base
    box(0.18,0.10,0.24,matDark, 0.36,1.96,0);

    // Neck + head
    cap(0.11,0.10,matSkin,0,2.10,0);
    const head = sph(0.27,matSkin,0,2.45,0.02,1,1.05,0.95);
    sph(0.18,matSkin,0,2.28,0.08,1.05,0.6,1);
    // base hair
    sph(0.285,matHair,0,2.52,-0.01,1,0.85,1);
    box(0.56,0.10,0.56,matSuit2,0,2.72,0);
    box(0.58,0.08,0.22,matSuit2,0,2.62,-0.18);
    sph(0.05,matSkin,-0.27,2.42,0.02,0.5,1,0.8);
    sph(0.05,matSkin, 0.27,2.42,0.02,0.5,1,0.8);
    // eyes
    sph(0.045,matEye,-0.10,2.48,0.24,1,0.7,0.5);
    sph(0.045,matEye, 0.10,2.48,0.24,1,0.7,0.5);
    sph(0.022,matPupil,-0.10,2.47,0.27);
    sph(0.022,matPupil, 0.10,2.47,0.27);
    sph(0.015,matGlow,-0.10,2.50,0.255,1,0.35,0.4);
    sph(0.015,matGlow, 0.10,2.50,0.255,1,0.35,0.4);
    box(0.10,0.02,0.03,matHair,-0.10,2.56,0.24,-0.1,0,0.1);
    box(0.10,0.02,0.03,matHair, 0.10,2.56,0.24,-0.1,0,-0.1);
    box(0.05,0.09,0.06,matSkin,0,2.40,0.24,0.2,0,0);
    box(0.12,0.015,0.03,new THREE.MeshStandardMaterial({color:0x7a4f45,roughness:.8}),0,2.30,0.25);

    // Arms
    const arm = (side) => {
      const s = side;
      cap(0.12,0.36,matSuit, s*0.54,1.70,0, 0,0,s*0.18);
      sph(0.11,matSuit2, s*0.64,1.42,0);
      cap(0.10,0.34,matSuit2, s*0.72,1.16,0.03, 0,0,s*0.08);
      box(0.16,0.12,0.16,matDark, s*0.72,1.30,0.03,0,0,s*0.08); // forearm guard
      sph(0.095,matSkin, s*0.76,0.90,0.06);
      box(0.11,0.15,0.09,matDark, s*0.78,0.78,0.08,0,0,s*0.05); // glove
    };
    arm(-1); arm(1);

    // Legs
    const leg = (side) => {
      const s = side;
      cap(0.15,0.42,matSuit2, s*0.20,0.72,0);
      box(0.22,0.18,0.22,matDark, s*0.24,0.78,0.02,0,0,s*0.05); // thigh plate
      sph(0.12,matSuit, s*0.20,0.42,0.02);
      cap(0.12,0.40,matSuit, s*0.20,0.14,0.03);
      box(0.18,0.26,0.16,matDark, s*0.22,0.18,0.02,0,0,s*0.03); // knee/shin guard
      box(0.22,0.16,0.36,matDark, s*0.20,-0.14,0.08);
      box(0.24,0.06,0.40,matSuit2, s*0.20,-0.20,0.10);
    };
    leg(-1); leg(1);

    // Backpack / radio (default tactical)
    box(0.34,0.42,0.16,matDark,0,1.58,-0.30);
    box(0.26,0.10,0.06,matSuit2,0,1.80,-0.36);
    box(0.08,0.18,0.05,matDark,0.18,1.45,-0.32); // radio

    const outfit = f.outfit || f.id;
    // Outfit-specific realistic gear
    if (outfit === 'ronin') {
      box(0.05,1.45,0.05,matDark,0.42,1.55,-0.22,0.18,0,-0.35);
      box(0.14,0.06,0.16,matSuit,0.34,0.90,-0.15,0.18,0,-0.35);
      box(0.06,0.55,0.02,matMetal,0.52,1.92,-0.30,0.18,0,-0.35);
      box(0.9,0.55,0.10,matCloth,-0.05,1.35,-0.34,0.15,0,0); // half cloak
      box(0.55,0.08,0.60,matSuit,0,2.76,0); // straw hat brim
      cyl(0.16,0.20,0.10,matSuit,0,2.82,0);
      box(0.22,0.18,0.24,matDark,-0.36,1.96,0); // sam shoulder
      box(0.22,0.18,0.24,matDark, 0.36,1.96,0);
    } else if (outfit === 'nova') {
      sph(0.30, new THREE.MeshPhysicalMaterial({color:glow,emissive:glow,emissiveIntensity:0.9,transparent:true,opacity:.28,roughness:.08,metalness:.1}), -0.86,1.30,0.20);
      cap(0.03,0.65,matGlow,-0.84,1.28,0.10,0.35,0,0.1);
      box(0.62,0.18,0.30,matDark,0,2.56,0.06); // visor band
      box(0.50,0.10,0.08,matGlow,0,2.50,0.24); // visor glow
      box(0.36,0.50,0.18,matSuit2,0,1.58,0.18); // slim armor
      box(0.10,0.55,0.10,matDark,0.42,1.25,-0.10); // cable
    } else if (outfit === 'brick') {
      box(0.60,0.40,0.60,matDark,-0.96,1.62,0); // big fists/gauntlets
      box(0.60,0.40,0.60,matDark, 0.96,1.62,0);
      box(0.64,0.10,0.64,matMetal,-0.96,1.84,0);
      box(0.64,0.10,0.64,matMetal, 0.96,1.84,0);
      box(0.72,0.55,0.45,matDark,0,1.62,0.0); // heavy chest
      box(0.28,0.16,0.30,matDark,-0.42,2.0,0);
      box(0.28,0.16,0.30,matDark, 0.42,2.0,0);
      sph(0.30,matDark,0,2.52,-0.02,1.05,0.9,1.02); // helmet
      box(0.52,0.12,0.18,matMetal,0,2.52,0.20); // face guard
    } else if (outfit === 'glitch') {
      box(0.90,0.08,0.42,matSuit2,0,2.05,-0.38); // hood/back panel
      box(0.08,0.72,0.08,matGlow,-0.95,1.45,0.08,0,0,0.06); // antenna staff piece
      box(0.34,0.08,0.34,matGlow,-0.95,1.84,0.08);
      box(0.55,0.30,0.18,matDark,0,1.55,0.18); // hoodie vest
      sph(0.31,matSuit2,0,2.54,-0.04,1.05,0.95,1.08); // hood
      box(0.38,0.10,0.30,matDark,0,2.70,0.0);
      box(0.26,0.08,0.06,matGlow,0,2.48,0.25); // mask visor
    } else if (outfit === 'mira') {
      box(0.42,0.52,0.24,matCloth,-0.05,1.25,-0.36); // medpack
      box(0.18,0.05,0.02,matGlow,-0.05,1.35,-0.23);
      box(0.05,0.18,0.02,matGlow,-0.05,1.35,-0.23);
      box(0.60,0.22,0.40,matCloth,0,1.60,0.10); // medic coat
      box(0.18,0.30,0.10,matCloth,-0.22,1.05,0.12);
      box(0.18,0.30,0.10,matCloth, 0.22,1.05,0.12);
      sph(0.30,matDark,0,2.54,0,1,0.9,1); // cap/helmet
      box(0.42,0.06,0.30,matDark,0,2.64,0.10);
    } else if (outfit === 'shade') {
      box(1.1,1.1,0.10,matCloth,0,1.45,-0.38,0.14,0,0); // cloak
      box(0.10,1.05,0.10,matDark,0.98,1.32,-0.04,0.18,0,-0.28);
      box(0.30,0.06,0.06,matGlow,1.02,0.86,0.04,0.18,0,-0.28);
      sph(0.33,matSuit2,0,2.52,-0.05,1.08,0.95,1.1); // hood
      box(0.46,0.10,0.26,matDark,0,2.60,0.10); // mask
      box(0.34,0.05,0.06,matGlow,0,2.48,0.25);
    } else if (outfit === 'viper') {
      box(0.52,0.22,0.36,matSuit2,0,1.60,0.12); // light chest rig
      box(0.10,0.28,0.18,matDark,-0.30,1.02,0.10);
      box(0.10,0.28,0.18,matDark, 0.30,1.02,0.10); // holsters
      sph(0.30,matDark,0,2.52,-0.02,1.02,0.92,1.02); // mask helmet
      box(0.40,0.14,0.20,matDark,0,2.40,0.18); // respirator
      cyl(0.05,0.05,0.10,matMetal,-0.12,2.36,0.30,Math.PI/2,0,0);
      cyl(0.05,0.05,0.10,matMetal, 0.12,2.36,0.30,Math.PI/2,0,0);
      box(0.06,0.55,0.02,matMetal,0.78,1.05,0.10,0.2,0,-0.2); // dagger sheath
      box(0.06,0.55,0.02,matMetal,-0.78,1.05,0.10,0.2,0,0.2);
    } else if (outfit === 'titan') {
      box(0.86,0.60,0.52,matMetal,0,1.62,0.0); // heavy armor
      box(0.34,0.22,0.34,matMetal,-0.46,1.96,0);
      box(0.34,0.22,0.34,matMetal, 0.46,1.96,0);
      sph(0.32,matMetal,0,2.52,-0.02,1.05,0.95,1.05); // helm
      box(0.54,0.16,0.20,matDark,0,2.52,0.20); // visor slit
      box(0.08,0.45,0.08,matMetal,-0.86,1.35,0.10,0,0,0.08); // hammer handle
      box(0.34,0.24,0.24,matMetal,-0.90,0.98,0.14,0,0,0.08);
    } else if (outfit === 'ember') {
      box(0.50,0.40,0.22,matSuit2,0,1.60,0.16); // corset armor
      box(0.95,0.75,0.10,matCloth,0,1.30,-0.34,0.12,0,0); // coat tails
      box(0.20,0.08,0.26,matDark,-0.36,1.96,0);
      box(0.20,0.08,0.26,matDark, 0.36,1.96,0);
      sph(0.30,matHair,0,2.54,-0.03,1.05,0.9,1.05); // hair volume
      box(0.22,0.50,0.22,matHair,-0.18,2.25,-0.12,0.1,0,0.15);
      box(0.22,0.50,0.22,matHair, 0.18,2.25,-0.12,0.1,0,-0.15);
      box(0.06,0.85,0.03,matGlow,0.84,1.20,0.08,0.2,0,-0.25); // blade glow
      box(0.06,0.85,0.03,matGlow,-0.84,1.20,0.08,0.2,0,0.25);
    } else if (outfit === 'oracle') {
      box(1.0,1.15,0.12,matCloth,0,1.45,-0.36,0.12,0,0); // robe
      box(0.60,0.50,0.24,matSuit2,0,1.62,0.12);
      sph(0.31,matSuit2,0,2.54,-0.02,1.04,0.92,1.04); // hood helm
      box(0.36,0.06,0.10,matGlow,0,2.50,0.24); // mono eye
      box(0.08,1.15,0.08,matDark,0.95,1.35,0.08,0,0,-0.1); // staff
      sph(0.12,matGlow,0.96,1.98,0.08);
      box(0.22,0.18,0.28,matDark,-0.36,1.96,0);
      box(0.22,0.18,0.28,matDark, 0.36,1.96,0);
    } else if (outfit === 'frost') {
      box(0.70,0.56,0.42,matSuit2,0,1.62,0.0); // winter armor
      box(0.75,0.20,0.46,matCloth,0,1.90,0.0); // fur collar
      sph(0.33,matDark,0,2.52,-0.02,1.05,0.95,1.05); // helmet
      box(0.50,0.16,0.16,matGlow,0,2.52,0.20); // goggles
      box(0.44,0.52,0.22,matDark,-0.02,1.58,-0.34); // backpack
      box(0.08,0.85,0.08,matDark,0.92,1.25,0.05,0,0,-0.12); // ice axe
      box(0.26,0.12,0.06,matMetal,0.96,0.85,0.08,0,0,-0.12);
    } else if (outfit === 'reaper') {
      box(0.58,0.42,0.28,matSuit2,0,1.60,0.12); // hazmat armor
      box(0.28,0.36,0.18,matDark,0.28,1.58,0.18); // canister
      box(0.28,0.36,0.18,matDark,-0.28,1.58,0.18);
      sph(0.32,matDark,0,2.52,-0.02,1.05,0.95,1.05); // gasmask helm
      cyl(0.07,0.07,0.12,matMetal,-0.10,2.38,0.30,Math.PI/2,0,0);
      cyl(0.07,0.07,0.12,matMetal, 0.10,2.38,0.30,Math.PI/2,0,0);
      box(0.22,0.10,0.08,matGlow,0,2.52,0.26);
      box(0.08,1.15,0.08,matDark,-0.95,1.45,-0.05,0,0,0.15); // scythe
      box(0.45,0.08,0.03,matMetal,-1.08,2.02,-0.02,0,0,0.65);
    } else if (outfit === 'volt') {
      box(0.62,0.44,0.34,matSuit2,0,1.62,0.08); // sport tactical
      box(0.20,0.14,0.30,matDark,-0.38,1.98,0);
      box(0.20,0.14,0.30,matDark, 0.38,1.98,0);
      sph(0.30,matDark,0,2.54,-0.02,1.02,0.9,1.02); // helmet
      box(0.46,0.10,0.16,matGlow,0,2.56,0.18); // visor
      box(0.10,0.85,0.10,matDark,0.92,1.35,0.05,0,0,-0.12); // spear
      box(0.12,0.24,0.12,matGlow,0.96,0.92,0.08,0,0,-0.12);
      box(0.06,0.35,0.02,matGlow,0.18,1.55,0.30); // lightning emblem
      box(0.06,0.35,0.02,matGlow,-0.02,1.42,0.30,0,0,0.6);
    } else {
      // generic tactical extras
      box(0.26,0.18,0.30,matDark,-0.40,1.96,0);
      box(0.26,0.18,0.30,matDark, 0.40,1.96,0);
    }

    group.traverse((obj) => { if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; } });
    group.position.y = 0.25;
    return group;
  }

  function tintModel(root, f, THREE) {
    const tint = new THREE.Color((f && f.color) || '#58f5cf');
    const strength = (f && f.tintStrength) || 0.35;
    const emissive = (f && f.emissiveStrength) || 0.15;
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true; obj.receiveShadow = true;
      const isArray = Array.isArray(obj.material);
      const mats = isArray ? obj.material : [obj.material];
      const copied = mats.map((mat) => {
        if (!mat || !mat.color) return mat;
        const name = ((obj.name||'') + ' ' + (mat.name||'')).toLowerCase();
        const isSkin = name.includes('skin') || name.includes('head') || name.includes('hand') || name.includes('face');
        const next = mat.clone();
        next.color.lerp(tint, isSkin ? strength * 0.25 : strength);
        if (next.emissive) { next.emissive.lerp(tint, emissive); next.emissiveIntensity = Math.max(next.emissiveIntensity || 0, emissive); }
        else { next.emissive = tint.clone().multiplyScalar(0.2); next.emissiveIntensity = emissive; }
        next.needsUpdate = true;
        return next;
      });
      obj.material = isArray ? copied : copied[0];
    });
  }


  function makeShadowFighter(THREE, opts) {
    opts = opts || {};
    const color = opts.color || '#58f5cf';
    const dark = opts.dark || '#101216';
    const outfit = opts.outfit || opts.id || 'ronin';
    const accent = new THREE.Color(opts.accent || opts.bodyColor || '#d7dde6');
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.55, metalness: 0.22 });
    const mat2 = new THREE.MeshStandardMaterial({ color: new THREE.Color(opts.skin2Color || '#161c2b'), roughness: 0.5, metalness: 0.28 });
    const armor = new THREE.MeshStandardMaterial({ color: new THREE.Color(opts.armorColor || '#2a3342'), roughness: 0.38, metalness: 0.55 });
    const cloth = new THREE.MeshStandardMaterial({ color: new THREE.Color(opts.clothColor || dark), roughness: 0.9, metalness: 0.05 });
    const glow = new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color), emissiveIntensity: 1.6, roughness: 0.25, metalness: 0.1 });
    const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color(opts.bodyColor || '#1a1f29'), roughness: 0.72, metalness: 0.05 });
    const add = (geo, m, x,y,z, rx=0,ry=0,rz=0, sx=1,sy=1,sz=1) => { const mesh=new THREE.Mesh(geo,m); mesh.position.set(x,y,z); mesh.rotation.set(rx,ry,rz); mesh.scale.set(sx,sy,sz); mesh.castShadow=true; mesh.receiveShadow=true; root.add(mesh); return mesh; };
    const torso = add(new THREE.CapsuleGeometry(0.28,0.62,6,12), mat, 0,1.45,0);
    add(new THREE.SphereGeometry(0.3,16,16), mat2, 0,1.05,0,0,0,0,1,0.8,0.8);
    const head = add(new THREE.SphereGeometry(0.28,18,18), skin, 0,2.05,0.02,0,0,0,1,1.05,0.95);
    add(new THREE.SphereGeometry(0.09,12,12), glow, -0.1,2.08,0.24,0,0,0,1,0.5,0.4);
    add(new THREE.SphereGeometry(0.09,12,12), glow, 0.1,2.08,0.24,0,0,0,1,0.5,0.4);
    add(new THREE.BoxGeometry(0.18,0.5,0.08), glow, 0,1.48,0.24);
    const scarf = add(new THREE.BoxGeometry(0.9,0.12,0.22), mat2, 0.1,1.78,-0.05,0,0.2,-0.05);
    // tactical base gear (real-skin feel)
    add(new THREE.BoxGeometry(0.56,0.44,0.18), armor, 0,1.52,0.16); // vest front
    add(new THREE.BoxGeometry(0.56,0.44,0.10), armor, 0,1.52,-0.14); // vest back
    add(new THREE.BoxGeometry(0.62,0.10,0.34), mat2, 0,1.02,0); // belt
    add(new THREE.BoxGeometry(0.14,0.10,0.05), mat2, -0.16,1.38,0.27);
    add(new THREE.BoxGeometry(0.14,0.10,0.05), mat2, 0,1.38,0.27);
    add(new THREE.BoxGeometry(0.14,0.10,0.05), mat2, 0.16,1.38,0.27);
    add(new THREE.BoxGeometry(0.18,0.12,0.24), armor, -0.42,1.88,0); // shoulders
    add(new THREE.BoxGeometry(0.18,0.12,0.24), armor, 0.42,1.88,0);
    const armL = new THREE.Group(); armL.position.set(-0.42,1.78,0); root.add(armL);
    const armR = new THREE.Group(); armR.position.set(0.42,1.78,0); root.add(armR);
    const mkArm = (g) => {
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09,0.42,6,12), mat); upper.position.set(0,-0.24,0); upper.castShadow=true; g.add(upper);
      const fore = new THREE.Group(); fore.position.set(0,-0.5,0); g.add(fore);
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.08,0.38,6,12), mat); lower.position.set(0,-0.2,0); lower.castShadow=true; fore.add(lower);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1,12,12), skin); hand.position.set(0,-0.45,0.03); hand.castShadow=true; fore.add(hand);
      return {fore, upper};
    };
    const L = mkArm(armL), Rm = mkArm(armR);
    const legL = new THREE.Group(); legL.position.set(-0.16,1.0,0); root.add(legL);
    const legR = new THREE.Group(); legR.position.set(0.16,1.0,0); root.add(legR);
    const mkLeg = (g) => {
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11,0.45,6,12), mat); upper.position.set(0,-0.26,0); upper.castShadow=true; g.add(upper);
      const shinG = new THREE.Group(); shinG.position.set(0,-0.56,0); g.add(shinG);
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.09,0.45,6,12), mat); lower.position.set(0,-0.24,0); lower.castShadow=true; shinG.add(lower);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.1,0.34), mat); foot.position.set(0,-0.54,0.08); foot.castShadow=true; shinG.add(foot);
      return {shinG};
    };
    const LL = mkLeg(legL), RL = mkLeg(legR);
    const weapon = opts.weapon || 'blade';
    const metal = new THREE.MeshStandardMaterial({color:'#d7dde6',metalness:0.9,roughness:0.2,emissive:new THREE.Color(color),emissiveIntensity:0.15});
    const darkMetal = new THREE.MeshStandardMaterial({color:'#6f7a8a',metalness:0.75,roughness:0.28});
    if (weapon === 'blade') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08,1.35,0.02), metal); blade.position.set(0,-0.78,0.08); blade.rotation.z=-0.2; Rm.fore.add(blade);
      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.24,0.06,0.06), glow); hilt.position.set(0,-0.15,0.08); Rm.fore.add(hilt);
    } else if (weapon === 'staff') {
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,2.0,12), darkMetal); staff.position.set(0,-0.45,0.06); staff.rotation.z=-0.15; Rm.fore.add(staff);
      const tip1 = new THREE.Mesh(new THREE.SphereGeometry(0.09,12,12), glow); tip1.position.set(0,0.55,0.06); Rm.fore.add(tip1);
      const tip2 = new THREE.Mesh(new THREE.SphereGeometry(0.07,12,12), glow); tip2.position.set(0,-1.45,0.06); Rm.fore.add(tip2);
    } else if (weapon === 'katana') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055,1.45,0.018), metal); blade.position.set(0.02,-0.85,0.08); blade.rotation.z=-0.24; Rm.fore.add(blade);
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,0.34,10), new THREE.MeshStandardMaterial({color:'#2a1a12',roughness:0.8})); hilt.position.set(0,-0.05,0.08); hilt.rotation.z=-0.24; Rm.fore.add(hilt);
      const guard = new THREE.Mesh(new THREE.TorusGeometry(0.07,0.018,8,18), glow); guard.position.set(0,-0.22,0.08); guard.rotation.y=Math.PI/2; guard.rotation.x=0.2; Rm.fore.add(guard);
      const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.07,1.25,0.04), new THREE.MeshStandardMaterial({color:'#1b1f26',roughness:0.7})); sheath.position.set(-0.18,-0.35,-0.18); sheath.rotation.z=0.55; torso.add(sheath);
    } else if (weapon === 'psi') {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16,18,18), new THREE.MeshStandardMaterial({color,emissive:new THREE.Color(color),emissiveIntensity:2.2,transparent:true,opacity:0.75})); orb.position.set(-0.1,-0.65,0.25); L.fore.add(orb);
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.28,0.02,8,32), glow); ring1.position.set(-0.1,-0.65,0.25); ring1.rotation.y=Math.PI/2; L.fore.add(ring1);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06,0.9,6), new THREE.MeshStandardMaterial({color,emissive:new THREE.Color(color),emissiveIntensity:1.8,transparent:true,opacity:0.85})); blade.position.set(0,-0.72,0.12); blade.rotation.z=-0.2; Rm.fore.add(blade);
      add(new THREE.BoxGeometry(0.28,0.08,0.34), mat, 0,2.18,-0.02); // visor crown
    } else if (weapon === 'gauntlet') {
      const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.34,0.34,0.34), darkMetal); g1.position.set(0,-0.45,0.06); Rm.fore.add(g1);
      const g2 = new THREE.Mesh(new THREE.BoxGeometry(0.34,0.34,0.34), darkMetal); g2.position.set(0,-0.45,0.06); L.fore.add(g2);
      const spike1 = new THREE.Mesh(new THREE.ConeGeometry(0.06,0.28,6), glow); spike1.position.set(0,-0.7,0.12); Rm.fore.add(spike1);
      const spike2 = new THREE.Mesh(new THREE.ConeGeometry(0.06,0.28,6), glow); spike2.position.set(0,-0.7,0.12); L.fore.add(spike2);
      add(new THREE.BoxGeometry(0.7,0.18,0.5), mat, 0,1.82,-0.05); // shoulders
    } else if (weapon === 'scalpel') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04,0.9,0.015), metal); blade.position.set(0,-0.62,0.08); blade.rotation.z=-0.15; Rm.fore.add(blade);
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,0.26,10), new THREE.MeshStandardMaterial({color:'#d7efe4',roughness:0.4})); hilt.position.set(0,-0.12,0.08); hilt.rotation.z=-0.15; Rm.fore.add(hilt);
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32,0.42,0.16), new THREE.MeshStandardMaterial({color:'#e8f7ef',roughness:0.6})); pack.position.set(-0.32,1.35,-0.08); root.add(pack);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.05,0.02), glow); cross.position.set(-0.32,1.42,0.01); root.add(cross);
    } else if (weapon === 'daggers') {
      for (const side of [-1,1]) {
        const fore = side===1 ? Rm.fore : L.fore;
        const d = new THREE.Mesh(new THREE.BoxGeometry(0.05,0.75,0.02), metal); d.position.set(0,-0.58,0.1); d.rotation.z = side*0.18; fore.add(d);
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.14,0.05,0.05), new THREE.MeshStandardMaterial({color:'#2b3a1a',roughness:0.8})); h.position.set(0,-0.22,0.1); fore.add(h);
      }
      add(new THREE.BoxGeometry(0.25,0.1,0.3), mat, 0,2.2,-0.02); // hood
    } else if (weapon === 'hammer') {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,1.7,10), darkMetal); handle.position.set(0,-0.35,0.08); handle.rotation.z=-0.18; Rm.fore.add(handle);
      const headm = new THREE.Mesh(new THREE.BoxGeometry(0.55,0.35,0.35), new THREE.MeshStandardMaterial({color:'#7a6a45',metalness:0.5,roughness:0.45})); headm.position.set(0.05,-1.1,0.08); headm.rotation.z=-0.18; Rm.fore.add(headm);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.18,0.38), glow); core.position.set(0.05,-1.1,0.08); core.rotation.z=-0.18; Rm.fore.add(core);
      add(new THREE.BoxGeometry(0.8,0.2,0.55), darkMetal, 0,1.86,-0.03); // heavy shoulders
    } else if (weapon === 'twinblade') {
      for (const side of [-1,1]) {
        const fore = side===1 ? Rm.fore : L.fore;
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.07,1.05,0.018), metal); b.position.set(side*0.02,-0.72,0.1); b.rotation.z = side*0.28; fore.add(b);
        const g = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.04,0.05), glow); g.position.set(side*0.01,-0.2,0.1); fore.add(g);
      }
      add(new THREE.CylinderGeometry(0.32,0.2,0.18,12), mat, 0,2.2,-0.02); // crown
    } else if (weapon === 'orb') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,1.7,10), darkMetal); pole.position.set(0,-0.5,0.06); pole.rotation.z=-0.12; Rm.fore.add(pole);
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.18,18,18), new THREE.MeshStandardMaterial({color,emissive:new THREE.Color(color),emissiveIntensity:2.0,transparent:true,opacity:0.8})); o.position.set(0,-1.35,0.06); Rm.fore.add(o);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3,0.02,8,40), glow); halo.position.set(0,2.18,0.02); halo.rotation.x=Math.PI/2; root.add(halo);
    } else if (['iceaxe','scythe','spear','karambit','shotgun','rifle'].includes(weapon)) {
      // handled in extra signature gear below
    } else {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08,1.35,0.02), metal); blade.position.set(0,-0.78,0.08); blade.rotation.z=-0.2; Rm.fore.add(blade);
    }

    // Outfit-specific 3D gear (real distinct skins)
    if (outfit === 'ronin') {
      add(new THREE.CylinderGeometry(0.26,0.32,0.08,20), cloth, 0,2.36,0); // hat brim
      add(new THREE.CylinderGeometry(0.14,0.18,0.12,16), cloth, 0,2.44,0);
      add(new THREE.BoxGeometry(0.8,0.9,0.08), cloth, -0.05,1.25,-0.28,0.12,0,0); // cloak
      add(new THREE.BoxGeometry(0.22,0.16,0.26), armor, -0.44,1.9,0);
      add(new THREE.BoxGeometry(0.22,0.16,0.26), armor, 0.44,1.9,0);
    } else if (outfit === 'nova') {
      add(new THREE.BoxGeometry(0.6,0.16,0.34), armor, 0,2.08,0.04); // visor
      add(new THREE.BoxGeometry(0.5,0.06,0.06), glow, 0,2.06,0.23);
      add(new THREE.TorusGeometry(0.32,0.025,10,40), glow, -0.75,1.3,0.2,0,Math.PI/2,0);
      add(new THREE.BoxGeometry(0.35,0.5,0.18), armor, 0,1.55,0.18);
    } else if (outfit === 'brick') {
      add(new THREE.BoxGeometry(0.78,0.55,0.48), armor, 0,1.62,0); // heavy chest
      add(new THREE.BoxGeometry(0.32,0.22,0.34), armor, -0.48,1.96,0);
      add(new THREE.BoxGeometry(0.32,0.22,0.34), armor, 0.48,1.96,0);
      add(new THREE.SphereGeometry(0.3,16,16), armor, 0,2.08,-0.02,0,0,0,1.05,0.9,1.02);
      add(new THREE.BoxGeometry(0.5,0.1,0.18), metal, 0,2.06,0.2);
    } else if (outfit === 'glitch') {
      add(new THREE.SphereGeometry(0.31,16,16), cloth, 0,2.1,-0.04,0,0,0,1.05,0.95,1.1); // hood
      add(new THREE.BoxGeometry(0.46,0.3,0.2), cloth, 0,1.55,0.18);
      add(new THREE.BoxGeometry(0.9,0.08,0.42), armor, 0,1.95,-0.34); // tech back
      add(new THREE.BoxGeometry(0.32,0.06,0.06), glow, 0,2.02,0.24); // mask
    } else if (outfit === 'mira') {
      add(new THREE.BoxGeometry(0.62,0.28,0.44), cloth, 0,1.62,0.06); // coat
      add(new THREE.BoxGeometry(0.42,0.5,0.22), cloth, 0,1.25,-0.28); // backpack
      add(new THREE.BoxGeometry(0.18,0.05,0.02), glow, 0,1.32,-0.16);
      add(new THREE.BoxGeometry(0.05,0.18,0.02), glow, 0,1.32,-0.16);
      add(new THREE.SphereGeometry(0.3,16,16), cloth, 0,2.08,0,0,0,0,1,0.85,1);
      add(new THREE.BoxGeometry(0.4,0.06,0.28), cloth, 0,2.2,0.1);
    } else if (outfit === 'shade') {
      add(new THREE.BoxGeometry(1.05,1.05,0.1), cloth, 0,1.45,-0.35,0.14,0,0); // cloak
      add(new THREE.SphereGeometry(0.33,16,16), mat2, 0,2.08,-0.05,0,0,0,1.08,0.95,1.1);
      add(new THREE.BoxGeometry(0.45,0.1,0.24), armor, 0,2.14,0.12);
      add(new THREE.BoxGeometry(0.34,0.05,0.06), glow, 0,2.02,0.24);
    } else if (outfit === 'viper') {
      add(new THREE.BoxGeometry(0.5,0.24,0.34), armor, 0,1.6,0.12);
      add(new THREE.BoxGeometry(0.12,0.3,0.18), armor, -0.32,1.05,0.1);
      add(new THREE.BoxGeometry(0.12,0.3,0.18), armor, 0.32,1.05,0.1);
      add(new THREE.SphereGeometry(0.3,16,16), armor, 0,2.08,-0.02,0,0,0,1.02,0.92,1.02);
      add(new THREE.BoxGeometry(0.4,0.14,0.2), armor, 0,1.98,0.2);
      add(new THREE.CylinderGeometry(0.05,0.05,0.12,10), metal, -0.12,1.94,0.32,Math.PI/2,0,0);
      add(new THREE.CylinderGeometry(0.05,0.05,0.12,10), metal, 0.12,1.94,0.32,Math.PI/2,0,0);
    } else if (outfit === 'titan') {
      add(new THREE.BoxGeometry(0.86,0.6,0.52), metal, 0,1.62,0);
      add(new THREE.BoxGeometry(0.34,0.22,0.34), metal, -0.48,1.96,0);
      add(new THREE.BoxGeometry(0.34,0.22,0.34), metal, 0.48,1.96,0);
      add(new THREE.SphereGeometry(0.33,16,16), metal, 0,2.08,-0.02,0,0,0,1.05,0.95,1.05);
      add(new THREE.BoxGeometry(0.52,0.12,0.18), mat2, 0,2.06,0.22);
    } else if (outfit === 'ember') {
      add(new THREE.BoxGeometry(0.5,0.4,0.24), armor, 0,1.6,0.16);
      add(new THREE.BoxGeometry(0.95,0.75,0.1), cloth, 0,1.3,-0.32,0.12,0,0);
      add(new THREE.SphereGeometry(0.3,16,16), new THREE.MeshStandardMaterial({color:0x3a1d18,roughness:0.85}), 0,2.1,-0.03,0,0,0,1.05,0.9,1.05);
      add(new THREE.BoxGeometry(0.18,0.45,0.18), new THREE.MeshStandardMaterial({color:0x3a1d18,roughness:0.85}), -0.22,1.95,-0.12,0.1,0,0.15);
      add(new THREE.BoxGeometry(0.18,0.45,0.18), new THREE.MeshStandardMaterial({color:0x3a1d18,roughness:0.85}), 0.22,1.95,-0.12,0.1,0,-0.15);
    } else if (outfit === 'oracle') {
      add(new THREE.BoxGeometry(1.0,1.15,0.12), cloth, 0,1.45,-0.36,0.12,0,0);
      add(new THREE.SphereGeometry(0.31,16,16), mat2, 0,2.1,-0.02,0,0,0,1.04,0.92,1.04);
      add(new THREE.BoxGeometry(0.36,0.06,0.1), glow, 0,2.04,0.24);
      add(new THREE.TorusGeometry(0.34,0.02,8,40), glow, 0,2.28,0.02,Math.PI/2,0,0);
    } else if (outfit === 'frost') {
      add(new THREE.BoxGeometry(0.72,0.58,0.44), armor, 0,1.62,0);
      add(new THREE.TorusGeometry(0.28,0.09,10,24), cloth, 0,1.95,0.05,Math.PI/2,0,0); // fur collar
      add(new THREE.SphereGeometry(0.33,16,16), armor, 0,2.08,-0.02,0,0,0,1.05,0.95,1.05);
      add(new THREE.BoxGeometry(0.5,0.14,0.16), glow, 0,2.06,0.22);
      add(new THREE.BoxGeometry(0.44,0.52,0.2), armor, 0,1.55,-0.34);
    } else if (outfit === 'reaper') {
      add(new THREE.BoxGeometry(0.6,0.44,0.3), armor, 0,1.6,0.12);
      add(new THREE.CylinderGeometry(0.1,0.1,0.38,12), mat2, -0.28,1.58,0.18);
      add(new THREE.CylinderGeometry(0.1,0.1,0.38,12), mat2, 0.28,1.58,0.18);
      add(new THREE.SphereGeometry(0.32,16,16), armor, 0,2.08,-0.02,0,0,0,1.05,0.95,1.05);
      add(new THREE.CylinderGeometry(0.06,0.06,0.12,10), metal, -0.12,1.94,0.32,Math.PI/2,0,0);
      add(new THREE.CylinderGeometry(0.06,0.06,0.12,10), metal, 0.12,1.94,0.32,Math.PI/2,0,0);
      add(new THREE.BoxGeometry(0.22,0.08,0.08), glow, 0,2.04,0.24);
    } else if (outfit === 'volt') {
      add(new THREE.BoxGeometry(0.62,0.44,0.34), armor, 0,1.62,0.08);
      add(new THREE.SphereGeometry(0.31,16,16), armor, 0,2.1,-0.02,0,0,0,1.02,0.9,1.02);
      add(new THREE.BoxGeometry(0.46,0.1,0.16), glow, 0,2.08,0.2);
      add(new THREE.BoxGeometry(0.06,0.35,0.02), glow, 0.1,1.55,0.28);
      add(new THREE.BoxGeometry(0.06,0.35,0.02), glow, -0.06,1.42,0.28,0,0,0.6);
      add(new THREE.BoxGeometry(0.44,0.5,0.2), armor, 0,1.55,-0.34);
    } else if (outfit === 'phantom') {
      add(new THREE.BoxGeometry(0.58,0.46,0.3), armor, 0,1.6,0.12); // stealth rig
      add(new THREE.SphereGeometry(0.32,16,16), mat2, 0,2.08,-0.03,0,0,0,1.06,0.94,1.05); // hood+mask
      add(new THREE.BoxGeometry(0.42,0.1,0.18), mat2, 0,2.02,0.2);
      add(new THREE.BoxGeometry(0.18,0.04,0.06), glow, 0,2.02,0.28); // night visor slit
      add(new THREE.BoxGeometry(0.18,0.34,0.12), armor, -0.34,0.95,0.08); // thigh holsters
      add(new THREE.BoxGeometry(0.18,0.34,0.12), armor, 0.34,0.95,0.08);
      add(new THREE.BoxGeometry(0.95,0.95,0.08), cloth, 0,1.4,-0.34,0.1,0,0); // cloak
    } else if (outfit === 'bulldog') {
      add(new THREE.BoxGeometry(0.86,0.6,0.52), armor, 0,1.62,0); // heavy plate
      add(new THREE.BoxGeometry(0.34,0.24,0.36), armor, -0.48,1.96,0);
      add(new THREE.BoxGeometry(0.34,0.24,0.36), armor, 0.48,1.96,0);
      add(new THREE.SphereGeometry(0.34,16,16), armor, 0,2.08,-0.02,0,0,0,1.05,0.96,1.06); // helmet
      add(new THREE.BoxGeometry(0.54,0.16,0.18), new THREE.MeshStandardMaterial({color:'#1b2430',metalness:0.4,roughness:0.4}), 0,2.04,0.22); // visor
      add(new THREE.BoxGeometry(0.22,0.28,0.18), armor, -0.26,0.78,0.06);
      add(new THREE.BoxGeometry(0.22,0.28,0.18), armor, 0.26,0.78,0.06);
    } else if (outfit === 'lynx') {
      add(new THREE.BoxGeometry(0.52,0.36,0.26), armor, 0,1.6,0.12); // light recon vest
      add(new THREE.BoxGeometry(0.75,0.55,0.08), cloth, 0.08,1.45,-0.28,0.08,0,0.12); // scarf/cape
      add(new THREE.SphereGeometry(0.3,16,16), new THREE.MeshStandardMaterial({color:0x5a3a52,roughness:0.85}), 0,2.1,-0.03,0,0,0,1.04,0.92,1.04); // hair/hood
      add(new THREE.BoxGeometry(0.44,0.08,0.16), glow, 0,2.06,0.2); // tech visor
      add(new THREE.BoxGeometry(0.12,0.4,0.1), armor, 0.34,0.95,0.08); // pouch
      add(new THREE.CylinderGeometry(0.09,0.09,0.45,12), mat2, -0.22,1.55,-0.28,0.2,0,0); // backpack can
    }
    // extra signature gear for newer weapons
    if (weapon === 'iceaxe') {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,1.1,10), darkMetal); handle.position.set(0,-0.55,0.1); handle.rotation.z=-0.25; Rm.fore.add(handle);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36,0.14,0.04), metal); blade.position.set(0.08,-1.05,0.1); blade.rotation.z=-0.25; Rm.fore.add(blade);
      const pick = new THREE.Mesh(new THREE.ConeGeometry(0.05,0.24,6), glow); pick.position.set(-0.16,-1.05,0.1); pick.rotation.z=1.3; Rm.fore.add(pick);
      add(new THREE.BoxGeometry(0.65,0.16,0.45), mat, 0,1.86,-0.03); // parka shoulders
    } else if (weapon === 'scythe') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,1.9,10), darkMetal); pole.position.set(0,-0.45,0.06); pole.rotation.z=-0.12; Rm.fore.add(pole);
      const blade = new THREE.Mesh(new THREE.TorusGeometry(0.42,0.05,8,20,Math.PI), metal); blade.position.set(0.22,-1.25,0.08); blade.rotation.z=1.7; Rm.fore.add(blade);
      add(new THREE.SphereGeometry(0.12,12,12), new THREE.MeshStandardMaterial({color,emissive:new THREE.Color(color),emissiveIntensity:1.2,transparent:true,opacity:0.7}), 0.3,1.35,-0.18);
    } else if (weapon === 'spear') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,2.0,10), darkMetal); pole.position.set(0,-0.45,0.06); pole.rotation.z=-0.1; Rm.fore.add(pole);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08,0.38,8), glow); tip.position.set(-0.02,-1.55,0.06); tip.rotation.z=-0.1; Rm.fore.add(tip);
      const tip2 = new THREE.Mesh(new THREE.ConeGeometry(0.06,0.2,8), metal); tip2.position.set(0.02,0.65,0.06); tip2.rotation.z=Math.PI-0.1; Rm.fore.add(tip2);
    } else if (weapon === 'karambit') {
      const ringH = new THREE.Mesh(new THREE.TorusGeometry(0.07,0.018,8,20), darkMetal); ringH.position.set(0,-0.48,0.1); Rm.fore.add(ringH);
      const blade = new THREE.Mesh(new THREE.TorusGeometry(0.16,0.03,8,18,Math.PI), metal); blade.position.set(0.05,-0.62,0.1); blade.rotation.z=1.2; Rm.fore.add(blade);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.18,0.05), new THREE.MeshStandardMaterial({color:'#2a2430',roughness:0.8})); grip.position.set(0,-0.42,0.1); grip.rotation.z=-0.2; Rm.fore.add(grip);
      add(new THREE.BoxGeometry(0.5,0.22,0.34), armor, 0,1.6,0.12);
    } else if (weapon === 'shotgun') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.9,0.1), darkMetal); body.position.set(0,-0.62,0.1); body.rotation.z=-0.18; Rm.fore.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.04,0.7,10), metal); barrel.position.set(0.03,-1.05,0.13); barrel.rotation.z=-0.18; Rm.fore.add(barrel);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.28,0.12), new THREE.MeshStandardMaterial({color:'#5a4332',roughness:0.8})); stock.position.set(-0.02,-0.12,0.08); stock.rotation.z=-0.18; Rm.fore.add(stock);
      add(new THREE.BoxGeometry(0.75,0.5,0.45), armor, 0,1.62,0.0);
    } else if (weapon === 'rifle') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.1,1.05,0.1), darkMetal); body.position.set(0,-0.62,0.1); body.rotation.z=-0.18; Rm.fore.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.03,0.85,10), metal); barrel.position.set(0.03,-1.15,0.12); barrel.rotation.z=-0.18; Rm.fore.add(barrel);
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.22,10), mat2); scope.position.set(-0.02,-0.55,0.18); scope.rotation.z=Math.PI/2-0.18; Rm.fore.add(scope);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.22,0.12), mat2); mag.position.set(-0.02,-0.52,0.04); mag.rotation.z=-0.18; Rm.fore.add(mag);
    }

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.72,0.86,40), new THREE.MeshBasicMaterial({ color:new THREE.Color(color), transparent:true, opacity:0.55, side:THREE.DoubleSide, depthWrite:false }));
    ring.rotation.x = -Math.PI/2; ring.position.y = 0.02; root.add(ring);
    let t = 0; let mode = 'idle'; let attackT = 0;
    return {
      root, ring,
      mixer: { update(dt){ t += dt; const walk = mode==='run'; const s = walk ? 8 : 2.4; const a = walk ? 0.7 : 0.18;
          legL.rotation.x = Math.sin(t*s)*a; legR.rotation.x = -Math.sin(t*s)*a;
          LL.shinG.rotation.x = Math.max(0, -Math.sin(t*s)*0.5); RL.shinG.rotation.x = Math.max(0, Math.sin(t*s)*0.5);
          armL.rotation.x = -Math.sin(t*s)*a*0.8; armR.rotation.x = Math.sin(t*s)*a*0.8;
          torso.position.y = 1.45 + Math.sin(t*(walk?10:2)) * (walk?0.04:0.015);
          head.position.y = 2.05 + Math.sin(t*(walk?10:2)) * (walk?0.03:0.01);
          scarf.rotation.z = -0.05 + Math.sin(t*2.5)*0.05;
          if (attackT > 0) { attackT -= dt; armR.rotation.x = -1.3 + Math.sin((0.18-attackT)*40)*0.3; Rm.fore.rotation.x = -0.6; }
          else { Rm.fore.rotation.x = 0; }
        } },
      setAnim(name){ if (name==='attack') { attackT = 0.18; } mode = name==='run' ? 'run' : 'idle'; }
    };
  }
  function mountFighter3D(container, f) {
    disposeViewer();
    if (!container) return;
    const mountId = ++fighter3d.mountId;
    container.innerHTML = '<div class="model-loading">Загрузка 3D-модели...</div>';
    const modelPromise = (f.modelUrl === 'shadow') ? Promise.resolve(null) : loadFighterModel(f.modelUrl || MODEL_URL);
    Promise.all([loadThree(), modelPromise]).then(([libs, gltf]) => {
      const { THREE, SkeletonUtils } = libs;
      if (!container.isConnected || mountId !== fighter3d.mountId) return;
      container.innerHTML = '';
      const width = container.clientWidth || 420;
      const height = container.clientHeight || 360;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = false;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
      camera.position.set(0, 1.6, 3.8);

      scene.add(new THREE.AmbientLight(0xffffff, 0.9));
      const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(2.5,4,3); scene.add(key);
      const rim = new THREE.DirectionalLight(new THREE.Color(f.color || '#58f5cf'), 1.3); rim.position.set(-3,2.5,-3); scene.add(rim);
      const fill = new THREE.DirectionalLight(0x8899ff, 0.35); fill.position.set(0,2,3); scene.add(fill);

      const floorGeo = new THREE.CircleGeometry(1.3, 48);
      const floorMat = new THREE.MeshStandardMaterial({ color: 0x0f1626, metalness: 0.2, roughness: 0.9 });
      const floor = new THREE.Mesh(floorGeo, floorMat); floor.rotation.x = -Math.PI/2; floor.position.y = 0; floor.receiveShadow = true; scene.add(floor);
      const ringGeo = new THREE.RingGeometry(1.15, 1.24, 64);
      const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(f.color || '#58f5cf'), transparent: true, opacity: 0.7, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, ringMat); ring.rotation.x = -Math.PI/2; ring.position.y = 0.01; scene.add(ring);

      let model, mixer = null;
      if (gltf) {
        model = SkeletonUtils.clone(gltf.scene);
        mixer = prepareAnimatedModel(THREE, model, gltf, 1.8 * (f.modelScale || 1));
        tintModel(model, f, THREE);
      } else {
        const sf = makeShadowFighter(THREE, { color: f.color, dark: f.skinColor || '#11151d', skin2Color:f.skin2Color, bodyColor:f.bodyColor, weapon: f.weapon || 'blade', outfit: f.outfit || f.id, id:f.id });
        model = sf.root;
        mixer = sf.mixer;
      }
      scene.add(model);

      const st = { yaw: 0, pitch: 0.12, dist: 3.8, dragging:false, px:0, py:0, targetY: 0.95 };
      const applyCam = () => {
        const pitch = clamp(st.pitch, -0.35, 1.1);
        const y = st.targetY + Math.sin(pitch) * st.dist * 0.35;
        const r = Math.cos(pitch) * st.dist;
        camera.position.set(Math.sin(st.yaw)*r, y, Math.cos(st.yaw)*r);
        camera.lookAt(0, st.targetY, 0);
      };
      applyCam();

      const dom = renderer.domElement;
      dom.style.touchAction = 'none';
      dom.addEventListener('pointerdown', (e) => { st.dragging=true; st.px=e.clientX; st.py=e.clientY; dom.setPointerCapture && dom.setPointerCapture(e.pointerId); });
      dom.addEventListener('pointermove', (e) => { if(!st.dragging) return; const dx=e.clientX-st.px, dy=e.clientY-st.py; st.px=e.clientX; st.py=e.clientY; st.yaw -= dx*0.01; st.pitch = clamp(st.pitch + dy*0.008, -0.35, 1.1); applyCam(); });
      const up = () => { st.dragging=false; }; dom.addEventListener('pointerup', up); dom.addEventListener('pointerleave', up);
      dom.addEventListener('wheel', (e) => { e.preventDefault(); st.dist = clamp(st.dist + (e.deltaY>0?0.2:-0.2), 2.2, 6.5); applyCam(); }, {passive:false});

      const ro = new ResizeObserver(() => {
        if (!container.isConnected) return;
        const w = container.clientWidth || 420; const h = container.clientHeight || 360;
        camera.aspect = w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h);
      });
      ro.observe(container);

      const clock = new THREE.Clock();
      const tick = () => {
        if (!fighter3d.viewer || fighter3d.viewer.renderer !== renderer) return;
        const dt = clock.getDelta();
        if (mixer) mixer.update(dt);
        ring.material.opacity = 0.45 + (Math.sin(clock.elapsedTime*2.2)+1)*0.15;
        renderer.render(scene, camera);
        fighter3d.viewer.raf = requestAnimationFrame(tick);
      };
      fighter3d.viewer = { renderer, scene, camera, model, ring, raf: 0, ro, st, applyCam, mixer };
      tick();
      try { setTimeout(() => { try { fighter3d.snapshots[f.id] = renderer.domElement.toDataURL('image/png'); } catch(e) {} }, 300); } catch(e) {}
    }).catch((err) => {
      console.error('3D model load failed', err);
      mountFallbackFighter3D(container, f);
    });
  }

  function mountFallbackFighter3D(container, f) {
    const mountId = fighter3d.mountId;
    loadThree().then(({ THREE }) => {
      if (!container.isConnected || mountId !== fighter3d.mountId) return;
      container.innerHTML = '';
      const width = container.clientWidth || 420;
      const height = container.clientHeight || 360;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
      scene.add(new THREE.AmbientLight(0xffffff, 0.9));
      const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(3,5,4); scene.add(key);
      const rim = new THREE.DirectionalLight(new THREE.Color(f.color || '#58f5cf'), 1.2); rim.position.set(-4,3,-3); scene.add(rim);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(1.3,48), new THREE.MeshStandardMaterial({ color:0x0f1626, roughness:0.9 }));
      floor.rotation.x = -Math.PI/2; floor.position.y = 0; scene.add(floor);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.15,1.24,64), new THREE.MeshBasicMaterial({ color:new THREE.Color(f.color || '#58f5cf'), transparent:true, opacity:.65, side:THREE.DoubleSide }));
      ring.rotation.x = -Math.PI/2; ring.position.y = 0.01; scene.add(ring);
      const model = makeHumanoid(THREE, f);
      model.position.y = 0; scene.add(model);
      const st = { yaw: 0, pitch:0.12, dist:3.8, dragging:false, px:0, py:0, targetY:1.15 };
      const applyCam = () => {
        const pitch = clamp(st.pitch, -0.35, 1.1);
        const y = st.targetY + Math.sin(pitch)*st.dist*0.35;
        const r = Math.cos(pitch)*st.dist;
        camera.position.set(Math.sin(st.yaw)*r, y, Math.cos(st.yaw)*r);
        camera.lookAt(0, st.targetY, 0);
      };
      applyCam();
      const dom = renderer.domElement;
      dom.style.touchAction = 'none';
      dom.addEventListener('pointerdown',(e)=>{ st.dragging=true; st.px=e.clientX; st.py=e.clientY; dom.setPointerCapture && dom.setPointerCapture(e.pointerId); });
      dom.addEventListener('pointermove',(e)=>{ if(!st.dragging) return; st.yaw -= (e.clientX-st.px)*0.01; st.px=e.clientX; st.pitch=clamp(st.pitch+(e.clientY-st.py)*0.008,-0.35,1.1); st.py=e.clientY; applyCam(); });
      const up=()=>{ st.dragging=false; }; dom.addEventListener('pointerup',up); dom.addEventListener('pointerleave',up);
      dom.addEventListener('wheel',(e)=>{ e.preventDefault(); st.dist=clamp(st.dist+(e.deltaY>0?0.2:-0.2),2.2,6.5); applyCam(); },{passive:false});
      const clock = new THREE.Clock();
      const tick=()=>{
        if (!fighter3d.viewer || fighter3d.viewer.renderer !== renderer) return;
        ring.material.opacity = .45 + (Math.sin(clock.elapsedTime*2.2)+1)*.15;
        renderer.render(scene,camera);
        fighter3d.viewer.raf = requestAnimationFrame(tick);
      };
      fighter3d.viewer = { renderer, scene, camera, model, ring, raf:0, ro:null, st, applyCam, mixer:null };
      tick();
      try { setTimeout(()=>{ try { fighter3d.snapshots[f.id] = renderer.domElement.toDataURL('image/png'); } catch(e) {} }, 300); } catch(e) {}
    }).catch(() => {
      container.innerHTML = '<div class="model-loading bad">3D не загрузился. Проверь доступ к CDN и обнови страницу.</div>';
    });
  }

  function setBattleView(){}
  function setFighterCam(preset) {
    const v = fighter3d.viewer;
    if (!v) return;
    const p = preset;
    if (p === 'front') { v.st.yaw = 0; v.st.pitch = 0.15; v.st.dist = 5.2; v.st.targetY = 1.35; }
    else if (p === 'back') { v.st.yaw = Math.PI; v.st.pitch = 0.15; v.st.dist = 5.2; v.st.targetY = 1.35; }
    else if (p === 'left') { v.st.yaw = Math.PI/2; v.st.pitch = 0.15; v.st.dist = 5.2; v.st.targetY = 1.35; }
    else if (p === 'right') { v.st.yaw = -Math.PI/2; v.st.pitch = 0.15; v.st.dist = 5.2; v.st.targetY = 1.35; }
    else if (p === 'top') { v.st.yaw = 0; v.st.pitch = 1.05; v.st.dist = 5.6; v.st.targetY = 1.0; }
    else if (p === 'bottom') { v.st.yaw = 0.4; v.st.pitch = -0.18; v.st.dist = 5.4; v.st.targetY = 0.8; }
    v.applyCam();
  }

  function renderFighter() {
    const f = FIGHTERS.find((x) => x.id === (ui.fighterPreview && ui.fighterPreview.id)) || activeFighter();
    ui.fighterPreview = ui.fighterPreview || { id: f.id };
    ui.fighterPreview.id = f.id;
    const owned = state.ownedFighters.includes(f.id);
    const selected = state.fighterId === f.id;
    const list = FIGHTERS.map((x) => {
      const o = state.ownedFighters.includes(x.id);
      const sel = state.fighterId === x.id;
      return '<button class="fighter-pick ' + (x.id===f.id?'active':'') + ' ' + (o?'':'locked') + '" type="button" data-act="preview-fighter" data-id="' + x.id + '">' +
        '<span class="fighter-pick-icon" style="color:' + x.color + '">' + x.icon + '</span>' +
        '<span class="fighter-pick-name">' + esc(x.name) + '</span>' +
        '<span class="fighter-pick-tag">' + (sel?'В БОЮ':(o?(x.rarity||''):(x.price+'💰'))) + '</span></button>';
    }).join('');
    const canBuy = (state.coins || 0) >= f.price;
    const action = selected
      ? '<button class="btn" type="button" disabled>Уже выбран</button>'
      : owned
        ? '<button class="btn primary" type="button" data-act="select-fighter" data-id="' + f.id + '">Выбрать бойца</button>'
        : '<button class="btn primary" type="button" data-act="buy-fighter" data-id="' + f.id + '" ' + (canBuy ? '' : 'disabled') + '>' + (canBuy ? 'Купить за ' + f.price + ' 💰' : 'Нужно ' + f.price + ' 💰') + '</button>';
    const rarity = f.rarity || 'Common';
    $('#view-fighter').innerHTML = '<div class="page-head"><div><p class="kicker">АНГАР БОЙЦОВ</p><h2>Боец</h2><p>У каждого бойца свой настоящий комплект: броня, одежда, маска/шлем и оружие. Это не просто цвет — меняется весь скин и силуэт. Крути мышью и смотри со всех сторон.</p></div>' +
      '<div class="head-meta"><span class="chip amber">МОНЕТЫ ' + (state.coins || 0) + '</span><span class="chip cyan">' + esc(activeFighter().name) + '</span></div></div>' +
      '<section class="fighter-hangar"><div class="fighter-list">' + list + '</div>' +
      '<div class="fighter-stage"><div class="stage-top"><span class="chip">3D-СКИН</span><span class="chip cyan">' + esc(rarity) + '</span><span class="chip">' + esc(f.weapon || '') + '</span></div>' +
      '<div class="model-3d" id="fighterModel3d" aria-label="3D модель бойца"></div>' +
      '<div class="model-controls cam-controls">' +
        '<button class="btn small" type="button" data-act="cam-fighter" data-cam="front">Спереди</button>' +
        '<button class="btn small" type="button" data-act="cam-fighter" data-cam="back">Сзади</button>' +
        '<button class="btn small" type="button" data-act="cam-fighter" data-cam="left">Слева</button>' +
        '<button class="btn small" type="button" data-act="cam-fighter" data-cam="right">Справа</button>' +
        '<button class="btn small" type="button" data-act="cam-fighter" data-cam="top">Сверху</button>' +
        '<button class="btn small" type="button" data-act="cam-fighter" data-cam="bottom">Снизу</button>' +
      '</div><p class="muted-note">Мышь: вращение. Колесо: приблизить/отдалить.</p></div>' +
      '<div class="fighter-hero-body"><p class="kicker">ПРОФИЛЬ</p><h3 style="margin:6px 0 8px;font-size:34px;color:' + f.color + '">' + esc(f.name) + '</h3>' +
      '<p class="lead">Скин: <b>' + esc(f.skinName || f.modelName) + '</b> · ' + esc(rarity) + '</p>' +
      '<p class="lead">Комплект: ' + esc(f.modelName || 'Боец') + ' · Оружие: ' + esc(f.weapon || '—') + ' · Бонус: ' + esc(f.bonus.label) + '</p>' +
      '<div class="story-block ' + (f.align==='bad'?'bad':'good') + '"><b>' + (f.align==='bad'?(getLang()==='en'?'Dark path':'Путь тени'):(getLang()==='en'?'Hero path':'Путь героя')) + '</b><p>' + esc(f.story || f.storyGood || f.storyBad || '') + '</p></div>' +
      '<div class="hero-actions">' + action + '<button class="btn" type="button" data-view="shop">В магазин</button></div></div></section>';
    const mount = document.getElementById('fighterModel3d');
    mountFighter3D(mount, f);
  }
  function renderShop() {
    const boosts = SHOP_ITEMS.filter((i) => i.type === 'boost' || i.type === 'heal' || i.type === 'title');
    const energyCards = SHOP_ITEMS.filter((i) => i.type === 'energy').map((item) => {
      const full = state.energy >= state.maxEnergy && !state.adminInfinite;
      const can = (state.adminInfinite || (state.coins || 0) >= item.price) && !full;
      return '<article class="shop-card"><div class="shop-icon">' + item.icon + '</div><div class="shop-body"><h4>' + esc(item.name) + '</h4><p>' + esc(item.desc) + '</p><div class="shop-meta"><span class="chip amber">💰 ' + item.price + '</span></div></div>' +
        '<button class="btn ' + (can ? 'primary' : '') + '" type="button" data-act="buy-item" data-id="' + item.id + '" ' + (!can ? 'disabled' : '') + '>' + (full ? esc(t('shop_full')) : can ? esc(t('shop_buy')) : esc(t('shop_no_coins'))) + '</button></article>';
    }).join('');
    const cards = boosts.map((item) => {
      const can = state.adminInfinite || (state.coins || 0) >= item.price;
      const ownedTitle = item.type === 'title' && state.titles.includes(item.value);
      return '<article class="shop-card"><div class="shop-icon">' + item.icon + '</div><div class="shop-body"><h4>' + esc(item.name) + '</h4><p>' + esc(item.desc) + '</p><div class="shop-meta"><span class="chip amber">💰 ' + item.price + '</span>' + (ownedTitle ? '<span class="chip cyan">' + (getLang()==='en'?'OWNED':'ОТКРЫТО') + '</span>' : '') + '</div></div>' +
        '<button class="btn ' + (can && !ownedTitle ? 'primary' : '') + '" type="button" data-act="buy-item" data-id="' + item.id + '" ' + (!can || ownedTitle ? 'disabled' : '') + '>' + (ownedTitle ? (getLang()==='en'?'Owned':'Есть') : esc(t('shop_buy'))) + '</button></article>';
    }).join('');
    const fighterCards = FIGHTERS.map((f) => {
      const owned = state.ownedFighters.includes(f.id);
      const selected = state.fighterId === f.id;
      const can = (state.coins || 0) >= f.price;
      const rarity = f.rarity || 'Common';
      return '<article class="fighter-card ' + (selected ? 'selected' : '') + '"><div class="fighter-skin" style="background:' + f.skin + '"><span class="fighter-icon" style="color:' + f.color + '">' + f.icon + '</span><span class="fighter-badge">' + (selected ? 'ВЫБРАН' : owned ? 'ОТКРЫТ' : 'ЗАКРЫТ') + '</span><span class="fighter-rarity rarity-' + esc(rarity.toLowerCase()) + '">' + esc(rarity) + '</span></div>' +
        '<div class="fighter-body"><h4>' + esc(f.name) + '</h4><p class="fighter-skin-name">Скин: <b>' + esc(f.skinName || f.modelName) + '</b> · ' + esc(rarity) + '</p><p class="fighter-bonus">Комплект: ' + esc(f.modelName) + ' · Оружие: ' + esc(f.weapon||'—') + ' · Бонус: ' + esc(f.bonus.label) + '</p>' +
        '<p class="fighter-story ' + (f.align==='bad'?'bad':'good') + '"><b>' + (f.align==='bad'?(getLang()==='en'?'Dark path:':'Путь тени:'):(getLang()==='en'?'Hero path:':'Путь героя:')) + '</b> ' + esc(f.story || f.storyGood || f.storyBad || '') + '</p>' +
        '<div class="shop-meta"><span class="chip amber">' + (f.price === 0 ? 'БЕСПЛАТНО' : '💰 ' + f.price) + '</span><span class="chip">' + esc(f.weapon||'') + '</span></div></div>' +
        '<button class="btn ' + (selected ? '' : 'primary') + '" type="button" data-act="' + (owned ? 'select-fighter' : 'buy-fighter') + '" data-id="' + f.id + '" ' + (!owned && !can ? 'disabled' : '') + '>' + (selected ? esc(t('shop_selected')) : owned ? esc(t('shop_choose')) : (can ? esc(t('shop_buy')) : esc(t('shop_no_coins')))) + '</button></article>';
    }).join('');
    const eText = state.adminInfinite ? ('∞ / ' + state.maxEnergy) : (state.energy + ' / ' + state.maxEnergy);
    $('#view-shop').innerHTML = '<div class="page-head"><div><p class="kicker">' + esc(t('shop_kicker')) + '</p><h2>' + esc(t('shop_title')) + '</h2><p>' + esc(t('shop_desc')) + '</p></div>' +
      '<div class="head-meta"><span class="chip amber">' + esc(t('coins')) + ' ' + (state.coins || 0) + '</span><span class="chip cyan">' + esc(t('energy')) + ' ' + eText + '</span></div></div>' +
      '<div class="summary-strip"><div class="summary-card"><span>' + esc(t('coins')) + '</span><b>' + (state.coins || 0) + '</b></div><div class="summary-card"><span>' + esc(t('energy')) + '</span><b>' + eText + '</b></div><div class="summary-card"><span>X2 XP</span><b>' + (state.boosts.xp2 || 0) + '</b></div><div class="summary-card"><span>X2 ' + (getLang()==='en'?'STR':'СИЛА') + '</span><b>' + (state.boosts.str2 || 0) + '</b></div><div class="summary-card"><span>X2 ' + (getLang()==='en'?'CODE':'КОД') + '</span><b>' + (state.boosts.code2 || 0) + '</b></div></div>' +
      '<section class="panel"><div class="panel-head"><h3>' + esc(t('shop_energy')) + '</h3><span>' + (getLang()==='en'?'INSTANT':'МОМЕНТАЛЬНО') + '</span></div><div class="shop-grid">' + energyCards + '</div></section>' +
      '<section class="panel" style="margin-top:18px"><div class="panel-head"><h3>' + esc(t('shop_boosts')) + '</h3><span>' + (getLang()==='en'?'INSTANT':'МОМЕНТАЛЬНО') + '</span></div><div class="shop-grid">' + cards + '</div></section>' +
      '<section class="panel" style="margin-top:18px"><div class="panel-head"><h3>' + esc(t('shop_fighters')) + '</h3><span>' + state.ownedFighters.length + ' / ' + FIGHTERS.length + '</span></div><div class="fighter-grid">' + fighterCards + '</div></section>';
  }


  function handleAction(action, element) {
    if (action === 'account') openAccount();
    if (action === 'account-register') submitAuth('register');
    if (action === 'account-login') submitAuth('login');
    if (action === 'account-logout') logoutAccount();
    if (action === 'profile-save') saveProfile();
    if (action === 'profile-avatar-clear') {
      ui.profileAvatarDraft = null;
      ui.profileAvatarRemove = true;
      const preview = $('.profile-avatar-preview');
      if (preview) {
        preview.classList.add('empty-avatar');
        preview.textContent = (auth.username || 'О').charAt(0).toUpperCase();
        preview.removeAttribute('src');
      }
      showToast('Фото будет удалено после сохранения', 'good');
    }
    if (action === 'admin-grant-user') adminGrant(element.dataset.username || '');
    if (action === 'admin-revoke-user') adminRevoke(element.dataset.username || '');
    if (action === 'social') switchView('social');
    if (action === 'social-select') {
      ui.socialFriend = element.dataset.friend || '';
      renderView('social');
      window.requestAnimationFrame(() => {
        const input = document.querySelector('[data-form="social-message"] input[name="message"]');
        if (input) input.focus({ preventScroll: true });
      });
    }
    if (action === 'social-flame') {
      const friend = element.dataset.friend || ui.socialFriend;
      socialFlame(friend);
    }
    if (action === 'social-request-accept' || action === 'social-request-decline') {
      const from = element.dataset.from || '';
      const accept = action === 'social-request-accept';
      apiRequest('/api/social/request/' + (accept ? 'accept' : 'decline'), { method:'POST', body:JSON.stringify({ from }) }).then(async () => {
        if (accept) ui.socialFriend = from;
        await syncSocial(true);
        showToast(accept ? 'Друзья: ' + from : 'Заявка отклонена', accept ? 'good' : 'bad');
      }).catch((error) => { if (!error.sessionExpired) showToast(error.message, 'bad'); });
    }
    if (action === 'social-copy-codes') {
      const text = 'Код друга: ' + (social.friendCode || '—');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => showToast('Коды скопированы', 'good')).catch(() => showToast(text));
      else showToast(text);
    }
    if (action === 'boss-page') {
      ui.bossPage = Math.max(0, Number(element.dataset.page || 0));
      renderView('boss');
    }
    if (action === 'settings') openSettings();
    if (action === 'close-modal') closeModal();
    if (action === 'start-system') startSystem();
    if (action === 'save-settings') saveSettings();
    if (action === 'apply-promo') applyPromoCode();
    if (action === 'export-save') exportSave();
    if (action === 'reset-save') resetSave();
    if (action === 'flame-claim') claimFlame();
    if (action === 'add-attr') addAttr(element.dataset.attr);
    if (action === 'train-cat') {
      ui.trainCat = element.dataset.cat || 'all';
      renderView('train');
    }
    if (action === 'start-exercise') openExercise(element.dataset.id);
    if (action === 'ex-demo-toggle') {
      exDemo.playing = !exDemo.playing;
      element.textContent = exDemo.playing ? 'Пауза' : 'Смотреть';
    }
    if (action === 'ex-demo-speed') {
      exDemo.speed = exDemo.speed === 1 ? 0.5 : 1;
      element.textContent = exDemo.speed === 1 ? 'Медленно 0.5×' : 'Обычно 1×';
    }
    if (action === 'ex-demo-mode') {
      state.settings.exerciseView = demoMode() === '3d' ? '2d' : '3d';
      saveState();
      applyUiSettings();
      if (ui.workout) renderExerciseModal();
    }
    if (action === 'ex-camera') openCameraCheck();
    if (action === 'ex-manual') {
      if (!ui.workout) return;
      ui.workout.manual = true;
      renderExerciseModal();
    }
    if (action === 'ex-count') {
      if (!ui.workout) return;
      const exercise = EXERCISES.find((item) => item.id === ui.workout.id);
      if (exercise && cameraSupported(exercise.id) && !ui.workout.manual) return;
      ui.workout.count = Math.max(0, ui.workout.count + Number(element.dataset.delta || 0));
      const input = $('#repCount');
      if (input) input.value = ui.workout.count;
    }
    if (action === 'ex-timer') {
      const exercise = ui.workout && EXERCISES.find((item) => item.id === ui.workout.id);
      if (exercise && cameraSupported(exercise.id) && !ui.workout.manual) return;
      toggleExerciseTimer();
    }
    if (action === 'ex-timer-reset') {
      if (!ui.workout) return;
      const exercise = EXERCISES.find((item) => item.id === ui.workout.id);
      if (exercise && cameraSupported(exercise.id) && !ui.workout.manual) return;
      clearInterval(ui.workout.timerId);
      ui.workout.elapsed = 0;
      ui.workout.running = false;
      ui.workout.timerId = 0;
      const display = $('#timerText');
      if (display) display.textContent = '0:00';
      const button = document.querySelector('[data-act="ex-timer"]');
      if (button) button.textContent = 'Старт';
    }
    if (action === 'ex-claim') claimExercise();
    if (action === 'open-challenge') openChallenge(element.dataset.id);
    if (action === 'run-challenge') runChallenge();
    if (action === 'challenge-solution') challengeSolution();
    if (action === 'code-lang') {
      ensureCode();
      if (CODE_LANGUAGES[element.dataset.lang]) {
        state.code.selectedLang = element.dataset.lang;
        state.code.page = 0;
        saveState();
        renderView('learn');
      }
    }
    if (action === 'code-page-size') {
      ensureCode();
      const size = Number(element.dataset.size) || CODE_PAGE_SIZE;
      state.code.pageSize = size === TASKS_PER_LANGUAGE ? TASKS_PER_LANGUAGE : CODE_PAGE_SIZE;
      state.code.page = 0;
      saveState();
      renderView('learn');
    }
    if (action === 'code-tier') {
      ensureCode();
      state.code.tier = TIER_INFO.some((tier) => tier.key === element.dataset.tier) ? element.dataset.tier : 'all';
      state.code.page = 0;
      saveState();
      renderView('learn');
    }
    if (action === 'code-page') {
      ensureCode();
      state.code.page = Math.max(0, Math.floor(Number(element.dataset.page) || 0));
      saveState();
      renderView('learn');
    }
    if (action === 'learn-tab') {
      ui.learnTab = element.dataset.tab === 'lang' ? 'lang' : 'code';
      ui.langReveal = false;
      renderView('learn');
    }
    if (action === 'deck-select') {
      ui.deck = DECKS[element.dataset.deck] ? element.dataset.deck : 'en';
      if (state.learn) state.learn.lang = ui.deck;
      ui.langReveal = false;
      saveState();
      renderView('learn');
    }
    if (action === 'lang-level') {
      const lvl = element.dataset.level;
      if (state.learn && LEVEL_LABELS[lvl]) { state.learn.level = lvl; ui.langReveal = false; saveState(); renderView('learn'); }
    }
    if (action === 'buy-item') buyItem(element.dataset.id);
    if (action === 'buy-fighter') buyFighter(element.dataset.id);
    if (action === 'select-fighter') selectFighter(element.dataset.id);
    if (action === 'preview-fighter') {
      const id = element.dataset.id;
      if (FIGHTERS.some((f) => f.id === id)) {
        ui.fighterPreview = ui.fighterPreview || { id };
        ui.fighterPreview.id = id;
        renderFighter();
      }
    }
    if (action === 'cam-fighter') {
      setFighterCam(element.dataset.cam || 'front');
    }
    if (action === 'replay-boss') {
      const bossId = ui.battle && ui.battle.bossId;
      disposeBattle3D();
      ui.battle = null;
      if (bossId) startBoss(bossId);
    }
    if (action === 'reveal-word') {
      ui.langReveal = !ui.langReveal;
      renderView('learn');
    }
    if (action === 'know-word') learnWord(element.dataset.deck, element.dataset.word);
    if (action === 'word-page') { ui.wordPage = Number(element.dataset.page); renderView('learn'); }
    if (action === 'story-reveal') { ui.storyReveal = !ui.storyReveal; renderView('learn'); }
    if (action === 'story-quiz') startQuiz(true);
    if (action === 'quiz-start') startQuiz();
    if (action === 'quiz-answer') answerQuiz(Number(element.dataset.index));
    if (action === 'quiz-reveal') revealQuiz();
    if (action === 'quiz-next') nextQuiz();
    if (action === 'start-boss') startBoss(element.dataset.id);
    // legacy battle actions removed (now realtime shooter)
    if (action === 'raid-create') createRaidGroup();
    if (action === 'raid-leave') leaveRaidGroup();
    if (action === 'raid-copy') {
      const code = element.dataset.code || (social.raid && social.raid.code) || '';
      if (!code) return;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(() => showToast('Код скопирован: ' + code, 'good')).catch(() => showToast('Код группы: ' + code, 'good'));
      else showToast('Код группы: ' + code, 'good');
    }
    if (action === 'raid-strike') {
      if (auth.username && auth.session && social.raid) groupRaidStrike();
      else strikeRaid();
    }
    if (action === 'raid-claim') {
      if (auth.username && auth.session && social.raid) groupRaidClaim();
      else claimRaid();
    }
    if (action === 'toggle-habit') toggleHabit(element.dataset.id);
    if (action === 'delete-habit') deleteHabit(element.dataset.id);
    if (action === 'claim-pass') claimPassTier(Number(element.dataset.tier));
    if (action === 'set-title') setTitle(element.dataset.title);
  }

  function bindEvents() {
    document.addEventListener('click', (event) => {
      const viewButton = event.target.closest('[data-view]');
      if (viewButton) {
        event.preventDefault();
        switchView(viewButton.dataset.view);
        return;
      }
      const actionButton = event.target.closest('[data-act]');
      if (!actionButton) return;
      handleAction(actionButton.dataset.act, actionButton);
    });

    document.addEventListener('submit', (event) => {
      const form = event.target.closest('[data-form]');
      if (!form) return;
      const kind = form.dataset.form;
      if (kind === 'add-habit') {
        event.preventDefault();
        const input = form.querySelector('input[name="habit"]');
        addHabit(input ? input.value : '');
      }
      if (kind === 'social-add') {
        event.preventDefault();
        const input = form.querySelector('input[name="friendCode"]');
        const raw = input ? input.value.trim().toUpperCase() : '';
        const code = raw === ADMIN_CODE ? raw : raw.replace(/[^A-Z0-9]/g, '');
        const nameInput = form.querySelector('input[name="friend"]');
        const friendName = nameInput ? nameInput.value.trim() : '';
        if (!code) { showToast('Введи код друга', 'bad'); return; }
        if (input) input.value = '';
        if (nameInput) nameInput.value = '';
        socialAddContact(code, friendName);
      }
      if (kind === 'social-message') {
        event.preventDefault();
        const input = form.querySelector('input[name="message"]');
        const activeFriend = ui.socialFriend || (document.querySelector('.social-user.active') && document.querySelector('.social-user.active').dataset.friend) || '';
        socialMessage(activeFriend, input ? input.value : '');
        if (input) input.focus({ preventScroll: true });
      }
      if (kind === 'admin-grant') {
        event.preventDefault();
        const input = form.querySelector('input[name="username"]');
        const target = input ? input.value : '';
        if (input) input.value = '';
        adminGrant(target);
      }
      if (kind === 'raid-join') {
        event.preventDefault();
        const input = form.querySelector('input[name="code"]');
        const code = input ? input.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
        if (!code) { showToast('Введи код группы', 'bad'); return; }
        if (input) input.value = '';
        joinRaidGroup(code);
      }
    });

    document.addEventListener('change', (event) => {
      const avatarInput = event.target.closest('#profileAvatar');
      if (avatarInput && avatarInput.files && avatarInput.files[0]) {
        const file = avatarInput.files[0];
        ui.profileAvatarRemove = false;
        readProfileImage(file).then((dataUrl) => {
          ui.profileAvatarDraft = file;
          const preview = $('.profile-avatar-preview');
          if (preview) {
            preview.classList.remove('empty-avatar');
            preview.src = dataUrl;
          }
        }).catch((error) => showToast(error.message, 'bad'));
        return;
      }
      const input = event.target.closest('[data-import="save"]');
      if (!input || !input.files || !input.files[0]) return;
      importSave(input.files[0]);
    });

    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((type) => {
      document.addEventListener(type, markActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) markActivity();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        const msgInput = event.target.closest('[data-form="social-message"] input[name="message"]');
        if (msgInput) {
          event.preventDefault();
          const form = msgInput.closest('form');
          if (form) {
            if (typeof form.requestSubmit === 'function') form.requestSubmit();
            else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          }
          return;
        }
      }
      if (event.key !== 'Escape') return;
      if (ui.camera) {
        stopCameraCheck();
        return;
      }
      const root = $('#modalRoot');
      if (root && !root.classList.contains('hidden')) closeModal();
    });
    window.addEventListener('pagehide', () => {
      if (ui.camera) stopCameraCheck(null, true);
    });
  }

  function init() {
    ensureLangData();
    if (auth.username && auth.session) {
      validateSession().then((valid) => {
        if (valid) syncSocial();
      });
    }
    window.setInterval(() => {
      if (!auth.username || !auth.session) return;
      if (ui.view === 'social' || ui.view === 'raid') syncSocial(true);
    }, 4000);
    window.setInterval(tickActiveTime, 1000);
    ensureFlame();
    state.level = clamp(Math.floor(Number(state.level) || 1), 1, MAX_LEVEL);
    if (state.level >= MAX_LEVEL) state.xp = 0;
    ensureDaily();
    ensureRaid();
    ensureCode();
    applyUiSettings();
    checkAchievements();
    applyI18n();
    bindEvents();
    const hash = (window.location.hash || '').replace('#', '');
    const allowed = ['hub', 'train', 'learn', 'boss', 'raid', 'habits', 'shop', 'fighter', 'pass', 'social'];
    ui.view = allowed.includes(hash) ? hash : 'hub';
    switchView(ui.view);
    if (!state.onboarded) window.setTimeout(openOnboarding, 350);
  }

  function applyI18n() {
    applyLang();
    const nav = {
      hub:'nav_hub', fighter:'nav_fighter', train:'nav_physical', learn:'nav_study', raid:'nav_raid', boss:'nav_bosses', profile:'nav_profile', shop:'nav_shop'
    };
    Object.keys(nav).forEach(k => {
      const b = document.querySelector('.main-nav [data-view="'+k+'"] span, nav [data-view="'+k+'"] span');
      if (b) b.textContent = t(nav[k]);
    });
    const brand = document.querySelector('.brand-text small');
    if (brand) brand.textContent = getLang()==='en' ? 'real progress protocol' : 'протокол реального прогресса';
  }

  init();

})();
