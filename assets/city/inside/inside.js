/* ===================================================================
   HelloWorld hub: inside a project, in the town's language
   (Bryan, 2026-12-14: "the look inside stuff, like looking inside projects and the cities that are
   built, they are still the old ones, not the new ones").
   -------------------------------------------------------------------
   Folders are cards on the table, with a lot for each folder inside one. Every file is something,
   and every something says one fact about it:

     code, writing, settings   a building. A floor for every 100 lines or part of it (up to 40), on a
                     plot that grows with the file, so a file of long lines stands wide and low. Windows in the shape of its
                     language (the town's shapes). Lilac windows if it changed in the last week, shutters if
                     nobody has touched it for a year (boarded up in a retired project). In its
                     project's colour, grimy when the project is retired, dusty when it is paused.
       its shape     round with a dome: named like a starting point (index, main, app, server);
                     eight-sided: a test; square corners and a vaulted roof, no windows: writing;
                     square corners and square windows: settings; rounded corners and a flat roof:
                     code; square corners and no windows: a file the town has no part for. Grey: what
                     the City counts as copied in or built (its reader's own list), or code with very
                     long lines, as minified code has.
       a door        only where traffic cones stand: a cone for each TODO, FIXME, HACK or XXX in its
                     text (marks people often leave for work still to do), up to five
     other files     a part from the town, for the kind of file it is, meaning the same as in the town
                     where it can (and the key says where it differs): an easel for a picture, the "Aa"
                     letter sign for a font, a sculpture for a 3D model, the open-air screen for a video,
                     a loudspeaker for a sound, crates for data, a water tower for a database file, an
                     observatory for a notebook, shipping containers for a Docker file, a roof unit for a
                     lock file, a notice board for a PDF, a document or slides, a loading dock for an
                     archive or a built program. The key says where a shape means something else in the
                     town too.

   The facts come from the City's reader (city-facts.js: each file's lines, TODOs and last change);
   a project not read yet shows what its file list says, and its notes say so.

   Buildings are instanced, so thousands of files stay quick: one geometry per shape, its roof
   modelled above y = 1 and kept in proportion to the footprint by the shader, so a tall building
   keeps a round dome. The windows are drawn by the shader, floor by floor, in the language's shape.
   =================================================================== */
import * as THREE from '../../vendor/three/three.module.min.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { preview, THEMES, FORM, FORM_TEXT } from '../town/procedural.js?v=1';

export const FLOOR_LINES = 100, MAX_FLOORS = 40, FLOOR_H = 1.25, MAX_CONES = 5;
const DAY = 86400;

/* ---------- what a file is ---------- */
const LANG = {
  '.js': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript', '.jsx': 'JavaScript', '.ts': 'TypeScript', '.tsx': 'TypeScript', '.mts': 'TypeScript', '.cts': 'TypeScript',
  '.html': 'HTML', '.htm': 'HTML', '.css': 'CSS', '.scss': 'SCSS', '.sass': 'Sass', '.less': 'Less', '.php': 'PHP', '.py': 'Python', '.rb': 'Ruby',
  '.sh': 'Shell', '.bash': 'Shell', '.zsh': 'Shell', '.fish': 'Shell', '.swift': 'Swift', '.kt': 'Kotlin', '.kts': 'Kotlin', '.java': 'Java', '.mc': 'Monkey C',
  '.vue': 'Vue', '.svelte': 'Svelte', '.astro': 'Astro', '.go': 'Go', '.rs': 'Rust', '.c': 'C', '.h': 'C', '.cpp': 'C++', '.cc': 'C++', '.hpp': 'C++', '.cs': 'C#',
  '.dart': 'Dart', '.lua': 'Lua', '.pl': 'Perl', '.r': 'R', '.ex': 'Elixir', '.exs': 'Elixir', '.scala': 'Scala', '.m': 'Objective-C', '.ps1': 'PowerShell',
  '.zig': 'Zig', '.hs': 'Haskell', '.clj': 'Clojure', '.erl': 'Erlang', '.jl': 'Julia', '.groovy': 'Groovy', '.coffee': 'CoffeeScript', '.elm': 'Elm', '.sol': 'Solidity',
  '.graphql': 'GraphQL', '.gql': 'GraphQL', '.sql': 'SQL', '.bat': 'Batch', '.cmd': 'Batch',
  '.hbs': 'Handlebars', '.handlebars': 'Handlebars', '.ejs': 'EJS', '.njk': 'Nunjucks', '.liquid': 'Liquid', '.twig': 'Twig', '.mustache': 'Mustache', '.pug': 'Pug', '.erb': 'ERB'
};
/* languages the town has no window for take the nearest: page templates arched like HTML, Sass and Less slit like CSS */
const TEMPLATES = new Set(['Handlebars', 'EJS', 'Nunjucks', 'Liquid', 'Twig', 'Mustache', 'Pug', 'ERB']);
const formOf = (lang) => FORM[lang] || (TEMPLATES.has(lang) ? 'arch' : lang === 'Sass' || lang === 'Less' ? 'slit' : FORM.other);
const STYLE = new Set(['CSS', 'SCSS', 'Sass', 'Less']);
const DOC = new Set(['.md', '.mdx', '.markdown', '.txt', '.rst', '.adoc', '.tex', '.org']);
const DOC_NAMES = /^(readme|license|licence|changelog|contributing|authors|notice|copying|todo|history)(\.[a-z]+)?$/i;
const SETTINGS = new Set(['.json', '.yml', '.yaml', '.toml', '.ini', '.cfg', '.conf', '.env', '.properties', '.plist', '.xcconfig', '.csproj', '.gradle', '.webmanifest', '.jungle', '.service', '.timer', '.socket']);
const SETTINGS_JSON = /^(package|tsconfig|jsconfig|composer|manifest|app|vercel|netlify|firebase|wrangler|deno|bower|lerna|nx|turbo|angular|project|settings|launch|tasks|extensions|\.?eslintrc|\.?prettierrc|\.?babelrc|\.?stylelintrc|biome)(\..*)?\.json$|\.config\.json$|^\.[a-z]+rc$/i;
const SETTINGS_NAMES = /^(makefile|procfile|gemfile|rakefile|cname|brewfile|justfile|vagrantfile|\.gitignore|\.gitattributes|\.gitmodules|\.npmignore|\.dockerignore|\.nvmrc|\.node-version|\.nojekyll|\.htaccess|\.editorconfig|robots\.txt|pom\.xml|phpunit\.xml(\.dist)?|phpcs\.xml(\.dist)?|web\.config|androidmanifest\.xml|\.env(\.[a-z0-9_-]+)*|\.prettierignore|\.eslintignore|requirements\.txt|pipfile|pyproject\.toml|setup\.cfg|\.[a-z]+rc)$/i;
const LOCK = /^(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.ya?ml|composer\.lock|gemfile\.lock|cargo\.lock|poetry\.lock|pipfile\.lock|bun\.lockb?|podfile\.lock|go\.sum|flake\.lock|deno\.lock|pubspec\.lock|mix\.lock)$/i;
const DOCKER = /^(dockerfile|containerfile)(\..+)?$|^(docker-)?compose\.ya?ml$|^docker-compose\..+\.ya?ml$/i;
const DATA = new Set(['.json', '.csv', '.tsv', '.xml', '.geojson', '.ndjson', '.jsonl', '.xlsx', '.xls', '.ods', '.parquet', '.gpx', '.kml', '.fit', '.ics', '.vcf', '.map']);
const PICTURE = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.bmp', '.avif', '.heic', '.tif', '.tiff', '.psd', '.ai', '.sketch', '.fig', '.icns']);
const FONT = new Set(['.ttf', '.otf', '.woff', '.woff2', '.eot']);
const MODEL = new Set(['.glb', '.gltf', '.obj', '.fbx', '.stl', '.usdz', '.blend', '.dae', '.3ds', '.ply']);
const VIDEO = new Set(['.mp4', '.mov', '.webm', '.m4v', '.avi', '.mkv']);
const SOUND = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.aiff', '.opus', '.mid', '.midi']);
const PAPERS = new Set(['.pdf', '.docx', '.doc', '.odt', '.pages', '.epub', '.rtf', '.pptx', '.ppt', '.key', '.odp']);
const DATABASE = new Set(['.db', '.sqlite', '.sqlite3', '.mdb']);
const NOTEBOOK = new Set(['.ipynb']);
const PACKED = new Set(['.zip', '.tar', '.gz', '.tgz', '.7z', '.rar', '.bz2', '.xz', '.dmg', '.pkg', '.exe', '.dll', '.so', '.dylib', '.wasm', '.jar', '.apk', '.ipa', '.bin', '.prg', '.iq', '.class', '.o', '.a', '.deb', '.msi', '.pyc']);
const TEST = /(^|\/)(tests?|__tests__|spec|specs|e2e|cypress)(\/|$)|\.(test|spec)\.[a-z]+$/i;   /* as city-facts.js counts tests */
const ENTRY = /^(index|main|app|server|cli|__main__|program|start|entry)\.[a-z0-9]+$/i;   /* named like a starting point */
/* a copy of the reader's own rule (city-facts.js isVendored), for when the page does not hand it over:
   its list, except that src/lib is a project's own code (SvelteKit keeps it there) */
