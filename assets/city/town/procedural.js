/* Procedural buildings: every project's building is generated from what it is made of, file by file,
   so no two are alike and you can read a project from its building. Drawn in the HelloWorld brand
   (brand/BRAND-BRIEF.md 14.3): matte, soft, paper trims, each project in its own soft colour from its
   name (the hub's PALETTE.facades), violet only for live, selected or now.

   The tower is the whole project:
     floors       how many files it holds (more files, more floors, on a gentle scale)
     footprint    how big it is on disk
     windows      its languages, floor by floor from the ground up, in proportion, told apart by shape:
                  eye pills (JavaScript), paired pills (TypeScript), arches (HTML), slits (CSS), squares
                  (PHP), portholes (Python, Ruby, Shell), strips (Swift, Kotlin, watch code)
     each window  a share of its files: lilac if they changed this week, shuttered if nobody has touched
                  them for a year, plain glass otherwise
     roof         its kind: a pill penthouse (web app), a pitched roof (website), a dome (theme) and so on
     the finish   its stage, by form: crooked and half-timbered (Explore), balconies (Build), clean
                  setbacks (Ship), plain and solid (Run)
   Round it, a block for each of its real folders, sized by the folder's files and shaped by what the
   folder holds (code, a library of documents, a glasshouse of tests, a gallery of pictures, a store
   of data, a workshop of scripts, a plant room of config, a dock of other people's code).
   On it and round it, a part for everything its files say it uses or does (parts.js, the RULES below):
   a satellite dish for each AI it talks to, a chimney for its own server, a water tower with a ring
   for each database table, a striped awning if it takes payments, a padlock if people sign in, a door
   for every few web addresses it answers, a pennant for each outside service it calls, an obelisk as
   tall as its longest file, its own icon on a flag...

   The same name always gives the same building: every free choice comes from a seed made from it. */
import * as THREE from '../../vendor/three/three.module.min.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { hash32, rng, clamp, mix, roundRect, planShape, slabGeo, outline, along, prism, box, cyl } from './geom.js?v=1';
import { PARTS, DOOR, SIZE, crane } from './parts.js?v=1';
export { hash32, rng };
/* Where a project's icon comes from: a picture address, or a promise of one (the hub reads it from the repo). */
export const HOOKS = { icon: (D) => 'data/' + D.icon };

/* The brand's tones for the model, light and dark (hwc-ui.js PALETTE; brand/tokens.css). */
export const THEMES = {
  light: { body: '#ffffff', body2: '#f1eff7', body3: '#e3e0ec', ink: '#262430', door: '#3d3a48', glass: '#4b4760', now: '#d9cffb', accent: '#6d44e0', lilac: '#a98bff', mist: '#e3e0ec', card: '#ffffff', dirt: '#77684f', dust: '#d4cab6', wood: '#a07a52', ivy: '#5f8a45',
    facades: ['#f2a9b8', '#f6be94', '#f0d27e', '#9fd8b4', '#95c9ec', '#aab6f2', '#c6b0f2', '#ef9f8e', '#b7d2a0', '#8fd2ca'] },
  dark: { body: '#4a4364', body2: '#423c5c', body3: '#3a3452', ink: '#f2f0f8', door: '#15121d', glass: '#1b1726', now: '#8f72ff', accent: '#a98bff', lilac: '#8f72ff', mist: '#2c2738', card: '#1b1726', dirt: '#2a241d', dust: '#3b3543', wood: '#5c4430', ivy: '#3c5c33',
    facades: ['#9a5c70', '#a06c50', '#9c8648', '#4f8a6a', '#4d7ea4', '#5f6cab', '#7a62ad', '#a25e52', '#6c8858', '#4a8682'] },
};
export const facadeIndex = (name) => hash32(name + '|facade') % 10;

/* Languages are told apart by the shape of their windows (as the hub tells file types apart by form). */
export const FORM = {
  JavaScript: 'pill', Svelte: 'pill', Astro: 'pill', Vue: 'pill', TypeScript: 'pills', HTML: 'arch', CSS: 'slit', SCSS: 'slit', PHP: 'square',
  Python: 'round', Ruby: 'round', Shell: 'round', Swift: 'strip', Kotlin: 'strip', 'Monkey C': 'strip', Java: 'strip', other: 'square'
};
export const FORM_TEXT = { pill: 'eye-pill windows', pills: 'paired eye-pill windows', arch: 'arched windows', slit: 'slit windows', square: 'square windows', round: 'porthole windows', strip: 'strip windows' };
export const FORM_KEY = [['pill', 'JavaScript'], ['pills', 'TypeScript'], ['arch', 'HTML'], ['slit', 'CSS'], ['square', 'PHP'], ['round', 'Python, Ruby, Shell'], ['strip', 'Swift, Kotlin, watch code']];

const STYLE = {
  explore: { name: 'crooked and half-timbered, as a lab grows', wonk: 0.1, twist: 0.1, setback: 0, timber: true, balcony: 0 },
  build:   { name: 'balconies on every other floor and a solid base, still being fitted out', wonk: 0.012, twist: 0.01, setback: 0, balcony: 1 },
  ship:    { name: 'clean, stepping in wherever its language changes', wonk: 0, twist: 0, setback: 0.1, balcony: 0 },
  run:     { name: 'plain and solid, built to last', wonk: 0, twist: 0, setback: 0, balcony: 0 },
};
const ROOF_TEXT = {
  'web-app': 'A pill-shaped penthouse: a web app', website: 'A pitched roof: a website', theme: 'A dome: a WordPress theme',
  plugin: 'A flat roof with a plug box: a plugin', docs: 'A vaulted roof: documents', template: 'A stepped top: a template, made to be copied',
  scripts: 'A sawtooth roof: scripts and a command line', mobile: 'A slim slab with a camera bump: a mobile or watch app',
  game: 'A pill-shaped penthouse: a game'
};
/* What a folder is, from its name first and then from what is in it. */
const BLOCK_BY_NAME = [
  [/^(docs?|documentation|wiki|guides?|content|entries|source|templates|projects|prompts|research)$/i, 'library'],
  [/^(tests?|__tests__|spec|specs|e2e|cypress)$/i, 'greenhouse'],
  [/^(scripts?|bin|tools|cli|launchd|setup)$/i, 'workshop'],
  [/^(public|static|assets|images?|img|media|art|marketing|decks|styles|brand|.*_brand)$/i, 'gallery'],
  [/^(data|db|migrations|sql|history|output|archive|legacy|_retired|_scratch|inbox|reports)$/i, 'store'],
  [/^(config|deploy|k8s|\.circleci|infra|docker|auth|monitoring|middleware)$/i, 'plant'],
  [/^(vendor|vendors|lib|libs|third_party|node_modules)$/i, 'dock'],
];
export const BLOCK_TEXT = { code: 'a block of code', library: 'a library', greenhouse: 'a glasshouse (tests)', workshop: 'a workshop (scripts and tools)', gallery: 'a gallery (pictures and files to show)',
  store: 'a store (data and old things)', plant: 'a plant room (config and deployment)', dock: 'a loading dock (other people\'s code)', cinema: 'a cinema (videos)', studio: 'a studio (3D models)' };
/* the floor plan, from its category (as on its hub card); a theme keeps its dome's round plan, a mobile app its slim slab */
const PLAN_BY_CATEGORY = { products: 'round', wordpress: 'round', ai: 'octa', labs: 'octa', games: 'soft', tools: 'soft', client: 'sharp', websites: 'sharp', ops: 'sharp' };
const CATEGORY_TEXT = { products: 'products and platforms', wordpress: 'WordPress', ai: 'AI and automation', labs: 'experiments and learning', games: 'games',
  tools: 'tools and utilities', client: 'client work', websites: 'websites', ops: 'hosting and operations' };
export const PLAN_TEXT = { round: 'round', octa: 'eight-sided', soft: 'rounded corners', sharp: 'square corners' };
const SKIP_FOLDER = /^(\.claude|\.github|\.vscode|\.idea|\.husky|\.devcontainer|hub|\(root\))$/i;
const FH = 3.4, GF = 4.2;   /* a floor, and the taller ground floor */
const RS = 1.3, YS = 1.4, DS = 1.25;   /* parts larger than life (roof, yard, door), so they read from above */
const S = (k) => new THREE.Matrix4().makeScale(k, k, k);

/* ---------- the kit: parts collect into meshes, with their colours for both themes ---------- */
const LIGHT = THEMES.light, DARK = THEMES.dark;
class Kit {
  constructor(state) { this.parts = { body: [], cap: [] }; this.m = new THREE.Matrix4(); this.stack = []; this.state = state; this.movers = []; this.bucket = null; }
  push(m) { this.stack.push(this.m.clone()); this.m.multiply(m); }
  pop() { this.m = this.stack.pop(); }
  add(geo, at, col, bucket = 'body', raw = false) {
    if (this.bucket) bucket = this.bucket;
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    ['uv', 'uv1', 'uv2'].forEach(a => { if (g.getAttribute(a)) g.deleteAttribute(a); });
    if (at) g.applyMatrix4(new THREE.Matrix4().makeTranslation(at[0], at[1], at[2]));
    g.applyMatrix4(this.m);
    const tone = (th) => { const c = col(th); return raw ? c : this.state === 'retired' ? mix(c, th.dirt, 0.4) : this.state === 'paused' ? mix(c, th.dust, 0.3) : c; };   /* its own colour stays: grimy when retired, dusty when paused */
    const n = g.getAttribute('position').count, a = new THREE.Color(tone(LIGHT)), b = new THREE.Color(tone(DARK));
    const ca = new Float32Array(n * 3), cb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { ca[i * 3] = a.r; ca[i * 3 + 1] = a.g; ca[i * 3 + 2] = a.b; cb[i * 3] = b.r; cb[i * 3 + 1] = b.g; cb[i * 3 + 2] = b.b; }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); g.userData.dark = cb;
    (this.parts[bucket] ||= []).push(g);
  }
  /* a part that turns (a turbine, a pinwheel): built around its own pivot, kept as its own mesh */
  mover(name, pivot, axis, speed, fn, swing = 0) {   /* swing: turn back and forth by this much, instead of round and round */
    const id = 'mover:' + this.movers.length, base = this.m.clone().multiply(new THREE.Matrix4().makeTranslation(pivot[0], pivot[1], pivot[2]));
    const keepM = this.m, keepB = this.bucket, keepS = this.stack; this.m = new THREE.Matrix4(); this.bucket = id; this.stack = []; this.parts[id] = [];
    fn(); this.m = keepM; this.bucket = keepB; this.stack = keepS;
    this.movers.push({ id, base, axis, speed, name, swing });
  }
}
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
const EYE = new THREE.MeshStandardMaterial({ color: '#6d44e0', roughness: 0.6, metalness: 0 });   /* shared by every live penthouse */
const T = (role) => (th) => th[role];
const shadeOf = (f, k, th) => k >= 0 ? mix(f, th === LIGHT ? '#ffffff' : '#f2f0f8', k * (th === LIGHT ? 1 : 0.5)) : mix(f, th === LIGHT ? '#262430' : '#15121d', -k);
const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-IE')} ${n === 1 ? one : many}`;
const list = (a) => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

