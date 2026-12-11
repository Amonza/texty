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
  const COMMANDS = [
    { command: 'bold', label: 'Bold', text: 'B' },
    { command: 'italic', label: 'Italic', text: 'I' },
    { command: 'underline', label: 'Underline', text: 'U' },
    { command: 'insertUnorderedList', label: 'Bullet list', text: '•' },
    { command: 'insertOrderedList', label: 'Numbered list', text: '1.' }
  ];
  const BLOCK_LIKE = new Set([
    'ADDRESS', 'ARTICLE', 'ASIDE', 'DD', 'DL', 'DT', 'FIGCAPTION',
    'FIGURE', 'FOOTER', 'HEADER', 'HR', 'MAIN', 'NAV', 'SECTION',
    'TABLE', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR'
  ]);
  const TOP_LEVEL_BLOCKS = new Set(['P', 'UL', 'OL']);

  function textToHTML(text, doc) {
    const container = doc.createElement('div');
    container.textContent = String(text ?? '');
    return container.innerHTML.replace(/\r\n|\r|\n/g, '<br>');
  }

  function sanitizeHTML(input, doc, wrapInline) {
    const template = doc.createElement('template');
    template.innerHTML = String(input ?? '');
    const output = doc.createElement('div');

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
            const list = doc.createElement(mappedTag.toLowerCase());
            copyChildren(node, list, false, true, false);
            item.append(list);
            target.append(item);
          } else {
            const list = doc.createElement(mappedTag.toLowerCase());
            copyChildren(node, list, false, true, false);
            target.append(list);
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

      this.handleInput = () => this.emitChange();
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
      this.content.addEventListener('input', this.handleInput);
      this.content.addEventListener('paste', this.handlePaste);
      document.addEventListener('selectionchange', this.handleSelection);

      this.setHTML(this.options.value ?? this.initialValue);

      if (this.textarea?.form) {
        this.handleReset = () => queueMicrotask(() => {
          if (this.root.isConnected) this.setHTML(this.textarea.defaultValue);
        });
        this.textarea.form.addEventListener('reset', this.handleReset);
      }
    }

    getHTML() {
      return sanitize(this.content.innerHTML, this.content.ownerDocument);
    }

    getText() {
      return this.content.innerText;
    }

    setHTML(html) {
      this.content.innerHTML = sanitize(html, this.content.ownerDocument);
      this.syncTextarea();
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

      for (const item of COMMANDS) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'texty__button';
        button.dataset.command = item.command;
        button.textContent = item.text;
        button.title = item.label;
        button.setAttribute('aria-label', item.label);
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('pointerdown', event => event.preventDefault());
        button.addEventListener('click', () => {
          this.content.focus();
          document.execCommand('styleWithCSS', false, false);
          document.execCommand(item.command, false, null);
          this.updateToolbar();
        });
        this.buttons.set(item.command, button);
        this.toolbar.append(button);
      }

      this.root.append(this.toolbar);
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
      this.content.removeEventListener('input', this.handleInput);
      this.content.removeEventListener('paste', this.handlePaste);
      if (this.textarea?.form && this.handleReset) {
        this.textarea.form.removeEventListener('reset', this.handleReset);
      }
      if (this.textarea) this.syncTextarea();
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
    }
  }

  return {
    Editor,
    create: (target, options) => new Editor(target, options),
    sanitize,
    textToHTML
  };
});