const VENDOR_RX = /(^|\/)(node_modules|vendor|vendors|third_party|dist|build|\.next|\.svelte-kit|bower_components|lib\/three|libs?)(\/|$)|\.min\.(js|css)$|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock)$/i;
const VENDOR = { test: (p) => VENDOR_RX.test(String(p).replace(/(^|\/)src\/lib(\/|$)/i, '$1src/own$2')) };

const extOf = (p) => { const b = p.split('/').pop().toLowerCase(), i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; };
const baseOf = (p) => p.split('/').pop();
const plural = (n, one, many = one + 's') => `${Number(n).toLocaleString('en-IE')} ${n === 1 ? one : many}`;
export const fmtBytes = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' bytes';
const dateText = (ts) => new Date(ts * 1000).toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: 'numeric' });
const dayText = (iso) => dateText(Date.parse(iso) / 1000);

/* the parts from the town, and what each means inside a project (and, where it differs, in the town) */
export const THING = {
  easel: { part: 'easel', name: 'Easel', say: 'An easel', text: 'a picture', why: 'it is a picture, not code or writing', key: 'A picture or an icon (PNG, JPEG, SVG and others). In the town, an easel means a project makes pictures.' },
  letters: { part: 'letters', name: 'Letter sign', say: 'A letter sign', text: 'a font', why: 'it is a font, not text to read', key: 'A font, as the town\'s "Aa" sign is for a project that carries its own fonts.' },
  sculpture: { part: 'sculpture', name: 'Sculpture', say: 'A sculpture', text: 'a 3D model', why: 'it is a 3D model, not text to read', key: 'A 3D model (GLB, glTF, OBJ and others), as in the town.' },
  cinema: { part: 'cinema', name: 'Open-air screen', say: 'An open-air screen', text: 'a video', why: 'it is a video, not text to read', key: 'A video, as the town\'s open-air screen is for videos.' },
  horn: { part: 'horn', name: 'Loudspeaker', say: 'A loudspeaker', text: 'a sound', why: 'it is a sound, not text to read', key: 'A sound or a piece of music. In the town, a loudspeaker means a project speaks, listens or plays sound.' },
  crates: { part: 'crates', name: 'Crates', say: 'Crates', text: 'data', why: 'it is data, not code or writing', key: 'Data (JSON, CSV, XML, a spreadsheet and others): a crate for each 50 KB or part of it, up to five. In the town, crates are for spreadsheets.' },
  watertower: { part: 'watertower', name: 'Water tower', say: 'A water tower', text: 'a database', why: 'it is a database file, not text to read', key: 'A database file (SQLite and others), as the town\'s water tower is for a database. In the town it has a ring for each table; here it has none, as the City does not open the file.' },
  observatory: { part: 'observatory', name: 'Observatory', say: 'An observatory', text: 'a notebook', why: 'it is a notebook: code, writing and results kept together', key: 'A notebook (Jupyter), as the town\'s observatory is for notebooks.' },
  containers: { part: 'containers', name: 'Shipping containers', say: 'Shipping containers', text: 'a Docker file', why: 'it says how the project is packed to run, as containers do in the town', key: 'A Docker file: how the project is packed to run in a container, as in the town.' },
  units: { part: 'units', name: 'Roof unit', say: 'A roof unit', text: 'a lock file', why: 'a tool writes it, to pin the exact versions', key: 'A lock file: the exact versions of other people\'s code it uses, written by a tool. In the town, roof units are a project\'s other dependencies.' },
  notice: { part: 'notice', name: 'Notice board', say: 'A notice board', text: 'a document or slides', why: 'it is a finished document (a PDF, a word-processor file, an e-book) or slides, not text to read here', key: 'A PDF, a word-processor document, an e-book or slides, as the town\'s notice board is for documents and slides.' },
  dock: { part: 'dock', name: 'Loading dock', say: 'A loading dock', text: 'an archive or a built program', why: 'it is packed up or built, not text to read', key: 'An archive or a built program: one file, packed up or built, so one crate. In the town, the loading dock carries other people\'s code, a crate for every hundred files.' },
};
export const SHAPE_TEXT = {
  code: 'Rounded corners and a flat roof: code',
  entry: 'Round, with a dome: named like a starting point (index, main, app, server and others like them)',
  test: 'Eight-sided: a test',
  doc: 'Square corners and a vaulted roof, no windows: writing',
  settings: 'Square corners and square windows: settings',
  other: 'Square corners, a flat roof and no windows: another kind of file',
};
/* where a shape means something else in the town (town.js's key), for the inside's key */
const SHAPE_TOWN = {
  entry: 'In the town, a dome means a WordPress theme or a project that runs AI models, and a round plan products and platforms, or WordPress.',
  test: 'In the town, an eight-sided plan means AI and automation, or experiments and learning.',
  doc: 'In the town, a vaulted roof means documents too.',
};

