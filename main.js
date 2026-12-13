// main.js: ввод имени, главное меню, вкладки, выбор карты
// Подключается обычным скриптом (без type="module"), поэтому работает при открытии index.html напрямую.
(function () {
  'use strict';

  var KEY_NAME = 'csm.name';
  var KEY_MAP = 'csm.map';
  var MAPS = { dust: 'Dust', mirage: 'Mirage', nuke: 'Nuke' };

  /* ---------- утилиты ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) { /* хранилище недоступно: играем без сохранения */ }
  }
  function sfx(name) { if (window.Sfx) window.Sfx.play(name); }

  var state = {
    name: '',
    map: MAPS[read(KEY_MAP)] ? read(KEY_MAP) : 'dust'
  };

  /* ---------- тост ---------- */
  var toastEl = $('#toast');
  var toastTimer = null;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  /* ---------- переключение экранов ---------- */
  var screens = { name: $('#screen-name'), menu: $('#screen-menu') };

  function showScreen(which) {
    Object.keys(screens).forEach(function (key) {
      var on = key === which;
      screens[key].classList.toggle('active', on);
      screens[key].setAttribute('aria-hidden', on ? 'false' : 'true');
    });
  }

  /* ---------- экран 1: имя ---------- */
  var form = $('#name-form');
  var input = $('#name-input');
  var nameBtn = $('#name-btn');

  function cleanName(value) {
    return value.replace(/\s+/g, ' ').trim().slice(0, 16);
  }

  function syncNameButton() {
    nameBtn.disabled = cleanName(input.value).length === 0;
  }

  input.addEventListener('input', syncNameButton);

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = cleanName(input.value);
    if (!name) return;
    state.name = name;
    write(KEY_NAME, name);
    renderProfile();
    setTab('play');
    input.blur();
    showScreen('menu');
  });

  function renderProfile() {
    $('#who-name').textContent = state.name;
  }

  /* ---------- экран 2: вкладки ---------- */
  function setTab(name) {
    $$('.tab').forEach(function (tab) {
      var on = tab.getAttribute('data-tab') === name;
      tab.classList.toggle('active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.pane').forEach(function (pane) {
      pane.classList.toggle('active', pane.getAttribute('data-pane') === name);
    });
  }

  $$('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () { setTab(tab.getAttribute('data-tab')); });
  });

  /* ---------- окно выбора карты ---------- */
  var modal = $('#map-modal');
  var pickedName = $('#picked-name');

  function renderMap() {
    $$('.map-card').forEach(function (card) {
      var on = card.getAttribute('data-map') === state.map;
      card.classList.toggle('selected', on);
      card.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    pickedName.textContent = MAPS[state.map];
  }

  function openModal() {
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  $('#play-btn').addEventListener('click', openModal);
  $('#map-close').addEventListener('click', closeModal);

  modal.addEventListener('click', function (e) {
    if (e.target === modal) { sfx('back'); closeModal(); }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('open')) { sfx('back'); closeModal(); }
  });

  $$('.map-card').forEach(function (card) {
    card.addEventListener('click', function () {
      state.map = card.getAttribute('data-map');
      write(KEY_MAP, state.map);
      renderMap();
    });
  });

  $('#map-start').addEventListener('click', function () {
    closeModal();
    toast('Карта «' + MAPS[state.map] + '» выбрана. Сама игра появится в следующем обновлении.');
  });

  /* ---------- нижняя строка: звук и выход ---------- */
  var soundBtn = $('#sound-btn');

  function renderSound() {
    soundBtn.textContent = 'ЗВУК: ' + (window.Sfx && window.Sfx.isEnabled() ? 'ВКЛ' : 'ВЫКЛ');
  }

  soundBtn.addEventListener('click', function () {
    if (!window.Sfx) return;
    window.Sfx.setEnabled(!window.Sfx.isEnabled());
    renderSound();
    sfx('click');
  });

  $('#logout-btn').addEventListener('click', function () {
    write(KEY_NAME, null);
    state.name = '';
    input.value = '';
    syncNameButton();
    closeModal();
    showScreen('name');
    // На телефоне не открываем клавиатуру сама по себе: она закрыла бы весь экран
    if (!window.matchMedia('(pointer: coarse)').matches) {
      setTimeout(function () { input.focus(); }, 450);
    }
  });

  /* ---------- звук кликов для всех кнопок ---------- */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('button') : null;
    if (!btn || btn.disabled) return;
    var name = btn.getAttribute('data-sfx') || 'click';
    if (name !== 'none') sfx(name);
  });

  // Браузеру нужно первое касание, чтобы разрешить звук
  document.addEventListener('pointerdown', function () {
    if (window.Sfx) window.Sfx.unlock();
  }, { once: true });

  /* ---------- старт ---------- */
  renderMap();
  renderSound();
  syncNameButton();

  var saved = read(KEY_NAME);
  if (saved && cleanName(saved)) {
    state.name = cleanName(saved);
    renderProfile();
    showScreen('menu');
  } else {
    showScreen('name');
  }
})();
