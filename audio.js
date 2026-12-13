// audio.js: короткие звуки интерфейса через Web Audio API
// Файл лежит рядом с index.html. Доступен глобальный объект Sfx.
(function () {
  'use strict';

  var KEY = 'csm.sound';
  var ctx = null;
  var enabled = true;

  try { enabled = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* хранилище недоступно */ }

  function getCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    return ctx;
  }

  // Один короткий тон: частота, длительность, тип волны, громкость, задержка, конечная частота
  function tone(freq, dur, type, vol, delay, endFreq) {
    var c = getCtx();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol || 0.07, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  var SOUNDS = {
    click:   function () { tone(720, 0.05, 'square', 0.06); },
    tab:     function () { tone(520, 0.05, 'triangle', 0.12); tone(780, 0.06, 'triangle', 0.1, 0.05); },
    select:  function () { tone(600, 0.08, 'square', 0.06, 0, 900); },
    open:    function () { tone(440, 0.08, 'square', 0.06); tone(660, 0.11, 'square', 0.06, 0.07); },
    back:    function () { tone(520, 0.12, 'triangle', 0.12, 0, 300); },
    confirm: function () { tone(523, 0.08, 'square', 0.06); tone(659, 0.08, 'square', 0.06, 0.08); tone(784, 0.15, 'square', 0.06, 0.16); },
    error:   function () { tone(170, 0.16, 'sawtooth', 0.08, 0, 110); }
  };

  window.Sfx = {
    play: function (name) {
      if (!enabled) return;
      (SOUNDS[name] || SOUNDS.click)();
    },
    // Вызывается на первое касание, чтобы браузер разрешил звук
    unlock: function () { getCtx(); },
    setEnabled: function (on) {
      enabled = !!on;
      try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch (e) { /* ничего */ }
    },
    isEnabled: function () { return enabled; }
  };
})();
