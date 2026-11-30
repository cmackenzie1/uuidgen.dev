import { Hono } from 'hono';
import { html, raw } from 'hono/html';

type Kind = 'v4' | 'v7' | 'ulid';
const KINDS: Record<Kind, string> = {
  v4: 'UUID v4 (random)',
  v7: 'UUID v7 (timestamp + random)',
  ulid: 'ULID (timestamp + random, base32)',
};
const MAX = 10_000;

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

function uuidv7(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  const ms = Date.now();
  for (let i = 0; i < 6; i++) b[i] = Math.floor(ms / 2 ** (8 * (5 - i))) & 0xff;
  b[6] = (b[6] & 0x0f) | 0x70; // version 7
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 9562 variant
  const h = hex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function ulid(): string {
  let ms = Date.now();
  let time = '';
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[ms % 32] + time;
    ms = Math.floor(ms / 32);
  }
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => CROCKFORD[b % 32]).join('');
  return time + rand;
}

const generators: Record<Kind, () => string> = { v4: () => crypto.randomUUID(), v7: uuidv7, ulid };

function generate(kind: Kind, n: number): string[] {
  const ids = Array.from({ length: n }, generators[kind]);
  // v7 and ULIDs are lexicographically sortable; sort so a batch generated in the same millisecond stays ordered.
  return kind === 'v4' ? ids : ids.sort();
}

const isKind = (k: string | undefined): k is Kind => !!k && k in KINDS;

/** Parse `n`; returns null when present but invalid. */
function parseCount(n: string | undefined): number | null {
  if (n === undefined || n === '') return 1;
  if (!/^\d+$/.test(n)) return null;
  const count = Number.parseInt(n, 10);
  return count >= 1 && count <= MAX ? count : null;
}

const app = new Hono();

app.get('/api/:kind', (c) => {
  const kind = c.req.param('kind');
  const n = parseCount(c.req.query('n'));
  if (n === null) return c.text(`Invalid parameter n. Value must be between 1 and ${MAX}.\n`, 400);
  return c.text(`${generate(isKind(kind) ? kind : 'v4', n).join('\n')}\n`);
});

app.get('/', (c) => {
  const q = c.req.query('kind');
  const kind: Kind = isKind(q) ? q : 'v4';
  const n = parseCount(c.req.query('n')) ?? 1;
  const ids = generate(kind, n).join('\n');
  const curl = `curl https://uuidgen.dev/api/${kind}${n > 1 ? `?n=${n}` : ''}`;

  return c.html(html`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <title>uuidgen.dev</title>
    <meta
      name="description"
      content="Free UUID generator. Generate UUID v4, UUID v7, or ULIDs instantly in the browser or with curl."
    />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&family=JetBrains+Mono:wght@400;700&display=swap"
    />
    <style>
      ${raw(CSS)}
    </style>
  </head>
  <body>
    <header>
      <nav>
        <a class="site-title" href="/">uuidgen.dev</a>
        <div class="links"><a href="https://github.com/cmackenzie1/uuidgen.dev">GitHub</a></div>
      </nav>
    </header>
    <main>
      <p class="eyebrow">UUID v4 · UUID v7 · ULID</p>
      <h1>Generate unique IDs.</h1>
      <p class="lede">Random UUIDs, time-ordered UUIDs, and ULIDs. Generated on the server, nothing stored.</p>

      <form method="get" action="/">
        <label>
          <span>Type</span>
          <select name="kind" onchange="this.form.submit()">
            ${Object.entries(KINDS).map(
              ([value, label]) => html`<option value="${value}" ${value === kind ? 'selected' : ''}>${label}</option>`,
            )}
          </select>
        </label>
        <label>
          <span>Count</span>
          <input type="number" name="n" min="1" max="${MAX}" value="${n}" />
        </label>
        <button type="submit" class="button">Generate</button>
      </form>

      <div class="output">
        <button type="button" class="copy" data-target="ids">Copy</button>
        <pre><code id="ids">${ids}</code></pre>
      </div>

      <h2>curl</h2>
      <div class="output">
        <button type="button" class="copy" data-target="curl">Copy</button>
        <pre><code id="curl">${curl}</code></pre>
      </div>
      <p class="muted">
        Endpoints: <code>/api/v4</code>, <code>/api/v7</code>, <code>/api/ulid</code>. Add <code>?n=</code> for up to
        ${MAX.toLocaleString('en-US')} IDs, one per line.
      </p>

      <h2>Which one?</h2>
      <ul>
        <li><strong>UUID v4</strong> is 122 random bits. Use it when you just need something unique.</li>
        <li>
          <strong>UUID v7</strong> puts a millisecond timestamp first, so IDs sort by creation time. Good for database
          primary keys.
        </li>
        <li>
          <strong>ULID</strong> is also time-ordered, written as 26 Crockford base32 characters. Shorter and URL-safe.
        </li>
      </ul>
    </main>
    <footer>
      <p>A project by <a href="https://cdm.dev">Cole MacKenzie</a></p>
      <p><a href="https://github.com/cmackenzie1/uuidgen.dev">Source</a></p>
    </footer>
    <script>
      document.querySelectorAll('.copy').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const text = document.getElementById(btn.dataset.target).textContent;
          try {
            await navigator.clipboard.writeText(text);
            btn.textContent = 'Copied!';
          } catch {
            btn.textContent = 'Copy failed';
          }
          btn.classList.add('done');
          setTimeout(() => {
            btn.textContent = 'Copy';
            btn.classList.remove('done');
          }, 1500);
        });
      });
    </script>
  </body>
</html>`);
});