/* Everything the inside shows about one file, with a note for each thing and why. */
export function fileFacts(f, ctx) {
  const p = f.path, ext = extOf(p), base = baseOf(p), size = f.size || 0;
  const lines = ctx.lines && ctx.lines[p], ts = ctx.dates ? ctx.dates[p] : undefined;
  /* a file added after the City last read the project has no entry at all in what it read */
  const added = !!(ctx.read && ctx.dates && !Object.prototype.hasOwnProperty.call(ctx.dates, p));
  const notes = [], facts = [];
  let thing = null, n = 1;
  if (DOCKER.test(base)) thing = 'containers';
  else if (LOCK.test(base)) thing = 'units';
  else if (PICTURE.has(ext)) thing = 'easel';
  else if (FONT.has(ext)) thing = 'letters';
  else if (MODEL.has(ext)) thing = 'sculpture';
  else if (VIDEO.has(ext)) thing = 'cinema';
  else if (SOUND.has(ext)) thing = 'horn';
  else if (PAPERS.has(ext) && !(ctx.unread && ctx.unread(p, size) === 'secret')) thing = 'notice';   /* server.key is a key, not slides */
  else if (DATABASE.has(ext)) { thing = 'watertower'; n = 0; }   /* no rings: the City does not open it to count its tables */
  else if (NOTEBOOK.has(ext)) thing = 'observatory';
  else if (PACKED.has(ext)) thing = 'dock';
  else if (DATA.has(ext) && !SETTINGS_NAMES.test(base) && !(ext === '.json' && SETTINGS_JSON.test(base))) { thing = 'crates'; n = Math.max(1, Math.min(5, Math.ceil(size / 51200))); }
  const lang = LANG[ext] || null;
  const vendored = ctx.vendored ? !!ctx.vendored(p) : VENDOR.test(p);
  const longLines = !!(lines && lines[2]);
  facts.push(['Size', fmtBytes(size)]);
  if (lines) facts.push(['Lines', lines[0].toLocaleString('en-IE')]);
  if (lang) facts.push(['Language', lang]);
  if (ts) facts.push(['Last change', dateText(ts)]);
  if (ctx.read && ctx.readOn) facts.push(['Read', dayText(ctx.readOn) + (ctx.kept ? ', kept in this browser' : '') + (ctx.stale ? ', and pushed to since' : '')]);
  const out = { path: p, size, lang, thing, n, notes, facts, vendored, mini: false, todos: 0, state: 0, recent: false, old: false, proj: ctx.retired ? 'retired' : ctx.paused ? 'paused' : '', floors: 1, shape: null, form: -1, label: '' };
  const age = ts ? (ctx.now - ts) / DAY : null;
  if (thing) {
    const T = THING[thing];
    out.label = cap(T.text);
    const kind = ext && !DOCKER.test(base) && !LOCK.test(base) ? ext.slice(1).toUpperCase() + ', ' : '';
    notes.push(`${thing === 'crates' ? (n === 1 ? 'A crate' : `${n} crates`) : T.say}: ${T.text} (${kind}${fmtBytes(size)})${thing === 'crates' ? ', a crate for each 50 KB or part of it, up to five' : ''}`);
    notes.push(`Not a building, because ${ext === '.map' ? 'it is a source map: data a build tool writes, not code or writing' : T.why}`);
    notes.push(`Its plot: ${fmtBytes(size)}, and bigger files generally stand on bigger plots`);
    stateNote(out, ctx);
    whenNote(out, ts, age, ctx, false, added);
    return out;
  }
  /* a file of text: a building */
  const known = !!lines, ln = known ? lines[0] : Math.max(1, Math.round(size / 40));
  out.floors = Math.max(1, Math.min(MAX_FLOORS, Math.ceil(ln / FLOOR_LINES)));
  out.shape = SETTINGS_NAMES.test(base) ? 'settings'
    : DOC.has(ext) || (DOC_NAMES.test(base) && !lang) ? 'doc'
    : TEST.test(p) && lang ? 'test'
    : ENTRY.test(base) && lang && !STYLE.has(lang) ? 'entry'
    : lang ? 'code'
    : SETTINGS.has(ext) || SETTINGS_JSON.test(base) ? 'settings' : 'other';
  out.form = out.shape === 'doc' || out.shape === 'other' ? -1 : FORM_IX[lang ? formOf(lang) : 'square'];
  out.mini = longLines && !!lang && !vendored;
  out.label = out.shape === 'doc' ? 'Writing' : out.shape === 'test' ? lang + ' test' : lang || (out.shape === 'settings' ? 'Settings' : 'Other file');
  const capNote = ln > MAX_FLOORS * FLOOR_LINES ? `, up to ${MAX_FLOORS}` : '';
  const every = `a floor for every ${FLOOR_LINES} lines or part of it${capNote}`;
  notes.push(known ? (ln === 0 ? '1 floor: it is empty' : `${plural(out.floors, 'floor')}: ${plural(ln, 'line')}, ${every}`)
    : out.shape === 'other' ? `${plural(out.floors, 'floor')}, judged from its size, a floor for every 4,000 bytes or part of it, ${unreadWhy(p, size, ctx, added)}: it may not be text at all`
    : `${plural(out.floors, 'floor')}: about ${plural(ln, 'line')}, judged from its size (${every}), ${unreadWhy(p, size, ctx, added)}`);
  const perLine = known && ln ? size / ln : 0;
  notes.push(`Its plot: ${fmtBytes(size)}, and bigger files generally stand on bigger plots${perLine > 120 ? `. Its lines are long (about ${Math.round(perLine).toLocaleString('en-IE')} bytes a line), so its plot is big for its number of floors` : ''}`);
  notes.push(out.shape === 'entry' ? `Round, with a dome: named like a starting point, as ${base} is` : SHAPE_TEXT[out.shape]);
  if (out.form >= 0) notes.push(lang ? `${cap(FORM_TEXT[formOf(lang)])}: ${lang}${FORM[lang] ? '' : TEMPLATES.has(lang) ? ', a page template, so arched as HTML' : lang === 'Sass' || lang === 'Less' ? ', a style sheet, so slit as CSS' : ''}` : 'Square windows: settings, not a programming language');
  if (vendored) notes.push('Grey: the City counts it as copied in or built (it is in a vendor, lib, dist or build folder, or one like them, or a .min file), so its TODO marks are not counted');
  else if (out.mini) notes.push('Grey: lines of 600 characters or more near its top, as minified code has');
  else notes.push('In its project\'s colour, as its building in the town');
  stateNote(out, ctx);
  whenNote(out, ts, age, ctx, true, added);
  if (lines && lines[1] && !vendored) { out.todos = lines[1]; notes.push(`${lines[1] === 1 ? 'A traffic cone' : `${Math.min(MAX_CONES, lines[1])} traffic cones`} at its door: TODO, FIXME, HACK or XXX ${lines[1] === 1 ? 'appears once' : `appears ${plural(lines[1], 'time')}`} in its text${lines[1] > MAX_CONES ? ', a cone for each, up to five' : ''}. These are marks people often leave for work still to do. Only a building with cones has a door, and it stands a little narrower to leave them room`); }
  return out;
}
/* a retired project's files go grimy and a paused one's dusty, as its building does in the town */
function stateNote(out, ctx) {
  if (ctx.retired) out.notes.push('Grimy: its project is retired');
  else if (ctx.paused) out.notes.push('Dusty: its project is paused');
  if (ctx.stale && ctx.readOn) out.notes.push(`What it shows was read on ${dayText(ctx.readOn)}, and the project has been pushed to since, so it may be out of date until the City reads it again`);
}
/* when it last changed; a building shows it in its windows (a document on its roof). Signed out, the
   reader may stop before the oldest dates: those files changed before datesBefore. */