/* ---------- the rules: what its files say, and the part that shows it ----------
   Each rule reads the project's facts (f) and returns null, or { n, text }. Dependencies are matched
   by name; the "code" counts come from reading its source (deep-data.py), never from guessing. */
const AI_DEPS = { 'openai': 'OpenAI', '@anthropic-ai/sdk': 'Anthropic', '@google/generative-ai': 'Google Gemini', '@google/genai': 'Google Gemini', 'ollama': 'Ollama',
  'groq-sdk': 'Groq', '@mistralai/mistralai': 'Mistral', 'replicate': 'Replicate', 'cohere-ai': 'Cohere', 'langchain': 'LangChain', 'elevenlabs': 'ElevenLabs' };
const AI_SERVICES = new Set(['OpenAI', 'Anthropic', 'Google Gemini', 'Perplexity', 'Groq', 'Mistral', 'Replicate', 'ElevenLabs']);
const dep = (f, re) => f.deps.filter(d => re.test(d));
const named = (a, max = 3) => a.length ? ` (${list(a.slice(0, max))}${a.length > max ? ' and others' : ''})` : '';
const RULES = {
  roof: [
    ['dish', f => { const p = [...new Set([...f.deps.map(d => AI_DEPS[d]).filter(Boolean), ...f.services.map(s => s[0]).filter(s => AI_SERVICES.has(s))])];
      return p.length ? { n: p.length, each: true, text: `${p.length === 1 ? 'A satellite dish' : plural(p.length, 'satellite dish', 'satellite dishes')}, one for each AI it talks to${p.length > 4 ? ' (up to four)' : ''}: ${list(p)}` } : null; }],
    ['chimney', f => { const a = dep(f, /^(express|fastify|koa|@hapi\/hapi|flask|fastapi|django|http-server|@astrojs\/node|@sveltejs\/adapter-node|next|hono|polka)$/); return a.length ? { text: `A chimney with steam: it runs its own server${named(a)}` } : null; }],
    ['watertower', f => { const a = dep(f, /^(better-sqlite3|sqlite3|sqlite|pg|mysql2?|mongodb|mongoose|prisma|@prisma\/client|drizzle-orm|sequelize|knex|redis|ioredis|@supabase\/supabase-js|firebase|lowdb|nedb|sqlalchemy|psycopg2?)$/);
      if (!a.length && !f.tables) return null; return { n: f.tables, text: f.tables ? `A water tower with ${Math.min(12, f.tables)} rings: it keeps a database${named(a, 2)} with ${plural(f.tables, 'table')}${f.tables > 12 ? ' (a ring for each, up to twelve)' : ''}` : `A water tower: it keeps a database${named(a, 2)}` }; }],
    ['clock', f => { const a = dep(f, /^(node-cron|cron|agenda|bull|bullmq|node-schedule|croner|schedule|apscheduler)$/); return a.length || f.code.cron ? { text: `A clock: it runs jobs on a schedule${named(a)}` } : null; }],
    ['chute', f => { const a = dep(f, /^(multer|formidable|busboy|express-fileupload|@fastify\/multipart)$/); return a.length ? { text: `A hopper: it takes uploads${named(a)}` } : null; }],
    ['atom', f => { const a = dep(f, /^(react|preact)$/); return a.length ? { text: `An atom: built with ${a.includes('react') ? 'React' : 'Preact'}` } : null; }],
    ['globe', f => { const a = dep(f, /^(three|@react-three\/fiber|aframe|babylonjs|@babylonjs\/core)$/); return a.length || f.code.gl >= 20 ? { text: `A globe: it draws in 3D${a.length ? named(a) : ' (WebGL)'}` } : null; }],
    ['rod', f => dep(f, /^(vite|@vitejs\/plugin-react|@sveltejs\/vite-plugin-svelte)$/).length ? { text: 'A lightning rod: built with Vite' } : null],
    ['turbine', f => dep(f, /^(tailwindcss|@tailwindcss\/.*|@astrojs\/tailwind|prettier-plugin-tailwindcss)$/).length ? { text: 'A wind turbine: styled with Tailwind' } : null],
    ['swirl', f => dep(f, /^(svelte|@sveltejs\/kit)$/).length ? { text: 'A swirl: built with Svelte' } : null],
    ['vee', f => dep(f, /^(vue|nuxt)$/).length ? { text: 'A V: built with Vue' } : null],
    ['rocket', f => dep(f, /^astro$/).length ? { text: 'A rocket: built with Astro' } : null],
    ['antennas', f => { const a = dep(f, /^(ws|socket\.io|socket\.io-client|pusher|pusher-js|ably|eventsource-parser|@microsoft\/fetch-event-source)$/); return a.length || f.code.live ? { text: `Two linked masts: it talks live, as things happen${named(a)}` } : null; }],
    ['barchart', f => { const a = dep(f, /^(chart\.js|d3|recharts|echarts|apexcharts|plotly\.js|chartist|matplotlib)$/); return a.length ? { text: `A bar chart: it draws charts${named(a)}` } : null; }],
    ['compass', f => { const a = dep(f, /^(leaflet|mapbox-gl|maplibre-gl|@googlemaps\/.*|ol|react-leaflet)$/); return a.length || f.code.location ? { text: a.length ? `A weathervane: it shows maps${named(a)}` : 'A weathervane: it asks where you are' } : null; }],
    ['horn', f => { const a = dep(f, /^(faster-whisper|openai-whisper|whisper|kokoro-onnx|azure-cognitiveservices-speech|elevenlabs|say|espeakng-loader|piper-tts)$/);
      return a.length || f.code.speech ? { text: `A loudspeaker: it speaks or listens${named(a, 2)}` } : f.code.sound ? { text: 'A loudspeaker: it plays sound' } : null; }],
    ['aidome', f => { const a = dep(f, /^(onnxruntime|onnxruntime-node|torch|tensorflow|@tensorflow\/tfjs|transformers|@xenova\/transformers|ctranslate2|llama-cpp-python)$/); return a.length ? { text: `A dome: it runs AI models on the machine itself${named(a, 2)}` } : null; }],
    ['belfry', f => { const a = dep(f, /^(discord\.js|telegraf|@slack\/bolt|whatsapp-web\.js|@whiskeysockets\/baileys|node-telegram-bot-api|grammy)$/); return a.length ? { text: `A bell tower: it is a chat bot${named(a)}` } : null; }],
    ['solar', f => dep(f, /^(workbox.*|vite-plugin-pwa|@vite-pwa\/.*|next-pwa)$/).length || f.code.offline ? { text: 'A solar panel: it works offline, on its own power (a service worker)' } : null],
    ['mast', f => { const s = f.services.map(x => x[0]).filter(x => !AI_SERVICES.has(x)); return s.length ? { n: s.length, text: `A mast with ${plural(s.length, 'pennant')}, one for each outside service its code calls${s.length > 7 ? ' (up to seven)' : ''}: ${list(s.slice(0, 7))}${s.length > 7 ? ' and others' : ''}` } : null; }],
    ['letters', f => f.kinds.font || dep(f, /^@fontsource/).length ? { text: `A letter sign: it carries its own fonts${f.kinds.font ? ` (${plural(f.kinds.font, 'font file')})` : ''}` } : null],
    ['observatory', f => f.kinds.notebook ? { text: `An observatory: it keeps ${plural(f.kinds.notebook, 'notebook')}` } : null],
    ['pipes', f => f.scripts.length ? { n: f.scripts.length, text: `${plural(Math.min(8, f.scripts.length), 'vent pipe')}, one for each of its npm scripts: ${list(f.scripts.slice(0, 8))}${f.scripts.length > 8 ? ' and others' : ''}` } : null],
    ['sensor', f => { const a = dep(f, /^(garmin-connectiq|@garmin\/fitsdk|garminconnect|noble|@abandonware\/noble|serialport)$/); return a.length || f.code.hardware ? { text: `An anemometer: it reads a device or its sensors${named(a, 2)}` } : null; }],
    ['pinwheel', f => { const a = dep(f, /^(motion|framer-motion|gsap|animejs|lottie-web|@motionone\/.*)$/); return a.length || f.code.anim >= 5 ? { text: `A pinwheel: it animates${named(a)}` } : null; }],
  ],
  yard: [
    ['puppet', f => { const a = dep(f, /^(puppeteer|puppeteer-core|playwright|@playwright\/test|selenium-webdriver|playwright-core)$/); if (!a.length) return null;
      return { text: a.every(x => x === '@playwright/test') ? 'A puppet booth: it drives a real web browser to test itself (Playwright)' : `A puppet booth: it drives a web browser by itself${named(a)}` }; }],
    ['easel', f => { const a = dep(f, /^(sharp|jimp|canvas|@resvg\/resvg-js|gifenc|@napi-rs\/canvas|pillow|image-size|opentype\.js|clipper-lib)$/); return a.length ? { text: `An easel: it makes pictures${named(a)}` } : f.code.canvas >= 5 ? { text: 'An easel: it draws on a canvas' } : null; }],
    ['press', f => { const a = dep(f, /^(pdfkit|pdf-lib|jspdf|pdfmake|marked|markdown-it|remark|redcarpet|middleman|katex|@react-pdf\/renderer|mdsvex)$/); return a.length ? { text: `A printing press: it turns text into pages${named(a)}` } : null; }],
    ['camera', f => { const a = dep(f, /^(fluent-ffmpeg|@ffmpeg\/ffmpeg|av|moviepy|ffmpeg-static|remotion|@remotion\/.*)$/); return a.length ? { text: `A film camera: it makes video${named(a, 2)}` } : null; }],
    ['silo', f => { const a = dep(f, /^(numpy|pandas|scipy|scikit-learn|decimal\.js|mathjs|big\.js)$/); return a.length ? { text: `A silo: it crunches numbers${named(a)}` } : null; }],
    ['net', f => { const a = dep(f, /^(cheerio|jsdom|@mozilla\/readability|nokogiri|beautifulsoup4|fast-xml-parser|rss-parser|feedparser|imapflow|mailparser)$/); return a.length ? { text: `A net: it reads other websites, feeds or mail${named(a)}` } : null; }],
    ['sundial', f => { const a = dep(f, /^(dayjs|moment|date-fns|luxon|python-dateutil)$/); return a.length ? { text: `A sundial: it works with dates${named(a)}` } : null; }],
    ['flags', f => { const a = dep(f, /^(i18next|next-i18next|vue-i18n|react-intl|svelte-i18n|@formatjs\/.*)$/); const lang = f.folders.find(x => /^(lang|languages|locales?|i18n)$/i.test(x.name));
      const n = lang ? clamp(lang.files || 1, 1, 6) : 2;
      return a.length || lang ? { n, text: lang ? `${plural(lang.files || 1, 'flag')}, one for each language file in its ${lang.name} folder${(lang.files || 1) > 6 ? ' (up to six)' : ''}${named(a)}` : `Two flags: it speaks more than one language${named(a)}; how many, its code does not say` } : null; }],
    ['cones', f => f.code.todo ? { n: Math.ceil(f.code.todo / 5), text: `${plural(Math.min(10, Math.ceil(f.code.todo / 5)), 'cone')}: ${plural(f.code.todo, 'TODO or FIXME note', 'TODO and FIXME notes')} in its code (a cone for every five)` } : null],
    ['obelisk', f => f.longest && f.longest[1] >= 250 ? { h: clamp(1.4 + Math.log2(f.longest[1] / 100) * 1.15, 1.4, 9), text: `An obelisk as tall as its longest file: ${f.longest[0].split('/').pop()}, ${plural(f.longest[1], 'line')}` } : null],
    ['notice', f => { const n = (f.kinds.doc || 0) + (f.kinds.slides || 0); return n ? { n, text: `A notice board with ${plural(Math.min(12, n), 'paper')}: its ${list([f.kinds.doc ? plural(f.kinds.doc, 'document') : '', f.kinds.slides ? plural(f.kinds.slides, 'slide deck') : ''].filter(Boolean))}` } : null; }],
    ['containers', f => { const n = f.docker || dep(f, /^docker-from:/).length; return n ? { n, text: `${n === 1 ? 'A shipping container' : plural(Math.min(4, n), 'shipping container')}: it runs in Docker (${plural(n, 'Docker file')})` } : null; }],
    ['conveyor', f => f.workflows || f.folders.some(x => x.name === '.circleci') ? { n: f.workflows || 1, text: `A conveyor belt: it has a build pipeline${f.workflows ? `, a parcel for each of its ${plural(f.workflows, 'workflow')}${f.workflows > 4 ? ' (up to four)' : ''}` : ' (CircleCI), one parcel'}` } : null],
    ['crates', f => f.kinds.sheet ? { n: Math.ceil(Math.log2(1 + f.kinds.sheet)), text: `Crates of ledgers: it keeps ${plural(f.kinds.sheet, 'spreadsheet')}, a crate for each doubling${f.kinds.sheet > 31 ? ' (up to five)' : ''}` } : null],
    ['sculpture', f => f.kinds.model3d ? { text: `A sculpture: it holds ${plural(f.kinds.model3d, '3D model')}` } : null],
    ['cinema', f => f.kinds.video ? { n: f.kinds.video, text: `An open-air screen: it holds ${plural(f.kinds.video, 'video')}` } : dep(f, /^stremio-addon-sdk$/).length ? { n: 1, text: 'An open-air screen: it brings films into Stremio' } : null],
    ['dock', f => f.vendored >= 10 ? { n: clamp(Math.ceil(f.vendored / 100), 1, 4), text: `A loading dock: it carries ${plural(f.vendored, 'file')} of other people's code, a crate for every hundred${f.vendored > 400 ? ' (up to four)' : ''}` } : null],
    ['shed', f => f.code.storage >= 3 ? { text: 'A garden shed: it keeps things in your browser (local storage)' } : null],
    ['abacus', f => { const a = dep(f, /^(tiktoken|@dqbd\/tiktoken|gpt-3-encoder|js-tiktoken|gpt-tokenizer)$/); return a.length ? { text: `An abacus: it counts AI tokens${named(a)}` } : null; }],
    ['greenhouse', f => f.tests && !f.blocks.some(b => b.type === 'greenhouse') ? { n: f.tests, text: `A small glasshouse: ${plural(f.tests, 'test file')} kept among its code` } : null],
  ],
  door: [
    ['awning', f => { const a = dep(f, /^(stripe|@stripe\/stripe-js|@paypal\/.*)$/); const who = [...new Set(a.map(x => /paypal/.test(x) ? 'PayPal' : 'Stripe'))];
      return a.length || f.code.pay ? { text: `A striped awning over the door: it takes payments${who.length ? ` (${list(who)})` : ''}` } : null; }],
    ['padlock', f => { const a = dep(f, /^(jsonwebtoken|bcrypt|bcryptjs|passport|next-auth|@auth\/core|lucia|express-session|argon2|@node-rs\/argon2|@fastify\/cookie|iron-session)$/); return a.length || f.code.login ? { text: `A padlock on the door: people sign in${named(a, 2)}` } : null; }],
    ['postbox', f => { const send = dep(f, /^(nodemailer|@sendgrid\/mail|resend|postmark|mailgun\.js|emailjs)$/), read = dep(f, /^(imapflow|mailparser)$/);
      return send.length || read.length || f.code.email ? { text: `A pillar box: it ${read.length && !send.length && !f.code.email ? 'reads' : read.length ? 'reads and sends' : 'sends'} email${named([...send, ...read], 2)}` } : null; }],
    ['letterbox', f => f.code.form ? { text: `A letterbox: it has ${plural(f.code.form, 'form')} to fill in` } : null],
    ['topiary', f => { const a = dep(f, /^(eslint|prettier|oxlint|stylelint|@biomejs\/biome|biome|black|ruff|flake8|standard)$/); return a.length ? { text: `Clipped hedges at the door: it keeps its code tidy${named(a)}` } : null; }],
    ['plaque', f => f.licence ? { text: `A plaque by the door: its licence (${f.licence})` } : null],
    ['readme', f => f.readme.words ? { text: `A sign on the path: its README, ${plural(f.readme.words, 'word')}, a line for each of its ${plural(f.readme.headings, 'heading')}` } : null],
    ['bollards', f => { const a = dep(f, /^(helmet|@fastify\/helmet|@fastify\/rate-limit|express-rate-limit|rate-limiter-flexible)$/); return a.length ? { text: `Bollards: it guards its door${named(a)}` } : null; }],
    ['ramp', f => { const a = dep(f, /^(@axe-core\/.*|axe-core|pa11y|lighthouse)$/); return a.length ? { text: `A ramp to the door: it is tested for accessibility${named(a)}` } : null; }],
    ['cctv', f => f.code.camera ? { text: 'A camera on the corner: it uses your camera' } : null],
    ['bunting', f => { const a = dep(f, /^(canvas-confetti|@neoconfetti\/.*|confetti-js|js-confetti)$/); return a.length ? { text: `Bunting along the roof: it throws confetti${named(a, 1)}` } : null; }],
  ],
};

