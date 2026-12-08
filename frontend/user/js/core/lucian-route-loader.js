/* Lucian UX/UI Prompt #083 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#083 */
(function (root) {
  var hideT = null, pulseT = null, failT = null;
  function els() {
    var bar = document.getElementById('lucian-route-loader');
    return { bar: bar, fill: bar ? bar.querySelector('.u083-fill') : null };
  }
  function clearTimers() {
    if (hideT) { clearTimeout(hideT); hideT = null; }
    if (pulseT) { clearTimeout(pulseT); pulseT = null; }
  }
  function start() {
    clearTimers();
    var e = els();
    if (!e.bar || !e.fill) return;
    e.bar.classList.remove('is-det', 'is-done');
    e.fill.style.setProperty('--p', '0');
    e.bar.classList.add('is-active');
    if (failT) clearTimeout(failT);
    failT = setTimeout(done, 2500);
  }
  function done() {
    clearTimers();
    if (failT) { clearTimeout(failT); failT = null; }
    document.documentElement.classList.remove('pb-booting');
    var e = els();
    if (!e.bar || !e.fill) return;
    e.bar.classList.add('is-active', 'is-det', 'is-done');
    e.fill.style.setProperty('--p', '1');
    hideT = setTimeout(function () {
      e.bar.classList.remove('is-active', 'is-det', 'is-done');
      e.fill.style.setProperty('--p', '0');
    }, 260);
  }
  function pulse() {
    clearTimers();
    var e = els();
    if (!e.bar || !e.fill) return;
    e.bar.classList.remove('is-done');
    e.bar.classList.add('is-active', 'is-det');
    e.fill.style.setProperty('--p', '0.45');
    pulseT = setTimeout(done, 180);
  }
  root.LucianRouteLoader = { start: start, done: done, pulse: pulse };
  if (document.documentElement.classList.contains('pb-booting')) start();
})(typeof window !== 'undefined' ? window : globalThis);