function whenNote(out, ts, age, ctx, building, added) {
  const notes = out.notes, doc = out.shape === 'doc', bare = out.form < 0 && out.shape !== 'doc';
  const OLD = ctx.retired ? (doc ? 'A roof of bare boards' : 'Boarded up') : (doc ? 'A faded roof' : 'Shutters on its windows');
  if (added) { notes.push(`Added or renamed after the City last read this project${ctx.readOn ? ` (on ${dayText(ctx.readOn)})` : ''}`); return; }
  if (age == null && ctx.datesBefore) {
    const old = (ctx.now - ctx.datesBefore) / DAY;
    if (old > 365) {
      out.old = true;
      if (building && !bare) { out.state = ctx.retired ? 3 : 2; notes.push(`${OLD}: nobody has changed it for over a year (it last changed before ${dateText(ctx.datesBefore)})`); return; }
      notes.push(`Nobody has changed it for over a year (it last changed before ${dateText(ctx.datesBefore)})`); return;
    }
    notes.push(`Last changed before ${dateText(ctx.datesBefore)}`);
    return;
  }
  if (age == null) { notes.push('When it last changed has not been read yet'); return; }
  out.recent = age <= 7; out.old = age > 365;
  if (!building || bare) { notes.push(out.recent ? `Changed in the last week, on ${dateText(ts)}` : out.old ? `Nobody has changed it for over a year (last on ${dateText(ts)})` : `Last changed on ${dateText(ts)}`); return; }
  if (out.recent) { out.state = 1; notes.push(`${doc ? 'A lilac roof' : 'Lilac windows'}: changed in the last week, on ${dateText(ts)}`); }
  else if (out.old) { out.state = ctx.retired ? 3 : 2; notes.push(`${OLD}: nobody has changed it for over a year (last on ${dateText(ts)})`); }
  else notes.push(`Last changed on ${dateText(ts)}`);
}
/* why a file's lines are not known */
function unreadWhy(p, size, ctx, added) {
  if (!ctx.read) return 'as this project\'s files have not been read yet';
  if (added) return 'as it was added or renamed after the City last read this project';
  const r = ctx.unread ? ctx.unread(p, size) : null;
  return r === 'secret' ? 'as the City never opens a file named like a key or a secrets file'
    : r === 'big' ? 'as the City does not open files over 8 MB'
    : r === 'kind' ? 'as the City does not read files of this kind'
    : 'as its text could not be read (it may not be text at all)';
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const FORMS = ['pill', 'pills', 'arch', 'slit', 'square', 'round', 'strip'];
const FORM_IX = Object.fromEntries(FORMS.map((f, i) => [f, i]));

/* ---------- the buildings' shapes: footprint inside +-0.5, body from y 0 to 1, the roof above it
   in units of the footprint's width (the shader keeps it so) ---------- */
function roundRect(w, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  r = Math.max(0.0005, Math.min(r, w / 2, d / 2));
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
function prismOf(shape, y0, h, segs = 6) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs, steps: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  return g.index ? g.toNonIndexed() : g;
}
const cylOf = (r, y0, h, n, rot = 0) => new THREE.CylinderGeometry(r, r, h, n, 1, false, rot).translate(0, y0 + h / 2, 0).toNonIndexed();
function flatRoof(plan) {          /* a parapet round the edge: a flat roof */
  const parts = [];
  if (plan === 'round' || plan === 'octa') {
    const n = plan === 'round' ? 32 : 8, rot = plan === 'octa' ? Math.PI / 8 : 0;
    parts.push(cylOf(0.5, 1.0, 0.05, n, rot));
  } else {
    parts.push(prismOf(roundRect(1, 1, plan === 'sharp' ? 0.03 : 0.14), 1.0, 0.05, 6));
  }
  return parts;
}
const SHAPES = {
  code: () => [prismOf(roundRect(1, 1, 0.14), 0, 1, 6), ...flatRoof('soft')],
  settings: () => [prismOf(roundRect(1, 1, 0.03), 0, 1, 2), ...flatRoof('sharp')],
  other: () => [prismOf(roundRect(1, 1, 0.03), 0, 1, 2), ...flatRoof('sharp')],
  test: () => [cylOf(0.5, 0, 1, 8, Math.PI / 8), ...flatRoof('octa')],
  entry: () => [cylOf(0.5, 0, 1, 32), new THREE.SphereGeometry(0.5, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1).translate(0, 1.0, 0).toNonIndexed()],
  doc: () => {
    const v = new THREE.CylinderGeometry(0.5, 0.5, 1, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.62, 1).translate(0, 1.0, 0).toNonIndexed();
    return [prismOf(roundRect(1, 1, 0.03), 0, 1, 2), v];
  },
};
const ROUND = { entry: 1, test: 1 };
const shapeCache = new Map();
export function shapeGeometry(shape) {
  if (!shapeCache.has(shape)) {
    const parts = SHAPES[shape]().map((g) => { ['uv', 'uv1', 'uv2'].forEach((a) => g.getAttribute(a) && g.deleteAttribute(a)); return g; });
    const g = mergeGeometries(parts, false);
    const n = g.getAttribute('position').count, r = new Float32Array(n).fill(ROUND[shape] ? 1 : 0);
    g.setAttribute('aRound', new THREE.BufferAttribute(r, 1));
    g.computeBoundingSphere();
    g.userData.shared = true;
    shapeCache.set(shape, g);
  }
  return shapeCache.get(shape);
}

/* ---------- the buildings' material: windows floor by floor, in the language's shape ---------- */
const VERT_HEAD = `#include <common>
  attribute float aRound; attribute float aW; attribute float aH; attribute float aFloors; attribute float aForm; attribute float aState; attribute float aLit; attribute float aSeed;
  varying vec3 vLocal; varying vec3 vObjN; varying float vRound; varying float vW; varying float vHh; varying float vFloors; varying float vForm; varying float vState; varying float vLit; varying float vDoor;`;
const ROOF_Y = `float hwSx = 1.0, hwSy = 1.0;
  #ifdef USE_INSTANCING
    hwSx = length(instanceMatrix[0].xyz); hwSy = max(length(instanceMatrix[1].xyz), 1e-4);
  #endif
  if (position.y > 1.0001) transformed.y = 1.0 + (position.y - 1.0) * hwSx / hwSy;`;
export function fileMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    ['uAccent', 'uGlass', 'uLilac', 'uShut', 'uBoard', 'uDoor'].forEach((k) => { sh.uniforms[k] = uniforms[k]; });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', VERT_HEAD)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        #ifdef USE_INSTANCING
          if (position.y > 1.0001) objectNormal.y *= max(length(instanceMatrix[1].xyz), 1e-4) / max(length(instanceMatrix[0].xyz), 1e-4);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${ROOF_Y}
        vLocal = position; vObjN = normal; vRound = aRound; vW = aW; vHh = aH; vFloors = aFloors; vForm = aForm; vState = mod(aState, 4.0); vLit = aLit; vDoor = step(3.5, aState);   /* aState carries the door too (+4): a GPU allows only so many inputs */`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uAccent; uniform vec3 uGlass; uniform vec3 uLilac; uniform vec3 uShut; uniform vec3 uBoard; uniform vec3 uDoor;
        varying vec3 vLocal; varying vec3 vObjN; varying float vRound; varying float vW; varying float vHh; varying float vFloors; varying float vForm; varying float vState; varying float vLit; varying float vDoor;
        float hwBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
        float hwRBox(vec2 p, vec2 b, float r) { return hwBox(p, max(b - r, vec2(0.001))) - r; }
        float hwCap(vec2 p, float r, float hh) { p.y = abs(p.y); p.y -= clamp(p.y, 0.0, max(hh, 0.0)); return length(p) - r; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        bool hwRoof = vLocal.y > 1.0005 || (abs(vObjN.y) > 0.5 && vLocal.y > 0.97);
        float hwRows = max(1.0, vFloors);
        if (!hwRoof && abs(vObjN.y) < 0.35) {
          float band = fract(vLocal.y * hwRows);
          diffuseColor.rgb *= 1.0 - 0.07 * (1.0 - smoothstep(0.0, 0.045, band)) * step(0.02, vLocal.y);
        }
        if (!hwRoof && abs(vObjN.y) < 0.35 && vForm > -0.5 && vLocal.y > 0.01) {
          float v = fract(vLocal.y * hwRows), ch = vHh / hwRows, SP = 1.3, cu, cw, inside = 1.0;
          if (vRound > 0.5) {
            float per = 3.14159 * vW, n = max(3.0, floor(per / SP));
            cu = fract((atan(vLocal.z, vLocal.x) / 6.28318 + 0.5) * n); cw = per / n;
          } else {
            float s = abs(vObjN.x) > abs(vObjN.z) ? vLocal.z : vLocal.x, span = 0.8, n = max(1.0, floor(vW * span / SP)), uu = (s / span + 0.5) * n;
            inside = step(0.0, uu) * step(uu, n); cu = fract(uu); cw = vW * span / n;
          }
          vec2 p = vec2((cu - 0.5) * cw, (v - 0.5) * ch);
          float d = 1e3; int f = int(vForm + 0.5);
          if (f == 0) { float H = ch * 0.56, r = H * 0.2; d = hwCap(p, r, H * 0.5 - r); }
          else if (f == 1) { float H = ch * 0.5, r = H * 0.2; d = min(hwCap(p - vec2(r * 1.7, 0.0), r, H * 0.5 - r), hwCap(p + vec2(r * 1.7, 0.0), r, H * 0.5 - r)); }
          else if (f == 2) { float a = min(cw * 0.21, ch * 0.2), H = ch * 0.58, yc = H * 0.5 - a; d = min(hwBox(p - vec2(0.0, (yc - H * 0.5) * 0.5), vec2(a, (yc + H * 0.5) * 0.5)), length(p - vec2(0.0, yc)) - a); }
          else if (f == 3) d = hwRBox(p, vec2(min(0.16, cw * 0.15), ch * 0.35), 0.05);
          else if (f == 4) { float s2 = min(cw * 0.22, ch * 0.23); d = hwRBox(p, vec2(s2), s2 * 0.2); }
          else if (f == 5) d = length(p) - min(ch * 0.21, 0.62);
          else if (f == 6) d = hwRBox(p, vec2(cw * 0.42, ch * 0.13), ch * 0.12);
          float aa = max(fwidth(d), 1e-4), m = (1.0 - smoothstep(-aa, aa, d)) * inside;
          vec3 wc = uGlass;
          if (vState > 0.5 && vState < 1.5) wc = uLilac;
          else if (vState > 1.5 && vState < 2.5) wc = mix(uShut, uShut * 0.86, step(0.5, fract((p.y / ch + 0.5) * 7.0)));
          else if (vState > 2.5) wc = mix(uBoard, uBoard * 0.78, step(0.5, fract((p.y / ch + 0.5) * 3.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, wc, m);
        }
        /* a door, on the front (local +z), only where something is left to do: its traffic cones stand at it */
        if (!hwRoof && vDoor > 0.5 && vObjN.z > (vRound > 0.5 ? 0.0 : 0.5) && vLocal.y < 0.999) {
          float dh = min(1.0, vHh * 0.8), dw = min(0.3, vW * 0.16);
          vec2 q = vec2(vLocal.x * vW, vLocal.y * vHh - dh * 0.5);
          float dd = hwRBox(q, vec2(dw, dh * 0.5), dw * 0.9), da = max(fwidth(dd), 1e-4);
          diffuseColor.rgb = mix(diffuseColor.rgb, uDoor, 1.0 - smoothstep(-da, da, dd));
        }
        if (hwRoof) diffuseColor.rgb *= 0.9;
        if (hwRoof && vForm < -0.5 && vState > 0.5) diffuseColor.rgb = vState < 1.5 ? uLilac : vState < 2.5 ? uShut : mix(uBoard, uBoard * 0.78, step(0.5, fract(vLocal.x * 7.0 + 0.5)));   /* writing has no windows: its roof shows its state, bare boards striped as on the windows */
        float hwTint = max(clamp(vLit, 0.0, 1.0) * (hwRoof ? 1.0 : 0.0), clamp(vLit - 1.0, 0.0, 1.0) * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, hwTint);`);
  };
  mat.customProgramCacheKey = () => 'hwc-file';
  return mat;
}
/* its shadow follows the same roof */
export function fileDepthMaterial() {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${ROOF_Y}`); };
  mat.customProgramCacheKey = () => 'hwc-file-depth';
  return mat;
}
export function setFileColours(uniforms, dark) {
  const th = dark ? THEMES.dark : THEMES.light;
  uniforms.uGlass.value.set(th.glass); uniforms.uLilac.value.set(th.lilac);
  uniforms.uShut.value.set(dark ? '#5a5370' : '#d8d3e4'); uniforms.uBoard.value.set(th.wood); uniforms.uDoor.value.set(th.door);
}
export const fileUniforms = () => ({ uGlass: { value: new THREE.Color() }, uLilac: { value: new THREE.Color() }, uShut: { value: new THREE.Color() }, uBoard: { value: new THREE.Color() }, uDoor: { value: new THREE.Color() } });
/* the grey of code that was copied in or minified: the City's statue tone (hwc-ui.js PALETTE) */
export const GREY = { light: '#cfcadb', dark: '#5a5374' };
export { THEMES };

/* The things' material: their own colours from the town's catalogue, the instance colour as a
   multiplier (white; dimmer when a search sends one down), and the accent when pointed at or chosen. */
export function thingMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAccent = uniforms.uAccent;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; varying float vLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAccent; varying float vLit;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, max(clamp(vLit, 0.0, 1.0) * 0.35, clamp(vLit - 1.0, 0.0, 1.0) * 0.6));`);
  };
  mat.customProgramCacheKey = () => 'hwc-thing';
  return mat;
}

