(() => {
  'use strict';

  const SAVE_KEY = 'sistema_rosta_save_v1';
  const PASS_STEP = 160;
  const MAX_LEVEL = 100;
  const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MP_POSE = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  const CAMERA_UPLOAD_URL = 'https://echo-glubin-api.onrender.com/api/telegram-video';
  const CAMERA_RECORD_PART_BYTES = 40 * 1024 * 1024;
  const CAMERA_RECORD_BPS = 500000;
  const CAMERA_MODES = {
    pushups: { kind: 'elbow', label: 'ЛОКТИ', down: 92, up: 155, minTravel: 38, minPhase: 220, cooldown: 800, body: true, bodyMin: 155, hint: 'Встань боком к камере. В кадре должны быть плечо, локоть, кисть и стопы.' },
    squats: { kind: 'knee', label: 'КОЛЕНИ', down: 100, up: 162, minTravel: 40, minPhase: 260, cooldown: 900, hint: 'Встань строго боком. Камера должна видеть бедро, колено и стопу.' },
    lunges: { kind: 'knee', label: 'КОЛЕНИ', down: 98, up: 162, minTravel: 38, minPhase: 260, cooldown: 900, bent: true, hint: 'Встань строго боком. Делай глубокий выпад, передняя нога должна быть видна.' },
    pullups: { kind: 'elbow', label: 'ЛОКТИ', down: 95, up: 160, minTravel: 45, minPhase: 280, cooldown: 900, hint: 'Встань боком к камере. В кадре должны быть плечо, локоть и кисть.' },
    burpees: { kind: 'burpee', minPhase: 350, cooldown: 1200, hint: 'Встань боком или лицом. Нужно видеть плечи, таз и стопы целиком.' },
    jumpingjacks: { kind: 'jacks', minPhase: 180, cooldown: 500, hint: 'Встань лицом к камере. Нужно видеть кисти, плечи, таз и стопы.' },
    plank: { kind: 'plank', bodyMin: 160, holdSettle: 700, hint: 'Встань боком. Держи прямую линию плечо-таз-стопа.' },
    wallsit: { kind: 'wallsit', kneeMin: 75, kneeMax: 110, holdSettle: 700, hint: 'Встань боком. Камера должна видеть плечо, таз, колено и стопу.' }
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
    en: { code:'EN', name:'English', words:[
      {l:'beginner',word:'hello',translation:'привет',example:'Hello, I am ready.'},
      {l:'beginner',word:'friend',translation:'друг',example:'My friend helps me.'},
      {l:'beginner',word:'water',translation:'вода',example:'Drink water every day.'},
      {l:'beginner',word:'food',translation:'еда',example:'Healthy food gives energy.'},
      {l:'intermediate',word:'growth',translation:'рост',example:'Small steps create real growth.'},
      {l:'intermediate',word:'habit',translation:'привычка',example:'A habit is stronger than motivation.'},
      {l:'intermediate',word:'focus',translation:'концентрация',example:'Focus on the next small action.'},
      {l:'intermediate',word:'courage',translation:'смелость',example:'Courage is action despite fear.'},
      {l:'advanced',word:'resilience',translation:'устойчивость',example:'Resilience turns failure into fuel.'},
      {l:'advanced',word:'consistency',translation:'последовательность',example:'Consistency beats intensity over time.'},
      {l:'advanced',word:'accountability',translation:'ответственность',example:'Accountability makes goals real.'},
      {l:'advanced',word:'deliberate',translation:'осознанный',example:'Deliberate practice builds mastery.'}
    ]},
    es: { code:'ES', name:'Español', words:[
      {l:'beginner',word:'hola',translation:'привет',example:'Hola, ¿cómo estás?'},
      {l:'beginner',word:'amigo',translation:'друг',example:'Mi amigo me ayuda.'},
      {l:'beginner',word:'agua',translation:'вода',example:'Bebo agua cada día.'},
      {l:'beginner',word:'comida',translation:'еда',example:'La comida sana da energía.'},
      {l:'intermediate',word:'crecimiento',translation:'рост',example:'El crecimiento requiere paciencia.'},
      {l:'intermediate',word:'hábito',translation:'привычка',example:'Un hábito pequeño cambia el día.'},
      {l:'intermediate',word:'fuerza',translation:'сила',example:'La fuerza se construye cada día.'},
      {l:'intermediate',word:'enfoque',translation:'концентрация',example:'El enfoque vence la distracción.'},
      {l:'advanced',word:'resiliencia',translation:'устойчивость',example:'La resiliencia convierte el dolor en fuerza.'},
      {l:'advanced',word:'constancia',translation:'постоянство',example:'La constancia supera al talento.'},
      {l:'advanced',word:'responsabilidad',translation:'ответственность',example:'La responsabilidad crea libertad.'},
      {l:'advanced',word:'disciplina',translation:'дисциплина',example:'La disciplina crea resultados.'}
    ]},
    de: { code:'DE', name:'Deutsch', words:[
      {l:'beginner',word:'hallo',translation:'привет',example:'Hallo, ich bin bereit.'},
      {l:'beginner',word:'Freund',translation:'друг',example:'Mein Freund hilft mir.'},
      {l:'beginner',word:'Wasser',translation:'вода',example:'Ich trinke jeden Tag Wasser.'},
      {l:'beginner',word:'Essen',translation:'еда',example:'Gutes Essen gibt Energie.'},
      {l:'intermediate',word:'Wachstum',translation:'рост',example:'Wachstum braucht Zeit.'},
      {l:'intermediate',word:'Gewohnheit',translation:'привычка',example:'Eine Gewohnheit formt den Tag.'},
      {l:'intermediate',word:'Kraft',translation:'сила',example:'Kraft kommt durch Übung.'},
      {l:'intermediate',word:'Fokus',translation:'фокус',example:'Fokus bringt Ergebnisse.'},
      {l:'advanced',word:'Belastbarkeit',translation:'устойчивость',example:'Belastbarkeit wächst durch Herausforderungen.'},
      {l:'advanced',word:'Beständigkeit',translation:'постоянство',example:'Beständigkeit schlägt Talent.'},
      {l:'advanced',word:'Verantwortung',translation:'ответственность',example:'Verantwortung schafft Freiheit.'},
      {l:'advanced',word:'Entschlossenheit',translation:'решимость',example:'Entschlossenheit führt zum Ziel.'}
    ]},
    fr: { code:'FR', name:'Français', words:[
      {l:'beginner',word:'bonjour',translation:'привет',example:'Bonjour, je suis prêt.'},
      {l:'beginner',word:'ami',translation:'друг',example:'Mon ami m’aide.'},
      {l:'beginner',word:'eau',translation:'вода',example:'Je bois de l’eau chaque jour.'},
      {l:'beginner',word:'nourriture',translation:'еда',example:'La bonne nourriture donne de l’énergie.'},
      {l:'intermediate',word:'croissance',translation:'рост',example:'La croissance demande du temps.'},
      {l:'intermediate',word:'habitude',translation:'привычка',example:'Une habitude change la vie.'},
      {l:'intermediate',word:'force',translation:'сила',example:'La force vient avec la pratique.'},
      {l:'intermediate',word:'courage',translation:'смелость',example:'Le courage commence maintenant.'},
      {l:'advanced',word:'résilience',translation:'устойчивость',example:'La résilience transforme l’échec en force.'},
      {l:'advanced',word:'constance',translation:'постоянство',example:'La constance bat le talent.'},
      {l:'advanced',word:'responsabilité',translation:'ответственность',example:'La responsabilité crée la liberté.'},
      {l:'advanced',word:'détermination',translation:'решимость',example:'La détermination ouvre la voie.'}
    ]},
    ja: { code:'JA', name:'日本語', words:[
      {l:'beginner',word:'こんにちは',translation:'привет',example:'こんにちは、元気ですか。'},
      {l:'beginner',word:'友達',translation:'друг',example:'友達が助けてくれる。'},
      {l:'beginner',word:'水',translation:'вода',example:'毎日水を飲む。'},
      {l:'beginner',word:'食べ物',translation:'еда',example:'良い食べ物は力になる。'},
      {l:'intermediate',word:'成長',translation:'рост',example:'成長には時間が必要です。'},
      {l:'intermediate',word:'習慣',translation:'привычка',example:'小さな習慣が力になる。'},
      {l:'intermediate',word:'集中',translation:'фокус',example:'集中すると結果が出る。'},
      {l:'intermediate',word:'勇気',translation:'смелость',example:'勇気は一歩から始まる。'},
      {l:'advanced',word:'回復力',translation:'устойчивость',example:'回復力は困難から生まれる。'},
      {l:'advanced',word:'継続',translation:'постоянство',example:'継続は才能に勝つ。'},
      {l:'advanced',word:'責任',translation:'ответственность',example:'責任は自由を作る。'},
      {l:'advanced',word:'決意',translation:'решимость',example:'決意が道を開く。'}
    ]},
    ko: { code:'KO', name:'한국어', words:[
      {l:'beginner',word:'안녕',translation:'привет',example:'안녕, 잘 지내?'},
      {l:'beginner',word:'친구',translation:'друг',example:'친구가 나를 도와준다.'},
      {l:'beginner',word:'물',translation:'вода',example:'매일 물을 마신다.'},
      {l:'beginner',word:'음식',translation:'еда',example:'좋은 음식은 힘이 된다.'},
      {l:'intermediate',word:'성장',translation:'рост',example:'성장은 시간이 필요하다.'},
      {l:'intermediate',word:'습관',translation:'привычка',example:'작은 습관이 큰 변화를 만든다.'},
      {l:'intermediate',word:'집중',translation:'фокус',example:'집중하면 실력이 는다.'},
      {l:'intermediate',word:'용기',translation:'смелость',example:'용기는 한 걸음에서 시작된다.'},
      {l:'advanced',word:'회복력',translation:'устойчивость',example:'회복력은 어려움에서 자란다.'},
      {l:'advanced',word:'꾸준함',translation:'постоянство',example:'꾸준함은 재능을 이긴다.'},
      {l:'advanced',word:'책임',translation:'ответственность',example:'책임은 자유를 만든다.'},
      {l:'advanced',word:'결의',translation:'решимость',example:'결의가 길을 연다.'}
    ]},
    pt: { code:'PT', name:'Português', words:[
      {l:'beginner',word:'olá',translation:'привет',example:'Olá, tudo bem?'},
      {l:'beginner',word:'amigo',translation:'друг',example:'Meu amigo me ajuda.'},
      {l:'beginner',word:'água',translation:'вода',example:'Eu bebo água todos os dias.'},
      {l:'intermediate',word:'crescimento',translation:'рост',example:'O crescimento exige paciência.'},
      {l:'intermediate',word:'hábito',translation:'привычка',example:'Um hábito pequeno muda o dia.'},
      {l:'advanced',word:'resiliência',translation:'устойчивость',example:'A resiliência transforma dor em força.'}
    ]},
    tr: { code:'TR', name:'Türkçe', words:[
      {l:'beginner',word:'merhaba',translation:'привет',example:'Merhaba, nasılsın?'},
      {l:'beginner',word:'arkadaş',translation:'друг',example:'Arkadaşım bana yardım eder.'},
      {l:'beginner',word:'su',translation:'вода',example:'Her gün su içerim.'},
      {l:'intermediate',word:'gelişim',translation:'рост',example:'Gelişim sabır ister.'},
      {l:'intermediate',word:'alışkanlık',translation:'привычка',example:'Küçük bir alışkanlık günü değiştirir.'},
      {l:'advanced',word:'dayanıklılık',translation:'устойчивость',example:'Dayanıklılık zorluklardan doğar.'}
    ]}
  };


  const FIGHTERS = [
    { id:'ronin', name:'Кай Ронин', icon:'⚔', color:'#58f5cf', modelUrl:'https://threejs.org/examples/models/gltf/Soldier.glb', modelName:'Штурмовик', bodyColor:'#e0c2a0', skinColor:'#2a5a52', skin2Color:'#162826', price:0, bonus:{label:'Баланс', xp:1, str:1, code:1}, align:'good',
      story:'Бывший курьер, который защищает район и помогает людям выбраться из хаоса.',
      storyGood:'Бывший курьер, который защищает район и помогает людям выбраться из хаоса.',
      storyBad:'', skin:'linear-gradient(145deg,#112c2a,#0a1518 55%,#163f3b)' },
    { id:'nova', name:'Нова Лис', icon:'✦', color:'#a78bfa', modelUrl:'https://threejs.org/examples/models/gltf/Michelle.glb', modelName:'Разведчица', bodyColor:'#e8c8b0', skinColor:'#4a3a78', skin2Color:'#1a1430', price:350, bonus:{label:'Разум/языки', xp:1.1, lang:1.2}, align:'good',
      story:'Самоучка-лингвистка, которая взламывает ложь и открывает знания для людей.',
      storyGood:'Самоучка-лингвистка, которая взламывает ложь и открывает знания для людей.',
      storyBad:'', skin:'linear-gradient(145deg,#26163f,#120d22 55%,#4b2d72)' },
    { id:'brick', name:'Брик Шторм', icon:'⬣', color:'#ff8a6b', modelUrl:'https://threejs.org/examples/models/gltf/RobotExpressive/RobotExpressive.glb', modelName:'Тяжёлый робот', bodyColor:'#cfa07a', skinColor:'#6a4a2a', skin2Color:'#2a1d14', price:350, bonus:{label:'Сила', xp:1, str:1.25}, align:'bad', tintStrength:0.45, emissiveStrength:0.12, modelScale:1.05,
      story:'Бывший спасатель, ожесточённый предательством. Теперь он идёт напролом ради силы и выживания.',
      storyGood:'',
      storyBad:'Бывший спасатель, ожесточённый предательством. Теперь он идёт напролом ради силы и выживания.',
      skin:'linear-gradient(145deg,#3a1c16,#180d0c 55%,#7a3326)' },
    { id:'glitch', name:'Глитч', icon:'⌁', color:'#6ee7ff', modelUrl:'https://threejs.org/examples/models/gltf/Xbot.glb', modelName:'Сетевой оперативник', bodyColor:'#d8b8c8', skinColor:'#2a5672', skin2Color:'#0f1f2e', price:500, bonus:{label:'Код', xp:1.05, code:1.3}, align:'good',
      story:'Создатель свободных инструментов. Сражается за город и за доступ к знаниям.',
      storyGood:'Создатель свободных инструментов. Сражается за город и за доступ к знаниям.',
      storyBad:'', skin:'linear-gradient(145deg,#10283a,#08131d 55%,#1f5674)' },
    { id:'mira', name:'Мира Сейв', icon:'✚', color:'#7dffb2', modelUrl:'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/master/2.0/CesiumMan/glTF-Binary/CesiumMan.glb', modelName:'Медскафандр', bodyColor:'#e6ccb8', skinColor:'#2f6a56', skin2Color:'#16241a', price:450, bonus:{label:'Выносливость', xp:1, end:1.25}, align:'good',
      story:'Медик-волонтёр, которая держит людей в строю и защищает слабых.',
      storyGood:'Медик-волонтёр, которая держит людей в строю и защищает слабых.',
      storyBad:'', skin:'linear-gradient(145deg,#12322a,#091614 55%,#1f6a58)' },
    { id:'shade', name:'Шейд', icon:'◈', color:'#c084fc', modelUrl:'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/master/2.0/RiggedFigure/glTF-Binary/RiggedFigure.glb', modelName:'Теневой призрак', bodyColor:'#d6c0aa', skinColor:'#5a3a72', skin2Color:'#1a1430', price:700, bonus:{label:'Дисциплина/XP', xp:1.2, dis:1.15}, align:'bad', tintStrength:0.9, emissiveStrength:0.55, modelScale:1.2,
      story:'Наёмник из подполья, который привык брать своё силой и не доверяет правилам.',
      storyGood:'',
      storyBad:'Наёмник из подполья, который привык брать своё силой и не доверяет правилам.',
      skin:'linear-gradient(145deg,#34142c,#170a16 55%,#6d2457)' }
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

  const MAX_BOSSES = 60;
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
    for (let n = 0; n < generated; n += 1) {
      const index = list.length;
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
        level: Math.min(MAX_LEVEL, 18 + Math.round(n * (82 / (generated - 1)))),
        hp: 470 + n * 37,
        atk: 32 + Math.round(n * 0.59),
        xp: 760 + n * 112,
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
    { name: 'Разлом Пепла', sym: '◉' },
    { name: 'Хор Пустоты', sym: '◎' },
    { name: 'Клык Бури', sym: '⌁' },
    { name: 'Тень Меридиана', sym: '◈' }
  ];

  const RAID_ALLIES = [
    { name: 'Нора', role: 'щит отряда', min: 11, max: 20 },
    { name: 'Кай', role: 'тактик', min: 14, max: 24 },
    { name: 'Лира', role: 'стрелок', min: 12, max: 22 }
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
    if (level <= 20) return 90 + (level - 1) * 30;
    const t = level - 20;
    return Math.round(690 + 40 * t + 2 * t * t);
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
      workouts: 0
    };
  }

  function defaultHabits() {
    return DEFAULT_HABITS.map((habit) => ({ ...habit, days: [] }));
  }

  function defaultRaid() {
    const boss = RAID_BOSSES[hashStr(weekKey()) % RAID_BOSSES.length];
    return {
      week: weekKey(),
      bossName: boss.name,
      bossSym: boss.sym,
      bossHp: 920 + 220,
      maxHp: 920 + 220,
      strikesUsed: 0,
      lastDay: todayKey(),
      damage: 0,
      claimed: false
    };
  }

  const PROMO_CODES = {
    'START-ENERGY': { type:'energy', amount:5, label:' +5 энергии' },
    'COIN-BOOST': { type:'coins', amount:500, label:' +500 монет' },
    'XP-PACK': { type:'boost', key:'xp2', amount:5, label:' x2 XP (5 использований)' },
    'ADMIN-GLUBIN-999': { type:'admin', label:' режим администратора: бесконечная энергия и ресурсы' }
  };

  const I18N = {
    ru: {
      nav_hub:'ЯДРО', nav_fighter:'БОЕЦ', nav_physical:'ТРЕНИРОВКИ', nav_code:'КОДЕКС', nav_study:'ЯЗЫКИ', nav_raid:'РЕЙД', nav_bosses:'СТРАЖИ', nav_profile:'ПРОФИЛЬ', nav_shop:'МАГАЗИН',
      settings_title:'Настройки системы', settings_lead:'Имя, язык, промокод, резервная копия и сброс локального прогресса.',
      settings_name:'Имя оператора', settings_lang:'Язык / Language', save_name:'Сохранить', export_save:'Экспорт', import_save:'Импорт прогресса',
      danger_zone:'Опасная зона', reset_progress:'Сбросить прогресс', promo_title:'Промокод', promo_placeholder:'Введите промокод', promo_apply:'Активировать',
      promo_ok:'Промокод активирован', promo_bad:'Промокод не найден', promo_used:'Промокод уже использован', promo_empty:'Введите промокод',
      shop_title:'Магазин', shop_kicker:'ТОРГОВЫЙ УЗЕЛ', shop_desc:'Покупай энергию, бусты и бойцов за монеты. Монеты даёт любой полезный прогресс: задачи, слова, тренировки, привычки.',
      shop_energy:'Энергия', shop_boosts:'Бусты и предметы', shop_fighters:'Бойцы / скины', shop_buy:'Купить', shop_no_coins:'Мало монет', shop_full:'Полно', shop_selected:'Выбран', shop_choose:'Выбрать', shop_open:'ОТКРЫТ',
      energy_full:'Энергия уже полная', not_enough_coins:'Не хватает монет', energy:'ЭНЕРГИЯ', coins:'МОНЕТЫ', level:'УРОВЕНЬ', xp:'ОПЫТ',
      infinite:'БЕСКОНЕЧНО', admin_mode:'РЕЖИМ АДМИНА'
    },
    en: {
      nav_hub:'HUB', nav_fighter:'FIGHTER', nav_physical:'TRAINING', nav_code:'CODEX', nav_study:'LANGUAGES', nav_raid:'RAID', nav_bosses:'GUARDIANS', nav_profile:'PROFILE', nav_shop:'SHOP',
      settings_title:'System Settings', settings_lead:'Name, language, promo code, backup and local progress reset.',
      settings_name:'Operator name', settings_lang:'Language', save_name:'Save', export_save:'Export', import_save:'Import progress',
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
      raid: defaultRaid(),
      achievements: [],
      passClaimed: [],
      log: [],
      settings: { lang: 'ru' },
      usedPromos: [],
      adminInfinite: false
    };
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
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
    quiz: null,
    battle: null,
    workout: null,
    camera: null,
    shopTab: 'boosts',
    fighterPreview: { id: state.fighterId || 'ronin', rotY: -28, rotX: -10, dragging: false, px: 0, py: 0 },
    battleView: 'third'
  };
  let toastTimer = 0;
  let checkingAchievements = false;

  function saveState() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (error) {
      showToast('Не удалось сохранить прогресс в браузере', 'bad');
    }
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
    if (state.raid.week !== week || !state.raid.maxHp) {
      const boss = RAID_BOSSES[hashStr(week) % RAID_BOSSES.length];
      state.raid = {
        week,
        bossName: boss.name,
        bossSym: boss.sym,
        bossHp: 920 + state.level * 220,
        maxHp: 920 + state.level * 220,
        strikesUsed: 0,
        lastDay: todayKey(),
        damage: 0,
        claimed: false
      };
    }
    if (state.raid.lastDay !== todayKey()) {
      state.raid.strikesUsed = 0;
      state.raid.lastDay = todayKey();
    }
    state.raid.bossHp = clamp(state.raid.bossHp, 0, state.raid.maxHp);
  }

  function gainXp(amount, reason, options = {}) {
    if (!amount || amount < 0) return;
    let finalAmount = Math.max(1, Math.round(amount));
    const fighter = activeFighter();
    if (fighter && fighter.bonus && fighter.bonus.xp) finalAmount = Math.max(1, Math.round(finalAmount * fighter.bonus.xp));
    if (!options.noBoost && state.boosts && state.boosts.xp2 > 0) {
      finalAmount *= 2;
      state.boosts.xp2 -= 1;
      addLog('Буст x2 XP сработал. Осталось: ' + state.boosts.xp2 + '.');
    }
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

  function wordsFor(deckKey, level) {
    const deck = DECKS[deckKey] || DECKS.en;
    return deck.words.filter((w) => w.l === level);
  }

  function todayWord() {
    const deckKey = state.learn && DECKS[state.learn.lang] ? state.learn.lang : ui.deck;
    const level = state.learn && LEVEL_LABELS[state.learn.level] ? state.learn.level : 'beginner';
    const deck = DECKS[deckKey] || DECKS.en;
    const pool = wordsFor(deckKey, level);
    const list = pool.length ? pool : deck.words;
    const index = hashStr(todayKey() + deckKey + level) % list.length;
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
    $('#avatarLetter').textContent = letter;
    $('#playerName').textContent = state.name || 'Оператор';
    $('#playerTitle').textContent = state.title || 'Без титула';
    $('#playerRank').textContent = rankFor(state.level);
    $('#xpText').textContent = maxed ? 'МАКС · 100' : Math.floor(state.xp) + ' / ' + need;
    $('#xpFill').style.width = xpPct + '%';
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
  }

  function refresh() {
    applyI18n();
    renderHeader();
    renderView(ui.view);
    saveState();
  }

  function switchView(view) {
    const allowed = ['hub', 'train', 'learn', 'boss', 'raid', 'habits', 'shop', 'fighter', 'pass'];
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
    const xpGoalText = state.level >= MAX_LEVEL ? 'МАКС. УРОВЕНЬ' : 'до ' + need + ' XP';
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
    const tabs = '<div class="tabs"><button class="tab ' + (ui.learnTab === 'code' ? 'active' : '') + '" type="button" data-act="learn-tab" data-tab="code">Код и задачи</button><button class="tab ' + (ui.learnTab === 'lang' ? 'active' : '') + '" type="button" data-act="learn-tab" data-tab="lang">Языки</button></div>';
    if (ui.learnTab === 'lang') {
      const deckKey = state.learn && DECKS[state.learn.lang] ? state.learn.lang : ui.deck;
      const level = state.learn && LEVEL_LABELS[state.learn.level] ? state.learn.level : 'beginner';
      ui.deck = deckKey;
      state.learn.lang = deckKey;
      state.learn.level = level;
      const deck = DECKS[deckKey];
      const word = todayWord();
      const known = state.wordsKnown.includes(deckKey + ':' + word.word);
      const deckButtons = Object.keys(DECKS).map((key) => '<button class="deck ' + (deckKey === key ? 'active' : '') + '" type="button" data-act="deck-select" data-deck="' + key + '">' + DECKS[key].code + ' · ' + DECKS[key].name + '</button>').join('');
      const levelButtons = Object.keys(LEVEL_LABELS).map((key) => '<button class="tab ' + (level === key ? 'active' : '') + '" type="button" data-act="lang-level" data-level="' + key + '">' + LEVEL_LABELS[key] + '</button>').join('');
      const pool = wordsFor(deckKey, level);
      const vocab = pool.map((item) => {
        const isKnown = state.wordsKnown.includes(deckKey + ':' + item.word);
        return '<button class="vocab-item ' + (isKnown ? 'known' : '') + '" type="button" data-act="know-word" data-deck="' + deckKey + '" data-word="' + esc(item.word) + '"><b>' + esc(item.word) + '</b><span>' + (isKnown ? 'изучено' : 'открыть') + '</span></button>';
      }).join('');
      $('#view-learn').innerHTML = '<div class="page-head"><div><p class="kicker">ЯЗЫКОВОЙ МОДУЛЬ</p><h2>Знания</h2><p>Выбери язык и уровень: новичок, средний или продвинутый. Слова меняются по дню и уровню.</p></div>' +
        '<div class="head-meta"><span class="chip amber">СЛОВ ИЗУЧЕНО ' + state.stats.words + '</span><span class="chip cyan">ЯЗЫК ' + state.attrs.lang + '</span></div></div>' +
        tabs +
        '<div class="deck-list" style="margin:10px 0 8px">' + deckButtons + '</div>' +
        '<div class="tabs" style="margin:0 0 14px">' + levelButtons + '</div>' +
        '<div class="lang-hero"><section class="lang-card"><p class="kicker">СЛОВО ДНЯ · ' + deck.code + ' · ' + LEVEL_LABELS[level] + '</p><div class="word">' + esc(word.word) + '</div>' +
        '<div class="translation">' + (ui.langReveal ? esc(word.translation) : '••••••') + '</div>' +
        '<div class="example">' + (ui.langReveal ? esc(word.example) : 'Открой перевод, произнеси слово вслух и составь свою фразу.') + '</div>' +
        '<div class="hero-actions"><button class="btn" type="button" data-act="reveal-word">' + (ui.langReveal ? 'Скрыть перевод' : 'Показать перевод') + '</button>' +
        '<button class="btn primary" type="button" data-act="know-word" data-deck="' + deckKey + '" data-word="' + esc(word.word) + '" ' + (known ? 'disabled' : '') + '>' + (known ? 'Слово изучено' : 'Знаю слово') + '</button>' +
        '<button class="btn violet" type="button" data-act="quiz-start">Мини-квиз</button></div></section>' +
        '<section class="panel panel-pad"><div class="panel-head" style="padding:0"><h3>Колода ' + deck.code + ' · ' + LEVEL_LABELS[level] + '</h3><span>' + pool.length + ' СЛОВ</span></div>' +
        '<div class="vocab">' + vocab + '</div><div class="note">За новое слово: XP и +2 монеты. Выбирай любой язык и уровень — прогресс сохраняется.</div></section></div>';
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

  function renderBoss() {
    const defeated = BOSSES.filter((boss) => bossDefeated(boss.id)).length;
    const next = currentBoss();
    const cards = BOSSES.map((boss) => {
      const unlocked = bossUnlocked(boss);
      const won = bossDefeated(boss.id);
      return '<article class="boss-card ' + (unlocked ? '' : 'locked') + ' ' + (won ? 'defeated' : '') + '" style="--boss:' + (won ? '#58f5cf' : '#ff6b81') + '">' +
        '<span class="boss-sym">' + boss.sym + '</span><div class="boss-info"><h4>' + esc(boss.name) + '</h4><p>' + esc(boss.desc) + '</p>' +
        '<div class="boss-meta"><span class="chip">УР. ' + boss.level + '</span><span class="chip red">HP ' + boss.hp + '</span><span class="chip">АТК ' + boss.atk + '</span><span class="chip amber">+' + boss.xp + ' XP</span></div></div>' +
        '<button class="btn ' + (won ? '' : 'danger') + '" type="button" data-act="start-boss" data-id="' + boss.id + '" ' + (!unlocked ? 'disabled' : '') + '>' + (won ? 'Реванш' : unlocked ? 'В бой' : 'Нужен ур. ' + boss.level) + '</button></article>';
    }).join('');
    $('#view-boss').innerHTML = '<div class="page-head"><div><p class="kicker">' + (getLang()==='en'?'TRIAL PROTOCOL':'ПРОТОКОЛ ИСПЫТАНИЙ') + '</p><h2>' + (getLang()==='en'?'Guardians':'Стражи') + '</h2><p>' + (getLang()==='en'?'Real-time 3D battle. If your fighter follows the dark path, you attack the city and guardians defend it. If your fighter is a hero, you defend the city from invaders.':'3D-бой в реальном времени. Если твой боец на пути тени — ты нападаешь на город, а стражи защищают его. Если герой — защищаешь город от захватчиков.') + '</p></div>' +
      '<div class="head-meta"><span class="chip cyan">ПОВЕРЖЕНО ' + defeated + ' / ' + BOSSES.length + '</span><span class="chip amber">HP ' + Math.ceil(state.hp) + ' / ' + state.maxHp + '</span></div></div>' +
      '<div class="summary-strip"><div class="summary-card"><span>СТРАЖЕЙ ПОВЕРЖЕНО</span><b>' + defeated + '</b></div><div class="summary-card"><span>СЛЕДУЮЩИЙ</span><b>' + esc(next.name.split(' ').slice(-1)[0]) + '</b></div><div class="summary-card"><span>УРОВЕНЬ</span><b>' + state.level + ' / ' + MAX_LEVEL + '</b></div><div class="summary-card"><span>СИЛА / КОД</span><b>' + state.attrs.str + ' / ' + state.attrs.code + '</b></div></div>' +
      '<div class="boss-grid">' + cards + '</div><div class="note">Бой стоит 3 энергии. Первая победа даёт полную награду, реванш — уменьшенную. Проигрыш не отнимает прогресс, но HP останется низким.</div>';
  }

  function renderRaid() {
    ensureRaid();
    const pct = clamp((state.raid.bossHp / state.raid.maxHp) * 100, 0, 100);
    const strikesLeft = Math.max(0, 3 - state.raid.strikesUsed);
    const canStrike = raidsCanStrike();
    const defeated = state.raid.bossHp <= 0;
    const allies = RAID_ALLIES.map((ally) => '<div class="ally"><b>' + esc(ally.name) + '</b><span>' + esc(ally.role) + ' · ' + ally.min + '-' + ally.max + ' урона</span></div>').join('');
    const action = defeated
      ? (state.raid.claimed ? '<button class="btn" type="button" disabled>Награда получена</button>' : '<button class="btn primary" type="button" data-act="raid-claim">Забрать награду</button>')
      : '<button class="btn primary" type="button" data-act="raid-strike" ' + (canStrike ? '' : 'disabled') + '>' + (strikesLeft <= 0 ? 'Удары на сегодня исчерпаны' : (!state.adminInfinite && state.energy < 5) ? 'Нужно 5 энергии' : (state.adminInfinite ? 'Ударить · ∞ энергии' : 'Ударить · 5 энергии')) + '</button>';
    $('#view-raid').innerHTML = '<div class="page-head"><div><p class="kicker">НЕДЕЛЬНЫЙ РЕЙД</p><h2>Рейд отряда</h2><p>Один босс на неделю. Три удара в день, каждый удар тратит 5 энергии. Союзники наносят урон вместе с тобой.</p></div>' +
      '<div class="head-meta"><span class="chip violet">НЕДЕЛЯ ' + esc(state.raid.week) + '</span><span class="chip amber">ЭНЕРГИЯ ' + state.energy + ' / ' + state.maxEnergy + '</span></div></div>' +
      '<section class="raid-hero"><div><span class="teaser-sym" style="margin-bottom:12px">' + state.raid.bossSym + '</span><h2>' + esc(state.raid.bossName) + '</h2><p>' + (defeated ? 'Босс недели повержен. Награда ждёт отряд.' : 'Босс питается хаосом. Наноси удары, пока энергия и дневной лимит позволяют.') + '</p><div class="raid-bars"><div><div class="raid-bar-label"><span>HP БОССА</span><span>' + formatNumber(state.raid.bossHp) + ' / ' + formatNumber(state.raid.maxHp) + '</span></div><div class="raid-bar"><i style="width:' + pct + '%"></i></div></div></div>' +
      '<div class="raid-allies">' + allies + '</div><div class="hero-actions" style="margin-top:16px">' + action + '</div></div>' +
      '<div><div class="summary-card"><span>УРОН ЗА НЕДЕЛЮ</span><b>' + formatNumber(state.raid.damage) + '</b></div><div class="summary-card" style="margin-top:10px"><span>УДАРЫ СЕГОДНЯ</span><b>' + state.raid.strikesUsed + ' / 3</b></div><div class="summary-card" style="margin-top:10px"><span>ЭНЕРГИЯ</span><b>' + state.energy + ' / ' + state.maxEnergy + '</b></div></div></section>' +
      '<div class="summary-strip"><div class="summary-card"><span>УРОН ОТРЯДА</span><b>' + formatNumber(state.raid.damage) + '</b></div><div class="summary-card"><span>УДАРОВ ОСТАЛОСЬ</span><b>' + strikesLeft + '</b></div><div class="summary-card"><span>СОЮЗНИКОВ</span><b>3</b></div><div class="summary-card"><span>НАГРАДА</span><b>300 XP</b></div></div>' +
      '<div class="note">Рейд работает как локальная симуляция отряда: у проекта нет сервера и общего мультиплеера. Все расчёты и прогресс хранятся в браузере.</div>';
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
    if (opts && opts.noFocus) return;
    const first = root.querySelector('input, textarea, button');
    if (first) window.setTimeout(() => first.focus(), 50);
  }

  function closeModal() {
    if (ui.camera) stopCameraCheck(null, true);
    const root = $('#modalRoot');
    if (root) root.classList.add('hidden');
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
    openModal('<h2 id="modalTitle">' + esc(t('settings_title')) + '</h2><p class="lead">' + esc(t('settings_lead')) + '</p>' +
      '<div class="field"><label for="settingsName">' + esc(t('settings_name')) + '</label><input id="settingsName" maxlength="24" value="' + esc(state.name) + '"></div>' +
      '<div class="field"><label for="settingsLang">' + esc(t('settings_lang')) + '</label><select id="settingsLang"><option value="ru"' + (getLang()==='ru'?' selected':'') + '>Русский</option><option value="en"' + (getLang()==='en'?' selected':'') + '>English</option></select></div>' +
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
    return Boolean(cameraModeFor(id));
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
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45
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
      camAmount: 0
    };
    renderExerciseModal();
  }

  function renderExerciseModal() {
    const workout = ui.workout;
    if (!workout) return;
    const exercise = EXERCISES.find((item) => item.id === workout.id);
    if (!exercise) return;
    const cameraReady = cameraSupported(exercise.id);
    const verified = Boolean(workout.camVerified && workout.camAmount > 0);
    let controls = '';
    let actions = '';
    if (verified) {
      const verifiedValue = exercise.timed ? formatSeconds(workout.camAmount) : workout.camAmount + ' ' + exercise.unit;
      controls = '<div class="camera-verified"><div class="verified-head"><span class="chip cyan">КАМЕРА ПОДТВЕРДИЛА</span><b>' + verifiedValue + '</b></div>' +
        '<p>Скелет и углы суставов проверены на устройстве.</p></div>';
      actions = '<button class="btn primary" type="button" data-act="ex-claim">Зачесть проверенный результат</button>' +
        '<button class="btn" type="button" data-act="ex-camera">Проверить заново</button>';
    } else if (cameraReady) {
      controls = '<div class="camera-cta"><div><span class="chip cyan">ПОЗА И СКЕЛЕТ</span><b>Проверка камерой</b><p>ИИ посчитает ' + (exercise.timed ? 'удержание' : 'повторы') + ' по движению тела.</p></div><button class="btn violet" type="button" data-act="ex-camera">Включить</button></div>' +
        '<div class="note">Результат засчитывается только после проверки камерой.</div>';
    } else {
      controls = exercise.timed
        ? '<div class="timer-row"><b id="timerText">' + formatSeconds(workout.elapsed) + '</b><button class="btn primary" type="button" data-act="ex-timer">' + (workout.running ? 'Пауза' : 'Старт') + '</button><button class="btn" type="button" data-act="ex-timer-reset">Сброс</button></div>' +
          '<div class="note">Цель: ' + exercise.target + ' секунд.</div>'
        : '<div class="counter"><button type="button" data-act="ex-count" data-delta="-1" aria-label="Минус один">−</button><input id="repCount" value="' + workout.count + '" readonly aria-label="Количество повторений"><button type="button" data-act="ex-count" data-delta="1" aria-label="Плюс один">+</button></div>' +
          '<div class="note">Цель: ' + exercise.target + '. Полная норма даёт характеристику.</div>';
      actions = '<button class="btn primary" type="button" data-act="ex-claim">Зачесть результат</button>';
    }
    openModal('<h2 id="modalTitle">' + esc(exercise.name) + '</h2><p class="lead">' + esc(exercise.desc) + '</p>' +
      '<div class="workout-stats"><div class="workout-stat"><span>ЦЕЛЬ</span><b>' + exercise.target + '</b></div><div class="workout-stat"><span>ОПЫТ</span><b>+' + exercise.xp + '</b></div><div class="workout-stat"><span>ЭНЕРГИЯ</span><b>−' + exercise.energy + '</b></div></div>' +
      controls +
      (actions ? '<div class="form-actions">' + actions + '</div>' : ''));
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
    workout.startedAt = Date.now() - workout.elapsed * 1000;
    if (button) button.textContent = 'Пауза';
    workout.timerId = window.setInterval(() => {
      workout.elapsed = (Date.now() - workout.startedAt) / 1000;
      const display = $('#timerText');
      if (display) display.textContent = formatSeconds(workout.elapsed);
    }, 250);
  }

  function claimExercise() {
    const workout = ui.workout;
    if (!workout) return;
    const exercise = EXERCISES.find((item) => item.id === workout.id);
    if (!exercise) return;
    if (cameraSupported(exercise.id) && (!workout.camVerified || workout.camAmount <= 0)) {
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
    const already = challengeDoneToday(id);
    const detail = (challenge.tests ? 'Название функции: ' + challenge.fnName + '. Результат проверяется автоматическими тестами.' : 'Задача проверяется по ключевым конструкциям.') + (already ? ' Награда за сегодня уже получена, но можно решать повторно.' : '');
    openModal('<h2 id="modalTitle">' + esc(challenge.title) + '</h2><p class="lead">' + esc(challenge.desc) + '</p>' +
      '<div class="challenge-meta"><span class="chip violet">' + challenge.lang + '</span><span class="chip cyan">+' + challenge.xp + ' XP</span><span class="chip">' + esc(challenge.task || 'Проверка конструкции') + '</span></div>' +
      '<div class="code-wrap"><label for="codeAnswer">Твой код</label><textarea class="code-editor" id="codeAnswer" spellcheck="false">' + esc(challenge.starter) + '</textarea></div>' +
      '<div class="hint-box">' + esc(detail) + '</div>' +
      '<div class="form-actions"><button class="btn primary" id="runChallengeBtn" type="button" data-act="run-challenge">Проверить</button></div>' +
      '<div class="code-result" id="codeResult"></div>');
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

  function startQuiz() {
    const deckKey = ui.deck;
    const deck = DECKS[deckKey];
    const pool = shuffled(deck.words).slice(0, 5);
    const questions = pool.map((item) => {
      const wrong = shuffled(deck.words.filter((entry) => entry.word !== item.word)).slice(0, 3).map((entry) => entry.translation);
      return {
        word: item.word,
        answer: item.translation,
        example: item.example,
        options: shuffled([item.translation].concat(wrong))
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
      finished: false
    };
    renderQuizModal();
  }

  function renderQuizModal() {
    const quiz = ui.quiz;
    if (!quiz) return;
    const deck = DECKS[quiz.deck];
    if (quiz.finished) {
      openModal('<h2 id="modalTitle">Квиз завершён</h2><p class="lead">' + deck.name + ' · результат ' + quiz.score + ' из ' + quiz.questions.length + '.</p>' +
        '<div class="summary-strip"><div class="summary-card"><span>ПРАВИЛЬНО</span><b>' + quiz.score + '</b></div><div class="summary-card"><span>ОПЫТ</span><b>+' + (30 + quiz.score * 12) + '</b></div><div class="summary-card"><span>НОВЫХ СЛОВ</span><b>' + (quiz.newWords || 0) + '</b></div><div class="summary-card"><span>ВСЕГО СЛОВ</span><b>' + state.stats.words + '</b></div></div>' +
        '<p class="lead">Повторение закрепляет слова. Вернись завтра, чтобы продолжить.</p><div class="form-actions"><button class="btn primary" type="button" data-act="close-modal">Закрыть</button></div>');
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
    const feedback = quiz.answered
      ? '<div class="battle-feedback ' + (quiz.selected === question.options.indexOf(question.answer) ? 'good' : 'bad') + '">' + (quiz.selected === question.options.indexOf(question.answer) ? 'Верно. ' : 'Правильный перевод: ' + esc(question.answer) + '. ') + esc(question.example) + '</div>'
      : '';
    openModal('<h2 id="modalTitle">Мини-квиз · ' + deck.code + '</h2><p class="lead">Выбери правильный перевод. За правильные ответы дают опыт и закрепляют слова.</p>' +
      '<div class="quiz-progress">ВОПРОС ' + (quiz.index + 1) + ' / ' + quiz.questions.length + ' · ОЧКИ ' + quiz.score + '</div>' +
      '<div class="quiz-question">' + esc(question.word) + '</div><div class="quiz-options">' + options + '</div>' + feedback +
      '<div class="form-actions">' + (quiz.answered ? '<button class="btn primary" type="button" data-act="quiz-next">' + (quiz.index === quiz.questions.length - 1 ? 'Завершить' : 'Дальше') + '</button>' : '') + '<button class="btn ghost" type="button" data-act="close-modal">Выйти</button></div>');
  }

  function answerQuiz(index) {
    const quiz = ui.quiz;
    if (!quiz || quiz.finished || quiz.answered) return;
    const question = quiz.questions[quiz.index];
    quiz.selected = index;
    quiz.answered = true;
    if (question.options[index] === question.answer) {
      quiz.score += 1;
      if (!quiz.correctWords.includes(question.word)) quiz.correctWords.push(question.word);
    }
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
    quiz.correctWords.forEach((word) => {
      if (markWord(quiz.deck, word, { silent: true })) newWords += 1;
    });
    quiz.newWords = newWords;
    const xp = 30 + quiz.score * 12;
    addLog('Квиз ' + DECKS[quiz.deck].code + ': ' + quiz.score + ' / ' + quiz.questions.length + '. +' + xp + ' XP.');
    gainXp(xp, 'Языковой квиз');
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
    const firstClear = !bossDefeated(id);
    if (!state.adminInfinite) state.energy -= 3;
    ui.battle = {
      bossId: id,
      boss,
      firstClear,
      rewardText: '',
      bossHp: boss.hp,
      bossMaxHp: boss.hp,
      playerHp: Math.max(1, Math.ceil(state.hp)),
      playerMaxHp: state.maxHp,
      over: false, win: false, rewarded: false,
      log: [(firstClear ? 'Бой начался' : 'Повторный бой') + '. WASD — движение, мышь — прицел, ЛКМ/Пробел — стрелять.'],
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
      hudTick: 0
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
      // live canvas mode: update HUD only
      const bossHp = $('#battleBossHp'); const bossBar = $('#battleBossBar');
      const pHp = $('#battlePlayerHp'); const pBar = $('#battlePlayerBar');
      const bossPct = clamp((battle.bossHp / battle.bossMaxHp) * 100, 0, 100);
      const playerPct = clamp((battle.playerHp / battle.playerMaxHp) * 100, 0, 100);
      if (bossHp) bossHp.textContent = Math.max(0,Math.ceil(battle.bossHp)) + ' / ' + battle.bossMaxHp;
      if (pHp) pHp.textContent = Math.max(0,Math.ceil(battle.playerHp)) + ' / ' + battle.playerMaxHp;
      if (bossBar) bossBar.style.width = bossPct + '%';
      if (pBar) pBar.style.width = playerPct + '%';
      const fb = $('#battleFeedback');
      if (fb) fb.innerHTML = battle.feedback ? '<div class="battle-feedback ' + esc(battle.feedbackType||'') + '">' + esc(battle.feedback) + '</div>' : '';
      const log = $('#battleLog');
      if (log) log.innerHTML = (battle.log||[]).slice(0,6).map((line) => '<li>' + esc(line) + '</li>').join('');
      if (battle.over) { renderBattleModal(true); }
      return;
    }
    const bossPct = clamp((battle.bossHp / battle.bossMaxHp) * 100, 0, 100);
    const playerPct = clamp((battle.playerHp / battle.playerMaxHp) * 100, 0, 100);
    const f = activeFighter();
    const view = ui.battleView === 'first' ? 'first' : 'third';
    const viewBtns = '<div class="view-switch"><button class="tab ' + (view==='third'?'active':'') + '" type="button" data-act="battle-view" data-view="third">3-е лицо</button><button class="tab ' + (view==='first'?'active':'') + '" type="button" data-act="battle-view" data-view="first">1-е лицо</button></div>';
    const overHtml = battle.over
      ? '<div class="battle-result ' + (battle.win ? '' : 'lose') + '"><h3>' + (battle.win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ') + '</h3><p>' + (battle.win ? esc(battle.rewardText || 'Противник повержен.') : 'Тебя выбили. Восстанови HP и попробуй снова.') + '</p><button class="btn primary" type="button" data-act="close-modal">Закрыть</button><button class="btn" type="button" data-act="replay-boss">Сразиться снова</button></div>'
      : '<div class="battle-tip">Управление: <b>WASD</b> движение, <b>мышь</b> прицел, <b>ЛКМ</b>/<b>Пробел</b> выстрел, <b>Shift</b> рывок. На телефоне — кнопки ниже.</div>' +
        '<div class="battle-mobile">' +
          '<button class="btn small" type="button" data-bmove="up">▲</button>' +
          '<button class="btn small" type="button" data-bmove="left">◀</button>' +
          '<button class="btn small" type="button" data-bmove="down">▼</button>' +
          '<button class="btn small" type="button" data-bmove="right">▶</button>' +
          '<button class="btn small primary" type="button" data-bmove="shoot">Огонь</button>' +
        '</div>' +
        '<div id="battleFeedback">' + (battle.feedback ? '<div class="battle-feedback ' + esc(battle.feedbackType||'') + '">' + esc(battle.feedback) + '</div>' : '') + '</div>' +
        '<div class="battle-actions"><button class="btn ghost" type="button" data-act="close-modal">Выйти</button></div>';
    openModal('<div class="battle"><div class="battle-top"><div class="battle-boss"><span class="battle-sym">' + battle.boss.sym + '</span><div><h3>' + esc(battle.boss.name) + '<small>БОЙ · ' + esc(f.name) + '</small></h3></div></div>' +
      '<div class="battle-bars"><div><div class="battle-bar-label"><span>ПРОТИВНИК</span><span id="battleBossHp">' + Math.max(0,Math.ceil(battle.bossHp)) + ' / ' + battle.bossMaxHp + '</span></div><div class="battle-bar"><i id="battleBossBar" style="width:' + bossPct + '%"></i></div></div>' +
      '<div><div class="battle-bar-label"><span>ТЫ</span><span id="battlePlayerHp">' + Math.max(0,Math.ceil(battle.playerHp)) + ' / ' + battle.playerMaxHp + '</span></div><div class="battle-bar player"><i id="battlePlayerBar" style="width:' + playerPct + '%"></i></div></div></div></div>' +
      viewBtns +
      '<div class="battle-canvas-wrap"><canvas id="battle3dCanvas"></canvas><div class="battle-crosshair"></div><div class="battle-overlay-ui"><span class="chip">WASD</span><span class="chip">ЛКМ — огонь</span><span class="chip red">' + esc(battle.boss.name) + '</span></div></div>' +
      overHtml + '<ul class="battle-log" id="battleLog">' + (battle.log||[]).slice(0,6).map((line) => '<li>' + esc(line) + '</li>').join('') + '</ul></div>', { noFocus: true });
    if (!battle.over) bindBattle3DInputs();
  }

  function battleLog(b, msg) {
    b.log = b.log || [];
    b.log.unshift(msg);
    b.log = b.log.slice(0, 10);
  }

  function finishBattle(win) {
    const battle = ui.battle;
    if (!battle || battle.over) return;
    battle.over = true;
    battle.win = win;
    if (ui.battleTimer) { clearInterval(ui.battleTimer); ui.battleTimer = 0; }
    if (ui.battleRAF) { cancelAnimationFrame(ui.battleRAF); ui.battleRAF = 0; }
    disposeBattle3D();
    state.hp = Math.max(1, Math.min(state.maxHp, Math.ceil(battle.playerHp)));
    if (win) {
      battle.rewarded = true;
      state.bosses[battle.boss.id] = { defeated: true, date: todayKey() };
      if (battle.firstClear) {
        state.stats.bosses += 1;
        state.sp += 2;
        state.attrs.str += 1;
        state.attrs.code += 1;
        state.hp = Math.min(state.maxHp, state.hp + 10);
        battle.rewardText = 'Противник повержен. Награда: +' + battle.boss.xp + ' XP, +2 очка навыков, +1 сила и +1 код.';
        addLog('Победа: «' + battle.boss.name + '».');
        gainXp(battle.boss.xp, 'Страж: ' + battle.boss.name);
        showToast('Страж повержен. Награда зачислена.', 'good');
      } else {
        const repeatXp = Math.max(8, Math.round(battle.boss.xp * 0.35));
        battle.rewardText = 'Повторный бой выигран. Награда: +' + repeatXp + ' XP.';
        addLog('Повторный бой со стражем «' + battle.boss.name + '» выигран.');
        gainXp(repeatXp, 'Повтор: ' + battle.boss.name);
        showToast('Повторный бой выигран. +' + repeatXp + ' XP', 'good');
      }
    } else {
      battle.rewardText = 'Тебя выбили. Восстанови HP и попробуй снова.';
      addLog('Бой со стражем «' + battle.boss.name + '» проигран.');
      showToast('Поражение. Восстанови HP и вернись.', 'bad');
    }
    checkAchievements();
    saveState();
    renderHeader();
    renderView(ui.view);
    renderBattleModal(true);
  }

  function battleMoveCircle(ent, dx, dy, b) {
    ent.x = clamp(ent.x + dx, ent.r, b.W - ent.r);
    ent.y = clamp(ent.y + dy, ent.r, b.H - ent.r);
    for (const o of b.obstacles) {
      const nx = clamp(ent.x, o.x, o.x + o.w);
      const ny = clamp(ent.y, o.y, o.y + o.h);
      const ddx = ent.x - nx, ddy = ent.y - ny;
      const d = Math.hypot(ddx, ddy);
      if (d < ent.r && d > 0.001) {
        const push = ent.r - d;
        ent.x += (ddx / d) * push;
        ent.y += (ddy / d) * push;
      } else if (d <= 0.001) {
        ent.x = o.x - ent.r - 0.1;
      }
    }
  }

  function bindBattleInputs() {
    const b = ui.battle; if (!b) return;
    const canvas = document.getElementById('battleCanvas');
    if (canvas && !canvas._bound) {
      canvas._bound = true;
      const pos = (e) => {
        const r = canvas.getBoundingClientRect();
        b.mouse.x = clamp((e.clientX - r.left) * (b.W / r.width), 0, b.W);
        b.mouse.y = clamp((e.clientY - r.top) * (b.H / r.height), 0, b.H);
      };
      canvas.addEventListener('mousemove', pos);
      canvas.addEventListener('mousedown', (e) => { pos(e); b.mouse.down = true; e.preventDefault(); });
      window.addEventListener('mouseup', () => { if (ui.battle) ui.battle.mouse.down = false; });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('touchmove', (e) => { const t=e.touches[0]; if(!t) return; pos(t); e.preventDefault(); }, {passive:false});
      canvas.addEventListener('touchstart', (e) => { const t=e.touches[0]; if(t){ pos(t); b.mouse.down=true; } e.preventDefault(); }, {passive:false});
      canvas.addEventListener('touchend', () => { if (ui.battle) ui.battle.mouse.down = false; }, {passive:false});
    }
    // mobile buttons
    const setKey = (k, v) => { if (ui.battle) ui.battle.keys[k]=v; };
    $$('#modalBody [data-bmove]').forEach((btn) => {
      if (btn._bound) return; btn._bound = true;
      const map = {up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD'};
      const m = btn.dataset.bmove;
      if (m === 'shoot') {
        btn.addEventListener('pointerdown', (e)=>{ e.preventDefault(); if(ui.battle) ui.battle.mouse.down=true; });
        btn.addEventListener('pointerup', ()=>{ if(ui.battle) ui.battle.mouse.down=false; });
        btn.addEventListener('pointerleave', ()=>{ if(ui.battle) ui.battle.mouse.down=false; });
      } else {
        const k = map[m];
        btn.addEventListener('pointerdown', (e)=>{ e.preventDefault(); setKey(k,true); });
        btn.addEventListener('pointerup', ()=>setKey(k,false));
        btn.addEventListener('pointerleave', ()=>setKey(k,false));
      }
    });

    if (!window._battleKeysBound) {
      window._battleKeysBound = true;
      window.addEventListener('keydown', (e) => {
        const b = ui.battle; if (!b || b.over) return;
        if (['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space'].includes(e.code)) e.preventDefault();
        b.keys[e.code] = true;
        if (e.code === 'Space') b.mouse.down = true;
      });
      window.addEventListener('keyup', (e) => {
        const b = ui.battle; if (!b) return;
        b.keys[e.code] = false;
        if (e.code === 'Space') b.mouse.down = false;
      });
    }
  }

  function spawnShot(b, from, toX, toY, enemy) {
    const ang = Math.atan2(toY - from.y, toX - from.x);
    const speed = enemy ? 5.2 : 7.5;
    const dmg = enemy ? Math.max(4, Math.floor(b.boss.atk * 0.35) + rnd(3)) : (10 + (state.attrs.str||0)*1.2 + (state.attrs.code||0)*0.6 + rnd(4));
    const arr = enemy ? b.enemyBullets : b.bullets;
    arr.push({ x: from.x + Math.cos(ang)*(from.r+6), y: from.y + Math.sin(ang)*(from.r+6), vx: Math.cos(ang)*speed, vy: Math.sin(ang)*speed, life: 120, dmg });
    from.ang = ang;
  }

  function battleLoop(ts) {
    const b = ui.battle;
    if (!b) return;
    if (b.over) { drawBattle(); return; }
    if (!b.lastTs) b.lastTs = ts;
    const dt = Math.min(2.2, (ts - b.lastTs) / 16.67);
    b.lastTs = ts;

    // player
    const p = b.player;
    let mx = 0, my = 0;
    if (b.keys['KeyA']) mx -= 1; if (b.keys['KeyD']) mx += 1; if (b.keys['KeyW']) my -= 1; if (b.keys['KeyS']) my += 1;
    const len = Math.hypot(mx,my) || 1;
    const dash = (b.keys['ShiftLeft'] || b.keys['ShiftRight']) ? 1.6 : 1;
    battleMoveCircle(p, (mx/len)*p.speed*dash*dt, (my/len)*p.speed*dash*dt, b);
    p.ang = Math.atan2(b.mouse.y - p.y, b.mouse.x - p.x);
    if (p.cd > 0) p.cd -= dt;
    if (b.mouse.down && p.cd <= 0) { spawnShot(b, p, b.mouse.x, b.mouse.y, false); p.cd = 12; }

    // enemy AI
    const e = b.enemy;
    const dx = p.x - e.x, dy = p.y - e.y;
    const dist = Math.hypot(dx,dy) || 1;
    const keep = 260;
    let ex = 0, ey = 0;
    if (dist > keep) { ex += dx/dist; ey += dy/dist; }
    else if (dist < 180) { ex -= dx/dist; ey -= dy/dist; }
    ex += (-dy/dist) * e.strafe * 0.7; ey += (dx/dist) * e.strafe * 0.7;
    if (Math.random() < 0.01) e.strafe = (Math.random()*2-1);
    battleMoveCircle(e, ex*e.speed*dt, ey*e.speed*dt, b);
    e.ang = Math.atan2(p.y - e.y, p.x - e.x);
    if (e.cd > 0) e.cd -= dt;
    if (e.cd <= 0 && dist < 520) {
      const aimX = p.x + (Math.random()-0.5)*50;
      const aimY = p.y + (Math.random()-0.5)*50;
      spawnShot(b, e, aimX, aimY, true);
      e.cd = Math.max(28, 55 - Math.min(20, b.boss.level));
    }

    // bullets
    const stepBullets = (arr, target, onHit) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        const bl = arr[i];
        bl.x += bl.vx * dt; bl.y += bl.vy * dt; bl.life -= dt;
        let dead = bl.life <= 0 || bl.x < 0 || bl.y < 0 || bl.x > b.W || bl.y > b.H;
        for (const o of b.obstacles) {
          if (bl.x > o.x && bl.x < o.x+o.w && bl.y > o.y && bl.y < o.y+o.h) { dead = true; break; }
        }
        if (!dead && Math.hypot(bl.x - target.x, bl.y - target.y) < target.r + 4) {
          onHit(bl); dead = true;
        }
        if (dead) arr.splice(i,1);
      }
    };
    stepBullets(b.bullets, e, (bl) => {
      b.bossHp = Math.max(0, b.bossHp - bl.dmg);
      battleLog(b, 'Попадание: -' + Math.round(bl.dmg) + ' HP врагу.');
      b.feedback = 'Попадание!'; b.feedbackType='good';
      if (b.bossHp <= 0) { finishBattle(true); renderBattleModal(true); }
    });
    stepBullets(b.enemyBullets, p, (bl) => {
      b.playerHp = Math.max(0, b.playerHp - bl.dmg);
      battleLog(b, 'В тебя попали: -' + Math.round(bl.dmg) + ' HP.');
      b.feedback = 'Урон получен'; b.feedbackType='bad';
      if (b.playerHp <= 0) { finishBattle(false); renderBattleModal(true); }
    });

    // keep in bounds
    p.x = clamp(p.x, p.r, b.W-p.r); p.y = clamp(p.y, p.r, b.H-p.r);
    e.x = clamp(e.x, e.r, b.W-e.r); e.y = clamp(e.y, e.r, b.H-e.r);

    drawBattle();
    // refresh HUD occasionally
    if (!b._hudTick) b._hudTick = 0; b._hudTick += dt;
    if (b._hudTick > 8) { b._hudTick = 0; renderBattleModal(false); }
    ui.battleRAF = requestAnimationFrame(battleLoop);
  }

  function drawBattle() {
    const b = ui.battle; if (!b) return;
    const c = document.getElementById('battleCanvas'); if (!c) return;
    const ctx = c.getContext('2d');
    const W=b.W,H=b.H;
    ctx.clearRect(0,0,W,H);
    // ground
    ctx.fillStyle = '#111a16'; ctx.fillRect(0,0,W,H);
    for (let i=0;i<120;i++){ ctx.fillStyle = i%2? 'rgba(70,90,70,.08)':'rgba(20,30,20,.10)'; ctx.fillRect((i*97)%W,(i*53)%H,6,6); }
    // zone
    ctx.strokeStyle = 'rgba(120,200,255,.12)'; ctx.lineWidth=2; ctx.strokeRect(20,20,W-40,H-40);
    // obstacles
    b.obstacles.forEach(o=>{ ctx.fillStyle='#2a3442'; ctx.fillRect(o.x,o.y,o.w,o.h); ctx.strokeStyle='rgba(255,255,255,.06)'; ctx.strokeRect(o.x,o.y,o.w,o.h); });

    const drawFighter = (ent, color, label) => {
      ctx.save(); ctx.translate(ent.x, ent.y); ctx.rotate(ent.ang);
      // body
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0,0,ent.r,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = '#e7c7a8'; ctx.beginPath(); ctx.arc(0,0,ent.r*0.55,0,Math.PI*2); ctx.fill();
      // gun
      ctx.fillStyle = '#cfd6df'; ctx.fillRect(4,-4,ent.r+18,8);
      ctx.fillStyle = '#6b7686'; ctx.fillRect(-2,-6,14,12);
      ctx.restore();
      ctx.fillStyle='rgba(255,255,255,.7)'; ctx.font='12px sans-serif'; ctx.textAlign='center'; ctx.fillText(label, ent.x, ent.y - ent.r - 8);
    };
    drawFighter(b.player, activeFighter().color || '#58f5cf', 'Ты');
    drawFighter(b.enemy, '#ff6b81', b.boss.name);

    // bullets
    ctx.fillStyle = '#ffe08a';
    b.bullets.forEach(bl=>{ ctx.beginPath(); ctx.arc(bl.x,bl.y,3,0,Math.PI*2); ctx.fill(); });
    ctx.fillStyle = '#ff8b8b';
    b.enemyBullets.forEach(bl=>{ ctx.beginPath(); ctx.arc(bl.x,bl.y,3,0,Math.PI*2); ctx.fill(); });

    // aim line
    ctx.strokeStyle='rgba(255,255,255,.08)'; ctx.beginPath(); ctx.moveTo(b.player.x,b.player.y); ctx.lineTo(b.mouse.x,b.mouse.y); ctx.stroke();

    if (ui.battleView === 'first') {
      // vignette to suggest first-person feel
      const g = ctx.createRadialGradient(W*0.5,H*0.55,80,W*0.5,H*0.55,420);
      g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,'rgba(0,0,0,0.45)');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      ctx.fillStyle='rgba(255,255,255,.75)'; ctx.fillRect(W/2-10,H/2,20,2); ctx.fillRect(W/2,H/2-10,2,20);
    }
  }

  function setBattleView(view) {
    view = view === 'first' ? 'first' : 'third';
    ui.battleView = view;
    if (ui.battle) {
      ui.battle.cam = view;
      const s = ui.battle.scene3d;
      if (s && s.player && s.player.root) s.player.root.visible = view !== 'first';
      $$('#modalBody [data-act="battle-view"]').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === view));
    }
    saveState();
  }

  function makeBattleFighter(libs, gltf, opts) {
    const { THREE, SkeletonUtils } = libs;
    const root = new THREE.Group();
    const model = SkeletonUtils.clone(gltf.scene);
    const mixer = prepareAnimatedModel(THREE, model, gltf, 1.8 * (opts.scale || 1));
    tintModel(model, { color: opts.color, tintStrength: opts.tintStrength || 0.35, emissiveStrength: opts.emissiveStrength || 0.15 }, THREE);
    model.traverse((obj) => { if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; } });
    root.add(model);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.68 * (opts.scale || 1), 0.82 * (opts.scale || 1), 40),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(opts.color), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    root.add(ring);
    const actions = {};
    if (mixer) {
      const pick = (re, fallback) => gltf.animations.find((a) => re.test(a.name)) || (fallback != null ? gltf.animations[fallback] : null);
      const clips = { idle: pick(/idle|stand|breath|wave|dance|survey/i, 0), run: pick(/run|walk|dance|move/i, null), attack: pick(/attack|shoot|punch|fire|thumbs|jump/i, null) };
      Object.keys(clips).forEach((k) => { if (clips[k]) actions[k] = mixer.clipAction(clips[k]); });
      if (actions.run) actions.run.timeScale = 0.78;
      const start = actions.idle || actions.run || actions.attack || (gltf.animations[0] ? mixer.clipAction(gltf.animations[0]) : null);
      if (start) { start.enabled = true; start.setLoop(THREE.LoopRepeat); start.play(); }
    }
    let current = 'idle';
    return {
      root, model, ring, mixer, actions,
      setAnim(name) {
        if (!actions[name] || current === name) return;
        const prev = actions[current];
        const next = actions[name];
        next.reset().play();
        if (prev) prev.crossFadeTo(next, 0.18, false);
        current = name;
      }
    };
  }

  function startBattle3DScene() {
    const b = ui.battle;
    if (!b || b.over) return;
    const canvas = document.getElementById('battle3dCanvas');
    if (!canvas) return;
    const wrap = canvas.parentElement;
    const playerUrl = activeFighter().modelUrl || MODEL_URL;
    const bossUrl = bossModelUrl(b.boss);
    Promise.all([
      loadThree(),
      loadFighterModel(playerUrl),
      loadFighterModel(bossUrl).catch(() => loadFighterModel(MODEL_URL))
    ]).then(([libs, playerGltf, bossGltf]) => {
      if (!ui.battle || ui.battle !== b || b.over || !canvas.isConnected) return;
      const { THREE } = libs;
      const w = Math.max(320, wrap.clientWidth || 900);
      const h = Math.max(240, wrap.clientHeight || 440);
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0a1218);
      scene.fog = new THREE.Fog(0x0a1218, 22, 60);
      const camera = new THREE.PerspectiveCamera(58, w / h, 0.1, 200);
      const dir0 = new THREE.Vector3(b.enemy.x - b.player.x, 0, b.enemy.z - b.player.z).normalize();
      camera.position.set(b.player.x - dir0.x * 9, 5.8, b.player.z - dir0.z * 9);
      camera.lookAt(b.player.x + dir0.x * 4, 1.1, b.player.z + dir0.z * 4);
      scene.add(new THREE.HemisphereLight(0x9fc5ff, 0x15251d, 1.1));
      const sun = new THREE.DirectionalLight(0xffffff, 1.7);
      sun.position.set(-12, 22, 9);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -32; sun.shadow.camera.right = 32; sun.shadow.camera.top = 32; sun.shadow.camera.bottom = -32;
      scene.add(sun);
      const accent = new THREE.PointLight(new THREE.Color(activeFighter().color || '#58f5cf'), 2.2, 22);
      accent.position.set(-8, 7, 6);
      scene.add(accent);
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(120, 120),
        new THREE.MeshStandardMaterial({ color: 0x1e2a24, roughness: 0.95, metalness: 0.05 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);
      const arena = new THREE.Mesh(
        new THREE.CircleGeometry(22, 72),
        new THREE.MeshStandardMaterial({ color: 0x2d3d36, roughness: 0.86, metalness: 0.1 })
      );
      arena.rotation.x = -Math.PI / 2;
      arena.position.y = 0.01;
      arena.receiveShadow = true;
      scene.add(arena);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x58f5cf, transparent:true, opacity:0.28, side: THREE.DoubleSide });
      const ring1 = new THREE.Mesh(new THREE.RingGeometry(21.2, 21.8, 90), ringMat);
      ring1.rotation.x = -Math.PI/2; ring1.position.y = 0.03; scene.add(ring1);
      const ring2 = new THREE.Mesh(new THREE.RingGeometry(10.2, 10.5, 90), new THREE.MeshBasicMaterial({ color: 0x7fb0ff, transparent:true, opacity:0.12, side: THREE.DoubleSide }));
      ring2.rotation.x = -Math.PI/2; ring2.position.y = 0.03; scene.add(ring2);
      const grid = new THREE.GridHelper(60, 30, 0x3e5b50, 0x22322c);
      grid.position.y = 0.012;
      scene.add(grid);
      [{x:-22,z:-22,c:0x58f5cf},{x:22,z:-22,c:0xff6b81},{x:-22,z:22,c:0x7fb0ff},{x:22,z:22,c:0xffd36a}].forEach((p)=>{
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28,0.34,2.6,18), new THREE.MeshStandardMaterial({color:p.c, emissive:p.c, emissiveIntensity:0.25, roughness:0.35, metalness:0.6}));
        post.position.set(p.x,1.3,p.z); post.castShadow=true; post.receiveShadow=true; scene.add(post);
      });
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x263746, roughness: 0.85 });
      [[0, -23, 60, 0.5], [0, 23, 60, 0.5], [-30, 0, 0.5, 46], [30, 0, 0.5, 46]].forEach(([x, z, ww, dd]) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 1.3, dd), wallMat);
        wall.position.set(x, 0.65, z);
        wall.castShadow = true; wall.receiveShadow = true;
        scene.add(wall);
      });
      b.obstacles.forEach((o) => {
        const cover = new THREE.Mesh(
          new THREE.BoxGeometry(o.w, o.h, o.d),
          new THREE.MeshStandardMaterial({ color: 0x35485a, roughness: 0.72, metalness: 0.25 })
        );
        cover.position.set(o.x, o.h / 2, o.z);
        cover.castShadow = true; cover.receiveShadow = true;
        scene.add(cover);
      });
      const hero = activeFighter();
      const enemyIsGood = hero.align === 'bad';
      const enemyColor = enemyIsGood ? '#7dffb2' : '#ff5b6e';
      const enemyScale = enemyIsGood ? 1.0 : 1.15;
      const playerFighter = makeBattleFighter(libs, playerGltf, { color: hero.color || '#58f5cf', scale: hero.modelScale || 1, tintStrength: hero.tintStrength || 0.35, emissiveStrength: hero.emissiveStrength || 0.15 });
      const enemyFighter = makeBattleFighter(libs, bossGltf, { color: enemyColor, scale: enemyScale, tintStrength: 0.55, emissiveStrength: 0.25 });
      playerFighter.root.position.set(b.player.x, 0, b.player.z);
      enemyFighter.root.position.set(b.enemy.x, 0, b.enemy.z);
      playerFighter.root.visible = b.cam !== 'first';
      scene.add(playerFighter.root);
      scene.add(enemyFighter.root);
      const aimMarker = new THREE.Mesh(
        new THREE.RingGeometry(0.25, 0.34, 28),
        new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
      );
      aimMarker.rotation.x = -Math.PI / 2;
      aimMarker.position.set(b.aim.x, 0.03, b.aim.z);
      scene.add(aimMarker);
      b.scene3d = {
        THREE, renderer, scene, camera, groundPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
        raycaster: new THREE.Raycaster(), player: playerFighter, enemy: enemyFighter,
        aimMarker, shots: new THREE.Group(), ro: null
      };
      scene.add(b.scene3d.shots);
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => {
          if (!ui.battle || ui.battle !== b || !canvas.isConnected) return;
          const cw = Math.max(320, wrap.clientWidth || 900);
          const ch = Math.max(240, wrap.clientHeight || 440);
          camera.aspect = cw / ch; camera.updateProjectionMatrix(); renderer.setSize(cw, ch, false);
        });
        ro.observe(wrap);
        b.scene3d.ro = ro;
      }
      bindBattle3DInputs();
      updateAimFromPointer();
      drawBattle3D();
      b.lastTs = 0;
      ui.battleRAF = requestAnimationFrame(battle3DLoop);
    }).catch((err) => {
      console.error('3D battle load failed', err);
      if (!ui.battle || ui.battle !== b) return;
      b.feedback = '3D-сцена не загрузилась. Проверь доступ к CDN и попробуй снова.';
      b.feedbackType = 'bad';
      renderBattleModal(false);
    });
  }

  function disposeBattle3D() {
    const b = ui.battle;
    const s = b && b.scene3d;
    if (!s) return;
    try { cancelAnimationFrame(ui.battleRAF); } catch (e) {}
    try { s.ro.disconnect(); } catch (e) {}
    try { s.renderer.dispose(); s.renderer.forceContextLoss(); } catch (e) {}
    b.scene3d = null;
    ui.battleRAF = 0;
  }

  function updateAimFromPointer() {
    const b = ui.battle;
    const s = b && b.scene3d;
    if (!s) return;
    const ndc = { x: b.pointer.x * 2 - 1, y: -(b.pointer.y * 2 - 1) };
    s.raycaster.setFromCamera(ndc, s.camera);
    const enemyScreen = new s.THREE.Vector3(b.enemy.x, 1, b.enemy.z).project(s.camera);
    if (enemyScreen.z > -1 && enemyScreen.z < 1 && Math.hypot(enemyScreen.x - ndc.x, enemyScreen.y - ndc.y) < 0.3) {
      b.aim.x = b.enemy.x;
      b.aim.z = b.enemy.z;
      s.aimMarker.position.set(b.aim.x, 0.03, b.aim.z);
      return;
    }
    const enemyHit = s.enemy && s.enemy.root ? s.raycaster.intersectObject(s.enemy.root, true) : [];
    if (enemyHit.length) {
      b.aim.x = b.enemy.x;
      b.aim.z = b.enemy.z;
      s.aimMarker.position.set(b.aim.x, 0.03, b.aim.z);
      return;
    }
    const hit = new s.THREE.Vector3();
    if (s.raycaster.ray.intersectPlane(s.groundPlane, hit)) {
      b.aim.x = clamp(hit.x, -b.bounds.x, b.bounds.x);
      b.aim.z = clamp(hit.z, -b.bounds.z, b.bounds.z);
      s.aimMarker.position.set(b.aim.x, 0.03, b.aim.z);
    }
  }

  function bindBattle3DInputs() {
    const b = ui.battle;
    if (!b) return;
    const canvas = document.getElementById('battle3dCanvas');
    if (canvas && !canvas._bound3d) {
      canvas._bound3d = true;
      const pos = (e) => {
        const r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) return;
        b.pointer.x = clamp((e.clientX - r.left) / r.width, 0, 1);
        b.pointer.y = clamp((e.clientY - r.top) / r.height, 0, 1);
        updateAimFromPointer();
      };
      canvas.addEventListener('mousemove', pos);
      canvas.addEventListener('mousedown', (e) => { pos(e); b.pointer.down = true; e.preventDefault(); });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) pos(t); e.preventDefault(); }, { passive: false });
      canvas.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (t) { pos(t); b.pointer.down = true; } e.preventDefault(); }, { passive: false });
      canvas.addEventListener('touchend', () => { b.pointer.down = false; }, { passive: false });
    }
    $$('#modalBody [data-bmove]').forEach((btn) => {
      if (btn._bound3d) return;
      btn._bound3d = true;
      const map = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' };
      const m = btn.dataset.bmove;
      if (m === 'shoot') {
        btn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (ui.battle) ui.battle.pointer.down = true; });
        btn.addEventListener('pointerup', () => { if (ui.battle) ui.battle.pointer.down = false; });
        btn.addEventListener('pointerleave', () => { if (ui.battle) ui.battle.pointer.down = false; });
      } else {
        const k = map[m];
        btn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (ui.battle) ui.battle.keys[k] = true; });
        btn.addEventListener('pointerup', () => { if (ui.battle) ui.battle.keys[k] = false; });
        btn.addEventListener('pointerleave', () => { if (ui.battle) ui.battle.keys[k] = false; });
      }
    });
    if (!window._battle3DMouseBound) {
      window._battle3DMouseBound = true;
      window.addEventListener('mouseup', () => { if (ui.battle) ui.battle.pointer.down = false; });
    }
    if (!window._battle3DKeysBound) {
      window._battle3DKeysBound = true;
      window.addEventListener('keydown', (e) => {
        const bt = ui.battle;
        if (!bt || bt.over) return;
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space'].includes(e.code)) e.preventDefault();
        bt.keys[e.code] = true;
        if (e.code === 'Space') bt.pointer.down = true;
      });
      window.addEventListener('keyup', (e) => {
        const bt = ui.battle;
        if (!bt) return;
        bt.keys[e.code] = false;
        if (e.code === 'Space') bt.pointer.down = false;
      });
    }
  }

  function moveBattleFighter3D(ent, dx, dz, b) {
    ent.x = clamp(ent.x + dx, -b.bounds.x, b.bounds.x);
    ent.z = clamp(ent.z + dz, -b.bounds.z, b.bounds.z);
    b.obstacles.forEach((o) => {
      const nx = clamp(ent.x, o.x - o.w / 2, o.x + o.w / 2);
      const nz = clamp(ent.z, o.z - o.d / 2, o.z + o.d / 2);
      const ddx = ent.x - nx, ddz = ent.z - nz;
      const d = Math.hypot(ddx, ddz);
      if (d < ent.r && d > 0.001) {
        const push = ent.r - d;
        ent.x += (ddx / d) * push;
        ent.z += (ddz / d) * push;
      } else if (d <= 0.001) {
        ent.x += ent.x < o.x ? -ent.r : ent.r;
      }
    });
  }

  function spawnBattleShot3D(b, from, enemy) {
    const s = b.scene3d;
    if (!s) return;
    let target = enemy
      ? { x: b.player.x + (Math.random() - 0.5) * 1.1, z: b.player.z + (Math.random() - 0.5) * 1.1 }
      : b.aim;
    if (!enemy && Math.hypot(target.x - b.enemy.x, target.z - b.enemy.z) < 2.2) {
      target = { x: b.enemy.x, z: b.enemy.z };
    }
    const ang = Math.atan2(target.z - from.z, target.x - from.x);
    const speed = enemy ? 11 : 19;
    const dmg = enemy
      ? Math.max(4, Math.floor(b.boss.atk * 0.32) + Math.floor(Math.random() * 4))
      : 12 + (state.attrs.str || 0) * 1.3 + (state.attrs.code || 0) * 0.7 + Math.floor(Math.random() * 5);
    const mesh = new s.THREE.Mesh(
      new s.THREE.SphereGeometry(0.11, 10, 8),
      new s.THREE.MeshBasicMaterial({ color: enemy ? 0xff7b8b : 0xffe08a })
    );
    mesh.position.set(from.x + Math.cos(ang) * 0.7, 1.25, from.z + Math.sin(ang) * 0.7);
    s.shots.add(mesh);
    b.shots.push({ x: mesh.position.x, z: mesh.position.z, vx: Math.cos(ang) * speed, vz: Math.sin(ang) * speed, life: enemy ? 2.2 : 1.5, dmg, enemy, mesh });
    from.ang = ang;
    if (enemy && b.scene3d.enemy.actions.attack) b.scene3d.enemy.setAnim('attack');
  }

  function removeBattleShot3D(b, i) {
    const s = b.scene3d;
    const shot = b.shots[i];
    if (s && shot && shot.mesh) {
      s.shots.remove(shot.mesh);
      shot.mesh.geometry.dispose();
      shot.mesh.material.dispose();
    }
    b.shots.splice(i, 1);
  }

  function battle3DLoop(ts) {
    const b = ui.battle;
    const s = b && b.scene3d;
    if (!b || !s || b.over) return;
    const dt = b.lastTs ? Math.min(0.05, (ts - b.lastTs) / 1000) : 0;
    b.lastTs = ts;
    const THREE = s.THREE;
    const p = b.player;
    const e = b.enemy;
    let mx = 0, mz = 0;
    if (b.keys['KeyA']) mx -= 1;
    if (b.keys['KeyD']) mx += 1;
    if (b.keys['KeyW']) mz -= 1;
    if (b.keys['KeyS']) mz += 1;
    const moving = mx !== 0 || mz !== 0;
    const len = Math.hypot(mx, mz) || 1;
    const dash = (b.keys['ShiftLeft'] || b.keys['ShiftRight']) ? 1.55 : 1;
    moveBattleFighter3D(p, (mx / len) * p.speed * dash * dt, (mz / len) * p.speed * dash * dt, b);
    p.ang = Math.atan2(b.aim.x - p.x, b.aim.z - p.z);
    s.player.root.position.set(p.x, 0, p.z);
    s.player.root.rotation.y = p.ang;
    s.player.setAnim(b.pointer.down ? 'attack' : (moving ? 'run' : 'idle'));
    if (p.cd > 0) p.cd -= dt;
    if (b.pointer.down && p.cd <= 0) { spawnBattleShot3D(b, p, false); p.cd = 0.16; }
    s.player.mixer && s.player.mixer.update(dt);

    const dx = p.x - e.x, dz = p.z - e.z;
    const dist = Math.hypot(dx, dz) || 1;
    const keep = 8;
    let ex = 0, ez = 0;
    if (dist > keep) { ex += dx / dist; ez += dz / dist; }
    else if (dist < 5.5) { ex -= dx / dist; ez -= dz / dist; }
    ex += (-dz / dist) * e.strafe * 0.7;
    ez += (dx / dist) * e.strafe * 0.7;
    if (Math.random() < 0.006) e.strafe = (Math.random() * 2 - 1);
    const enemyMoving = Math.abs(ex) + Math.abs(ez) > 0.05;
    moveBattleFighter3D(e, ex * e.speed * dt, ez * e.speed * dt, b);
    e.ang = Math.atan2(p.x - e.x, p.z - e.z);
    s.enemy.root.position.set(e.x, 0, e.z);
    s.enemy.root.rotation.y = e.ang;
    s.enemy.setAnim(enemyMoving ? 'run' : 'idle');
    if (e.cd > 0) e.cd -= dt;
    if (e.cd <= 0 && dist < 24) { spawnBattleShot3D(b, e, true); e.cd = Math.max(0.45, 1.15 - b.boss.level * 0.02); }
    s.enemy.mixer && s.enemy.mixer.update(dt);

    for (let i = b.shots.length - 1; i >= 0; i--) {
      const shot = b.shots[i];
      shot.x += shot.vx * dt;
      shot.z += shot.vz * dt;
      shot.life -= dt;
      shot.mesh.position.set(shot.x, 1.25, shot.z);
      let dead = shot.life <= 0 || Math.abs(shot.x) > b.bounds.x || Math.abs(shot.z) > b.bounds.z;
      if (!dead) {
        for (const o of b.obstacles) {
          if (shot.x > o.x - o.w / 2 && shot.x < o.x + o.w / 2 && shot.z > o.z - o.d / 2 && shot.z < o.z + o.d / 2) { dead = true; break; }
        }
      }
      if (!dead) {
        const target = shot.enemy ? p : e;
        if (Math.hypot(shot.x - target.x, shot.z - target.z) < target.r + 0.25) {
          if (shot.enemy) {
            b.playerHp = Math.max(0, b.playerHp - shot.dmg);
            b.feedback = 'Урон получен';
            b.feedbackType = 'bad';
            battleLog(b, 'В тебя попали: -' + Math.round(shot.dmg) + ' HP.');
          } else {
            b.bossHp = Math.max(0, b.bossHp - shot.dmg);
            b.feedback = 'Попадание!';
            b.feedbackType = 'good';
            battleLog(b, 'Попадание: -' + Math.round(shot.dmg) + ' HP врагу.');
          }
          dead = true;
          if (b.playerHp <= 0 || b.bossHp <= 0) {
            removeBattleShot3D(b, i);
            finishBattle(b.bossHp <= 0 && b.playerHp > 0);
            return;
          }
        }
      }
      if (dead) removeBattleShot3D(b, i);
    }

    if (b.cam === 'first') {
      s.camera.position.set(p.x, 1.65, p.z);
      s.camera.lookAt(new THREE.Vector3(b.aim.x, 1.35, b.aim.z));
      s.player.root.visible = false;
    } else {
      const dir = new THREE.Vector3(e.x - p.x, 0, e.z - p.z);
      if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
      dir.normalize();
      s.camera.position.lerp(new THREE.Vector3(p.x - dir.x * 8, 5.8, p.z - dir.z * 8), 0.12);
      s.camera.lookAt(new THREE.Vector3(p.x + dir.x * 4, 1.1, p.z + dir.z * 4));
      s.player.root.visible = true;
    }
    s.aimMarker.material.opacity = 0.55 + (Math.sin(ts / 180) + 1) * 0.2;
    updateAimFromPointer();
    drawBattle3D();
    b.hudTick += dt;
    if (b.hudTick > 0.18) { b.hudTick = 0; renderBattleModal(false); }
    ui.battleRAF = requestAnimationFrame(battle3DLoop);
  }

  function drawBattle3D() {
    const s = ui.battle && ui.battle.scene3d;
    if (!s) return;
    s.renderer.render(s.scene, s.camera);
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
    if (state.energy < 5) {
      showToast('Для удара нужно 5 энергии', 'bad');
      return;
    }
    ensureDaily();
    state.energy -= 5;
    state.raid.strikesUsed += 1;
    let damage = 24 + state.attrs.str * 2 + Math.floor(state.attrs.end * 1.5) + rnd(16);
    RAID_ALLIES.forEach((ally) => {
      damage += ally.min + rnd(ally.max - ally.min + 1);
    });
    state.raid.bossHp = Math.max(0, state.raid.bossHp - damage);
    state.raid.damage += damage;
    addLog('Рейд: отряд нанёс ' + damage + ' урона. Осталось ' + Math.max(0, 3 - state.raid.strikesUsed) + ' удара сегодня.');
    touchDay();
    gainXp(32, 'Удар по рейду', { quiet: true });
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
    state.sp += 2;
    addLog('Награда рейда получена: +300 XP и +2 очка навыков.');
    gainXp(300, 'Награда рейда');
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
    const name = input ? input.value.trim().slice(0, 24) : state.name;
    if (!name) {
      showToast(getLang() === 'en' ? 'Name cannot be empty' : 'Имя не может быть пустым', 'bad');
      return;
    }
    state.name = name;
    if (lang && (lang.value === 'ru' || lang.value === 'en')) state.settings.lang = lang.value;
    state.onboarded = true;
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
    localStorage.removeItem(SAVE_KEY);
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
    const name = input ? input.value.trim().slice(0, 24) : '';
    state.name = name || 'Оператор';
    state.onboarded = true;
    addLog('Система активирована. Оператор: ' + state.name + '.');
    saveState();
    closeModal();
    refresh();
    showToast('Система активирована', 'good');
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
    if (promo.type === 'admin') {
      state.adminInfinite = true;
      state.coins = Math.max(state.coins || 0, 999999);
      state.energy = state.maxEnergy;
      state.hp = state.maxHp;
      state.boosts.xp2 = Math.max(state.boosts.xp2 || 0, 99);
      state.boosts.str2 = Math.max(state.boosts.str2 || 0, 99);
      state.boosts.code2 = Math.max(state.boosts.code2 || 0, 99);
    }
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
    const matSuit = new THREE.MeshPhysicalMaterial({ color: suit, metalness: 0.25, roughness: 0.55, clearcoat: 0.15 });
    const matSuit2 = new THREE.MeshPhysicalMaterial({ color: suit2, metalness: 0.35, roughness: 0.45, clearcoat: 0.1 });
    const matSkin = new THREE.MeshPhysicalMaterial({ color: skin, metalness: 0.05, roughness: 0.6, clearcoat: 0.05 });
    const matHair = new THREE.MeshStandardMaterial({ color: hair, metalness: 0.1, roughness: 0.85 });
    const matGlow = new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 1.6, metalness: 0.2, roughness: 0.25 });
    const matDark = new THREE.MeshStandardMaterial({ color: 0x111722, metalness: 0.5, roughness: 0.35 });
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

    // Torso
    cap(0.28,0.42,matSuit, 0,1.62,0); // upper torso
    cap(0.24,0.24,matSuit2,0,1.20,0); // lower torso
    sph(0.30,matSuit2,0,1.05,0,1.15,0.75,1); // hips
    box(0.62,0.10,0.34,matDark,0,1.02,0); // belt
    box(0.10,0.08,0.06,matGlow,0,1.02,0.18); // belt buckle

    // Chest/shoulder armor detail
    sph(0.20,matSuit,-0.34,1.88,0,1,0.8,1);
    sph(0.20,matSuit, 0.34,1.88,0,1,0.8,1);
    box(0.18,0.42,0.06,matGlow,0,1.62,0.25,0,0,0); // chest core
    box(0.10,0.28,0.03,matSuit2,0,1.62,0.29);

    // Neck + head
    cap(0.10,0.10,matSkin,0,2.10,0);
    const head = sph(0.27,matSkin,0,2.45,0.02,1,1.05,0.95);
    // jaw
    sph(0.18,matSkin,0,2.28,0.08,1.05,0.6,1);
    // hair/helmet
    sph(0.285,matHair,0,2.52,-0.01,1,0.85,1);
    box(0.56,0.10,0.56,matSuit2,0,2.72,0);
    box(0.58,0.08,0.22,matSuit2,0,2.62,-0.18);
    // ears
    sph(0.05,matSkin,-0.27,2.42,0.02,0.5,1,0.8);
    sph(0.05,matSkin, 0.27,2.42,0.02,0.5,1,0.8);
    // eyes
    sph(0.045,matEye,-0.10,2.48,0.24,1,0.7,0.5);
    sph(0.045,matEye, 0.10,2.48,0.24,1,0.7,0.5);
    sph(0.022,matPupil,-0.10,2.47,0.27);
    sph(0.022,matPupil, 0.10,2.47,0.27);
    sph(0.015,new THREE.MeshStandardMaterial({color:glow,emissive:glow,emissiveIntensity:1.2}),-0.10,2.50,0.255,1,0.35,0.4);
    sph(0.015,new THREE.MeshStandardMaterial({color:glow,emissive:glow,emissiveIntensity:1.2}), 0.10,2.50,0.255,1,0.35,0.4);
    // brows/nose/mouth
    box(0.10,0.02,0.03,matHair,-0.10,2.56,0.24,-0.1,0,0.1);
    box(0.10,0.02,0.03,matHair, 0.10,2.56,0.24,-0.1,0,-0.1);
    box(0.05,0.09,0.06,matSkin,0,2.40,0.24,0.2,0,0);
    box(0.12,0.015,0.03,new THREE.MeshStandardMaterial({color:0x7a4f45,roughness:.8}),0,2.30,0.25);

    // Arms
    const arm = (side) => {
      const s = side; // -1 left, 1 right
      cap(0.11,0.36,matSuit, s*0.52,1.70,0, 0,0,s*0.18);
      sph(0.10,matSuit2, s*0.62,1.42,0);
      cap(0.095,0.34,matSuit2, s*0.70,1.16,0.03, 0,0,s*0.08);
      sph(0.09,matSkin, s*0.74,0.90,0.06);
      // hand
      box(0.10,0.14,0.08,matSkin, s*0.76,0.78,0.08,0,0,s*0.05);
      // glove/brace
      box(0.14,0.10,0.14,matDark, s*0.70,1.30,0.03,0,0,s*0.08);
    };
    arm(-1); arm(1);

    // Legs
    const leg = (side) => {
      const s = side;
      cap(0.14,0.42,matSuit2, s*0.20,0.72,0);
      sph(0.11,matSuit, s*0.20,0.42,0.02);
      cap(0.12,0.40,matSuit, s*0.20,0.14,0.03);
      // boot
      box(0.20,0.16,0.34,matDark, s*0.20,-0.14,0.08);
      box(0.22,0.05,0.38,matSuit2, s*0.20,-0.20,0.10);
    };
    leg(-1); leg(1);

    // Backpack/gear
    box(0.36,0.44,0.18,matDark,0,1.58,-0.28);
    box(0.28,0.10,0.08,matSuit2,0,1.80,-0.34);

    // Unique prop per fighter
    if (f.id === 'ronin') {
      // katana on back
      box(0.05,1.45,0.05,matDark,0.42,1.55,-0.22,0.18,0,-0.35);
      box(0.14,0.06,0.16,matSuit,0.34,0.90,-0.15,0.18,0,-0.35);
      box(0.06,0.55,0.02,new THREE.MeshStandardMaterial({color:0xcfd8e6,metalness:.8,roughness:.2}),0.52,1.92,-0.30,0.18,0,-0.35);
    } else if (f.id === 'nova') {
      sph(0.22, new THREE.MeshPhysicalMaterial({color:glow,emissive:glow,emissiveIntensity:1.0,transparent:true,opacity:.35,roughness:.1,metalness:.1}), -0.86,1.30,0.20);
      cap(0.03,0.65,matGlow,-0.84,1.28,0.10,0.35,0,0.1);
      box(0.18,0.18,0.06,matDark,-0.78,0.86,0.12);
    } else if (f.id === 'brick') {
      box(0.50,0.32,0.52,matDark,-0.92,1.55,0);
      box(0.50,0.32,0.52,matDark, 0.92,1.55,0);
      box(0.54,0.08,0.56,matSuit2,-0.92,1.74,0);
      box(0.54,0.08,0.56,matSuit2, 0.92,1.74,0);
    } else if (f.id === 'glitch') {
      box(0.80,0.06,0.36,matSuit2,0,2.05,-0.35);
      box(0.06,0.62,0.06,matGlow,-0.90,1.42,0.05,0,0,0.05);
      box(0.30,0.06,0.30,matGlow,-0.90,1.76,0.05);
      box(0.10,0.10,0.10,matGlow,0.34,1.35,0.24);
    } else if (f.id === 'mira') {
      box(0.36,0.46,0.24,matDark,-0.05,1.22,-0.36);
      box(0.16,0.04,0.02,matGlow,-0.05,1.30,-0.23);
      box(0.04,0.16,0.02,matGlow,-0.05,1.30,-0.23);
      cap(0.03,0.25,matGlow,0.78,1.05,0.15,0.2,0,-0.2);
    } else if (f.id === 'shade') {
      // cloak
      box(1.0,1.0,0.08,matSuit2,0,1.45,-0.34,0.12,0,0);
      box(0.08,0.95,0.08,matDark,0.90,1.35,-0.02,0.15,0,-0.28);
      box(0.26,0.05,0.05,matGlow,0.94,0.92,0.05,0.15,0,-0.28);
      sph(0.32,matSuit2,0,2.52,-0.04,1.05,0.9,1.05);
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

  function mountFighter3D(container, f) {
    disposeViewer();
    if (!container) return;
    const mountId = ++fighter3d.mountId;
    container.innerHTML = '<div class="model-loading">Загрузка 3D-модели...</div>';
    Promise.all([loadThree(), loadFighterModel(f.modelUrl || MODEL_URL)]).then(([libs, gltf]) => {
      const { THREE, SkeletonUtils } = libs;
      if (!container.isConnected || mountId !== fighter3d.mountId) return;
      container.innerHTML = '';
      const width = container.clientWidth || 420;
      const height = container.clientHeight || 360;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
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

      const model = SkeletonUtils.clone(gltf.scene);
      const mixer = prepareAnimatedModel(THREE, model, gltf, 1.8 * (f.modelScale || 1));
      tintModel(model, f, THREE);
      scene.add(model);

      const st = { yaw: Math.PI * 0.85, pitch: 0.12, dist: 3.8, dragging:false, px:0, py:0, targetY: 0.95 };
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
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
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
      const st = { yaw: Math.PI*0.85, pitch:0.12, dist:3.8, dragging:false, px:0, py:0, targetY:1.15 };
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
        '<span class="fighter-pick-tag">' + (sel?'В БОЮ':(o?'ОТКРЫТ':x.price+'💰')) + '</span></button>';
    }).join('');
    const canBuy = (state.coins || 0) >= f.price;
    const action = selected
      ? '<button class="btn" type="button" disabled>Уже выбран</button>'
      : owned
        ? '<button class="btn primary" type="button" data-act="select-fighter" data-id="' + f.id + '">Выбрать бойца</button>'
        : '<button class="btn primary" type="button" data-act="buy-fighter" data-id="' + f.id + '" ' + (canBuy ? '' : 'disabled') + '>' + (canBuy ? 'Купить за ' + f.price + ' 💰' : 'Нужно ' + f.price + ' 💰') + '</button>';
    $('#view-fighter').innerHTML = '<div class="page-head"><div><p class="kicker">АНГАР БОЙЦОВ</p><h2>Боец</h2><p>У каждого бойца своя 3D-модель и силуэт: штурмовик, разведчица, экзоскелет, дрон, медскафандр и теневая фигура. Крути мышью и смотри со всех сторон.</p></div>' +
      '<div class="head-meta"><span class="chip amber">МОНЕТЫ ' + (state.coins || 0) + '</span><span class="chip cyan">' + esc(activeFighter().name) + '</span></div></div>' +
      '<section class="fighter-hangar"><div class="fighter-list">' + list + '</div>' +
      '<div class="fighter-stage"><div class="stage-top"><span class="chip">3D-МОДЕЛЬ</span><span class="chip cyan">' + esc(f.bonus.label) + '</span></div>' +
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
      '<p class="lead">Модель: ' + esc(f.modelName || 'Боец') + ' · Бонус: ' + esc(f.bonus.label) + '</p>' +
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
      return '<article class="fighter-card ' + (selected ? 'selected' : '') + '"><div class="fighter-skin" style="background:' + f.skin + '"><span class="fighter-icon" style="color:' + f.color + '">' + f.icon + '</span><span class="fighter-badge">' + (selected ? 'ВЫБРАН' : owned ? 'ОТКРЫТ' : 'ЗАКРЫТ') + '</span></div>' +
        '<div class="fighter-body"><h4>' + esc(f.name) + '</h4><p class="fighter-bonus">Бонус: ' + esc(f.bonus.label) + '</p>' +
        '<p class="fighter-story ' + (f.align==='bad'?'bad':'good') + '"><b>' + (f.align==='bad'?(getLang()==='en'?'Dark path:':'Путь тени:'):(getLang()==='en'?'Hero path:':'Путь героя:')) + '</b> ' + esc(f.story || f.storyGood || f.storyBad || '') + '</p>' +
        '<div class="shop-meta"><span class="chip amber">' + (f.price === 0 ? 'БЕСПЛАТНО' : '💰 ' + f.price) + '</span></div></div>' +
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
    if (action === 'ex-camera') openCameraCheck();
    if (action === 'ex-count') {
      if (!ui.workout) return;
      const exercise = EXERCISES.find((item) => item.id === ui.workout.id);
      if (exercise && cameraSupported(exercise.id)) return;
      ui.workout.count = Math.max(0, ui.workout.count + Number(element.dataset.delta || 0));
      const input = $('#repCount');
      if (input) input.value = ui.workout.count;
    }
    if (action === 'ex-timer') {
      const exercise = ui.workout && EXERCISES.find((item) => item.id === ui.workout.id);
      if (exercise && cameraSupported(exercise.id)) return;
      toggleExerciseTimer();
    }
    if (action === 'ex-timer-reset') {
      if (!ui.workout) return;
      const exercise = EXERCISES.find((item) => item.id === ui.workout.id);
      if (exercise && cameraSupported(exercise.id)) return;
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
    if (action === 'battle-view') {
      setBattleView(element.dataset.view === 'first' ? 'first' : 'third');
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
    if (action === 'quiz-start') startQuiz();
    if (action === 'quiz-answer') answerQuiz(Number(element.dataset.index));
    if (action === 'quiz-next') nextQuiz();
    if (action === 'start-boss') startBoss(element.dataset.id);
    // legacy battle actions removed (now realtime shooter)
    if (action === 'raid-strike') strikeRaid();
    if (action === 'raid-claim') claimRaid();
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
      const form = event.target.closest('[data-form="add-habit"]');
      if (!form) return;
      event.preventDefault();
      const input = form.querySelector('input[name="habit"]');
      addHabit(input ? input.value : '');
    });

    document.addEventListener('change', (event) => {
      const input = event.target.closest('[data-import="save"]');
      if (!input || !input.files || !input.files[0]) return;
      importSave(input.files[0]);
    });

    document.addEventListener('keydown', (event) => {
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
    ensureFlame();
    state.level = clamp(Math.floor(Number(state.level) || 1), 1, MAX_LEVEL);
    if (state.level >= MAX_LEVEL) state.xp = 0;
    ensureDaily();
    ensureRaid();
    ensureCode();
    checkAchievements();
    applyI18n();
    bindEvents();
    const hash = (window.location.hash || '').replace('#', '');
    const allowed = ['hub', 'train', 'learn', 'boss', 'raid', 'habits', 'shop', 'fighter', 'pass'];
    ui.view = allowed.includes(hash) ? hash : 'hub';
    renderHeader();
    renderView(ui.view);
    saveState();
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