/* ---------- the design: every decision, worked out from the data ---------- */
export function design(r) {
  const rnd = rng(hash32(r.name));
  const kind = r.kind || 'web-app', deep = r.deep || null;
  const files = Math.max(1, (deep && deep.files) || r.files || 1), bytes = Math.max(1e4, r.bytes || 1e4);
  const st = STYLE[r.stage] || STYLE.build;
  const foot = clamp(6.5 + 2.1 * Math.log10(bytes / 1e4), 6.5, 17);
  let w = foot, d = foot * 0.82;   /* the same proportions for every project: its size is its bytes */
  let floors = clamp(Math.round(1 + 1.25 * Math.log2(1 + files / 4)), 1, 13);
  if (kind === 'mobile') { w *= 0.62; d *= 0.42; floors += 2; }
  if (kind === 'website') { w *= 1.08; floors = Math.max(1, Math.round(floors * 0.75)); }
  if (kind === 'scripts') { w *= 1.15; floors = Math.max(1, Math.round(floors * 0.55)); }
  if (kind === 'docs') floors = clamp(floors, 2, 5);

  /* the bands: languages of 6% or more, in proportion, at least a floor each */
  let langs = (r.langs || []).filter(([, p]) => p >= 6).map(([l, p]) => [FORM[l] ? l : 'other', p]);
  if (!langs.length) langs = [[FORM[r.lang] ? r.lang : 'other', 100]];
  langs = langs.slice(0, Math.max(1, floors));
  const total = langs.reduce((s, [, p]) => s + p, 0);
  const share = langs.map(([l, p]) => ({ lang: l, pct: p, n: 1, want: floors * p / total, form: FORM[l] || 'square' }));
  let left = floors - share.length;
  share.forEach(s => { const extra = Math.max(0, Math.floor(s.want) - 1); const k = Math.min(extra, left); s.n += k; left -= k; });
  share.slice().sort((a, b) => (b.want - b.n) - (a.want - a.n)).forEach(s => { if (left > 0) { s.n++; left--; } });
  const bandOf = []; share.forEach((s, k) => { for (let i = 0; i < s.n; i++) bandOf.push(k); });

  /* blocks: one for each real folder, sized by its files, shaped by what it holds */
  const folders = deep ? deep.folders : (r.folders || []).map(n => ({ name: n, files: 4, bytes: 2e4, kinds: {}, langs: [], week: 0, old: 0, tests: 0, vendored: 0 }));
  const real = folders.filter(f => !SKIP_FOLDER.test(f.name) && f.files >= 2);
  const blocks = real.slice(0, 7).map(f => {
    const k = f.kinds || {}, n = Math.max(1, f.files), sh = (x) => (k[x] || 0) / n;
    let type = (BLOCK_BY_NAME.find(([re]) => re.test(f.name)) || [])[1];
    if (type === 'dock' && !(f.vendored > 0)) type = null;   /* a lib folder of its own code is not a loading dock */
    if (!type) type = sh('image') > 0.6 ? 'gallery' : sh('video') > 0.3 ? 'cinema' : sh('model3d') > 0.2 ? 'studio' : sh('markdown') > 0.5 ? 'library'
      : (f.tests || 0) / n > 0.5 ? 'greenhouse' : (f.vendored || 0) / n > 0.6 ? 'dock' : sh('data') > 0.6 ? 'store' : 'code';
    if (type === 'gallery' && sh('video') > 0.3) type = 'cinema';
    const big = Math.log10(1 + (f.bytes || 0) / 2e3);
    const bw = clamp(3.2 + 1.05 * big, 3.2, 9), bd = clamp(bw * 0.82, 3, 9);
    const lang = (f.langs && f.langs[0] && f.langs[0][0]) || null;
    const fl = type === 'code' ? clamp(Math.round(Math.log2(1 + n / 3)), 1, Math.max(1, floors - 1)) : type === 'library' && n > 40 ? 2 : 1;
    return { ...f, type, bw, bd, floors: fl, lang, form: FORM[lang] || 'square',
      now: f.files ? (f.week || 0) / f.files : 0, shut: f.files ? (f.old || 0) / f.files : 0 };
  });
  const smallFolders = folders.filter(f => !SKIP_FOLDER.test(f.name) && f.files < 2).length + Math.max(0, real.length - 7);

  /* the facts every rule reads */
  const g = (k, dflt) => (deep && deep[k] != null ? deep[k] : dflt);
  const facts = {
    deps: r.depnames || [], code: g('code', {}), kinds: g('kinds', {}), services: g('services', []), tables: g('tables', 0), routes: g('routes', 0),
    scripts: g('scripts', []), folders, blocks, tests: g('tests', 0), vendored: g('vendored', 0), docker: g('docker', 0), workflows: g('workflows', 0),
    licence: g('licence', null), readme: g('readme', { words: 0, headings: 0 }), longest: deep && deep.longest && deep.longest[0],
  };
  const parts = {};
  for (const where of ['roof', 'yard', 'door']) parts[where] = RULES[where].map(([id, rule]) => { const x = rule(facts); return x ? { id, ...x } : null; }).filter(Boolean);
  const otherDeps = Math.max(0, facts.deps.length - 6);   /* the rest, as plain roof units: one for every ten */

  const p = r.pushed ?? 99;
  const state = r.status === 'retired' ? 'retired' : r.status === 'paused' ? 'paused' : '';
  const weekN = g('week', 0), oldN = g('old', 0), monthN = g('month', 0);
  const loc = Object.values(g('loc', {}) || {}).reduce((a, b) => a + b, 0), perFile = deep ? loc / files : 0;
  const planType = kind === 'theme' ? 'round' : kind === 'mobile' ? 'soft' : PLAN_BY_CATEGORY[r.category] || 'soft';
  return {
    name: r.name, seed: hash32(r.name), fi: facadeIndex(r.name), kind, st, w, d, floors, share, bandOf, blocks, smallFolders, state, facts, parts,
    plan: { type: planType, text: kind === 'theme' ? `${PLAN_TEXT.round}, under its dome (a WordPress theme)` : kind === 'mobile' ? `${PLAN_TEXT.soft}, a slim slab (a mobile or watch app)`
      : `${PLAN_TEXT[planType]}: its category is ${CATEGORY_TEXT[r.category] || 'not set'}` },
    fh: deep && perFile ? FH * clamp(0.9 + 0.05 * Math.log2(1 + perFile / 20), 0.9, 1.15) : FH, perFile: Math.round(perFile), spacing: 2.2,
    balconies: !!st.balcony, podium: r.stage === 'build' && floors >= 2,
    pace: state === 'retired' || !monthN ? 0 : clamp(0.5 + Math.log2(1 + monthN) / 6, 0.5, 2), monthN, age: r.age || 0,
    units: clamp(Math.ceil(otherDeps / 10), 0, 4), otherDeps,
    win: deep ? { now: weekN ? Math.max(weekN / files, 0.02) : 0, shut: oldN / files, weekN, oldN, files }
      : { now: state ? 0 : p <= 3 ? 0.42 : p <= 14 ? 0.12 : 0, shut: 0, weekN: 0, oldN: 0, files, fallback: true },
    frames: g('kinds', {}).image || 0, routes: facts.routes, commits: g('commits', 0), first: g('first', null),
    icon: g('icon', null), pushed: p,
    live: r.status === 'live', building: r.status === 'in-progress', experimental: r.status === 'experimental',
  };
}

