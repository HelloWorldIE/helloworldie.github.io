/* HelloWorld hub: the City's facts (window.HWCityFacts).
   Reads what every project in the City is made of, file by file, from GitHub at run time with the
   visitor's own access, and gives each one in the shape the City reads: the project's entry (its
   card, stack, residents, props and so on) with what its files say as `deep`. Nothing is stored in
   any repo. The rules are the City preview's own (buildings/viewer/deep-data.py and build-data.py in
   the control folder), ported line for line: it counts things and never keeps or returns any file
   text, only numbers, folder and file names, dependency and script names, and the names of
   well-known public services on an allowlist. Files that look like secrets are never opened.

   Every request goes through HWGH's read-only helpers (HWGH.api, HWGH.graphql), so the token, the
   limits and the host checks stay in gh.js. Signed out, file text comes from
   raw.githubusercontent.com (not counted against GitHub's 60 requests an hour) and the API is used
   only as far as that limit allows.

   A cache in the visitor's own browser (IndexedDB 'hw-city-facts') keeps the facts only, keyed by
   repo, its head commit and FACTS_VERSION, so a project is read again only when it has changed.
   Private projects' facts are removed from it when the visitor signs out.

   API (window.HWCityFacts)
     load(opts) -> Promise<{ built, signedIn, complete, repos: [entry] }>
       opts: names [repo names] (default: every carded project, like the preview), force (read
             everything again), onProgress(snapshot), parallel (1 or 2; default 2 signed in, 1 out),
             reserve (signed out: API requests left for the rest of the hub, default 10), signal
             (AbortSignal), now (ms, for tests), at ({repo: commit oid}, signed in, for tests: read
             the repo as it was at that commit), store (a cache object, for tests)
     repo(name, opts) -> Promise<entry>      one project, same options
     windows(entry, now) -> entry            week, month, old (repo and folders), age and pushed again
                                             at another time, from the per-file dates; no requests
     clearCache() -> Promise                 forget every cached read (a full re-read next time)
     FACTS_VERSION

   An entry is the preview's city-data.json entry with its deep.json entry as `deep`, plus
   deep.dates ({path: unix seconds of its last change}), deep.firstTs and `read` (how it was read).
   The progress snapshot is described at onProgress in the report and at `snapshot()` below. */
