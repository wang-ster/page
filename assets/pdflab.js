/* =====================================================================
   SOC COMMAND — PdfLab
   Turns a worksheet-style lab PDF into Lab Builder blocks, in the browser.
     • PdfLab.fromFile(file)  → { title, code, category, description, content, stats }
     • PdfLab.fromLines(lines) (the converter on its own, used for testing)

   What it recognises (it is a best guess, so always review before publishing):
     • the biggest text on page 1                → lab title ("Lab 3D: X" → code LAB-3D)
     • "Task 1: …", "Part A …", bigger text      → section heading
     • "(5 points)", "(3 pts)"                   → points
     • "Answer:", "Response:", "Steps:", "Explanation:" → a typed-answer box
     • "Screenshot: …"                           → a screenshot upload
     • "Something: ___" or "Something: _X_"      → a fill-in item (one question each)
     • any other prompt with points, "Q1:" or "?" → a question
   No PDF data leaves the browser.
   ===================================================================== */
(function(root){
  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
  const WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const newId = () => Math.random().toString(36).slice(2, 10);

  /* ---------- 1. PDF → lines: { page, x, y, size, text } ---------- */
  const BULLET = /^[\s​ ❖•●▪◦○■□►▶➢➤✓✔◆◇\-–—*·]+$/;
  async function extract(buf){
    const pdfjs = await import(root.PDFLAB_PDFJS || PDFJS);
    if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = root.PDFLAB_WORKER || WORKER;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const lines = [];
    for (let p = 1; p <= doc.numPages; p++){
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const items = tc.items.filter(it => it.str !== undefined && it.str.length)
        .map(it => ({ x: it.transform[4], y: it.transform[5], w: it.width, h: Math.abs(it.transform[3]) || it.height, s: it.str }));
      lines.push(...groupLines(items, p));
    }
    return lines;
  }
  function groupLines(items, page){
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const it of items){
      const row = rows.find(r => Math.abs(r.y - it.y) < 3);
      if (row) row.items.push(it); else rows.push({ y: it.y, items: [it] });
    }
    return rows.sort((a, b) => b.y - a.y).map(r => {
      r.items.sort((a, b) => a.x - b.x);
      let text = '', end = null, x = null, size = 0, space = false;
      for (const it of r.items){
        if (!it.s.trim()){ if (end !== null){ end = Math.max(end, it.x + it.w); space = true; } continue; }
        if (x === null && !BULLET.test(it.s)) x = it.x;
        if (end !== null && (space || it.x - end > 1.2) && !/\s$/.test(text) && !/^\s/.test(it.s)) text += ' ';
        space = false;
        text += it.s; end = it.x + it.w; size = Math.max(size, it.h);
      }
      if (x === null) x = r.items[0].x;
      return { page, x, y: r.y, size, text };
    });
  }

  /* ---------- 2. lines → blocks ---------- */
  const clean = s => String(s).replace(/[​ ]/g, ' ').replace(/^[\s❖•●▪◦○■□►▶➢➤✓✔◆◇·*]+/, '').replace(/\s+/g, ' ').trim();
  const PTS = /\(\s*(\d+(?:\.\d+)?)\s*(?:pts?|points?|marks?)\s*\.?\s*\)/i;
  const MARKER = /^(answer|answers|response|your answer|steps|explanation|explain|notes?|reasoning|justification)\s*:?\s*$/i;
  const SHOT = /^(screenshot|screen shot|screen-shot|screen capture|snip|image|picture|photo)s?\b\s*:?\s*(.*)$/i;
  const HEAD = /^(task|part|section|activity|exercise|module|challenge)\s+[\w.]+\s*[:.\-–—]/i;
  const QNUM = /^(q(?:uestion)?\s*\d+[a-z]?|\d+[a-z]?)\s*[:.)]\s*/i;
  const FIELD = /^(name|date|period|class|block|teacher|hour|section|group|partner\(s\)|partners?)\s*:?\s*_*\s*$/i;
  const BLANK = /(_{2,}|_x_|\[\s*\]|\.{5,})/i;
  const STUB = /^(\d+[.)]|[a-z][.)]|_+|-+)$/i;

  function fromLines(raw){
    const lines = raw.map(l => ({ ...l, text: clean(l.text) })).filter(l => l.text && !/^(page\s*)?\d+(\s*(of|\/)\s*\d+)?$/i.test(l.text));
    if (!lines.length) throw new Error('No text found in this PDF. If it is a scanned page, it has no text to read: use a PDF exported from Word or Google Docs.');

    // body size = most common size
    const counts = {}; lines.forEach(l => { const k = Math.round(l.size); counts[k] = (counts[k] || 0) + l.text.length; });
    const body = +Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];

    // title = biggest line on page 1 (if clearly bigger than body text)
    const p1 = lines.filter(l => l.page === 1);
    const big = p1.reduce((m, l) => l.size > m.size ? l : m, p1[0] || lines[0]);
    let title = '', code = '', category = '', header = [];
    let start = 0;
    if (big && big.size >= body + 3){
      const ti = lines.indexOf(big);
      title = big.text;
      header = lines.slice(0, ti).map(l => l.text.replace(/\b(name|date|period|class|block|hour|group)\s*:\s*(_+|$)/gi, '').trim()).filter(t => t && !FIELD.test(t));
      start = ti + 1;
    }
    const m = title.match(/^(lab|activity|assignment|project|worksheet)\s*([\w.\-]+)\s*[:\-–—]\s*(.+)$/i);
    if (m){ code = (m[1].slice(0, 3).toUpperCase() === 'LAB' ? 'LAB' : m[1].toUpperCase()) + '-' + m[2].toUpperCase(); title = m[3].trim(); }
    header.forEach(h => { const u = h.match(/unit\s*[\w.]+\s*[-:–—]\s*(.+)$/i); if (u && !category) category = u[1].trim(); });

    // paragraphs
    const paras = [];
    let cur = null;
    const kindOf = t => MARKER.test(t) ? 'marker' : SHOT.test(t) ? 'shot' : STUB.test(t) ? 'stub' : FIELD.test(t) ? 'field' : null;
    for (let i = start; i < lines.length; i++){
      const l = lines[i], t = l.text;
      const head = HEAD.test(t) || (l.size >= body + 1.5 && t.length < 90);
      const kind = head ? 'head' : kindOf(t);
      const cont = cur && !kind && cur.kind === 'text' && l.page === cur.page && (Math.abs(l.x - cur.x) < 6 || (QNUM.test(cur.text) && l.x > cur.x && l.x - cur.x < 28))
        && cur.lastY - l.y < l.size * 1.9 && !QNUM.test(t) && !BLANK.test(cur.text) && !BLANK.test(t) && !/[:]$/.test(cur.text);
      if (cont){ cur.text += ' ' + t; cur.lastY = l.y; continue; }
      cur = { kind: kind || 'text', text: t, x: l.x, page: l.page, lastY: l.y };
      paras.push(cur);
    }

    const blocks = [];
    const T = body => blocks.push({ id: newId(), type: 'text', body });
    const Q = (body, points) => blocks.push({ id: newId(), type: 'question', body, points: points ?? null });
    const S = body => blocks.push({ id: newId(), type: 'screenshot', body });

    // intro
    const intro = [];
    if (header.length) intro.push('*' + header.join(' · ') + '*');
    let item = null;             // the prompt being collected
    const ptsOf = t => { const p = t.match(PTS); return p ? +p[1] : null; };
    const strip = t => t.replace(PTS, '').replace(QNUM, '').replace(/\s+([.?!,])/g, '$1').trim();
    const isQuestion = t => PTS.test(t) || QNUM.test(t) || /\?\s*(\(.*\))?$/.test(t);

    function flush(){
      if (!item) return;
      const { text, events } = item; item = null;
      const pts = ptsOf(text), prompt = strip(text);
      const subs = events.filter(e => e.t === 'sub'), shots = events.filter(e => e.t === 'shot');
      const answered = events.some(e => e.t === 'marker');
      const stepsAsked = events.some(e => e.t === 'marker' && /^steps/i.test(e.label));
      if (subs.length){
        const each = pts && Number.isInteger(pts / subs.length) ? pts / subs.length : null;
        T(prompt + (pts ? `\n\n*(${pts} points total${each ? `, ${each} each` : ''})*` : ''));
        subs.forEach(s => {
          const lines = [`**${s.label}**`];
          if (s.blank) lines.push('- **Answer:**');
          s.markers.forEach(mk => lines.push(`- **${mk}:**`));
          if (lines.length === 1) lines.push('- **Answer:**');
          Q(lines.join('\n'), each);
        });
        shots.forEach(s => S(s.body || prompt));
        return;
      }
      if (answered || (!shots.length && (isQuestion(text) || pts))){
        const note = shots.length && pts ? `\n\n*(${pts} points, together with the screenshot${shots.length > 1 ? 's' : ''} below)*` : '';
        Q(prompt + (stepsAsked && !/step/i.test(prompt) ? '\n\nList the steps, numbered.' : stepsAsked ? '\n\nNumber each step.' : '') + note, pts);
        shots.forEach(s => S(s.body || 'Upload a screenshot of your screen at this point.'));
        return;
      }
      if (shots.length){
        shots.forEach((s, i) => S((i ? '' : prompt + (s.body ? '\n\n' : '')) + (s.body || '') + (pts && !i ? ` *(${pts} points)*` : '')));
        return;
      }
      if (prompt){
        const last = blocks[blocks.length - 1];
        if (last && last.type === 'text' && !last._closed) last.body += '\n\n' + prompt; else T(prompt);
      }
    }

    for (const p of paras){
      const t = p.text;
      if (p.kind === 'field' || p.kind === 'stub') continue;
      if (p.kind === 'head'){
        flush();
        if (intro.length){ T(intro.join('\n\n')); intro.length = 0; }
        T('# ' + t.replace(PTS, '').trim() + (ptsOf(t) ? ` *(${ptsOf(t)} points)*` : ''));
        continue;
      }
      if (p.kind === 'marker'){
        const label = t.replace(/:\s*$/, '').replace(/^\w/, c => c.toUpperCase());
        if (!item){ item = { text: '', events: [] }; }
        const sub = [...item.events].reverse().find(e => e.t === 'sub');
        if (sub && /^(explanation|explain|reasoning|justification|notes?)/i.test(label)) sub.markers.push(label);
        else item.events.push({ t: 'marker', label });
        continue;
      }
      if (p.kind === 'shot'){
        const desc = (t.match(SHOT)[2] || '').replace(/^\((.*)\)$/, '$1').trim();
        if (!item) item = { text: '', events: [] };
        item.events.push({ t: 'shot', body: !desc ? '' : /^(of|showing|from|that|with|where|when)\b/i.test(desc) ? `Upload a screenshot ${desc}.`.replace(/\.\.$/, '.') : `Upload a screenshot: ${desc}` });
        continue;
      }
      // fill-in item inside a prompt ("Enforce password history: _X_")
      if (item && BLANK.test(t) && t.length < 140 && !item.events.some(e => e.t === 'shot')){
        const label = t.replace(BLANK, '').replace(/[:\s_]+$/, '').trim();
        item.events.push({ t: 'sub', label, blank: true, markers: [] });
        continue;
      }
      // a new prompt: is it a question or plain instructions?
      if (!item && intro.length && !isQuestion(t) && !blocks.length){ intro.push(t.replace(/^(directions|instructions)\s*:/i, '**$1:**')); continue; }
      flush();
      item = { text: t.replace(/^(directions|instructions|note)\s*:/i, '**$1:**'), events: [] };
    }
    flush();
    if (intro.length) T(intro.join('\n\n'));
    // first-line "Directions" with no header still deserves bold; done above
    blocks.forEach(b => delete b._closed);

    const content = blocks;
    const qs = content.filter(b => b.type === 'question'), ss = content.filter(b => b.type === 'screenshot');
    const total = qs.reduce((s, b) => s + (b.points || 0), 0);
    return {
      title, code, category, description: '',
      content,
      stats: { questions: qs.length, screenshots: ss.length, sections: content.filter(b => b.type === 'text' && /^# /.test(b.body)).length, points: total,
               shotPoints: ss.reduce((n, b) => n + (+(b.body.match(/\*\((\d+(?:\.\d+)?) points\)\*/) || [])[1] || 0), 0) }
    };
  }

  async function fromFile(file){
    if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) throw new Error('Please choose a PDF file.');
    const lines = await extract(await file.arrayBuffer());
    const out = fromLines(lines);
    if (!out.title) out.title = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
    return out;
  }

  const api = { fromFile, fromLines, groupLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PdfLab = api;
})(typeof window !== 'undefined' ? window : globalThis);