/* ---------- window shapes, made once and copied ---------- */
const WIN = new Map();
function winGeo(form, ww, wh) {
  const key = form + ':' + ww.toFixed(2) + ':' + wh.toFixed(2);
  if (!WIN.has(key)) {
    let s;
    if (form === 'pill' || form === 'pills') s = roundRect(ww, wh, ww / 2 - 0.005);
    else if (form === 'arch') { s = new THREE.Shape(); const r = ww / 2; s.moveTo(-r, -wh / 2); s.lineTo(r, -wh / 2); s.lineTo(r, wh / 2 - r); s.absarc(0, wh / 2 - r, r, 0, Math.PI, false); s.lineTo(-r, -wh / 2); }
    else if (form === 'round') { s = new THREE.Shape(); s.absarc(0, 0, ww / 2, 0, Math.PI * 2, false); }
    else if (form === 'strip') s = roundRect(ww, wh, wh / 2 - 0.005);
    else s = roundRect(ww, wh, Math.min(ww, wh) * 0.18);
    WIN.set(key, new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 4 }).translate(0, wh / 2, -0.08));
  }
  return WIN.get(key);
}
function winSize(form, h, sp) {
  if (form === 'pill') { const hh = h * 0.56; return [hh * 0.4, hh, sp * 0.8]; }          /* the eye pill: 2 to 5 */
  if (form === 'pills') { const hh = h * 0.5; return [hh * 0.4, hh, sp]; }
  if (form === 'arch') return [sp * 0.42, h * 0.58, sp];
  if (form === 'slit') return [0.34, h * 0.7, sp * 0.62];
  if (form === 'round') { const dd = Math.min(h * 0.42, 1.3); return [dd, dd, sp * 0.9]; }
  if (form === 'strip') return [sp * 0.86, h * 0.26, sp];
  return [sp * 0.44, Math.min(h * 0.46, sp * 0.44), sp];
}
/* a window, by what its files are doing: lilac (changed this week), shuttered (a year untouched), glass */
function pane(K, g, at, D, rnd, win, own, rot = 0, size = null) {
  if (D.state === 'paused') { K.add(g, at, T('body3')); return 'shut'; }
  const u = rnd();
  if (D.state === 'retired') {
    if (u < win.shut) {           /* boarded up, as often as its files go untouched for a year: dark boards, two pale planks nailed across */
      K.add(g, at, T('wood'));
      if (size) { const [ww, wh] = size, nx = Math.sin(rot), nz = Math.cos(rot), tilt = Math.atan2(wh, ww) * (0.8 + (u * 7 % 1) * 0.3);
        [tilt, -tilt].forEach((t, k) => K.add(new THREE.BoxGeometry(Math.hypot(ww, wh) * 0.95, 0.18, 0.07).rotateZ(t).rotateY(rot),
          [at[0] + nx * (0.07 + k * 0.05), at[1] + wh * 0.5, at[2] + nz * (0.07 + k * 0.05)], (th) => mix(th.wood, th.dust, 0.5))); }
      return 'shut';
    }
    K.add(g, at, T('door')); return 'broken';   /* broken out: the glass is gone */
  }
  if (u < win.shut) { K.add(g, at, own(-0.42)); return 'shut'; }
  if (u < win.shut + win.now) { K.add(g, at, T('now'), 'body', true); return 'now'; }
  K.add(g, at, T('glass')); return 'glass';
}

