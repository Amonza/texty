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

  run('sanitizer keeps supported formatting and removes strikethrough', () => {
    same(
      Texty.sanitize('<p><b>B</b> <i>I</i> <strike>S</strike> <s>X</s> <u>U</u></p>'),
      '<p><strong>B</strong> <em>I</em> S X <u>U</u></p>'
    );
  });

  run('sanitizer preserves allowed list style types only', () => {
    same(
      Texty.sanitize('<ul style="list-style-type: square; color: red"><li>One</li></ul>'),
      '<ul style="list-style-type: square;"><li>One</li></ul>'
    );
    same(
      Texty.sanitize('<ol style="list-style-type: lower-roman"><li>One</li></ol>'),
      '<ol style="list-style-type: lower-roman;"><li>One</li></ol>'
    );
    same(
      Texty.sanitize('<ul style="list-style-type: url(javascript:alert(1))"><li>X</li></ul>'),
      '<ul><li>X</li></ul>'
    );
    same(
      Texty.sanitize('<ul style="background:url(x)"><li style="list-style-type: square">X</li></ul>'),
      '<ul><li>X</li></ul>'
    );
  });

  run('sanitizer preserves bullet and numbered lists', () => {
    same(
      Texty.sanitize('<ul class="x"><li>One <strong>bold</strong></li><li>Two</li></ul>'),
      '<ul><li>One <strong>bold</strong></li><li>Two</li></ul>'
    );
    same(
      Texty.sanitize('<ol><li>First</li><li>Second <em>italic</em></li></ol>'),
      '<ol><li>First</li><li>Second <em>italic</em></li></ol>'
    );
  });

  run('sanitizer preserves nested lists inside list items', () => {
    same(
      Texty.sanitize('<ul><li>Parent<ol><li>Child</li></ol></li></ul>'),
      '<ul><li>Parent<ol><li>Child</li></ol></li></ul>'
    );
  });

  run('sanitizer preserves inline spaces and drops block separators', () => {
    same(
      Texty.sanitize('<strong>Hello</strong> <em>world</em>'),
      '<p><strong>Hello</strong> <em>world</em></p>'
    );
    same(
      Texty.sanitize('<ul><li>One</li></ul>\n<ol><li>Two</li></ol>'),
      '<ul><li>One</li></ul><ol><li>Two</li></ol>'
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

  run('create mounts an accessible editable region', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host, { value: '<p>Hello</p>' });
    const editable = host.querySelector('[contenteditable="true"]');
    check(editable, 'Missing contenteditable region');
    same(editable.getAttribute('role'), 'textbox');
    same(editable.getAttribute('aria-multiline'), 'true');
    same(editor.getHTML(), '<p>Hello</p>');
    same(editor.getText(), 'Hello');
    editor.destroy();
    host.remove();
  });

  run('setHTML sanitizes input and onChange unsubscribes', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host);
    let calls = 0;
    const stop = editor.onChange(() => { calls += 1; });
    editor.setHTML('<p onclick="bad()"><strong>Safe</strong></p>');
    same(editor.getHTML(), '<p><strong>Safe</strong></p>');
    stop();
    editor.setHTML('<p>Again</p>');
    same(calls, 0);
    editor.destroy();
    host.remove();
  });

  run('toolbar has descriptive list icons and style menus', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host);
    const buttons = [...host.querySelectorAll('.texty__button[data-command]')];
    same(buttons.length, 5);
    same(buttons.map(button => button.dataset.command).join(','),
      'bold,italic,underline,insertUnorderedList,insertOrderedList');
    same(host.querySelector('[data-command="strikeThrough"]'), null);
    for (const button of buttons) {
      same(button.type, 'button');
      check(button.getAttribute('aria-label'));
      check(button.hasAttribute('aria-pressed'));
    }
    for (const command of ['insertUnorderedList', 'insertOrderedList']) {
      const button = host.querySelector(`[data-command="${command}"]`);
      check(button.querySelector('svg'), `${command} must use a descriptive SVG icon`);
      const toggle = host.querySelector(`[data-menu-for="${command}"]`);
      check(toggle, `${command} must have a style menu toggle`);
      same(toggle.getAttribute('aria-haspopup'), 'true');
      same(toggle.getAttribute('aria-expanded'), 'false');
      const menu = host.querySelector(`[data-menu="${command}"]`);
      check(menu, `${command} must have a style menu`);
      same(menu.hidden, true);
      check(menu.querySelectorAll('[role="menuitemradio"]').length >= 3);
    }
    editor.destroy();
    host.remove();
  });

  run('toolbar can be disabled', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host, { toolbar: false });
    same(host.querySelector('.texty__toolbar'), null);
    editor.destroy();
    host.remove();
  });

  run('toolbar formats a selection and emits one change', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host, { value: '<p>Hello world</p>' });
    let calls = 0;
    editor.onChange(() => { calls += 1; });
    const text = editor.content.querySelector('p').firstChild;
    const range = document.createRange();
    range.setStart(text, 6);
    range.setEnd(text, 11);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    host.querySelector('[data-command="bold"]').click();
    same(editor.getHTML(), '<p>Hello <strong>world</strong></p>');
    same(calls, 1);
    editor.destroy();
    host.remove();
  });

  run('toolbar toggles bullet and numbered lists', () => {
    const cases = [
      ['insertUnorderedList', '<ul><li>Item</li></ul>'],
      ['insertOrderedList', '<ol><li>Item</li></ol>']
    ];
    for (const [command, expected] of cases) {
      const host = document.createElement('div');
      document.body.append(host);
      const editor = Texty.create(host, { value: '<p>Item</p>' });
      const text = editor.content.querySelector('p').firstChild;
      const range = document.createRange();
      range.selectNodeContents(text);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      host.querySelector(`[data-command="${command}"]`).click();
      same(editor.getHTML(), expected);
      editor.destroy();
      host.remove();
    }
  });

  run('list style menu applies bullet and number styles', () => {
    const cases = [
      ['insertUnorderedList', 'square', '<ul style="list-style-type: square;"><li>Item</li></ul>'],
      ['insertOrderedList', 'lower-alpha', '<ol style="list-style-type: lower-alpha;"><li>Item</li></ol>']
    ];
    for (const [command, style, expected] of cases) {
      const host = document.createElement('div');
      document.body.append(host);
      const editor = Texty.create(host, { value: '<p>Item</p>' });
      let calls = 0;
      editor.onChange(() => { calls += 1; });
      const text = editor.content.querySelector('p').firstChild;
      const range = document.createRange();
      range.selectNodeContents(text);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      host.querySelector(`[data-menu-for="${command}"]`).click();
      same(host.querySelector(`[data-menu-for="${command}"]`).getAttribute('aria-expanded'), 'true');
      host.querySelector(`[data-menu="${command}"] [data-value="${style}"]`).click();
      same(editor.getHTML(), expected);
      same(calls, 1);
      same(host.querySelector(`[data-menu-for="${command}"]`).getAttribute('aria-expanded'), 'false');
      editor.destroy();
      host.remove();
    }
  });

  run('list style default removes style without toggling the list off', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host, {
      value: '<ul style="list-style-type: circle;"><li>Item</li></ul>'
    });
    const text = editor.content.querySelector('li').firstChild;
    const range = document.createRange();
    range.selectNodeContents(text);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    host.querySelector('[data-menu-for="insertUnorderedList"]').click();
    same(host.querySelector('[data-menu="insertUnorderedList"] [data-value="circle"]')
      .getAttribute('aria-checked'), 'true');
    host.querySelector('[data-menu="insertUnorderedList"] [data-value=""]').click();
    same(editor.getHTML(), '<ul><li>Item</li></ul>');
    editor.destroy();
    host.remove();
  });

  run('list style menu converts between list types', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host, {
      value: '<ol style="list-style-type: lower-roman;"><li>Item</li></ol>'
    });
    const text = editor.content.querySelector('li').firstChild;
    const range = document.createRange();
    range.selectNodeContents(text);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    host.querySelector('[data-menu-for="insertUnorderedList"]').click();
    host.querySelector('[data-menu="insertUnorderedList"] [data-value="square"]').click();
    same(editor.getHTML(), '<ul style="list-style-type: square;"><li>Item</li></ul>');
    editor.destroy();
    host.remove();
  });

  run('textarea initializes, synchronizes, and restores on destroy', () => {
    const textarea = document.createElement('textarea');
    textarea.value = '<p><em>Initial</em></p>';
    document.body.append(textarea);
    const editor = Texty.create(textarea);
    same(editor.getHTML(), '<p><em>Initial</em></p>');
    editor.setHTML('<p><u>Updated</u></p>');
    same(textarea.value, '<p><u>Updated</u></p>');
    editor.destroy();
    same(textarea.hidden, false);
    textarea.remove();
  });

  run('paste inserts only sanitized fragment HTML', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host, { value: '<p>Start</p>' });
    const original = document.execCommand;
    let captured = null;
    document.execCommand = (command, ui, value) => {
      captured = { command, value };
      return true;
    };
    try {
      const data = new DataTransfer();
      data.setData('text/html',
        '<p><strong>Bold</strong><script>alert(1)</script>' +
        '<span style="color:red"> text</span></p>');
      editor.content.dispatchEvent(new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true
      }));
    } finally {
      document.execCommand = original;
    }
    check(captured, 'Paste did not invoke insertHTML');
    same(captured.command, 'insertHTML');
    same(captured.value, '<p><strong>Bold</strong> text</p>');
    editor.destroy();
    host.remove();
  });

  run('plain-text paste escapes markup and preserves line breaks', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host, { value: '<p>Start</p>' });
    const original = document.execCommand;
    let captured = null;
    document.execCommand = (command, ui, value) => {
      captured = { command, value };
      return true;
    };
    try {
      const data = new DataTransfer();
      data.setData('text/plain', '<b>literal</b>\nnext');
      editor.content.dispatchEvent(new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true
      }));
    } finally {
      document.execCommand = original;
    }
    check(captured, 'Plain-text paste did not invoke insertHTML');
    same(captured.value, '&lt;b&gt;literal&lt;/b&gt;<br>next');
    editor.destroy();
    host.remove();
  });

  run('paste preserves sanitized list structure', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const editor = Texty.create(host, { value: '<p>Start</p>' });
    const original = document.execCommand;
    let captured = null;
    document.execCommand = (command, ui, value) => {
      captured = { command, value };
      return true;
    };
    try {
      const data = new DataTransfer();
      data.setData('text/html',
        '<ul class="x"><li>One <strong>bold</strong></li><li>Two</li></ul>');
      editor.content.dispatchEvent(new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true
      }));
    } finally {
      document.execCommand = original;
    }
    check(captured, 'List paste did not invoke insertHTML');
    same(captured.value, '<ul><li>One <strong>bold</strong></li><li>Two</li></ul>');
    editor.destroy();
    host.remove();
  });

  window.addEventListener('load', () => {
    document.querySelector('#summary').textContent =
      failures ? `${failures} failure(s)` : 'All tests passed';
    document.title = failures ? `FAIL (${failures}) Texty` : 'PASS Texty';
  });
})();
