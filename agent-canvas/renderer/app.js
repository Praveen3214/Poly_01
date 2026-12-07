// Agent Canvas: the page. Panes, canvas panning, layout saving.
(() => {
  'use strict';
  const api = window.canvasApi;
  const $ = (sel) => document.querySelector(sel);

  const MIN_W = 340, MIN_H = 200, GAP = 16, SNAP = 8;
  const DEFAULT_W = 620, DEFAULT_H = 380;

  const state = {
    view: { x: 0, y: 0 },
    cwd: null,
    fontSize: 13,
    agents: [],
    panes: new Map(), // id -> pane record (see makePane)
  };
  let zTop = 1;
  let activeId = null;

  const viewport = $('#viewport');
  const world = $('#world');

  // ---------- helpers ----------
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    }));
  const snap = (v) => Math.round(v / SNAP) * SNAP;
  const baseName = (p) => (p || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || p || '';
  const agentById = (id) => state.agents.find((a) => a.id === id);
  const fillTemplate = (cmd, pane) => (cmd || '').replace(/\{sessionId\}/g, pane.sessionId);

  let toastTimer = null;
  function toast(msg) {
    let el = $('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ---------- saving ----------
  let saveTimer = null;
  function serialize() {
    return {
      version: 1,
      view: state.view,
      cwd: state.cwd,
      fontSize: state.fontSize,
      panes: [...state.panes.values()]
        .sort((a, b) => a.z - b.z)
        .map((p) => ({
          id: p.id, kind: p.kind, agentId: p.agentId, title: p.title, cwd: p.cwd, sessionId: p.sessionId,
          url: p.url, x: p.x, y: p.y, w: p.w, h: p.h, broadcast: p.broadcast,
        })),
    };
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => api.saveLayout(serialize()), 300);
  }
  window.addEventListener('beforeunload', () => { clearTimeout(saveTimer); api.saveLayout(serialize()); });

  // ---------- canvas ----------
  function applyView() {
    world.style.transform = `translate(${state.view.x}px, ${state.view.y}px)`;
    viewport.style.backgroundPosition = `${state.view.x}px ${state.view.y}px`;
  }

  function onBackground(target) {
    return target === viewport || target === world || target.id === 'empty' || !!target.closest?.('#empty');
  }

  viewport.addEventListener('pointerdown', (e) => {
    if (!onBackground(e.target) || e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    setActive(null);
    const start = { x: e.clientX, y: e.clientY, vx: state.view.x, vy: state.view.y };
    viewport.setPointerCapture(e.pointerId);
    viewport.classList.add('panning');
    document.body.classList.add('dragging');
    const move = (ev) => {
      state.view.x = start.vx + ev.clientX - start.x;
      state.view.y = start.vy + ev.clientY - start.y;
      applyView();
    };
    const up = () => {
      viewport.removeEventListener('pointermove', move);
      viewport.removeEventListener('pointerup', up);
      viewport.removeEventListener('pointercancel', up);
      viewport.classList.remove('panning');
      document.body.classList.remove('dragging');
      save();
    };
    viewport.addEventListener('pointermove', move);
    viewport.addEventListener('pointerup', up);
    viewport.addEventListener('pointercancel', up);
  });

  // Scrolling over the background pans; over a terminal it scrolls the terminal.
  viewport.addEventListener('wheel', (e) => {
    if (!onBackground(e.target)) return;
    e.preventDefault();
    state.view.x -= e.shiftKey ? e.deltaY : e.deltaX;
    state.view.y -= e.shiftKey ? 0 : e.deltaY;
    applyView();
    save();
  }, { passive: false });

  // Find a free spot inside the visible area for a new pane.
  function freeSpot(w, h) {
    const vw = viewport.clientWidth, vh = viewport.clientHeight;
    const left = -state.view.x + GAP, top = -state.view.y + GAP;
    const rects = [...state.panes.values()];
    const hits = (x, y) => rects.some((r) => x < r.x + r.w + GAP && x + w + GAP > r.x && y < r.y + r.h + GAP && y + h + GAP > r.y);
    for (let y = top; y + h <= top + vh - GAP || y === top; y += SNAP * 4) {
      for (let x = left; x + w <= left + vw - GAP || x === left; x += SNAP * 4) {
        if (!hits(x, y)) return { x: snap(x), y: snap(y) };
      }
    }
    // Nothing free: place to the right of everything and scroll there.
    const maxRight = Math.max(...rects.map((r) => r.x + r.w), left);
    const spot = { x: snap(maxRight + GAP), y: snap(top) };
    state.view.x = -(spot.x - GAP);
    applyView();
    return spot;
  }

  function tile() {
    const panes = [...state.panes.values()];
    if (!panes.length) return;
    const vw = viewport.clientWidth, vh = viewport.clientHeight;
    const cols = Math.ceil(Math.sqrt(panes.length * (vw / vh) / 1.4)) || 1;
    const rows = Math.ceil(panes.length / cols);
    const w = Math.max(MIN_W, Math.floor((vw - GAP * (cols + 1)) / cols));
    const h = Math.max(MIN_H, Math.floor((vh - GAP * (rows + 1)) / rows));
    panes.sort((a, b) => (a.y - b.y) || (a.x - b.x)).forEach((p, i) => {
      p.x = GAP + (i % cols) * (w + GAP);
      p.y = GAP + Math.floor(i / cols) * (h + GAP);
      p.w = w; p.h = h;
      placePane(p);
    });
    state.view = { x: 0, y: 0 };
    applyView();
    save();
  }

  // ---------- panes ----------
  function placePane(p) {
    Object.assign(p.el.style, { left: p.x + 'px', top: p.y + 'px', width: p.w + 'px', height: p.h + 'px', zIndex: p.z });
  }

  function setActive(id) {
    if (activeId && state.panes.get(activeId)) state.panes.get(activeId).el.classList.remove('active');
    activeId = id;
    const p = id && state.panes.get(id);
    if (!p) return;
    p.el.classList.add('active');
    p.el.classList.remove('unread');
    if (p.z !== zTop) { p.z = ++zTop; p.el.style.zIndex = p.z; save(); }
  }

  function updateEmpty() {
    $('#empty').classList.toggle('hidden', state.panes.size > 0);
    $('#broadcastBtn').disabled = ![...state.panes.values()].some((p) => p.broadcast);
  }

  const termTheme = {
    background: '#0f1114', foreground: '#e6e8eb', cursor: '#e6e8eb', cursorAccent: '#0f1114',
    selectionBackground: '#3a4a66',
    black: '#1b1e23', red: '#ff7b72', green: '#7ee787', yellow: '#e3b341', blue: '#6ea8ff',
    magenta: '#d2a8ff', cyan: '#76e3ea', white: '#c9d1d9',
    brightBlack: '#6e7681', brightRed: '#ffa198', brightGreen: '#a5f0b0', brightYellow: '#f2cc60',
    brightBlue: '#a5c8ff', brightMagenta: '#e2c5ff', brightCyan: '#b3f0f4', brightWhite: '#f0f3f6',
  };

  // Built-in pane kinds that are not terminals.
  const WEB_KINDS = {
    vscode: { name: 'VS Code', color: '#3b8eea' },
    browser: { name: 'Browser', color: '#c678dd' },
  };

  // Shared frame for every pane: title bar, body, resize handle, dragging.
  function makeFrame(p, { color, broadcastable, restartTitle }) {
    const el = document.createElement('section');
    el.className = 'pane';
    el.dataset.kind = p.kind;
    el.innerHTML = `
      <div class="pane-head">
        <span class="dot"></span>
        <span class="pane-title" spellcheck="false"></span>
        <span class="pane-unread" title="New output"></span>
        <span class="pane-cwd"></span>
        ${broadcastable ? '<label title="Include this pane when you send a prompt to all"><input type="checkbox"> to all</label>' : ''}
        <button class="restart"></button>
        <button class="close" title="Close pane">✕</button>
      </div>
      <div class="pane-body"></div>
      <div class="pane-resize" title="Resize"></div>`;
    el.querySelector('.dot').style.background = color || '#8a8f98';
    el.querySelector('.restart').textContent = '↻';
    el.querySelector('.restart').title = restartTitle;
    const titleEl = el.querySelector('.pane-title');
    titleEl.textContent = p.title;
    p.el = el;
    setCwdLabel(p, p.cwd);
    world.appendChild(el);

    if (p.x == null || p.y == null) Object.assign(p, freeSpot(p.w, p.h));
    placePane(p);

    titleEl.addEventListener('dblclick', () => {
      titleEl.contentEditable = 'true';
      titleEl.focus();
      document.getSelection().selectAllChildren(titleEl);
    });
    titleEl.addEventListener('blur', () => {
      if (titleEl.contentEditable !== 'true') return;
      titleEl.contentEditable = 'false';
      p.title = titleEl.textContent.trim() || p.defaultTitle;
      titleEl.textContent = p.title;
      save();
    });
    titleEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); titleEl.blur(); }
    });
    el.querySelector('.close').addEventListener('click', () => {
      const what = p.kind === 'term' ? 'Its process will be stopped.' : '';
      if (!confirm(`Close “${p.title}”? ${what}`.trim())) return;
      closePane(p.id);
    });

    el.addEventListener('pointerdown', () => setActive(p.id), true);
    dragBehavior(el.querySelector('.pane-head'), p, (dx, dy, o) => { p.x = snap(o.x + dx); p.y = snap(o.y + dy); });
    dragBehavior(el.querySelector('.pane-resize'), p, (dx, dy, o) => {
      p.w = Math.max(MIN_W, snap(o.w + dx));
      p.h = Math.max(MIN_H, snap(o.h + dy));
    });
    return el.querySelector('.pane-body');
  }

  function setCwdLabel(p, text, full) {
    const cwdEl = p.el.querySelector('.pane-cwd');
    cwdEl.textContent = full ? text : baseName(text);
    cwdEl.title = text || '';
  }

  function makePane(rec, opts) {
    const kind = rec.kind || 'term';
    const p = {
      id: rec.id || uuid(),
      kind,
      cwd: rec.cwd || state.cwd,
      x: rec.x, y: rec.y, w: rec.w || DEFAULT_W, h: rec.h || DEFAULT_H,
      z: ++zTop,
    };
    if (kind === 'term') makeTermPane(p, rec, opts);
    else makeWebPane(p, rec);
    state.panes.set(p.id, p);
    if (kind !== 'term') setActive(p.id);
    updateEmpty();
    return p;
  }

  // ---------- terminal panes ----------
  function makeTermPane(p, rec, { resume }) {
    const agent = agentById(rec.agentId) || { id: rec.agentId, name: rec.title || 'Shell', color: '#8a8f98', command: '' };
    Object.assign(p, {
      agentId: agent.id,
      defaultTitle: agent.name,
      title: rec.title || agent.name,
      sessionId: rec.sessionId || uuid(),
      broadcast: rec.broadcast ?? agent.id !== 'shell',
    });
    const body = makeFrame(p, {
      color: agent.color, broadcastable: true,
      restartTitle: 'Restart: start a fresh session in this pane',
    });
    body.classList.add('term-body');
    body.innerHTML = `
      <div class="pane-term"></div>
      <div class="pane-exited"><span>Process ended.</span><button>Start again</button></div>`;
    const el = p.el;
    const bc = el.querySelector('label input');
    bc.checked = p.broadcast;

    const term = new Terminal({
      fontFamily: 'Menlo, "SF Mono", "Cascadia Code", Consolas, "DejaVu Sans Mono", monospace',
      fontSize: state.fontSize,
      lineHeight: 1.15,
      cursorBlink: true,
      scrollback: 10000,
      allowProposedApi: true,
      macOptionIsMeta: true,
      theme: termTheme,
    });
    const fit = new FitAddon.FitAddon();
    term.loadAddon(fit);
    term.loadAddon(new WebLinksAddon.WebLinksAddon((_e, url) => window.open(url, '_blank')));
    term.open(el.querySelector('.pane-term'));
    p.term = term;
    p.fit = fit;
    p.focus = () => term.focus();

    term.onData((d) => api.write(p.id, d));
    term.textarea?.addEventListener('focus', () => setActive(p.id));

    // Copy with Ctrl+Shift+C / paste with Ctrl+Shift+V on Windows and Linux
    // (Cmd+C / Cmd+V already work on macOS).
    term.attachCustomKeyEventHandler((ev) => {
      if (ev.type !== 'keydown' || api.platform === 'darwin') return true;
      if (ev.ctrlKey && ev.shiftKey && ev.code === 'KeyC') {
        const sel = term.getSelection();
        if (sel) navigator.clipboard.writeText(sel);
        return false;
      }
      if (ev.ctrlKey && ev.shiftKey && ev.code === 'KeyV') {
        navigator.clipboard.readText().then((t) => t && term.paste(t));
        return false;
      }
      return true;
    });

    let fitQueued = false;
    const refit = () => {
      if (fitQueued) return;
      fitQueued = true;
      requestAnimationFrame(() => {
        fitQueued = false;
        try {
          fit.fit();
          api.resize(p.id, term.cols, term.rows);
        } catch {}
      });
    };
    p.refit = refit;
    new ResizeObserver(refit).observe(el.querySelector('.pane-term'));

    bc.addEventListener('change', () => { p.broadcast = bc.checked; updateEmpty(); save(); });
    el.querySelector('.restart').addEventListener('click', () => {
      if (!confirm(`Restart “${p.title}”? The current process stops and a fresh session starts.`)) return;
      p.sessionId = uuid();
      start(p, false, true);
      save();
    });
    el.querySelector('.pane-exited button').addEventListener('click', () => { p.sessionId = uuid(); start(p, false, true); save(); });
    start(p, resume, !resume);
  }

  // ---------- web panes (VS Code, Browser) ----------
  function makeWebPane(p, rec) {
    const meta = WEB_KINDS[p.kind];
    Object.assign(p, {
      defaultTitle: meta.name,
      title: rec.title || meta.name,
      url: p.kind === 'browser' ? (rec.url || 'http://localhost:3000') : undefined,
      w: rec.w || (p.kind === 'vscode' ? 980 : DEFAULT_W),
      h: rec.h || (p.kind === 'vscode' ? 640 : DEFAULT_H),
    });
    const body = makeFrame(p, {
      color: meta.color, broadcastable: false,
      restartTitle: p.kind === 'vscode' ? 'Reload VS Code' : 'Reload page',
    });
    body.classList.add('web-body');
    body.innerHTML = `
      ${p.kind === 'browser' ? `
      <form class="web-bar" autocomplete="off">
        <button type="button" class="web-back" title="Back">←</button>
        <input class="web-url" type="text" spellcheck="false" placeholder="localhost:3000">
      </form>` : ''}
      <div class="web-frame"></div>
      <div class="web-overlay"><div class="web-msg"></div><button class="web-retry">Try again</button></div>`;
    const frame = body.querySelector('.web-frame');
    const overlay = body.querySelector('.web-overlay');
    const msg = body.querySelector('.web-msg');
    const retry = body.querySelector('.web-retry');
    let view = null;

    const showMessage = (text, { canRetry = false } = {}) => {
      msg.textContent = text;
      retry.style.display = canRetry ? '' : 'none';
      overlay.classList.add('show');
    };
    const hideMessage = () => overlay.classList.remove('show');

    // <webview> runs the page in its own sandboxed process.
    const load = (url, partition) => {
      if (!view) {
        view = document.createElement('webview');
        view.setAttribute('partition', partition);
        view.setAttribute('webpreferences', 'contextIsolation=yes, sandbox=yes');
        view.addEventListener('focus', () => setActive(p.id));
        view.addEventListener('did-finish-load', () => { if (p.kind === 'browser') hideMessage(); });
        view.addEventListener('dom-ready', () => { if (p.kind === 'vscode') hideMessage(); });
        view.addEventListener('did-fail-load', (e) => {
          if (!e.isMainFrame || e.errorCode === -3) return; // -3: navigation replaced, not a failure
          showMessage(p.kind === 'browser'
            ? `Couldn’t open ${e.validatedURL || p.url} (${e.errorDescription}). If it’s your dev server, start it, then try again.`
            : `VS Code didn’t load (${e.errorDescription}).`, { canRetry: true });
        });
        const onNav = (e) => {
          if (p.kind !== 'browser' || !e.isMainFrame && e.isMainFrame !== undefined) return;
          p.url = e.url;
          const input = body.querySelector('.web-url');
          if (document.activeElement !== input) input.value = e.url;
          setCwdLabel(p, hostOf(e.url), true);
          save();
        };
        view.addEventListener('did-navigate', onNav);
        view.addEventListener('did-navigate-in-page', onNav);
        // Pages that fail to load send no did-navigate; show their address anyway.
        view.addEventListener('did-start-navigation', (e) => { if (e.isMainFrame && !e.isInPlace) onNav({ url: e.url, isMainFrame: true }); });
        view.src = url;
        frame.appendChild(view);
      } else {
        view.src = url;
      }
      p.view = view;
    };
    p.focus = () => view?.focus();

    if (p.kind === 'vscode') {
      const startVsCode = async () => {
        showMessage('Starting VS Code… The first time can take a minute while VS Code sets up its local server.');
        const r = await api.vscodeUrl(p.cwd);
        if (!state.panes.has(p.id)) return;
        if (r && r.url) load(r.url, 'persist:vscode');
        else showMessage(r?.error || 'VS Code could not start.', { canRetry: true });
      };
      retry.addEventListener('click', () => (view ? view.reload() : startVsCode()));
      p.el.querySelector('.restart').addEventListener('click', () => (view ? view.reload() : startVsCode()));
      startVsCode();
    } else {
      const input = body.querySelector('.web-url');
      input.value = p.url;
      setCwdLabel(p, hostOf(p.url), true);
      body.querySelector('.web-bar').addEventListener('submit', (e) => {
        e.preventDefault();
        const url = normalizeUrl(input.value);
        if (!url) { toast('Only http:// and https:// addresses can be opened.'); return; }
        p.url = url;
        input.value = url;
        hideMessage();
        load(url, 'persist:browser');
        input.blur();
        save();
      });
      body.querySelector('.web-back').addEventListener('click', () => { if (view?.canGoBack()) view.goBack(); });
      const reload = () => { hideMessage(); view ? view.reload() : load(p.url, 'persist:browser'); };
      retry.addEventListener('click', reload);
      p.el.querySelector('.restart').addEventListener('click', reload);
      load(p.url, 'persist:browser');
    }
  }

  function normalizeUrl(text) {
    let t = (text || '').trim();
    if (!t) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) {
      const local = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i.test(t) || /^[\w.-]+:\d+(\/|$)/.test(t);
      t = (local ? 'http://' : 'https://') + t;
    }
    try {
      const u = new URL(t);
      return /^https?:$/.test(u.protocol) ? u.href : null;
    } catch { return null; }
  }

  function hostOf(url) {
    try { return new URL(url).host; } catch { return url; }
  }

  function dragBehavior(handle, p, apply) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, label, input, [contenteditable="true"]')) return;
      e.preventDefault();
      e.stopPropagation();
      setActive(p.id);
      const o = { x: p.x, y: p.y, w: p.w, h: p.h, cx: e.clientX, cy: e.clientY };
      handle.setPointerCapture(e.pointerId);
      document.body.classList.add('dragging');
      const move = (ev) => { apply(ev.clientX - o.cx, ev.clientY - o.cy, o); placePane(p); };
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        document.body.classList.remove('dragging');
        p.focus?.();
        save();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
  }

  async function start(p, resume, takeFocus) {
    const agent = agentById(p.agentId);
    const template = agent ? ((resume && agent.resumeCommand) || agent.command) : '';
    p.el.classList.remove('exited');
    p.startedAt = Date.now();
    p.term.reset();
    try { p.fit.fit(); } catch {}
    await api.createTerm({
      id: p.id, cwd: p.cwd, command: fillTemplate(template, p),
      cols: p.term.cols, rows: p.term.rows,
    });
    if (takeFocus || activeId === p.id || !activeId) { setActive(p.id); p.term.focus(); }
  }

  function closePane(id) {
    const p = state.panes.get(id);
    if (!p) return;
    if (p.kind === 'term') { api.kill(id); p.term.dispose(); }
    p.el.remove();
    state.panes.delete(id);
    if (activeId === id) activeId = null;
    updateEmpty();
    save();
  }

  api.onData((id, data) => {
    const p = state.panes.get(id);
    if (!p) return;
    p.term.write(data);
    // Mark output in other panes, ignoring the start-up noise of the first seconds.
    if (id !== activeId && Date.now() - (p.startedAt || 0) > 4000) p.el.classList.add('unread');
  });
  api.onExit((id) => {
    const p = state.panes.get(id);
    if (p) p.el.classList.add('exited');
  });

  // ---------- toolbar ----------
  function renderAgentButtons() {
    const box = $('#agentButtons');
    box.textContent = '';
    for (const a of state.agents) {
      const b = document.createElement('button');
      b.className = 'agent-btn';
      b.title = a.command ? `Open a pane running: ${a.command.replace(' --session-id {sessionId}', '')}` : 'Open a plain shell';
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = a.color || '#8a8f98';
      b.append(dot, document.createTextNode(a.name));
      b.addEventListener('click', async () => {
        b.blur();
        if (!state.cwd && !(await chooseFolder())) return;
        makePane({ agentId: a.id }, { resume: false });
        save();
      });
      box.appendChild(b);
    }
  }

  function renderWebButtons() {
    const box = $('#webButtons');
    box.textContent = '';
    for (const [kind, meta] of Object.entries(WEB_KINDS)) {
      const b = document.createElement('button');
      b.className = 'agent-btn';
      b.title = kind === 'vscode' ? 'Open VS Code on the project folder, inside the canvas' : 'Open a web page, such as your dev server';
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = meta.color;
      b.append(dot, document.createTextNode(meta.name));
      b.addEventListener('click', async () => {
        b.blur();
        if (kind === 'vscode' && !state.cwd && !(await chooseFolder())) return;
        makePane({ kind }, {});
        save();
      });
      box.appendChild(b);
    }
  }

  function showFolder() {
    $('#folderName').textContent = state.cwd ? baseName(state.cwd) : 'Choose folder…';
    $('#folderBtn').title = state.cwd ? `New panes open in ${state.cwd}. Click to change.` : 'Project folder for new panes';
  }

  async function chooseFolder() {
    const dir = await api.pickFolder(state.cwd);
    if (!dir) return null;
    state.cwd = dir;
    showFolder();
    save();
    return dir;
  }

  $('#folderBtn').addEventListener('click', chooseFolder);
  $('#tileBtn').addEventListener('click', tile);
  $('#agentsBtn').addEventListener('click', async () => {
    await api.editAgents();
    toast('Edit agents.json, save it, then click back into this window.');
  });

  $('#broadcast').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#broadcastInput');
    const text = input.value.trim();
    if (!text) return;
    const targets = [...state.panes.values()].filter((p) => p.kind === 'term' && p.broadcast && !p.el.classList.contains('exited'));
    if (!targets.length) { toast('No panes are marked “to all”.'); return; }
    for (const p of targets) {
      // Paste first, then press Enter a moment later, so agent apps treat
      // the text as typed input and submit it.
      p.term.paste(text);
      setTimeout(() => api.write(p.id, '\r'), 120);
    }
    input.value = '';
    toast(`Sent to ${targets.length} pane${targets.length > 1 ? 's' : ''}.`);
  });

  // Ctrl/Cmd + = / - / 0 changes the terminal font size everywhere.
  window.addEventListener('keydown', (e) => {
    const mod = api.platform === 'darwin' ? e.metaKey : e.ctrlKey;
    if (!mod || e.altKey) return;
    let size = state.fontSize;
    if (e.key === '=' || e.key === '+') size += 1;
    else if (e.key === '-') size -= 1;
    else if (e.key === '0') size = 13;
    else return;
    e.preventDefault();
    e.stopPropagation();
    state.fontSize = Math.min(24, Math.max(9, size));
    for (const p of state.panes.values()) if (p.term) { p.term.options.fontSize = state.fontSize; p.refit(); }
    save();
  }, true);

  // Pick up edits to agents.json when the window regains focus.
  window.addEventListener('focus', async () => {
    const agents = await api.loadAgents();
    if (JSON.stringify(agents) !== JSON.stringify(state.agents)) {
      state.agents = agents;
      renderAgentButtons();
    }
  });

  // ---------- boot ----------
  (async () => {
    state.agents = await api.loadAgents();
    renderAgentButtons();
    renderWebButtons();
    const saved = await api.loadLayout();
    if (saved && saved.version === 1) {
      state.view = saved.view || state.view;
      state.cwd = saved.cwd || null;
      state.fontSize = saved.fontSize || state.fontSize;
      applyView();
      for (const rec of saved.panes || []) makePane(rec, { resume: true });
    }
    applyView();
    showFolder();
    updateEmpty();
  })();
})();