/* ivy on the walls: clumps of leaves pressed to the facade, thicker lower down */
function ivy(K, w, d, plan, h, rnd, cover) {   /* runners of small leaves climbing the walls; the same runners on every floor, so they carry on up */
  const leaf = new THREE.OctahedronGeometry(0.22, 0).scale(1, 1.3, 0.4);
  along(outline(w, d, plan), 1.1, 0.4).forEach(([x, z, nx, nz], k) => {
    if (((k * 2654435761) >>> 0) % 100 >= 30 + cover * 25) return;
    const rot = Math.atan2(nx, nz), tx = Math.cos(rot), tz = -Math.sin(rot), top = h * cover;
    let u = Math.sin(k * 1.7) * 0.3, side = 1;
    for (let y = 0.12; y < top; y += 0.22, side = -side) {
      u = clamp(u + (rnd() - 0.5) * 0.2, -0.45, 0.45);
      const s = 0.7 + rnd() * 0.6, v = u + side * 0.13;
      K.add(leaf.clone().scale(s, s, s).rotateZ(side * 0.55 + (rnd() - 0.5) * 0.5).rotateY(rot), [x + tx * v + nx * 0.12, y, z + tz * v + nz * 0.12],
        (k + Math.round(y * 5)) % 3 ? T('ivy') : (th) => mix(th.ivy, '#000000', 0.2));
    }
  });
}
/* scaffolding that hugs the walls: the same shape as the floor, a step out, on a deck of boards held by brackets */
function beam(K, a, b, t, col) {
  const dir = new THREE.Vector3().subVectors(b, a), L = dir.length(); if (L < 1e-3) return;
  const g = new THREE.BoxGeometry(t, t, L).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize()));
  K.add(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), null, col);
}
function scaffolding(K, w, d, plan, h, top, first, own) {
  const gap = 0.85, ex = (k) => ({ type: plan.type, r: (plan.r || 0.5) + k });
  const line = planShape(w + gap * 2, d + gap * 2, ex(gap));
  const deck = planShape(w + gap * 2 + 0.35, d + gap * 2 + 0.35, ex(gap + 0.17));
  deck.holes.push(planShape(w - 0.04, d - 0.04, plan));
  K.add(new THREE.ExtrudeGeometry(deck, { depth: 0.14, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2), null, T('body2'));   /* the boards */
  const n = Math.max(8, Math.round(line.getLength() / 2.4)), pts = line.getSpacedPoints(n).slice(0, n).map(p => [p.x, -p.y]);
  const H = top ? h + 1.1 : h, pole = own(-0.3), rail = T('body2');
  pts.forEach(([x, z]) => K.add(box(0.15, H, 0.15), [x, 0.14, z], pole));
  const levels = top ? [h * 0.5, h + 1.05] : [h * 0.5, h - 0.05];
  pts.forEach(([x, z], k) => {
    const [x2, z2] = pts[(k + 1) % n];
    levels.forEach(y => beam(K, new THREE.Vector3(x, y, z), new THREE.Vector3(x2, y, z2), 0.11, rail));
    if (k % 2 === 0) beam(K, new THREE.Vector3(x, 0.3, z), new THREE.Vector3(x2, levels[0], z2), 0.07, rail);   /* a brace */
  });
  if (first) pts.forEach(([x, z]) => {   /* brackets under the lowest deck, back to the wall below */
    const kx = w / (w + gap * 2), kz = d / (d + gap * 2);
    beam(K, new THREE.Vector3(x * kx, -1.5, z * kz), new THREE.Vector3(x, 0.05, z), 0.12, pole);
  });
}

/* ---------- building it ---------- */
export function build(D) {
  const rnd = rng(D.seed ^ 0x9e3779b9), K = new Kit(D.state), st = D.st;
  const own = (k = 0) => (th) => shadeOf(th.facades[D.fi], k, th);
  const C = { own, T };
  const gone = D.state === 'retired' ? clamp(Math.floor(D.age / 730), 0, D.floors - 1) : 0;   /* a floor fallen in for every two years since it was made */
  const keep = D.floors - gone;
  const monthShare = D.win.files ? D.monthN / D.win.files : 0;
  const unfinished = D.building ? (monthShare >= 0.5 && D.floors > 2 ? 2 : 1) : 0;          /* two floors going up when half its files changed this month */
  let y = 0, w = D.w, d = D.d, ox = 0, oz = 0, tw = 0;
  const top = { w, d, ox, oz, tw };
  const notes = []; const note = (sec, text) => notes.push([sec, text]);
  let craneAt = null;
  const count = { now: 0, shut: 0, glass: 0, frames: 0, doors: 0 };
  const plan = { type: D.plan.type, r: D.plan.type === 'sharp' ? 0.25 : 1.4 };
  const frameN = D.frames ? clamp(Math.round(Math.log2(1 + D.frames)), 1, 14) : 0;   /* a frame for each doubling of its pictures */
  const doorN = D.routes ? clamp(Math.ceil(D.routes / 6), 1, 8) : 0;

  for (let i = 0; i < keep; i++) {
    const h = i === 0 ? GF : D.fh;
    const band = D.bandOf[i]; const col = own(band * 0.17);
    if (i > 0 && st.setback && D.bandOf[i] !== D.bandOf[i - 1]) { w *= 1 - st.setback; d *= 1 - st.setback; }   /* it steps in where its language changes */
    if (i > 0 && st.wonk) { ox += (rnd() - 0.5) * st.wonk * D.w; oz += (rnd() - 0.5) * st.wonk * D.d; tw += (rnd() - 0.5) * st.twist; }
    K.push(new THREE.Matrix4().makeRotationY(tw).setPosition(ox, y, oz));
    const scaffold = unfinished && i >= D.floors - unfinished;
    if (scaffold && !craneAt) craneAt = { m: K.m.clone(), w, d, y };
    const ruinTop = D.state === 'retired' && i === keep - 1;
    if (scaffold) {   /* going up: a bare shell, then an open frame round its core with the next deck poured on top */
      const topOne = i === D.floors - 1;
      K.add(slabGeo(w, 0.3, d, plan), null, T('body3'));
      if (!topOne) {
        K.add(slabGeo(w - 0.2, h, d - 0.2, plan), null, own(0.55));          /* the walls are up, not yet finished */
        along(outline(w - 0.2, d - 0.2, plan), D.spacing * 1.25, 0.8).forEach(([x, z, nx, nz]) =>
          K.add(box(0.95, h * 0.42, 0.1).rotateY(Math.atan2(nx, nz)), [x + nx * 0.03, h * 0.3, z + nz * 0.03], T('door')));   /* openings, no glass yet */
      } else {
        along(outline(w - 0.8, d - 0.8, plan), 2.8, 0.2).forEach(([x, z]) => K.add(box(0.34, h - 0.6, 0.34), [x, 0.3, z], T('body3')));   /* columns */
        const cw = clamp(Math.min(w, d) * 0.3, 1.6, 3.4);
        K.add(slabGeo(cw, h - 0.6, cw * 0.8, 0.2), [0, 0.3, 0], own(0.4));     /* its core: the lift and the stairs */
        K.add(slabGeo(w, 0.3, d, plan), [0, h - 0.3, 0], T('body3'));          /* the next deck, poured */
      }
      scaffolding(K, w, d, plan, h, topOne, i === D.floors - unfinished, own);
    } else if (ruinTop) {   /* its top floor broken open: what is left of its four walls, and a heap of rubble for each floor fallen in */
      const left = 1 - gone / D.floors;
      [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([sx, sz]) => {
        const sh = h * 0.6 * (0.4 + 0.6 * left), len = (sx ? d : w) * 0.4;   /* lower the more has fallen */
        K.add(sx ? box(0.6, sh, len) : box(len, sh, 0.6), [sx * (w / 2 - 0.3), 0, sz * (d / 2 - 0.3)], col);
      });
      K.add(slabGeo(w, 0.25, d, plan), null, T('body3'));
      for (let k = 0; k < gone; k++) {
        const a = (k + 0.5) / Math.max(1, gone) * Math.PI * 2, cx = Math.cos(a) * w * 0.2, cz = Math.sin(a) * d * 0.2;
        for (let j = 0; j < 3; j++) K.add(new THREE.DodecahedronGeometry(0.55 - j * 0.12, 0), [cx + (j - 1) * 0.5, 0.4 + (j === 1 ? 0.35 : 0), cz + (j % 2) * 0.4], T('body3'));
      }
    } else {
      const pw = i === 0 && D.podium ? 1.14 : 1;
      K.add(slabGeo(w * pw, h, d * pw, plan), null, col);
      const change = i < keep - 1 && D.bandOf[i + 1] !== D.bandOf[i];    /* a thicker ledge where the language changes */
      const lp = plan.type === 'sharp' ? { type: 'sharp', r: 0.35 } : plan.type === 'soft' ? { type: 'soft', r: plan.r + 0.18 } : plan;
      K.add(slabGeo(w * pw + 0.36, change ? 0.42 : 0.2, d * pw + 0.36, lp), [0, h - (change ? 0.21 : 0.1), 0], T('body'));
      towerWindows(K, D, rnd, w * pw, d * pw, h, i, own, plan, count, i === (keep > 1 ? 1 : 0) ? frameN : 0, i === 0 ? doorN : 0);
    }
    if (D.state === 'retired' && D.win.shut > 0 && !ruinTop) {   /* ivy climbs from the ground, as high as the share of its files left untouched for a year */
      const reach = D.win.shut * D.floors, cover = clamp(reach - i, 0, 1), pw = i === 0 && D.podium ? 1.14 : 1;
      if (cover > 0) ivy(K, w * pw, d * pw, plan, h, rnd, cover);
    }
    if (i === 0) {   /* the door, and what stands by it (on the front of the base, when it has one) */
      const fz = d * (D.podium ? 1.14 : 1) / 2;
      K.add(box(1.7, 2.7, 0.3), [0, 0, fz + 0.05], T('door'));
      doorParts(K, C, D, fz, w, note);
    }
    K.pop();
    Object.assign(top, { w, d, ox, oz, tw });
    y += h;
  }

  /* the roof, by kind; its crown is the cap */
  const roofY = y; const spots = []; const roofFree = [];
  K.push(new THREE.Matrix4().makeRotationY(top.tw).setPosition(top.ox, roofY, top.oz));
  let crownH = 0, roofText = '', eyesAt = null, liveEyes = null;
  const W = top.w, Dd = top.d;
  if (D.state !== 'retired' && !unfinished) {
    const cap = own(-0.16), light = own(0.28);
    roofText = ROOF_TEXT[D.kind] || ROOF_TEXT['web-app'];
    eyesAt = [0, 0.4, Dd / 2 - 1.3];
    let keepOut = () => false;
    if (D.kind === 'website') {
      const s = new THREE.Shape(); const hr = Math.min(W, Dd) * 0.42; s.moveTo(-W / 2 - 0.4, 0); s.lineTo(W / 2 + 0.4, 0); s.lineTo(0, hr); s.lineTo(-W / 2 - 0.4, 0);
      K.add(prism(s, Dd + 0.6), null, cap, 'cap'); crownH = hr;
      eyesAt = [-W * 0.18, hr * 0.32, Dd / 2 + 0.35]; keepOut = () => true;
    } else if (D.kind === 'theme') {
      const rr = Math.min(W, Dd) * 0.36;
      parapet(K, W, Dd, plan); K.add(cyl(rr, rr, 1.2, 24), [0, 0.4, 0], T('body'));
      K.add(new THREE.SphereGeometry(rr, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), [0, 1.6, 0], cap, 'cap'); crownH = 1.6 + rr;
      eyesAt = [0, 0.4, Dd / 2 - 0.9]; keepOut = (x, z) => Math.hypot(x, z) < rr + 1.4;
    } else if (D.kind === 'docs') {
      const s = new THREE.Shape(), rr = Math.min(W, Dd) * 0.42; s.moveTo(rr, 0); s.absarc(0, 0, rr, 0, Math.PI, false); s.lineTo(rr, 0);
      K.add(prism(s, Dd * 0.92), null, cap, 'cap'); crownH = rr;
      eyesAt = [-W * 0.3, 0, Dd / 2 - 0.9]; keepOut = (x) => Math.abs(x) < rr + 0.8;
    } else if (D.kind === 'template') {
      K.add(slabGeo(W * 0.72, 1.4, Dd * 0.72, plan), null, light); K.add(slabGeo(W * 0.46, 1.4, Dd * 0.46, plan), [0, 1.4, 0], light);
      K.add(slabGeo(W * 0.22, 1.2, Dd * 0.22, 0.2), [0, 2.8, 0], cap, 'cap'); crownH = 4;
      eyesAt = [0, 0, Dd / 2 - 0.8]; keepOut = (x, z) => Math.abs(x) < W * 0.38 && Math.abs(z) < Dd * 0.38;
    } else if (D.kind === 'scripts') {
      const nS = D.facts.scripts.length, teeth = clamp(nS, 1, 6); for (let k = 0; k < teeth; k++) {
        const s = new THREE.Shape(), tw2 = W / teeth; s.moveTo(-tw2 / 2, 0); s.lineTo(tw2 / 2, 0); s.lineTo(tw2 / 2, 1.6); s.lineTo(-tw2 / 2, 0);
        K.add(prism(s, Dd), [-W / 2 + tw2 * (k + 0.5), 0, 0], k % 2 ? cap : T('body2'), k % 2 ? 'cap' : 'body');
      }
      crownH = 1.6; roofText += nS ? `, a tooth for each of its ${plural(nS, 'script')}${nS > 6 ? ' (up to six)' : ''}` : ', one tooth: it has no npm scripts';
      eyesAt = [-W * 0.3, 0.3, Dd / 2 + 0.3]; keepOut = () => true;
    } else if (D.kind === 'mobile') {
      K.add(slabGeo(W * 0.92, 0.4, Dd * 0.92, Math.min(W, Dd) * 0.3), null, cap, 'cap');
      K.add(cyl(Math.min(W, Dd) * 0.16, Math.min(W, Dd) * 0.16, 0.5, 20), [-W * 0.24, 0.4, 0], T('glass')); crownH = 0.9;
      eyesAt = [W * 0.15, 0.4, 0]; keepOut = (x) => x < 0;
    } else if (D.kind === 'plugin') {
      parapet(K, W, Dd, plan); K.add(box(W * 0.3, 1.3, Dd * 0.3), null, cap, 'cap'); K.add(box(0.25, 0.9, 0.25), [-0.4, 1.3, 0], T('body2')); K.add(box(0.25, 0.9, 0.25), [0.4, 1.3, 0], T('body2')); crownH = 2.2;
      keepOut = (x, z) => Math.abs(x) < W * 0.2 + 1 && Math.abs(z) < Dd * 0.2 + 1;
    } else {   /* web apps (and anything else): the eye pill, standing, as a penthouse */
      const pr = clamp(Math.min(W, Dd) * 0.18, 0.9, 2.1), px = 0;
      parapet(K, W, Dd, plan);
      K.add(new THREE.CapsuleGeometry(pr, pr * 1.6, 6, 18).translate(0, pr * 1.8 + 0.4, 0), [px, 0, 0], cap, 'cap');
      crownH = pr * 3.6 + 0.4;
      eyesAt = null;
      if (D.live) {       /* live: the penthouse wears the bot's two eyes, and they turn to look at you */
        const at = new THREE.Vector3(px, pr * 2.15 + 0.4, 0).applyMatrix4(K.m);
        const pivot = new THREE.Group(); pivot.position.copy(at);
        const eg = new THREE.CapsuleGeometry(pr * 0.2, pr * 0.5, 4, 12).scale(1, 1, 0.5);
        for (const sx of [-1, 1]) { const m = new THREE.Mesh(eg, EYE); m.position.set(sx * pr * 0.4, 0, pr * 0.9); pivot.add(m); }
        liveEyes = pivot;
      }
      keepOut = (x, z) => Math.hypot(x - px, z) < pr + 1.5;
    }
    /* free spots on the roof, for the parts */
    const round = plan.type === 'round' || plan.type === 'octa';
    for (let x = -W / 2 + 1.5; x <= W / 2 - 1.5 + 1e-6; x += 2.4) for (let z = -Dd / 2 + 1.5; z <= Dd / 2 - 1.5 + 1e-6; z += 2.4) {
      if (round && (x / (W / 2)) ** 2 + (z / (Dd / 2)) ** 2 > 0.62) continue;
      if (keepOut(x, z)) continue;
      roofFree.push([x, z]);
    }
    for (let i = roofFree.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [roofFree[i], roofFree[j]] = [roofFree[j], roofFree[i]]; }
    if (D.live && eyesAt) {   /* live, on other roofs: two violet eyes standing on the roof */
      const s = clamp(Math.min(W, Dd) / 9, 0.9, 1.6);
      for (const sx of [-1, 1]) K.add(new THREE.CapsuleGeometry(0.36 * s, 1.0 * s, 4, 14).translate(0, 0.86 * s, 0), [eyesAt[0] + sx * 0.8 * s, eyesAt[1], eyesAt[2]], T('accent'), 'body', true);
    }
  } else if (unfinished) { roofText = `${unfinished > 1 ? 'Its top two floors going up (a bare shell, then an open frame round its core)' : 'Its top floor going up (an open frame round its core)'}, with scaffolding round ${unfinished > 1 ? 'them' : 'it'} and a tower crane at work: in progress. ${unfinished > 1 ? 'Two floors' : 'One floor'} going up, as ${Math.round(100 * monthShare)}% of its files changed in the last month${D.floors > 2 ? ' (two floors from half)' : ''}`; }
  else roofText = `A ruin, its top floor broken open${gone ? ` and ${plural(gone, 'floor')} fallen in, one for every two years since it was made (${Math.round(D.age / 365)} years ago), with a heap of rubble on top for ${gone === 1 ? 'it' : 'each'}` : ' (made under two years ago, so nothing more has fallen in)'}: retired`;
  if ((D.building || D.experimental) && D.state !== 'retired') {
    const R = Math.min(top.w, top.d) * 0.42;
    K.add(new THREE.TorusGeometry(R, 0.16, 8, 48).rotateX(Math.PI / 2), [0, 0.55, 0], T(D.building ? 'lilac' : 'now'), 'body', true);
  }
  const roofM = K.m.clone();
  if (craneAt && D.state !== 'retired') {   /* the crane stands on the first unfinished floor, beside its core, and reaches over the top */
    const ch = (roofY - craneAt.y) + 5.5, jib = clamp(Math.max(craneAt.w, craneAt.d) * 0.8, 6, 15);
    K.pop(); K.push(craneAt.m.clone().multiply(new THREE.Matrix4().makeTranslation(craneAt.w * 0.27, 0.3, craneAt.d * 0.22)));
    crane(K, C, { h: ch, jib });
    K.pop(); K.push(roofM.clone());
    crownH = Math.max(crownH, ch + 3.3 - (roofY - craneAt.y));
  }
  if (D.state !== 'retired' && !unfinished && D.parts.door.some(p => p.id === 'bunting')) {   /* confetti: bunting along the front of the roof */
    K.push(new THREE.Matrix4().makeTranslation(0, 0.4, Dd / 2 + 0.1)); DOOR.bunting(K, C, W * 0.86); K.pop();
  }
  K.pop();

  /* blocks round the tower, one for each folder: facing out, never across the front door */
  const ext = { minX: -D.w / 2, maxX: D.w / 2, minZ: -D.d / 2, maxZ: D.d / 2 };
  const placedBlocks = [];
  const reach = (a) => plan.type === 'round' ? 1 / Math.sqrt((Math.sin(a) / (D.w / 2)) ** 2 + (Math.cos(a) / (D.d / 2)) ** 2)
    : Math.min((D.w / 2) / Math.max(1e-3, Math.abs(Math.sin(a))), (D.d / 2) / Math.max(1e-3, Math.abs(Math.cos(a))));
  const angles = []; for (let k = 0; k < 28; k++) angles.push(0.8 + (k / 27) * (Math.PI * 2 - 1.6));
  for (let i = angles.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [angles[i], angles[j]] = [angles[j], angles[i]]; }
  D.blocks.forEach(b => {
    if (D.state === 'retired') b.floors = 1;   /* a ruin keeps the ground floor of each block */
    const rad = Math.hypot(b.bw, b.bd) / 2;
    for (let push = 0; push < 4 && !b.at; push++) for (const a of angles) {
      const dist = reach(a) + b.bd / 2 - 0.6 + push * 2.2, x = Math.sin(a) * dist, z = Math.cos(a) * dist;
      if (placedBlocks.some(o => Math.hypot(o.at[0] - x, o.at[1] - z) < (rad + o.rad) * 0.88)) continue;
      b.at = [x, z]; b.rot = a; b.rad = rad; b.link = push > 0 ? push * 2.2 : 0; break;
    }
    if (!b.at) return;
    placedBlocks.push(b);
    const ca = Math.cos(b.rot), sa = Math.sin(b.rot);
    for (const [cx, cz] of [[-b.bw / 2, -b.bd / 2], [b.bw / 2, -b.bd / 2], [b.bw / 2, b.bd / 2], [-b.bw / 2, b.bd / 2]]) {
      const x = b.at[0] + cx * ca + cz * sa, z = b.at[1] - cx * sa + cz * ca;
      ext.minX = Math.min(ext.minX, x); ext.maxX = Math.max(ext.maxX, x); ext.minZ = Math.min(ext.minZ, z); ext.maxZ = Math.max(ext.maxZ, z);
    }
    K.push(new THREE.Matrix4().makeRotationY(b.rot).setPosition(b.at[0], 0, b.at[1]));
    if (b.link) K.add(box(2.2, 2.6, b.link + 1.2), [0, 0, -b.bd / 2 - b.link / 2], own(0.3));   /* a covered walkway back to the tower */
    b.roofY = block(K, b, rnd, own, D);
    K.pop();
  });

  /* the parts: on the roof first, then on the blocks' flat roofs, then beside the building */
  const used = [];
  const fits = (x, z, r) => used.every(u => Math.hypot(u[0] - x, u[1] - z) >= u[2] + r + 0.15);
  const roofParts = [];
  if (D.state !== 'retired') {
    D.parts.roof.forEach(p => { const n = p.each ? Math.min(4, p.n) : 1; for (let k = 0; k < n; k++) roofParts.push({ ...p, first: k === 0 }); });
    if (D.units) roofParts.push({ id: 'units', n: D.units, first: true, text: `${plural(D.units, 'roof unit')}: about ${D.otherDeps} other dependencies (a unit for every ten)` });
  }
  const toYard = [];
  roofParts.forEach(p => {
    const r = (SIZE[p.id] || 1.2) * RS;
    const spot = roofFree.find(([x, z]) => fits(x, z, r) && Math.abs(x) + r <= W / 2 + 0.2 && Math.abs(z) + r <= Dd / 2 + 0.2);
    if (spot) {
      used.push([spot[0], spot[1], r]);
      K.push(roofM.clone().multiply(new THREE.Matrix4().makeTranslation(spot[0], 0.4, spot[1])).multiply(S(RS)));
      PARTS[p.id](K, C, p); K.pop();
      if (p.first) note('On the roof', p.text);
      return;
    }
    const bl = placedBlocks.find(b => b.roofY && !b.taken && Math.min(b.bw, b.bd) / 2 >= r * 0.7);
    if (bl) {
      bl.taken = true;
      K.push(new THREE.Matrix4().makeRotationY(bl.rot).setPosition(bl.at[0], bl.roofY, bl.at[1]).multiply(S(RS)));
      PARTS[p.id](K, C, p); K.pop();
      if (p.first) note('On the roof', `${p.text} (on the ${bl.name} block)`);
      return;
    }
    if (p.first) toYard.push(p);
  });

  /* the yard: down the sides and along the back, each part facing out */
  const yardParts = [...D.parts.yard, ...toYard.map(p => ({ ...p, fromRoof: true }))];
  const sides = [[], [], []];
  yardParts.forEach((p, i) => sides[i % 3].push(p));
  const M = 1.4;
  const base = { ...ext };
  const place = (p, x, z, rot) => {
    K.push(new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0, z).multiply(S(YS)));
    PARTS[p.id](K, C, p);
    K.pop();
    const r = (SIZE[p.id] || 1.2) * YS;
    ext.minX = Math.min(ext.minX, x - r); ext.maxX = Math.max(ext.maxX, x + r); ext.minZ = Math.min(ext.minZ, z - r); ext.maxZ = Math.max(ext.maxZ, z + r);
    note(p.fromRoof ? 'Beside it' : 'In the yard', p.text);
  };
  let zL = base.maxZ - 1.5, zR = base.maxZ - 1.5, xB = base.minX + 1;
  sides[0].forEach(p => { const r = (SIZE[p.id] || 1.2) * YS; place(p, base.minX - M - r, zL - r, -Math.PI / 2); zL -= 2 * r + 0.7; });
  sides[1].forEach(p => { const r = (SIZE[p.id] || 1.2) * YS; place(p, base.maxX + M + r, zR - r, Math.PI / 2); zR -= 2 * r + 0.7; });
  sides[2].forEach(p => { const r = (SIZE[p.id] || 1.2) * YS; place(p, xB + r, base.minZ - M - r, Math.PI); xB += 2 * r + 0.7; });

  /* its commits are told by the orchard on its grounds (city.js), a tree for each month, taller for more commits */

  /* its own icon, on a flag on the roof */
  let flag = null;
  if (D.icon && D.state !== 'retired') {
    const at = new THREE.Vector3(W / 2 - 0.9, 0, -Dd / 2 + 0.9).applyMatrix4(roofM);
    K.push(new THREE.Matrix4().setPosition(at.x, at.y, at.z)); K.add(cyl(0.06, 0.08, 3.6, 8), null, T('body2')); K.pop();
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 176;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const img = new Image(); img.crossOrigin = 'anonymous'; let flagTheme = 'light';   /* a picture from another address must not taint the canvas */
    const draw = () => { const x = cv.getContext('2d'); x.fillStyle = THEMES[flagTheme].card; x.fillRect(0, 0, 256, 176); if (img.complete && img.naturalWidth) x.drawImage(img, 64, 24, 128, 128); tex.needsUpdate = true; };
    img.onload = draw; Promise.resolve(HOOKS.icon(D)).then(u => { if (u) img.src = u; }, () => {}); draw();
    flag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.375).translate(1.0, 0, 0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }));
    flag.position.set(at.x + 0.05, at.y + 2.9, at.z); flag.castShadow = true;
    flag.userData.redraw = (t) => { flagTheme = t; draw(); };
    note('On the roof', 'A flag with its own icon');
  }

  /* the meshes: the body, the cap, and the parts that turn */
  const group = new THREE.Group(); const meshes = {}; const movers = [];
  for (const [k, partsOf] of Object.entries(K.parts)) {
    if (!partsOf.length) continue;
    const g = mergeGeometries(partsOf, false); if (!g) continue;
    const darkArr = new Float32Array(g.getAttribute('color').count * 3); let off = 0;
    partsOf.forEach(p => { darkArr.set(p.userData.dark, off); off += p.userData.dark.length; });
    const mesh = new THREE.Mesh(g, MAT); mesh.castShadow = true; mesh.receiveShadow = true;
    const mv = K.movers.find(m => m.id === k);
    if (mv) { const pivot = new THREE.Group(); mv.base.decompose(pivot.position, pivot.quaternion, pivot.scale); pivot.add(mesh); group.add(pivot);
      movers.push(mv.swing ? { obj: mesh, swing: mv.swing, speed: mv.speed * D.pace, phase: (D.seed % 628) / 100, base: 0 } : { obj: mesh, axis: mv.axis, speed: mv.speed * D.pace }); }
    else group.add(mesh);
    meshes[k] = { mesh, light: g.getAttribute('color').array.slice(), dark: darkArr };
  }
  if (flag) group.add(flag);
  let theme = 'light', sel = 0;
  const paint = () => {
    for (const [k, m] of Object.entries(meshes)) {
      const src = theme === 'dark' ? m.dark : m.light, arr = m.mesh.geometry.getAttribute('color').array;
      if (k === 'cap' && sel > 0) { const v = new THREE.Color(THEMES[theme].accent); for (let i = 0; i < arr.length; i += 3) { arr[i] = src[i] + (v.r - src[i]) * sel; arr[i + 1] = src[i + 1] + (v.g - src[i + 1]) * sel; arr[i + 2] = src[i + 2] + (v.b - src[i + 2]) * sel; } }
      else arr.set(src);
      m.mesh.geometry.getAttribute('color').needsUpdate = true;
    }
  };
  if (liveEyes) group.add(liveEyes);
  group.userData.eyes = liveEyes;
  group.userData.movers = movers;
  group.userData.setTheme = (t) => { theme = t; EYE.color.set(THEMES[t].accent); if (flag) flag.userData.redraw(t); paint(); };
  group.userData.setSelected = (k) => { if (Math.abs(k - sel) < 1e-3) return; sel = k; paint(); };

  /* what it all means, in sections */
  const bandText = D.share.map(s => `${s.lang === 'other' ? 'other code' : s.lang} ${Math.round(s.pct)}%, ${FORM_TEXT[s.form]} (${plural(s.n, 'floor')})`).join('; ');
  const out = [];
  const say = (sec, text) => out.push([sec, text]);
  say('The building', `${plural(D.floors, 'floor')} for its ${plural(D.win.files, 'file')}. Its languages, from the ground up, by window shape: ${bandText}`);
  say('The building', `Its floor plan: ${D.plan.text}`);
  if (D.perFile) say('The building', `Its floor height: ${D.fh > FH * 1.01 ? 'taller' : D.fh < FH * 0.99 ? 'lower' : 'standard'} floors for files of ${plural(D.perFile, 'line')} of code on average`);
  say('The building', `Its own colour, picked from its name, as in the hub${D.state === 'retired' ? ', gone grimy: retired' : D.state === 'paused' ? ', gathering dust: paused' : ''}`);
  if (roofText) say('The building', roofText);
  if (D.state === 'retired' && !D.win.fallback) {
    say('The building', D.win.oldN ? `Boarded-up windows, in the same share as its files nobody has touched for over a year (${plural(D.win.oldN, 'file')} of ${D.win.files}, ${Math.round(100 * D.win.oldN / D.win.files)}%); the rest are broken out` : 'Broken windows: every pane gone, none of them boarded up');
    if (D.win.shut > 0) say('The building', `Ivy up its walls, from the ground: as high as the share of its files left untouched for a year (${Math.round(100 * D.win.shut)}%)`);
  } else if (!D.win.fallback && D.state !== 'paused') {
    if (D.win.weekN) say('The building', `Lilac windows: ${plural(D.win.weekN, 'file')} changed in the last week (${Math.max(1, Math.round(100 * D.win.weekN / D.win.files))}% of its windows; violet means now)`);
    if (D.win.oldN) say('The building', `Shuttered windows: ${plural(D.win.oldN, 'file')} nobody has touched for over a year (${Math.round(100 * D.win.oldN / D.win.files)}%)`);
    if (!D.win.weekN && !D.win.oldN) say('The building', 'Plain glass windows: none of its files changed this week, and none has sat untouched for a year');
  } else if (D.win.fallback && D.win.now) say('The building', `Lilac windows: changed ${plural(D.pushed, 'day')} ago (violet means now)`);
  if (D.state === 'paused') say('The building', 'Shutters on every window: paused');
  if (count.frames) say('The building', `${plural(count.frames, 'picture frame')} on the first floor: it holds ${plural(D.frames, 'picture')} (a frame for each doubling of its pictures${frameN >= 14 ? ', up to fourteen' : ''})`);
  if (count.doors) say('The building', `${plural(count.doors + 1, 'door')} round the ground floor: the front door and one for every six of the ${plural(D.routes, 'web address', 'web addresses')} it answers${D.routes > 48 ? ' (up to eight)' : ''}`);
  say('The building', `The finish: ${st.name}`);
  if (movers.length) say('The building', D.pace ? `Its moving parts turn ${D.pace >= 1.3 ? 'fast' : D.pace >= 0.8 ? 'steadily' : 'slowly'}: ${plural(D.monthN, 'file')} changed in the last month` : 'Its moving parts stand still: nothing changed in the last month');
  placedBlocks.forEach(b => {
    const what = b.type === 'code' ? `${BLOCK_TEXT.code}, mostly ${b.lang || 'other files'} (${plural(b.floors, 'floor')})` : BLOCK_TEXT[b.type];
    const extra = [b.week ? `${b.week} changed this week` : '', b.old ? `${b.old} untouched for a year` : ''].filter(Boolean).join(', ');
    say('Its folders', `${b.name}: ${what}, ${plural(b.files, 'file')}${extra ? `; ${extra}` : ''}${b.link ? `, out on a covered walkway: no room was left against the tower for all ${placedBlocks.length} of its folder blocks` : ''}${blockCount(b)}`);
  });
  if (D.smallFolders) say('Its folders', `${plural(D.smallFolders, 'smaller folder')} without a block of ${D.smallFolders === 1 ? 'its' : 'their'} own`);
  if (D.live && D.state !== 'retired' && !unfinished) say('On the roof', liveEyes ? 'The bot\'s two violet eyes on its penthouse, looking at you: live' : 'Two violet eyes on the roof: live');
  if (D.building) say('On the roof', 'A lilac ring on the roof: in progress');
  if (D.experimental) say('On the roof', 'A pale lilac ring on the roof: experimental');
  if (D.state === 'retired' && (placedBlocks.length || yardParts.length)) say('The building', 'Its blocks and the things round it stand grimy and left: retired');
  notes.forEach(n => out.push(n));
  return { group, height: roofY + crownH, roofY, roof: { ox: top.ox, oz: top.oz, tw: top.tw, w: top.w, d: top.d }, spots, ext, notes: out };
}

