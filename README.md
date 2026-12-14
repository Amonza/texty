# Texty

Texty is a lightweight rich-text editor for web apps. It uses a browser
`contenteditable` surface, a fixed formatting toolbar, and an allowlist-based
HTML sanitizer. It has no runtime dependencies, no framework, and no build step.

Texty supports **bold, italic, underline, bullet lists, numbered lists, links,
and simple tables**, plus paragraph and line-break preservation. The list
controls include a small set of bullet and numbering styles. It deliberately
leaves out headings, images, embeds, plugins, collaboration, Markdown, and code
highlighting.

## Files

Keep these files together:

- `texty.js` — editor core and the classic-script `window.Texty` API.
- `texty.mjs` — native ES-module wrapper; imports `texty.js` and re-exports its API.
- `texty.css` — optional default styles and CSS custom properties.

There is no package manager, bundler, transpiler, or generated `dist` directory.

## Classic script integration

```html
<link rel="stylesheet" href="/path/to/texty.css">
<div id="editor"></div>
<script src="/path/to/texty.js"></script>
<script>
  const editor = Texty.create('#editor', {
    value: '<p>Hello <strong>world</strong>.</p>',
    onChange(html) {
      console.log(html);
    }
  });
</script>
```

`Texty.create(target, options)` accepts a CSS selector, a container element, or
a textarea element.

## Native ES-module integration

Serve the files over HTTP(S); native modules are not intended to be opened via
`file://`.

```js
import { createEditor, Editor, sanitize } from '/path/to/texty.mjs';

const editor = createEditor('#editor', {
  value: '<p>Hello</p>'
});
```

`texty.mjs` must be able to import `texty.js` from the same directory. The module
and classic entry points share the same `Editor` class and sanitizer.

## Textarea and form integration

Pass a textarea to `Texty.create`. Texty hides the original textarea, initializes
from its current/default HTML, and keeps its value synchronized. The surrounding
form submits that value normally.

```html
<form method="post" action="/save">
  <textarea name="body"><p>Initial <em>content</em>.</p></textarea>
  <button type="submit">Save</button>
</form>
<script>
  const editor = Texty.create('textarea[name="body"]');
</script>
```

The textarea keeps its original value until the first edit. Texty only writes
its sanitized HTML back once the content changes (and again on the form's
`submit`), so loading a stored value that uses markup Texty does not support
(a heading, a rule) and submitting it unchanged loses nothing. The editor still
*shows* the sanitized version; check `editor.unsupported` (below) to warn the
user or keep such a field read-only.

When the editor is destroyed, the textarea is shown again with its latest HTML
(its original value if it was never edited). Form reset restores the textarea's
default value and the editor's display, and clears the edited state.

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `value` | Target's existing content | Initial HTML. Takes precedence over container/textarea content. |
| `toolbar` | `true` | Set `false` for an editing surface without the built-in toolbar. |
| `ariaLabel` | `'Rich text editor'` | Accessible name for the editable region. |
| `onChange` | `null` | Callback invoked with sanitized HTML after edits. |

`onChange` also fires for formatting commands. The returned unsubscribe function
from `editor.onChange(fn)` removes that listener.

## Instance API

| Method | Result |
| --- | --- |
| `getHTML()` | Current content as sanitized HTML, without trailing empty paragraphs. |
| `getText()` | Current plain text. |
| `setHTML(html)` | Replace content with sanitized HTML and synchronize the textarea. |
| `focus()` | Focus the editable region. |
| `onChange(fn)` | Subscribe to sanitized HTML changes; returns an unsubscribe function. |
| `destroy()` | Remove editor UI/listeners and restore the original textarea/container. |
| `unsupported` | Property: lower-case tag names in the initial HTML that the sanitizer drops or converts, e.g. `['h2', 'hr']`. `a` means a link whose address Texty refuses (see below). Empty when nothing would be lost. |

`Texty.sanitize(html)` and the module-exported `sanitize(html)` expose the same
allowlist sanitizer for host-application use. `Texty.findUnsupported(html)`
(module export `findUnsupported`) returns the same list as `unsupported` for any
HTML. Plain wrappers (`span`, `font`, `div`), the `b`/`i` aliases, column
widths (`colgroup`, `col`) and namespaced Word tags such as `o:p` are not
reported.

## Sanitization model

The sanitizer rebuilds content from an allowlist rather than trying to remove
individual dangerous strings. It copies text and creates fresh elements. It
keeps only the attributes listed below, each validated. It does not copy event
handlers, classes, or arbitrary inline styles.

Allowed output:

| Element | Purpose |
| --- | --- |
| `p` | Paragraph/block boundary |
| `br` | Line break |
| `strong` | Bold (`b` is normalized to `strong`) |
| `em` | Italic (`i` is normalized to `em`) |
| `u` | Underline |
| `ul`, `ol` | Bullet and numbered list; `style` with one `list-style-type` from the list below |
| `li` | List item |
| `a` | Link: `href`, `title`, and `target="_blank"` (which adds `rel="noopener noreferrer"`) |
| `table`, `caption`, `thead`, `tbody`, `tfoot`, `tr` | Table structure |
| `th`, `td` | Cells: `colspan`/`rowspan` from 2 to 99; `scope` (`row`, `col`, `rowgroup`, `colgroup`) on `th` |

