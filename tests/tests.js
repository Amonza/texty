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

  const { assert: check, equal: same, test: run } = window.TextyTests;

  run('sanitizer keeps supported formatting and normalizes aliases', () => {
    same(
      Texty.sanitize('<p><b>B</b> <i>I</i> <strike>S</strike> <u>U</u></p>'),
      '<p><strong>B</strong> <em>I</em> <s>S</s> <u>U</u></p>'
    );
  });

  run('sanitizer removes active content, attributes, and URLs', () => {
    const clean = Texty.sanitize(
      '<p onclick="alert(1)" style="color:red">Safe' +
      '<script>alert(1)</script><img src=x onerror=alert(1)>' +
      '<a href="https://example.com">link</a></p>'
    );
    same(clean, '<p>Safelink</p>');
  });

  run('sanitizer unwraps unknown formatting without losing text', () => {
    same(
      Texty.sanitize('<h2>Title</h2><span>Hello</span>'),
      '<p>Title</p><p>Hello</p>'
    );
  });

  window.addEventListener('load', () => {
    document.querySelector('#summary').textContent =
      failures ? `${failures} failure(s)` : 'All tests passed';
    document.title = failures ? `FAIL (${failures}) Texty` : 'PASS Texty';
  });
})();