function parapet(K, W, D, plan) { K.add(slabGeo(W + 0.2, 0.4, D + 0.2, plan), null, T('body')); }

/* the tower's windows, floor by floor; a few become picture frames (first floor) or doors (ground) */
function towerWindows(K, D, rnd, w, d, h, i, own, plan, count, frames, doors) {
  const st = D.st, form = D.share[D.bandOf[i]].form;
  const [ww, wh, sp] = winSize(form, h, D.spacing);
  const y0 = i === 0 ? 1.0 : (h - wh) * 0.5;
  const segs = outline(w, d, plan);
  const spots = along(segs, sp, 0.7).filter(([x, , , nz]) => !(i === 0 && nz > 0.9 && Math.abs(x) < 1.8));
  const spread = (n, score) => {          /* n spots, the best placed first, spread out */
    const order = spots.map((s, k) => [score(s), k]).sort((a, b) => b[0] - a[0]).map(([, k]) => k);
    const set = new Set(), step = Math.max(1, Math.floor(order.length / Math.max(1, n)));
    for (let k = 0; k < order.length && set.size < n; k += step) set.add(order[k]);
    return set;
  };
  const doorAt = doors ? spread(doors, ([, , nx, nz]) => nz * 2 + Math.abs(nx)) : new Set();
  const frameAt = frames ? spread(frames, ([, , nx]) => Math.abs(nx)) : new Set();
  spots.forEach(([x, z, nx, nz], k) => {
    const rot = Math.atan2(nx, nz), ax = Math.cos(rot), az = -Math.sin(rot);
    if (doorAt.has(k) && D.state !== 'retired') {
      K.add(box(1.2, 2.4, 0.2).rotateY(rot), [x + nx * 0.05, 0, z + nz * 0.05], T('door'));
      K.add(box(1.7, 0.16, 0.9).rotateY(rot), [x + nx * 0.4, 2.6, z + nz * 0.4], own(-0.22)); count.doors++; return;
    }
    if (frameAt.has(k) && D.state !== 'paused' && D.state !== 'retired') {
      const fw = Math.max(1.1, ww * 1.4), fh = Math.min(h * 0.6, fw * 0.8);
      K.add(box(fw + 0.24, fh + 0.24, 0.12).rotateY(rot), [x + nx * 0.06, (h - fh) / 2 - 0.12, z + nz * 0.06], T('body'));
      K.add(box(fw, fh, 0.06).rotateY(rot), [x + nx * 0.13, (h - fh) / 2, z + nz * 0.13], own(0.4));
      const tr = new THREE.Shape(); tr.moveTo(-fw * 0.4, 0); tr.lineTo(-fw * 0.05, fh * 0.55); tr.lineTo(fw * 0.12, fh * 0.25); tr.lineTo(fw * 0.25, fh * 0.42); tr.lineTo(fw * 0.42, 0); tr.lineTo(-fw * 0.4, 0);
      K.add(new THREE.ShapeGeometry(tr).rotateY(rot), [x + nx * 0.17, (h - fh) / 2 + 0.05, z + nz * 0.17], own(-0.15)); count.frames++; return;
    }
    const panes = form === 'pills' ? [-ww * 0.75, ww * 0.75] : [0];
    panes.forEach(dx => {
      const at = [x + ax * dx + nx * 0.02, y0, z + az * dx + nz * 0.02];
      const got = pane(K, winGeo(form, ww, wh).clone().rotateY(rot), at, D, rnd, D.win, own, rot, [ww, wh]); count[got] = (count[got] || 0) + 1;
    });
  });
  if (st.timber) {          /* half-timbering: posts at the corners and a beam round the floor (Explore) */
    segs.forEach(g => { if (g.line) K.add(box(0.3, h, 0.3), [g.a[0], 0, -g.a[1]], own(-0.45)); });
    K.add(slabGeo(w + 0.12, 0.22, d + 0.12, plan), [0, h * 0.06, 0], own(-0.45));
  }
  if (D.balconies && i >= 1 && i % 2 === 1 && D.state !== 'retired') {   /* balconies on the front, every other floor */
    const front = segs.find(g => g.line && Math.abs(g.a[1] + d / 2) < 1e-3 && Math.abs(g.b[1] + d / 2) < 1e-3);
    if (front) {
      const L = Math.abs(front.b[0] - front.a[0]) * 0.7;
      if (L > 3) { K.add(slabGeo(L, 0.22, 1.3, 0.3), [0, 0.05, d / 2 + 0.6], T('body')); K.add(box(L, 0.9, 0.1), [0, 0.27, d / 2 + 1.2], T('body2')); }
    }
  }
}

