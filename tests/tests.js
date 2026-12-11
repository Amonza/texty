(() => {
  'use strict';

  let failures = 0;
  const results = document.querySelector('#results');

  function assert(condition, message) {
    if (!condition) throw new Error(message || 'Assertion failed');
  }

  function equal(actual, expected, message) {
    assert(Object.is(actual, expected),
      `${message || 'Values differ'}\nExpected: ${expected}\nActual:   ${actual}`);
  }

  function test(name, fn) {
    const item = document.createElement('li');
    try {
      fn();
      item.className = 'pass';
      item.textContent = `PASS: ${name}`;
    } catch (error) {
      failures += 1;
      item.className = 'fail';
      item.textContent = `FAIL: ${name}\n${error.stack || error}`;
    }
    results.append(item);
  }

  window.TextyTests = { assert, equal, test };

  window.addEventListener('load', () => {
    document.querySelector('#summary').textContent =
      failures ? `${failures} failure(s)` : 'All tests passed';
    document.title = failures ? `FAIL (${failures}) Texty` : 'PASS Texty';
  });
})();