A link keeps its `href` only if it starts with `http://`, `https://` (with a
host) or `mailto:`, and contains no whitespace or control characters, which
can hide a scheme (`java\nscript:`). Any other link (relative, `file:`, `tel:`,
`javascript:`, `data:`) loses its link but keeps its text. Other `target`
values are dropped. Link content is inline: blocks inside a link become line
breaks, and links never nest. These rules match a typical server-side
allowlist (`http(s)://` or `mailto:`, nothing at or below U+0020), so what the
editor shows is what such a server keeps.

Tables keep their rows, cells, header row and caption. Rows directly under
`table` are put in a `tbody`; tables with no cells are dropped. Cells may hold
paragraphs, lists, links and inline formatting. Table and cell attributes
other than those above (`border`, `width`, `style`, `class`) are dropped, so
tables take the host's styling.

Unsupported inline wrappers are unwrapped while preserving their text. Headings
and many block containers become paragraphs. A container (`div`, `blockquote`,
`section` and similar) that holds blocks such as paragraphs, lists or tables is
unwrapped instead, so they survive; this matters because browsers wrap a new
line in a `div`, and Chrome puts a list started on that line inside it. A table
that ends up inside a paragraph (one inside a link) is flattened: rows become
line breaks, with a space between cells. Scripts, styles, images, forms, media,
frames, SVG, MathML, and other non-text active content are removed. Unsupported
tags do not retain attributes.

Pasted HTML is sanitized before insertion, so a table copied from a spreadsheet
or email stays a table. Plain-text paste is escaped, its newlines become `<br>`
elements, and web addresses in it become links. HTML loaded through `value`,
`setHTML`, or the textarea path is sanitized as well.

**This is a client-side convenience, not a server security boundary.** Sanitize
again on the server before storing or rendering HTML for other users.

## List styles