/* the parts at the front door */
function doorParts(K, C, D, fz, w, note) {
  const at = (x, y, z, f, ry = 0) => { K.push(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).multiply(S(DS))); f(); K.pop(); };
  const has = {}; D.parts.door.forEach(p => { has[p.id] = p; });
  if (D.state === 'retired') return;
  if (has.awning) at(0, 0, fz - 0.2, () => DOOR.awning(K, C, 3.2));
  if (has.padlock) at(0.5, 0, fz + 0.2, () => DOOR.padlock(K, C));
  if (has.plaque) at(1.4, 0, fz + 0.02, () => DOOR.plaque(K, C));
  if (has.topiary) { at(-1.7, 0, fz + 0.8, () => DOOR.topiary(K, C)); at(1.7, 0, fz + 0.8, () => DOOR.topiary(K, C)); }
  if (has.postbox) at(2.9, 0, fz + 1.8, () => DOOR.postbox(K, C));
  if (has.letterbox) at(-2.9, 0, fz + 1.9, () => DOOR.letterbox(K, C), -0.3);
  if (has.readme) at(-2.2, 0, fz + 3.9, () => DOOR.readme(K, C, D.facts.readme), 0.25);
  if (has.bollards) at(0, 0, fz + 5.6, () => DOOR.bollards(K, C));
  if (has.ramp) at(0, 0, fz, () => DOOR.ramp(K, C));
  if (has.cctv) at(w / 2 - 0.4, GF + 1.2, fz - 0.3, () => DOOR.cctv(K, C), 0.6);
  D.parts.door.forEach(p => { if (p.id !== 'bunting') note('At the door', p.text); });
  if (has.bunting) note('On the roof', has.bunting.text);
}