/* ---------- the other files: the town's own parts, as one geometry each, footprint inside +-0.5 and
   from y 0 to 1 (so one instance matrix places it), in the project's colour ---------- */
const thingCache = new Map();
export const THING_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
function previewGeo(part, n, fi, theme, state) {
  const grp = preview({ yard: part, o: { n }, fi, state: state || '' }, theme);
  if (!grp) return null;
  grp.updateMatrixWorld(true);
  const parts = [];
  grp.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); parts.push(g); } });
  grp.userData.dispose && grp.userData.dispose();
  return parts.length ? mergeGeometries(parts, false) : null;
}
export function thingGeometry(kind, n, fi, state) {
  const id = [kind, n, fi, state || ''].join('|');
  if (!thingCache.has(id)) {
    const part = kind === 'cones' ? 'cones' : THING[kind].part;
    const geo = previewGeo(part, n, fi, 'light', state), dk = geo && previewGeo(part, n, fi, 'dark', state);
    let aspect = 1;
    if (geo) {
      const c = geo.getAttribute('color');
      geo.userData.light = c.array.slice();
      geo.userData.dark = dk && dk.getAttribute('color').count === c.count ? dk.getAttribute('color').array.slice() : c.array.slice();
      if (dk) dk.dispose();
      geo.computeBoundingBox();
      const b = geo.boundingBox, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z, 0.01), h = Math.max(b.max.y - b.min.y, 0.01);
      geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(1 / w, 1 / h, 1 / w);
      aspect = h / w;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      geo.userData.shared = true;
    }
    thingCache.set(id, { geo, aspect });
  }
  return thingCache.get(id);
}
/* paint a thing's geometry (or a clone of it) in the light or dark colours */
export function thingTheme(geo, dark) {
  const c = geo && geo.getAttribute('color'), src = geo && geo.userData[dark ? 'dark' : 'light'];
  if (!c || !src || geo.userData.isDark === !!dark) return;
  c.array.set(src); c.needsUpdate = true; geo.userData.isDark = !!dark;
}

