// main.js: ник, главное меню, вкладки, поиск матча, инвентарь
// Подключается обычным скриптом, поэтому работает и при открытии index.html двойным тапом.
(function () {
  'use strict';

  var STORE_KEY = 'strike.lobby.v1';
  var BALANCE = 0; // нулевой баланс: покупать нечем

  /* ---------- утилиты ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  var toastEl = $('#toast');
  var toastTimer = null;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2000);
  }

  /* ---------- сохранение ---------- */
  var DEFAULT_EQUIP = { rifle: 'rifle-std', pistol: 'pistol-std', knife: 'knife-std', gloves: 'gloves-none' };

  function freshState() {
    return { nick: '', mode: 'competitive', equip: JSON.parse(JSON.stringify(DEFAULT_EQUIP)) };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return freshState();
      var s = JSON.parse(raw);
      var base = freshState();
      base.nick = typeof s.nick === 'string' ? s.nick : '';
      base.mode = s.mode || base.mode;
      if (s.equip) { for (var k in base.equip) { if (s.equip[k]) base.equip[k] = s.equip[k]; } }
      return base;
    } catch (e) {
      return freshState();
    }
  }

  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* хранилище недоступно */ }
  }

  var state = loadState();

  /* ---------- случайный ник ---------- */
  var ADJ = ['Тихий', 'Быстрый', 'Ночной', 'Стальной', 'Мрачный', 'Хитрый', 'Дикий', 'Ледяной', 'Рыжий', 'Седой', 'Лихой', 'Хмурый'];
  var NOUN = ['Волк', 'Сокол', 'Призрак', 'Барс', 'Ворон', 'Тигр', 'Охотник', 'Стрелок', 'Лис', 'Медведь', 'Орёл', 'Страж'];

  function randomNick() {
    var n = pick(ADJ) + pick(NOUN) + Math.floor(Math.random() * 90 + 10);
    return n.length > 16 ? n.slice(0, 16) : n;
  }

  var NICK_RE = /^[A-Za-z0-9_\u0400-\u04FF]{3,16}$/;

  /* ---------- экраны ---------- */
  var screenNick = $('#screen-nick');
  var screenMenu = $('#screen-menu');
  var nickInput = $('#nick-input');
  var nickErr = $('#nick-err');
  var nickCancel = $('#nick-cancel');
  var editingNick = false;

  function showNickScreen(value, editing) {
    editingNick = !!editing;
    nickInput.value = value;
    nickErr.textContent = '';
    nickCancel.classList.toggle('hidden', !editingNick);
    screenMenu.classList.add('hidden');
    screenNick.classList.remove('hidden');
    setTimeout(function () { nickInput.focus(); nickInput.select(); }, 320);
  }

  function showMenu() {
    screenNick.classList.add('hidden');
    screenMenu.classList.remove('hidden');
    renderProfile();
  }

  function renderProfile() {
    $('#me-name').textContent = state.nick;
    $('#slot-nick').textContent = state.nick;
    $('#set-nick').textContent = state.nick;
    $('#balance').textContent = String(BALANCE);
  }

  /* ---------- ввод ника ---------- */
  $('#nick-random').addEventListener('click', function () {
    nickInput.value = randomNick();
    nickErr.textContent = '';
  });

  nickCancel.addEventListener('click', showMenu);

  $('#nick-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = nickInput.value.trim();
    if (v.length < 3) { nickErr.textContent = 'Ник слишком короткий: нужно минимум 3 символа.'; return; }
    if (!NICK_RE.test(v)) { nickErr.textContent = 'Можно только буквы, цифры и «_», без пробелов.'; return; }
    state.nick = v;
    saveState();
    showMenu();
    toast('Добро пожаловать, ' + v);
  });

  /* ---------- вкладки ---------- */
  function setView(name) {
    $$('.tab').forEach(function (t) {
      var on = t.getAttribute('data-view') === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + name); });
  }

  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () { setView(t.getAttribute('data-view')); });
  });

  $('#me-btn').addEventListener('click', function () { setView('settings'); });

  /* ---------- лобби ---------- */
  $$('[data-invite]').forEach(function (b) {
    b.addEventListener('click', function () { toast('Друзей в сети нет'); });
  });

  var MODE_NAMES = {
    competitive: 'Соревновательный',
    wingman: 'Напарники',
    casual: 'Обычный',
    deathmatch: 'Бой насмерть'
  };

  var playBtn = $('#play-btn');
  var playLabel = $('#play-label');
  var playSub = $('#play-sub');
  var searching = false;
  var searchStart = 0;
  var searchTimer = null;

  function renderMode() {
    $$('.mode').forEach(function (m) { m.classList.toggle('active', m.getAttribute('data-mode') === state.mode); });
    if (!searching) playSub.textContent = MODE_NAMES[state.mode];
  }

  $$('.mode').forEach(function (m) {
    m.addEventListener('click', function () {
      if (searching) { toast('Сначала отмени поиск'); return; }
      state.mode = m.getAttribute('data-mode');
      saveState();
      renderMode();
    });
  });

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function tickSearch() {
    var sec = Math.floor((Date.now() - searchStart) / 1000);
    playSub.textContent = 'Поиск ' + pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
    if (sec >= 10) {
      stopSearch();
      toast('Серверы пока недоступны: это демо-лобби');
    }
  }

  function startSearch() {
    searching = true;
    searchStart = Date.now();
    playBtn.classList.add('searching');
    playLabel.textContent = 'Отмена';
    tickSearch();
    searchTimer = setInterval(tickSearch, 250);
  }

  function stopSearch() {
    searching = false;
    clearInterval(searchTimer);
    playBtn.classList.remove('searching');
    playLabel.textContent = 'Найти матч';
    playSub.textContent = MODE_NAMES[state.mode];
  }

  playBtn.addEventListener('click', function () {
    if (searching) { stopSearch(); toast('Поиск отменён'); } else { startSearch(); }
  });

  /* ---------- инвентарь ---------- */
  var ICONS = {
    rifle: '<svg viewBox="0 0 64 28"><path d="M2 10h26l4-3h20l4 3h6v4H48l-4 3-3 8h-6l2-8H16l-4 6H8l2-6H2z"/></svg>',
    pistol: '<svg viewBox="0 0 64 28"><path d="M8 6h42v8H34l-2 4-3 7h-8l3-11H8z"/></svg>',
    knife: '<svg viewBox="0 0 64 28"><path d="M4 22L44 5l10 4-34 15z"/><path d="M46 8l10 3-3 4-9-3z"/></svg>',
    gloves: '<svg viewBox="0 0 64 28"><path d="M18 26V12l4-2V3h5v7h2V2h5v8h2V4h5v8h2V8h4v18z"/></svg>'
  };

  var ITEMS = [
    { id: 'rifle-std',   slot: 'rifle',  cat: 'weapons', name: 'Стандартная винтовка', price: 0,   rar: 'common' },
    { id: 'pistol-std',  slot: 'pistol', cat: 'weapons', name: 'Стандартный пистолет', price: 0,   rar: 'common' },
    { id: 'rifle-neon',  slot: 'rifle',  cat: 'weapons', name: 'Винтовка «Неон»',      price: 200, rar: 'rare' },
    { id: 'rifle-drag',  slot: 'rifle',  cat: 'weapons', name: 'Винтовка «Дракон»',    price: 450, rar: 'legend' },
    { id: 'pistol-fire', slot: 'pistol', cat: 'weapons', name: 'Пистолет «Пламя»',     price: 85,  rar: 'rare' },
    { id: 'knife-std',   slot: 'knife',  cat: 'knives',  name: 'Стандартный нож',      price: 0,   rar: 'common' },
    { id: 'knife-phase', slot: 'knife',  cat: 'knives',  name: 'Керамбит «Фаза»',      price: 900, rar: 'legend' },
    { id: 'knife-forest',slot: 'knife',  cat: 'knives',  name: 'Штык «Лес»',           price: 600, rar: 'epic' },
    { id: 'gloves-none', slot: 'gloves', cat: 'gloves',  name: 'Без перчаток',         price: 0,   rar: 'common' },
    { id: 'gloves-abyss',slot: 'gloves', cat: 'gloves',  name: 'Спорт «Бездна»',       price: 700, rar: 'epic' }
  ];

  var invGrid = $('#inv-grid');
  var invCat = 'all';

  function renderInventory() {
    var html = '';
    ITEMS.forEach(function (it) {
      if (invCat !== 'all' && it.cat !== invCat) return;
      var owned = it.price === 0;
      var equipped = state.equip[it.slot] === it.id;
      var cls = 'item' + (owned ? '' : ' locked') + (equipped ? ' equipped' : '');
      var tag = equipped ? 'Экипировано' : owned ? 'Выбрать' : 'Закрыто · ' + it.price + ' кр.';
      html += '<button class="' + cls + '" data-id="' + it.id + '" data-rar="' + it.rar + '">' +
        ICONS[it.slot] + '<b>' + it.name + '</b><span class="tag">' + tag + '</span></button>';
    });
    invGrid.innerHTML = html;
  }

  invGrid.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('.item') : null;
    if (!el) return;
    var it = ITEMS.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!it) return;
    if (it.price > BALANCE) {
      toast('Недостаточно средств: нужно ' + it.price + ' кр., у тебя ' + BALANCE);
      return;
    }
    state.equip[it.slot] = it.id;
    saveState();
    renderInventory();
    toast('Экипировано: ' + it.name);
  });

  $$('.chip').forEach(function (c) {
    c.addEventListener('click', function () {
      invCat = c.getAttribute('data-cat');
      $$('.chip').forEach(function (x) { x.classList.toggle('active', x === c); });
      renderInventory();
    });
  });

  /* ---------- настройки ---------- */
  $('#set-change-nick').addEventListener('click', function () { showNickScreen(state.nick, true); });

  var resetArmed = false;
  var resetTimer = null;
  var resetBtn = $('#set-reset');

  resetBtn.addEventListener('click', function () {
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.textContent = 'Точно сбросить?';
      resetTimer = setTimeout(function () { resetArmed = false; resetBtn.textContent = 'Сбросить'; }, 3000);
      return;
    }
    clearTimeout(resetTimer);
    resetArmed = false;
    resetBtn.textContent = 'Сбросить';
    if (searching) stopSearch();
    state = freshState();
    saveState();
    renderMode();
    renderInventory();
    setView('play');
    showNickScreen(randomNick(), false);
  });

  /* ---------- старт ---------- */
  renderMode();
  renderInventory();

  if (state.nick && NICK_RE.test(state.nick)) {
    showMenu();
  } else {
    showNickScreen(randomNick(), false);
  }
})();