/* A block, built facing +z with its back against the tower. It returns the height of a flat roof a
   part can stand on, or 0. Its form says what the folder holds. */
/* what a folder block counts, from the folder itself */
function blockN(b) {
  const k = b.kinds || {};
  return { teeth: clamp(Math.ceil((b.files || 1) / 6), 1, 4), pictures: clamp(k.image || 1, 1, 4), tanks: clamp(Math.ceil((b.files || 1) / 4), 1, 3),
    crates: clamp(Math.ceil((b.vendored || 1) / 100), 1, 4), silos: clamp(Math.ceil((k.data || 0) / 10), 1, 3) };
}
function blockCount(b) {
  const n = blockN(b), k = b.kinds || {};
  if (b.type === 'workshop') return `; ${plural(n.teeth, 'roof tooth', 'roof teeth')}, one for every six files${b.files > 24 ? ' (up to four)' : ''}`;
  if (b.type === 'gallery') return k.image ? `; ${plural(n.pictures, 'picture')} on its front, one for each image${k.image > 4 ? ` (it has ${k.image}; up to four)` : ''}` : '; one picture on its front: its files to show are not images';
  if (b.type === 'plant') return `; ${plural(n.tanks, 'tank')}, one for every four files${b.files > 12 ? ' (up to three)' : ''}`;
  if (b.type === 'store') return `; ${plural(n.silos, 'silo')}${k.data ? `, one for every ten data files${k.data > 30 ? ' (up to three)' : ''}` : ': none of its files is data'}`;
  if (b.type === 'library') return b.files > 40 ? '; two storeys: over forty files' : '; one storey: forty files or fewer';
  if (b.type === 'dock') return `; ${plural(n.crates, 'crate')}, one for every hundred files of other people's code${(b.vendored || 0) > 400 ? ' (up to four)' : ''}`;
  return '';
}
function block(K, b, rnd, own, D) {
  const W = b.bw, Dd = b.bd;
  const win = { now: b.week ? Math.max(b.now, 0.04) : 0, shut: b.shut };
  if (b.type === 'code') {
    let y = 0;
    for (let f = 0; f < b.floors; f++) {
      const h = f === 0 ? GF * 0.85 : FH;
      K.add(slabGeo(W, h, Dd, 0.5), [0, y, 0], own(0.22 + (f % 2) * 0.06));
      K.add(slabGeo(W + 0.25, 0.18, Dd + 0.25, 0.6), [0, y + h - 0.09, 0], T('body'));
      const [ww, wh, sp] = winSize(b.form, h, 1.9);
      along(outline(W, Dd, { type: 'soft', r: 0.5 }), sp, 0.6).forEach(([x, z, nx, nz]) => {
        if (nz < -0.5) return;      /* not against the tower */
        const rot = Math.atan2(nx, nz);
        pane(K, winGeo(b.form, ww, wh).clone().rotateY(rot), [x + nx * 0.02, y + (f === 0 ? 0.9 : (h - wh) * 0.5), z + nz * 0.02], D, rnd, win, own, rot, [ww, wh]);
      });
      y += h;
    }
    parapet(K, W, Dd, 0.5); return y + 0.4;
  }
  if (b.type === 'library') {
    const H = 3.4 * (b.floors > 1 ? 1.6 : 1);
    K.add(slabGeo(W, H, Dd, 0.3), [0, 0, -0.3], T('body'));
    K.add(slabGeo(W + 0.4, 0.3, Dd + 0.6, 0.3), null, T('body2'));
    const cols = Math.max(3, Math.floor(W / 1.3));
    for (let k = 0; k < cols; k++) K.add(cyl(0.22, 0.22, H - 0.3, 10), [-W / 2 + 0.6 + k * ((W - 1.2) / (cols - 1)), 0.3, Dd / 2 - 0.1], T('body'));
    const s = new THREE.Shape(); s.moveTo(-W / 2 - 0.2, 0); s.lineTo(W / 2 + 0.2, 0); s.lineTo(0, 1.1); s.lineTo(-W / 2 - 0.2, 0);
    K.add(prism(s, Dd + 0.4), [0, H, 0], own(0.2));
    return 0;
  }
  if (b.type === 'greenhouse') {
    K.add(slabGeo(W, 0.3, Dd, 0.2), null, T('body2'));
    K.add(box(W - 0.3, 2.6, Dd - 0.3), [0, 0.3, 0], own(0.55));
    const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(0, 1.2); s.lineTo(-W / 2, 0);
    K.add(prism(s, Dd - 0.2), [0, 2.9, 0], own(0.55));
    const n = clamp(Math.round(W / 1.1), 3, 8);
    for (let k = 0; k <= n; k++) { const x = -W / 2 + 0.1 + k * (W - 0.2) / n; K.add(box(0.12, 2.9, 0.12), [x, 0, Dd / 2 - 0.1], T('body')); K.add(box(0.12, 2.9, 0.12), [x, 0, -Dd / 2 + 0.1], T('body')); }
    K.add(box(W, 0.12, 0.14), [0, 1.6, Dd / 2 - 0.08], T('body'));
    return 0;
  }
  if (b.type === 'workshop') {
    K.add(slabGeo(W, 2.8, Dd, 0.25), null, own(0.15));
    const nT = blockN(b).teeth;   /* a roof tooth for every six files */
    for (let k = 0; k < nT; k++) {
      const s = new THREE.Shape(), tw = W / nT; s.moveTo(-tw / 2, 0); s.lineTo(tw / 2, 0); s.lineTo(tw / 2, 1.2); s.lineTo(-tw / 2, 0);
      K.add(prism(s, Dd), [-W / 2 + tw * (k + 0.5), 2.8, 0], own(-0.15));
    }
    K.add(box(1.6, 2.1, 0.2), [0, 0, Dd / 2], T('door'));
    return 0;
  }
  if (b.type === 'gallery' || b.type === 'cinema') {
    K.add(slabGeo(W, 3.2, Dd, 0.35), null, T('body'));
    if (b.type === 'cinema') { K.add(box(W * 0.8, 1.9, 0.06), [0, 0.8, Dd / 2 + 0.02], T('door')); const tr = new THREE.Shape(); tr.moveTo(0, -0.4); tr.lineTo(0.6, 0); tr.lineTo(0, 0.4); tr.lineTo(0, -0.4); K.add(new THREE.ShapeGeometry(tr), [-0.2, 1.75, Dd / 2 + 0.06], T('body')); }
    else { const n = blockN(b).pictures, gap = Math.min(1.6, W / n); for (let k = 0; k < n; k++) { const x = -((n - 1) * gap) / 2 + k * gap, fw = Math.min(1.25, gap * 0.85); K.add(box(fw, 1.0, 0.08), [x, 1.0, Dd / 2 + 0.02], T('body2')); K.add(box(fw * 0.8, 0.75, 0.05), [x, 1.12, Dd / 2 + 0.07], own(0.35)); } }
    K.add(slabGeo(W + 0.3, 0.25, Dd + 0.3, 0.45), [0, 3.2, 0], own(0.1));
    return 3.45;
  }
  if (b.type === 'store') {
    const n = blockN(b).silos, r = Math.min(W / n, Dd) * 0.42;   /* a silo for every ten data files */
    for (let k = 0; k < n; k++) { const x = -((n - 1) * W / n) / 2 + k * W / n, h = 3.8; K.add(cyl(r, r, h, 20), [x, 0, 0], own(0.4)); K.add(new THREE.SphereGeometry(r * 1.02, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), [x, h, 0], own(0.05)); }
    return 0;
  }
  if (b.type === 'plant') {
    K.add(slabGeo(W, 1.8, Dd, 0.2), null, T('body3'));
    const nK = blockN(b).tanks, step = W * 0.7 / Math.max(1, nK);   /* a tank for every four files, joined by a pipe */
    for (let k = 0; k < nK; k++) K.add(cyl(0.6, 0.6, 2.2, 16), [-W * 0.35 + step * (k + 0.5), 1.8, 0], T('body'));
    if (nK > 1) K.add(box(step * (nK - 1), 0.22, 0.22), [0, 3.3, 0], T('body2'));
    return 0;
  }
  if (b.type === 'studio') {
    K.add(slabGeo(W, 3.0, Dd, 0.6), null, own(0.25));
    K.add(cyl(1.0, 1.0, 0.1, 24).rotateX(Math.PI / 2), [0, 1.5, Dd / 2 + 0.02], T('glass'));
    K.add(new THREE.SphereGeometry(Math.min(W, Dd) * 0.35, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), [0, 3.0, 0], own(0.05));
    return 0;
  }
  if (b.type === 'dock') {
    K.push(new THREE.Matrix4().makeScale(W / 3.2, 1, Dd / 2.2)); PARTS.dock(K, { own, T }, { n: blockN(b).crates }); K.pop();
    return 0;
  }
  return 0;
}

/* ---------- one part on its own, for the key's pictures (city.js) ----------
   spec: { roof|yard: id, o } a part, { door: id } a door part, { block: type, b } a folder block, { crane: true }.
   Built by the same code as in the City, in a neutral facade colour; returns a group, or null. */
export function preview(spec, theme = 'light') {
  const K = new Kit(spec.state || ''), fi = spec.fi ?? 6;
  const own = (k = 0) => (th) => shadeOf(th.facades[fi], k, th), C = { own, T };
  const o = { n: 3, h: 3, s: 1, each: true, words: 500, headings: 5, ...(spec.o || {}) };
  try {
    if (spec.roof || spec.yard) PARTS[spec.roof || spec.yard](K, C, o);
    else if (spec.door) DOOR[spec.door](K, C, spec.door === 'awning' ? 3.2 : spec.door === 'bunting' ? 6 : o);
    else if (spec.block) block(K, { type: spec.block, bw: 5.2, bd: 4.2, floors: 2, form: 'pill', week: 0, now: 0, shut: 0, ...(spec.b || {}) }, rng(11), own, { state: spec.state || '', share: [], bandOf: () => 0, spacing: 2.1, st: STYLE.build, fi });
    else if (spec.crane) crane(K, C, { h: 6, jib: 7 });
    else return null;
  } catch (e) { console.warn('preview', spec, e); return null; }
  const group = new THREE.Group(), th = THEMES[theme];
  for (const [k, partsOf] of Object.entries(K.parts)) {
    if (!partsOf.length) continue;
    const g = mergeGeometries(partsOf, false); if (!g) continue;
    if (theme === 'dark') { const arr = g.getAttribute('color').array; let off = 0; partsOf.forEach(p => { arr.set(p.userData.dark, off); off += p.userData.dark.length; }); }
    const mesh = new THREE.Mesh(g, MAT), mv = K.movers.find(m => m.id === k);
    if (mv) { const pivot = new THREE.Group(); mv.base.decompose(pivot.position, pivot.quaternion, pivot.scale); pivot.add(mesh); group.add(pivot); }
    else group.add(mesh);
  }
  group.userData.dispose = () => group.traverse(x => { if (x.isMesh) x.geometry.dispose(); });
  return th ? group : null;
}
