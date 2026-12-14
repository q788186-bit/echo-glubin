(() => {
  'use strict';

  const SAVE_KEY = 'sistema_rosta_save_v1';
  const PASS_STEP = 160;
  const MAX_LEVEL = 100;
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
    }
  ];

  const DECKS = {
    en: {
      code: 'EN',
      name: 'English',
      words: [
        { word: 'growth', translation: 'рост', example: 'Small steps create real growth.' },
        { word: 'habit', translation: 'привычка', example: 'A habit is stronger than motivation.' },
        { word: 'strength', translation: 'сила', example: 'Strength begins with consistency.' },
        { word: 'mind', translation: 'разум', example: 'Train the mind like a muscle.' },
        { word: 'challenge', translation: 'испытание', example: 'Every challenge leaves a lesson.' },
        { word: 'progress', translation: 'прогресс', example: 'Progress is measured in days, not hours.' },
        { word: 'focus', translation: 'концентрация', example: 'Focus on the next small action.' },
        { word: 'knowledge', translation: 'знание', example: 'Knowledge grows when you use it.' },
        { word: 'courage', translation: 'смелость', example: 'Courage is action despite fear.' },
        { word: 'patience', translation: 'терпение', example: 'Patience protects long-term progress.' }
      ]
    },
    es: {
      code: 'ES',
      name: 'Español',
      words: [
        { word: 'crecimiento', translation: 'рост', example: 'El crecimiento requiere paciencia.' },
        { word: 'hábito', translation: 'привычка', example: 'Un hábito pequeño cambia el día.' },
        { word: 'fuerza', translation: 'сила', example: 'La fuerza se construye cada día.' },
        { word: 'mente', translation: 'разум', example: 'La mente también necesita descanso.' },
        { word: 'desafío', translation: 'испытание', example: 'Cada desafío enseña algo.' },
        { word: 'progreso', translation: 'прогресс', example: 'El progreso no siempre es visible.' },
        { word: 'enfoque', translation: 'концентрация', example: 'El enfoque vence la distracción.' },
        { word: 'conocimiento', translation: 'знание', example: 'El conocimiento se comparte.' },
        { word: 'valor', translation: 'смелость', example: 'El valor empieza con un paso.' },
        { word: 'paciencia', translation: 'терпение', example: 'La paciencia también es disciplina.' }
      ]
    }
  };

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

  function xpNeeded(level) {
    return 100 + (level - 1) * 45;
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
      attrs: { str: 1, end: 1, mind: 1, code: 1, lang: 1, dis: 1 },
      stats: { workouts: 0, reps: 0, challenges: 0, words: 0, bosses: 0, habits: 0, raids: 0 },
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
      settings: {}
    };
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      const saved = JSON.parse(raw);
      return {
        ...base,
        ...saved,
        attrs: { ...base.attrs, ...(saved.attrs || {}) },
        stats: { ...base.stats, ...(saved.stats || {}) },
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
    } catch (error) {
      return base;
    }
  }

  let state = loadState();
  const ui = {
    view: 'hub',
    trainCat: 'all',
    learnTab: 'code',
    deck: 'en',
    langReveal: false,
    quiz: null,
    battle: null,
    workout: null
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
    state.passXp = (state.passXp || 0) + amount;
    let levelUps = 0;
    if (state.level < MAX_LEVEL) {
      state.xp += amount;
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
    if (!options.quiet) showToast('+' + amount + ' XP · ' + reason);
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

  function todayWord() {
    const deck = DECKS[ui.deck];
    const index = hashStr(todayKey() + ui.deck) % deck.words.length;
    return deck.words[index];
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
    $('#energyText').textContent = state.energy + ' / ' + state.maxEnergy;
    $('#energyBar').firstElementChild.style.width = energyPct + '%';
    $('#streakText').textContent = state.streak + ' дн.';
    const flameText = $('#flameText');
    if (flameText) flameText.textContent = String(state.flame.count);
  }

  function renderView(view) {
    const target = view || ui.view;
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
    if (target === 'pass') renderPass();
  }

  function refresh() {
    renderHeader();
    renderView(ui.view);
    saveState();
  }

  function switchView(view) {
    const allowed = ['hub', 'train', 'learn', 'boss', 'raid', 'habits', 'pass'];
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
        '<div class="ex-top"><span class="ex-sym">' + exercise.sym + '</span><span class="chip">' + exercise.catName + '</span></div>' +
        '<h4>' + esc(exercise.name) + '</h4><p>' + esc(exercise.desc) + '</p>' +
        '<div class="ex-meta"><span>' + exercise.target + ' ' + exercise.unit + '</span><span>+' + exercise.xp + ' XP</span><span>' + exercise.energy + ' ЭН.</span></div>' +
        '<button class="btn ' + (isDone ? '' : 'primary') + '" type="button" data-act="start-exercise" data-id="' + exercise.id + '" ' + (isDone || lowEnergy ? 'disabled' : '') + '>' + (isDone ? 'Зачтено сегодня' : lowEnergy ? 'Мало энергии' : 'Начать') + '</button>' +
        '</article>';
    }).join('');
    $('#view-train').innerHTML = '<div class="page-head"><div><p class="kicker">ФИЗИЧЕСКИЙ ПРОТОКОЛ</p><h2>Тренировка</h2><p>Одно упражнение засчитывается один раз в день. Выполняй движения честно, следи за техникой и останавливайся при боли.</p></div>' +
      '<div class="head-meta"><span class="chip amber">ЭНЕРГИЯ ' + state.energy + ' / ' + state.maxEnergy + '</span><span class="chip cyan">СЕГОДНЯ ' + done + '</span></div></div>' +
      '<div class="summary-strip"><div class="summary-card"><span>ЭНЕРГИЯ</span><b>' + state.energy + '</b></div><div class="summary-card"><span>ПОВТОРЕНИЙ ВСЕГО</span><b>' + formatNumber(state.stats.reps) + '</b></div><div class="summary-card"><span>ТРЕНИРОВОК</span><b>' + state.stats.workouts + '</b></div><div class="summary-card"><span>СЕРИЯ</span><b>' + state.streak + ' дн.</b></div></div>' +
      '<div class="tabs">' + cats.map((cat) => '<button class="tab ' + (ui.trainCat === cat.id ? 'active' : '') + '" type="button" data-act="train-cat" data-cat="' + cat.id + '">' + cat.label + '</button>').join('') + '</div>' +
      '<div class="exercise-grid">' + cards + '</div>' +
      '<div class="note">Отжимания и приседания можно масштабировать под свой уровень: засчитывается фактическое количество. Полная норма даёт характеристику, частичная — пропорциональный опыт.</div>';
  }

  function renderLearn() {
    ensureDaily();
    const tabs = '<div class="tabs"><button class="tab ' + (ui.learnTab === 'code' ? 'active' : '') + '" type="button" data-act="learn-tab" data-tab="code">Код и задачи</button><button class="tab ' + (ui.learnTab === 'lang' ? 'active' : '') + '" type="button" data-act="learn-tab" data-tab="lang">Языки</button></div>';
    if (ui.learnTab === 'lang') {
      const deck = DECKS[ui.deck];
      const word = todayWord();
      const known = state.wordsKnown.includes(ui.deck + ':' + word.word);
      const deckButtons = Object.keys(DECKS).map((key) => '<button class="deck ' + (ui.deck === key ? 'active' : '') + '" type="button" data-act="deck-select" data-deck="' + key + '">' + DECKS[key].code + ' · ' + DECKS[key].name + '</button>').join('');
      const vocab = deck.words.map((item) => {
        const isKnown = state.wordsKnown.includes(ui.deck + ':' + item.word);
        return '<button class="vocab-item ' + (isKnown ? 'known' : '') + '" type="button" data-act="know-word" data-deck="' + ui.deck + '" data-word="' + esc(item.word) + '"><b>' + esc(item.word) + '</b><span>' + (isKnown ? 'изучено' : 'открыть') + '</span></button>';
      }).join('');
      $('#view-learn').innerHTML = '<div class="page-head"><div><p class="kicker">ЯЗЫКОВОЙ МОДУЛЬ</p><h2>Знания</h2><p>Слова и задачи превращаются в реальные навыки. Ежедневное слово меняется каждый день.</p></div>' +
        '<div class="head-meta"><span class="chip amber">СЛОВ ИЗУЧЕНО ' + state.stats.words + '</span><span class="chip cyan">ЯЗЫК ' + state.attrs.lang + '</span></div></div>' +
        tabs +
        '<div class="lang-hero"><section class="lang-card"><div class="deck-list">' + deckButtons + '</div><p class="kicker" style="margin-top:18px">СЛОВО ДНЯ · ' + deck.code + '</p><div class="word">' + esc(word.word) + '</div>' +
        '<div class="translation">' + (ui.langReveal ? esc(word.translation) : '••••••') + '</div>' +
        '<div class="example">' + (ui.langReveal ? esc(word.example) : 'Открой перевод, произнеси слово вслух и составь свою фразу.') + '</div>' +
        '<div class="hero-actions"><button class="btn" type="button" data-act="reveal-word">' + (ui.langReveal ? 'Скрыть перевод' : 'Показать перевод') + '</button>' +
        '<button class="btn primary" type="button" data-act="know-word" data-deck="' + ui.deck + '" data-word="' + esc(word.word) + '" ' + (known ? 'disabled' : '') + '>' + (known ? 'Слово изучено' : 'Знаю слово') + '</button>' +
        '<button class="btn violet" type="button" data-act="quiz-start">Мини-квиз</button></div></section>' +
        '<section class="panel panel-pad"><div class="panel-head" style="padding:0"><h3>Колода ' + deck.code + '</h3><span>' + deck.words.length + ' СЛОВ</span></div>' +
        '<div class="vocab">' + vocab + '</div><div class="note">Нажми на слово, чтобы отметить его изученным. За каждое новое слово начисляется опыт.</div></section></div>';
      return;
    }

    const solved = state.daily.challenges.length;
    const cards = CHALLENGES.map((challenge) => {
      const done = challengeDoneToday(challenge.id);
      return '<article class="challenge ' + (done ? 'done' : '') + '"><div class="challenge-top"><h4>' + esc(challenge.title) + '</h4><span class="chip violet">' + challenge.lang + '</span></div>' +
        '<p>' + esc(challenge.desc) + '</p><div class="challenge-meta"><span class="chip">' + esc(challenge.task || 'Проверка конструкции') + '</span><span class="chip cyan">+' + challenge.xp + ' XP</span></div>' +
        '<button class="btn ' + (done ? '' : 'primary') + '" type="button" data-act="open-challenge" data-id="' + challenge.id + '" ' + (done ? 'disabled' : '') + '>' + (done ? 'Решено сегодня' : 'Открыть задачу') + '</button></article>';
    }).join('');
    $('#view-learn').innerHTML = '<div class="page-head"><div><p class="kicker">МОДУЛЬ КОДА</p><h2>Знания</h2><p>JavaScript проверяется реальными тестами в изолированном worker. Python, HTML, CSS и SQL проверяются по ключевым конструкциям.</p></div>' +
      '<div class="head-meta"><span class="chip amber">РЕШЕНО СЕГОДНЯ ' + solved + '</span><span class="chip cyan">КОД ' + state.attrs.code + '</span></div></div>' + tabs +
      '<div class="summary-strip"><div class="summary-card"><span>ВСЕГО ЗАДАЧ</span><b>' + state.stats.challenges + '</b></div><div class="summary-card"><span>ДО УРОВНЯ</span><b>' + (state.level >= MAX_LEVEL ? 'МАКС' : (xpNeeded(state.level) - Math.floor(state.xp)) + ' XP') + '</b></div><div class="summary-card"><span>ПРОПУСК</span><b>' + formatNumber(state.passXp) + '</b></div><div class="summary-card"><span>ЯЗЫК</span><b>' + state.attrs.lang + '</b></div></div>' +
      '<div class="challenge-grid">' + cards + '</div><div class="note">Задачи можно повторять в разные дни. Прогресс сохраняется локально в браузере.</div>';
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
        '<button class="btn ' + (won ? '' : 'danger') + '" type="button" data-act="start-boss" data-id="' + boss.id + '" ' + (!unlocked || won ? 'disabled' : '') + '>' + (won ? 'Повержен' : unlocked ? 'В бой' : 'Нужен ур. ' + boss.level) + '</button></article>';
    }).join('');
    $('#view-boss').innerHTML = '<div class="page-head"><div><p class="kicker">ПРОТОКОЛ ИСПЫТАНИЙ</p><h2>Стражи</h2><p>Каждый страж проверяет код, язык и логику. Правильный ответ наносит урон, ошибка открывает контратаку.</p></div>' +
      '<div class="head-meta"><span class="chip cyan">ПОВЕРЖЕНО ' + defeated + ' / ' + BOSSES.length + '</span><span class="chip amber">HP ' + Math.ceil(state.hp) + ' / ' + state.maxHp + '</span></div></div>' +
      '<div class="summary-strip"><div class="summary-card"><span>СТРАЖЕЙ ПОВЕРЖЕНО</span><b>' + defeated + '</b></div><div class="summary-card"><span>СЛЕДУЮЩИЙ</span><b>' + esc(next.name.split(' ').slice(-1)[0]) + '</b></div><div class="summary-card"><span>УРОВЕНЬ</span><b>' + state.level + ' / ' + MAX_LEVEL + '</b></div><div class="summary-card"><span>СИЛА / КОД</span><b>' + state.attrs.str + ' / ' + state.attrs.code + '</b></div></div>' +
      '<div class="boss-grid">' + cards + '</div><div class="note">Бой стоит 3 энергии. Победа даёт опыт, очки характеристик и запись в журнал. Проигрыш не отнимает прогресс, но HP останется низким.</div>';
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
      : '<button class="btn primary" type="button" data-act="raid-strike" ' + (canStrike ? '' : 'disabled') + '>' + (strikesLeft <= 0 ? 'Удары на сегодня исчерпаны' : state.energy < 5 ? 'Нужно 5 энергии' : 'Ударить · 5 энергии') + '</button>';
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

  function openModal(html) {
    const root = $('#modalRoot');
    $('#modalBody').innerHTML = html;
    root.classList.remove('hidden');
    document.body.classList.add('modal-open');
    const first = root.querySelector('input, textarea, button');
    if (first) window.setTimeout(() => first.focus(), 50);
  }

  function closeModal() {
    const root = $('#modalRoot');
    if (root) root.classList.add('hidden');
    document.body.classList.remove('modal-open');
    if (ui.workout && ui.workout.timerId) {
      clearInterval(ui.workout.timerId);
    }
  }

  function openSettings() {
    openModal('<h2 id="modalTitle">Настройки системы</h2><p class="lead">Имя, резервная копия и сброс локального прогресса.</p>' +
      '<div class="field"><label for="settingsName">Имя оператора</label><input id="settingsName" maxlength="24" value="' + esc(state.name) + '"></div>' +
      '<div class="form-actions"><button class="btn primary" type="button" data-act="save-settings">Сохранить имя</button><button class="btn" type="button" data-act="export-save">Экспорт</button></div>' +
      '<h3>Импорт прогресса</h3><input type="file" accept="application/json" data-import="save">' +
      '<div class="modal-note">Файл сохранения содержит только игровые данные. Секреты и пароли сюда не попадают.</div>' +
      '<h3>Опасная зона</h3><div class="form-actions"><button class="btn danger" type="button" data-act="reset-save">Сбросить прогресс</button></div>');
  }

  function openOnboarding() {
    openModal('<div class="onboard-logo"><div class="hex"></div><h2>СИСТЕМА РОСТА</h2><p>ПРОТОКОЛ РЕАЛЬНОГО ПРОГРЕССА</p></div>' +
      '<p class="lead">Система связывает реальные действия с игровым прогрессом. Тренировки, код, языки и привычки дают опыт. Задания проверяют знания и дисциплину.</p>' +
      '<div class="field"><label for="onboardName">Как тебя называть?</label><input id="onboardName" maxlength="24" placeholder="Оператор" value="' + esc(state.name === 'Оператор' ? '' : state.name) + '"></div>' +
      '<div class="form-actions"><button class="btn primary" type="button" data-act="start-system">Активировать систему</button><button class="btn ghost" type="button" data-act="close-modal">Позже</button></div>' +
      '<div class="modal-note">Вся игра работает локально. Прогресс хранится в этом браузере и не отправляется на сервер.</div>');
  }

  function formatSeconds(value) {
    const total = Math.max(0, Math.floor(value || 0));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return minutes + ':' + String(seconds).padStart(2, '0');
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
    return state.raid.bossHp > 0 && state.raid.strikesUsed < 3 && state.energy >= 5;
  }

  function openExercise(id) {
    ensureDaily();
    const exercise = EXERCISES.find((item) => item.id === id);
    if (!exercise) return;
    if (exerciseDoneToday(id)) {
      showToast('Это упражнение уже зачтено сегодня');
      return;
    }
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
      timerId: 0
    };
    const controls = exercise.timed
      ? '<div class="timer-row"><b id="timerText">0:00</b><button class="btn primary" type="button" data-act="ex-timer">Старт</button><button class="btn" type="button" data-act="ex-timer-reset">Сброс</button></div>' +
        '<div class="note">Таймер идёт в реальном времени. Засчитывается фактическое время. Цель: ' + exercise.target + ' секунд.</div>'
      : '<div class="counter"><button type="button" data-act="ex-count" data-delta="-1" aria-label="Минус один">−</button><input id="repCount" value="0" readonly aria-label="Количество повторений"><button type="button" data-act="ex-count" data-delta="1" aria-label="Плюс один">+</button></div>' +
        '<div class="note">Отмечай только реально выполненные повторения. Цель: ' + exercise.target + '. Полная норма даёт характеристику.</div>';
    openModal('<h2 id="modalTitle">' + esc(exercise.name) + '</h2><p class="lead">' + esc(exercise.desc) + '</p>' +
      '<div class="workout-stats"><div class="workout-stat"><span>ЦЕЛЬ</span><b>' + exercise.target + '</b></div><div class="workout-stat"><span>ОПЫТ</span><b>+' + exercise.xp + '</b></div><div class="workout-stat"><span>ЭНЕРГИЯ</span><b>−' + exercise.energy + '</b></div></div>' +
      controls +
      '<div class="form-actions"><button class="btn primary" type="button" data-act="ex-claim">Зачесть результат</button></div>');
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
    const amount = exercise.timed ? Math.floor(workout.elapsed) : workout.count;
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
    state.daily.exercises.push(exercise.id);
    state.hp = Math.min(state.maxHp, state.hp + (ratio >= 1 ? 7 : 2));
    if (ratio >= 1) state.attrs[exercise.stat] += 1;
    touchDay();
    addLog(exercise.name + ': ' + amount + ' ' + exercise.unit + '. +' + xp + ' XP.');
    gainXp(xp, exercise.name);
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
        data.tests.forEach(function (pair) {
          var input = pair[0];
          var expected = pair[1];
          try {
            var actual = fn(input);
            var pass = JSON.stringify(actual) === JSON.stringify(expected);
            details.push({
              input: JSON.stringify(input),
              expected: JSON.stringify(expected),
              actual: JSON.stringify(actual),
              pass: pass
            });
            if (!pass) errors.push('Для ' + JSON.stringify(input) + ' ожидалось ' + JSON.stringify(expected) + ', получено ' + JSON.stringify(actual));
          } catch (error) {
            errors.push('Для ' + JSON.stringify(input) + ': ' + error.message);
          }
        });
        self.postMessage({ ok: errors.length === 0, errors: errors, details: details });
      } catch (error) {
        self.postMessage({ ok: false, errors: ['Ошибка выполнения: ' + error.message] });
      }
    };
  }

  function openChallenge(id) {
    const challenge = CHALLENGES.find((item) => item.id === id);
    if (!challenge) return;
    if (challengeDoneToday(id)) {
      showToast('Эта задача уже решена сегодня');
      return;
    }
    ui.challenge = id;
    const detail = challenge.tests ? 'Название функции: ' + challenge.fnName + '. Результат проверяется автоматическими тестами.' : 'Задача проверяется по ключевым конструкциям.';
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
    if (challengeDoneToday(challenge.id)) return false;
    state.daily.challenges.push(challenge.id);
    state.stats.challenges += 1;
    state.attrs.code += 1;
    touchDay();
    addLog('Задача «' + challenge.title + '» решена. +' + challenge.xp + ' XP.');
    gainXp(challenge.xp, 'Задача: ' + challenge.title);
    saveState();
    renderHeader();
    renderView(ui.view);
    return true;
  }

  function runChallenge() {
    const challenge = CHALLENGES.find((item) => item.id === ui.challenge);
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
        const button = $('#runChallengeBtn');
        if (button) button.disabled = true;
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
        const button = $('#runChallengeBtn');
        if (button) button.disabled = true;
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
    if (state.stats.words % 5 === 0) {
      state.attrs.lang += 1;
      addLog('Языковой навык вырос до ' + state.attrs.lang + '.');
    }
    if (!options.silent) {
      touchDay();
      addLog('Изучено слово «' + word + '».');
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

  function startBoss(id) {
    ensureDaily();
    const boss = BOSSES.find((item) => item.id === id);
    if (!boss) return;
    if (bossDefeated(id)) {
      showToast('Этот страж уже повержен');
      return;
    }
    if (!bossUnlocked(boss)) {
      showToast('Нужен уровень ' + boss.level, 'bad');
      return;
    }
    if (state.energy < 3) {
      showToast('Для боя нужно 3 энергии', 'bad');
      return;
    }
    state.energy -= 3;
    ui.battle = {
      bossId: id,
      boss,
      questions: shuffled(boss.questions),
      questionIndex: 0,
      bossHp: boss.hp,
      bossMaxHp: boss.hp,
      playerHp: Math.max(1, Math.ceil(state.hp)),
      playerMaxHp: state.maxHp,
      selected: null,
      answered: false,
      feedback: '',
      feedbackType: '',
      over: false,
      win: false,
      rewarded: false,
      log: ['Бой начался. Энергия −3.']
    };
    touchDay();
    addLog('Начался бой со стражем «' + boss.name + '».');
    saveState();
    renderHeader();
    renderView(ui.view);
    renderBattleModal();
  }

  function renderBattleModal() {
    const battle = ui.battle;
    if (!battle) return;
    const bossPct = clamp((battle.bossHp / battle.bossMaxHp) * 100, 0, 100);
    const playerPct = clamp((battle.playerHp / battle.playerMaxHp) * 100, 0, 100);
    const question = battle.questions[battle.questionIndex];
    const options = question.options.map((option, index) => {
      let cls = 'option';
      if (battle.answered) {
        if (index === question.answer) cls += ' correct';
        else if (index === battle.selected) cls += ' wrong';
      }
      return '<button class="' + cls + '" type="button" data-act="battle-answer" data-index="' + index + '" ' + (battle.answered ? 'disabled' : '') + '>' + esc(option) + '</button>';
    }).join('');
    const questionBlock = battle.over
      ? '<div class="battle-result ' + (battle.win ? '' : 'lose') + '"><h3>' + (battle.win ? 'СТРАЖ ПОВЕРЖЕН' : 'БОЙ ПРОИГРАН') + '</h3><p>' + (battle.win ? 'Ты выдержал испытание. Награда зачислена: +' + battle.boss.xp + ' XP, +2 очка навыков, +1 сила и +1 код.' : 'Страж отбросил тебя, но прогресс сохранён. Восстанови HP и попробуй снова.') + '</p><button class="btn primary" type="button" data-act="close-modal">Закрыть</button></div>'
      : '<div class="question-box"><div class="q-label">ВОПРОС ' + (battle.questionIndex + 1) + ' · ' + battle.boss.name.toUpperCase() + '</div><h4>' + esc(question.q) + '</h4><div class="options">' + options + '</div></div>' +
        (battle.feedback ? '<div class="battle-feedback ' + battle.feedbackType + '">' + esc(battle.feedback) + '</div>' : '') +
        '<div class="battle-actions">' + (battle.answered ? '<button class="btn primary" type="button" data-act="battle-next">Следующий вопрос</button>' : '') + '<button class="btn ghost" type="button" data-act="close-modal">Покинуть бой</button></div>';
    const log = battle.log.map((line) => '<li>' + esc(line) + '</li>').join('');
    openModal('<div class="battle"><div class="battle-top"><div class="battle-boss"><span class="battle-sym">' + battle.boss.sym + '</span><div><h3>' + esc(battle.boss.name) + '<small>УР. ' + battle.boss.level + ' · АТК ' + battle.boss.atk + '</small></h3></div></div>' +
      '<div class="battle-bars"><div><div class="battle-bar-label"><span>HP СТРАЖА</span><span>' + battle.bossHp + ' / ' + battle.bossMaxHp + '</span></div><div class="battle-bar"><i style="width:' + bossPct + '%"></i></div></div>' +
      '<div><div class="battle-bar-label"><span>ТВОЙ HP</span><span>' + Math.ceil(battle.playerHp) + ' / ' + battle.playerMaxHp + '</span></div><div class="battle-bar player"><i style="width:' + playerPct + '%"></i></div></div></div></div>' +
      questionBlock + '<ul class="battle-log">' + log + '</ul></div>');
  }

  function answerBattle(index) {
    const battle = ui.battle;
    if (!battle || battle.answered || battle.over) return;
    const question = battle.questions[battle.questionIndex];
    const correct = index === question.answer;
    battle.selected = index;
    battle.answered = true;
    if (correct) {
      const damage = 12 + state.attrs.str * 2 + state.attrs.code * 2 + Math.floor(state.level * 1.5) + rnd(9);
      battle.bossHp = Math.max(0, battle.bossHp - damage);
      battle.log.unshift('Ты нанёс ' + damage + ' урона. Верный ответ.');
      battle.feedback = 'Верно. ' + question.why;
      battle.feedbackType = 'good';
      if (battle.bossHp <= 0) {
        finishBattle(true);
      } else {
        const counter = Math.max(1, Math.floor(battle.boss.atk * 0.45));
        battle.playerHp = Math.max(0, battle.playerHp - counter);
        battle.log.unshift('Страж контратаковал на ' + counter + ' урона.');
        if (battle.playerHp <= 0) finishBattle(false);
      }
    } else {
      const counter = battle.boss.atk + rnd(5);
      battle.playerHp = Math.max(0, battle.playerHp - counter);
      battle.log.unshift('Ошибка. Страж нанёс ' + counter + ' урона.');
      battle.feedback = 'Ошибка. ' + question.why;
      battle.feedbackType = 'bad';
      if (battle.playerHp <= 0) finishBattle(false);
    }
    renderBattleModal();
  }

  function finishBattle(win) {
    const battle = ui.battle;
    if (!battle || battle.over) return;
    battle.over = true;
    battle.win = win;
    state.hp = Math.max(1, Math.min(state.maxHp, Math.ceil(battle.playerHp)));
    if (win) {
      if (!battle.rewarded) {
        battle.rewarded = true;
        state.bosses[battle.boss.id] = { defeated: true, date: todayKey() };
        state.stats.bosses += 1;
        state.sp += 2;
        state.attrs.str += 1;
        state.attrs.code += 1;
        state.hp = Math.min(state.maxHp, state.hp + 10);
        addLog('Страж «' + battle.boss.name + '» повержен.');
        gainXp(battle.boss.xp, 'Страж: ' + battle.boss.name);
        showToast('Страж повержен. Награда зачислена.', 'good');
      }
    } else {
      addLog('Бой со стражем «' + battle.boss.name + '» проигран. HP восстановится не полностью.');
    }
    checkAchievements();
    saveState();
    renderHeader();
    renderView(ui.view);
  }

  function nextBattleQuestion() {
    const battle = ui.battle;
    if (!battle) return;
    if (battle.over) {
      closeModal();
      return;
    }
    battle.questionIndex = (battle.questionIndex + 1) % battle.questions.length;
    battle.answered = false;
    battle.selected = null;
    battle.feedback = '';
    battle.feedbackType = '';
    renderBattleModal();
  }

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

  function addHabit(name) {
    const clean = String(name || '').trim().slice(0, 60);
    if (!clean) {
      showToast('Введи название привычки', 'bad');
      return;
    }
    if (state.habits.some((habit) => habit.name.toLowerCase() === clean.toLowerCase())) {
      showToast('Такая привычка уже есть');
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
    const name = input ? input.value.trim().slice(0, 24) : state.name;
    if (!name) {
      showToast('Имя не может быть пустым', 'bad');
      return;
    }
    state.name = name;
    state.onboarded = true;
    saveState();
    closeModal();
    refresh();
    showToast('Имя сохранено', 'good');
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

  function handleAction(action, element) {
    if (action === 'settings') openSettings();
    if (action === 'close-modal') closeModal();
    if (action === 'start-system') startSystem();
    if (action === 'save-settings') saveSettings();
    if (action === 'export-save') exportSave();
    if (action === 'reset-save') resetSave();
    if (action === 'flame-claim') claimFlame();
    if (action === 'add-attr') addAttr(element.dataset.attr);
    if (action === 'train-cat') {
      ui.trainCat = element.dataset.cat || 'all';
      renderView('train');
    }
    if (action === 'start-exercise') openExercise(element.dataset.id);
    if (action === 'ex-count') {
      if (!ui.workout) return;
      ui.workout.count = Math.max(0, ui.workout.count + Number(element.dataset.delta || 0));
      const input = $('#repCount');
      if (input) input.value = ui.workout.count;
    }
    if (action === 'ex-timer') toggleExerciseTimer();
    if (action === 'ex-timer-reset') {
      if (!ui.workout) return;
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
    if (action === 'learn-tab') {
      ui.learnTab = element.dataset.tab === 'lang' ? 'lang' : 'code';
      ui.langReveal = false;
      renderView('learn');
    }
    if (action === 'deck-select') {
      ui.deck = DECKS[element.dataset.deck] ? element.dataset.deck : 'en';
      ui.langReveal = false;
      renderView('learn');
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
    if (action === 'battle-answer') answerBattle(Number(element.dataset.index));
    if (action === 'battle-next') nextBattleQuestion();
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
      const root = $('#modalRoot');
      if (root && !root.classList.contains('hidden')) closeModal();
    });
  }

  function init() {
    ensureFlame();
    state.level = clamp(Math.floor(Number(state.level) || 1), 1, MAX_LEVEL);
    if (state.level >= MAX_LEVEL) state.xp = 0;
    ensureDaily();
    ensureRaid();
    checkAchievements();
    bindEvents();
    const hash = (window.location.hash || '').replace('#', '');
    const allowed = ['hub', 'train', 'learn', 'boss', 'raid', 'habits', 'pass'];
    ui.view = allowed.includes(hash) ? hash : 'hub';
    renderHeader();
    renderView(ui.view);
    saveState();
    if (!state.onboarded) window.setTimeout(openOnboarding, 350);
  }

  init();

})();
