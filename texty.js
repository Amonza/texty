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
    B: 'STRONG', I: 'EM', STRIKE: 'S', DIV: 'P',
    H1: 'P', H2: 'P', H3: 'P', H4: 'P', H5: 'P', H6: 'P',
    LI: 'P', BLOCKQUOTE: 'P'
  };
  const ALLOWED = new Set(['P', 'BR', 'STRONG', 'EM', 'U', 'S']);
  const COMMANDS = [
    { command: 'bold', label: 'Bold', text: 'B' },
    { command: 'italic', label: 'Italic', text: 'I' },
    { command: 'underline', label: 'Underline', text: 'U' },
    { command: 'strikeThrough', label: 'Strikethrough', text: 'S' }
  ];
  const BLOCK_LIKE = new Set([
    'ADDRESS', 'ARTICLE', 'ASIDE', 'DD', 'DL', 'DT', 'FIGCAPTION',
    'FIGURE', 'FOOTER', 'HEADER', 'HR', 'MAIN', 'NAV', 'OL', 'SECTION',
    'TABLE', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR', 'UL'
  ]);

  function textToHTML(text, doc) {
    const container = doc.createElement('div');
    container.textContent = String(text ?? '');
    return container.innerHTML.replace(/\r\n|\r|\n/g, '<br>');
  }

  function sanitizeHTML(input, doc, wrapInline) {
    const template = doc.createElement('template');
    template.innerHTML = String(input ?? '');
    const output = doc.createElement('div');

    function copyChildren(source, target, insideBlock = false) {
      for (const node of Array.from(source.childNodes)) {
        if (node.nodeType === 3) {
          target.append(doc.createTextNode(node.data));
          continue;
        }
        if (node.nodeType !== 1) continue;

        const sourceTag = node.tagName;
        if (BLOCKED.has(sourceTag)) continue;

        const mappedTag = ALIASES[sourceTag] || sourceTag;
        if (ALLOWED.has(mappedTag)) {
          if (mappedTag === 'BR') {
            target.append(doc.createElement('br'));
            continue;
          }
          if (mappedTag === 'P' && insideBlock) {
            if (target.childNodes.length) target.append(doc.createElement('br'));
            copyChildren(node, target, true);
            continue;
          }
          const clean = doc.createElement(mappedTag.toLowerCase());
          copyChildren(node, clean, mappedTag === 'P');
          target.append(clean);
          continue;
        }

        if (BLOCK_LIKE.has(sourceTag) && !insideBlock) {
          const paragraph = doc.createElement('p');
          copyChildren(node, paragraph, true);
          if (paragraph.childNodes.length) target.append(paragraph);
        } else {
          copyChildren(node, target, insideBlock);
        }
      }
    }

    copyChildren(template.content, output);

    // Put top-level inline runs into paragraphs so independent fragments do
    // not run together. Existing paragraph boundaries are left untouched.
    if (wrapInline) {
      let paragraph = null;
      for (const node of Array.from(output.childNodes)) {
        if (node.nodeType === 1 && node.tagName === 'P') {
          paragraph = null;
          continue;
        }
        if (node.nodeType === 3 && node.data.length === 0) {
          node.remove();
          continue;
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
