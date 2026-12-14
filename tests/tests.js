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

  run('sanitizer removes active content and attributes', () => {
    const clean = Texty.sanitize(
      '<p onclick="alert(1)" style="color:red">Safe' +
      '<script>alert(1)</script><img src=x onerror=alert(1)>' +
      '<a href="https://example.com" onclick="x()" class="y">link</a></p>'
    );
    same(clean, '<p>Safe<a href="https://example.com">link</a></p>');
  });

  run('sanitizer keeps http, https and mailto links only', () => {
    same(Texty.sanitize('<p><a href="http://a.example/x?y=1">a</a></p>'), '<p><a href="http://a.example/x?y=1">a</a></p>');
    same(Texty.sanitize('<p><a href="mailto:me@example.com">m</a></p>'), '<p><a href="mailto:me@example.com">m</a></p>');
    same(Texty.sanitize('<p><a href="  https://a.example/  ">t</a></p>'), '<p><a href="https://a.example/">t</a></p>');
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java&#10;script:alert(1)',
      'data:text/html,x', '/relative', 'file:///C:/x', 'tel:123', 'https://a.example/a b', 'https://', 'mailto:']) {
      same(Texty.sanitize(`<p><a href="${bad}">text</a></p>`), '<p>text</p>', bad);
    }
  });

  run('sanitizer keeps link target, rel and title safely', () => {
    same(
      Texty.sanitize('<p><a href="https://a.example/" target="_blank" title="Manual">m</a></p>'),
      '<p><a href="https://a.example/" title="Manual" target="_blank" rel="noopener noreferrer">m</a></p>'
    );
    same(
      Texty.sanitize('<p><a href="https://a.example/" target="_top" rel="opener">m</a></p>'),
      '<p><a href="https://a.example/">m</a></p>'
    );
  });

  run('sanitizer keeps link content inline and never nests links', () => {
    same(
      Texty.sanitize('<p><a href="https://a.example/"><b>bold</b> text</a></p>'),
      '<p><a href="https://a.example/"><strong>bold</strong> text</a></p>'
    );
    // Nested links built in the DOM come apart when serialized and parsed.
    const outer = document.createElement('div');
    const link = document.createElement('a');
    link.href = 'https://a.example/';
    const inner = document.createElement('a');
    inner.href = 'https://b.example/';
    inner.textContent = 'inner';
    link.append('outer ', inner);
    outer.append(link);
    same(Texty.sanitize(outer.innerHTML),
      '<p><a href="https://a.example/">outer </a><a href="https://b.example/">inner</a></p>');
    same(
      Texty.sanitize('<p><a href="https://a.example/">a<p>block</p></a></p>').includes('<a href="https://a.example/">a'),
      true
    );
    same(
      Texty.sanitize('<ul><li>See <a href="https://a.example/">a</a></li></ul>'),
      '<ul><li>See <a href="https://a.example/">a</a></li></ul>'
    );
  });

  run('sanitizer keeps tables with their structure', () => {
    same(
      Texty.sanitize('<table border="1" style="width:100%"><tr><td>Pump</td><td>$40</td></tr></table>'),
      '<table><tbody><tr><td>Pump</td><td>$40</td></tr></tbody></table>'
    );
    same(
      Texty.sanitize('<table><caption>Parts</caption><colgroup><col width="50"></colgroup>' +
        '<thead><tr><th scope="col" class="x">Part</th><th scope="bad">Cost</th></tr></thead>' +
        '<tbody><tr><td colspan="2" rowspan="1">Seal</td></tr></tbody></table>'),
      '<table><caption>Parts</caption><thead><tr><th scope="col">Part</th><th>Cost</th></tr></thead>' +
        '<tbody><tr><td colspan="2">Seal</td></tr></tbody></table>'
    );
    same(
      Texty.sanitize('<table><tr><td colspan="100" rowspan="0">x</td></tr></table>'),
      '<table><tbody><tr><td>x</td></tr></tbody></table>'
    );
  });

  run('sanitizer keeps blocks and links inside cells, and tables in lists', () => {
    same(
      Texty.sanitize('<table><tr><td><p>One</p><ul><li>a</li></ul></td><td><a href="https://a.example/">doc</a></td></tr></table>'),
      '<table><tbody><tr><td><p>One</p><ul><li>a</li></ul></td><td><a href="https://a.example/">doc</a></td></tr></tbody></table>'
    );
    same(
      Texty.sanitize('<ul><li>Item<table><tr><td>x</td></tr></table></li></ul>'),
      '<ul><li>Item<table><tbody><tr><td>x</td></tr></tbody></table></li></ul>'
    );
    same(Texty.sanitize('<p>Before</p><table><tr><td>x</td></tr></table>After'),
      '<p>Before</p><table><tbody><tr><td>x</td></tr></tbody></table><p>After</p>');
  });

  run('sanitizer keeps text that sat loose in a table, and drops empty tables', () => {
    // The HTML parser moves loose text out in front of the table.
    same(
      Texty.sanitize('<table><tr>loose<td>cell</td><script>x()</script></tr></table>'),
      '<p>loose</p><table><tbody><tr><td>cell</td></tr></tbody></table>'
    );
    same(Texty.sanitize('<table></table><p>x</p>'), '<p>x</p>');
    same(Texty.sanitize('<table><tr></tr></table><p>x</p>'), '<p>x</p>');
  });

  run('sanitizer flattens a table inside a link with separators', () => {
    same(
      Texty.sanitize('<a href="https://a.example/"><table><tr><td>a</td><td>b</td></tr><tr><td>c</td></tr></table></a>'),
      '<p><a href="https://a.example/">a b<br>c</a></p>'
    );
  });

  run('sanitizer output is stable when sanitized again', () => {
    const html = '<p>a <a href="https://a.example/" target="_blank">b</a></p>' +
      '<table><thead><tr><th scope="col">h</th></tr></thead><tbody><tr><td><ul><li>x</li></ul></td></tr></tbody></table>';
    const once = Texty.sanitize(html);
    same(Texty.sanitize(once), once);
  });

  run('sanitizer unwraps unknown formatting without losing text', () => {
    same(
      Texty.sanitize('<h2>Title</h2><span>Hello</span>'),
      '<p>Title</p><p>Hello</p>'
    );
  });

  run('sanitizer keeps lists that a browser wrapped in a div', () => {
    same(
      Texty.sanitize('Pump seized<div><ol><li>Replaced seal</li><li><b>Tested OK</b></li></ol></div>'),
      '<p>Pump seized</p><ol><li>Replaced seal</li><li><strong>Tested OK</strong></li></ol>'
    );
    same(Texty.sanitize('<div><ul><li>x</li></ul></div>'), '<ul><li>x</li></ul>');
    same(
      Texty.sanitize('<div>Intro<div><ul><li>x</li></ul></div>After</div>'),
      '<p>Intro</p><ul><li>x</li></ul><p>After</p>'
    );
    same(
      Texty.sanitize('<blockquote><p>Quoted</p><ol><li>y</li></ol></blockquote>'),
      '<p>Quoted</p><ol><li>y</li></ol>'
    );
    same(
      Texty.sanitize('<ul><li>Parent<div><ol><li>Child</li></ol></div></li></ul>'),
      '<ul><li>Parent<ol><li>Child</li></ol></li></ul>'
    );
  });

  run('sanitizer still turns plain divs into paragraphs', () => {
    same(Texty.sanitize('One<div>Two</div><div>Three</div>'), '<p>One</p><p>Two</p><p>Three</p>');
  });

  run('findUnsupported names what the sanitizer would lose', () => {
    same(
      Texty.findUnsupported('<p><a href="https://x.example/">a</a></p><table><colgroup><col></colgroup><tr><td>x</td></tr></table><h2>h</h2><hr>').join(','),
      'h2,hr'
    );
    same(Texty.findUnsupported('<p><a href="file:///C:/x">a</a><a name="top">b</a></p>').join(','), 'a');
    same(
      Texty.findUnsupported('<div><span><font>x</font></span><b>y</b><o:p></o:p></div><ul><li>z</li></ul>').length,
      0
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

  run('textarea keeps its stored value until the first edit', () => {
    const form = document.createElement('form');
    const textarea = document.createElement('textarea');
    const stored = '<h2>Parts</h2><p>See <a href="https://x.example/">manual</a></p><hr>';
    textarea.value = stored;
    form.append(textarea);
    document.body.append(form);
    const editor = Texty.create(textarea);
    same(textarea.value, stored, 'Loading rewrote the textarea');
    same(editor.unsupported.join(','), 'h2,hr');
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    same(textarea.value, stored, 'Submitting without an edit rewrote the textarea');
    editor.destroy();
    same(textarea.value, stored, 'Destroying without an edit rewrote the textarea');
    form.remove();
  });

  run('textarea syncs after an edit and on submit', () => {
    const form = document.createElement('form');
    const textarea = document.createElement('textarea');
    textarea.value = '<p>Old</p>';
    form.append(textarea);
    document.body.append(form);
    const editor = Texty.create(textarea);
    editor.content.innerHTML = '<p>Typed</p>';
    editor.content.dispatchEvent(new Event('input'));
    same(textarea.value, '<p>Typed</p>');
    editor.content.innerHTML = '<p>Changed without an input event</p>';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    same(textarea.value, '<p>Changed without an input event</p>');
    editor.destroy();
    form.remove();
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

  function mount(value, inForm = false) {
    const host = document.createElement('div');
    let form = null;
    if (inForm) {
      form = document.createElement('form');
      form.append(host);
      document.body.append(form);
    } else {
      document.body.append(host);
    }
    const editor = Texty.create(host, { value });
    const done = () => { editor.destroy(); (form || host).remove(); };
    return { host, form, editor, done };
  }

  function selectText(node, start, end = start) {
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function caretIn(element, atEnd = false) {
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(!atEnd);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function setField(host, field, value) {
    const input = host.querySelector(`[data-field="${field}"]`);
    if (input.type === 'checkbox') input.checked = value;
    else input.value = value;
  }

  const click = (host, selector) => host.querySelector(selector).click();

  run('toolbar has link and table buttons that open panels', () => {
    const { host, done } = mount('<p>x</p>');
    for (const tool of ['link', 'table']) {
      const button = host.querySelector(`[data-tool="${tool}"]`);
      check(button, `Missing ${tool} button`);
      check(button.querySelector('svg'));
      same(button.getAttribute('aria-haspopup'), 'dialog');
      same(button.getAttribute('aria-expanded'), 'false');
      const panel = host.querySelector(`.texty__panel[data-menu="${tool}"]`);
      same(panel.hidden, true);
      same(panel.getAttribute('role'), 'dialog');
      for (const input of panel.querySelectorAll('input, select')) {
        same(input.name, '', 'Panel fields must not be submitted with the host form');
        check(!input.required && input.type !== 'url', 'Panel fields must not block form submission');
      }
    }
    done();
  });

  run('panels stay open while focus moves to their own buttons', () => {
    const { host, editor, done } = mount('<p>Parts</p>');
    caretIn(editor.content.querySelector('p'), true);
    click(host, '[data-tool="table"]');
    const panel = host.querySelector('.texty__panel[data-menu="table"]');
    const rows = host.querySelector('[data-field="rows"]');
    // Pressing a button: focus leaves the select for nothing, then the button.
    rows.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    same(panel.hidden, false, 'Closed when focus went nowhere');
    rows.dispatchEvent(new FocusEvent('focusout', { bubbles: true,
      relatedTarget: host.querySelector('[data-action="insert-table"]') }));
    same(panel.hidden, false, 'Closed when focus moved within the panel');
    const outside = document.createElement('button');
    document.body.append(outside);
    rows.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }));
    same(panel.hidden, true, 'Stayed open when focus left the editor');
    outside.remove();
    done();
  });

  run('link panel links the selected text, adding https://', () => {
    const { host, editor, done } = mount('<p>Hello world</p>');
    selectText(editor.content.querySelector('p').firstChild, 6, 11);
    click(host, '[data-tool="link"]');
    same(host.querySelector('.texty__panel[data-menu="link"]').hidden, false);
    same(host.querySelector('[data-tool="link"]').getAttribute('aria-expanded'), 'true');
    same(host.querySelector('[data-field="text"]').value, 'world');
    setField(host, 'href', 'www.example.com/manual');
    click(host, '[data-action="save"]');
    same(editor.getHTML(), '<p>Hello <a href="https://www.example.com/manual">world</a></p>');
    same(host.querySelector('.texty__panel[data-menu="link"]').hidden, true);
    done();
  });

  run('link panel can open a link in a new window', () => {
    const { host, editor, done } = mount('<p>Manual</p>');
    selectText(editor.content.querySelector('p').firstChild, 0, 6);
    click(host, '[data-tool="link"]');
    setField(host, 'href', 'https://example.com/m.pdf');
    setField(host, 'blank', true);
    click(host, '[data-action="save"]');
    same(editor.getHTML(), '<p><a href="https://example.com/m.pdf" target="_blank" rel="noopener noreferrer">Manual</a></p>');
    done();
  });

  run('link panel inserts a link at the caret, and email addresses get mailto:', () => {
    const { host, editor, done } = mount('<p>Contact today</p>');
    selectText(editor.content.querySelector('p').firstChild, 8);
    click(host, '[data-tool="link"]');
    setField(host, 'href', 'parts@example.com');
    click(host, '[data-action="save"]');
    // Chrome keeps the space before an inserted element as &nbsp;.
    same(editor.getHTML().replace(/&nbsp;/g, ' '),
      '<p>Contact <a href="mailto:parts@example.com">parts@example.com</a>today</p>');
    done();
  });

  run('link panel inserts typed text as the link text', () => {
    const { host, editor, done } = mount('<p>Video: here</p>');
    selectText(editor.content.querySelector('p').firstChild, 7, 11);
    click(host, '[data-tool="link"]');
    setField(host, 'href', 'https://www.dropbox.com/s/abc');
    setField(host, 'text', 'bearing noise <video>');
    click(host, '[data-action="save"]');
    same(editor.getHTML().replace(/&nbsp;/g, ' '),
      '<p>Video: <a href="https://www.dropbox.com/s/abc">bearing noise &lt;video&gt;</a></p>');
    done();
  });

  run('link panel edits and removes an existing link', () => {
    const { host, editor, done } = mount('<p>See <a href="https://old.example/">manual</a> now</p>');
    caretIn(editor.content.querySelector('a').firstChild);
    selectText(editor.content.querySelector('a').firstChild, 2);
    click(host, '[data-tool="link"]');
    same(host.querySelector('[data-field="href"]').value, 'https://old.example/');
    same(host.querySelector('[data-field="text"]').value, 'manual');
    same(host.querySelector('[data-action="remove"]').hidden, false);
    setField(host, 'href', 'https://new.example/');
    click(host, '[data-action="save"]');
    same(editor.getHTML(), '<p>See <a href="https://new.example/">manual</a> now</p>');

    selectText(editor.content.querySelector('a').firstChild, 2);
    click(host, '[data-tool="link"]');
    click(host, '[data-action="remove"]');
    same(editor.getHTML(), '<p>See manual now</p>');
    done();
  });

  run('link panel refuses unsafe addresses and keeps the content', () => {
    const { host, editor, done } = mount('<p>Click</p>');
    selectText(editor.content.querySelector('p').firstChild, 0, 5);
    click(host, '[data-tool="link"]');
    setField(host, 'href', 'javascript:alert(1)');
    click(host, '[data-action="save"]');
    same(editor.getHTML(), '<p>Click</p>');
    same(host.querySelector('.texty__panel[data-menu="link"]').hidden, false);
    same(host.querySelector('.texty__error').hidden, false);
    same(host.querySelector('[data-field="href"]').getAttribute('aria-invalid'), 'true');
    click(host, '[data-action="cancel"]');
    same(host.querySelector('.texty__panel[data-menu="link"]').hidden, true);
    done();
  });

  run('Enter in the link panel saves without submitting the form', () => {
    const { host, form, editor, done } = mount('<p>Doc</p>', true);
    let submits = 0;
    form.addEventListener('submit', event => { submits += 1; event.preventDefault(); });
    selectText(editor.content.querySelector('p').firstChild, 0, 3);
    click(host, '[data-tool="link"]');
    const input = host.querySelector('[data-field="href"]');
    input.value = 'https://example.com/doc';
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    input.dispatchEvent(event);
    same(event.defaultPrevented, true);
    same(submits, 0);
    same(editor.getHTML(), '<p><a href="https://example.com/doc">Doc</a></p>');
    done();
  });

  run('Ctrl+K opens the link panel', () => {
    const { host, editor, done } = mount('<p>Doc</p>');
    selectText(editor.content.querySelector('p').firstChild, 0, 3);
    const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true });
    editor.content.dispatchEvent(event);
    same(event.defaultPrevented, true);
    same(host.querySelector('.texty__panel[data-menu="link"]').hidden, false);
    same(document.activeElement, host.querySelector('[data-field="href"]'));
    done();
  });

  run('typing a space after a web address links it', () => {
    const cases = [
      ['<p>see https://example.com/a</p>', '<p>see <a href="https://example.com/a">https://example.com/a</a></p>'],
      ['<p>see www.example.com.</p>', '<p>see <a href="https://www.example.com">www.example.com</a>.</p>'],
      ['<p>(www.example.com/x)</p>', '<p>(<a href="https://www.example.com/x">www.example.com/x</a>)</p>'],
      ['<p>not a link: example.com</p>', '<p>not a link: example.com</p>']
    ];
    for (const [value, expected] of cases) {
      const { editor, done } = mount(value);
      caretIn(editor.content.querySelector('p'), true);
      editor.content.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
      same(editor.getHTML(), expected, value);
      done();
    }
  });

  run('plain-text paste links web addresses', () => {
    const html = Texty.textToHTML('Video https://x.example/v?a=1&b=2.\nAlso www.y.example', document);
    same(html, 'Video <a href="https://x.example/v?a=1&amp;b=2">https://x.example/v?a=1&amp;b=2</a>.' +
      '<br>Also <a href="https://www.y.example">www.y.example</a>');
  });

  function tableEditor(value) {
    const mounted = mount(value);
    mounted.table = () => mounted.editor.content.querySelector('table');
    mounted.shape = () => [...mounted.table().rows].map(row =>
      [...row.cells].map(cell => cell.tagName === 'TH' ? 'h' : 'd').join('')).join('|');
    mounted.act = (cell, action) => {
      caretIn(cell);
      click(mounted.host, '[data-tool="table"]');
      click(mounted.host, `[data-action="${action}"]`);
    };
    return mounted;
  }

  run('table panel inserts a table with a header row', () => {
    const { host, editor, table, shape, done } = tableEditor('<p>Parts</p>');
    caretIn(editor.content.querySelector('p'), true);
    click(host, '[data-tool="table"]');
    same(host.querySelector('[data-action="insert-table"]').closest('[hidden]'), null);
    same(host.querySelector('[data-action="row-below"]').closest('.texty__panel-section').hidden, true);
    setField(host, 'rows', '2');
    setField(host, 'columns', '3');
    setField(host, 'header', true);
    click(host, '[data-action="insert-table"]');
    check(table(), 'No table inserted');
    same(shape(), 'hhh|ddd|ddd');
    same(table().tHead.rows[0].cells[0].getAttribute('scope'), 'col');
    same(editor.getHTML().startsWith('<p>Parts</p><table><thead><tr><th scope="col">'), true, editor.getHTML());
    check(editor.content.querySelector('table').contains(getSelection().anchorNode), 'Caret not in the new table');
    done();
  });

  run('table panel adds and deletes rows and columns', () => {
    const t = tableEditor('<table><thead><tr><th scope="col">A</th><th scope="col">B</th></tr></thead>' +
      '<tbody><tr><td>1</td><td>2</td></tr></tbody></table>');
    const body = () => t.table().tBodies[0].rows[0];
    t.act(body().cells[0], 'row-below');
    same(t.shape(), 'hh|dd|dd');
    t.act(body().cells[1], 'column-right');
    same(t.shape(), 'hhh|ddd|ddd');
    same(t.table().tBodies[0].rows[0].cells[1].textContent, '2');
    t.act(body().cells[0], 'column-left');
    same(t.shape(), 'hhhh|dddd|dddd');
    same(body().cells[1].textContent, '1');
    t.act(body().cells[0], 'delete-column');
    same(t.shape(), 'hhh|ddd|ddd');
    t.act(body().cells[0], 'row-above');
    same(t.shape(), 'hhh|ddd|ddd|ddd');
    t.act(t.table().tBodies[0].rows[0].cells[0], 'delete-row');
    same(t.shape(), 'hhh|ddd|ddd');
    same(body().cells[0].textContent, '1');
    t.done();
  });

  run('a table at the end keeps a line after it, left out of getHTML', () => {
    const t = tableEditor('<table><tbody><tr><td>a</td></tr></tbody></table>');
    same(t.editor.content.lastElementChild.tagName, 'P', 'No paragraph after a loaded table');
    same(t.editor.getHTML(), '<table><tbody><tr><td>a</td></tr></tbody></table>');
    t.act(t.table().rows[0].cells[0], 'row-below');
    same(t.editor.content.lastElementChild.tagName, 'P', 'No paragraph after an edited table');
    same(t.editor.getHTML(), '<table><tbody><tr><td>a</td></tr><tr><td><br></td></tr></tbody></table>');
    t.done();
  });

  run('formatting buttons follow tags, not link or header styling', () => {
    const { host, editor, done } = mount(
      '<p><a href="https://a.example/">link</a> <u>under</u></p><table><thead><tr><th scope="col">Head</th></tr></thead><tbody><tr><td>x</td></tr></tbody></table>');
    const pressed = command => host.querySelector(`[data-command="${command}"]`).getAttribute('aria-pressed');
    caretIn(editor.content.querySelector('a').firstChild);
    editor.updateToolbar();
    same(pressed('underline'), 'false', 'Link reads as underlined');
    check(host.querySelector('[data-tool="link"]').classList.contains('texty__button--current'));
    caretIn(editor.content.querySelector('u').firstChild);
    editor.updateToolbar();
    same(pressed('underline'), 'true');
    caretIn(editor.content.querySelector('th').firstChild);
    editor.updateToolbar();
    same(pressed('bold'), 'false', 'Header cell reads as bold');
    check(host.querySelector('[data-tool="table"]').classList.contains('texty__button--current'));
    done();
  });

  run('table panel toggles the header row', () => {
    const t = tableEditor('<table><tbody><tr><td>A</td><td>B</td></tr><tr><td>1</td><td>2</td></tr></tbody></table>');
    t.act(t.table().rows[0].cells[0], 'toggle-header');
    same(t.shape(), 'hh|dd');
    check(t.table().tHead, 'No thead');
    same(t.table().rows[0].cells[1].textContent, 'B');
    t.act(t.table().rows[0].cells[0], 'toggle-header');
    same(t.shape(), 'dd|dd');
    same(t.table().tHead, null);
    same(t.editor.getHTML(), '<table><tbody><tr><td>A</td><td>B</td></tr><tr><td>1</td><td>2</td></tr></tbody></table>');
    t.done();
  });

  run('table panel deletes the table', () => {
    const t = tableEditor('<p>Before</p><table><tbody><tr><td>x</td></tr></tbody></table><p>After</p>');
    t.act(t.table().rows[0].cells[0], 'delete-table');
    same(t.table(), null);
    same(t.editor.getText().includes('x'), false);
    t.done();
  });

  run('deleting the last row or column removes the table', () => {
    for (const action of ['delete-row', 'delete-column']) {
      const t = tableEditor('<table><tbody><tr><td>only</td></tr></tbody></table>');
      t.act(t.table().rows[0].cells[0], action);
      same(t.table(), null, action);
      t.done();
    }
  });

  run('Tab moves between cells and adds a row at the end', () => {
    const t = tableEditor('<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table><p>after</p>');
    const tab = shift => {
      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true });
      t.editor.content.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const cellOfCaret = () => t.editor.closestInContent(getSelection().anchorNode, 'td, th');
    caretIn(t.table().rows[0].cells[0]);
    same(tab(false), true);
    same(cellOfCaret(), t.table().rows[0].cells[1]);
    same(tab(true), true);
    same(cellOfCaret(), t.table().rows[0].cells[0]);
    same(tab(true), false, 'Shift+Tab in the first cell should leave the editor');
    caretIn(t.table().rows[0].cells[1]);
    same(tab(false), true);
    same(t.shape(), 'dd|dd');
    same(cellOfCaret(), t.table().rows[1].cells[0]);
    caretIn(t.editor.content.querySelector('p'));
    same(tab(false), false, 'Tab outside a table should move focus as usual');
    t.done();
  });

  window.addEventListener('load', () => {
    document.querySelector('#summary').textContent =
      failures ? `${failures} failure(s)` : 'All tests passed';
    document.title = failures ? `FAIL (${failures}) Texty` : 'PASS Texty';
  });
})();