// Styles adapted from cdm.dev.
const CSS = `
:root {
  --ink: #2b2622; --muted: #766b5e; --line: #e6dcc8; --surface: #f3ecdc; --background: #faf6ee;
  --accent: #2a4a9c; --code-bg: #26211d; --code-ink: #f5efe4;
  --font-sans: Geist, Arial, sans-serif; --font-mono: "JetBrains Mono", "Courier New", monospace;
  --content-width: 760px;
}
@media (prefers-color-scheme: dark) {
  :root {
    --ink: #ede4d6; --muted: #a89c8b; --line: #3a322b; --surface: #231e1a; --background: #1a1613;
    --accent: #94b4f5; --code-bg: #120f0d; --code-ink: #f2ebdf;
  }
}
* { box-sizing: border-box; }
::selection { background: color-mix(in srgb, var(--accent) 30%, transparent); }
html { color-scheme: light dark; background: var(--background); color: var(--ink); }
body { font-family: var(--font-sans); text-rendering: optimizeLegibility; margin: 0; font-size: 17px; line-height: 1.7; }
header { position: sticky; top: 0; z-index: 10; background: color-mix(in srgb, var(--background) 85%, transparent); backdrop-filter: blur(10px); }
nav, main, footer { width: min(var(--content-width), calc(100% - 2.5rem)); margin: 0 auto; }
nav { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 1rem 0; }
.site-title { color: var(--ink); letter-spacing: -.02em; font-size: 1rem; font-weight: 650; text-decoration: none; }
.links { display: flex; gap: 1.1rem; font-size: .9rem; }
.links a { color: var(--muted); }
.links a:hover { color: var(--ink); }
main { padding: 4.5rem 0; }
h1, h2 { letter-spacing: -.04em; margin: 2.25em 0 .65em; font-weight: 650; line-height: 1.15; }
h1 { margin: 0 0 1.4rem; font-size: clamp(2.2rem, 7vw, 3.4rem); }
h2 { font-size: 1.55rem; }
p, ul { margin: 0 0 1.4em; }
li { margin-bottom: .4em; }
a { color: var(--accent); text-underline-offset: .16em; text-decoration-thickness: 1px; }
a:hover { text-decoration-thickness: 2px; }
.eyebrow { color: var(--accent); font-family: var(--font-mono); font-size: .82rem; margin-bottom: 1rem; }
.lede, .muted { color: var(--muted); }
.muted { font-size: .92rem; }
code, pre { font-family: var(--font-mono); font-size: .9em; }
code { background: var(--surface); border: 1px solid var(--line); border-radius: 4px; padding: .15em .35em; white-space: nowrap; }
pre { background: var(--code-bg); color: var(--code-ink); border-radius: 8px; padding: 1.25rem; padding-right: 6rem; line-height: 1.65; overflow: auto; max-height: 24rem; margin: 0 0 1.4em; }
pre > code { background: none; border: 0; padding: 0; white-space: pre; font-size: inherit; }
form { display: flex; flex-wrap: wrap; align-items: end; gap: 1rem; margin: 2.5rem 0 1.25rem; }
label { display: flex; flex-direction: column; gap: .3rem; }
label span { font-family: var(--font-mono); font-size: .75rem; color: var(--muted); }
select, input { font: inherit; font-size: .95rem; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: 6px; padding: .45rem .65rem; }
input { width: 8rem; }
select:focus, input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
button { cursor: pointer; font-family: var(--font-mono); }
.button { background: var(--ink); color: var(--background); border: 0; border-radius: 6px; padding: .6rem 1.2rem; font-size: .85rem; font-weight: 700; }
.button:hover { background: var(--accent); }
.output { position: relative; }
.copy { position: absolute; top: .75rem; right: .75rem; font-size: .72rem; color: var(--code-ink); background: transparent; border: 1px solid color-mix(in srgb, var(--code-ink) 30%, transparent); border-radius: 999px; padding: .3rem .75rem; }
.copy:hover { border-color: var(--code-ink); }
.copy.done { color: #8fd18f; border-color: #8fd18f; }
footer { color: var(--muted); padding: 1rem 0 3rem; font-size: .85rem; }
footer p { display: inline; margin: 0; }
footer p + p::before { content: " · "; }
footer a { color: inherit; }
@media (width <= 480px) { body { font-size: 16px; } main { padding: 3.25rem 0; } }
`;

export default app;