/* the key's drawn pictures for the folders (the page's own colours) */
export const INSIDE_SVG = {
  card: '<svg viewBox="0 0 56 56"><rect x="6" y="14" width="44" height="32" rx="7" fill="var(--card)" stroke="var(--line-solid)" stroke-width="1.5"/><rect x="15" y="7" width="26" height="10" rx="5" fill="var(--card)" stroke="var(--line-solid)" stroke-width="1.2"/></svg>',
  lot: '<svg viewBox="0 0 56 56"><rect x="5" y="9" width="46" height="38" rx="7" fill="var(--card)" stroke="var(--line-solid)" stroke-width="1.5"/><rect x="12" y="16" width="24" height="20" rx="4.5" fill="var(--mist)" stroke="var(--line-solid)" stroke-width="1"/><rect x="17" y="21" width="11" height="9" rx="3" fill="var(--card)" stroke="var(--line-solid)" stroke-width="0.8"/></svg>',
};
/* ---------- the key: what each thing means, and the files that have it ---------- */
export function insideKey(files) {
  const has = (fn) => files.filter((x) => { try { return fn(x.F); } catch (e) { return false; } }).map((x) => x.key);
  const FORM_LANG = { pill: 'JavaScript, Vue, Svelte and Astro', pills: 'TypeScript', arch: 'HTML, and templates that make web pages (Handlebars, Twig, Liquid and others)', slit: 'CSS, SCSS, Sass and Less', square: 'PHP, Go, Rust, C, SQL and other languages, and settings files', round: 'Python, Ruby and Shell', strip: 'Swift, Kotlin, Java and watch code (Monkey C)' };
  const out = [
    { id: 'building', title: 'Files of code, writing and settings: buildings', intro: 'Code, writing and settings stand as buildings, and so does any file the town has no part for.', items: [
      { key: 'floors', name: 'Floors', means: `A floor for every ${FLOOR_LINES} lines or part of it, up to ${MAX_FLOORS}. For a file the City has not read, its size gives a guess, and its notes say so.`, thumb: { build: { shape: 'code', form: 0, floors: 6 } }, plots: has((F) => !F.thing) },
      { key: 'plot', name: 'Its plot', means: 'Bigger files generally stand on bigger plots. Floors count lines, so a file of long lines, such as minified code, stands wide and low.', thumb: { build: { shape: 'code', form: 4, floors: 1, wide: true } }, plots: has((F) => !F.thing) },
      ...FORMS.map((f) => ({ key: 'form:' + f, name: cap(FORM_TEXT[f]), means: FORM_LANG[f] + '.', thumb: { build: { shape: 'code', form: FORM_IX[f], floors: 2, w: 4.2 } }, plots: has((F) => !F.thing && F.form === FORM_IX[f]) })),
    ] },
    { id: 'shape', title: 'Its shape', intro: 'What kind of file it is.', items: Object.keys(SHAPE_TEXT).map((k) => { const [name, means] = SHAPE_TEXT[k].split(': ');
      return { key: 'shape:' + k, name, means: cap(means) + '.' + (SHAPE_TOWN[k] ? ' ' + SHAPE_TOWN[k] : ''), thumb: { build: { shape: k, form: k === 'doc' || k === 'other' ? -1 : k === 'settings' ? 4 : 0, floors: 4 } }, plots: has((F) => F.shape === k) }; }).concat([
      { key: 'grey', name: 'Grey', means: 'What the City counts as copied in or built: a file in a vendor, lib, dist or build folder (or one like them, but not src/lib, which is a project\'s own code), or a .min file. Its TODO marks are not counted. Code with lines of 600 characters or more near its top, as minified code has, is grey too.', thumb: { build: { shape: 'code', form: 0, floors: 3, grey: true } }, plots: has((F) => !F.thing && (F.vendored || F.mini)) },
    ]) },
    { id: 'state', title: 'Its state', intro: 'When it last changed, what is left to do, and how its project stands.', items: [
      { key: 'lilac', name: 'Lilac windows', means: 'Changed in the last week. Writing, which has no windows, gets a lilac roof.', thumb: { build: { shape: 'code', form: 0, floors: 4, state: 1 } }, plots: has((F) => F.state === 1) },
      { key: 'shut', name: 'Shutters', means: 'Nobody has changed it for over a year. Writing gets a faded roof.', thumb: { build: { shape: 'code', form: 0, floors: 4, state: 2 } }, plots: has((F) => F.state === 2) },
      { key: 'board', name: 'Boarded up', means: 'Untouched for over a year, in a retired project. Writing gets a roof of bare boards.', thumb: { build: { shape: 'code', form: 0, floors: 4, state: 3 } }, plots: has((F) => F.state === 3) },
      { key: 'cones', name: 'A door and traffic cones', means: `A cone for each time TODO, FIXME, HACK or XXX appears in its text, up to ${MAX_CONES}: marks people often leave for work still to do. Only a building with cones has a door, and it stands a little narrower to leave them room. What the City counts as copied in or built gets none. The town counts these marks in code only (not writing, settings or minified files), with a cone for every five.`, thumb: { build: { shape: 'code', form: 0, floors: 2, door: true, cones: 3 } }, plots: has((F) => F.todos > 0) },
      { key: 'grimy', name: 'Grimy', means: 'Its project is retired, as its building in the town is.', thumb: { build: { shape: 'code', form: 0, floors: 4, proj: 'retired' } }, plots: has((F) => F.proj === 'retired') },
      { key: 'dusty', name: 'Dusty', means: 'Its project is paused, as its building in the town is.', thumb: { build: { shape: 'code', form: 0, floors: 4, proj: 'paused' } }, plots: has((F) => F.proj === 'paused') },
    ] },
    { id: 'things', title: 'Other files: parts from the town', intro: 'Pictures, fonts, 3D models, videos, sounds, data, database files, notebooks, Docker and lock files, documents, slides, archives and built programs stand as parts from the town, each for the kind of file it is.', items: Object.keys(THING).map((k) => ({
      key: 'thing:' + k, name: THING[k].name, means: THING[k].key, thumb: { thing: k, n: k === 'crates' ? 3 : 1 }, plots: has((F) => F.thing === k) })) },
    { id: 'folders', title: 'Folders', intro: 'Where the files are kept.', items: [
      { key: 'card', name: 'Folder cards', means: 'Each folder here is a card with its name over it, and the number of files in it. Choose the name to go in. Files not in a folder stand together on a plain lot, named Top level (or In this folder, inside a folder).', svgRaw: INSIDE_SVG.card },
      { key: 'lot', name: 'Lots', means: 'A lot with a fine edge for each folder inside a folder, a step higher for each folder deeper, up to five steps.', svgRaw: INSIDE_SVG.lot },
    ] },
  ];
  return out;
}