The list controls are split buttons. The main button toggles a list, and the
arrow opens a small style menu. This follows the pattern of TinyMCE's List
Styles (`advlist`) plugin, which adds dropdown list-style choices to the core
`bullist` and `numlist` controls ([TinyMCE List Styles documentation](https://www.tiny.cloud/docs/tinymce/latest/advlist/)).
The available choices are:

| List | Styles |
| --- | --- |
| Bullet (`ul`) | Default (browser style), Disc, Circle, Square |
| Numbered (`ol`) | Default (browser style), Decimal, Lower alpha, Lower Greek, Lower Roman, Upper alpha, Upper Roman |

Choosing a style applies an inline `list-style-type` declaration to the list,
for example:

```html
<ul style="list-style-type: square;">
  <li>Square-bullet item</li>
</ul>
```

"Default" removes the inline declaration and returns to the browser/host CSS
style. The sanitizer accepts only the values listed above; other CSS declarations
or `list-style-type` values are removed. Host applications that require a
different list style can allow it in their own server-side sanitizer and CSS,
but Texty will not preserve it in `getHTML()`.

The toolbar icons are inline SVGs, so they add no image or icon-font requests.

## Links

The link button (or Ctrl/Cmd+K) opens a panel with the address, the text to
show, and an "Open in a new window" option.

- With text selected, Save links that text. With only a caret, Save inserts a
  link showing the typed text (or the address).
- An address typed without a scheme gets one: `www.example.com/x` becomes
  `https://www.example.com/x`, and `parts@example.com` becomes
  `mailto:parts@example.com`. Anything Texty would not keep (see the
  sanitization model) is refused with a message, and the panel stays open.
- With the caret in a link, the panel edits it, and "Remove link" unlinks it.
- Typing a space or Enter after a web address (`https://…` or `www.…`) links it;
  trailing sentence punctuation stays outside the link.

## Tables

The table button opens a panel. Outside a table it inserts one: choose rows
(1–20), columns (1–8), and whether to add a header row (`thead` with
`th scope="col"`). An empty paragraph follows a new table so typing can carry
on below it. Inside a table the panel offers: row above or below, column left
or right, delete row, delete column, header row on/off, and delete table.
Deleting the last row or column deletes the table.

Tab moves to the next cell and Shift+Tab to the previous one; Tab in the last
cell adds a row. Outside a table, and from the first cell with Shift+Tab, the
keys move focus as usual. Table changes go through the browser's editing
commands, so Ctrl/Cmd+Z undoes them. Column changes work cell by cell within
each row: merged cells (`colspan`) from pasted tables are not split.

A table that ends the content always has an empty paragraph after it, so the
caret can be put below it. `getHTML()` leaves trailing empty paragraphs out.

## Toolbar, keyboard, and accessibility

- The toolbar has real buttons with accessible names and `aria-pressed` state.
- List-style arrows expose `aria-haspopup` and `aria-expanded`; style menus use
  `menuitemradio` items with the current style checked. Escape closes an open
  style menu and returns focus to its arrow.
- The editable region has `role="textbox"`, `aria-multiline="true"`, and a
  configurable accessible label.
- Focus styles and active button states are visible.
- Toolbar buttons, including the list-style arrows, are at least 44 × 44 CSS
  pixels.
- Native browser shortcuts remain available: Ctrl/Cmd+B, Ctrl/Cmd+I, Ctrl/Cmd+U,
  Ctrl/Cmd+Z, and Shift+Ctrl/Cmd+Z or Ctrl/Cmd+Y where supported.
- The bullet-list and numbered-list buttons use the browser's native list
  commands. Texty does not define its own list shortcuts.
- Bold, italic and underline show as pressed when the selection is inside the
  matching tag, not when it merely looks bold or underlined (a link, a header
  cell).
- The link and table buttons expose `aria-haspopup="dialog"` and
  `aria-expanded`; their panels are `role="dialog"` with labelled fields.
  Escape closes a panel and returns to the text. Enter in a panel field
  applies the panel and never submits the surrounding form. Panel fields have
  no `name` and no validation constraints, so they are never submitted and
  never block the form's submit.
- Ctrl/Cmd+K opens the link panel. Tab and Shift+Tab move between table cells.

Texty does not override native selection, clipboard (beyond sanitizing paste),
spellcheck, or undo behavior.

## Styling

All visual hooks are CSS classes and custom properties. Override variables on
`.texty` or a more specific host selector:

```css
.texty {
  --texty-color: #172b4d;
  --texty-bg: #fff;
  --texty-border: #8993a4;
  --texty-radius: 8px;
  --texty-toolbar-bg: #f4f5f7;
  --texty-button-hover-bg: #ebecf0;
  --texty-button-active-bg: #dfe1e6;
  --texty-focus: #0052cc;
  --texty-padding: 1rem;
  --texty-min-height: 12rem;
  --texty-font: 16px/1.5 system-ui, sans-serif;
}
```

Available classes: `.texty`, `.texty__toolbar`, `.texty__split`,
`.texty__group`, `.texty__button`, `.texty__button--menu`,
`.texty__button--current` (link or table button while the caret is in one),
`.texty__menu`, `.texty__menu-item`, `.texty__menu-marker`, `.texty__panel`,
`.texty__panel-section`, `.texty__field`, `.texty__input`, `.texty__check`,
`.texty__error`, `.texty__actions`, `.texty__action`, `.texty__grid`,
`.texty__row`, and `.texty__content`.

Tables are drawn with `--texty-border` cell borders and a `--texty-toolbar-bg`
header row; links use `--texty-focus`. These styles apply inside the editor
only, so give tables and links matching styles wherever the saved HTML is
shown.

## Browser support

Texty targets current Chrome, Edge, Firefox, and Safari, including mobile
browsers. It uses `document.execCommand` for formatting and insertion because
current target browsers still support it and it preserves native editing and
undo behavior. `execCommand` is deprecated and is not presented as a future
standard; its use is isolated so a Selection/Range-based command layer can
replace it without changing the public API.

See the verification notes below for the browsers actually exercised.

## Local development and tests

No install step is required. Start a static HTTP server from this directory:

```bash
py -m http.server 8080
# or: python -m http.server 8080
```

Then open:

- `http://localhost:8080/` — basic demo
- `http://localhost:8080/examples/textarea.html` — form integration
- `http://localhost:8080/tests/` — browser test runner

Tests run in the browser and display a pass/fail summary. There are no external
test dependencies.

## Verification notes

- Automated browser tests: 54 passing in Chrome on Windows.
- Manual Chrome checks with real typing and clicks: typing a space after
  `www.…` links it; inserting a table from the panel, filling it with Tab,
  adding a row with Tab in the last cell and undoing it with Ctrl+Z; linking
  selected text from the panel at a 375px-wide emulated viewport (the panel
  fits).
- Manual Chrome check: typing a line, pressing Enter and starting a numbered
  list submits the list (Chrome wraps it in a `div`); a stored link, heading
  and table in a textarea are left unchanged when the form is submitted unedited.
- Manual Chrome checks: all five formatting commands, list toggling, list-style
  menus (including style reset and type conversion), real list paste, textarea
  form submission/reset, and native module loading.
- Layout: a 375px-wide emulated mobile viewport has no horizontal overflow.
- Browsers/devices actually tested: Chrome on Windows desktop. Edge, Firefox,
  Safari, and real mobile devices have not been verified.

Unavailable browsers must not be inferred from Chromium device emulation.

## Non-goals

Headings, images, media embeds, plugin APIs, collaboration, Markdown,
source-code editing, syntax highlighting, framework wrappers, and advanced table
editing (merging or splitting cells, column widths, cell styling) are
intentionally excluded. Add them only after the small core is verified, rather
than turning Texty into a second TinyMCE.
