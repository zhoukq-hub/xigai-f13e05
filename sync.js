/* 习概 · 画重点 —— GitHub 私有 Gist 双向同步
   Token 只留在本机 localStorage，绝不写入题库、进度 JSON 或源码。
   源码不预填任何 Gist ID。弹窗里 Gist ID 留空并保存时，用 Token 新建私有 Gist。 */
(() => {
  const GIST_KEY = 'xigai.sync.gist';
  const TOKEN_KEY = 'xigai.sync.token';
  const META_KEY = 'xigai.sync.meta';
  const LAST_KEY = 'xigai.sync.last';
  const PENDING_KEY = 'xigai.synccfg.pending';
  const FILE_NAME = 'xigai-progress.json';
  const DEBOUNCE_MS = 2500;
  const VISIBLE_GAP_MS = 30000;

  const DONE_KEY = 'xigai.done';
  const ITEM_KEYS = [
    'xigai.subjmc',
    'xigai.exam.ans',
    'xigai.neupdf.ans', 'xigai.neupdf.done', 'xigai.neupdf.wrong', 'xigai.neupdf.master',
    'xigai.pack.ans', 'xigai.pack.done', 'xigai.pack.wrong', 'xigai.pack.master'
  ];
  const BLOCK_KEYS = [
    'xigai.exam.cfg', 'xigai.exam.paper',
    'xigai.neupdf.cfg', 'xigai.neupdf.paper',
    'xigai.pack.paper', 'xigai.pack.cfg', 'xigai.pack.notes'
  ];
  const ALL = [DONE_KEY].concat(ITEM_KEYS, BLOCK_KEYS);
  const TRACKED = new Set(ALL);

  const origSet = localStorage.setItem.bind(localStorage);
  const origRemove = localStorage.removeItem.bind(localStorage);

  let silent = false;
  let rev = 0;
  let clock = 0;
  let timer = 0;
  let chain = Promise.resolve();
  let booted = false;
  let reloadApp = null;
  let pendingReload = false;
  const snapshots = {};

  function nowTs() {
    const t = Date.now();
    clock = t > clock ? t : clock + 1;
    return clock;
  }
  function clone(v) {
    if (v === undefined) return undefined;
    return JSON.parse(JSON.stringify(v));
  }
  function defaultFor(k) {
    if (k === 'xigai.exam.paper' || k === 'xigai.neupdf.paper') return null;
    return {};
  }
  function asObj(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return v;
  }
  function emptyMeta() {
    const items = {};
    ITEM_KEYS.forEach(k => { items[k] = {}; });
    const blocks = {};
    BLOCK_KEYS.forEach(k => { blocks[k] = 0; });
    return { v: 1, done: {}, items, blocks };
  }
  function emptySnap() {
    const keys = {};
    ALL.forEach(k => { keys[k] = defaultFor(k); });
    return { kind: 'xigai-progress', v: 1, savedAt: 0, keys, meta: emptyMeta() };
  }
  function parseRaw(k, raw) {
    const d = defaultFor(k);
    if (raw == null) return clone(d);
    try {
      const v = JSON.parse(raw);
      if (d === null) return v == null ? null : (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v;
      return clone(d);
    } catch (e) { return clone(d); }
  }
  function readKey(k) { return parseRaw(k, localStorage.getItem(k)); }
  function loadMeta() {
    try {
      const raw = JSON.parse(localStorage.getItem(META_KEY) || 'null');
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyMeta();
      return normalize({ meta: raw }).meta;
    } catch (e) { return emptyMeta(); }
  }
  function saveMeta(meta) { origSet(META_KEY, JSON.stringify(meta)); }
  function normalize(raw) {
    const snap = emptySnap();
    if (!raw || typeof raw !== 'object') return snap;
    const src = raw.keys && typeof raw.keys === 'object' && !Array.isArray(raw.keys) ? raw.keys : null;
    if (src) {
      ALL.forEach(k => {
        if (!Object.prototype.hasOwnProperty.call(src, k)) return;
        snap.keys[k] = parseRaw(k, JSON.stringify(src[k] === undefined ? null : src[k]));
      });
    }
    const m = raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta) ? raw.meta : null;
    if (m) {
      if (m.done && typeof m.done === 'object' && !Array.isArray(m.done)) snap.meta.done = m.done;
      ITEM_KEYS.forEach(k => {
        const im = m.items && m.items[k];
        if (im && typeof im === 'object' && !Array.isArray(im)) snap.meta.items[k] = im;
      });
      BLOCK_KEYS.forEach(k => {
        const b = m.blocks && m.blocks[k];
        if (typeof b === 'number' && isFinite(b)) snap.meta.blocks[k] = b;
      });
    }
    return snap;
  }
  function stableStringify(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    const keys = Object.keys(v).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
  }
  function canon(snap) { return stableStringify({ keys: snap.keys, meta: snap.meta }); }
  function isEmptyBlock(v) {
    if (v == null) return true;
    if (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) return true;
    return false;
  }

  /* 已背：同一 pointId 取更大时间戳；没有时间戳的旧「已背」优先保留。 */
  function mergeDone(localMap, remoteMap, localMeta, remoteMeta) {
    const Lmap = asObj(localMap), Rmap = asObj(remoteMap);
    const LM = asObj(localMeta), RM = asObj(remoteMeta);
    const ids = new Set([].concat(Object.keys(Lmap), Object.keys(Rmap), Object.keys(LM), Object.keys(RM)));
    const out = {}, om = {};
    ids.forEach(id => {
      const lm = LM[id], rm = RM[id];
      const lTs = lm && lm.ts ? lm.ts : 0;
      const rTs = rm && rm.ts ? rm.ts : 0;
      const lLegacy = !lTs && !!Lmap[id];
      const rLegacy = !rTs && !!Rmap[id];
      if (lLegacy || rLegacy) {
        out[id] = 1;
        const ts = Math.max(lTs, rTs);
        if (ts) om[id] = { v: 1, ts: ts };
        return;
      }
      if (lTs || rTs) {
        const m = lTs >= rTs ? lm : rm;
        if (!m) return;
        if (m.v) out[id] = 1;
        om[id] = { v: m.v ? 1 : 0, ts: m.ts };
      }
    });
    return { value: out, meta: om };
  }

  /* 逐题：同一 qid 取更大 ts，删除也带墓碑，避免旧错题复活。 */
  function mergeItems(localVal, remoteVal, localMeta, remoteMeta) {
    const L = asObj(localVal), R = asObj(remoteVal);
    const LM = asObj(localMeta), RM = asObj(remoteMeta);
    const ids = new Set([].concat(Object.keys(L), Object.keys(R), Object.keys(LM), Object.keys(RM)));
    const out = {}, om = {};
    ids.forEach(id => {
      const lm = LM[id], rm = RM[id];
      const lTs = lm && lm.ts ? lm.ts : 0;
      const rTs = rm && rm.ts ? rm.ts : 0;
      const lHas = Object.prototype.hasOwnProperty.call(L, id);
      const rHas = Object.prototype.hasOwnProperty.call(R, id);
      if (!lTs && !rTs) {
        if (lHas) out[id] = clone(L[id]);
        else if (rHas) out[id] = clone(R[id]);
        return;
      }
      const useL = lTs >= rTs;
      const meta = useL ? lm : rm;
      const has = useL ? lHas : rHas;
      const val = useL ? L[id] : R[id];
      const del = !!(meta && meta.del) || !has;
      if (meta && meta.ts) om[id] = { ts: meta.ts, del: del };
      if (has && !(meta && meta.del)) out[id] = clone(val);
    });
    return { value: out, meta: om };
  }

  function mergeBlock(lv, rv, lts, rts) {
    const lt = lts || 0, rt = rts || 0;
    if (!lt && !rt) {
      if (isEmptyBlock(lv) && !isEmptyBlock(rv)) return { value: clone(rv), ts: 0 };
      return { value: clone(lv), ts: 0 };
    }
    if (lt >= rt) return { value: clone(lv), ts: lt };
    return { value: clone(rv), ts: rt };
  }

  function mergeSnaps(local, remote) {
    const L = normalize(local), R = normalize(remote);
    const keys = {}, meta = emptyMeta();
    const done = mergeDone(L.keys[DONE_KEY], R.keys[DONE_KEY], L.meta.done, R.meta.done);
    keys[DONE_KEY] = done.value;
    meta.done = done.meta;
    ITEM_KEYS.forEach(k => {
      const m = mergeItems(L.keys[k], R.keys[k], L.meta.items[k], R.meta.items[k]);
      keys[k] = m.value;
      meta.items[k] = m.meta;
    });
    BLOCK_KEYS.forEach(k => {
      const m = mergeBlock(L.keys[k], R.keys[k], L.meta.blocks[k], R.meta.blocks[k]);
      keys[k] = m.value;
      meta.blocks[k] = m.ts || 0;
    });
    return { kind: 'xigai-progress', v: 1, savedAt: Date.now(), keys: keys, meta: meta };
  }

  function unionChanged(prev, next) {
    const a = asObj(prev), b = asObj(next);
    const ids = new Set([].concat(Object.keys(a), Object.keys(b)));
    const changed = [];
    ids.forEach(id => {
      const hasA = Object.prototype.hasOwnProperty.call(a, id);
      const hasB = Object.prototype.hasOwnProperty.call(b, id);
      if (!hasA && !hasB) return;
      if (JSON.stringify(hasA ? a[id] : undefined) !== JSON.stringify(hasB ? b[id] : undefined)) changed.push(id);
    });
    return changed;
  }
  function stampDiff(key, prev, next) {
    const meta = loadMeta();
    const ts = nowTs();
    let changed = false;
    if (key === DONE_KEY) {
      unionChanged(prev, next).forEach(id => {
        const v = next && next[id] ? 1 : 0;
        meta.done[id] = { v: v, ts: ts };
        changed = true;
      });
    } else if (ITEM_KEYS.indexOf(key) >= 0) {
      meta.items[key] = meta.items[key] || {};
      unionChanged(prev, next).forEach(id => {
        const has = next && Object.prototype.hasOwnProperty.call(next, id);
        meta.items[key][id] = { ts: ts, del: !has };
        changed = true;
      });
    } else if (BLOCK_KEYS.indexOf(key) >= 0) {
      if (JSON.stringify(prev) !== JSON.stringify(next)) {
        meta.blocks[key] = ts;
        changed = true;
      }
    }
    if (changed) saveMeta(meta);
    return changed;
  }

  localStorage.setItem = function (k, v) {
    const s = String(v);
    if (!TRACKED.has(k)) { origSet(k, s); return; }
    if (silent) { origSet(k, s); return; }
    const prev = snapshots[k];
    origSet(k, s);
    const next = parseRaw(k, s);
    snapshots[k] = next;
    if (stampDiff(k, prev, next)) { rev++; scheduleSync(); }
  };

  function takeSnapshots() { ALL.forEach(k => { snapshots[k] = readKey(k); }); }
  function collect() {
    const keys = {};
    ALL.forEach(k => { keys[k] = readKey(k); });
    return { kind: 'xigai-progress', v: 1, savedAt: Date.now(), keys: keys, meta: loadMeta() };
  }
  function applySnap(snap, refresh) {
    silent = true;
    try {
      ALL.forEach(k => {
        const v = snap.keys[k] === undefined ? defaultFor(k) : snap.keys[k];
        origSet(k, JSON.stringify(v));
        snapshots[k] = clone(v);
      });
      saveMeta(snap.meta);
    } finally { silent = false; }
    if (refresh) refreshApp();
  }
  function refreshApp() {
    if (reloadApp) { try { reloadApp(); } catch (e) { /* 界面刷新失败不阻断云端写入 */ } }
    else pendingReload = true;
  }

  function creds() {
    return {
      gistId: (localStorage.getItem(GIST_KEY) || '').trim(),
      token: (localStorage.getItem(TOKEN_KEY) || '').trim()
    };
  }
  function configured() { const c = creds(); return !!(c.gistId && c.token); }
  function storeCreds(gistId, token) {
    origSet(GIST_KEY, String(gistId || '').trim());
    origSet(TOKEN_KEY, String(token || '').trim());
  }
  function hhmm(ts) {
    const d = new Date(ts || Date.now());
    const p = n => String(n).padStart(2, '0');
    return p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function setStatus(mode, ts) {
    const btn = document.getElementById('syncBtn');
    if (!btn) return;
    btn.classList.remove('ok', 'bad', 'busy');
    let text = '☁ 未配云';
    if (mode === 'busy') { text = '☁ 同步中…'; btn.classList.add('busy'); }
    else if (mode === 'ok') { text = '☁ 已同步 ' + hhmm(ts); btn.classList.add('ok'); }
    else if (mode === 'bad') { text = '☁ 离线/失败'; btn.classList.add('bad'); }
    btn.textContent = text;
    btn.title = text;
  }
  function setMsg(s) {
    const el = document.getElementById('syncMessage');
    if (el) el.textContent = s || '';
  }
  function fillForm() {
    const g = document.getElementById('syncGist');
    const t = document.getElementById('syncToken');
    if (g) g.value = creds().gistId;
    if (t) {
      t.value = '';
      t.placeholder = creds().token ? '已保存在本机' : '';
    }
    const linkBtn = document.getElementById('syncCopyLink');
    if (linkBtn) linkBtn.hidden = !(location.protocol === 'http:' || location.protocol === 'https:');
  }

  function scheduleSync() {
    if (!configured()) return;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; syncNow(); }, DEBOUNCE_MS);
  }

  async function fetchGist() {
    const c = creds();
    const res = await fetch('https://api.github.com/gists/' + encodeURIComponent(c.gistId), {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + c.token,
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const file = data && data.files && data.files[FILE_NAME];
    if (!file || file.content == null || file.content === '') return { snap: emptySnap(), placeholder: true };
    try {
      const parsed = JSON.parse(file.content);
      const snap = normalize(parsed);
      const placeholder = !parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.kind !== 'xigai-progress';
      return { snap: snap, placeholder: placeholder };
    } catch (e) { return { snap: emptySnap(), placeholder: true }; }
  }
  async function patchGist(snap) {
    const c = creds();
    const content = JSON.stringify({
      kind: 'xigai-progress',
      v: 1,
      savedAt: Date.now(),
      keys: snap.keys,
      meta: snap.meta
    });
    const res = await fetch('https://api.github.com/gists/' + encodeURIComponent(c.gistId), {
      method: 'PATCH',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + c.token,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      body: JSON.stringify({ files: { [FILE_NAME]: { content: content } } })
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
  }

  async function doSync() {
    if (!configured()) return { ok: false, error: 'unconfigured' };
    clearTimeout(timer);
    timer = 0;
    setStatus('busy');
    let n = 0;
    try {
      while (n++ < 4) {
        const seen = rev;
        const got = await fetchGist();
        const remote = got.snap;
        if (rev !== seen) { clearTimeout(timer); continue; }
        const local = collect();
        const merged = mergeSnaps(local, remote);
        if (rev !== seen) { clearTimeout(timer); continue; }
        if (canon(local) !== canon(merged)) applySnap(merged, true);
        if (got.placeholder || canon(merged) !== canon(remote)) await patchGist(merged);
        if (rev !== seen) { clearTimeout(timer); continue; }
        const now = Date.now();
        origSet(LAST_KEY, String(now));
        setStatus('ok', now);
        return { ok: true };
      }
      throw new Error('同步冲突过多');
    } catch (e) {
      setStatus('bad');
      const msg = (e && e.message) ? e.message : '网络异常';
      setMsg('同步失败：' + msg);
      return { ok: false, error: msg };
    }
  }
  function syncNow() {
    const job = chain.then(() => doSync());
    chain = job.then(() => {}, () => {});
    return job;
  }

  function toB64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function fromB64(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function parseCfg(raw) {
    let s = String(raw || '').trim();
    if (s.indexOf('xigai-cfg:') === 0) s = s.slice('xigai-cfg:'.length).trim();
    try { s = decodeURIComponent(s); } catch (e) { /* 已经是原文 */ }
    const obj = JSON.parse(fromB64(s));
    if (!obj || !obj.gistId || !obj.token) throw new Error('bad cfg');
    return { gistId: String(obj.gistId).trim(), token: String(obj.token).trim() };
  }
  function currentPair() {
    const gEl = document.getElementById('syncGist');
    const tEl = document.getElementById('syncToken');
    const typedGist = ((gEl && gEl.value) || '').trim();
    const gist = typedGist || creds().gistId;
    const typed = ((tEl && tEl.value) || '').trim();
    const token = typed || creds().token;
    if (!gist || !token) return null;
    return { gistId: gist, token: token };
  }
  function pairString() {
    const p = currentPair();
    if (!p) return '';
    return 'xigai-cfg:' + toB64(JSON.stringify({ gistId: p.gistId, token: p.token }));
  }
  function pairLink() {
    const s = pairString();
    if (!s) return '';
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return '';
    return location.origin + location.pathname + '#synccfg=' + encodeURIComponent(s.slice('xigai-cfg:'.length));
  }
  async function copyText(text) {
    const out = document.getElementById('syncPairOut');
    try {
      await navigator.clipboard.writeText(text);
      if (out) out.hidden = true;
      return true;
    } catch (e) {
      if (out) { out.hidden = false; out.value = text; out.focus(); try { out.select(); } catch (err) { /* 忽略 */ } }
      return false;
    }
  }

  function stripHash() {
    try { history.replaceState(null, '', location.pathname + location.search); }
    catch (e) { try { location.hash = ''; } catch (e2) { /* file:// 可能不允许改地址 */ } }
  }
  function consumeIncoming() {
    let raw = '';
    try {
      const h = location.hash || '';
      if (h.indexOf('#synccfg=') === 0) {
        raw = h.slice('#synccfg='.length);
        stripHash();
      }
    } catch (e) { /* 忽略 */ }
    if (!raw) {
      try { raw = sessionStorage.getItem(PENDING_KEY) || ''; } catch (e) { raw = ''; }
    }
    try { sessionStorage.removeItem(PENDING_KEY); } catch (e) { /* 忽略 */ }
    if (!raw) return false;
    try {
      const cfg = parseCfg(raw);
      storeCreds(cfg.gistId, cfg.token);
      fillForm();
      setMsg('已写入配对配置，正在同步…');
      setStatus('busy');
      return true;
    } catch (e) {
      setMsg('配对配置无法识别');
      return false;
    }
  }

  function exportText() {
    const snap = collect();
    return JSON.stringify({
      kind: 'xigai-progress', v: 1, exportedAt: new Date().toISOString(),
      keys: snap.keys, meta: snap.meta
    }, null, 2);
  }
  function download(name, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function importText(text) {
    const remote = normalize(JSON.parse(text));
    const local = collect();
    const merged = mergeSnaps(local, remote);
    applySnap(merged, true);
    if (configured()) return syncNow();
    return { ok: true, imported: true };
  }
  async function createGist(token) {
    const tok = String(token || '').trim();
    if (!tok) {
      setMsg('请填写 GitHub Token');
      return { ok: false, error: 'missing token' };
    }
    const job = chain.then(() => doCreate(tok));
    chain = job.then(() => {}, () => {});
    return job;
  }
  async function doCreate(tok) {
    setStatus('busy');
    setMsg('正在新建私有 Gist…');
    try {
      const res = await fetch('https://api.github.com/gists', {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + tok,
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28'
        },
        body: JSON.stringify({
          description: 'xigai study progress sync',
          public: false,
          files: { 'xigai-progress.json': { content: '{}' } }
        })
      });
      if (!res.ok) {
        const hint = (res.status === 401 || res.status === 403)
          ? ('请检查 Token 是否勾选 gist 权限（HTTP ' + res.status + '）')
          : ('HTTP ' + res.status);
        if (!configured()) setStatus('need');
        else setStatus('bad');
        setMsg('新建私有 Gist 失败：' + hint);
        return { ok: false, error: hint };
      }
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      const id = data && data.id ? String(data.id).trim() : '';
      if (!id) {
        if (!configured()) setStatus('need');
        else setStatus('bad');
        setMsg('新建私有 Gist 失败：返回里没有 Gist ID');
        return { ok: false, error: 'missing id' };
      }
      storeCreds(id, tok);
      fillForm();
      setMsg('正在双向同步…');
      const r = await doSync();
      if (r && r.ok) setMsg('已为你自动新建私有 Gist 并完成同步');
      return r || { ok: false, error: 'sync' };
    } catch (e) {
      if (!configured()) setStatus('need');
      else setStatus('bad');
      const msg = (e && e.message) ? e.message : '网络异常';
      setMsg('新建私有 Gist 失败：' + msg);
      return { ok: false, error: msg };
    }
  }
  async function saveConfig(gistId, token) {
    const gist = String(gistId || '').trim();
    const tok = String(token || '').trim();
    if (!tok) return { ok: false, error: 'missing token' };
    if (!gist) return createGist(tok);
    storeCreds(gist, tok);
    fillForm();
    setMsg('正在双向同步…');
    const r = await syncNow();
    if (r.ok) setMsg('已保存并完成双向同步');
    return r;
  }
  function disconnect() {
    origRemove(TOKEN_KEY);
    fillForm();
    setStatus('need');
    setMsg('已清除本机 Token');
  }
  function openModal() {
    const modal = document.getElementById('syncModal');
    if (!modal) return;
    fillForm();
    modal.hidden = false;
    document.body.classList.add('sync-open');
    const g = document.getElementById('syncGist');
    if (g) g.focus();
  }
  function closeModal() {
    const modal = document.getElementById('syncModal');
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove('sync-open');
  }

  function bindUI() {
    const btn = document.getElementById('syncBtn');
    const modal = document.getElementById('syncModal');
    if (!btn || !modal) return;
    btn.addEventListener('click', openModal);
    const closeBtn = document.getElementById('syncClose');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !modal.hidden) closeModal();
    });
    modal.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.target.id === 'syncGist' || e.target.id === 'syncToken')) {
        e.preventDefault();
        document.getElementById('syncSave').click();
      }
    });
    let saveLock = false;
    document.getElementById('syncSave').addEventListener('click', () => {
      if (saveLock) return;
      const gistEl = document.getElementById('syncGist');
      const tokenEl = document.getElementById('syncToken');
      const gist = ((gistEl && gistEl.value) || '').trim();
      const typed = ((tokenEl && tokenEl.value) || '').trim();
      const token = typed || creds().token;
      if (!token) { setMsg('请填写 GitHub Token'); return; }
      saveLock = true;
      const btn = document.getElementById('syncSave');
      if (btn) btn.disabled = true;
      const job = gist ? saveConfig(gist, token) : createGist(token);
      Promise.resolve(job).catch(e => {
        setMsg('同步失败：' + ((e && e.message) || '网络异常'));
      }).finally(() => {
        saveLock = false;
        if (btn) btn.disabled = false;
      });
    });
    document.getElementById('syncDisconnect').addEventListener('click', disconnect);
    document.getElementById('syncCopyCfg').addEventListener('click', async () => {
      const s = pairString();
      if (!s) { setMsg('请先填写 Token'); return; }
      const ok = await copyText(s);
      setMsg(ok ? '已复制手机配对配置串' : '无法自动复制，请手动复制下面的配置串');
    });
    const linkBtn = document.getElementById('syncCopyLink');
    if (linkBtn) linkBtn.addEventListener('click', async () => {
      const s = pairLink();
      if (!s) { setMsg(location.protocol === 'http:' || location.protocol === 'https:' ? '请先填写 Token' : '一键链接仅在 http(s) 页面可用'); return; }
      const ok = await copyText(s);
      setMsg(ok ? '已复制手机一键配对链接' : '无法自动复制，请手动复制下面的链接');
    });
    document.getElementById('syncPairApply').addEventListener('click', () => {
      try {
        const cfg = parseCfg(document.getElementById('syncPair').value);
        storeCreds(cfg.gistId, cfg.token);
        fillForm();
        setMsg('已配对，正在同步…');
        syncNow().then(r => { if (r.ok) setMsg('配对完成，已双向同步'); });
      } catch (e) { setMsg('配置串无法识别'); }
    });
    document.getElementById('syncExport').addEventListener('click', () => {
      download('xigai-progress.json', exportText());
      setMsg('已导出进度 JSON（不含 Token）');
    });
    const file = document.getElementById('syncFile');
    document.getElementById('syncImport').addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        importText(String(reader.result || '')).then(r => {
          if (r && r.ok === false && !r.imported) setMsg('已合并，但云同步失败：' + (r.error || ''));
          else setMsg('已导入并合并');
        }).catch(() => setMsg('无法识别这份进度文件'));
      };
      reader.readAsText(f);
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!configured()) return;
    const last = +(localStorage.getItem(LAST_KEY) || 0);
    if (Date.now() - last < VISIBLE_GAP_MS) return;
    syncNow();
  });

  function boot() {
    if (booted) return Promise.resolve({ ok: false, error: 'booted' });
    booted = true;
    if (configured()) { setStatus('busy'); return syncNow(); }
    setStatus('need');
    return Promise.resolve({ ok: false, error: 'unconfigured' });
  }
  function armBoot() {
    if (document.readyState === 'loading' || document.readyState === 'interactive')
      document.addEventListener('DOMContentLoaded', () => { boot(); });
  }

  takeSnapshots();
  const paired = consumeIncoming();
  bindUI();
  fillForm();
  if (paired || configured()) setStatus('busy');
  else setStatus('need');
  armBoot();

  window.XigaiSync = {
    KEYS: ALL.slice(),
    boot: boot,
    syncNow: syncNow,
    saveConfig: saveConfig,
    createGist: createGist,
    disconnect: disconnect,
    exportText: exportText,
    importText: importText,
    pairString: pairString,
    pairLink: pairLink,
    parseCfg: parseCfg,
    merge: mergeSnaps,
    bindApp: function (api) {
      reloadApp = api && api.reload;
      if (pendingReload && reloadApp) {
        pendingReload = false;
        try { reloadApp(); } catch (e) { /* 忽略 */ }
      }
    }
  };
})();