(function () {
  'use strict';

  var GH = window.HWGH;
  var API = window.HWCityFacts = window.HWCityFacts || {};
  if (!GH) { console.error('city-facts.js needs gh.js first'); return; }
  var CFG = GH.config || window.HW_CONFIG || {};
  var ACCOUNT = GH.account;
  var RAW = 'https://raw.githubusercontent.com';
  var FACTS_VERSION = 2;   /* 2 (2026-12-14): each text file's lines and TODOs, for the inside of a project */
  var DAY = 86400;
  var hasOwn = Object.prototype.hasOwnProperty;

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function enc(s) { return encodeURIComponent(s).replace(/[!'()*~]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }); }
  function utcDate(ts) { return new Date(ts * 1000).toISOString().slice(0, 10); }
  function utcMonth(ts) { return new Date(ts * 1000).toISOString().slice(0, 7); }
  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  /* Python's round(x, 1): halves go to the even digit. */
  function round1(x) {
    var s = x * 10, f = Math.floor(s), d = s - f;
    var r = d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1);
    return r / 10;
  }
  /* A counter that remembers first-seen order, so ties sort as Python's Counter.most_common does. */
  function Counter() { this.m = new Map(); }
  Counter.prototype.add = function (k, n) { this.m.set(k, (this.m.get(k) || 0) + (n == null ? 1 : n)); };
  Counter.prototype.get = function (k) { return this.m.get(k) || 0; };
  Counter.prototype.most = function (n) {
    var a = Array.from(this.m.entries()).sort(function (x, y) { return y[1] - x[1]; });
    return n == null ? a : a.slice(0, n);
  };
  Counter.prototype.obj = function () { var o = {}; this.m.forEach(function (v, k) { o[k] = v; }); return o; };

  /* ======================================================================================
     deep-data.py: how files are read, ported exactly
     ====================================================================================== */
  var LANG_OF = {
    '.js': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript', '.jsx': 'JavaScript', '.ts': 'TypeScript', '.tsx': 'TypeScript',
    '.svelte': 'Svelte', '.vue': 'Vue', '.astro': 'Astro', '.html': 'HTML', '.htm': 'HTML', '.css': 'CSS', '.scss': 'SCSS', '.sass': 'SCSS',
    '.php': 'PHP', '.py': 'Python', '.rb': 'Ruby', '.sh': 'Shell', '.bash': 'Shell', '.zsh': 'Shell', '.swift': 'Swift', '.kt': 'Kotlin',
    '.java': 'Java', '.mc': 'Monkey C', '.go': 'Go', '.rs': 'Rust', '.c': 'C', '.h': 'C', '.cpp': 'C++', '.cs': 'C#', '.sql': 'SQL', '.lua': 'Lua'
  };
  function isLang(e) { return hasOwn.call(LANG_OF, e); }
  var TEXT = new Set(Object.keys(LANG_OF).concat(['.md', '.json', '.yml', '.yaml', '.toml', '.txt', '.xml', '.webmanifest', '.ini', '.conf', '.jungle']));
  var KIND = [
    ['image', ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif', '.ico', '.bmp', '.tif', '.tiff', '.heic']],
    ['video', ['.mp4', '.webm', '.mov', '.m4v', '.avi', '.mkv']],
    ['audio', ['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac']],
    ['font', ['.woff', '.woff2', '.ttf', '.otf', '.eot']],
    ['doc', ['.pdf', '.docx', '.doc', '.odt', '.rtf', '.pages']],
    ['slides', ['.pptx', '.ppt', '.key', '.odp']],
    ['sheet', ['.xlsx', '.xls', '.csv', '.tsv', '.ods', '.numbers']],
    ['model3d', ['.glb', '.gltf', '.blend', '.fbx', '.obj', '.usdz', '.stl', '.dae', '.3ds']],
    ['notebook', ['.ipynb']],
    ['data', ['.json', '.yml', '.yaml', '.toml', '.xml', '.sqlite', '.db', '.sql', '.ndjson', '.geojson']],
    ['archive', ['.zip', '.gz', '.tgz', '.tar', '.rar', '.7z', '.bak']],
    ['markdown', ['.md', '.mdx', '.markdown']]
  ].map(function (k) { return [k[0], new Set(k[1])]; });
  var SECRETISH = /(^|\/)(\.env(\.[^/]*)?|[^/]*\.(pem|key|p12|pfx|keystore)|id_(rsa|ed25519|ecdsa)[^/]*|[^/]*credentials[^/]*\.json|[^/]*secrets?\.(json|ya?ml|txt|env))$/i;
  var VENDORED = /(^|\/)(node_modules|vendor|vendors|third_party|dist|build|\.next|\.svelte-kit|bower_components|lib\/three|libs?)(\/|$)|\.min\.(js|css)$|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock)$/i;
  /* copied in or built: VENDORED, except that src/lib is a project's own code (SvelteKit keeps it there) */
  function isVendored(p) { return VENDORED.test(String(p || '').replace(/(^|\/)src\/lib(\/|$)/i, '$1src/own$2')); }
  var TESTFILE = /(^|\/)(tests?|__tests__|spec|specs|e2e|cypress)(\/|$)|\.(test|spec)\.[a-z]+$/i;
  var READ_NAMES = new Set(['Dockerfile', 'Makefile', 'LICENSE', 'Procfile']);
  var BIG = 8 * 1024 * 1024;

  function baseOf(p) { var i = p.lastIndexOf('/'); return i < 0 ? p : p.slice(i + 1); }
  function extOf(p) {
    var b = baseOf(p);
    if (b.replace(/^\.+/, '').indexOf('.') < 0) return '';
    return '.' + b.slice(b.lastIndexOf('.') + 1).toLowerCase();
  }

  /* What the code says, counted (never copied). Python's \b and \w are Unicode-aware, so the word
     edges here are spelt out with Unicode classes. */
  var RX = {
    todo: /(?<![\p{L}\p{N}_])(?:TODO|FIXME|HACK|XXX)(?![\p{L}\p{N}_])/gu,
    route: /(?<![\p{L}\p{N}_])(?:app|router|server|api|fastify)\.(?:get|post|put|patch|delete|all)\(\s*['"`](\/[^'"`]*)|register_rest_route\(\s*['"][^'"]+['"]\s*,\s*['"](\/[^'"]+)|@(?:app|router|bp|api)\.(?:get|post|put|delete|route)\(\s*['"](\/[^'"]*)/gu,
    table: /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"\[]?([A-Za-z_][\p{L}\p{N}_]*)/giu,
    offline: /serviceWorker\.register|addEventListener\(\s*['"](?:install|fetch)['"]|workbox/gu,
    location: /navigator\.geolocation|getCurrentPosition|watchPosition/gu,
    camera: /getUserMedia|enumerateDevices|<a-scene|ARjs|webxr|navigator\.xr/gu,
    live: /new WebSocket\(|socket\.io|EventSource\(|(?<![\p{L}\p{N}_])wss?:\/\//gu,
    gl: /WebGLRenderer|getContext\(\s*['"](?:webgl2?|experimental-webgl)|<a-scene|BABYLON\.|new THREE\./gu,
    canvas: /getContext\(\s*['"]2d['"]|<canvas/gu,
    sound: /AudioContext|speechSynthesis|new Audio\(|<audio|Howl\(/gu,
    speech: /SpeechRecognition|speechSynthesis|(?<![\p{L}\p{N}_])whisper(?![\p{L}\p{N}_])|text-to-speech|(?<![\p{L}\p{N}_])tts(?![\p{L}\p{N}_])|SpeechConfig/giu,
    storage: /localStorage|sessionStorage|indexedDB|IDBDatabase/gu,
    notify: /Notification\.requestPermission|showNotification|PushManager/gu,
    hardware: /navigator\.(?:bluetooth|usb|serial|hid)|Toybox\.Sensor|Toybox\.Ble|CoreBluetooth|HealthKit|Toybox\.Activity/gu,
    form: /<form(?![\p{L}\p{N}_])/giu,
    anim: /requestAnimationFrame/gu,
    cron: /cron\.schedule|node-cron|schedule\.every|crontab|@Scheduled|OnCalendar=|wp_schedule_event|StartCalendarInterval/gu,
    email: /nodemailer|sendMail\(|(?<![\p{L}\p{N}_.])mail\(|wp_mail\(|smtplib|resend\.emails|sgMail\.send/gu,
    pay: /api\.stripe\.com|Stripe\(|stripe\.(?:checkout|paymentIntents|customers|subscriptions|webhooks)|paypal\.Buttons|PaymentIntent/gu,
    login: /jsonwebtoken|bcrypt|passport\.authenticate|signInWith|password_hash\(|password_verify\(|req\.session|wp_signon|OAuth2|oauth\/authorize|login\/oauth/gu,
    fetch: /(?<![\p{L}\p{N}_])fetch\(|axios\.|requests\.(?:get|post)|curl_init|wp_remote_get/gu,
    url: /https?:\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})/gi
  };
  var SIGNALS = ['offline', 'location', 'camera', 'live', 'gl', 'canvas', 'sound', 'speech', 'storage', 'notify', 'hardware', 'form', 'anim', 'cron', 'email', 'pay', 'login', 'fetch'];
  /* host pattern, public service name: only these names are ever given out */
  var APIS = [
    [/(^|\.)api\.openai\.com$/i, 'OpenAI'], [/(^|\.)api\.anthropic\.com$/i, 'Anthropic'], [/generativelanguage\.googleapis\.com$/i, 'Google Gemini'],
    [/(^|\.)api\.github\.com$/i, 'GitHub'], [/(^|\.)raw\.githubusercontent\.com$/i, 'GitHub'], [/(^|\.)api\.stripe\.com$/i, 'Stripe'],
    [/(^|\.)hooks\.slack\.com$|(^|\.)slack\.com$/i, 'Slack'], [/(^|\.)discord(app)?\.com$/i, 'Discord'], [/(^|\.)api\.telegram\.org$/i, 'Telegram'],
    [/(^|\.)maps\.googleapis\.com$/i, 'Google Maps'], [/(^|\.)api\.mapbox\.com$/i, 'Mapbox'], [/openstreetmap\.org$/i, 'OpenStreetMap'],
    [/(^|\.)api\.open-meteo\.com$|open-meteo\.com$/i, 'Open-Meteo'], [/openweathermap\.org$/i, 'OpenWeather'], [/(^|\.)api\.hubapi\.com$|hubspot\.com$/i, 'HubSpot'],
    [/(^|\.)api\.cloudflare\.com$/i, 'Cloudflare'], [/\.workers\.dev$/i, 'Cloudflare Workers'], [/(^|\.)api\.vercel\.com$/i, 'Vercel'],
    [/(^|\.)api\.resend\.com$/i, 'Resend'], [/(^|\.)api\.sendgrid\.com$/i, 'SendGrid'], [/(^|\.)www\.googleapis\.com$|(^|\.)oauth2\.googleapis\.com$/i, 'Google APIs'],
    [/youtube\.com$|(^|\.)youtu\.be$/i, 'YouTube'], [/(^|\.)api\.spotify\.com$/i, 'Spotify'], [/(^|\.)api\.notion\.com$/i, 'Notion'],
    [/(^|\.)api\.airtable\.com$/i, 'Airtable'], [/\.supabase\.co$/i, 'Supabase'], [/firebaseio\.com$|firestore\.googleapis\.com$/i, 'Firebase'],
    [/(^|\.)api\.elevenlabs\.io$/i, 'ElevenLabs'], [/(^|\.)api\.replicate\.com$/i, 'Replicate'], [/(^|\.)api\.groq\.com$/i, 'Groq'],
    [/(^|\.)api\.mistral\.ai$/i, 'Mistral'], [/(^|\.)api\.perplexity\.ai$/i, 'Perplexity'], [/serpapi\.com$/i, 'SerpApi'],
    [/dataforseo\.com$/i, 'DataForSEO'], [/(^|\.)api\.wordpress\.org$/i, 'WordPress.org'], [/garmin\.com$/i, 'Garmin'],
    [/(^|\.)api\.twitter\.com$|(^|\.)api\.x\.com$/i, 'X'], [/(^|\.)graph\.facebook\.com$/i, 'Meta'], [/(^|\.)api\.linkedin\.com$/i, 'LinkedIn'],
    [/(^|\.)api\.themoviedb\.org$/i, 'TMDB'], [/(^|\.)v3-cinemeta\.strem\.io$|strem\.io$/i, 'Stremio'], [/(^|\.)api\.trakt\.tv$/i, 'Trakt'],
    [/(^|\.)api\.imgur\.com$/i, 'Imgur'], [/(^|\.)api\.unsplash\.com$/i, 'Unsplash'], [/(^|\.)api\.pexels\.com$/i, 'Pexels'],
    [/(^|\.)speech\.microsoft\.com$|tts\.speech\.microsoft\.com$|cognitiveservices\.azure\.com$/i, 'Azure Speech'],
    [/(^|\.)api\.tomtom\.com$|(^|\.)api\.here\.com$/i, 'Maps routing'], [/(^|\.)nominatim\./i, 'OpenStreetMap'], [/(^|\.)api\.coingecko\.com$/i, 'CoinGecko']
  ];
  var NOT_SERVICES = /(^|\.)(w3\.org|schema\.org|example\.(com|org)|localhost|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|github\.com|gstatic\.com|googletagmanager\.com|google-analytics\.com|creativecommons\.org|mozilla\.org|wikipedia\.org|npmjs\.(com|org)|opensource\.org|apache\.org|gnu\.org|json-schema\.org|xmlns\.com|purl\.org|ogp\.me)$/i;

  function count(re, t) { re.lastIndex = 0; var n = 0; while (re.exec(t)) n++; re.lastIndex = 0; return n; }
  var ENC = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  /* deep-data.py skips a file with a NUL byte in its first 4,000 bytes */
  function nulHead(t) {
    var head = t.slice(0, 4000);
    if (head.indexOf('\u0000') < 0) return false;
    var b = ENC.encode(head).subarray(0, 4000);
    for (var i = 0; i < b.length; i++) if (b[i] === 0) return true;
    return false;
  }
  function cpLen(s) { if (s.length < 600) return s.length; var n = 0; for (var ch of s) { if (ch) n++; } return n; }
  function minified(t) {
    var lines = t.split('\n', 50), m = 0;
    for (var i = 0; i < lines.length; i++) { var l = cpLen(lines[i]); if (l > m) m = l; }
    return m >= 600;
  }
  function wantFile(f) { return (TEXT.has(f.ext) || READ_NAMES.has(baseOf(f.p))) && !SECRETISH.test(f.p); }

  /* ======================================================================================
     build-data.py, and the stack detection that used to be a one-off read, as code
     ====================================================================================== */
  var DEP_FW = {
    'react': 'react', 'preact': 'preact', 'next': 'next', 'astro': 'astro', 'solid-js': 'solid', 'svelte': 'svelte', '@sveltejs/kit': 'sveltekit',
    '@angular/core': 'angular', 'vue': 'vue', 'nuxt': 'nuxt', 'express': 'express', 'fastify': 'fastify', 'koa': 'koa', 'hono': 'hono',
    'three': 'three', 'aframe': 'aframe', 'babylonjs': 'babylon', '@babylonjs/core': 'babylon', 'typescript': 'typescript',
    'tailwindcss': 'tailwind', '@tailwindcss/vite': 'tailwind', 'vite': 'vite', 'vitest': 'vitest', 'jest': 'jest',
    '@playwright/test': 'playwright', 'playwright': 'playwright', 'puppeteer': 'puppeteer', 'puppeteer-core': 'puppeteer',
    'openai': 'openai', '@anthropic-ai/sdk': 'anthropic-sdk', 'anthropic': 'anthropic-sdk', 'googleapis': 'google-apis', 'zod': 'zod',
    'drizzle-orm': 'drizzle', 'pg': 'postgres', 'postgres': 'postgres', 'psycopg2': 'postgres', 'psycopg2-binary': 'postgres',
    'better-sqlite3': 'sqlite', 'sqlite3': 'sqlite', 'maplibre-gl': 'maplibre', 'motion': 'motion', 'framer-motion': 'motion',
    '@tanstack/react-query': 'tanstack-query', 'sharp': 'sharp', 'stremio-addon-sdk': 'stremio-sdk', 'cheerio': 'cheerio',
    'nodemailer': 'nodemailer', 'stripe': 'stripe', 'faster-whisper': 'whisper', 'openai-whisper': 'whisper', 'kokoro-onnx': 'kokoro-tts',
    'antd': 'ant-design', 'lerna': 'lerna', '@googlemaps/routeoptimization': 'google-maps-routing', 'ws': 'websocket', 'socket.io': 'websocket',
    'garminconnect': 'garmin-connect', 'middleman': 'middleman', 'garmin-connectiq': 'garmin-connectiq', 'garmin-monkeyc': 'monkey-c',
    'cloudflare-workers': 'cloudflare-workers', 'vercel': 'vercel', 'next-config': 'next', 'tailwind-config': 'tailwind', 'vite-config': 'vite', 'svelte-config': 'svelte'
  };
  var FRONT = new Set(['react', 'preact', 'next', 'astro', 'solid', 'svelte', 'sveltekit', 'angular', 'vue']);
  var CONFIG_MARK = [[/^next\.config\.(js|mjs|ts)$/, 'next-config'], [/^tailwind\.config\.(js|mjs|ts)$/, 'tailwind-config'],
    [/^vite\.config\.(js|mjs|ts)$/, 'vite-config'], [/^svelte\.config\.(js|mjs|ts)$/, 'svelte-config'], [/^vercel\.json$/, 'vercel']];
  var ORDER = ['labs', 'ai', 'products', 'tools', 'games', 'client', 'websites', 'wordpress', 'ops'];

  /* Which files say what a project is built with: read for their dependency names only. */
  function manifestKind(p) {
    var b = baseOf(p), bl = b.toLowerCase();
    if (b === 'package.json') return 'npm';
    if (b === 'composer.json') return 'composer';
    if (/^requirements.*\.txt$/i.test(b)) return 'pip';
    if (b === 'pyproject.toml') return 'pyproject';
    if (b === 'Gemfile') return 'gem';
    if (b === 'Dockerfile') return 'docker';
    if (b === 'wrangler.toml') return 'wrangler';
    if (b === 'manifest.xml') return 'garmin';
    if (bl === 'monkey.jungle') return 'jungle';
    if (b === 'style.css' && p.indexOf('/') < 0) return 'wptheme';
    if (/\.php$/i.test(b) && p.indexOf('/') < 0) return 'wpplugin';
    for (var i = 0; i < CONFIG_MARK.length; i++) if (CONFIG_MARK[i][0].test(b)) return 'config';
    return null;
  }
  function manifestDeps(kind, p, t) {
    var out = [], m;
    try {
      if (kind === 'npm' || kind === 'composer') {
        var j = JSON.parse(t);
        if (!j || typeof j !== 'object') return out;
        (kind === 'npm' ? ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'] : ['require', 'require-dev']).forEach(function (k) {
          var d = j[k]; if (d && typeof d === 'object' && !Array.isArray(d)) Object.keys(d).forEach(function (n) { if (!(kind === 'composer' && n === 'php')) out.push(n); });
        });
      } else if (kind === 'pip') {
        t.split(/\r?\n/).forEach(function (l) {
          l = l.trim(); if (!l || l[0] === '#' || l[0] === '-') return;
          var mm = /^[A-Za-z0-9][A-Za-z0-9._-]*/.exec(l); if (mm) out.push(mm[0].toLowerCase());
        });
      } else if (kind === 'pyproject') {
        var dm = /\bdependencies\s*=\s*\[([\s\S]*?)\]/.exec(t);
        if (dm) dm[1].replace(/["']([A-Za-z0-9][A-Za-z0-9._-]*)/g, function (_, n) { out.push(n.toLowerCase()); });
        var pm = /\[tool\.poetry\.dependencies\]([\s\S]*?)(\n\[|$)/.exec(t);
        if (pm) pm[1].replace(/^\s*([A-Za-z0-9][A-Za-z0-9._-]*)\s*=/gm, function (_, n) { if (n !== 'python') out.push(n.toLowerCase()); });
      } else if (kind === 'gem') {
        var gre = /^\s*gem\s+['"]([^'"]+)['"]/gm; while ((m = gre.exec(t))) out.push(m[1]);
      } else if (kind === 'docker') {
        var stages = new Set(), fre = /^\s*FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/gim;
        while ((m = fre.exec(t))) { if (!stages.has(m[1].toLowerCase())) out.push('docker-from:' + m[1]); if (m[2]) stages.add(m[2].toLowerCase()); }
      } else if (kind === 'wrangler') out.push('cloudflare-workers');
      else if (kind === 'garmin') { if (/iq:manifest|connectiq/i.test(t)) out.push('garmin-connectiq'); }
      else if (kind === 'jungle') out.push('garmin-monkeyc');
      else if (kind === 'wptheme' || kind === 'wpplugin') {
        var head = t.slice(0, 8192);
        (kind === 'wptheme' ? ['Theme Name', 'Template'] : ['Plugin Name']).forEach(function (h) {
          var hm = new RegExp('^[ \\t/*#@]*' + h + ':\\s*(.+?)\\s*$', 'mi').exec(head);
          if (hm) out.push('wp-header:' + h + '=' + hm[1]);
        });
      } else if (kind === 'config') {
        var b = baseOf(p);
        for (var i = 0; i < CONFIG_MARK.length; i++) if (CONFIG_MARK[i][0].test(b)) out.push(CONFIG_MARK[i][1]);
      }
    } catch (e) { /* a manifest that does not parse adds nothing */ }
    return out;
  }

  /* ======================================================================================
     The analysis: files (tree order), texts by sha, dates by path, the history
     ====================================================================================== */
  async function analyse(files, texts, dates, hist, onFile) {
    var c = new Counter(), tables = new Set(), routes = new Set(), hosts = new Counter(), otherHosts = new Set();
    var loc = new Counter(), longest = [], readme = null, pkg = null, licence = null;
    var aframe = 0, manifests = [], deps = new Set();
    var perFile = {};     /* each text file read: [lines, TODOs, 1 if minified]; counts only, never its text */
    files.forEach(function (f) { f.loc = 0; f.counted = false; });
    for (var i = 0; i < files.length; i++) {
      var f = files[i], p = f.p, base = baseOf(p);
      var t = texts.get(f.sha);
      var mk = isVendored(p) ? null : manifestKind(p);
      if (mk) manifests.push(p);
      if (mk && typeof t === 'string') manifestDeps(mk, p, t).forEach(function (d) { deps.add(d); });
      if (!f.want || typeof t !== 'string' || nulHead(t)) continue;
      if (onFile && onFile(f, i)) await tick();
      if (p.toLowerCase() === 'readme.md') readme = t;
      if (p === 'package.json') { try { pkg = JSON.parse(t); } catch (e) { /* not JSON */ } }
      if (base.toUpperCase().indexOf('LICENSE') === 0) {
        var head = Array.from(t.slice(0, 600)).slice(0, 300).join('').toLowerCase();
        licence = head.indexOf('mit license') >= 0 ? 'MIT' : head.indexOf('apache') >= 0 ? 'Apache 2.0' : head.indexOf('gnu general public') >= 0 ? 'GPL' : head.indexOf('bsd') >= 0 ? 'BSD' : 'a licence';
      }
      var lines = t.split('\n').length, vend = isVendored(p), mini = minified(t);
      /* its own lines, as an editor counts them: a last line break starts no line (the totals keep deep-data.py's count) */
      perFile[p] = [t.length ? lines - (t.charCodeAt(t.length - 1) === 10 ? 1 : 0) : 0, vend ? 0 : count(RX.todo, t), mini ? 1 : 0];
      if (isLang(f.ext) && !vend && !mini) {
        f.loc = lines; f.counted = true; loc.add(LANG_OF[f.ext], lines);
        longest.push([lines, p]);
        c.add('todo', count(RX.todo, t));
      }
      if (vend) continue;
      var code = isLang(f.ext);
      if (code || f.ext === '.html' || f.ext === '.htm') {
        SIGNALS.forEach(function (k) { var n = count(RX[k], t); if (n) c.add(k, n); });
        if ((f.ext === '.html' || f.ext === '.htm') && /<a-scene/.test(t)) aframe++;
        var m; RX.route.lastIndex = 0;
        while ((m = RX.route.exec(t))) routes.add(m[1] || m[2] || m[3]);
        RX.url.lastIndex = 0;
        while ((m = RX.url.exec(t))) {
          var h = m[1].toLowerCase().replace(/\.+$/, ''), svc = null;
          for (var a = 0; a < APIS.length; a++) if (APIS[a][0].test(h)) { svc = APIS[a][1]; break; }
          if (svc) hosts.add(svc); else if (!NOT_SERVICES.test(h)) otherHosts.add(h);
        }
      }
      if (code || f.ext === '.sql') { RX.table.lastIndex = 0; var tm; while ((tm = RX.table.exec(t))) tables.add(tm[1].toLowerCase()); }
    }

    function blank() { return { files: 0, bytes: 0, loc: 0, tests: 0, vendored: 0, langs: new Counter(), kinds: new Counter(), exts: new Counter() }; }
    var folders = new Map(), kinds = new Counter(), kindBytes = new Counter();
    var tests = 0, vendored = 0, icon = null, docker = 0, workflows = 0;
    files.forEach(function (f) {
      var p = f.p, top = p.indexOf('/') >= 0 ? p.slice(0, p.indexOf('/')) : '(root)';
      if (!folders.has(top)) folders.set(top, blank());
      var F = folders.get(top); F.files++; F.bytes += f.size; F.exts.add(f.ext || '(none)');
      var vend = isVendored(p);
      if (vend) { F.vendored++; vendored++; }
      if (isLang(f.ext) && !vend) F.langs.add(LANG_OF[f.ext], f.size);
      F.loc += f.loc;
      KIND.forEach(function (k) { if (k[1].has(f.ext)) { F.kinds.add(k[0]); kinds.add(k[0]); kindBytes.add(k[0], f.size); } });
      if (TESTFILE.test(p) && isLang(f.ext)) { F.tests++; tests++; }
      var base = baseOf(p).toLowerCase();
      if (['dockerfile', 'docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml'].indexOf(base) >= 0) docker++;
      if (p.indexOf('.github/workflows/') === 0 && (f.ext === '.yml' || f.ext === '.yaml')) workflows++;
      if (/^(favicon|apple-touch-icon|icon-?(192|180|512)?|logo)\.(png|svg|ico)$/.test(base) && !vend && f.size <= 256 * 1024) {
        var score = [base.indexOf('favicon') === 0 ? 0 : 1, f.ext === '.png' ? 0 : f.ext === '.svg' ? 1 : 2, (p.match(/\//g) || []).length];
        if (!icon || score[0] < icon.s[0] || (score[0] === icon.s[0] && (score[1] < icon.s[1] || (score[1] === icon.s[1] && score[2] < icon.s[2])))) icon = { s: score, p: p };
      }
    });

    var md = readme || '';
    var scripts = [];
    if (pkg && typeof pkg === 'object' && !Array.isArray(pkg) && pkg.scripts && typeof pkg.scripts === 'object') scripts = Object.keys(pkg.scripts).sort(cmp);
    var code = {}; c.most().map(function (e) { return e[0]; }).sort(cmp).forEach(function (k) { code[k] = c.get(k); });
    longest.sort(function (a, b) { return b[0] - a[0] || cmp(b[1], a[1]); });
    var deep = {
      files: files.length, commits: hist.commits, people: hist.people, first: utcDate(hist.first),
      months: hist.months.slice(-24),
      week: 0, month: 0, old: 0, tests: tests, vendored: vendored, docker: docker, workflows: workflows, licence: licence,
      loc: loc.most().reduce(function (o, e) { o[e[0]] = e[1]; return o; }, {}),
      longest: longest.slice(0, 3).map(function (x) { return [x[1], x[0]]; }),
      kinds: kinds.obj(), kind_bytes: kindBytes.obj(),
      code: code, routes: routes.size, tables: tables.size,
      services: hosts.most(), other_hosts: otherHosts.size,
      readme: { words: count(/[\p{L}\p{N}_]+/gu, md), headings: count(/(?:^|(?<=\n))#{1,6}\s/g, md), pictures: count(/!\[[^\]]*\]\(/g, md) + count(/<img(?![\p{L}\p{N}_])/giu, md) },
      scripts: scripts,
      icon: icon ? icon.p : null,
      folders: Array.from(folders.entries()).map(function (e) {
        var F = e[1];
        return { name: e[0], files: F.files, bytes: F.bytes, loc: F.loc, tests: F.tests, week: 0, month: 0, old: 0, vendored: F.vendored,
          langs: F.langs.most(4), kinds: F.kinds.obj(), exts: F.exts.most(5) };
      }).sort(function (a, b) { return b.files - a.files; }),
      firstTs: hist.first,
      dates: {},
      lines: perFile
    };
    files.forEach(function (f) { deep.dates[f.p] = dates.has(f.p) ? dates.get(f.p) : (hist.complete ? hist.first : null); });
    deep.datesBefore = hist.datesBefore || null;   // signed out, when not every date was read: the unknown ones changed before this
    return { deep: deep, aframe: aframe, manifests: manifests, deps: Array.from(deps) };
  }

  /* week, month and old for the repo and each folder, as deep-data.py works them out, at `now` */
  function windows(deep, now) {
    if (!deep || !deep.dates) return deep;
    var NOW = now / 1000, per = new Map();
    deep.week = deep.month = deep.old = 0;
    deep.folders.forEach(function (F) { F.week = F.month = F.old = 0; per.set(F.name, F); });
    Object.keys(deep.dates).forEach(function (p) {
      var ts = deep.dates[p], F = per.get(p.indexOf('/') >= 0 ? p.slice(0, p.indexOf('/')) : '(root)');
      var age, old;
      if (ts == null) {          // a date not read (signed out): it changed before datesBefore
        if (deep.datesBefore == null) return;
        age = (NOW - deep.datesBefore) / DAY; if (age < 30) return;
        old = age > 365;
        if (old) { deep.old++; if (F) F.old++; }
        return;
      }
      age = (NOW - ts) / DAY;
      if (age <= 7) { deep.week++; if (F) F.week++; }
      if (age <= 30) { deep.month++; if (F) F.month++; }
      if (age > 365) { deep.old++; if (F) F.old++; }
    });
    return deep;
  }

  /* ---------- the project's entry, from the repo list, its card and what its files say ---------- */
  function stageOf(cat) {
    var st = CFG.stages || {};
    for (var k in st) if (hasOwn.call(st, k) && Array.isArray(st[k].categories) && st[k].categories.indexOf(cat) >= 0) return k;
    return null;                                     /* no category (or one in no stage): the caller says so */
  }
  function hostOf(url) {
    if (!url) return null;
    var u = String(url).toLowerCase();
    if (u.indexOf('vercel.app') >= 0) return 'vercel';
    if (u.indexOf('github.io') >= 0) return 'pages';
    if (u.indexOf('helloworld.ie') >= 0) return 'own';
    return null;
  }
  function daysBetween(fromIso, now) {
    var a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
    var d = new Date(now), b = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return Math.round((b - a) / 864e5);
  }

  /* stack: what the tree and the manifests say (kept in the cache); assemble: the entry, fresh
     from the repo list and card each time, so a changed card or push shows without a re-read */
  function stackOf(files, an, empty) {
    var ext = new Counter(), top = new Set(), s = { files: files.length, bytes: 0 };
    var has = { readme: false, tests: false, ci: false, dockerfile: false, env: false, vercel: false, tsconfig: false, swift: false, kotlin: false, monkeyc: false, php: false, rootPkg: false, python: false, code: 0 };
    files.forEach(function (f) {
      var p = f.p, b = baseOf(p), bl = b.toLowerCase(), vend = isVendored(p);
      s.bytes += f.size; ext.add(f.ext || '(none)');
      if (bl === '.ds_store') ext.add('.DS_Store');
      if (p.indexOf('/') >= 0) top.add(p.slice(0, p.indexOf('/')));
      else if (/^readme(\.[a-z0-9]+)?$/i.test(b)) has.readme = true;
      if (TESTFILE.test(p) && isLang(f.ext)) has.tests = true;
      if (p.indexOf('.github/workflows/') === 0) has.ci = true;
      if (b === '.env.example') has.env = true;
      if (vend) return;
      if (b === 'Dockerfile') has.dockerfile = true;
      if (b === 'vercel.json') has.vercel = true;
      if (f.ext === '.swift' || b === 'Package.swift') has.swift = true;
      if (f.ext === '.kt' || /\.gradle\.kts$/.test(b)) has.kotlin = true;
      if (f.ext === '.mc') has.monkeyc = true;
      if (f.ext === '.php') has.php = true;
      if (p === 'package.json') has.rootPkg = true;
      if (/^requirements.*\.txt$/i.test(b) || b === 'pyproject.toml' || b === 'setup.py') has.python = true;
      if (isLang(f.ext)) has.code++;
    });
    var fw = new Set();
    an.deps.forEach(function (d) { if (hasOwn.call(DEP_FW, d)) fw.add(DEP_FW[d]); if (d.indexOf('docker-from:') === 0) fw.add('docker'); if (d.indexOf('wp-header:') === 0) fw.add('wordpress'); });
    if (has.dockerfile) fw.add('docker');
    if (has.vercel) fw.add('vercel');
    if (has.swift) fw.add('swift');
    if (has.kotlin) fw.add('kotlin');
    if (has.monkeyc) fw.add('monkey-c');
    if (has.php) fw.add('php');
    s.ext = ext.obj(); s.top = Array.from(top).sort(cmp); s.has = has; s.fw = Array.from(fw).sort(cmp);
    s.deps = an.deps.slice().sort(cmp); s.manifests = an.manifests; s.aframe = an.aframe; s.empty = !!empty;
    return s;
  }

  function assemble(repo, rec, now) {
    var card = repo.card || {}, g = GH.info(repo), s = rec.stack, deep = rec.deep;
    var cat = g.category || null, status = g.status || '', kind = card.kind || '', lang = repo.language || '';
    var E = function (k) { return (s && s.ext[k]) || 0; };
    var fw = new Set(s ? s.fw : []), deps = s ? s.deps : [], dset = new Set(deps), top = s ? s.top : [];
    var L = rec.langs || {}, tot = 0, pct = {};
    Object.keys(L).forEach(function (k) { tot += L[k]; });
    Object.keys(L).forEach(function (k) { pct[k] = tot ? round1(100 * L[k] / tot) : 0; });
    var res = [];
    if (s) {
      var gl = (deep && deep.code && deep.code.gl) || 0;
      var devPct = (pct.Swift || 0) + (pct.Kotlin || 0) + (pct['Monkey C'] || 0);
      if (fw.has('wordpress')) res.push('wordpress');
      else if (fw.has('middleman')) res.push('ruby_docs');
      else if (['monkey-c', 'garmin-connectiq', 'swift', 'kotlin'].some(function (x) { return fw.has(x); }) && (['Monkey C', 'Swift', 'Kotlin', ''].indexOf(lang) >= 0 || devPct >= 25)) res.push('device');
      if (fw.has('three') || fw.has('aframe') || fw.has('babylon') || s.aframe || gl >= 20) res.push('3d');
      var front = Array.from(fw).some(function (x) { return FRONT.has(x); });
      if (front && res.indexOf('wordpress') < 0) res.push(lang === 'TypeScript' || fw.has('typescript') ? 'framework_ts' : 'framework');
      if (fw.has('express') || fw.has('fastify') || (s.has.rootPkg && !front && (lang === 'JavaScript' || lang === 'TypeScript'))) res.push('node');
      if (lang === 'Python' || s.has.python) res.push('python');
    }
    if (!res.length && s) res.push('plain');       /* not read: nobody about, rather than a guess */
    res = res.slice(0, 2);
    var nocode = !!(s && s.empty) || !s && !lang || (kind === 'docs' && (lang === '' || lang === 'Markdown')) || (!!s && !s.has.code && !lang);
    var ai = fw.has('openai') || fw.has('anthropic-sdk') || dset.has('openai') || dset.has('@anthropic-ai/sdk') || dset.has('ollama');
    var money = dset.has('stripe') || dset.has('@stripe/stripe-js') || dset.has('paypal') || fw.has('stripe');
    var css = E('.css') + E('.scss'), imgs = E('.jpg') + E('.png') + E('.webp'), vids = E('.mp4') + E('.webm') + E('.mov');
    var props = [];
    if (s) {
      if (s.has.tests) props.push('tests');
      if (E('.md') >= 4 || top.indexOf('docs') >= 0) props.push('docs');
      if (css >= 3 || fw.has('tailwind')) props.push('styles');
      if ((E('.sh') + E('.py') >= 2 && lang !== 'Python') || top.indexOf('scripts') >= 0) props.push('scripts');
      if (s.has.ci) props.push('ci');
      if (s.has.dockerfile || fw.has('docker')) props.push('docker');
      if (vids) props.push('media');
      if (imgs >= 10) props.push('pictures');
      if (E('.glb') + E('.gltf') + E('.fbx')) props.push('assets3d');
      if (E('.csv') + E('.sqlite') + E('.db') || fw.has('sqlite') || fw.has('postgres')) props.push('data');
    }
    var rubbish = {}; ['.pyc', '.zip', '.DS_Store'].forEach(function (k) { if (E(k)) rubbish[k] = E(k); });
    var problems = [];
    if (s && !s.has.readme) problems.push('no README');
    if (!repo.description) problems.push('no description');
    var url = hostOf(repo.homepage) ? repo.homepage : null;
    var created = String(repo.created_at || '').slice(0, 10);
    var out = {
      name: repo.name, title: card.name || repo.name, category: cat, stage: stageOf(cat) || 'build', stageGuess: !stageOf(cat),
      status: status, kind: kind, lang: lang, bytes: s ? s.bytes : (repo.size || 0) * 1024, files: s ? s.files : 0,
      age: created ? daysBetween(created, now) : 0, created: created, residents: res, nocode: nocode,
      live: status === 'live' && !!url, host: hostOf(url), guard: !!(s && s.has.env), ai: ai, money: money,
      demo: !!card.demo, props: props, rubbish: rubbish, problems: problems,
      counts: { images: imgs, videos: vids, css: css, md: E('.md') }, frameworks: Array.from(fw).sort(cmp).slice(0, 8),
      langs: Object.keys(pct).filter(function (k) { return pct[k] >= 1; }).map(function (k) { return [k, pct[k]]; }).sort(function (a, b) { return b[1] - a[1]; }),
      folders: top.filter(function (f) { return f !== 'hub'; }),
      deps: deps.length, depnames: deps.filter(function (d) { return d.indexOf('wp-header:') !== 0; }),
      pushed: daysBetween(String(repo.pushed_at || repo.created_at || '').slice(0, 10), now),
      deep: deep ? windows(JSON.parse(JSON.stringify(deep)), now) : null,
      read: Object.assign({}, rec.read || {})
    };
    return out;
  }

  /* ======================================================================================
     The cache: facts only, in the visitor's own browser
     ====================================================================================== */
  var DB_NAME = 'hw-city-facts', STORE = 'repos';
  function idbStore() {
    var dbp = null;
    function db() {
      if (dbp) return dbp;
      dbp = new Promise(function (resolve) {
        try {
          if (typeof indexedDB === 'undefined') return resolve(null);
          var rq = indexedDB.open(DB_NAME, 1);
          rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE, { keyPath: 'key' }); };
          rq.onsuccess = function () { resolve(rq.result); };
          rq.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
      return dbp;
    }
    function op(mode, fn) {
      return db().then(function (d) {
        if (!d) return null;
        return new Promise(function (resolve) {
          try {
            var tx = d.transaction(STORE, mode), st = tx.objectStore(STORE), rq = fn(st);
            tx.oncomplete = function () { resolve(rq ? rq.result : null); };
            tx.onerror = tx.onabort = function () { resolve(null); };
          } catch (e) { resolve(null); }
        });
      });
    }
    return {
      get: function (key) { return op('readonly', function (st) { return st.get(key); }); },
      put: function (rec) { return op('readwrite', function (st) { return st.put(rec); }); },
      all: function () { return op('readonly', function (st) { return st.getAll(); }); },
      del: function (key) { return op('readwrite', function (st) { return st.delete(key); }); },
      clear: function () { return op('readwrite', function (st) { return st.clear(); }); }
    };
  }
  var defaultStore = idbStore();
  function keyOf(name) { return String(ACCOUNT).toLowerCase() + '/' + String(name).toLowerCase(); }
  /* Signing out forgets every private project's facts on this device; so does any read while signed
     out (a sign-in kept in one tab ends when the tab closes, with no sign-out to hear). */
  function forgetPrivate(store) {
    return Promise.resolve(store.all()).then(function (list) { (list || []).forEach(function (r) { if (r && r.private) store.del(r.key); }); }).catch(function () {});
  }
  if (GH.on) GH.on('auth', function (st) {
    if (st && st.signedIn) return;
    forgetPrivate(defaultStore);
  });

  /* ======================================================================================
     Reading: requests, pacing and backing off
     ====================================================================================== */
  function Stop(reason) { this.name = 'Stop'; this.reason = reason; this.message = reason; }
  Stop.prototype = Object.create(Error.prototype);

  var GAP = 150;                 // at least this long between two API requests, from every reader
  var lastCall = 0;
  async function pace() {
    for (;;) {
      var wait = lastCall + GAP - Date.now();
      if (wait <= 0) { lastCall = Date.now(); return; }
      await sleep(wait);
    }
  }

  function Job(opts) {
    var me = this;
    this.opts = opts;
    this.now = typeof opts.now === 'number' ? opts.now : Date.now();
    this.signedIn = !!(GH.state.signedIn || GH.preview);
    this.login = GH.state.login || null;
    this.store = opts.store || defaultStore;
    this.req = { graphql: 0, rest: 0, raw: 0, total: 0 };
    this.limits = { graphql: { remaining: null, resetAt: null }, rest: { remaining: null, resetAt: null } };
    this.wait = null;
    this.started = Date.now();
    this.reqMs = [];
    this.repos = [];
    this.lastEmit = 0; this.emitTimer = 0;
    this.message = '';
    this.emit = function (event, msg, force) {
      if (msg) me.message = msg;
      if (typeof opts.onProgress !== 'function') return;
      var t = Date.now();
      if (!force && t - me.lastEmit < 80) {
        if (!me.emitTimer) me.emitTimer = setTimeout(function () { me.emitTimer = 0; me.emit('step', null, true); }, 90);
        return;
      }
      me.lastEmit = t;
      try { opts.onProgress(me.snapshot(event)); } catch (e) { console.error(e); }
    };
  }
  /* The progress snapshot: a fresh plain object every time (safe to keep). */
  Job.prototype.snapshot = function (event) {
    var me = this, done = 0, found = { files: 0, commits: 0, people: 0, loc: 0, routes: 0, tables: 0, services: 0 };
    var left = 0;
    this.repos.forEach(function (rp) {
      if (/^(done|unchanged|partial|failed|skipped)$/.test(rp.state)) done++;
      else left += me.estimateLeft(rp);
      Object.keys(found).forEach(function (k) { found[k] += rp.found[k] || 0; });
    });
    var avg = this.reqMs.length ? this.reqMs.reduce(function (a, b) { return a + b; }, 0) / this.reqMs.length : null;
    var par = Math.max(1, Math.min(2, this.opts.parallel || (this.signedIn ? 2 : 1)));
    return {
      event: event, message: this.message,
      done: done, total: this.repos.length,
      signedIn: this.signedIn, force: !!this.opts.force,
      startedAt: new Date(this.started).toISOString(), elapsedMs: Date.now() - this.started,
      etaMs: avg == null ? null : Math.round(left * avg / par),
      requestsLeft: left,
      requests: Object.assign({}, this.req),
      limits: JSON.parse(JSON.stringify(this.limits)),
      wait: this.wait ? Object.assign({}, this.wait, { seconds: Math.max(0, Math.round((this.wait.until - Date.now()) / 1000)) }) : null,
      reading: this.repos.filter(function (r) { return r.state === 'reading' || r.state === 'checking'; }).map(function (r) { return r.name; }),
      found: found,
      repos: JSON.parse(JSON.stringify(this.repos.map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { if (k.charAt(0) !== '_') o[k] = r[k]; }); return o; })))
    };
  };
  /* Requests still to make for one repo: exact once its file list is in, a guess from its size before. */
  Job.prototype.estimateLeft = function (rp) {
    if (/^(done|unchanged|partial|failed|skipped)$/.test(rp.state)) return 0;
    var s = rp.steps, n = 0;
    if (!s.list.total) {
      var kb = rp._est || 100, files = Math.max(5, Math.round(kb / 25));
      return 2 + Math.ceil(files / 60) + Math.ceil(files / 120) + 1;
    }
    if (s.history.total) n += Math.max(0, Math.ceil((s.history.total - s.history.done) / 100));
    if (this.signedIn) n += Math.ceil((s.dates.total - s.dates.done) / 60);
    else n += Math.max(0, (rp._datesCommits || 0) - (rp._datesDone || 0));
    if (this.signedIn) n += Math.ceil((s.texts.bytesTotal - s.texts.bytes) / 1.2e6) + Math.ceil((s.texts.total - s.texts.done) / 100) * 0.3;
    return Math.round(n);
  };

  function noteRate(job, kind, res) {
    var h = res && res.headers; if (!h || !h.get) return;
    var rem = h.get('x-ratelimit-remaining'), reset = h.get('x-ratelimit-reset');
    if (rem != null && rem !== '') job.limits[kind].remaining = +rem;
    if (reset) job.limits[kind].resetAt = new Date(+reset * 1000).toISOString();
  }
  function counted(job, rp, kind, ms) {
    job.req[kind]++; job.req.total++;
    if (rp) { rp.requests[kind]++; rp.requests.total++; }
    if (kind !== 'raw' && ms != null) { job.reqMs.push(ms + GAP); if (job.reqMs.length > 40) job.reqMs.shift(); }
  }
  async function waitFor(job, rp, reason, ms, message) {
    var until = Date.now() + ms;
    job.wait = { reason: reason, until: until, repo: rp ? rp.name : null, message: message };
    if (rp) rp.notes.push(message);
    job.emit('wait', message, true);
    while (Date.now() < until) { if (job.opts.signal && job.opts.signal.aborted) throw new Stop('stopped'); await sleep(Math.min(1000, until - Date.now())); job.emit('wait'); }
    job.wait = null;
    job.emit('resume', 'Carrying on', true);
  }
  function aborted(job) { if (job.opts.signal && job.opts.signal.aborted) throw new Stop('stopped'); }
  function retriable(e) { return /GraphQL 50[234]|timeout|timed out|Something went wrong|Failed to fetch|fetch failed|NetworkError|ECONN|socket/i.test(String(e && e.message)); }

  /* One REST request through HWGH.api. Signed out it keeps `reserve` requests for the rest of the hub. */
  async function rest(job, rp, path, accept) {
    for (var attempt = 0; ; attempt++) {
      aborted(job);
      if (!job.signedIn) {
        var rem = job.limits.rest.remaining;
        if (rem != null && rem - 1 < job.reserve) throw new Stop('budget');
      }
      await pace();
      var t0 = Date.now(), res;
      try { res = await GH.api(path, accept ? { headers: { Accept: accept } } : undefined); }
      catch (e) {
        if (e && e.name === 'RateLimit') {
          counted(job, rp, 'rest', Date.now() - t0); job.limits.rest.remaining = 0;
          if (e.reset) job.limits.rest.resetAt = new Date(e.reset).toISOString();
          if (!job.signedIn) throw new Stop('limit');
          await waitFor(job, rp, 'primary', Math.max(5000, (e.reset || Date.now() + 60000) - Date.now() + 2000), 'GitHub\'s hourly limit is used up: waiting until ' + new Date(e.reset || Date.now() + 60000).toLocaleTimeString() + ', then carrying on');
          continue;
        }
        if (attempt < 4 && retriable(e)) { await waitFor(job, rp, 'retry', 2000 * Math.pow(2, attempt), 'The connection to GitHub dropped: trying again'); continue; }
        throw e;
      }
      counted(job, rp, 'rest', Date.now() - t0); noteRate(job, 'rest', res);
      if (res.status === 403 || res.status === 429) {
        var ra = +res.headers.get('retry-after') || 0;
        var body = ''; try { body = await res.clone().text(); } catch (x) { /* nothing */ }
        if (ra || /rate limit/i.test(body)) {
          if (!job.signedIn && res.headers.get('x-ratelimit-remaining') === '0') throw new Stop('limit');
          if (attempt < 8) { await waitFor(job, rp, 'secondary', (ra || 60 * (attempt + 1)) * 1000, 'GitHub asked us to slow down: waiting ' + (ra || 60 * (attempt + 1)) + ' seconds, then carrying on'); continue; }
        }
      }
      if (res.status >= 500 && attempt < 4) { await waitFor(job, rp, 'retry', 3000 * Math.pow(2, attempt), 'GitHub answered ' + res.status + ': trying again'); continue; }
      return res;
    }
  }
  async function restJson(job, rp, path) {
    var res = await rest(job, rp, path);
    if (!res.ok) { var e = new Error('GitHub answered ' + res.status + ' for ' + path.split('?')[0]); e.status = res.status; throw e; }
    return { json: await res.json(), res: res };
  }

  /* One GraphQL query through HWGH.graphql (read-only). A timeout or 502 is thrown as `split`
     so batch callers can halve the batch; 403 and 429 wait and try again. */
  function Split(e) { this.name = 'Split'; this.message = String(e && e.message); }
  Split.prototype = Object.create(Error.prototype);
  async function gql(job, rp, query, vars, splittable) {
    for (var attempt = 0; ; attempt++) {
      aborted(job);
      await pace();
      var t0 = Date.now(), d;
      try { d = await GH.graphql(query, vars); }
      catch (e) {
        counted(job, rp, 'graphql', Date.now() - t0);
        if (e && e.name === 'RateLimit') {
          await waitFor(job, rp, 'primary', Math.max(5000, (e.reset || Date.now() + 60000) - Date.now() + 2000), 'GitHub\'s hourly limit is used up: waiting until ' + new Date(e.reset || Date.now() + 60000).toLocaleTimeString());
          continue;
        }
        var msg = String(e && e.message), st = +((/GraphQL (\d+)/.exec(msg) || [])[1] || 0);
        if (st === 403 || st === 429 || /rate limit|RATE_LIMITED|abuse/i.test(msg)) {
          if (attempt < 8) { var w = 60 * (attempt + 1); await waitFor(job, rp, 'secondary', w * 1000, 'GitHub asked us to slow down: waiting ' + w + ' seconds, then carrying on'); continue; }
        }
        if (retriable(e)) {
          if (splittable) throw new Split(e);
          if (attempt < 4) { await waitFor(job, rp, 'retry', 3000 * Math.pow(2, attempt), 'GitHub took too long to answer: trying again'); continue; }
        }
        throw e;
      }
      counted(job, rp, 'graphql', Date.now() - t0);
      if (d && d.rateLimit) { job.limits.graphql.remaining = d.rateLimit.remaining; job.limits.graphql.resetAt = d.rateLimit.resetAt; }
      return d || {};
    }
  }

  /* Runs items through fn(batch) in batches, halving a batch GitHub could not answer in time.
     fn returns the items it could not get, which are tried again alone, then given up. */
  async function batches(items, size, fn) {
    var queue = [], given = [];
    for (var i = 0; i < items.length; i += size) queue.push({ items: items.slice(i, i + size), tries: 0 });
    while (queue.length) {
      var b = queue.shift();
      try {
        var missed = await fn(b.items) || [];
        if (missed.length) {
          if (b.items.length > 1) missed.forEach(function (it) { queue.push({ items: [it], tries: 0 }); });
          else if (b.tries < 2) queue.push({ items: b.items, tries: b.tries + 1 });
          else given = given.concat(b.items);
        }
      } catch (e) {
        if (!(e instanceof Split)) throw e;
        if (b.items.length > 1) { var h = Math.ceil(b.items.length / 2); queue.unshift({ items: b.items.slice(h), tries: 0 }); queue.unshift({ items: b.items.slice(0, h), tries: 0 }); }
        else if (b.tries < 3) { await sleep(4000 * (b.tries + 1)); queue.unshift({ items: b.items, tries: b.tries + 1 }); }
        else given = given.concat(b.items);
      }
    }
    return given;
  }

  /* ======================================================================================
     One repo, signed in: GraphQL for the history, the dates and the text; REST for the tree
     ====================================================================================== */
  var HIST_NODES = 'pageInfo { hasNextPage endCursor } nodes { committedDate author { name } }';
  function treeItems(t) {
    return (Array.isArray(t.tree) ? t.tree : []).filter(function (i) { return i.type === 'blob'; })
      .map(function (i) { var p = String(i.path); return { p: p, sha: i.sha, size: typeof i.size === 'number' ? i.size : 0, ext: extOf(p) }; });
  }
  /* The whole file list at a tree; a list GitHub cut short is walked folder by folder instead. */
  async function readTree(job, rp, treeSha) {
    var r = await restJson(job, rp, '/repos/' + ACCOUNT + '/' + enc(rp.name) + '/git/trees/' + treeSha + '?recursive=1');
    if (!r.json.truncated) return treeItems(r.json);
    rp.notes.push('GitHub cut the file list short, so it was read folder by folder');
    var out = [];
    async function walk(sha, prefix) {
      var j = (await restJson(job, rp, '/repos/' + ACCOUNT + '/' + enc(rp.name) + '/git/trees/' + sha)).json;
      for (var i = 0; i < (j.tree || []).length; i++) {
        var e = j.tree[i], p = prefix + e.path;
        rp.now = p; job.emit('step');
        if (e.type === 'blob') out.push({ p: p, sha: e.sha, size: e.size || 0, ext: extOf(p) });
        else if (e.type === 'tree') await walk(e.sha, p + '/');
      }
    }
    await walk(treeSha, '');
    return out;
  }

  function setStep(job, rp, step, msg) { rp.step = step; rp.stepLabel = msg; job.emit('step', rp.name + ': ' + msg, true); }

  async function readSignedIn(job, rp, repo, cached) {
    var o = ACCOUNT, n = repo.name, pin = job.opts.at && job.opts.at[n];
    var SEL = 'oid committedDate tree { oid } history(first: 100) { totalCount ' + HIST_NODES + ' }';
    var q = 'query($o: String!, $n: String!' + (pin ? ', $h: GitObjectID!' : '') + ') { rateLimit { cost remaining resetAt } repository(owner: $o, name: $n) { isEmpty pushedAt ' +
      'languages(first: 100) { edges { size node { name } } } ' +
      (pin ? 'object(oid: $h) { ... on Commit { ' + SEL + ' } }' : 'defaultBranchRef { name target { ... on Commit { ' + SEL + ' } } }') + ' } }';
    setStep(job, rp, 'list', 'checking what changed');
    rp.state = 'checking';
    var d = await gql(job, rp, q, pin ? { o: o, n: n, h: pin } : { o: o, n: n });
    var R = d.repository;
    if (!R) throw new Error('GitHub did not let this sign-in read it (the hub\'s GitHub App may not be installed on it)');
    var langs = {}; ((R.languages && R.languages.edges) || []).forEach(function (e) { langs[e.node.name] = e.size; });
    var C = pin ? R.object : (R.defaultBranchRef && R.defaultBranchRef.target);
    if (R.isEmpty || !C) return { empty: true, langs: langs };
    if (cached && cached.head === C.oid && !job.opts.force) return { unchanged: true, head: C.oid, headDate: C.committedDate, langs: langs };
    rp.state = 'reading';

    /* the history, every page */
    var H = C.history, total = H.totalCount, nodes = H.nodes.slice();
    rp.steps.history = { done: nodes.length, total: total }; rp.found.commits = nodes.length;
    setStep(job, rp, 'history', 'history: ' + nodes.length + ' of ' + total + ' commits');
    var page = H.pageInfo;
    while (page.hasNextPage) {
      var hq = 'query($o: String!, $n: String!, $h: GitObjectID!, $c: String) { rateLimit { cost remaining resetAt } repository(owner: $o, name: $n) { object(oid: $h) { ... on Commit { history(first: 100, after: $c) { ' + HIST_NODES + ' } } } } }';
      var hd = await gql(job, rp, hq, { o: o, n: n, h: C.oid, c: page.endCursor });
      var hh = hd.repository && hd.repository.object && hd.repository.object.history;
      if (!hh) throw new Error('GitHub stopped answering for its history');
      nodes = nodes.concat(hh.nodes); page = hh.pageInfo;
      rp.steps.history.done = nodes.length; rp.found.commits = nodes.length;
      setStep(job, rp, 'history', 'history: ' + nodes.length + ' of ' + total + ' commits');
    }
    var hist = histOf(job, nodes);
    rp.found.people = hist.people;

    /* the file list */
    setStep(job, rp, 'list', 'file list');
    var files = await readTree(job, rp, C.tree.oid);
    listFound(rp, files);
    setStep(job, rp, 'list', files.length + ' files in ' + rp.found.folders + ' folders');

    /* each file's last change: the newest commit that touched it, as git log says */
    var dates = new Map(), paths = files.map(function (f) { return f.p; });
    rp.steps.dates = { done: 0, total: paths.length };
    setStep(job, rp, 'dates', 'file dates: 0 of ' + paths.length);
    var given = await batches(paths, 60, async function (batch) {
      var vars = { o: o, n: n, h: C.oid }, defs = ['$o: String!', '$n: String!', '$h: GitObjectID!'], sel = [];
      batch.forEach(function (p, i) { vars['p' + i] = p; defs.push('$p' + i + ': String!'); sel.push('f' + i + ': history(first: 1, path: $p' + i + ') { nodes { committedDate } }'); });
      rp.now = folderOf(batch[0]); job.emit('step');
      var dd = await gql(job, rp, 'query(' + defs.join(', ') + ') { rateLimit { cost remaining resetAt } repository(owner: $o, name: $n) { object(oid: $h) { ... on Commit { ' + sel.join(' ') + ' } } } }', vars, true);
      var obj = dd.repository && dd.repository.object, missed = [];
      batch.forEach(function (p, i) {
        var h = obj && obj['f' + i];
        if (!h) { missed.push(p); return; }
        if (h.nodes && h.nodes[0]) dates.set(p, Math.floor(Date.parse(h.nodes[0].committedDate) / 1000));
        rp.steps.dates.done++;
      });
      setStep(job, rp, 'dates', 'file dates: ' + rp.steps.dates.done + ' of ' + paths.length);
      return missed;
    });
    if (given.length) rp.notes.push(given.length + ' file dates could not be read; they count from the first commit');

    /* the file text, in batches: counted, then let go */
    var texts = new Map(), want = textsWanted(files);
    rp.steps.texts = { done: 0, total: want.length, bytes: 0, bytesTotal: want.reduce(function (a, f) { return a + f.size; }, 0) };
    setStep(job, rp, 'texts', 'file texts: 0 of ' + want.length);
    var groups = [], cur = [], bytes = 0;
    want.forEach(function (f) {
      if (cur.length && (bytes + f.size > 1.2e6 || cur.length >= 100)) { groups.push(cur); cur = []; bytes = 0; }
      cur.push(f); bytes += f.size;
    });
    if (cur.length) groups.push(cur);
    var rawNeeded = [];
    for (var g = 0; g < groups.length; g++) {
      var missedT = await batches(groups[g], groups[g].length, async function (batch) {
        var vars = { o: o, n: n }, defs = ['$o: String!', '$n: String!'], sel = [];
        batch.forEach(function (f, i) { vars['s' + i] = f.sha; defs.push('$s' + i + ': GitObjectID!'); sel.push('b' + i + ': object(oid: $s' + i + ') { ... on Blob { text isBinary isTruncated } }'); });
        rp.now = batch.length === 1 ? batch[0].p : folderOf(batch[0].p); job.emit('step');
        var bd = await gql(job, rp, 'query(' + defs.join(', ') + ') { rateLimit { cost remaining resetAt } repository(owner: $o, name: $n) { ' + sel.join(' ') + ' } }', vars, true);
        var R2 = bd.repository, missed = [];
        batch.forEach(function (f, i) {
          var b = R2 && R2['b' + i];
          if (!b) { missed.push(f); return; }
          if (typeof b.text === 'string' && !b.isTruncated) texts.set(f.sha, b.text);
          else rawNeeded.push(f);          // too big for GraphQL, or GitHub calls it binary: read it whole to apply the same test
          rp.steps.texts.done++; rp.steps.texts.bytes += f.size;
        });
        setStep(job, rp, 'texts', 'file texts: ' + rp.steps.texts.done + ' of ' + want.length);
        return missed;
      });
      missedT.forEach(function (f) { rawNeeded.push(f); });
      await tick();
    }
    for (var k = 0; k < rawNeeded.length; k++) {
      var f = rawNeeded[k];
      rp.now = f.p; job.emit('step');
      var res = await rest(job, rp, '/repos/' + ACCOUNT + '/' + enc(n) + '/git/blobs/' + f.sha, 'application/vnd.github.raw');
      if (res.ok) texts.set(f.sha, decode(new Uint8Array(await res.arrayBuffer())));
      else rp.notes.push('one file could not be read: ' + f.p);
    }
    return { files: files, texts: texts, dates: dates, hist: hist, head: C.oid, headDate: C.committedDate, langs: langs };
  }

  function decode(bytes) {
    var head = bytes.subarray(0, 4000);
    for (var i = 0; i < head.length; i++) if (head[i] === 0) return '\u0000';     // deep-data.py leaves it out
    return new TextDecoder('utf-8').decode(bytes);
  }
  function folderOf(p) { return p.indexOf('/') >= 0 ? p.slice(0, p.lastIndexOf('/')) + '/' : '(root)'; }
  function textsWanted(files) {
    var seen = new Set(), out = [];
    files.forEach(function (f) {
      f.want = wantFile(f) && f.size <= BIG;
      var need = f.want || (!isVendored(f.p) && manifestKind(f.p) && !SECRETISH.test(f.p) && f.size <= BIG);
      if (need && !seen.has(f.sha)) { seen.add(f.sha); out.push(f); }
    });
    return out;
  }
  function listFound(rp, files) {
    var tops = new Set();
    files.forEach(function (f) { tops.add(f.p.indexOf('/') >= 0 ? f.p.slice(0, f.p.indexOf('/')) : '(root)'); });
    rp.steps.list = { done: files.length, total: files.length };
    rp.found.files = files.length; rp.found.folders = tops.size;
  }
  /* commits, people, first and months from the history, as deep-data.py counts them */
  function histOf(job, nodes) {
    var people = new Set(), first = job.now / 1000, months = new Counter();
    nodes.forEach(function (c) {
      var ts = Math.floor(Date.parse(c.committedDate) / 1000);
      people.add(String((c.author && c.author.name) || '').trim().toLowerCase());
      if (ts < first) first = ts;
      months.add(utcMonth(ts));
    });
    var ms = Array.from(months.m.entries()).sort(function (a, b) { return cmp(a[0], b[0]); });
    return { commits: nodes.length, people: people.size, first: first, months: ms, complete: true };
  }

  /* ======================================================================================
     One repo, signed out: public only, REST within the hourly limit, text from raw
     ====================================================================================== */
  async function readSignedOut(job, rp, repo, cached, pass) {
    var n = repo.name, base = '/repos/' + ACCOUNT + '/' + enc(n);
    var st = rp._so || (rp._so = { list: [], pages: 0, more: true, head: null, files: null, texts: null, dates: new Map(), walked: 0 });
    if (pass === 1) {
      setStep(job, rp, 'history', 'history: first page');
      rp.state = 'checking';
      var r1 = await rest(job, rp, base + '/commits?sha=' + enc(repo.default_branch) + '&per_page=100');
      if (r1.status === 409) return { empty: true, langs: repo.languages || {} };
      if (!r1.ok) throw new Error('GitHub answered ' + r1.status);
      var page = await r1.json();
      st.list = page; st.pages = 1; st.more = /rel="next"/.test(r1.headers.get('link') || '');
      var last = /[?&]page=(\d+)>;\s*rel="last"/.exec(r1.headers.get('link') || '');
      st.head = page[0] && page[0].sha;
      if (!st.head) return { empty: true, langs: repo.languages || {} };
      if (cached && cached.head === st.head && !job.opts.force) return { unchanged: true, head: st.head, headDate: page[0].commit.committer.date, langs: repo.languages || {} };
      rp.state = 'reading';
      rp.steps.history = { done: page.length, total: last ? +last[1] * 100 : page.length };
      rp.found.commits = page.length;
      setStep(job, rp, 'list', 'file list');
      var t = await restJson(job, rp, base + '/git/trees/' + st.head + '?recursive=1');
      st.files = treeItems(t.json);
      if (t.json.truncated) rp.notes.push('GitHub cut the file list short; only the files it gave are counted');
      listFound(rp, st.files);
      /* the text, from raw.githubusercontent.com: not counted against the hourly limit */
      var want = textsWanted(st.files);
      st.texts = new Map();
      rp.steps.texts = { done: 0, total: want.length, bytes: 0, bytesTotal: want.reduce(function (a, f) { return a + f.size; }, 0) };
      setStep(job, rp, 'texts', 'file texts: 0 of ' + want.length);
      var i = 0;
      async function worker() {
        while (i < want.length) {
          var f = want[i++];
          rp.now = f.p;
          aborted(job);
          var url = RAW + '/' + ACCOUNT + '/' + enc(n) + '/' + st.head + '/' + f.p.split('/').map(encodeURIComponent).join('/');
          for (var a = 0; a < 3; a++) {
            try {
              var res = await fetch(url);
              counted(job, rp, 'raw');
              if (res.ok) { st.texts.set(f.sha, decode(new Uint8Array(await res.arrayBuffer()))); break; }
              if (res.status === 404) { rp.notes.push('one file could not be read: ' + f.p); break; }
            } catch (e) { if (a === 2) rp.notes.push('one file could not be read: ' + f.p); }
            await sleep(1000 * (a + 1));
          }
          rp.steps.texts.done++; rp.steps.texts.bytes += f.size;
          job.emit('step', rp.name + ': file texts: ' + rp.steps.texts.done + ' of ' + want.length);
        }
      }
      await Promise.all([worker(), worker(), worker(), worker()]);
      return { pending: true };
    }
    /* pass 2: the rest of the history, then each commit's changed files, newest first, as the limit allows */
    var stopped = null;
    try {
      while (st.more) {
        setStep(job, rp, 'history', 'history: page ' + (st.pages + 1));
        var rr = await rest(job, rp, base + '/commits?sha=' + enc(repo.default_branch) + '&per_page=100&page=' + (st.pages + 1));
        if (!rr.ok) break;
        var pg = await rr.json(); st.list = st.list.concat(pg); st.pages++;
        st.more = /rel="next"/.test(rr.headers.get('link') || '') && pg.length > 0;
        rp.steps.history.done = st.list.length; rp.found.commits = st.list.length;
      }
    } catch (e) { if (!(e instanceof Stop)) throw e; stopped = e.reason; }
    if (!st.more) rp.steps.history.total = st.list.length;
    var nodes = st.list.map(function (c) { return { committedDate: c.commit.committer.date, author: { name: c.commit.author && c.commit.author.name } }; });
    var hist = histOf(job, nodes); hist.complete = !st.more;
    rp.found.people = hist.people;
    var left = new Set(st.files.map(function (f) { return f.p; }));
    var commits = st.list.filter(function (c) { return !(c.parents && c.parents.length > 1); });   // git log --name-only lists nothing for a merge
    rp._datesCommits = commits.length;
    rp.steps.dates = { done: 0, total: st.files.length };
    var oldest = null;
    if (!stopped) {
      try {
        for (var k = st.walked; k < commits.length && left.size; k++) {
          var c = commits[k], ts = Math.floor(Date.parse(c.commit.committer.date) / 1000);
          setStep(job, rp, 'dates', 'file dates: ' + (st.files.length - left.size) + ' of ' + st.files.length + ' (commit ' + (k + 1) + ' of ' + commits.length + ')');
          var pageN = 1, more = true;
          while (more) {
            var cr = await rest(job, rp, base + '/commits/' + c.sha + (pageN > 1 ? '?page=' + pageN : ''));
            if (!cr.ok) break;
            var cj = await cr.json();
            (cj.files || []).forEach(function (fl) { if (fl && fl.filename && !st.dates.has(fl.filename)) { st.dates.set(fl.filename, ts); left.delete(fl.filename); } });
            more = /rel="next"/.test(cr.headers.get('link') || ''); pageN++;
          }
          st.walked = k + 1; oldest = ts; rp._datesDone = st.walked;
          rp.steps.dates.done = st.files.length - left.size;
        }
      } catch (e) { if (!(e instanceof Stop)) throw e; stopped = e.reason; }
    }
    rp.steps.dates.done = st.files.length - left.size;
    var datesComplete = hist.complete && (st.walked >= commits.length || !left.size);
    if (!datesComplete) {
      hist.complete = false;
      var bound = st.walked ? Math.floor(Date.parse(commits[st.walked - 1].commit.committer.date) / 1000) : Math.floor(Date.parse(st.list[0].commit.committer.date) / 1000) + 1;
      hist.datesBefore = oldest || bound;
    }
    var why = stopped === 'limit' ? 'GitHub\'s limit of 60 requests an hour for visitors who are not signed in ran out'
      : stopped === 'budget' ? 'the rest of GitHub\'s 60 requests an hour is kept for the rest of the hub' : null;
    if (st.more) rp.notes.push('history: ' + st.list.length + ' commits read, not all of them' + (why ? ': ' + why : ''));
    if (left.size && !datesComplete) rp.notes.push('file dates: ' + (st.files.length - left.size) + ' of ' + st.files.length + ' read; the other ' + left.size + ' changed before ' + utcDate(hist.datesBefore) + (why ? ' (' + why + ')' : ''));
    return { files: st.files, texts: st.texts, dates: st.dates, hist: hist, head: st.head, headDate: st.list[0].commit.committer.date, langs: repo.languages || {}, partial: !datesComplete || st.more };
  }

  /* ======================================================================================
     The City: which repos, in which order, read one or two at a time
     ====================================================================================== */
  function cityRepos(names) {
    var list = GH.state.repos || [];
    if (names && names.length) {
      return names.map(function (nm) { return GH.findRepo(nm, { ci: true }); }).filter(Boolean);
    }
    return list.filter(function (r) { return !r.fork && r.card && GH.info(r).category; });
  }
  function whenRepos() {
    if (GH.state.detailsReady && !GH.state.loading && (GH.state.repos || []).length) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false; GH.on('details', function () { if (!done) { done = true; resolve(); } });
      if (!GH.state.loading && !GH.state.loadedAt) GH.loadRepos();
    });
  }
  function blankProgress(r) {
    return {
      name: r.name, title: (r.card && r.card.name) || r.name, private: !!r.private,
      state: 'queued', step: null, stepLabel: 'waiting',
      steps: { list: { done: 0, total: 0 }, history: { done: 0, total: 0 }, dates: { done: 0, total: 0 }, texts: { done: 0, total: 0, bytes: 0, bytesTotal: 0 }, analysis: { done: 0, total: 0 } },
      now: null,
      found: { files: 0, folders: 0, commits: 0, people: 0, loc: 0, routes: 0, tables: 0, services: 0, todo: 0 },
      requests: { graphql: 0, rest: 0, raw: 0, total: 0 },
      ms: 0, startedAt: null,
      unchanged: null, level: null, notes: [], error: null,
      _est: r.size || 100
    };
  }

  async function finish(job, rp, repo, got) {
    setStep(job, rp, 'analysis', 'counting what the files say');
    rp.steps.analysis = { done: 0, total: got.files.length };
    var an = await analyse(got.files, got.texts, got.dates, got.hist, function (f, i) {
      rp.steps.analysis.done = i + 1; rp.now = f.p;
      if (i % 150 === 149) { job.emit('step'); return true; }
      return false;
    });
    rp.steps.analysis.done = got.files.length;
    var deep = an.deep;
    rp.found.loc = Object.keys(deep.loc).reduce(function (a, l) { return a + deep.loc[l]; }, 0);
    rp.found.routes = deep.routes; rp.found.tables = deep.tables; rp.found.services = deep.services.length; rp.found.todo = deep.code.todo || 0;
    var rec = {
      key: keyOf(repo.name), v: FACTS_VERSION, name: repo.name, private: !!repo.private, login: job.signedIn ? job.login : null,
      head: got.head, headDate: got.headDate, pushed_at: repo.pushed_at, readAt: new Date(job.now).toISOString(),
      langs: got.langs, stack: stackOf(got.files, an, false), deep: deep,
      read: { level: got.partial ? 'partial' : 'full', cached: false, head: got.head, headDate: got.headDate, readAt: new Date(job.now).toISOString(), requests: Object.assign({}, rp.requests), ms: 0, notes: rp.notes.slice() }
    };
    return rec;
  }

  async function readOne(job, rp, repo, pass) {
    var t0 = Date.now(); if (!rp.startedAt) rp.startedAt = new Date().toISOString();
    var pinned = !!(job.opts.at && job.opts.at[repo.name]);
    var cached = null;
    if (!job.opts.force && !pinned) {
      cached = await job.store.get(keyOf(repo.name));
      if (cached && (cached.v !== FACTS_VERSION || (cached.private && cached.login !== job.login) || (job.signedIn ? false : cached.private))) cached = null;
    }
    try {
      if (cached && pass !== 2 && cached.pushed_at === repo.pushed_at) return unchanged(job, rp, repo, cached, t0);
      var got = job.signedIn ? await readSignedIn(job, rp, repo, cached) : await readSignedOut(job, rp, repo, cached, pass);
      if (got.pending) return null;
      if (got.unchanged) { cached.pushed_at = repo.pushed_at; cached.langs = got.langs || cached.langs; if (!pinned) await job.store.put(cached); return unchanged(job, rp, repo, cached, t0); }
      if (got.empty) {
        var recE = { key: keyOf(repo.name), v: FACTS_VERSION, name: repo.name, private: !!repo.private, langs: got.langs || {}, stack: stackOf([], { deps: [], manifests: [], aframe: 0 }, true), deep: null,
          read: { level: 'full', cached: false, head: null, headDate: null, readAt: new Date(job.now).toISOString(), notes: ['it has no commits yet'] } };
        rp.state = 'done'; rp.level = 'full'; rp.notes.push('it has no commits yet'); rp.ms += Date.now() - t0;
        job.emit('repo', repo.name + ': empty', true);
        return assemble(repo, recE, job.now);
      }
      var rec = await finish(job, rp, repo, got);
      rp.ms += Date.now() - t0; rec.read.ms = rp.ms; rec.read.requests = Object.assign({}, rp.requests); rec.read.notes = rp.notes.slice();
      if (rec.read.level === 'full' && !pinned) await job.store.put(rec);
      rp.state = rec.read.level === 'full' ? 'done' : 'partial'; rp.level = rec.read.level; rp.step = null; rp.now = null;
      rp.stepLabel = rp.state === 'done' ? 'read' : 'read in part';
      job.emit('repo', repo.name + ': ' + rp.stepLabel, true);
      return assemble(repo, rec, job.now);
    } catch (e) {
      rp.ms += Date.now() - t0;
      if (e instanceof Stop && e.reason === 'stopped') throw e;
      rp.state = e instanceof Stop ? 'skipped' : 'failed'; rp.step = null; rp.now = null;
      rp.error = e instanceof Stop
        ? (e.reason === 'limit' ? 'GitHub\'s limit of 60 requests an hour for visitors who are not signed in ran out' : 'not read: the rest of the 60 requests an hour is kept for the rest of the hub')
        : String(e && e.message || e);
      rp.notes.push(rp.error);
      job.emit('repo', repo.name + ': ' + rp.error, true);
      return listOnly(job, rp, repo);
    }
  }
  function unchanged(job, rp, repo, rec, t0) {
    rp.state = 'unchanged'; rp.level = rec.read.level; rp.step = null; rp.now = null;
    rp.unchanged = { since: rec.headDate || null, readAt: rec.readAt || null };
    rp.stepLabel = 'unchanged since ' + String(rec.headDate || '').slice(0, 10) + ', read ' + String(rec.readAt || '').slice(0, 10);
    var d = rec.deep;
    if (d) {
      rp.found.files = d.files; rp.found.folders = d.folders.length; rp.found.commits = d.commits; rp.found.people = d.people;
      rp.found.loc = Object.keys(d.loc).reduce(function (a, l) { return a + d.loc[l]; }, 0); rp.found.routes = d.routes; rp.found.tables = d.tables;
      rp.found.services = d.services.length; rp.found.todo = (d.code && d.code.todo) || 0;
    }
    rp.ms += Date.now() - t0;
    job.emit('repo', repo.name + ': ' + rp.stepLabel, true);
    var out = assemble(repo, rec, job.now);
    out.read.cached = true;
    return out;
  }
  /* What the repo list, card and languages already say, when its files could not be read. */
  function listOnly(job, rp, repo) {
    var out = assemble(repo, { langs: repo.languages || {}, stack: null, deep: null }, job.now);
    out.read = { level: 'list', cached: false, head: null, notes: rp.notes.slice(), requests: Object.assign({}, rp.requests), ms: rp.ms };
    return out;
  }

  /* cacheOnly: no requests at all. A repo with a usable full read in this browser comes back from
     it (no check for a newer head); any other repo comes back with what the list and card say. */
  async function fromCache(opts) {
    if (GH.state.loading) await whenRepos();          // waits for a load already running; starts none
    var job = new Job(Object.assign({}, opts, { onProgress: null }));
    var repos = cityRepos(opts.names);
    if (!job.signedIn) { repos = repos.filter(function (r) { return !r.private; }); await forgetPrivate(job.store); }
    var complete = true, out = [];
    for (var k = 0; k < repos.length; k++) {
      var repo = repos[k], rp = blankProgress(repo), rec = null;
      try { rec = await job.store.get(keyOf(repo.name)); } catch (e) { rec = null; }
      if (rec && (rec.v !== FACTS_VERSION || (rec.private && (!job.signedIn || rec.login !== job.login)) || !rec.read || rec.read.level !== 'full')) rec = null;
      if (rec) { var e1 = assemble(repo, rec, job.now); e1.read.cached = true; out.push(e1); }
      else { complete = false; rp.notes.push('not read on this device yet'); out.push(listOnly(job, rp, repo)); }
    }
    out.sort(function (a, b) {
      var ia = ORDER.indexOf(a.category), ib = ORDER.indexOf(b.category);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || b.bytes - a.bytes;
    });
    return { built: new Date(job.now).toISOString().slice(0, 10), signedIn: job.signedIn, complete: complete && repos.length > 0, requests: { graphql: 0, rest: 0, raw: 0, total: 0 }, ms: 0, repos: out };
  }

  async function load(opts) {
    opts = opts || {};
    if (opts.cacheOnly) return fromCache(opts);
    await whenRepos();
    var job = new Job(opts);
    job.reserve = typeof opts.reserve === 'number' ? opts.reserve : 10;
    var repos = cityRepos(opts.names);
    if (!job.signedIn) { repos = repos.filter(function (r) { return !r.private; }); await forgetPrivate(job.store); }
    job.repos = repos.map(blankProgress);
    var byName = Object.create(null); job.repos.forEach(function (rp) { byName[rp.name] = rp; });
    if (!job.signedIn) {
      try {
        var rl = await GH.api('/rate_limit');      // free: not counted against the limit
        if (rl.ok) { var j = await rl.json(); var core = j.resources && j.resources.core; if (core) { job.limits.rest.remaining = core.remaining; job.limits.rest.resetAt = new Date(core.reset * 1000).toISOString(); } }
      } catch (e) { /* carry on; the first answer says how many are left */ }
    }
    job.emit('start', job.signedIn ? 'Reading ' + repos.length + ' projects' : 'Reading the ' + repos.length + ' public projects (sign in to read every project)', true);
    var results = new Array(repos.length), stopped = false;
    async function run(list, pass) {
      var i = 0, par = Math.max(1, Math.min(2, opts.parallel || (job.signedIn ? 2 : 1)));
      async function worker() {
        while (i < list.length && !stopped) {
          var k = list[i++], repo = repos[k], rp = byName[repo.name];
          try { var out = await readOne(job, rp, repo, pass); if (out) results[k] = out; }
          catch (e) { if (e instanceof Stop) { stopped = true; break; } throw e; }
        }
      }
      var ws = []; for (var w = 0; w < par; w++) ws.push(worker());
      await Promise.all(ws);
    }
    var all = repos.map(function (_, k) { return k; });
    await run(all, 1);
    if (!job.signedIn && !stopped) await run(all.filter(function (k) { return !results[k]; }), 2);
    repos.forEach(function (repo, k) {
      if (!results[k]) { var rp = byName[repo.name]; if (rp.state === 'queued' || rp.state === 'reading' || rp.state === 'checking') { rp.state = 'skipped'; rp.notes.push(stopped ? 'stopped before it was read' : 'not read'); } results[k] = listOnly(job, rp, repo); }
    });
    results.sort(function (a, b) {
      var ia = ORDER.indexOf(a.category), ib = ORDER.indexOf(b.category);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || b.bytes - a.bytes;
    });
    var complete = job.repos.every(function (rp) { return rp.state === 'done' || (rp.state === 'unchanged' && rp.level === 'full'); });
    job.emit('done', complete ? 'Every project read' : 'Read what could be read: see each project\'s notes', true);
    if (job.emitTimer) { clearTimeout(job.emitTimer); job.emitTimer = 0; }
    return { built: new Date(job.now).toISOString().slice(0, 10), signedIn: job.signedIn, complete: complete, requests: Object.assign({}, job.req), ms: Date.now() - job.started, repos: results };
  }

  API.FACTS_VERSION = FACTS_VERSION;
  API.load = load;
  API.repo = function (name, opts) {
    return load(Object.assign({}, opts || {}, { names: [name] })).then(function (r) { return r.repos[0] || null; });
  };
  API.windows = function (entry, now) {
    if (!entry) return entry;
    now = typeof now === 'number' ? now : Date.now();
    if (entry.deep) windows(entry.deep, now);
    if (entry.created) entry.age = daysBetween(entry.created, now);
    var r = GH.findRepo(entry.name, { ci: true });
    if (r && r.pushed_at) entry.pushed = daysBetween(r.pushed_at.slice(0, 10), now);
    return entry;
  };
  API.clearCache = function (store) { return (store || defaultStore).clear(); };
  /* Why the reader did not open a file's text, for the inside of a project: null when it would have.
     'secret': named like a key or a secrets file, never opened; 'big': over 8 MB; 'kind': not a kind of
     text it reads (code, web, settings and writing). */
  /* whether the reader counts a file as copied in or built (its TODO marks are not counted), for the inside */
  API.vendored = function (path) { return isVendored(path); };
  API.unread = function (path, size) {
    var p = String(path || ''), b = baseOf(p), ext = extOf(p);
    if (SECRETISH.test(p)) return 'secret';
    if (!(TEXT.has(ext) || READ_NAMES.has(b))) return 'kind';
    if ((size || 0) > BIG) return 'big';
    return null;
  };
})();
