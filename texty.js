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
    link: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">' +
      '<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5l-1 1"/>' +
      '<path d="M11.5 8.5a3.5 3.5 0 0 0-5 0L4 11a3.5 3.5 0 0 0 5 5l1-1"/></g></svg>',
    table: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">' +
      '<g fill="none" stroke="currentColor" stroke-width="1.6">' +
      '<rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/>' +
      '<path d="M2.5 8h15M2.5 12.25h15M7.5 8v8.5M12.5 8v8.5"/></g></svg>',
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
  const TOP_LEVEL_BLOCKS = new Set(['P', 'UL', 'OL', 'TABLE']);
  // Row groups found outside a table carry no text of their own: their rows
  // become paragraphs. Inside a table they are kept (makeTable).
  const TABLE_WRAPPERS = new Set(['THEAD', 'TBODY', 'TFOOT']);
  const TABLE_PARTS = new Set(['TABLE', 'CAPTION', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD']);
  const SPAN_VALUE = /^[1-9][0-9]?$/;
  const SCOPES = new Set(['row', 'col', 'rowgroup', 'colgroup']);
  // Generic containers. Browsers wrap new lines in <div> (Chrome puts a list
  // created on such a line inside one), so a container that holds blocks is
  // unwrapped rather than turned into a paragraph, which would flatten them.
  const CONTAINERS = new Set([
    'DIV', 'BLOCKQUOTE', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'FOOTER',
    'ASIDE', 'NAV', 'FIGURE', 'ADDRESS'
  ]);
  const BLOCK_CHILDREN = new Set([
    'P', 'UL', 'OL', 'LI', 'PRE', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'TABLE', ...CONTAINERS, ...TABLE_WRAPPERS
  ]);
  // Elements whose loss changes nothing a reader sees once the editor's
  // allowed formatting is kept: aliases, plain wrappers, column widths.
  const NEUTRAL = new Set(['B', 'I', 'DIV', 'SPAN', 'FONT', 'COLGROUP', 'COL']);

  // A link target Texty keeps: http(s) or mailto, with no whitespace or
  // control characters (which can hide a scheme, as in "java\nscript:").
  // The same rule as a typical server-side allowlist, so what the editor
  // shows is what the server will keep.
  function safeHref(value) {
    const href = String(value ?? '').trim();
    if (!href || /[\u0000- \u007f]/.test(href)) return '';
    if (/^mailto:./i.test(href)) return href;
    if (!/^https?:\/\//i.test(href)) return '';
    try {
      return new URL(href).hostname ? href : '';
    } catch (_) {
      return '';
    }
  }

  // What a person typed into the link box, as a link target: adds https://
  // to a bare host ("www.example.com/x") and mailto: to an email address.
  function normalizeLink(value) {
    const input = String(value ?? '').trim();
    if (safeHref(input)) return input;
    if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(input)) return safeHref(`mailto:${input}`);
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#]|$)/i.test(input)) return safeHref(`https://${input}`);
    return '';
  }

  function hasBlockChild(node) {
    for (const child of node.children) {
      if (BLOCK_CHILDREN.has(child.tagName)) return true;
    }
    return false;
  }

  function endsWithSpace(node) {
    if (node.lastChild?.nodeName === 'BR') return true;
    const text = node.textContent;
    return !text || /\s$/.test(text);
  }

  // Tag names (lower case) in html that the sanitizer would drop or turn
  // into something else: headings, rules, images, links whose target it
  // refuses (reported as "a"), and so on.
  function findUnsupported(input, doc = document) {
    const template = doc.createElement('template');
    template.innerHTML = String(input ?? '');
    const found = new Set();
    for (const element of template.content.querySelectorAll('*')) {
      const tag = element.tagName;
      if (tag === 'A') {
        if (element.hasAttribute('href') && !safeHref(element.getAttribute('href'))) found.add('a');
        continue;
      }
      if (ALLOWED.has(tag) || TABLE_PARTS.has(tag) || NEUTRAL.has(tag) || tag.includes(':')) continue;
      found.add(tag.toLowerCase());
    }
    return [...found];
  }

  const URL_IN_TEXT = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi;

  // Strip punctuation that ends a sentence rather than the address, and a
  // closing bracket with no opening one in the address.
  function trimUrl(url) {
    let end = url.length;
    while (end > 0) {
      const last = url[end - 1];
      if ('.,;:!?\'"'.includes(last)) { end -= 1; continue; }
      if (last === ')' && (url.slice(0, end).match(/\(/g) || []).length <
          (url.slice(0, end).match(/\)/g) || []).length) { end -= 1; continue; }
      break;
    }
    return url.slice(0, end);
  }

  function escapeHTML(text, doc) {
    const container = doc.createElement('div');
    container.textContent = String(text ?? '');
    return container.innerHTML;
  }

  function escapeAttribute(text) {
    return String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Plain text as HTML: escaped, newlines as <br>, web addresses as links.
  function textToHTML(text, doc) {
    const source = String(text ?? '');
    let html = '';
    let last = 0;
    for (const match of source.matchAll(URL_IN_TEXT)) {
      const url = trimUrl(match[0]);
      const href = normalizeLink(url);
      if (!href) continue;
      html += escapeHTML(source.slice(last, match.index), doc) +
        `<a href="${escapeAttribute(href)}">${escapeHTML(url, doc)}</a>`;
      last = match.index + url.length;
    }
    html += escapeHTML(source.slice(last), doc);
    return html.replace(/\r\n|\r|\n/g, '<br>');
  }

  function sanitizeHTML(input, doc, wrapInline) {
    const template = doc.createElement('template');
    template.innerHTML = String(input ?? '');
    const output = doc.createElement('div');
    let inLink = false;

    function makeLink(node, href) {
      const link = doc.createElement('a');
      link.setAttribute('href', href);
      const title = (node.getAttribute('title') || '').trim();
      if (title) link.setAttribute('title', title.slice(0, 300));
      if (node.getAttribute('target') === '_blank') {
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
      }
      // Link content is inline: block children become line breaks.
      inLink = true;
      try {
        copyChildren(node, link, true, false, false);
      } finally {
        inLink = false;
      }
      return link;
    }

    function makeCell(node) {
      const cell = doc.createElement(node.tagName.toLowerCase());
      for (const name of ['colspan', 'rowspan']) {
        const value = (node.getAttribute(name) || '').trim();
        if (SPAN_VALUE.test(value) && value !== '1') cell.setAttribute(name, value);
      }
      const scope = (node.getAttribute('scope') || '').trim().toLowerCase();
      if (node.tagName === 'TH' && SCOPES.has(scope)) cell.setAttribute('scope', scope);
      copyChildren(node, cell, false, false, true);
      return cell;
    }

    // Input is always parsed HTML, and the parser already moves text and
    // other content out of table structure (before the table), so only
    // rows and cells are looked for here.
    function makeRow(node) {
      const row = doc.createElement('tr');
      for (const child of node.children) {
        if (child.tagName === 'TD' || child.tagName === 'TH') row.append(makeCell(child));
      }
      return row.cells.length ? row : null;
    }

    function fillSection(section, node) {
      for (const child of node.children) {
        const row = child.tagName === 'TR' ? makeRow(child) : null;
        if (row) section.append(row);
      }
      return section;
    }

    function makeTable(node) {
      const table = doc.createElement('table');
      let body = null;
      for (const child of node.children) {
        const tag = child.tagName;
        if (tag === 'CAPTION' && !table.hasChildNodes()) {
          const caption = doc.createElement('caption');
          copyChildren(child, caption, true);
          if (caption.textContent.trim()) table.append(caption);
        } else if (TABLE_WRAPPERS.has(tag)) {
          const section = fillSection(doc.createElement(tag.toLowerCase()), child);
          if (section.rows.length) table.append(section);
          body = null;
        } else if (tag === 'TR') {
          const row = makeRow(child);
          if (!row) continue;
          if (!body) {
            body = doc.createElement('tbody');
            table.append(body);
          }
          body.append(row);
        }
      }
      if (body && !body.rows.length) body.remove();
      return table.rows.length ? table : null;
    }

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

        if (sourceTag === 'A' && !inLink) {
          const href = safeHref(node.getAttribute('href'));
          if (href) {
            const link = makeLink(node, href);
            if (link.hasChildNodes()) {
              if (inList && !inListItem) {
                const item = doc.createElement('li');
                item.append(link);
                target.append(item);
              } else {
                target.append(link);
              }
            }
            continue;
          }
        }

        if (sourceTag === 'TABLE' && !inParagraph) {
          const table = makeTable(node);
          if (table) {
            if (inList && !inListItem) {
              const item = doc.createElement('li');
              item.append(table);
              target.append(item);
            } else {
              target.append(table);
            }
            continue;
          }
        }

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
        const open = this.toolbar.querySelector('.texty__menu:not([hidden]), .texty__panel:not([hidden])');
        if (!open) return;
        event.preventDefault();
        const command = open.dataset.menu;
        this.closeMenus();
        // A panel was opened to work on the text: go back to it.
        if (open.classList.contains('texty__panel')) this.restoreSelection();
        else this.menuToggles.get(command)?.focus();
      };
      // Close menus when focus moves to something outside the editor (Tab
      // away). Not when it goes to nothing for a moment, as when a panel
      // button is pressed (Safari never focuses buttons): closing then
      // would hide the button before its click. Clicks outside the editor
      // close menus through the pointerdown listener instead.
      this.handleFocusOut = event => {
        const next = event.relatedTarget;
        if (next && !this.root.contains(next)) this.closeMenus();
      };
      this.handleKeydown = event => {
        if (event.isComposing) return;
        const key = event.key;
        const modifier = event.ctrlKey || event.metaKey;
        if (modifier && !event.altKey && !event.shiftKey && key.toLowerCase() === 'k') {
          if (!this.linkPanel) return;
          event.preventDefault();
          this.openLinkPanel();
          return;
        }
        if (key === 'Tab' && !modifier && !event.altKey && this.moveBetweenCells(event.shiftKey)) {
          event.preventDefault();
          return;
        }
        if ((key === ' ' || key === 'Enter') && !modifier && !event.altKey) this.autolink();
      };
      this.content.addEventListener('keydown', this.handleKeydown);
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
      // Trailing empty paragraphs are editing room, not content.
      return sanitize(this.content.innerHTML, this.content.ownerDocument)
        .replace(/(?:<p><br><\/p>)+$/, '');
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
      this.keepLineAfterTable();
    }

    // A caret cannot be put below a table that ends the content, so one
    // empty paragraph follows it. getHTML() leaves such paragraphs out.
    keepLineAfterTable() {
      if (this.content.lastElementChild?.tagName !== 'TABLE') return;
      const paragraph = document.createElement('p');
      paragraph.append(document.createElement('br'));
      this.content.append(paragraph);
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

      this.toolbar.append(this.createLinkTool(), this.createTableTool());
      this.root.append(this.toolbar);
    }

    // A toolbar button that opens a panel below it.
    createPanelButton(name, label, icon) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'texty__button';
      button.dataset.tool = name;
      button.innerHTML = icon;
      button.title = label;
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', 'false');
      button.addEventListener('pointerdown', event => event.preventDefault());
      this.menuToggles.set(name, button);
      return button;
    }

    createPanel(name, label) {
      const panel = document.createElement('div');
      panel.className = 'texty__panel';
      panel.dataset.menu = name;
      panel.hidden = true;
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', label);
      // Enter in a panel field acts on the panel, never submits the host form.
      panel.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.target.tagName === 'BUTTON') return;
        event.preventDefault();
        panel.querySelector('[data-default]')?.click();
      });
      return panel;
    }

    createField(labelText, input) {
      const label = document.createElement('label');
      label.className = 'texty__field';
      const text = document.createElement('span');
      text.textContent = labelText;
      label.append(text, input);
      return label;
    }

    // Panel fields have no name, so the host form never submits them, and
    // no constraints (type="url", required), so they never block its submit.
    createInput(field, attributes = {}) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'texty__input';
      input.dataset.field = field;
      input.autocomplete = 'off';
      for (const [name, value] of Object.entries(attributes)) input.setAttribute(name, value);
      return input;
    }

    createCheckbox(field, labelText) {
      const label = document.createElement('label');
      label.className = 'texty__check';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.field = field;
      label.append(input, document.createTextNode(` ${labelText}`));
      return label;
    }

    createPanelAction(action, text, handler, isDefault = false) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'texty__action';
      button.dataset.action = action;
      button.textContent = text;
      if (isDefault) button.dataset.default = '';
      button.addEventListener('click', handler);
      return button;
    }

    createLinkTool() {
      const group = document.createElement('span');
      group.className = 'texty__group';
      const button = this.createPanelButton('link', 'Link (Ctrl+K)', ICONS.link);
      button.addEventListener('click', () => {
        if (this.linkPanel.hidden) this.openLinkPanel();
        else this.closeMenus();
      });

      const panel = this.createPanel('link', 'Link');
      this.linkInputs = {
        href: this.createInput('href', { inputmode: 'url', spellcheck: 'false', placeholder: 'https://' }),
        text: this.createInput('text')
      };
      const blank = this.createCheckbox('blank', 'Open in a new window');
      this.linkInputs.blank = blank.querySelector('input');
      this.linkError = document.createElement('p');
      this.linkError.className = 'texty__error';
      this.linkError.setAttribute('role', 'alert');
      this.linkError.hidden = true;
      const actions = document.createElement('div');
      actions.className = 'texty__actions';
      this.linkRemove = this.createPanelAction('remove', 'Remove link', () => this.removeLink());
      actions.append(
        this.createPanelAction('save', 'Save', () => this.saveLink(), true),
        this.linkRemove,
        this.createPanelAction('cancel', 'Cancel', () => { this.closeMenus(); this.restoreSelection(); })
      );
      panel.append(
        this.createField('Address', this.linkInputs.href),
        this.createField('Text to show', this.linkInputs.text),
        blank, this.linkError, actions
      );
      this.linkButton = button;
      this.linkPanel = panel;
      group.append(button, panel);
      return group;
    }

    createTableTool() {
      const group = document.createElement('span');
      group.className = 'texty__group';
      const button = this.createPanelButton('table', 'Table', ICONS.table);
      button.addEventListener('click', () => {
        if (this.tablePanel.hidden) this.openTablePanel();
        else this.closeMenus();
      });

      const panel = this.createPanel('table', 'Table');
      const select = (field, max, value) => {
        const element = document.createElement('select');
        element.className = 'texty__input';
        element.dataset.field = field;
        for (let n = 1; n <= max; n += 1) element.add(new Option(String(n), String(n), false, n === value));
        return element;
      };
      this.tableInputs = { rows: select('rows', 20, 2), columns: select('columns', 8, 2) };
      const header = this.createCheckbox('header', 'Header row');
      this.tableInputs.header = header.querySelector('input');
      this.tableInputs.header.checked = true;

      this.tableInsert = document.createElement('div');
      this.tableInsert.className = 'texty__panel-section';
      const sizes = document.createElement('div');
      sizes.className = 'texty__row';
      sizes.append(this.createField('Rows', this.tableInputs.rows), this.createField('Columns', this.tableInputs.columns));
      const insertActions = document.createElement('div');
      insertActions.className = 'texty__actions';
      insertActions.append(this.createPanelAction('insert-table', 'Insert table', () => this.insertTableFromPanel(), true));
      this.tableInsert.append(sizes, header, insertActions);

      this.tableEdit = document.createElement('div');
      this.tableEdit.className = 'texty__panel-section texty__grid';
      const edit = (action, text, run) => this.createPanelAction(action, text, () => this.editTable(run));
      this.tableHeaderToggle = edit('toggle-header', 'Header row', (table, cell) => this.toggleHeaderRow(table, cell));
      this.tableEdit.append(
        edit('row-above', 'Row above', (table, cell) => this.insertRow(table, cell, false)),
        edit('row-below', 'Row below', (table, cell) => this.insertRow(table, cell, true)),
        edit('column-left', 'Column left', (table, cell) => this.insertColumn(table, cell, false)),
        edit('column-right', 'Column right', (table, cell) => this.insertColumn(table, cell, true)),
        edit('delete-row', 'Delete row', (table, cell) => this.deleteRow(table, cell)),
        edit('delete-column', 'Delete column', (table, cell) => this.deleteColumn(table, cell)),
        this.tableHeaderToggle,
        edit('delete-table', 'Delete table', () => null)
      );
      this.tableEdit.lastChild.classList.add('texty__action--danger');
      panel.append(this.tableInsert, this.tableEdit);
      this.tableButton = button;
      this.tablePanel = panel;
      group.append(button, panel);
      return group;
    }

    closestInContent(node, selector) {
      const element = node?.nodeType === 3 ? node.parentElement : node;
      const found = element?.closest?.(selector);
      return found && this.content.contains(found) && found !== this.content ? found : null;
    }

    // The saved selection, or a caret at the end of the content.
    rangeOrEnd() {
      const range = this.getEditorRange();
      if (range) return range;
      const end = document.createRange();
      end.selectNodeContents(this.content);
      end.collapse(false);
      return end;
    }

    openPanel(name, panel) {
      this.closeMenus();
      panel.hidden = false;
      this.menuToggles.get(name)?.setAttribute('aria-expanded', 'true');
    }

    openLinkPanel() {
      const range = this.rangeOrEnd();
      this.savedRange = range;
      const link = this.closestInContent(range.startContainer, 'a') ||
        this.closestInContent(range.endContainer, 'a');
      this.editingLink = link;
      this.linkInputs.href.value = link ? link.getAttribute('href') || '' : '';
      this.linkInputs.text.value = link ? link.textContent : range.toString();
      this.linkInputs.blank.checked = link ? link.getAttribute('target') === '_blank' : false;
      this.linkRemove.hidden = !link;
      this.linkError.hidden = true;
      this.linkInputs.href.removeAttribute('aria-invalid');
      this.openPanel('link', this.linkPanel);
      this.linkInputs.href.focus();
      this.linkInputs.href.select();
    }

    linkHTML(href, text, blank) {
      const doc = this.content.ownerDocument;
      const target = blank ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${escapeAttribute(href)}"${target}>${escapeHTML(text, doc)}</a>`;
    }

    setLinkTarget(link, blank) {
      if (blank) {
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
      } else {
        link.removeAttribute('target');
        link.removeAttribute('rel');
      }
    }

    saveLink() {
      const href = normalizeLink(this.linkInputs.href.value);
      if (!href) {
        this.linkError.textContent = 'Enter a web address (https://…) or an email address.';
        this.linkError.hidden = false;
        this.linkInputs.href.setAttribute('aria-invalid', 'true');
        this.linkInputs.href.focus();
        return;
      }
      const text = this.linkInputs.text.value;
      const blank = this.linkInputs.blank.checked;
      const link = this.editingLink?.isConnected ? this.editingLink : null;
      this.closeMenus();
      this.restoreSelection();
      this.suppressInput = true;
      try {
        if (link) {
          // Select the link and write it again, so the change can be undone.
          const range = document.createRange();
          range.selectNode(link);
          this.focusRange(range);
          const shown = text.trim() && text !== link.textContent ? text : null;
          if (shown) {
            document.execCommand('insertHTML', false, this.linkHTML(href, shown, blank));
          } else {
            link.setAttribute('href', href);
            this.setLinkTarget(link, blank);
            const after = document.createRange();
            after.setStartAfter(link);
            this.focusRange(after);
          }
        } else {
          const range = this.getEditorRange();
          const selected = range ? range.toString() : '';
          if (range && !range.collapsed && (!text.trim() || text === selected)) {
            document.execCommand('createLink', false, href);
            const now = this.getEditorRange();
            for (const created of this.content.querySelectorAll('a')) {
              let inside = false;
              try { inside = now && now.intersectsNode(created); } catch (_) {}
              if (inside && created.getAttribute('href') === href) this.setLinkTarget(created, blank);
            }
          } else {
            const shown = text.trim() ? text : href.replace(/^mailto:/i, '');
            document.execCommand('insertHTML', false, this.linkHTML(href, shown, blank));
          }
        }
        this.updateToolbar();
        this.emitChange();
      } finally {
        queueMicrotask(() => { this.suppressInput = false; });
      }
    }

    removeLink() {
      const link = this.editingLink?.isConnected ? this.editingLink : null;
      this.closeMenus();
      if (!link) {
        this.restoreSelection();
        return;
      }
      const range = document.createRange();
      range.selectNodeContents(link);
      this.focusRange(range);
      this.suppressInput = true;
      try {
        document.execCommand('unlink', false, null);
        this.updateToolbar();
        this.emitChange();
      } finally {
        queueMicrotask(() => { this.suppressInput = false; });
      }
    }

    // Typing a space or Enter after a web address turns it into a link.
    autolink() {
      const selection = document.getSelection();
      if (!selection || !selection.isCollapsed || !selection.rangeCount) return;
      let node = selection.anchorNode;
      let offset = selection.anchorOffset;
      // A caret placed on an element (after its last child, say) counts as
      // the end of the text just before it.
      if (node?.nodeType === 1 && offset > 0 && node.childNodes[offset - 1]?.nodeType === 3) {
        node = node.childNodes[offset - 1];
        offset = node.data.length;
      }
      if (!node || node.nodeType !== 3 || !this.content.contains(node)) return;
      if (this.closestInContent(node, 'a')) return;
      const before = node.data.slice(0, offset);
      const match = /(?:^|[\s(])((?:https?:\/\/|www\.)[^\s<>"]+)$/i.exec(before);
      if (!match) return;
      const url = trimUrl(match[1]);
      const href = normalizeLink(url);
      if (!href) return;
      const start = before.length - match[1].length;
      const trailing = match[1].length - url.length;
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + url.length);
      this.suppressInput = true;
      try {
        this.focusRange(range);
        document.execCommand('createLink', false, href);
        const link = this.closestInContent(document.getSelection().anchorNode, 'a') ||
          [...this.content.querySelectorAll('a')].find(a => a.getAttribute('href') === href && a.textContent === url);
        const caret = document.createRange();
        if (link && trailing && link.nextSibling?.nodeType === 3) {
          caret.setStart(link.nextSibling, Math.min(trailing, link.nextSibling.data.length));
        } else if (link) {
          caret.setStartAfter(link);
        } else {
          caret.setStart(node, Math.min(start + match[1].length, node.data.length));
        }
        this.focusRange(caret);
        this.emitChange();
      } finally {
        queueMicrotask(() => { this.suppressInput = false; });
      }
    }

    openTablePanel() {
      const range = this.rangeOrEnd();
      this.savedRange = range;
      this.editingCell = this.closestInContent(range.startContainer, 'td, th');
      const inTable = Boolean(this.editingCell);
      this.tableInsert.hidden = inTable;
      this.tableEdit.hidden = !inTable;
      if (inTable) {
        const table = this.editingCell.closest('table');
        this.tableHeaderToggle.setAttribute('aria-pressed', String(Boolean(table.tHead)));
      }
      this.openPanel('table', this.tablePanel);
      (inTable ? this.tableEdit.querySelector('button') : this.tableInputs.rows).focus();
    }

    emptyCell(tag) {
      const cell = document.createElement(tag);
      if (tag === 'th') cell.setAttribute('scope', 'col');
      cell.append(document.createElement('br'));
      return cell;
    }

    insertTableFromPanel() {
      const rows = Number(this.tableInputs.rows.value) || 1;
      const columns = Number(this.tableInputs.columns.value) || 1;
      const header = this.tableInputs.header.checked;
      this.closeMenus();
      this.restoreSelection();
      this.insertTable(rows, columns, header);
    }

    // Inserts rows × columns of body cells (plus a header row) at the
    // selection, with an empty paragraph after it to carry on typing.
    insertTable(rows, columns, header = false) {
      const row = tag => `<tr>${Array(columns).fill(tag === 'th' ? '<th scope="col"><br></th>' : '<td><br></td>').join('')}</tr>`;
      const html = '<table data-texty-new="">' +
        (header ? `<thead>${row('th')}</thead>` : '') +
        `<tbody>${Array(rows).fill(row('td')).join('')}</tbody></table><p><br></p>`;
      if (!this.getEditorRange()) this.focusRange(this.rangeOrEnd());
      this.suppressInput = true;
      try {
        document.execCommand('insertHTML', false, html);
        const table = this.content.querySelector('table[data-texty-new]');
        if (table) {
          table.removeAttribute('data-texty-new');
          this.placeCaret(table.querySelector('td, th'));
        }
        this.emitChange();
      } finally {
        queueMicrotask(() => { this.suppressInput = false; });
      }
    }

    placeCaret(element) {
      if (!element) return;
      const range = document.createRange();
      range.selectNodeContents(element);
      range.collapse(true);
      this.focusRange(range);
    }

    cellsOf(table) {
      return [...table.querySelectorAll('td, th')].filter(cell => cell.closest('table') === table);
    }

    // Runs a table change on a copy of the table, then puts the copy in
    // place through the browser's editing commands, so Ctrl+Z undoes it.
    // run(table, cell) changes the copy and returns the cell to put the
    // caret in, or null to remove the table.
    editTable(run) {
      const cell = this.editingCell?.isConnected ? this.editingCell : null;
      this.closeMenus();
      if (!cell) {
        this.restoreSelection();
        return;
      }
      this.replaceTable(cell.closest('table'), cell, run);
    }

    replaceTable(table, cell, run) {
      const index = this.cellsOf(table).indexOf(cell);
      const copy = table.cloneNode(true);
      const copyCell = this.cellsOf(copy)[index];
      const caretCell = run(copy, copyCell);
      const range = document.createRange();
      range.selectNode(table);
      this.focusRange(range);
      this.suppressInput = true;
      try {
        if (caretCell && copy.rows.length) {
          caretCell.setAttribute('data-texty-caret', '');
          document.execCommand('insertHTML', false, copy.outerHTML);
          const marked = this.content.querySelector('[data-texty-caret]');
          marked?.removeAttribute('data-texty-caret');
          this.keepLineAfterTable();
          this.placeCaret(marked);
        } else {
          document.execCommand('insertHTML', false, '<p><br></p>');
        }
        this.updateToolbar();
        this.emitChange();
      } finally {
        queueMicrotask(() => { this.suppressInput = false; });
      }
    }

    // Column operations count cells by position in their row; merged cells
    // (colspan) from pasted tables are not split.
    insertRow(table, cell, after) {
      const row = cell.parentElement;
      const header = row.parentElement.tagName === 'THEAD';
      const width = [...table.rows].reduce((max, r) =>
        Math.max(max, [...r.cells].reduce((sum, c) => sum + (c.colSpan || 1), 0)), 0);
      const fresh = document.createElement('tr');
      for (let n = 0; n < width; n += 1) fresh.append(this.emptyCell(header ? 'th' : 'td'));
      if (after) row.after(fresh);
      else row.before(fresh);
      return fresh.cells[Math.min(cell.cellIndex, fresh.cells.length - 1)];
    }

    insertColumn(table, cell, after) {
      const column = cell.cellIndex;
      let caret = null;
      for (const row of table.rows) {
        if (!row.cells.length) continue;
        const reference = row.cells[Math.min(column, row.cells.length - 1)];
        const header = row.parentElement.tagName === 'THEAD' || reference.tagName === 'TH';
        const fresh = this.emptyCell(header ? 'th' : 'td');
        if (after) reference.after(fresh);
        else reference.before(fresh);
        if (row === cell.parentElement) caret = fresh;
      }
      return caret;
    }

    deleteRow(table, cell) {
      const row = cell.parentElement;
      if (table.rows.length <= 1) return null;
      const rows = [...table.rows];
      const index = rows.indexOf(row);
      const section = row.parentElement;
      row.remove();
      if (!section.rows.length) section.remove();
      const next = rows[index + 1] || rows[index - 1];
      return next.cells[Math.min(cell.cellIndex, next.cells.length - 1)];
    }

    deleteColumn(table, cell) {
      const column = cell.cellIndex;
      if (![...table.rows].some(row => row.cells.length > 1)) return null;
      const row = cell.parentElement;
      for (const each of table.rows) {
        if (each.cells.length > 1) each.cells[Math.min(column, each.cells.length - 1)].remove();
      }
      return row.cells[Math.min(column, row.cells.length - 1)] || table.querySelector('td, th');
    }

    retagCell(cell, tag) {
      const fresh = document.createElement(tag);
      for (const name of ['colspan', 'rowspan']) {
        if (cell.hasAttribute(name)) fresh.setAttribute(name, cell.getAttribute(name));
      }
      if (tag === 'th') fresh.setAttribute('scope', 'col');
      fresh.append(...cell.childNodes);
      cell.replaceWith(fresh);
      return fresh;
    }

    // Header row on: the first row moves into <thead> as <th scope="col">.
    // Off: the header rows go back to the top of the body as <td>.
    toggleHeaderRow(table, cell) {
      let caret = null;
      const remember = (old, fresh) => { if (old === cell) caret = fresh; };
      if (table.tHead) {
        const head = table.tHead;
        let body = table.tBodies[0];
        if (!body) {
          body = document.createElement('tbody');
          head.after(body);
        }
        for (const row of [...head.rows].reverse()) {
          for (const old of [...row.cells]) remember(old, this.retagCell(old, 'td'));
          body.prepend(row);
        }
        head.remove();
      } else {
        const first = table.rows[0];
        const head = table.createTHead();
        for (const old of [...first.cells]) remember(old, this.retagCell(old, 'th'));
        const section = first.parentElement;
        head.append(first);
        if (section !== head && !section.rows.length) section.remove();
      }
      return caret || table.querySelector('td, th');
    }

    // Tab and Shift+Tab move between cells; Tab in the last cell adds a row.
    // Returns false when the caret is not in a table (Tab then moves focus).
    moveBetweenCells(backwards) {
      const range = this.getEditorRange();
      const cell = range && this.closestInContent(range.startContainer, 'td, th');
      if (!cell) return false;
      const table = cell.closest('table');
      const cells = this.cellsOf(table);
      const index = cells.indexOf(cell);
      if (backwards) {
        if (index <= 0) return false;
        this.placeCaret(cells[index - 1]);
        return true;
      }
      if (index < cells.length - 1) {
        this.placeCaret(cells[index + 1]);
        return true;
      }
      const lastRow = cell.parentElement;
      this.replaceTable(table, lastRow.cells[0], (copy, copyCell) => this.insertRow(copy, copyCell, true));
      return true;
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
      for (const menu of this.toolbar.querySelectorAll('.texty__menu, .texty__panel')) {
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
      // Inline formats come from the markup: queryCommandState goes by
      // computed style, so a link reads as underlined and a header cell as
      // bold, though neither has the tag the button would add or remove.
      const TAGS = { bold: 'strong, b', italic: 'em, i', underline: 'u' };
      for (const [command, button] of this.buttons) {
        let active = false;
        if (TAGS[command]) {
          active = Boolean(this.closestInContent(selection.anchorNode, TAGS[command]));
        } else {
          try { active = document.queryCommandState(command); } catch (_) {}
        }
        button.setAttribute('aria-pressed', String(active));
      }
      // Shown, not announced: these buttons open panels, they do not toggle.
      const node = selection.anchorNode;
      this.linkButton?.classList.toggle('texty__button--current', Boolean(this.closestInContent(node, 'a')));
      this.tableButton?.classList.toggle('texty__button--current', Boolean(this.closestInContent(node, 'td, th')));
    }

    destroy() {
      document.removeEventListener('selectionchange', this.handleSelection);
      document.removeEventListener('pointerdown', this.handleDocumentPointerDown);
      document.removeEventListener('keydown', this.handleDocumentKeydown);
      this.content.removeEventListener('keydown', this.handleKeydown);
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
