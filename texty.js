(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Texty = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BLOCKED = new Set([
    'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH',
    'IMG', 'VIDEO', 'AUDIO', 'CANVAS', 'FORM', 'INPUT', 'TEXTAREA',
    'BUTTON', 'SELECT', 'OPTION', 'LINK', 'META', 'BASE'
  ]);
  const ALIASES = {
    B: 'STRONG', I: 'EM', DIV: 'P',
    H1: 'P', H2: 'P', H3: 'P', H4: 'P', H5: 'P', H6: 'P',
    BLOCKQUOTE: 'P'
  };
  const ALLOWED = new Set(['P', 'BR', 'STRONG', 'EM', 'U', 'UL', 'OL', 'LI']);
  const LIST_STYLE_VALUES = {
    UL: new Set(['disc', 'circle', 'square']),
    OL: new Set(['decimal', 'lower-alpha', 'lower-greek', 'lower-roman', 'upper-alpha', 'upper-roman'])
  };
  const ICONS = {
    bulletList: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">' +
      '<g fill="currentColor"><circle cx="3" cy="4" r="1.5"/><circle cx="3" cy="10" r="1.5"/><circle cx="3" cy="16" r="1.5"/></g>' +
      '<g stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M8 4h10M8 10h10M8 16h10"/></g></svg>',
    numberedList: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">' +
      '<g fill="currentColor" font-family="Arial, sans-serif" font-size="5.5" font-weight="700">' +
      '<text x="1" y="5.5">1</text><text x="1" y="11">2</text><text x="1" y="16.5">3</text></g>' +
      '<g stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M9 4h9M9 10h9M9 16h9"/></g></svg>',
    chevronDown: '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">' +
      '<path d="m2.5 4 3.5 4 3.5-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  const COMMANDS = [
    { command: 'bold', label: 'Bold', text: 'B' },
    { command: 'italic', label: 'Italic', text: 'I' },
    { command: 'underline', label: 'Underline', text: 'U' },
    { command: 'insertUnorderedList', label: 'Bullet list', icon: ICONS.bulletList },
    { command: 'insertOrderedList', label: 'Numbered list', icon: ICONS.numberedList }
  ];
  const LIST_STYLES = {
    insertUnorderedList: {
      tag: 'UL',
      label: 'Bullet list',
      menuLabel: 'Bullet list styles',
      options: [
        { value: '', label: 'Default', preview: '●' },
        { value: 'disc', label: 'Disc', preview: '●' },
        { value: 'circle', label: 'Circle', preview: '○' },
        { value: 'square', label: 'Square', preview: '■' }
      ]
    },
    insertOrderedList: {
      tag: 'OL',
      label: 'Numbered list',
      menuLabel: 'Numbered list styles',
      options: [
        { value: '', label: 'Default', preview: '1.' },
        { value: 'decimal', label: 'Decimal', preview: '1.' },
        { value: 'lower-alpha', label: 'Lower alpha', preview: 'a.' },
        { value: 'lower-greek', label: 'Lower Greek', preview: 'α.' },
        { value: 'lower-roman', label: 'Lower Roman', preview: 'i.' },
        { value: 'upper-alpha', label: 'Upper alpha', preview: 'A.' },
        { value: 'upper-roman', label: 'Upper Roman', preview: 'I.' }
      ]
    }
  };
  const BLOCK_LIKE = new Set([
    'ADDRESS', 'ARTICLE', 'ASIDE', 'DD', 'DL', 'DT', 'FIGCAPTION',
    'FIGURE', 'FOOTER', 'HEADER', 'HR', 'MAIN', 'NAV', 'SECTION',
    'TABLE', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR'
  ]);
  const TOP_LEVEL_BLOCKS = new Set(['P', 'UL', 'OL']);
  // Table wrappers carry no text of their own: their rows become paragraphs.
  const TABLE_WRAPPERS = new Set(['TABLE', 'THEAD', 'TBODY', 'TFOOT']);
  // Generic containers. Browsers wrap new lines in <div> (Chrome puts a list
  // created on such a line inside one), so a container that holds blocks is
  // unwrapped rather than turned into a paragraph, which would flatten them.
  const CONTAINERS = new Set([
    'DIV', 'BLOCKQUOTE', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'FOOTER',
    'ASIDE', 'NAV', 'FIGURE', 'ADDRESS'
  ]);
  const BLOCK_CHILDREN = new Set([
    'P', 'UL', 'OL', 'LI', 'PRE', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    ...CONTAINERS, ...TABLE_WRAPPERS
  ]);
  // Elements whose loss changes nothing a reader sees once the editor's
  // allowed formatting is kept: aliases and plain wrappers.
  const NEUTRAL = new Set(['B', 'I', 'DIV', 'SPAN', 'FONT']);

  function hasBlockChild(node) {
    for (const child of node.children) {
      if (BLOCK_CHILDREN.has(child.tagName)) return true;
    }
    return false;
  }

  function endsWithSpace(node) {
    const text = node.textContent;
    return !text || /\s$/.test(text);
  }

  // Tag names (lower case) in html that the sanitizer would drop or turn
  // into something else: links, tables, headings, rules, images and so on.
  function findUnsupported(input, doc = document) {
    const template = doc.createElement('template');
    template.innerHTML = String(input ?? '');
    const found = new Set();
    for (const element of template.content.querySelectorAll('*')) {
      const tag = element.tagName;
      if (ALLOWED.has(tag) || NEUTRAL.has(tag) || tag.includes(':')) continue;
      found.add(tag.toLowerCase());
    }
    return [...found];
  }

  function textToHTML(text, doc) {
    const container = doc.createElement('div');
    container.textContent = String(text ?? '');
    return container.innerHTML.replace(/\r\n|\r|\n/g, '<br>');
  }

  function sanitizeHTML(input, doc, wrapInline) {
    const template = doc.createElement('template');
    template.innerHTML = String(input ?? '');
    const output = doc.createElement('div');

    function makeList(node, tag) {
      const list = doc.createElement(tag.toLowerCase());
      let style = '';
      try {
        style = node.style.getPropertyValue('list-style-type').trim().toLowerCase();
      } catch (_) {}
      if (LIST_STYLE_VALUES[tag].has(style)) {
        list.setAttribute('style', `list-style-type: ${style};`);
      }
      copyChildren(node, list, false, true, false);
      return list;
    }

    function copyChildren(source, target, inParagraph = false, inList = false, inListItem = false) {
      for (const node of Array.from(source.childNodes)) {
        if (node.nodeType === 3) {
          if (inList && !inListItem) {
            if (!node.data.trim()) continue;
            const item = doc.createElement('li');
            item.append(doc.createTextNode(node.data));
            target.append(item);
          } else {
            target.append(doc.createTextNode(node.data));
          }
          continue;
        }
        if (node.nodeType !== 1) continue;

        const sourceTag = node.tagName;
        if (BLOCKED.has(sourceTag)) continue;

        if (!inParagraph && (TABLE_WRAPPERS.has(sourceTag) ||
            (CONTAINERS.has(sourceTag) && hasBlockChild(node)))) {
          copyChildren(node, target, false, inList, inListItem);
          continue;
        }

        const mappedTag = ALIASES[sourceTag] || sourceTag;

        if (mappedTag === 'P') {
          if (inParagraph) {
            if (target.childNodes.length) target.append(doc.createElement('br'));
            copyChildren(node, target, true, inList, inListItem);
          } else if (inList && !inListItem) {
            const item = doc.createElement('li');
            const paragraph = doc.createElement('p');
            copyChildren(node, paragraph, true, false, true);
            item.append(paragraph);
            target.append(item);
          } else {
            const paragraph = doc.createElement('p');
            copyChildren(node, paragraph, true, inList, inListItem);
            target.append(paragraph);
          }
          continue;
        }

        if (mappedTag === 'UL' || mappedTag === 'OL') {
          if (inParagraph) {
            if (target.childNodes.length) target.append(doc.createElement('br'));
            copyChildren(node, target, true, false, inListItem);
          } else if (inList && !inListItem) {
            const item = doc.createElement('li');
            item.append(makeList(node, mappedTag));
            target.append(item);
          } else {
            target.append(makeList(node, mappedTag));
          }
          continue;
        }

        if (mappedTag === 'LI') {
          if (inList) {
            const item = doc.createElement('li');
            copyChildren(node, item, false, false, true);
            target.append(item);
          } else if (inParagraph) {
            if (target.childNodes.length) target.append(doc.createElement('br'));
            copyChildren(node, target, true, false, inListItem);
          } else {
            const paragraph = doc.createElement('p');
            copyChildren(node, paragraph, true, false, inListItem);
            target.append(paragraph);
          }
          continue;
        }

        if (mappedTag === 'BR') {
          if (inList && !inListItem) {
            const item = doc.createElement('li');
            item.append(doc.createElement('br'));
            target.append(item);
          } else {
            target.append(doc.createElement('br'));
          }
          continue;
        }

        if (ALLOWED.has(mappedTag)) {
          const clean = doc.createElement(mappedTag.toLowerCase());
          if (inList && !inListItem) {
            const item = doc.createElement('li');
            copyChildren(node, clean, inParagraph, false, true);
            item.append(clean);
            target.append(item);
          } else {
            copyChildren(node, clean, inParagraph, inList, inListItem);
            target.append(clean);
          }
          continue;
        }

        const blockLike = BLOCK_LIKE.has(sourceTag);
        if (blockLike && !inParagraph) {
          if (inList && !inListItem) {
            const item = doc.createElement('li');
            copyChildren(node, item, false, false, true);
            target.append(item);
          } else {
            const paragraph = doc.createElement('p');
            copyChildren(node, paragraph, true, inList, inListItem);
            if (paragraph.childNodes.length) target.append(paragraph);
          }
        } else {
          // A block flattened into a paragraph (table cells into their row)
          // keeps a gap from the text before it, so words do not run together.
          if (blockLike && !endsWithSpace(target)) {
            target.append(sourceTag === 'TD' || sourceTag === 'TH'
              ? doc.createTextNode(' ')
              : doc.createElement('br'));
          }
          copyChildren(node, target, inParagraph, inList, inListItem);
        }
      }
    }

    copyChildren(template.content, output);

    // Put top-level inline runs into paragraphs so independent fragments do
    // not run together. Lists are already block-level and stay unwrapped.
    if (wrapInline) {
      const nodes = Array.from(output.childNodes);
      let paragraph = null;
      for (let index = 0; index < nodes.length; index += 1) {
        const node = nodes[index];
        if (node.nodeType === 1 && node.tagName === 'P' && !node.hasChildNodes()) {
          node.remove();
          paragraph = null;
          continue;
        }
        if (node.nodeType === 1 && TOP_LEVEL_BLOCKS.has(node.tagName)) {
          paragraph = null;
          continue;
        }
        if (node.nodeType === 3 && node.data.length === 0) {
          node.remove();
          continue;
        }
        if (node.nodeType === 3 && !node.data.trim()) {
          const previous = nodes[index - 1];
          const next = nodes[index + 1];
          const previousIsBlock = previous?.nodeType === 1 && TOP_LEVEL_BLOCKS.has(previous.tagName);
          const nextIsBlock = next?.nodeType === 1 && TOP_LEVEL_BLOCKS.has(next.tagName);
          if (!previous || !next || previousIsBlock || nextIsBlock) {
            node.remove();
            continue;
          }
        }
        if (!paragraph) {
          paragraph = doc.createElement('p');
          output.insertBefore(paragraph, node);
        }
        paragraph.append(node);
      }
    }

    return output.innerHTML;
  }

  function sanitize(input, doc = document) {
    return sanitizeHTML(input, doc, true);
  }

  function sanitizeFragment(input, doc = document) {
    return sanitizeHTML(input, doc, false);
  }

  class Editor {
    constructor(target, options = {}) {
      const host = typeof target === 'string'
        ? document.querySelector(target)
        : target;
      if (!host) throw new Error('Texty: target not found');

      this.options = {
        toolbar: true,
        ariaLabel: 'Rich text editor',
        ...options
      };
      this.listeners = new Set();
      this.suppressInput = false;
      this.textarea = host.tagName === 'TEXTAREA' ? host : null;
      this.initialValue = this.textarea ? this.textarea.value : host.innerHTML;
      this.host = this.textarea ? document.createElement('div') : host;

      if (this.textarea) {
        this.textarea.parentNode.insertBefore(this.host, this.textarea);
        this.textarea.hidden = true;
        this.textarea.setAttribute('aria-hidden', 'true');
      } else {
        host.replaceChildren();
      }

      this.root = document.createElement('div');
      this.root.className = 'texty';

      this.content = document.createElement('div');
      this.content.className = 'texty__content';
      this.content.contentEditable = 'true';
      this.content.setAttribute('role', 'textbox');
      this.content.setAttribute('aria-multiline', 'true');
      this.content.setAttribute('aria-label', this.options.ariaLabel);
      this.content.spellcheck = true;

      if (this.options.toolbar !== false) this.createToolbar();
      this.root.append(this.content);
      this.host.append(this.root);

      this.handleInput = () => {
        if (!this.suppressInput) this.emitChange();
      };
      this.handleSelection = () => this.updateToolbar();
      this.handlePaste = event => {
        event.preventDefault();
        const clipboard = event.clipboardData;
        const html = clipboard?.getData('text/html');
        const text = clipboard?.getData('text/plain') || '';
        const clean = html
          ? sanitizeFragment(html, this.content.ownerDocument)
          : textToHTML(text, this.content.ownerDocument);
        if (!clean) return;
        document.execCommand('insertHTML', false, clean);
      };
      this.handleDocumentPointerDown = event => {
        if (!this.root.contains(event.target)) this.closeMenus();
      };
      this.handleDocumentKeydown = event => {
        if (event.key !== 'Escape' || !this.toolbar) return;
        const open = this.toolbar.querySelector('.texty__menu:not([hidden])');
        if (!open) return;
        event.preventDefault();
        const command = open.dataset.menu;
        this.closeMenus();
        this.menuToggles.get(command)?.focus();
      };
      this.handleFocusOut = () => queueMicrotask(() => {
        if (!this.root.contains(document.activeElement)) this.closeMenus();
      });
      this.content.addEventListener('input', this.handleInput);
      this.content.addEventListener('paste', this.handlePaste);
      document.addEventListener('selectionchange', this.handleSelection);
      document.addEventListener('pointerdown', this.handleDocumentPointerDown);
      document.addEventListener('keydown', this.handleDocumentKeydown);
      this.root.addEventListener('focusout', this.handleFocusOut);

      // HTML the sanitizer would change (a link, a table) is reported here so
      // the host can warn or keep the field read-only. Until the first edit
      // the textarea keeps its original value, so loading a stored value and
      // submitting it unchanged does not lose anything.
      const startValue = this.options.value ?? this.initialValue;
      this.unsupported = findUnsupported(startValue, document);
      this.dirty = false;
      if (this.options.value !== undefined && this.options.value !== null) {
        this.setHTML(startValue);
      } else {
        this.render(startValue);
      }

      if (this.textarea?.form) {
        this.handleReset = () => queueMicrotask(() => {
          if (!this.root.isConnected) return;
          this.dirty = false;
          this.render(this.textarea.defaultValue);
        });
        this.handleSubmit = () => {
          if (this.dirty) this.syncTextarea();
        };
        this.textarea.form.addEventListener('reset', this.handleReset);
        this.textarea.form.addEventListener('submit', this.handleSubmit);
      }
    }

    getHTML() {
      return sanitize(this.content.innerHTML, this.content.ownerDocument);
    }

    getText() {
      return this.content.innerText;
    }

    setHTML(html) {
      this.render(html);
      this.dirty = true;
      this.syncTextarea();
    }

    render(html) {
      this.content.innerHTML = sanitize(html, this.content.ownerDocument);
    }

    focus() {
      this.content.focus();
    }

    onChange(fn) {
      if (typeof fn !== 'function') throw new TypeError('Texty: onChange expects a function');
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    syncTextarea() {
      if (this.textarea) this.textarea.value = this.getHTML();
    }

    emitChange() {
      this.dirty = true;
      const html = this.getHTML();
      this.syncTextarea();
      for (const listener of Array.from(this.listeners)) listener(html);
      if (typeof this.options.onChange === 'function') this.options.onChange(html);
    }

    createToolbar() {
      this.toolbar = document.createElement('div');
      this.toolbar.className = 'texty__toolbar';
      this.toolbar.setAttribute('role', 'toolbar');
      this.toolbar.setAttribute('aria-label', 'Text formatting');
      this.buttons = new Map();
      this.menuToggles = new Map();

      for (const item of COMMANDS) {
        const button = this.createCommandButton(item);
        this.buttons.set(item.command, button);
        const menuConfig = LIST_STYLES[item.command];
        if (!menuConfig) {
          this.toolbar.append(button);
          continue;
        }

        const group = document.createElement('span');
        group.className = 'texty__split';
        group.append(button);

        const toggle = this.createMenuToggle(item.command, menuConfig);
        this.menuToggles.set(item.command, toggle);
        group.append(toggle, this.createListMenu(item.command, menuConfig));
        this.toolbar.append(group);
      }

      this.root.append(this.toolbar);
    }

    createCommandButton(item) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'texty__button';
      button.dataset.command = item.command;
      if (item.icon) button.innerHTML = item.icon;
      else button.textContent = item.text;
      button.title = item.label;
      button.setAttribute('aria-label', item.label);
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('pointerdown', event => event.preventDefault());
      button.addEventListener('click', () => this.runCommand(item.command));
      return button;
    }

    createMenuToggle(command, menuConfig) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'texty__button texty__button--menu';
      toggle.dataset.menuFor = command;
      toggle.innerHTML = ICONS.chevronDown;
      toggle.title = menuConfig.menuLabel;
      toggle.setAttribute('aria-label', menuConfig.menuLabel);
      toggle.setAttribute('aria-haspopup', 'true');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.addEventListener('pointerdown', event => event.preventDefault());
      toggle.addEventListener('click', () => this.toggleListMenu(command));
      return toggle;
    }

    createListMenu(command, menuConfig) {
      const menu = document.createElement('div');
      menu.className = 'texty__menu';
      menu.dataset.menu = command;
      menu.hidden = true;
      menu.setAttribute('role', 'menu');
      menu.setAttribute('aria-label', menuConfig.menuLabel);

      for (const option of menuConfig.options) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'texty__menu-item';
        item.dataset.value = option.value;
        item.setAttribute('role', 'menuitemradio');
        item.setAttribute('aria-checked', 'false');
        item.addEventListener('pointerdown', event => event.preventDefault());
        item.addEventListener('click', () => this.applyListStyle(command, option.value));

        const marker = document.createElement('span');
        marker.className = 'texty__menu-marker';
        marker.setAttribute('aria-hidden', 'true');
        marker.textContent = option.preview;

        const label = document.createElement('span');
        label.textContent = option.label;
        item.append(marker, label);
        menu.append(item);
      }

      return menu;
    }

    getEditorRange() {
      const selection = document.getSelection();
      if (!selection || !selection.rangeCount || !selection.anchorNode ||
          !this.content.contains(selection.anchorNode)) return null;
      return selection.getRangeAt(0).cloneRange();
    }

    focusRange(range) {
      this.content.focus({ preventScroll: true });
      if (!range) return;
      const selection = document.getSelection();
      selection.removeAllRanges();
      selection.addRange(range.cloneRange());
    }

    restoreSelection() {
      this.focusRange(this.savedRange || this.getEditorRange());
    }

    runCommand(command) {
      const range = this.getEditorRange();
      this.focusRange(range);
      document.execCommand('styleWithCSS', false, false);
      document.execCommand(command, false, null);
      this.updateToolbar();
    }

    toggleListMenu(command) {
      const menu = this.toolbar.querySelector(`[data-menu="${command}"]`);
      const toggle = this.menuToggles.get(command);
      const shouldOpen = menu.hidden;
      this.closeMenus();
      if (!shouldOpen) return;

      this.savedRange = this.getEditorRange();
      this.updateListMenuState(command);
      menu.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
    }

    closeMenus() {
      if (!this.toolbar) return;
      for (const menu of this.toolbar.querySelectorAll('.texty__menu')) {
        menu.hidden = true;
        this.menuToggles.get(menu.dataset.menu)?.setAttribute('aria-expanded', 'false');
      }
    }

    updateListMenuState(command) {
      const config = LIST_STYLES[command];
      const range = this.savedRange || this.getEditorRange();
      let current = '';
      if (range) {
        let node = range.commonAncestorContainer;
        if (node.nodeType === 3) node = node.parentElement;
        const list = node?.closest?.(config.tag);
        if (list && this.content.contains(list)) {
          current = list.style.getPropertyValue('list-style-type').trim();
        }
      }
      for (const item of this.toolbar.querySelectorAll(`[data-menu="${command}"] [data-value]`)) {
        item.setAttribute('aria-checked', String(item.dataset.value === current));
      }
    }

    selectedLists(tag) {
      const range = this.getEditorRange();
      if (!range) return [];
      return [...this.content.querySelectorAll(tag)].filter(list => {
        try { return range.intersectsNode(list); } catch (_) { return false; }
      });
    }

    applyListStyle(command, style) {
      const config = LIST_STYLES[command];
      if (!config) return;

      this.restoreSelection();
      let lists = this.selectedLists(config.tag);
      this.suppressInput = true;
      try {
        if (!lists.length) {
          document.execCommand('styleWithCSS', false, false);
          document.execCommand(command, false, null);
          lists = this.selectedLists(config.tag);
        }
        for (const list of lists) {
          if (style) list.setAttribute('style', `list-style-type: ${style};`);
          else list.removeAttribute('style');
        }
        this.updateToolbar();
        this.emitChange();
      } finally {
        queueMicrotask(() => { this.suppressInput = false; });
      }
      this.closeMenus();
    }

    updateToolbar() {
      if (!this.buttons) return;
      const selection = document.getSelection();
      if (!selection || !selection.anchorNode || !this.content.contains(selection.anchorNode)) return;
      for (const [command, button] of this.buttons) {
        let active = false;
        try { active = document.queryCommandState(command); } catch (_) {}
        button.setAttribute('aria-pressed', String(active));
      }
    }

    destroy() {
      document.removeEventListener('selectionchange', this.handleSelection);
      document.removeEventListener('pointerdown', this.handleDocumentPointerDown);
      document.removeEventListener('keydown', this.handleDocumentKeydown);
      this.content.removeEventListener('input', this.handleInput);
      this.content.removeEventListener('paste', this.handlePaste);
      this.root.removeEventListener('focusout', this.handleFocusOut);
      if (this.textarea?.form && this.handleReset) {
        this.textarea.form.removeEventListener('reset', this.handleReset);
        this.textarea.form.removeEventListener('submit', this.handleSubmit);
      }
      if (this.textarea && this.dirty) this.syncTextarea();
      const html = this.getHTML();
      this.root.remove();
      if (this.textarea) {
        this.textarea.hidden = false;
        this.textarea.removeAttribute('aria-hidden');
        this.host.remove();
      } else {
        this.host.innerHTML = html;
      }
      this.listeners.clear();
      this.savedRange = null;
    }
  }

  return {
    Editor,
    create: (target, options) => new Editor(target, options),
    sanitize,
    findUnsupported,
    textToHTML
  };
});
