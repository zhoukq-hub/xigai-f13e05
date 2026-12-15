/* 习概 · 画重点 */
(() => {
  const M = window.MAP;
  const FIXDATA = window.FIX || { fixed: [], unsure: [], stats: {} };
  const CONF = window.CONFUSE || { lex: [], traps: [], paras: [] };
  const PTS = M.points;

  const SRC = [
    ['K', '考研机构', 'k'], ['X', '学姐2024', 'x'], ['W', '网课录音', 'w'],
    ['P', '外校押题', 'p'], ['M', 'momofish', 'm']
  ];
  const SRCNAME = Object.fromEntries(SRC.map(([k, n]) => [k, n]));

  let tierMode = 'S';

  // 背诵打卡（本机 localStorage）
  let DONE = {};
  try { DONE = JSON.parse(localStorage.getItem('xigai.done') || '{}') || {}; } catch (e) { DONE = {}; }
  function saveDone() { try { localStorage.setItem('xigai.done', JSON.stringify(DONE)); } catch (e) {} }
  function doneN(list) { return list.filter(p => DONE[p.id]).length; }
  function updateProg() {
    const el = document.getElementById('prog'); if (!el) return;
    const s = PTS.filter(p => p.tier === 'S');
    el.innerHTML = `必背 <b>${doneN(s)}</b> / ${s.length}`;
  }
  const allows = t => tierMode === 'all' ||
    (tierMode === 'S' && t === 'S') ||
    (tierMode === 'SA' && (t === 'S' || t === 'A')) ||
    (tierMode === 'SAB' && t !== 'C');

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* 在 text 中定位 quote（先精确，再最长公共子串），返回 [开, 闭) */
  function locate(text, quote) {
    if (!quote || !text) return null;
    let i = text.indexOf(quote);
    if (i >= 0) return [i, i + quote.length];
    const a = text, b = quote, n = a.length, m = b.length;
    if (n * m > 20000) return null;
    let best = 0, bi = 0;
    let prev = new Array(m + 1).fill(0), cur = new Array(m + 1).fill(0);
    for (let i2 = 1; i2 <= n; i2++) {
      for (let j = 1; j <= m; j++) {
        cur[j] = a[i2 - 1] === b[j - 1] ? prev[j - 1] + 1 : 0;
        if (cur[j] > best) { best = cur[j]; bi = i2; }
      }
      [prev, cur] = [cur, prev]; cur.fill(0);
    }
    if (best >= 6) return [bi - best, bi];
    if (best >= 4 && best / quote.length >= 0.45) return [bi - best, bi];
    return null;
  }

  let MEMO = false;
  function marked(text, quote) {
    const loc = locate(text, quote);
    if (!loc) return esc(text);
    const [s, e] = loc;
    const cls = MEMO ? 'rd' : 'hl';
    return esc(text.slice(0, s)) + '<mark class="' + cls + '">' + esc(text.slice(s, e)) + '</mark>' + esc(text.slice(e));
  }

  function chipsHtml(p) {
    return SRC.filter(([k]) => (p.n[k] || 0) > 0)
      .map(([k, , cls]) => `<span class="c ${cls}">${SRCNAME[k]} ${p.n[k]}</span>`).join('')
      + (p.tSig >= 1.2 ? `<span class="c t">教材特征 ${p.tSig}</span>` : '');
  }

  function evHtml(p) {
    let h = p.q ? `<div class="quote">教材原句：${esc(p.q)}</div>` : '';
    for (const [k, name] of SRC) {
      const list = p.ev[k];
      if (!list || !list.length) continue;
      h += `<div class="ev-src"><h4>${name} 命中<b>${p.n[k]}</b></h4><ul>`;
      for (const it of list) {
        let meta = '';
        if (k === 'K') meta = `<span class="meta">${esc(it.ty)} 第${it.no}题 · 答案 ${esc(it.a)}</span>`;
        if (k === 'X') meta = `<span class="meta">${esc(it.item || '')}${it.tags && it.tags.length ? ' · ' + esc(it.tags.join('/')) : ''}</span>`;
        if (k === 'W') meta = `<span class="meta">${esc(it.c)}</span>`;
        if (k === 'M') meta = `<span class="meta">${esc(it.ty)} · 答案 ${esc(it.a)}</span>`;
        h += `<li>${esc(it.t)}${meta}</li>`;
      }
      h += '</ul></div>';
    }
    return h;
  }

  function ptHtml(p) {
    const id = 'p' + String(p.id).replace(/[^\w-]/g, '');
    return `<div class="pt${DONE[p.id] ? ' ok' : ''}" data-t="${p.tier}" id="${id}">
      <div class="mark" title="${p.tier} 档 · 得分 ${p.sc} · 章内第 ${p.rk}/${p.cs}">${p.tier === 'S' ? 'S' : ''}</div>
      <div>
        <div class="tx">${marked(p.tx, p.q)}</div>
        <div class="row2">
          <div class="chips">${chipsHtml(p)}</div>
          <button class="dk${DONE[p.id] ? ' on' : ''}" data-k="${esc(p.id)}" title="标记已背（存在本机）">${DONE[p.id] ? '已背' : '背'}</button>
          <button class="toggle" data-x="${id}">证据 ▾</button>
        </div>
        <div class="ev">${evHtml(p)}</div>
      </div>
    </div>`;
  }

  function groupBySec(list) {
    const g = new Map();
    for (const p of list) {
      if (!g.has(p.sec)) g.set(p.sec, { title: p.secT, subs: new Map() });
      const s = g.get(p.sec);
      const k = p.sub || '';
      if (!s.subs.has(k)) s.subs.set(k, []);
      s.subs.get(k).push(p);
    }
    return g;
  }

  function secsHtml(list) {
    let h = '';
    for (const [, s] of groupBySec(list)) {
      const n = [...s.subs.values()].reduce((a, b) => a + b.length, 0);
      h += `<section class="sec"><div class="sec-h"><h3>${esc(s.title)}</h3><span class="n">${n} 个考点</span></div>`;
      for (const [sub, arr] of s.subs) {
        if (sub) h += `<div class="sub-h">${esc(sub)}</div>`;
        h += arr.map(ptHtml).join('');
      }
      h += '</section>';
    }
    return h || '<div class="empty">该档位本章没有考点，换个档位看看。</div>';
  }

  const main = document.getElementById('main');
  const rail = document.getElementById('rail');
  let view = { kind: 'MAP', key: 'MAP' };

  function chapterPoints(key) {
    return PTS.filter(p => p.ck === key && allows(p.tier))
      .sort((a, b) => a.sec.localeCompare(b.sec) || a.rk - b.rk);
  }

  function renderChapter(key) {
    const ch = M.chapters.find(c => c.key === key);
    const list = chapterPoints(key);
    const c = ch.cnt;
    main.innerHTML = `
      <h2 class="ch">${esc(ch.no)}</h2>
      <div class="ch-meta">共 <b>${ch.total}</b> 个考点 · S 档 <b>${c.S}</b> 个${ch.total > 40 ? '，先把 S 档过一遍' : ''} · <a href="#SUM" data-sum="${esc(key)}" class="jump">▤ 本章模块速记 ▸</a></div>
      <div class="ov">
        <div class="box s"><b>${c.S}</b><span>S · 必背</span></div>
        <div class="box"><b>${c.A}</b><span>A · 重点</span></div>
        <div class="box"><b>${c.B}</b><span>B · 了解</span></div>
        <div class="box"><b>${c.C}</b><span>C · 扫读</span></div>
      </div>
      ${secsHtml(list)}`;
    window.scrollTo({ top: 0 });
  }

  function renderS() {
    const rows = PTS.filter(p => p.tier === 'S').sort((a, b) =>
      M.chapters.findIndex(c => c.key === a.ck) - M.chapters.findIndex(c => c.key === b.ck) || a.rk - b.rk);
    let h = `<h2 class="ch">S 档总表</h2>
      <div class="ch-meta">全站 <b>${rows.length}</b> 个 S 档考点 · 按章节顺序 · 这就是考前最后一遍</div>`;
    let cur = null, cnt = {};
    rows.forEach(p => cnt[p.ch] = (cnt[p.ch] || 0) + 1);
    for (const p of rows) {
      if (p.ch !== cur) {
        cur = p.ch;
        h += `<div class="sec-h" style="margin-top:26px"><h3>${esc(p.ch)}</h3><span class="n">${cnt[p.ch]} 个</span></div>`;
      }
      h += ptHtml(p);
    }
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }

  /* ---------- 错题台 ---------- */
  function kysLine(f) {
    const k = f.kys;
    if (!k || !k.ans) return '';
    const a = (k.ans || '').toUpperCase().replace(/[^A-D]/g, '');
    const b = (f.new || '').toUpperCase().replace(/[^A-D]/g, '');
    if (a === b) return `<div class="fx-k same">考研机构同题答案也是 ${esc(f.new)}，与课本一致。</div>`;
    return `<div class="fx-k diff">考研机构同题写的是 <b>${esc(k.ans)}</b>——和课本不一致。做题遇到这种，按老师的口径答，别照抄机构答案。</div>`;
  }

  function renderFix() {
    const F = FIXDATA.fixed, U = FIXDATA.unsure;
    const okN = FIXDATA.stats.ok || 0;
    let h = `<h2 class="ch">错题台 · momofish 已校</h2>
      <div class="ch-meta">逐题拿课本核过：<b>${okN}</b> 题答案无误 · <b>${F.length}</b> 题答案有误已改 · <b>${U.length}</b> 题教材没写清，标为存疑</div>`;
    if (!F.length) {
      h += `<div class="empty">目前审校过的章节里没有发现错答案。</div>`;
    }
    for (const f of F) {
      h += `<div class="fx">
        <div class="fx-h"><span class="tag ch-t">${esc(f.ch)}</span><span class="tag">${esc(f.ty)}</span>
          <span class="ans old">原答案 ${esc(f.old)}</span><span class="arrow">→</span><span class="ans new">应为 ${esc(f.new)}</span></div>
        <div class="fx-q">${esc(f.stem)}</div>
        ${f.opts && f.opts.length ? `<ol class="fx-o">${f.opts.map(o => `<li>${esc(o)}</li>`).join('')}</ol>` : ''}
        ${f.quote ? `<div class="quote">课本原句：${esc(f.quote)}</div>` : ''}
        ${kysLine(f)}
        ${f.note ? `<div class="fx-n">${esc(f.note)}</div>` : ''}
      </div>`;
    }
    if (U.length) {
      h += `<h3 class="fx-t">存疑 · 课本没说死，考到按老师口径</h3>`;
      for (const u of U) {
        h += `<div class="fx unsure">
          <div class="fx-h"><span class="tag ch-t">${esc(u.ch)}</span><span class="tag">${esc(u.ty)}</span>
            <span class="ans">题库答案 ${esc(u.ans)}</span></div>
          <div class="fx-q">${esc(u.stem)}</div>
          ${u.opts && u.opts.length ? `<ol class="fx-o">${u.opts.map(o => `<li>${esc(o)}</li>`).join('')}</ol>` : ''}
          ${u.note ? `<div class="fx-n">${esc(u.note)}</div>` : ''}
        </div>`;
      }
    }
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }

  /* ---------- 易混对照 ---------- */
  function renderConfuse() {
    let h = `<h2 class="ch">易混对照</h2>
      <div class="ch-meta">命题人下套就下在这些词上：句子长得几乎一样，只差一个词</div>`;
    h += `<h3 class="fx-t">高频词对速查</h3><div class="lex">`;
    for (const [a, b, ra, rb, tip] of CONF.lex) {
      h += `<div class="lex-i">
        <div class="lex-t"><span class="w1">${esc(a)}</span><span class="vs">vs</span><span class="w2">${esc(b)}</span></div>
        <div class="lex-r"><b>${esc(a)}</b>：${esc(ra)}</div>
        <div class="lex-r"><b>${esc(b)}</b>：${esc(rb)}</div>
        <div class="lex-tip">${esc(tip)}</div>
      </div>`;
    }
    h += `</div>`;
    if (CONF.paras.length) {
      h += `<h3 class="fx-t">课本里成对的句子 · 只差一个词</h3><div class="pairs">`;
      for (const p of CONF.paras) {
        h += `<div class="pair">
          <div class="pr"><span class="tier-dot ${p.tier ? p.tier[0] : ''}">${p.tier ? p.tier[0] : ''}</span>${esc(p.right)}</div>
          <div class="pr"><span class="tier-dot ${p.tier ? p.tier[1] : ''}">${p.tier ? p.tier[1] : ''}</span>${esc(p.wrong)}</div>
          <div class="pr-m">${esc(p.ch)} · 相似度 ${p.sim}</div>
        </div>`;
      }
      h += `</div>`;
    }
    if (CONF.traps.length) {
      h += `<h3 class="fx-t">考研机构题里的真陷阱 · 正确项 vs 干扰项</h3><div class="pairs">`;
      for (const t of CONF.traps) {
        h += `<div class="pair">
          <div class="pr ok">✓ ${esc(t.right)}</div>
          <div class="pr no">✗ ${esc(t.wrong)}</div>
          <div class="pr-m">${esc(t.ch)}${t.stem ? ' · ' + esc(t.stem) : ''}</div>
        </div>`;
      }
      h += `</div>`;
    }
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }

  /* ---------- 总图（重点地图） ---------- */
  const OV = window.OVERVIEW || { stat: {}, blocks: [], chapters: [], themes: [], routes: [] };

  function goChapter(key) {
    view = { kind: 'ch', key: key };
    document.getElementById('q').value = '';
    render();
    window.scrollTo({ top: 0 });
  }

  function tierBar(c) {
    const tot = c.S + c.A + c.B + c.C || 1;
    const seg = [['S', c.S], ['A', c.A], ['B', c.B], ['C', c.C]];
    return `<div class="mp-bar" title="S ${c.S} · A ${c.A} · B ${c.B} · C ${c.C}">` +
      seg.map(([t, n]) => `<i data-t="${t}" style="width:${(n / tot * 100).toFixed(2)}%"></i>`).join('') +
      `</div>`;
  }

  function mpChapter(c) {
    const badges = [];
    if (c.fixed) badges.push(`<span class="mp-bd fix">改判 ${c.fixed}</span>`);
    if (c.confuse) badges.push(`<span class="mp-bd conf">易混 ${c.confuse}</span>`);
    if (c.unsure >= 8) badges.push(`<span class="mp-bd unsure">存疑 ${c.unsure}</span>`);
    const dup = c.no === c.title;
    return `<div class="mp-ch" data-go="${esc(c.key)}">
      <div class="mp-chh">
        <span class="mp-cno">${esc(c.no)}</span>
        ${dup ? '' : `<span class="mp-ct">${esc(c.title)}</span>`}
        <span class="mp-cn">${c.total} 考点</span>
      </div>
      <p class="mp-gist">${esc(c.gist)}</p>
      ${tierBar(c)}
      <div class="mp-cmeta">
        <span>${c.nSec} 节 · ${c.nSub} 小节</span>
        <span class="mp-ins"><b>S ${c.S}</b> · A ${c.A} · B ${c.B} · C ${c.C}</span>
      </div>
      <ul class="mp-top">
        ${c.topS.map(p => `<li data-pt="${esc(p.id)}" data-ck="${esc(c.key)}" data-t="${esc(p.tier || 'S')}">
          <i>${esc(p.tier || 'S')}</i><span>${esc(p.tx)}</span></li>`).join('')}
      </ul>
      <div class="mp-secs">${c.secs.filter(s => s !== c.no && s !== c.title).map(s => `<em>${esc(s)}</em>`).join('')}</div>
      ${badges.length ? `<div class="mp-bds">${badges.join('')}</div>` : ''}
    </div>`;
  }

  function renderMap() {
    const st = OV.stat || {};
    let h = `<h2 class="ch">总图 · 一张纸看完这门课</h2>
      <div class="ch-meta">先看骨架（六段）→ 再看每章一句话和它最该背的 3 条 → 最后用十条主线把散点串成线</div>`;

    h += `<div class="mp-stat">
      <div><b>${st.chapters || 0}</b><span>章</span></div>
      <div><b>${st.subs || 0}</b><span>小节</span></div>
      <div><b>${st.points || 0}</b><span>考点</span></div>
      <div class="s"><b>${st.S || 0}</b><span>S 必背</span></div>
      <div><b>${st.subj || 0}<i>/${st.subjmc || 0}</i></b><span>大题 / 多选</span></div>
      <div><b>${st.fixed || 0}</b><span>改判</span></div>
      <div><b>${st.exam || 0}</b><span>可出题</span></div>
    </div>`;

    h += `<div class="mp-lede">这门课是「一条主线 + 一个布局」：新时代坚持和发展中国特色社会主义是总论，中国式现代化是总任务，
      党的全面领导和以人民为中心是价值原点，五位一体是展开，安全与军队是保障，全面从严治党是收口。
      下面六段就是课本的顺序，考试按这个顺序出题。</div>`;

    h += `<div class="mp-rail">${OV.blocks.map((b, i) =>
      `<a data-anchor="${esc(b.id)}"><i>${String(i + 1).padStart(2, '0')}</i>${esc(b.name)}</a>`).join('')}</div>`;

    for (let i = 0; i < OV.blocks.length; i++) {
      const b = OV.blocks[i];
      const chs = b.chs.map(k => OV.chapters.find(c => c.key === k)).filter(Boolean);
      const nP = chs.reduce((a, c) => a + c.total, 0);
      const nS = chs.reduce((a, c) => a + c.S, 0);
      h += `<section class="mp-bk" id="${esc(b.id)}">
        <div class="mp-bh">
          <span class="mp-bi">${String(i + 1).padStart(2, '0')}</span>
          <div><h3>${esc(b.name)}</h3><div class="mp-bq">${esc(b.q)}</div></div>
          <span class="mp-bn">${chs.length} 章 · ${nP} 考点 · <b>S ${nS}</b></span>
        </div>
        <p class="mp-note">${esc(b.note)}</p>
        <div class="mp-chs">${chs.map(mpChapter).join('')}</div>
      </section>`;
    }

    h += `<h3 class="mp-t">十条主线 · 散在各章，考大题时是一条现成的论证链</h3>`;
    h += `<div class="mp-thms">`;
    for (const t of OV.themes) {
      h += `<div class="mp-th">
        <div class="mp-th-h"><b>${esc(t.k)}</b><span>穿过 ${t.all} 章</span></div>
        <p class="mp-why">${esc(t.why)}</p>
        <div class="mp-chips">${t.items.map(it =>
          `<a data-go="${esc(it.key)}" data-t="${esc(it.tier)}"><b>${esc(it.no)}</b>${it.n}</a>`).join('')}</div>
        <div class="mp-best">${t.items[0] ? `<span data-pt="${esc(t.items[0].id)}" data-ck="${esc(t.items[0].key)}">${esc(t.items[0].tx)}</span>` : ''}</div>
      </div>`;
    }
    h += `</div>`;

    h += `<h3 class="mp-t">三条路线 · 按你剩的时间选</h3>
      <div class="mp-rts">`;
    for (const r of OV.routes) {
      h += `<div class="mp-rt">
        <div class="mp-rt-h">${esc(r.when)}</div>
        <div class="mp-rt-l">${r.links.map(x => `<span>${esc(x)}</span>`).join('')}</div>
        <p>${esc(r.how)}</p>
        <a class="mp-go" data-go2="${esc(r.go)}">开始 ▸</a>
      </div>`;
    }
    h += `</div>
      <p class="fine mp-fine">数字全部来自站点现有数据（${OV.built || ''} 重算）：四档＝六源命中强度，不等于考试概率；改判 4 题是题库与课本打架的地方。</p>`;

    main.innerHTML = h;
    main.querySelectorAll('.mp-rail a').forEach(a => a.addEventListener('click', () => {
      const el = document.getElementById(a.dataset.anchor);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 58, behavior: 'smooth' });
    }));
    window.scrollTo({ top: 0 });
  }

  /* ---------- 说明 ---------- */
  function renderAbout() {
    const st = FIXDATA.stats;
    const courses = (M.courses || []).map(c => `<li>${esc(c.a || c.k)}　<span class="fine">${esc(c.k)}</span></li>`).join('');
    main.innerHTML = `<h2 class="ch">这份重点是怎么画出来的</h2>
      <div class="about">
      <p><b>一句话</b>：先用 1575 条课本考点当骨架，再拿六个来源去「撞」——撞得越多的考点，越可能是命题点。</p>
      <h4>几个页面怎么用</h4>
      <ul>
        <li><b>◱ 总图</b>——第一遍先看这页：六段骨架知道课怎么排，每章一句话知道这章在讲什么，十条主线把散在各章的句子串成论证链。还剩几小时就看这页</li>
        <li><b>按章过</b>——平时顺着课本走，先在顶栏选「只看 S」，一晚上能过完一章</li>
        <li><b>★ S 档总表</b>——考前一天只看这张表，124 条</li>
        <li><b>✍ 大题本</b>——45 道简答 / 材料分析，先背框架（第一、第二、第三），再填词</li>
        <li><b>☑ 大题多选</b>——期末只考单选多选，所以把 54 道主观题的采分点做成多选题：正确项就是本题采分点，干扰项取同章别的题。漏一点就漏一分，全选对才满分；打印出来是一张卷子，答案在最后一页</li>
        <li><b>✎ 出卷</b>——18 章 × 四档的矩阵，想练哪几格勾哪几格（第一章 S、第二章 A 这样混着勾也行），出来就是一张卷子。题目按考点现生成：挖空、整句判断、按子目归类，所以每一档都有题；交卷后按章、按档给分，错题带解析</li>
        <li><b>✎ 错题台</b>——题库与课本打架的题都在这里，标了机构怎么写的</li>
        <li><b>⚖ 易混对照</b>——考前 20 分钟扫一遍，防「最本质特征 / 最大优势」这种坑</li>
      </ul>
      <p class="fine">顶栏「默写」打开后，所有荧光笔会被灰块盖住，点一下揭开一条，用来自测。</p>
      <p class="fine">每条考点右边有「背」按钮，点一下变「已背」，顶栏会显示 必背 x/124。进度只存在你本机浏览器里，不上传；换浏览器或清缓存会清空。</p>
      <h4>六个来源</h4>
      <ul>
        <li><b>课本</b>（高教版）——唯一裁判，每条考点都有原句</li>
        <li><b>考研机构习题</b>——516 道客观题 + 45 道主观题，答案来自机构的答案表</li>
        <li><b>学姐 2024 资料</b>——43 页 4.7 万字的整理稿</li>
        <li><b>网课录音转写</b>——5 门课、21.6 万字，老师反复念的句子</li>
        <li><b>外校押题</b>——371 个押题点</li>
        <li><b>momofish 题库</b>——1504 题。分三种核法：<b>逐题核</b>（人工/代理逐条对课本）、<b>自动分诊</b>（正确选项文字在教材里成句出现，判定为过）、<b>待核</b>（证据不足，暂按原答案）。页脚有实时进度</li>
      </ul>
      <h4>四档怎么来的</h4>
      <p>每个考点算出「命中分」＝考研机构×3、网课×2、学姐×2、押题×1.5、momofish×1（各封顶 3 次），再加上教材特征分（带年份、带书名号、带「最/根本/首要/唯一」这类词）。按全站排名切四刀：</p>
      <ul>
        <li><b>S</b>（前 8%）——必背，考前最后一遍就背这些</li>
        <li><b>A</b>（前 25%）——重点，选择题高发区</li>
        <li><b>B</b>（前 55%）——了解，见过能认出来</li>
        <li><b>C</b>——扫读，别花时间</li>
      </ul>
      <h4>三条边界，说清楚</h4>
      <ul>
        <li>四档是<b>六源命中强度</b>，不是考试概率。押题资料本身就有偏好，网课老师也有偏好。</li>
        <li>网课是机器转写，同音字错误多；证据里给的是原句，<b>自己判断</b>，别当标准答案。</li>
        <li>错题台只代表「课本这么写」。老师上课口径与课本不一致时，期末按老师口径。</li>
        <li>「自动分诊」不等于逐题核过：它只证明正确选项的文字在教材里出现过，不证明其他选项是错的。真在意某道题，展开看证据。</li>
      </ul>
      <h4>网课来源</h4>
      <ul>${courses}</ul>
      <p class="fine">数据构建 ${esc(M.built || '')} · 题库 1504 题已全部过一遍：逐题核 <b>${(st.ok || 0) + (st.wrong || 0) + (st.unsure || 0)}</b> 题（改判 <b>${st.wrong || 0}</b> 题、存疑 ${st.unsure || 0} 题）、自动分诊 <b>${st['自动分诊通过'] || 0}</b> 题</p>
      </div>`;
    window.scrollTo({ top: 0 });
  }

  /* ---------- 模块速记 ---------- */
  const SUM = window.SUM || { chapters: [], n: 0 };
  const SUMFIX = window.SUMFIX || {};

  function sumChapter(key) {
    const c = SUM.chapters.find(x => x.key === key);
    if (!c) return '<div class="empty">这一章的小节速记还没生成。</div>';
    let h = `<h2 class="ch">${esc(c.no)} · 模块速记</h2>
      <div class="ch-meta">${esc(c.title)} · <b>${c.secs.reduce((a, s) => a + s.subs.length, 0)}</b> 个小节的知识清单：一句话主旨 + 逻辑骨架 + 必背句 + 术语 + 易错</div>`;
    h += `<div class="sum-ov"><div class="sum-ov-h">本章提纲 · 点一下跳过去</div><ol>`;
    for (const s of c.secs) {
      h += `<li><b>${esc(s.title)}</b>`;
      h += '：' + s.subs.map(x =>
        `<a href="#${encodeURIComponent(x.task)}" data-jump="${esc(x.task)}">${esc(x.sub.replace(/^[一二三四五六七八九十]+、/, ''))}</a>`).join(' · ');
      h += '</li>';
    }
    h += `</ol></div>`;
    for (const s of c.secs) {
      h += `<section class="ss"><div class="ss-h"><h3>${esc(s.title)}</h3>
        <span class="ss-x">${s.subs.length} 个小节 · <b>${s.subs.reduce((a, x) => a + x.keys.length, 0)}</b> 条必背句</span></div>`;
      for (const x of s.subs) h += subHtml(x);
      h += `</section>`;
    }
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }

  function subHtml(x) {
    const nb = x.keys.filter(k => k.tier === 'S' || k.tier === 'A').length;
    let h = `<div class="sc" id="${esc(x.task)}">
      <div class="sc-l">
        <div class="sc-t">${esc(x.sub)}</div>
        <p class="sc-core">${esc(x.core)}</p>`;
    if (x.frame) {
      h += `<div class="sc-frame">`;
      x.frame.split(/→|->|➔/).map(s => s.trim()).filter(Boolean).forEach((s, i, arr) => {
        h += `<i>${esc(s)}</i>` + (i < arr.length - 1 ? '<em>→</em>' : '');
      });
      h += `</div>`;
    }
    h += `<ul class="sc-k">`;
    for (const k of x.keys) {
      h += `<li data-t="${esc(k.tier)}"><span class="kt">${esc(k.t)}</span><span class="kq">${marked(k.q, k.q)}</span></li>`;
    }
    h += `</ul>`;
    if (x.trap) h += `<div class="sc-trap"><b>易错 </b>${esc(x.trap)}</div>`;
    if (x.conf) h += `<div class="sc-conf"><b>考法 </b>${esc(x.conf)}</div>`;
    // 默认展示「必背」，个别小节想只留几条时用 SUMFIX 里登记的高亮 id
    h += `</div><div class="sc-side"><div class="sc-side-h">术语</div>`;
    for (const t of x.terms) h += `<div class="sc-tm"><b>${esc(t.w)}</b><span>${esc(t.d)}</span></div>`;
    h += `<div class="sc-n">本小节 ${x.keys.length} 条必背（S/A ${nb} 条）· <a data-full="${esc(x.task)}">看全部考点 ▸</a></div>`;
    h += `</div></div>`;
    return h;
  }

  function renderSumFirst() {
    const c = SUM.chapters[0];
    sumChapter(c ? c.key : 'intro');
  }
  /* ---------- 大题本 ---------- */
  function renderSubj() {
    const D = window.SUBJ || { chapters: [], n: 0 };
    let h = `<h2 class="ch">大题本 · 考研机构主观题</h2>
      <div class="ch-meta">共 <b>${D.n}</b> 道简答 / 材料分析，答案取自机构题库的【解析】。期末论述和材料题多半从这里变形，先背框架再填词。</div>`;
    for (const c of D.chapters) {
      h += `<h3 class="sj-c">${esc(c.ch)}</h3>`;
      for (const q of c.items) {
        const long = q.stem.length > 150;
        h += `<div class="sj">
          <div class="sj-h"><span class="tag">${esc(q.ty)}</span></div>
          ${long
            ? `<details class="sj-q"><summary>题目 + 材料（点击展开）</summary><div class="sj-t">${esc(q.stem)}</div></details>`
            : `<div class="sj-t">${esc(q.stem)}</div>`}
          <details class="sj-a"><summary>看答案</summary><div class="sj-t sj-an">${esc(q.ans)}</div></details>
        </div>`;
      }
    }
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }

  /* ---------- 大题 · 多选版 ---------- */
  /* 期末只考单选 + 多选。简答按点给分、多选按选项给分，
     所以采分点就是正确选项；干扰项取同章其它题的采分点。 */
  const LETTERS = 'ABCDEFGH';
  let MC = {};
  try { MC = JSON.parse(localStorage.getItem('xigai.subjmc') || '{}') || {}; } catch (e) { MC = {}; }
  function saveMC() { try { localStorage.setItem('xigai.subjmc', JSON.stringify(MC)); } catch (e) {} }
  function mcTally() {
    let done = 0, full = 0, got = 0, tot = 0;
    for (const id in MC) {
      const s = MC[id];
      if (!s || !s.done) continue;
      done++; if (s.miss === 0 && s.bad === 0) full++;
      got += s.got || 0; tot += s.tot || 0;
    }
    return { done, full, got, tot };
  }

  function mcCard(q, num) {
    const st = MC[q.id] || {};
    const cls = i => {
      if (!st.done) return st.sel && st.sel.indexOf(i) >= 0 ? 'sel' : '';
      const ok = q.opts[i].ok;
      const on = (st.sel || []).indexOf(i) >= 0;
      return ok ? (on ? 'ok' : 'miss') : (on ? 'bad' : 'off');
    };
    let h = `<div class="mc" id="mc-${esc(q.id)}" data-id="${esc(q.id)}">
      <div class="mc-h"><span class="mc-idx">${num}</span><span class="tag">${esc(q.ty)}</span>
        <span class="mc-n">${q.n} 个采分点</span></div>
      <div class="mc-t">${esc(q.stem)}</div>`;
    if (q.lead) h += `<div class="mc-lead">${esc(q.lead)}</div>`;
    h += `<ul class="mc-o">`;
    for (let i = 0; i < q.opts.length; i++) {
      const o = q.opts[i];
      h += `<li class="${cls(i)}" data-o="${i}"><i>${LETTERS[i]}</i><span>${esc(o.l)}</span></li>`;
    }
    h += `</ul>`;
    if (st.done) {
      const ok = st.miss === 0 && st.bad === 0;
      h += `<div class="mc-f done ${ok ? 'win' : ''}">
        <b>${ok ? '全对' : (st.bad ? '选错了' : '漏选')}</b>
        <span>采分点 <b>${st.got}</b> / ${st.tot}${st.miss ? ` · 漏 ${st.miss}` : ''}${st.bad ? ` · 多选 ${st.bad} 项` : ''}</span>
        <em>正解 ${esc(q.ans)}</em>
        <button class="mc-rs">重做</button>
      </div>`;
    } else {
      const n = (st.sel || []).length;
      h += `<div class="mc-f"><button class="mc-go"${n ? '' : ' disabled'}>对答案${n ? `（已选 ${n}）` : ''}</button>
        <span class="mc-tip">多选题：漏一个采分点就是漏一个分，全选对才满分</span></div>`;
    }
    h += `</div>`;
    return h;
  }

  function findMC(id) {
    const D = window.SUBJMC || { chapters: [] };
    for (const c of D.chapters) for (const q of c.items) if (q.id === id) return q;
    return null;
  }

  function renderSubjMC() {    const D = window.SUBJMC || { chapters: [], n: 0 };
    const t = mcTally();
    let h = `<h2 class="ch">大题本 · 多选版</h2>
      <div class="ch-meta">期末只考单选和多选，简答题按点给分、多选题按选项给分，所以把 <b>${D.n}</b> 道主观题的采分点做成了多选题：
      正确选项就是本题的采分点，干扰项是同一章其它题的采分点。<b>漏一个点就是漏一个分</b>，全选对才满分。</div>
      <div class="mc-bar"><span>已做 <b>${t.done}</b> / ${D.n}</span>
        <span>全对 <b>${t.full}</b></span>
        <span>采分点 <b>${t.tot ? Math.round(t.got / t.tot * 100) : 0}%</b>（${t.got} / ${t.tot}）</span>
        <a class="mc-jump" data-go2="SUBJ">原版大题本（带整段答案）▸</a></div>`;
    let no = 0;
    const key = [];
    for (const c of D.chapters) {
      h += `<h3 class="sj-c">${esc(c.ch)}</h3>`;
      for (const q of c.items) { key.push(esc(q.ans)); h += mcCard(q, ++no); }
    }
    /* 打印时才出现的答案页：屏幕上藏起来，免得边做边看 */
    h += `<div class="mc-key"><h3>答案</h3><ol>${key.map((a, i) =>
      `<li><i>${i + 1}</i>${a}</li>`).join('')}</ol></div>`;
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }

  /* ---------- 按章 × 档 出卷 ---------- */
  const EX = window.EXAM || { chapters: [], questions: [], tiers: ['S', 'A', 'B', 'C'], stat: {} };
  const EXTIERS = EX.tiers || ['S', 'A', 'B', 'C'];
  const EXQ = {};
  (EX.questions || []).forEach(q => { EXQ[q.id] = q; });
  const EXORDER = {};
  (EX.chapters || []).forEach((c, i) => { EXORDER[c.key] = i; });

  let EXCFG = { sel: {}, per: 0, ty: 'all', v: 2 };
  try {
    const s = JSON.parse(localStorage.getItem('xigai.exam.cfg') || 'null');
    // v1 的默认值是「每格 2 题」，会把人勾好的格子悄悄截断；
    // 老记录如果是那个默认值，直接迁移成「全出」，免得继续误会。
    if (s && !s.v) { s.per = 0; s.v = 2; }
    if (s && s.sel) EXCFG = Object.assign(EXCFG, s);
  } catch (e) { }
  const exSaveCfg = () => {
    try { localStorage.setItem('xigai.exam.cfg', JSON.stringify(EXCFG)); } catch (e) { }
  };

  let EXPAPER = null;
  try { EXPAPER = JSON.parse(localStorage.getItem('xigai.exam.paper') || 'null'); } catch (e) { EXPAPER = null; }
  let EXANS = {};
  try { EXANS = JSON.parse(localStorage.getItem('xigai.exam.ans') || '{}') || {}; } catch (e) { EXANS = {}; }
  let EXGRADED = false;
  const exSavePaper = () => {
    try {
      localStorage.setItem('xigai.exam.paper', JSON.stringify(EXPAPER));
      localStorage.setItem('xigai.exam.ans', JSON.stringify(EXANS));
    } catch (e) { }
  };

  function exCellOf(ch, t) {
    const c = (EX.chapters || []).find(x => x.key === ch);
    return c && c.tiers ? (c.tiers[t] || null) : null;
  }
  function exAvail(cell) {
    if (!cell) return 0;
    if (EXCFG.ty === '单选') return cell.single || 0;
    if (EXCFG.ty === '多选') return cell.multi || 0;
    return cell.n || 0;
  }
  function exSelList() {
    const out = [];
    for (const k in EXCFG.sel) {
      if (!EXCFG.sel[k]) continue;
      const p = k.split('|');
      out.push([p[0], p[1]]);
    }
    out.sort((a, b) => (EXORDER[a[0]] - EXORDER[b[0]]) || (EXTIERS.indexOf(a[1]) - EXTIERS.indexOf(b[1])));
    return out;
  }
  function exShuffleArr(a) {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = b[i]; b[i] = b[j]; b[j] = tmp;
    }
    return b;
  }
  function exQs() { return ((EXPAPER && EXPAPER.ids) || []).map(id => EXQ[id]).filter(Boolean); }
  function exSame(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    return a.slice().sort().join('') === b.slice().sort().join('');
  }
  /* 作答存在 EXANS 里的是选项下标，答案是字母串，判分前统一成字母 */
  function exLetters(sel) {
    return (sel || []).map(i => LETTERS[i]).sort().join('');
  }
  function exRight(q, sel) {
    return !!sel && sel.length > 0 && exLetters(sel) === q.ans.split('').sort().join('');
  }
  function exTally() {
    const qs = exQs();
    let done = 0, right = 0;
    const byCh = {}, byT = {};
    for (const q of qs) {
      const a = EXANS[q.id];
      const ok = exRight(q, a);
      if (a && a.length) done++;
      if (ok) right++;
      byCh[q.ch] = byCh[q.ch] || { n: 0, r: 0 };
      byCh[q.ch].n++; if (ok) byCh[q.ch].r++;
      byT[q.tier] = byT[q.tier] || { n: 0, r: 0 };
      byT[q.tier].n++; if (ok) byT[q.tier].r++;
    }
    return { n: qs.length, done: done, right: right, byCh: byCh, byT: byT };
  }

  function exMake() {
    const cells = exSelList();
    // per = 0 表示「这一格出全部」——格子标着 18 题就该出 18 题，
    // 不能悄悄截成 2 道（默认值截断过一次，勾两格只出 4 题）
    const perN = parseInt(EXCFG.per, 10) || 0;
    const per = perN > 0 ? Math.min(20, perN) : 0;
    const seen = {}, ids = [];
    for (const [ch, t] of cells) {
      const cell = exCellOf(ch, t);
      if (!exAvail(cell)) continue;
      let pool = (EX.questions || []).filter(q => q.ch === ch && q.tier === t &&
        (EXCFG.ty === 'all' || q.type === EXCFG.ty));
      pool = exShuffleArr(pool);
      const take = per > 0 ? Math.min(per, pool.length) : pool.length;
      pool.slice(0, take).forEach(q => { if (!seen[q.id]) { seen[q.id] = 1; ids.push(q.id); } });
    }
    if (!ids.length) return false;
    EXPAPER = { ids: ids, at: Date.now(), per: per };
    EXANS = {}; EXGRADED = false;
    exSavePaper();
    return true;
  }

  function exQCard(q, num) {
    const sel = EXANS[q.id] || [];
    const ansArr = q.ans.split('');
    const known = EXGRADED;
    const okAll = known && exRight(q, sel);
    let h = `<div class="ex-q${known ? (okAll ? ' ok' : ' bad') : ''}" id="ex-${esc(q.id)}" data-q="${esc(q.id)}">
      <div class="ex-h"><span class="ex-idx">${num}</span><span class="tag">${q.type}</span>
        <span class="ex-src">${esc((EX.chapters.find(c => c.key === q.ch) || {}).no || q.ch)} · ${q.tier} 档</span></div>
      <div class="ex-stem">${esc(q.stem)}</div><ul class="ex-o">`;
    (q.opts || []).forEach((o, i) => {
      const L = LETTERS[i];
      let cls = '';
      if (known) {
        if (ansArr.indexOf(L) >= 0) cls = 'ok';
        else if (sel.indexOf(i) >= 0) cls = 'bad';
        else cls = 'off';
      } else if (sel.indexOf(i) >= 0) cls = 'sel';
      h += `<li data-ex-o="${i}" class="${cls}"><i>${L}</i><span>${esc(o)}</span></li>`;
    });
    h += `</ul>`;
    if (known) {
      h += `<div class="ex-f ${okAll ? 'win' : ''}">${okAll ? '答对了' : '答错了'} · 正解 <b>${esc(q.ans)}</b></div><div class="ex-e">${esc(q.expl || '')}</div>`;
    }
    h += `</div>`;
    return h;
  }

  function renderPaper() {
    const qs = exQs();
    const t = exTally();
    const pct = t.n ? Math.round(t.right / t.n * 100) : 0;
    let h = `<h2 class="ch">按章出卷 · 练习卷</h2>
      <div class="ex-bar">
        <span>共 <b>${t.n}</b> 题</span>
        <span>已答 <b>${t.done}</b></span>
        <span>答对 <b>${t.right}</b> / ${t.n}${EXGRADED ? `（${pct}%）` : ''}</span>
        <button data-ex="grade" class="ex-go">${EXGRADED ? '重新判分' : '交卷判分'}</button>
        <button data-ex="again">同配置再抽一套</button>
        <button data-ex="new">重新勾选</button>
      </div>`;
    if (EXGRADED) {
      const chs = Object.keys(t.byCh).map(k => {
        const c = EX.chapters.find(x => x.key === k) || {};
        return `${esc(c.no || k)} ${t.byCh[k].r}/${t.byCh[k].n}`;
      });
      const ts = EXTIERS.filter(x => t.byT[x]).map(x => `${x} ${t.byT[x].r}/${t.byT[x].n}`);
      h += `<div class="ex-sum"><b>得分 ${t.right} / ${t.n}</b>
        <span class="ex-sumb">按章：${chs.join('，')}</span>
        <span class="ex-sumb">按档：${ts.join('，')}</span></div>`;
    }
    let no = 0, curCh = null;
    for (const q of qs) {
      if (q.ch !== curCh) {
        curCh = q.ch;
        const c = EX.chapters.find(x => x.key === curCh) || {};
        h += `<h3 class="ex-c">${esc(c.no || curCh)}${c.title && c.title !== c.no ? '　' + esc(c.title) : ''}</h3>`;
      }
      h += exQCard(q, ++no);
    }
    h += `<div class="ex-key"><h3>答案</h3><ol>${qs.map(q =>
      `<li><i>${esc(q.ans)}</i>${esc(q.stem).slice(0, 60)}</li>`).join('')}</ol></div>`;
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }

  function renderExam() {
    if (EXPAPER && EXPAPER.ids && EXPAPER.ids.length) return renderPaper();
    const sel = EXCFG.sel;
    let nSel = 0, nQ = 0;
    for (const k in sel) {
      if (!sel[k]) continue;
      const p = k.split('|');
      const cell = exCellOf(p[0], p[1]);
      const a = exAvail(cell);
      if (a) { nSel++; const pn = EXCFG.per | 0; nQ += pn > 0 ? Math.min(a, pn) : a; }
    }
    const totalQ = (EX.questions || []).length;
    let h = `<h2 class="ch">按章出卷</h2>
      <div class="ch-meta">从 <b>${totalQ}</b> 道题里按「章 × 档」挑：想练哪几章、每章练到哪一档，自己勾。
      一次可以勾多个格子——比如<b>第一章 S</b>、<b>第二章 A</b>、<b>第三章 B</b>，也可以把某章的 S、A、B 全勾上。</div>
      <div class="ex-preset">
        <button data-ex-pre="S">各章只看 S</button>
        <button data-ex-pre="SA">各章 S + A</button>
        <button data-ex-pre="SAB">各章 S + A + B</button>
        <button data-ex-pre="all">全都勾上</button>
        <button data-ex-pre="clear">清空</button>
        <span class="ex-sep"></span>
        <label>每格出 <input id="exPer" type="number" min="0" max="20" value="${EXCFG.per | 0}"> 题
          <span class="ex-per-hint">（0 = 这一格全出）</span></label>
        <select id="exTy">${[['all', '单选 + 多选'], ['单选', '只出单选'], ['多选', '只出多选']].map(
          ([v, n]) => `<option value="${v}"${(EXCFG.ty || 'all') === v ? ' selected' : ''}>${n}</option>`).join('')}</select>
      </div>
      <div class="ex-gridwrap"><table class="ex-grid"><thead><tr><th class="ex-ch">章</th>${EXTIERS.map(t =>
        `<th><button data-ex-col="${t}" title="整列勾选/取消">${t}</button></th>`).join('')}<th>整行</th><th class="ex-sum-h">合计</th></tr></thead><tbody>`;
    for (const c of EX.chapters) {
      let row = 0;
      for (const t of EXTIERS) row += (c.tiers[t] ? c.tiers[t].n : 0);
      h += `<tr><th class="ex-ch">${esc(c.no)}</th>`;
      for (const t of EXTIERS) {
        const cell = c.tiers[t];
        const a = exAvail(cell);
        const on = !!sel[c.key + '|' + t];
        h += `<td><button class="ex-cell${on ? ' on' : ''}${a ? '' : ' off'}" data-ex-cell="${c.key}|${t}"
          ${a ? '' : 'disabled'} title="${esc(c.no)} ${t} 档：${cell ? cell.n : 0} 题（单选 ${cell ? cell.single : 0} / 多选 ${cell ? cell.multi : 0}）">${a || '—'}</button></td>`;
      }
      h += `<td><button class="ex-row" data-ex-row="${c.key}">行</button></td><td class="ex-sum-h">${row}</td></tr>`;
    }
    h += `</tbody></table></div>
      <div class="ex-foot"><span>已选 <b>${nSel}</b> 个格子，约 <b>${nQ}</b> 题</span>
        <button class="ex-go" data-ex="make"${nSel ? '' : ' disabled'}>出卷 ▸</button></div>
      <div class="ch-meta ex-note">题不是从别处抄来的：每道题都由考点原句生成（挖空、整句判断、按节归类），
      正确项全部是课本原话，干扰项也全部是课本原话、只是不属于这道题。所以做错了，看解析就能回到课本那一句。</div>`;
    main.innerHTML = h;
  }

  function renderSearch(q) {
    const k = q.trim();
    const rows = PTS.filter(p => allows(p.tier) && (p.tx.includes(k) || (p.q || '').includes(k) ||
      Object.values(p.ev).some(list => list && list.some(it => (it.t || '').includes(k)))));
    let h = `<h2 class="ch">搜索「${esc(k)}」</h2><div class="ch-meta">命中 <b>${rows.length}</b> 个考点</div>`;
    let cur = null;
    for (const p of rows) {
      if (p.ch !== cur) { cur = p.ch; h += `<div class="sec-h" style="margin-top:22px"><h3>${esc(p.ch)}</h3></div>`; }
      h += ptHtml(p);
    }
    /* 校内 331 题也一起搜：命中就列在考点后面（最多 20 道，答案要点「对答案」才显示） */
    const nq = NPALL.filter(x => x.stem.includes(k) || x.opts.some(o => o.includes(k)));
    if (nq.length) {
      h += `<div class="sec-h" style="margin-top:26px"><h3>★ 校内 ${NPALL.length} 题 · 命中 ${nq.length} 题</h3>
        <span class="n">显示前 ${Math.min(20, nq.length)} 题</span></div>`;
      h += nq.slice(0, 20).map((x, i) => npCard(x, i + 1)).join('');
    }
    main.innerHTML = rows.length || nq.length ? h :
      '<div class="empty">没找到。换个说法试试，或把档位放宽到「全部」。</div>';
  }

  /* ---------- 校内 331 题（data/neupdf.js） ---------- */
  const NP = window.NEUPDF || { title: '校内题库', questions: [], stats: { total: 0, single: 0, multi: 0 } };
  const NPALL = NP.questions || [];
  const NPCH = ['导论', '第一章', '第二章', '第三章', '第四章', '第五章', '第六章', '第七章', '第八章', '第九章', '第十章', '第十一章', '第十二章', '第十三章', '第十四章', '第十五章', '第十六章', '第十七章'];
  const NPQ = {};
  NPALL.forEach(q => { NPQ[q.id] = q; });
  const npLoad = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  let NPANS = npLoad('xigai.neupdf.ans', {});       // id -> 已选选项下标
  let NPDONE = npLoad('xigai.neupdf.done', {});     // id -> 1 已对过答案
  let NPWRONG = npLoad('xigai.neupdf.wrong', {});   // id -> 1 错题本
  let NPMASTER = npLoad('xigai.neupdf.master', {}); // id -> 1 已掌握
  let NPCFG = Object.assign(
    { mode: 'all', study: false, page: 1, size: 20, ns: 25, nm: 15, kw: '', ch: 'all' },
    npLoad('xigai.neupdf.cfg', {}));
  let NPPAPER = npLoad('xigai.neupdf.paper', null); // 模拟卷 { ids, at }
  const npSave = () => {
    try {
      localStorage.setItem('xigai.neupdf.ans', JSON.stringify(NPANS));
      localStorage.setItem('xigai.neupdf.done', JSON.stringify(NPDONE));
      localStorage.setItem('xigai.neupdf.wrong', JSON.stringify(NPWRONG));
      localStorage.setItem('xigai.neupdf.master', JSON.stringify(NPMASTER));
      localStorage.setItem('xigai.neupdf.cfg', JSON.stringify(NPCFG));
      localStorage.setItem('xigai.neupdf.paper', JSON.stringify(NPPAPER));
    } catch (e) { }
  };
  const npLetters = sel => (sel || []).map(i => LETTERS[i]).sort().join('');
  const npRight = (q, sel) => !!sel && sel.length > 0 && npLetters(sel) === q.ans.split('').sort().join('');
  const npWrongN = () => NPALL.filter(q => NPWRONG[q.id]).length;
  const npMasterN = () => NPALL.filter(q => NPMASTER[q.id]).length;

  function npList() {
    const m = NPCFG.mode;
    let list;
    if (m === 'single') list = NPALL.filter(q => q.type === '单选');
    else if (m === 'multi') list = NPALL.filter(q => q.type === '多选');
    else if (m === 'wrong') list = NPALL.filter(q => NPWRONG[q.id]);
    else if (m === 'mock') list = ((NPPAPER && NPPAPER.ids) || []).map(id => NPQ[id]).filter(Boolean);
    else list = NPALL.slice();
    if (NPCFG.ch && NPCFG.ch !== 'all') list = list.filter(q => q.ch === NPCFG.ch);
    const k = (NPCFG.kw || '').trim();
    if (k) list = list.filter(q => q.stem.includes(k) || q.opts.some(o => o.includes(k)) || (q.chHint || '').includes(k) || (q.ch || '').includes(k));
    return list;
  }
  function npPageIds() {
    const list = npList(), size = NPCFG.size || 20;
    const start = (Math.max(1, NPCFG.page) - 1) * size;
    return list.slice(start, start + size).map(q => q.id);
  }
  function npTally(list) {
    let done = 0, right = 0;
    for (const q of list) {
      if (!NPDONE[q.id]) continue;
      done++; if (npRight(q, NPANS[q.id])) right++;
    }
    return { n: list.length, done: done, right: right };
  }
  function npGrade(ids) {
    let right = 0, wrong = 0;
    ids.forEach(id => {
      const q = NPQ[id]; if (!q) return;
      const sel = NPANS[id];
      if (!sel || !sel.length) return;              // 没选的不判
      NPDONE[id] = 1;
      if (npRight(q, sel)) {
        right++;
        if (NPWRONG[id] && NPCFG.mode === 'wrong') delete NPWRONG[id];  // 错题本里做对就移出
      } else { wrong++; NPWRONG[id] = 1; }          // 做错自动进错题本
    });
    npSave();
    return { right: right, wrong: wrong };
  }
  function npDraw() {
    const pool = (!NPCFG.ch || NPCFG.ch === 'all') ? NPALL : NPALL.filter(q => q.ch === NPCFG.ch);
    const singles = pool.filter(q => q.type === '单选');
    const multis = pool.filter(q => q.type === '多选');
    const ns = Math.max(0, Math.min(singles.length, parseInt(NPCFG.ns, 10) || 0));
    const nm = Math.max(0, Math.min(multis.length, parseInt(NPCFG.nm, 10) || 0));
    const s = exShuffleArr(singles).slice(0, ns);
    const m = exShuffleArr(multis).slice(0, nm);
    const ids = s.concat(m).map(q => q.id);
    if (!ids.length) return false;
    NPPAPER = { ids: ids, at: Date.now() };
    ids.forEach(id => { delete NPANS[id]; delete NPDONE[id]; });
    NPCFG.page = 1;
    npSave();
    return true;
  }

  function npCard(q, num) {
    const sel = NPANS[q.id] || [];
    const study = !!NPCFG.study;
    const graded = !!NPDONE[q.id];
    const known = study || graded;
    const okAll = known && npRight(q, sel);
    const ansArr = q.ans.split('');
    let h = `<div class="ex-q np-q${graded && !study ? (okAll ? ' ok' : ' bad') : ''}" id="np-${esc(q.id)}" data-np-q="${esc(q.id)}">
      <div class="ex-h"><span class="ex-idx">${num}</span><span class="tag">${esc(q.type)}</span>
        <span class="np-no">原卷第 ${q.no} 题</span>
        ${(q.chHint || q.ch) ? `<span class="np-hint">${esc(q.chHint || q.ch)}</span>` : ''}
        ${NPWRONG[q.id] ? '<span class="np-flag w">错题</span>' : ''}
        ${NPMASTER[q.id] ? '<span class="np-flag m">已掌握</span>' : ''}</div>
      <div class="ex-stem">${esc(q.stem)}</div><ul class="ex-o">`;
    q.opts.forEach((o, i) => {
      const L = LETTERS[i];
      let cls = '';
      if (known) {
        if (ansArr.indexOf(L) >= 0) cls = 'ok';
        else if (!study && sel.indexOf(i) >= 0) cls = 'bad';
        else cls = 'off';
      } else if (sel.indexOf(i) >= 0) cls = 'sel';
      h += `<li data-np-o="${i}" class="${cls}"><i>${L}</i><span>${esc(o)}</span></li>`;
    });
    h += '</ul>';
    if (study) {
      h += `<div class="ex-f win">背题模式 · 正解 <b>${esc(q.ans)}</b></div>`;
    } else if (graded) {
      h += `<div class="ex-f ${okAll ? 'win' : ''}">${okAll ? '答对了' : '答错了'} · 正解 <b>${esc(q.ans)}</b>
        <span class="np-btns"><button data-np-act="redo">重做</button>
        <button data-np-act="master">${NPMASTER[q.id] ? '取消已掌握' : '标记已掌握'}</button>
        ${NPWRONG[q.id] ? '<button data-np-act="unwrong">移出错题本</button>' : ''}</span></div>`;
    } else {
      const n = sel.length;
      h += `<div class="ex-f"><span class="np-btns"><button class="mc-go" data-np-act="check"${n ? '' : ' disabled'}>对答案${n ? `（已选 ${n}）` : ''}</button></span></div>`;
    }
    // 课本定位只在「已对答案 / 背题模式」后展示，做题前绝不剧透
    if (known && q.bookSec) {
      h += `<div class="np-book"><div class="np-book-h">📖 课本定位：书第 ${esc(q.bookPage)} 页（PDF 第 ${esc(q.pdfPage)} 页）｜${esc(q.bookSec)}</div>`
        + `<div class="np-book-q">课本原句：${esc(q.bookQuote)}</div></div>`;
    }
    h += '</div>';
    return h;
  }

  function renderNeu() {
    const list = npList();
    const t = npTally(list);
    const size = NPCFG.size || 20;
    const pages = Math.max(1, Math.ceil(list.length / size));
    if (NPCFG.page > pages) NPCFG.page = pages;
    if (NPCFG.page < 1) NPCFG.page = 1;
    const start = (NPCFG.page - 1) * size;
    const slice = list.slice(start, start + size);
    const nWrong = npWrongN(), nMaster = npMasterN();
    if (NPCFG.ch !== 'all' && NPCH.indexOf(NPCFG.ch) < 0) NPCFG.ch = 'all';
    const chCount = {};
    NPCH.forEach(ch => { chCount[ch] = 0; });
    NPALL.forEach(q => { if (chCount[q.ch] != null) chCount[q.ch]++; });
    const chOpts = `<option value="all"${NPCFG.ch === 'all' || !NPCFG.ch ? ' selected' : ''}>全部章节 (${NPALL.length})</option>`
      + NPCH.filter(ch => chCount[ch] > 0).map(ch =>
        `<option value="${ch}"${NPCFG.ch === ch ? ' selected' : ''}>${ch} (${chCount[ch]})</option>`).join('');
    const modes = [
      ['all', `全部（${NPALL.length}）`], ['single', `仅单选（${NP.stats.single | 0}）`],
      ['multi', `仅多选（${NP.stats.multi | 0}）`], ['wrong', `错题本（${nWrong}）`], ['mock', '随机模拟卷']
    ];
    let h = `<h2 class="ch">★ 校内 ${NPALL.length} 题 · ${esc(NP.title || '')}</h2>
      <div class="ch-meta">校内题库原题 <b>${NPALL.length}</b> 道（单选 <b>${NP.stats.single | 0}</b> / 多选 <b>${NP.stats.multi | 0}</b>）·
      机考 40 分钟的手感：先做，再点「对答案」；做错自动进错题本，做对可以标「已掌握」。</div>
      <div class="np-ch"><label>章节筛选<select id="npCh" aria-label="章节筛选">${chOpts}</select></label></div>
      <div class="np-modes">${modes.map(([k, n]) =>
        `<button data-np-mode="${k}" class="${NPCFG.mode === k ? 'on' : ''}">${n}</button>`).join('')}
        <span class="ex-sep"></span>
        <button data-np-act="study" class="${NPCFG.study ? 'on' : ''}">${NPCFG.study ? '背题模式 · 开' : '做题模式'}</button>
        <button data-np-act="reset">重置进度</button></div>`;
    if (NPCFG.mode === 'mock') {
      h += `<div class="np-mock"><label>单选 <input id="npNs" type="number" min="0" max="${NP.stats.single | 0}" value="${NPCFG.ns | 0}"> 题</label>
        <label>多选 <input id="npNm" type="number" min="0" max="${NP.stats.multi | 0}" value="${NPCFG.nm | 0}"> 题</label>
        <button class="ex-go" data-np-act="draw">重新抽卷</button>
        <span class="np-tip">${NPPAPER ? `当前卷 <b>${list.length}</b> 题${NPCFG.ch && NPCFG.ch !== 'all' ? '（按当前章节抽题）' : ''}` : '还没有抽卷，点「重新抽卷」'}</span></div>`;
    }
    h += `<div class="np-filter"><input id="npKw" type="search" placeholder="在这份题单里搜关键词（题干 / 选项）" value="${esc(NPCFG.kw || '')}" autocomplete="off">
      <span class="np-tip">当前题单 <b>${list.length}</b> 题</span></div>
      <div class="ex-bar"><span>本单 <b>${t.n}</b> 题</span><span>已判 <b>${t.done}</b></span>
        <span>答对 <b>${t.right}</b></span><span>错题本 <b>${nWrong}</b></span><span>已掌握 <b>${nMaster}</b></span>
        <button class="ex-go" data-np-act="page-grade"${slice.length ? '' : ' disabled'}>提交本页 · 对答案</button></div>`;
    if (!list.length) {
      h += `<div class="empty">${NPCFG.mode === 'wrong' ? '错题本是空的，先去刷题。'
        : (NPCFG.mode === 'mock' ? '还没有模拟卷，点上面的「重新抽卷」。' : '没有匹配的题目，换个关键词试试。')}</div>`;
    } else {
      h += slice.map((q, i) => npCard(q, start + i + 1)).join('');
      h += `<div class="np-pager"><button data-np-act="prev"${NPCFG.page <= 1 ? ' disabled' : ''}>上一页</button>
        <span>第 <b>${NPCFG.page}</b> / ${pages} 页 · 每页 ${size} 题</span>
        <button data-np-act="next"${NPCFG.page >= pages ? ' disabled' : ''}>下一页</button>
        <button class="ex-go" data-np-act="page-grade">提交本页 · 对答案</button></div>`;
    }
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }
  function npRerender(focusId) {
    renderNeu();
    if (!focusId) return;
    const el = document.getElementById('np-' + focusId);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70 });
  }

  /* ---------- 期末拓展题库（data/pack_banks.js） ---------- */
  const PB = window.PACKBANKS || { banks: [], stats: { total: 0 }, repairs: [] };
  const PBANKS = PB.banks || [];
  const PBANK = {}, PKQ = {};
  PBANKS.forEach(b => {
    PBANK[b.key] = b;
    (b.questions || []).forEach(q => { PKQ[q.id] = q; });
  });
  const packLoad = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  let PKANS = packLoad('xigai.pack.ans', {});       // 选择题 id -> 下标数组；填空题 id -> 自测文字
  let PKDONE = packLoad('xigai.pack.done', {});
  let PKWRONG = packLoad('xigai.pack.wrong', {});
  let PKMASTER = packLoad('xigai.pack.master', {});
  let PKPAPERS = packLoad('xigai.pack.paper', {}); // 每个子题库独立保存模拟卷
  let PKCFG = Object.assign(
    { bank: PBANKS[0] ? PBANKS[0].key : '', mode: 'all', ch: 'all', study: false, page: 1, size: 30, ns: 25, nm: 15, kw: '' },
    packLoad('xigai.pack.cfg', {}));
  const pkSave = () => {
    try {
      localStorage.setItem('xigai.pack.ans', JSON.stringify(PKANS));
      localStorage.setItem('xigai.pack.done', JSON.stringify(PKDONE));
      localStorage.setItem('xigai.pack.wrong', JSON.stringify(PKWRONG));
      localStorage.setItem('xigai.pack.master', JSON.stringify(PKMASTER));
      localStorage.setItem('xigai.pack.paper', JSON.stringify(PKPAPERS));
      localStorage.setItem('xigai.pack.cfg', JSON.stringify(PKCFG));
    } catch (e) { }
  };
  const pkBank = () => PBANK[PKCFG.bank] || PBANKS[0] || { key: '', title: '拓展题库', questions: [], stats: {}, chapters: [] };
  const pkWrongN = key => (PBANK[key] ? PBANK[key].questions : []).filter(q => PKWRONG[q.id]).length;
  const pkMasterN = key => (PBANK[key] ? PBANK[key].questions : []).filter(q => PKMASTER[q.id]).length;
  const pkAnswerLetters = q => q.type === '判断' ? (q.ans === '正确' ? 'A' : 'B') : String(q.ans || '');
  const pkLetters = sel => (sel || []).map(i => LETTERS[i]).sort().join('');
  const pkRight = (q, sel) => {
    if (q.type === '填空') return null;
    return Array.isArray(sel) && sel.length > 0 && pkLetters(sel) === pkAnswerLetters(q).split('').sort().join('');
  };

  function pkList() {
    const b = pkBank(), m = PKCFG.mode;
    let list = (b.questions || []).slice();
    if (PKCFG.ch !== 'all' && (b.chapters || []).length) list = list.filter(q => q.ch === PKCFG.ch);
    if (m === 'single') list = list.filter(q => q.type === '单选');
    else if (m === 'multi') list = list.filter(q => q.type === '多选');
    else if (m === 'judge') list = list.filter(q => q.type === '判断');
    else if (m === 'fill') list = list.filter(q => q.type === '填空');
    else if (m === 'wrong') list = list.filter(q => PKWRONG[q.id]);
    else if (m === 'mock') {
      const ids = (PKPAPERS[b.key] && PKPAPERS[b.key].ids) || [];
      list = ids.map(id => PKQ[id]).filter(Boolean);
      if (PKCFG.ch !== 'all' && (b.chapters || []).length) list = list.filter(q => q.ch === PKCFG.ch);
    }
    const k = (PKCFG.kw || '').trim().toLowerCase();
    if (k) list = list.filter(q => (q.stem + ' ' + (q.opts || []).join(' ') + ' ' + (q.expl || '') + ' ' + (q.chTitle || '')).toLowerCase().includes(k));
    return list;
  }
  function pkPageIds() {
    const list = pkList(), size = PKCFG.size || 30;
    const start = (Math.max(1, PKCFG.page) - 1) * size;
    return list.slice(start, start + size).map(q => q.id);
  }
  function pkTally(list) {
    let done = 0, right = 0;
    for (const q of list) {
      if (!PKDONE[q.id]) continue;
      done++;
      if (pkRight(q, PKANS[q.id]) === true) right++;
    }
    return { n: list.length, done, right };
  }
  function pkGrade(ids) {
    let right = 0, wrong = 0;
    ids.forEach(id => {
      const q = PKQ[id]; if (!q) return;
      if (q.type === '填空') { PKDONE[id] = 1; return; }
      const sel = PKANS[id];
      if (!Array.isArray(sel) || !sel.length) return;
      PKDONE[id] = 1;
      if (pkRight(q, sel)) {
        right++;
        if (PKWRONG[id] && PKCFG.mode === 'wrong') delete PKWRONG[id];
      } else { wrong++; PKWRONG[id] = 1; }
    });
    pkSave();
    return { right, wrong };
  }
  function pkDraw() {
    const b = pkBank();
    let pool = (b.questions || []);
    if (PKCFG.ch !== 'all' && (b.chapters || []).length) pool = pool.filter(q => q.ch === PKCFG.ch);
    const singles = pool.filter(q => q.type === '单选'), multis = pool.filter(q => q.type === '多选');
    const ns = Math.max(0, Math.min(singles.length, parseInt(PKCFG.ns, 10) || 0));
    const nm = Math.max(0, Math.min(multis.length, parseInt(PKCFG.nm, 10) || 0));
    const ids = exShuffleArr(singles).slice(0, ns).concat(exShuffleArr(multis).slice(0, nm)).map(q => q.id);
    if (!ids.length) return false;
    PKPAPERS[b.key] = { ids, at: Date.now() };
    ids.forEach(id => { delete PKANS[id]; delete PKDONE[id]; });
    PKCFG.page = 1; pkSave();
    return true;
  }

  function pkCard(q, num) {
    const study = !!PKCFG.study, graded = !!PKDONE[q.id], known = study || graded;
    const raw = PKANS[q.id], sel = Array.isArray(raw) ? raw : [];
    const okAll = q.type !== '填空' && known && pkRight(q, sel) === true;
    const ansArr = pkAnswerLetters(q).split('');
    const isWai = q.id.indexOf('wai_') === 0;
    let h = `<div class="ex-q pk-q${graded && !study && q.type !== '填空' ? (okAll ? ' ok' : ' bad') : ''}" id="pk-${esc(q.id)}" data-pk-q="${esc(q.id)}">
      <div class="ex-h"><span class="ex-idx">${num}</span><span class="tag">${esc(q.type)}</span>
        <span class="np-no">原卷第 ${q.no} 题</span>${q.ch ? `<span class="np-hint">${esc(q.ch)}</span>` : ''}
        ${PKWRONG[q.id] ? '<span class="np-flag w">错题</span>' : ''}${PKMASTER[q.id] ? '<span class="np-flag m">已掌握</span>' : ''}</div>
      <div class="ex-stem">${esc(q.stem)}</div>`;
    if (q.type === '填空') {
      if (!study) h += `<textarea class="pk-fill" data-pk-fill="${esc(q.id)}" placeholder="先自己填，再点「揭晓答案」"${graded ? ' readonly' : ''}>${esc(typeof raw === 'string' ? raw : '')}</textarea>`;
      if (study) h += `<div class="ex-f win pk-fill-ans">背题模式 · 答案 <mark class="hl">${esc(q.ans)}</mark></div>`;
      else if (graded) h += `<div class="ex-f pk-fill-ans">参考答案 <mark class="hl">${esc(q.ans)}</mark>
        <span class="np-btns"><button data-pk-act="fill-right">我答对了</button><button data-pk-act="fill-wrong">加入错题</button>
        <button data-pk-act="redo">重做</button><button data-pk-act="master">${PKMASTER[q.id] ? '取消已掌握' : '标记已掌握'}</button></span></div>`;
      else h += `<div class="ex-f"><span class="np-btns"><button class="pk-go" data-pk-act="check">揭晓答案</button></span><span class="pk-self">填空题不自动判分，对照后自评</span></div>`;
    } else {
      h += '<ul class="ex-o">';
      (q.opts || []).forEach((o, i) => {
        const L = LETTERS[i];
        let cls = '';
        if (known) {
          if (ansArr.indexOf(L) >= 0) cls = 'ok';
          else if (!study && sel.indexOf(i) >= 0) cls = 'bad';
          else cls = 'off';
        } else if (sel.indexOf(i) >= 0) cls = 'sel';
        h += `<li data-pk-o="${i}" class="${cls}"><i>${L}</i><span>${esc(o)}</span></li>`;
      });
      h += '</ul>';
      if (study) h += `<div class="ex-f win">背题模式 · 正解 <b>${esc(q.ans)}</b></div>`;
      else if (graded) h += `<div class="ex-f ${okAll ? 'win' : ''}">${okAll ? '答对了' : '答错了'} · 正解 <b>${esc(q.ans)}</b>
        <span class="np-btns"><button data-pk-act="redo">重做</button><button data-pk-act="master">${PKMASTER[q.id] ? '取消已掌握' : '标记已掌握'}</button>
        <button data-pk-act="wrong">${PKWRONG[q.id] ? '移出错题本' : '加入错题本'}</button></span></div>`;
      else h += `<div class="ex-f"><span class="np-btns"><button class="pk-go" data-pk-act="check"${sel.length ? '' : ' disabled'}>对答案${sel.length ? `（已选 ${sel.length}）` : ''}</button></span></div>`;
    }
    if (known && q.expl) h += `<div class="ex-e pk-expl"><b>${isWai ? '教材页码精解' : '补充说明'}</b>${esc(q.expl)}</div>`;
    return h + '</div>';
  }

  function renderPack() {
    if (!PBANKS.length) { main.innerHTML = '<div class="empty">拓展题库数据未加载。</div>'; return; }
    if (!PBANK[PKCFG.bank]) PKCFG.bank = PBANKS[0].key;
    const b = pkBank(), st = b.stats || {};
    const available = ['all', 'single', 'multi'];
    if ((st.judge | 0) > 0) available.push('judge');
    if ((st.fill | 0) > 0) available.push('fill');
    available.push('wrong', 'mock');
    if (!available.includes(PKCFG.mode)) PKCFG.mode = 'all';
    if (PKCFG.ch !== 'all' && !(b.chapters || []).some(c => c.key === PKCFG.ch)) PKCFG.ch = 'all';
    const list = pkList(), t = pkTally(list), size = PKCFG.size || 30;
    const pages = Math.max(1, Math.ceil(list.length / size));
    PKCFG.page = Math.max(1, Math.min(PKCFG.page || 1, pages));
    const start = (PKCFG.page - 1) * size, slice = list.slice(start, start + size);
    const bankLabel = x => x.key === 'wai' ? '外校905题' : x.title;
    const modes = [
      ['all', `全部（${st.total | 0}）`], ['single', `单选（${st.single | 0}）`], ['multi', `多选（${st.multi | 0}）`],
      ['judge', `判断（${st.judge | 0}）`], ['fill', `填空（${st.fill | 0}）`],
      ['wrong', `错题本（${pkWrongN(b.key)}）`], ['mock', '随机模拟卷']
    ].filter(([k]) => available.includes(k));
    let h = `<h2 class="ch">📚 拓展题库 · ${esc(bankLabel(b))}</h2>
      <div class="ch-meta">三库共 <b>${PB.stats.total || 0}</b> 题；当前 ${st.total | 0} 题（单选 ${st.single | 0} / 多选 ${st.multi | 0}${st.judge ? ` / 判断 ${st.judge}` : ''}${st.fill ? ` / 填空 ${st.fill}` : ''}）。
      ${b.key === 'wai' ? '对答案或背题时显示逐题教材页码精解。' : (b.key === 'chapters' ? '原 PDF 漏印的 5 道答案已用同题或教材独立复核补齐，并在题后注明。' : '101 道模拟题已逐题配对参考答案。')}</div>
      <div class="pk-banks">${PBANKS.map(x => `<button data-pk-bank="${esc(x.key)}" class="${x.key === b.key ? 'on' : ''}">${esc(bankLabel(x))}（${x.stats.total}）</button>`).join('')}</div>`;
    if ((b.chapters || []).length) h += `<div class="pk-chap"><label>所属章节 <select id="pkCh"><option value="all">全部章节（${st.total}）</option>${b.chapters.map(c =>
      `<option value="${esc(c.key)}"${PKCFG.ch === c.key ? ' selected' : ''}>${esc(c.key)} · ${esc(c.title)}（${c.count}）</option>`).join('')}</select></label></div>`;
    h += `<div class="np-modes">${modes.map(([k, n]) => `<button data-pk-mode="${k}" class="${PKCFG.mode === k ? 'on' : ''}">${n}</button>`).join('')}
      <span class="ex-sep"></span><button data-pk-act="study" class="${PKCFG.study ? 'on' : ''}">${PKCFG.study ? '背题模式 · 开' : '做题模式'}</button>
      <button data-pk-act="reset">重置进度</button></div>`;
    if (PKCFG.mode === 'mock') h += `<div class="np-mock"><span class="np-tip">40 分钟机考配比</span><label>单选 <input id="pkNs" type="number" min="0" value="${PKCFG.ns | 0}"> 题</label>
      <label>多选 <input id="pkNm" type="number" min="0" value="${PKCFG.nm | 0}"> 题</label><button class="ex-go" data-pk-act="draw">重新抽卷</button>
      <span class="np-tip">${PKPAPERS[b.key] ? `当前卷 <b>${list.length}</b> 题${PKCFG.ch !== 'all' ? '（按当前章节抽题）' : ''}` : '还没有抽卷，点「重新抽卷」'}</span></div>`;
    h += `<div class="np-filter"><input id="pkKw" type="search" placeholder="在当前子题库搜题干 / 选项 / 精解" value="${esc(PKCFG.kw || '')}" autocomplete="off">
      <span class="np-tip">当前题单 <b>${list.length}</b> 题</span><label class="np-tip">每页 <select id="pkSize"><option value="30"${size === 30 ? ' selected' : ''}>30</option><option value="50"${size === 50 ? ' selected' : ''}>50</option></select> 题</label></div>
      <div class="ex-bar"><span>本单 <b>${t.n}</b> 题</span><span>已判/揭晓 <b>${t.done}</b></span><span>客观题答对 <b>${t.right}</b></span>
      <span>错题 <b>${pkWrongN(b.key)}</b></span><span>已掌握 <b>${pkMasterN(b.key)}</b></span>
      <button class="ex-go" data-pk-act="page-grade"${slice.length ? '' : ' disabled'}>提交本页 · 对答案</button></div>`;
    if (!list.length) h += `<div class="empty">${PKCFG.mode === 'wrong' ? '这个子题库的错题本是空的。' : (PKCFG.mode === 'mock' ? '还没有模拟卷，点上面的「重新抽卷」。' : '没有匹配的题目，调整章节、题型或关键词。')}</div>`;
    else {
      h += slice.map((q, i) => pkCard(q, start + i + 1)).join('');
      h += `<div class="np-pager"><button data-pk-act="prev"${PKCFG.page <= 1 ? ' disabled' : ''}>上一页</button><span>第 <b>${PKCFG.page}</b> / ${pages} 页 · 每页 ${size} 题</span>
        <button data-pk-act="next"${PKCFG.page >= pages ? ' disabled' : ''}>下一页</button><button class="ex-go" data-pk-act="page-grade">提交本页 · 对答案</button></div>`;
    }
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }
  function pkRerender(focusId) {
    renderPack();
    if (!focusId) return;
    const el = document.getElementById('pk-' + focusId);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70 });
  }

  /* ---------- 全面 / 押题讲义（data/pack_notes.js） ---------- */
  const PN = window.PACKNOTES || { documents: [] };
  const PNDOCS = PN.documents || [];
  let PNCFG = Object.assign({ doc: PNDOCS[0] ? PNDOCS[0].key : '', kw: '' }, packLoad('xigai.pack.notes', {}));
  const pnSave = () => { try { localStorage.setItem('xigai.pack.notes', JSON.stringify(PNCFG)); } catch (e) { } };
  const pnDoc = () => PNDOCS.find(d => d.key === PNCFG.doc) || PNDOCS[0] || { key: '', title: '', sections: [], stats: {} };
  const reEscape = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function noteFragment(text, kw) {
    const hint = '[（(][^（）()]{0,50}(?:单选|多选|重要|全选|判断|填空)[^（）()]{0,50}[）)]';
    const re = new RegExp((kw ? reEscape(kw) + '|' : '') + hint, 'gi');
    let h = '', last = 0, m;
    while ((m = re.exec(text))) {
      h += esc(text.slice(last, m.index));
      const token = m[0], isHit = kw && token.toLowerCase() === kw.toLowerCase();
      h += `<mark class="${isHit ? 'nt-hit' : (MEMO ? 'rd' : 'hl')}">${esc(token)}</mark>`;
      last = m.index + token.length;
      if (!token.length) re.lastIndex++;
    }
    return h + esc(text.slice(last));
  }
  function noteItemHtml(item, kw) {
    if (!item.r || !item.r.length) return noteFragment(item.t, kw);
    return item.r.map(r => `<span${r.c ? ` class="nt-${r.c}"` : ''}>${noteFragment(r.t, kw)}</span>`).join('');
  }
  function renderNotes() {
    if (!PNDOCS.length) { main.innerHTML = '<div class="empty">讲义数据未加载。</div>'; return; }
    if (!PNDOCS.some(d => d.key === PNCFG.doc)) PNCFG.doc = PNDOCS[0].key;
    const d = pnDoc(), kw = (PNCFG.kw || '').trim();
    let hit = 0;
    const sections = (d.sections || []).map(s => {
      const titleHit = kw && s.title.toLowerCase().includes(kw.toLowerCase());
      const items = !kw || titleHit ? s.items : s.items.filter(x => x.t.toLowerCase().includes(kw.toLowerCase()));
      if (kw) hit += s.items.filter(x => x.t.toLowerCase().includes(kw.toLowerCase())).length + (titleHit ? 1 : 0);
      return Object.assign({}, s, { items });
    }).filter(s => s.items.length);
    let h = `<h2 class="ch">📖 全面 / 押题讲义 · ${esc(d.title)}</h2>
      <div class="ch-meta">${d.stats.sections || 0} 个板块 · ${d.stats.items || 0} 条笔记 · 已清洗引流/水印 <b>${d.stats.removedLines || 0}</b> 行。
      ${d.key === 'short' ? '原稿<span class="nt-r">红色＝单选</span>、<span class="nt-b">蓝色＝多选</span>已保留；' : ''}顶栏「默写」会遮住题型/重要提示，点荧光块可揭开。</div>
      <div class="pk-banks">${PNDOCS.map(x => `<button data-nt-doc="${esc(x.key)}" class="${x.key === d.key ? 'on' : ''}">${esc(x.title)}</button>`).join('')}</div>
      <div class="nt-tools"><input id="ntKw" type="search" placeholder="在这份讲义里检索并高亮" value="${esc(PNCFG.kw || '')}" autocomplete="off">
        <select id="ntJump"><option value="">按章 / 板块跳转…</option>${(d.sections || []).map(s => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('')}</select>
        <button data-nt-act="open">全部展开</button><button data-nt-act="close">全部折叠</button></div>
      <div class="ch-meta">${kw ? `检索「${esc(kw)}」：命中 <b>${hit}</b> 处，显示 ${sections.length} 个板块` : '点击板块标题折叠 / 展开；也可用上方目录直接跳转。'}</div>`;
    if (!sections.length) h += '<div class="empty">没有匹配的讲义内容，换个关键词试试。</div>';
    sections.forEach((s, i) => {
      h += `<details class="nt-ch" id="${esc(s.id)}"${kw || i === 0 ? ' open' : ''}><summary><span>${esc(s.title)}</span><em>${s.items.length} 条 · 原 PDF 第 ${s.page} 页起</em></summary><div class="nt-body">`;
      s.items.forEach(item => { h += `<div class="nt-line"><div>${noteItemHtml(item, kw)}</div><span>p.${item.p}</span></div>`; });
      h += '</div></details>';
    });
    main.innerHTML = h;
    window.scrollTo({ top: 0 });
  }

  /* ---------- 侧栏 ---------- */
  const PINNED = [
    ['MAP', '◱ 总图'], ['EXAM', '✎ 出卷'], ['NEUPDF', '★ 校内331题'], ['PACK', '📚 拓展题库'], ['NOTES', '📖 全面/押题讲义'],
    ['SUM', '▤ 模块速记'], ['S', '★ S 档总表'], ['SUBJMC', '☑ 大题多选'],
    ['SUBJ', '✍ 大题本'], ['FIX', '✎ 错题台'], ['CONFUSE', '⚖ 易混对照'], ['ABOUT', '？ 说明']
  ];
  const SPECIAL = ['MAP', 'EXAM', 'NEUPDF', 'PACK', 'NOTES', 'S', 'FIX', 'CONFUSE', 'ABOUT', 'SUBJ', 'SUBJMC', 'SUM'];
  function renderRail() {
    const totalS = M.chapters.reduce((a, c) => a + c.cnt.S, 0);
    const nFix = (FIXDATA.fixed || []).length;
    let h = `<div class="rail-h">一页看完</div>`;
    for (const [k, label] of PINNED) {
      const nSubj = (window.SUBJ && window.SUBJ.n) || 0;
      const nMC = (window.SUBJMC && window.SUBJMC.n) || 0;
      const badge = k === 'S' ? totalS : (k === 'FIX' && nFix ? nFix :
        (k === 'NEUPDF' ? NPALL.length : (k === 'PACK' ? (PB.stats.total || 0) : (k === 'NOTES' ? PNDOCS.length :
          (k === 'SUBJ' ? nSubj : (k === 'SUBJMC' ? nMC :
            (k === 'SUM' ? (SUM.n || 0) : (k === 'MAP' ? (OV.chapters || []).length : ''))))))));
      h += `<a href="#${k}" data-k="${k}" class="${k === 'MAP' ? 'map-link' : (k === 'S' ? 's-link' : '')}">${label}${badge ? `<span class="c">${badge}</span>` : ''}</a>`;
    }
    h += `<div class="sep"></div><div class="rail-h">按章过</div>`;
    for (const c of M.chapters) {
      h += `<a href="#${encodeURIComponent(c.key)}" data-k="${esc(c.key)}">${esc(c.no)}<span class="c">${c.cnt.S}</span></a>`;
    }
    rail.innerHTML = h;
    rail.querySelectorAll('a').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const k = a.dataset.k;
      if (SPECIAL.includes(k)) view = { kind: k, key: k };
      else view = { kind: 'ch', key: k };
      document.getElementById('q').value = '';
      setRail(false);
      render();
    }));
  }
  function markRail() {
    rail.querySelectorAll('a').forEach(a => {
      const on = (SPECIAL.includes(view.kind) && a.dataset.k === view.kind) ||
        (view.kind === 'ch' && a.dataset.k === view.key);
      a.classList.toggle('on', on);
    });
  }

  function paint() {
    const q = document.getElementById('q').value;
    if (q.trim()) { renderSearch(q); markRail(); return; }
    if (view.kind === 'MAP') renderMap();
    else if (view.kind === 'EXAM') renderExam();
    else if (view.kind === 'NEUPDF') renderNeu();
    else if (view.kind === 'PACK') renderPack();
    else if (view.kind === 'NOTES') renderNotes();
    else if (view.kind === 'S') renderS();
    else if (view.kind === 'SUM') sumChapter(view.key === 'SUM' ? (SUM.chapters[0] || {}).key : view.key);
    else if (view.kind === 'SUBJ') renderSubj();
    else if (view.kind === 'SUBJMC') renderSubjMC();
    else if (view.kind === 'FIX') renderFix();
    else if (view.kind === 'CONFUSE') renderConfuse();
    else if (view.kind === 'ABOUT') renderAbout();
    else renderChapter(view.key);
  }
  function render() { markRail(); paint(); syncHash(); }

  /* 让地址栏跟着当前视图走：刷新、收藏、发链接都能回到同一页 */
  function syncHash() {
    try {
      const k = view.kind === 'ch' ? view.key : view.kind;
      const want = '#' + encodeURIComponent(k);
      if (location.hash === want) return;
      history.replaceState(null, '', want);
    } catch (e) { /* file:// 或测试环境不允许改地址栏，忽略 */ }
  }
  function fromHash() {
    try {
      const k = decodeURIComponent((location.hash || '').replace(/^#/, ''));
      if (!k) return false;
      if (SPECIAL.includes(k)) { view = { kind: k, key: k }; return true; }
      if (M.chapters.some(c => c.key === k)) { view = { kind: 'ch', key: k }; return true; }
    } catch (e) { /* 忽略 */ }
    return false;
  }

  /* ---------- 事件 ---------- */
  document.getElementById('tierSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    tierMode = b.dataset.t;
    document.querySelectorAll('#tierSeg button').forEach(x => x.classList.toggle('on', x === b));
    paint();
  });

  let tmr;
  document.getElementById('q').addEventListener('input', e => {
    clearTimeout(tmr);
    tmr = setTimeout(() => { renderSearch(e.target.value); }, 130);
  });

  document.addEventListener('keydown', e => {
    const q = document.getElementById('q');
    if (e.key === '/' && document.activeElement !== q) {
      e.preventDefault(); q.focus(); q.select();
    } else if (e.key === 'Escape' && document.activeElement === q) {
      q.value = ''; q.blur(); render();
    }
  });

  const memoBtn = document.getElementById('memo');
  memoBtn.addEventListener('click', () => {
    MEMO = !MEMO;
    memoBtn.classList.toggle('on', MEMO);
    memoBtn.textContent = MEMO ? '默写 · 开' : '默写';
    paint();
  });

  main.addEventListener('change', e => {
    if (e.target.id === 'pkCh') { PKCFG.ch = e.target.value; PKCFG.page = 1; pkSave(); renderPack(); return; }
    if (e.target.id === 'npCh') { NPCFG.ch = e.target.value; NPCFG.page = 1; npSave(); renderNeu(); return; }
    if (e.target.id === 'pkSize') { PKCFG.size = parseInt(e.target.value, 10) === 50 ? 50 : 30; PKCFG.page = 1; pkSave(); renderPack(); return; }
    if (e.target.id === 'pkNs') { PKCFG.ns = Math.max(0, parseInt(e.target.value, 10) || 0); pkSave(); return; }
    if (e.target.id === 'pkNm') { PKCFG.nm = Math.max(0, parseInt(e.target.value, 10) || 0); pkSave(); return; }
    if (e.target.id === 'ntJump') {
      const el = document.getElementById(e.target.value);
      if (el) { el.open = true; window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 65, behavior: 'smooth' }); }
      return;
    }
    if (e.target.id === 'npNs') { NPCFG.ns = parseInt(e.target.value, 10) || 0; npSave(); return; }
    if (e.target.id === 'npNm') { NPCFG.nm = parseInt(e.target.value, 10) || 0; npSave(); return; }
    if (e.target.id === 'exPer') {
      const v = parseInt(e.target.value, 10);
      EXCFG.per = v > 0 ? Math.min(20, v) : 0;
      exSaveCfg(); renderExam(); return;
    }
    if (e.target.id === 'exTy') {
      EXCFG.ty = e.target.value; exSaveCfg(); renderExam(); return;
    }
  });

  main.addEventListener('input', e => {
    if (e.target.matches('[data-pk-fill]')) {
      PKANS[e.target.dataset.pkFill] = e.target.value; pkSave(); return;
    }
    if (e.target.id === 'pkKw') {
      PKCFG.kw = e.target.value; PKCFG.page = 1; pkSave(); renderPack();
      const el = document.getElementById('pkKw');
      if (el) { el.focus(); const v = el.value; try { el.setSelectionRange(v.length, v.length); } catch (err) { } }
      return;
    }
    if (e.target.id === 'ntKw') {
      PNCFG.kw = e.target.value; pnSave(); renderNotes();
      const el = document.getElementById('ntKw');
      if (el) { el.focus(); const v = el.value; try { el.setSelectionRange(v.length, v.length); } catch (err) { } }
      return;
    }
    if (e.target.id !== 'npKw') return;
    NPCFG.kw = e.target.value; NPCFG.page = 1; npSave();
    renderNeu();
    const el = document.getElementById('npKw');
    if (el) { el.focus(); const v = el.value; try { el.setSelectionRange(v.length, v.length); } catch (err) { } }
  });

  main.addEventListener('click', e => {
    /* 拓展题库：子库 / 章节题型 / 模拟卷 / 背题 / 判分 / 填空自测 */
    const pkBankBtn = e.target.closest('[data-pk-bank]');
    if (pkBankBtn) {
      PKCFG.bank = pkBankBtn.dataset.pkBank; PKCFG.mode = 'all'; PKCFG.ch = 'all'; PKCFG.page = 1; PKCFG.kw = '';
      pkSave(); renderPack(); return;
    }
    const pkMode = e.target.closest('[data-pk-mode]');
    if (pkMode) { PKCFG.mode = pkMode.dataset.pkMode; PKCFG.page = 1; pkSave(); renderPack(); return; }
    const pkAct = e.target.closest('[data-pk-act]');
    if (pkAct) {
      const a = pkAct.dataset.pkAct;
      if (a === 'study') { PKCFG.study = !PKCFG.study; pkSave(); renderPack(); return; }
      if (a === 'reset') {
        if (window.confirm('清空拓展三题库的作答、错题、已掌握标记和模拟卷？')) {
          PKANS = {}; PKDONE = {}; PKWRONG = {}; PKMASTER = {}; PKPAPERS = {}; PKCFG.page = 1;
          pkSave(); renderPack();
        }
        return;
      }
      if (a === 'draw') { pkDraw(); renderPack(); return; }
      if (a === 'prev') { PKCFG.page = Math.max(1, PKCFG.page - 1); pkSave(); renderPack(); return; }
      if (a === 'next') { PKCFG.page++; pkSave(); renderPack(); return; }
      if (a === 'page-grade') { const ids = pkPageIds(); pkGrade(ids); pkRerender(ids[0]); return; }
      const card = pkAct.closest('.pk-q'); if (!card) return;
      const id = card.dataset.pkQ;
      if (a === 'check') { pkGrade([id]); pkRerender(id); return; }
      if (a === 'redo') { delete PKANS[id]; delete PKDONE[id]; pkSave(); pkRerender(id); return; }
      if (a === 'master') { if (PKMASTER[id]) delete PKMASTER[id]; else PKMASTER[id] = 1; pkSave(); pkRerender(id); return; }
      if (a === 'wrong') { if (PKWRONG[id]) delete PKWRONG[id]; else PKWRONG[id] = 1; pkSave(); pkRerender(id); return; }
      if (a === 'fill-right') { PKDONE[id] = 1; PKMASTER[id] = 1; delete PKWRONG[id]; pkSave(); pkRerender(id); return; }
      if (a === 'fill-wrong') { PKDONE[id] = 1; PKWRONG[id] = 1; delete PKMASTER[id]; pkSave(); pkRerender(id); return; }
      return;
    }
    const pkLi = e.target.closest('[data-pk-o]');
    if (pkLi) {
      const card = pkLi.closest('.pk-q'); if (!card) return;
      const id = card.dataset.pkQ, i = +pkLi.dataset.pkO, q = PKQ[id];
      if (!q || PKCFG.study || PKDONE[id]) return;
      const old = PKANS[id], sel = Array.isArray(old) ? old : [];
      const at = sel.indexOf(i);
      if (at >= 0) sel.splice(at, 1);
      else { if (q.type === '单选' || q.type === '判断') sel.length = 0; sel.push(i); }
      PKANS[id] = sel; pkSave();
      card.querySelectorAll('[data-pk-o]').forEach(li => li.classList.toggle('sel', sel.indexOf(+li.dataset.pkO) >= 0));
      const go = card.querySelector('[data-pk-act="check"]');
      if (go) { go.disabled = !sel.length; go.textContent = sel.length ? `对答案（已选 ${sel.length}）` : '对答案'; }
      return;
    }
    /* 讲义：版本 / 展开折叠 */
    const ntDoc = e.target.closest('[data-nt-doc]');
    if (ntDoc) { PNCFG.doc = ntDoc.dataset.ntDoc; PNCFG.kw = ''; pnSave(); renderNotes(); return; }
    const ntAct = e.target.closest('[data-nt-act]');
    if (ntAct) {
      const open = ntAct.dataset.ntAct === 'open';
      main.querySelectorAll('details.nt-ch').forEach(x => { x.open = open; });
      return;
    }

    /* 校内 331 题：模式切换 / 抽卷 / 翻页 / 判分 / 重做 / 选项 */
    const npMode = e.target.closest('[data-np-mode]');
    if (npMode) {
      NPCFG.mode = npMode.dataset.npMode; NPCFG.page = 1; npSave();
      renderNeu(); return;
    }
    const npAct = e.target.closest('[data-np-act]');
    if (npAct) {
      const a = npAct.dataset.npAct;
      if (a === 'study') { NPCFG.study = !NPCFG.study; npSave(); renderNeu(); return; }
      if (a === 'reset') {
        if (window.confirm('清空校内题的作答、错题本和已掌握标记？')) {
          NPANS = {}; NPDONE = {}; NPWRONG = {}; NPMASTER = {}; NPPAPER = null; NPCFG.page = 1;
          npSave(); renderNeu();
        }
        return;
      }
      if (a === 'draw') { npDraw(); renderNeu(); return; }
      if (a === 'prev') { NPCFG.page = Math.max(1, NPCFG.page - 1); npSave(); renderNeu(); return; }
      if (a === 'next') { NPCFG.page = NPCFG.page + 1; npSave(); renderNeu(); return; }
      if (a === 'page-grade') { const ids = npPageIds(); npGrade(ids); npRerender(ids[0]); return; }
      const card = npAct.closest('.np-q');
      if (!card) return;
      const id = card.dataset.npQ;
      if (a === 'check') { npGrade([id]); npRerender(id); return; }
      if (a === 'redo') { delete NPANS[id]; delete NPDONE[id]; npSave(); npRerender(id); return; }
      if (a === 'master') { if (NPMASTER[id]) delete NPMASTER[id]; else NPMASTER[id] = 1; npSave(); npRerender(id); return; }
      if (a === 'unwrong') { delete NPWRONG[id]; npSave(); npRerender(id); return; }
      return;
    }
    const npLi = e.target.closest('[data-np-o]');
    if (npLi) {
      const card = npLi.closest('.np-q'); if (!card) return;
      const id = card.dataset.npQ, i = +npLi.dataset.npO, q = NPQ[id];
      if (!q || NPCFG.study || NPDONE[id]) return;
      const sel = NPANS[id] || [];
      const at = sel.indexOf(i);
      if (at >= 0) sel.splice(at, 1);
      else { if (q.type === '单选') sel.length = 0; sel.push(i); }   // 单选只能留一个
      NPANS[id] = sel; npSave();
      card.querySelectorAll('[data-np-o]').forEach(li =>
        li.classList.toggle('sel', sel.indexOf(+li.dataset.npO) >= 0));
      const go = card.querySelector('[data-np-act="check"]');
      if (go) {
        go.disabled = !sel.length;
        go.textContent = sel.length ? `对答案（已选 ${sel.length}）` : '对答案';
      }
      return;
    }

    /* 出卷：勾选格子 / 行 / 列 / 预设 / 出卷 / 答题 / 判分 */
    const exCell = e.target.closest('[data-ex-cell]');
    if (exCell) {
      const k = exCell.dataset.exCell;
      if (EXCFG.sel[k]) delete EXCFG.sel[k]; else EXCFG.sel[k] = 1;
      exSaveCfg(); renderExam(); return;
    }
    const exRow = e.target.closest('[data-ex-row]');
    if (exRow) {
      const ch = exRow.dataset.exRow;
      const c = EX.chapters.find(x => x.key === ch);
      const keys = EXTIERS.filter(t => c.tiers[t] && exAvail(c.tiers[t])).map(t => ch + '|' + t);
      const allOn = keys.length && keys.every(k => EXCFG.sel[k]);
      keys.forEach(k => { if (allOn) delete EXCFG.sel[k]; else EXCFG.sel[k] = 1; });
      exSaveCfg(); renderExam(); return;
    }
    const exCol = e.target.closest('[data-ex-col]');
    if (exCol) {
      const t = exCol.dataset.exCol;
      const keys = EX.chapters.filter(c => c.tiers[t] && exAvail(c.tiers[t])).map(c => c.key + '|' + t);
      const allOn = keys.length && keys.every(k => EXCFG.sel[k]);
      keys.forEach(k => { if (allOn) delete EXCFG.sel[k]; else EXCFG.sel[k] = 1; });
      exSaveCfg(); renderExam(); return;
    }
    const exPre = e.target.closest('[data-ex-pre]');
    if (exPre) {
      const p = exPre.dataset.exPre;
      EXCFG.sel = {};
      if (p !== 'clear') {
        for (const c of EX.chapters) for (const t of EXTIERS) {
          if (!c.tiers[t]) continue;
          if (p === 'all' || (p === 'S' && t === 'S') || (p === 'SA' && (t === 'S' || t === 'A')) ||
            (p === 'SAB' && t !== 'C')) EXCFG.sel[c.key + '|' + t] = 1;
        }
      }
      exSaveCfg(); renderExam(); return;
    }
    const exLi = e.target.closest('[data-ex-o]');
    if (exLi) {
      const card = exLi.closest('.ex-q'); if (!card) return;
      const id = card.dataset.q, i = +exLi.dataset.exO;
      const q = EXQ[id]; if (!q) return;
      if (EXGRADED) return;
      const sel = EXANS[id] || [];
      const at = sel.indexOf(i);
      if (at >= 0) sel.splice(at, 1);
      else {
        if (q.type === '单选') sel.length = 0;   // 单选只能选一个
        sel.push(i);
      }
      EXANS[id] = sel; exSavePaper();
      card.querySelectorAll('[data-ex-o]').forEach(li => {
        li.classList.toggle('sel', sel.indexOf(+li.dataset.exO) >= 0);
      });
      return;
    }
    const exBtn = e.target.closest('[data-ex]');
    if (exBtn) {
      const a = exBtn.dataset.ex;
      if (a === 'grade') { EXGRADED = true; exSavePaper(); renderPaper(); return; }
      if (a === 'again') { if (exMake()) { EXGRADED = false; exSavePaper(); renderPaper(); } return; }
      if (a === 'new') { EXPAPER = null; EXANS = {}; EXGRADED = false; exSavePaper(); renderExam(); return; }
      if (a === 'make') { if (exMake()) { renderPaper(); } return; }
    }

    /* 大题多选版：选项 / 对答案 / 重做 */
    const mcLi = e.target.closest('.mc-o li');
    if (mcLi) {
      const card = mcLi.closest('.mc'); if (!card) return;
      const id = card.dataset.id, i = +mcLi.dataset.o;
      const st = MC[id] || { sel: [] };
      if (st.done) return;
      st.sel = st.sel || [];
      const at = st.sel.indexOf(i);
      if (at >= 0) st.sel.splice(at, 1); else st.sel.push(i);
      MC[id] = st; saveMC();
      mcLi.classList.toggle('sel', st.sel.indexOf(i) >= 0);
      const go = card.querySelector('.mc-go');
      if (go) {
        go.disabled = !st.sel.length;
        go.textContent = st.sel.length ? `对答案（已选 ${st.sel.length}）` : '对答案';
      }
      return;
    }
    const mcGo = e.target.closest('.mc-go');
    if (mcGo) {
      const card = mcGo.closest('.mc'); if (!card) return;
      const id = card.dataset.id;
      const q = findMC(id); if (!q) return;
      const st = MC[id] || { sel: [] };
      let got = 0, miss = 0, bad = 0;
      q.opts.forEach((o, i) => {
        const on = (st.sel || []).indexOf(i) >= 0;
        if (o.ok) { if (on) got += o.n; else miss += o.n; }
        else if (on) bad++;
      });
      MC[id] = { sel: st.sel || [], done: 1, got, miss, bad, tot: q.n };
      saveMC();
      paint();
      const el = document.getElementById('mc-' + id);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' });
      return;
    }
    const mcRs = e.target.closest('.mc-rs');
    if (mcRs) {
      const card = mcRs.closest('.mc'); if (!card) return;
      delete MC[card.dataset.id]; saveMC(); paint();
      const el = document.getElementById('mc-' + card.dataset.id);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' });
      return;
    }
    /* 先看点内跳转（点在章节卡里，不能被外层的 data-go 抢走） */
    const jpt = e.target.closest('[data-pt]');
    if (jpt) {
      const ck = jpt.dataset.ck, pid = jpt.dataset.pt;
      tierMode = 'all';
      document.querySelectorAll('#tierSeg button').forEach(x => x.classList.toggle('on', x.dataset.t === 'all'));
      view = { kind: 'ch', key: ck };
      document.getElementById('q').value = '';
      render();
      const el = document.getElementById('p' + String(pid).replace(/[^\w-]/g, ''));
      if (el) {
        el.classList.add('open');
        const tg = el.querySelector('.toggle'); if (tg) tg.textContent = '收起 ▴';
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 58, behavior: 'smooth' });
      }
      return;
    }
    const gp = e.target.closest('[data-go]');
    if (gp) { goChapter(gp.dataset.go); return; }
    const g2 = e.target.closest('[data-go2]');
    if (g2) {
      const k = g2.dataset.go2;
      if (SPECIAL.includes(k)) { view = { kind: k, key: k }; }
      else { view = { kind: 'ch', key: k }; }
      document.getElementById('q').value = '';
      render();
      window.scrollTo({ top: 0 });
      return;
    }
    const jp = e.target.closest('a[data-jump]');
    if (jp) {
      e.preventDefault();
      const el = document.getElementById(jp.dataset.jump);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 58, behavior: 'smooth' });
      return;
    }
    const sm = e.target.closest('a[data-sum]');
    if (sm) {
      e.preventDefault();
      view = { kind: 'SUM', key: sm.dataset.sum };
      document.getElementById('q').value = '';
      render();
      return;
    }
    const fu = e.target.closest('a[data-full]');
    if (fu) {
      e.preventDefault();
      const task = fu.dataset.full;
      const ch = SUM.chapters.find(c => c.secs.some(s => s.subs.some(x => x.task === task)));
      if (ch) { view = { kind: 'ch', key: ch.key }; tierMode = 'all'; document.getElementById('q').value = ''; render(); }
      return;
    }
    const rd = e.target.closest('mark.rd');
    if (rd) { rd.classList.replace('rd', 'hl'); return; }
    const dk = e.target.closest('.dk');
    if (dk) {
      const k = dk.dataset.k;
      if (DONE[k]) delete DONE[k]; else DONE[k] = 1;
      saveDone();
      dk.classList.toggle('on', !!DONE[k]);
      dk.textContent = DONE[k] ? '已背' : '背';
      const pt = dk.closest('.pt'); if (pt) pt.classList.toggle('ok', !!DONE[k]);
      updateProg();
      return;
    }
    const b = e.target.closest('.toggle'); if (!b) return;
    const pt = document.getElementById(b.dataset.x);
    if (!pt) return;
    pt.classList.toggle('open');
    b.textContent = pt.classList.contains('open') ? '收起 ▴' : '证据 ▾';
  });

  (function () {
    const s = FIXDATA.stats;
    const manual = (s.ok || 0) + (s.wrong || 0) + (s.unsure || 0);
    document.getElementById('buildInfo').textContent =
      '数据构建 ' + (M.built || '') + ' · ' + M.courses.length + ' 门网课 · 题库 1504 题已核 ' +
      (manual + (s['自动分诊通过'] || 0)) + ' 题（逐题核 ' + manual + ' · 自动分诊 ' +
      (s['自动分诊通过'] || 0) + '）· 改判 ' + (s.wrong || 0) + ' 题 · 存疑 ' + (s.unsure || 0) + ' 题';
  })();

  function setRail(open) {
    document.body.classList.toggle('rail-open', !!open);
    const b = document.getElementById('railBtn');
    const s = document.getElementById('railShade');
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (s) s.setAttribute('aria-hidden', open ? 'false' : 'true');
  }
  function reloadFromStorage() {
    try { DONE = JSON.parse(localStorage.getItem('xigai.done') || '{}') || {}; } catch (e) { DONE = {}; }
    try { MC = JSON.parse(localStorage.getItem('xigai.subjmc') || '{}') || {}; } catch (e) { MC = {}; }
    EXCFG = { sel: {}, per: 0, ty: 'all', v: 2 };
    try {
      const s = JSON.parse(localStorage.getItem('xigai.exam.cfg') || 'null');
      if (s && !s.v) { s.per = 0; s.v = 2; }
      if (s && s.sel) EXCFG = Object.assign(EXCFG, s);
    } catch (e) { }
    try { EXPAPER = JSON.parse(localStorage.getItem('xigai.exam.paper') || 'null'); } catch (e) { EXPAPER = null; }
    try { EXANS = JSON.parse(localStorage.getItem('xigai.exam.ans') || '{}') || {}; } catch (e) { EXANS = {}; }
    EXGRADED = false;
    NPANS = npLoad('xigai.neupdf.ans', {});
    NPDONE = npLoad('xigai.neupdf.done', {});
    NPWRONG = npLoad('xigai.neupdf.wrong', {});
    NPMASTER = npLoad('xigai.neupdf.master', {});
    NPCFG = Object.assign(
      { mode: 'all', study: false, page: 1, size: 20, ns: 25, nm: 15, kw: '', ch: 'all' },
      npLoad('xigai.neupdf.cfg', {}));
    NPPAPER = npLoad('xigai.neupdf.paper', null);
    PKANS = packLoad('xigai.pack.ans', {});
    PKDONE = packLoad('xigai.pack.done', {});
    PKWRONG = packLoad('xigai.pack.wrong', {});
    PKMASTER = packLoad('xigai.pack.master', {});
    PKPAPERS = packLoad('xigai.pack.paper', {});
    PKCFG = Object.assign(
      { bank: PBANKS[0] ? PBANKS[0].key : '', mode: 'all', ch: 'all', study: false, page: 1, size: 30, ns: 25, nm: 15, kw: '' },
      packLoad('xigai.pack.cfg', {}));
    PNCFG = Object.assign({ doc: PNDOCS[0] ? PNDOCS[0].key : '', kw: '' }, packLoad('xigai.pack.notes', {}));
    updateProg();
    render();
  }
  const railBtn = document.getElementById('railBtn');
  const railShade = document.getElementById('railShade');
  if (railBtn) railBtn.addEventListener('click', () => setRail(!document.body.classList.contains('rail-open')));
  if (railShade) railShade.addEventListener('click', () => setRail(false));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('rail-open')) setRail(false);
  });
  if (window.XigaiSync && window.XigaiSync.bindApp) window.XigaiSync.bindApp({ reload: reloadFromStorage });

  renderRail();
  fromHash();
  render();
  updateProg();
  if (typeof window.addEventListener === 'function')
    window.addEventListener('hashchange', () => { if (fromHash()) render(); });
})();