/* ---------- the key's pictures: one thing, drawn on a small renderer of its own ---------- */
let R = null, scene = null, cam = null, hemi = null, sun = null, U = null, FM = null;
const pics = new Map();
export function insidePicture(it, opts) {
  const th = it.thumb || {}; if (!th.build && !th.thing) return '';
  const id = it.key + '|' + (opts.dark ? 'd' : 'l') + '|' + opts.fi;
  if (pics.has(id)) return pics.get(id);
  if (!R) {
    R = new THREE.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(1); R.setSize(120, 120); R.setClearColor(0x000000, 0); R.toneMapping = THREE.NoToneMapping;
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(24, 1, 0.05, 500);
    hemi = new THREE.HemisphereLight('#ffffff', '#d9d6e3', 2.25); sun = new THREE.DirectionalLight('#ffffff', 1.3); sun.position.set(0.6, 1, 0.45);
    scene.add(hemi, sun, sun.target);
    U = Object.assign({ uAccent: { value: new THREE.Color('#6d44e0') } }, fileUniforms()); FM = fileMaterial(U);
  }
  hemi.color.set(opts.dark ? '#c4bce6' : '#ffffff'); hemi.groundColor.set(opts.dark ? '#241f34' : '#d9d6e3');
  setFileColours(U, opts.dark);
  let obj = null, h = 1, w = 1;
  if (th.build) {
    const b = th.build, geo = shapeGeometry(b.shape).clone(), mesh = new THREE.InstancedMesh(geo, FM, 1);
    w = b.w || (b.wide ? 7 : 3.2); h = b.floors * FLOOR_H;
    const attr = (name, v) => geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array([v]), 1));
    attr('aW', w); attr('aH', h); attr('aFloors', b.floors); attr('aForm', b.form); attr('aState', (b.state || 0) + (b.door ? 4 : 0)); attr('aLit', 0); attr('aSeed', 0);
    mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(w, h, w));
    const pal = opts.dark ? THEMES.dark : THEMES.light, c = new THREE.Color(b.grey ? GREY[opts.dark ? 'dark' : 'light'] : pal.facades[opts.fi]);
    if (b.proj) c.lerp(new THREE.Color(b.proj === 'retired' ? pal.dirt : pal.dust), b.proj === 'retired' ? 0.4 : 0.3);   /* as hwc-city.js colours a retired or paused project's files */
    mesh.setColorAt(0, c);
    obj = mesh; h += w * (b.shape === 'entry' ? 0.62 : b.shape === 'doc' ? 0.31 : 0.15);
    if (b.cones) {     /* its traffic cones in a row at the door, as hwc-city.js places them */
      const T = thingGeometry('cones', 1, opts.fi, ''), grp = new THREE.Group(); grp.add(mesh);
      const sc = Math.max(0.32, Math.min(0.7, w * 0.2)), gap = sc * 1.15;
      for (let k = 0; T.geo && k < b.cones; k++) {
        const g = T.geo.clone(); g.userData = Object.assign({}, T.geo.userData); thingTheme(g, opts.dark);
        const cm = new THREE.Mesh(g, THING_MAT); cm.scale.set(sc, sc * T.aspect, sc); cm.position.set((k - (b.cones - 1) / 2) * gap, 0, w / 2 + sc * 0.75); grp.add(cm);
      }
      obj = grp;
    }
  } else {
    const T = thingGeometry(th.thing, th.n || 1, opts.fi, '');
    if (!T.geo) return '';
    const g = T.geo.clone(); g.userData = Object.assign({}, T.geo.userData); thingTheme(g, opts.dark);
    obj = new THREE.Mesh(g, THING_MAT); w = 3; obj.scale.set(w, w * T.aspect, w); h = w * T.aspect;
  }
  scene.add(obj);
  const R0 = Math.hypot(w * 0.71, h * 0.5), dist = R0 / Math.sin(THREE.MathUtils.degToRad(12)) * 1.0;   /* its bounding sphere, filling the picture */
  const dir = new THREE.Vector3(-0.55, 0.42, 0.72).normalize();
  cam.position.set(0, h * 0.45, 0).addScaledVector(dir, dist); cam.lookAt(0, h * 0.45, 0);
  let url = '';
  try { R.render(scene, cam); url = R.domElement.toDataURL('image/png'); } catch (e) { url = ''; }
  scene.remove(obj);
  obj.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.dispose && o.dispose(); } });
  pics.set(id, url);
  return url;
}
