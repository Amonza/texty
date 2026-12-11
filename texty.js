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

  function sanitize(input, doc = document) {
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

    return output.innerHTML;
  }

  return { sanitize, textToHTML };
});
