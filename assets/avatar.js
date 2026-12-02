/* =====================================================================
   SOC COMMAND — profile picture editor
   Two ways to make a picture:
     • UPLOAD PHOTO: crop (drag + zoom), then pixelate at 5 levels, optional retro colours
     • PAINT AVATAR: 16×16 pixel painter (pencil, eraser, fill, colour picker, mirror, undo)
   Saved as a small image in the avatars table.
   ===================================================================== */
window.AvatarEditor = (function(){
  const PIXEL = { off: 128, light: 64, medium: 40, heavy: 24, extreme: 14 };
  const PIXEL_LABEL = { off: 'OFF', light: 'LIGHT', medium: 'MEDIUM', heavy: 'HEAVY', extreme: 'EXTREME' };
  const GRID = 16, CELL = 20;
  const PALETTE = ['#000000','#3b3b4f','#7a7a8c','#c9d6e8','#ffffff','#5c3516','#9a6230','#c98a50','#f2dcc0','#ffd0a8',
                   '#8e1f30','#ff3b5c','#ff8a3c','#f6c945','#fff1a8','#13804a','#39ff88','#1a5fa8','#3db8ff','#9ff4ff',
                   '#5a3a9a','#b48cff','#ff7ad9','#2a1e3a'];
  const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  const esc = s => Core.esc(s);

  function open(){
    const me = Core.me, sb = Core.sb;
    const current = Core.avatarCache[me.id] || '';
    let tab = 'upload', output = current, src = null;                     // src: uploaded HTMLImageElement
    let level = 'medium', retro = false, zoom = 1, cx = 0, cy = 0;        // upload state
    let pixels = Array(GRID * GRID).fill(null), color = '#3db8ff', tool = 'pencil', mirror = true, undo = [];

    const m = Core.modal(`
      <h3>PROFILE PICTURE</h3>
      <div class="filters" id="avTabs"></div>
      <div class="ave">
        <div class="ave-main" id="avMain"></div>
        <div class="ave-side">
          <label class="lbl" style="margin-top:0">PREVIEW</label>
          <div class="ave-prev">
            <span class="av big" id="pv1"></span>
            <div class="ave-prev-row"><span class="av" style="--s:48px" id="pv2"></span><span class="av" style="--s:28px" id="pv3"></span>
              <span class="hint">${esc(me.display_name || me.username)}</span></div>
          </div>
          <button class="btn green" id="avSave">SAVE PICTURE</button>
          <button class="btn red sm" id="avRemove" ${current ? '' : 'hidden'}>REMOVE MY PICTURE</button>
          <p class="err" id="avErr"></p>
          <p class="hint">Everyone in the class can see your picture. Keep it school-appropriate. Your CISO can remove it.</p>
        </div>
      </div>`, { wide: true });
    const $ = s => m.el.querySelector(s);

    function preview(){
      ['#pv1', '#pv2', '#pv3'].forEach(id => {
        const el = $(id);
        el.innerHTML = output ? `<img src="${output}" alt="" class="${/^data:image\/png/.test(output) ? 'pxl' : ''}">` : '<span class="hint">NONE</span>';
      });
      $('#avSave').disabled = !output || output === current;
    }

    function tabs(){
      $('#avTabs').innerHTML = [['upload', '📷 UPLOAD PHOTO'], ['paint', '🎨 PAINT AVATAR']].map(([k, l]) =>
        `<button class="fchip ${tab === k ? 'on' : ''}" data-t="${k}">${l}</button>`).join('');
      m.el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; tabs(); tab === 'upload' ? drawUpload() : drawPaint(); });
    }

    /* ======================= UPLOAD ======================= */
    function drawUpload(){
      if (!src){
        $('#avMain').innerHTML = `<div class="lk-drop ave-drop" tabindex="0" id="avDrop">
            <b>📷 Choose a photo</b><span>Click to pick a file · drag one here · or click and press <kbd>Ctrl</kbd>+<kbd>V</kbd></span>
            <input type="file" accept="image/*" hidden id="avFile"></div>`;
        const d = $('#avDrop'), f = $('#avFile');
        d.onclick = () => f.click();
        f.onchange = () => load(f.files[0]);
        d.addEventListener('paste', e => { const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/')); if (it){ e.preventDefault(); load(it.getAsFile()); } });
        d.addEventListener('dragover', e => { e.preventDefault(); d.classList.add('over'); });
        d.addEventListener('dragleave', () => d.classList.remove('over'));
        d.addEventListener('drop', e => { e.preventDefault(); d.classList.remove('over'); load(e.dataTransfer.files[0]); });
        return;
      }
      $('#avMain').innerHTML = `
        <canvas id="avView" width="256" height="256" class="ave-view" title="Drag to move the picture"></canvas>
        <label class="lbl">ZOOM</label><input type="range" class="range" id="avZoom" min="1" max="4" step="0.05" value="${zoom}">
        <label class="lbl">PIXELATE</label>
        <div class="filters">${Object.keys(PIXEL).map(k => `<button class="fchip ${level === k ? 'on' : ''}" data-l="${k}">${PIXEL_LABEL[k]}</button>`).join('')}</div>
        <label class="chk"><input type="checkbox" id="avRetro" ${retro ? 'checked' : ''}> Retro colors (fewer colors, game-style)</label>
        <button class="btn sm ghost" id="avOther" style="margin-top:10px">CHOOSE ANOTHER PHOTO</button>`;
      const v = $('#avView');
      let drag = null;
      v.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, cx, cy }; v.setPointerCapture(e.pointerId); };
      v.onpointermove = e => {
        if (!drag) return;
        const side = Math.min(src.width, src.height) / zoom, k = side / v.getBoundingClientRect().width;
        cx = drag.cx - (e.clientX - drag.x) * k; cy = drag.cy - (e.clientY - drag.y) * k; renderUpload();
      };
      v.onpointerup = v.onpointercancel = () => { drag = null; };
      $('#avZoom').oninput = e => { zoom = +e.target.value; renderUpload(); };
      m.el.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { level = b.dataset.l; drawUpload(); });
      $('#avRetro').onchange = e => { retro = e.target.checked; renderUpload(); };
      $('#avOther').onclick = () => { src = null; drawUpload(); };
      renderUpload();
    }
    function load(file){
      if (!file || !/^image\//.test(file.type)) return $('#avErr').textContent = 'Please choose an image file.';
      if (file.size > 15 * 1024 * 1024) return $('#avErr').textContent = 'That image is larger than 15 MB.';
      const img = new Image();
      img.onload = () => { src = img; zoom = 1; cx = img.width / 2; cy = img.height / 2; $('#avErr').textContent = ''; drawUpload(); };
      img.onerror = () => $('#avErr').textContent = 'This browser cannot read that image.';
      img.src = URL.createObjectURL(file);
    }
    function crop(){
      const side = Math.min(src.width, src.height) / zoom;
      cx = Math.min(src.width - side / 2, Math.max(side / 2, cx));
      cy = Math.min(src.height - side / 2, Math.max(side / 2, cy));
      return [cx - side / 2, cy - side / 2, side];
    }
    function renderUpload(){
      const [sx, sy, side] = crop();
      // big square view (smooth)
      const v = $('#avView'), vc = v.getContext('2d');
      vc.imageSmoothingQuality = 'high'; vc.drawImage(src, sx, sy, side, side, 0, 0, 256, 256);
      // shrink to the pixel size, a step at a time so it stays clean
      const N = PIXEL[level];
      let cur = document.createElement('canvas'); cur.width = cur.height = 256;
      const cc = cur.getContext('2d'); cc.imageSmoothingQuality = 'high'; cc.drawImage(src, sx, sy, side, side, 0, 0, 256, 256);
      let size = 256;
      while (size / 2 >= N){ const t = document.createElement('canvas'); t.width = t.height = size = Math.round(size / 2); t.getContext('2d').drawImage(cur, 0, 0, size, size); cur = t; }
      const out = document.createElement('canvas'); out.width = out.height = N;
      const oc = out.getContext('2d'); oc.imageSmoothingQuality = 'high'; oc.drawImage(cur, 0, 0, N, N);
      if (retro){
        const d = oc.getImageData(0, 0, N, N), a = d.data, L = 6, step = 255 / (L - 1);
        for (let i = 0; i < a.length; i += 4){
          const px = (i / 4) % N, py = (i / 4 / N) | 0, e = (bayer[(py % 4) * 4 + px % 4] / 16 - 0.5) * step * 0.3;   // light dither: fewer speckles
          for (let k = 0; k < 3; k++) a[i + k] = Math.round(Math.min(255, Math.max(0, a[i + k] + e)) / step) * step;
        }
        oc.putImageData(d, 0, 0);
      }
      output = level === 'off' && !retro ? out.toDataURL('image/jpeg', 0.85) : out.toDataURL('image/png');
      preview();
    }

    /* ======================= PAINT ======================= */
    function fromIcon(){
      const { PAL, ICONS } = Core.pixelArt, rows = ICONS.analyst, ox = 2, oy = 2;
      pixels = Array(GRID * GRID).fill(null);
      rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) pixels[(y + oy) * GRID + x + ox] = PAL[ch]; }));
    }
    function fromImage(url, done){
      const img = new Image();
      img.onload = () => {
        if (img.width !== GRID || img.height !== GRID) return done(false);
        const c = document.createElement('canvas'); c.width = c.height = GRID;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const a = x.getImageData(0, 0, GRID, GRID).data;
        pixels = pixels.map((_, i) => a[i*4 + 3] < 128 ? null : '#' + [0, 1, 2].map(k => a[i*4 + k].toString(16).padStart(2, '0')).join(''));
        done(true);
      };
      img.onerror = () => done(false);
      img.src = url;
    }
    function drawPaint(){
      $('#avMain').innerHTML = `
        <div class="paint-bar">
          ${[['pencil','✏ PENCIL'],['eraser','⌫ ERASER'],['fill','🪣 FILL'],['picker','💧 PICK COLOR']].map(([k, l]) =>
            `<button class="fchip ${tool === k ? 'on' : ''}" data-tool="${k}">${l}</button>`).join('')}
          <button class="fchip ${mirror ? 'on' : ''}" id="pMirror" title="Paint both halves at once, like a face">⇋ MIRROR</button>
        </div>
        <canvas id="pCanvas" width="${GRID * CELL}" height="${GRID * CELL}" class="paint-canvas"></canvas>
        <div class="palette">${PALETTE.map(c => `<button class="sw ${c === color ? 'on' : ''}" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('')}
          <label class="sw custom" title="Any color"><input type="color" id="pCustom" value="${color}"></label></div>
        <div class="paint-bar">
          <button class="btn sm ghost" id="pUndo">↶ UNDO</button>
          <button class="btn sm ghost" id="pClear">CLEAR</button>
          <button class="btn sm ghost" id="pStart">START FROM DEFAULT AVATAR</button>
        </div>`;
      const c = $('#pCanvas'), x = c.getContext('2d');
      const paint = () => {
        for (let y = 0; y < GRID; y++) for (let i = 0; i < GRID; i++){
          const v = pixels[y * GRID + i];
          x.fillStyle = v || (((i + y) % 2) ? '#1a2a3e' : '#22354d');           // checkerboard = transparent
          x.fillRect(i * CELL, y * CELL, CELL, CELL);
        }
        x.strokeStyle = 'rgba(255,255,255,.07)';
        for (let k = 0; k <= GRID; k++){ x.beginPath(); x.moveTo(k * CELL + .5, 0); x.lineTo(k * CELL + .5, GRID * CELL); x.stroke();
                                         x.beginPath(); x.moveTo(0, k * CELL + .5); x.lineTo(GRID * CELL, k * CELL + .5); x.stroke(); }
        if (mirror){ x.strokeStyle = 'rgba(61,240,255,.35)'; x.beginPath(); x.moveTo(GRID * CELL / 2, 0); x.lineTo(GRID * CELL / 2, GRID * CELL); x.stroke(); }
        // output
        const o = document.createElement('canvas'); o.width = o.height = GRID;
        const ox = o.getContext('2d');
        pixels.forEach((v, i) => { if (v){ ox.fillStyle = v; ox.fillRect(i % GRID, (i / GRID) | 0, 1, 1); } });
        output = pixels.some(Boolean) ? o.toDataURL('image/png') : '';
        preview();
      };
      const cellAt = e => { const r = c.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * GRID), Math.floor((e.clientY - r.top) / r.height * GRID)]; };
      const set = (i, y, v) => { if (i < 0 || y < 0 || i >= GRID || y >= GRID) return; pixels[y * GRID + i] = v; if (mirror) pixels[y * GRID + (GRID - 1 - i)] = v; };
      const fill = (i, y, v) => {
        const target = pixels[y * GRID + i]; if (target === v) return;
        const st = [[i, y]];
        while (st.length){ const [a, b] = st.pop(); if (a < 0 || b < 0 || a >= GRID || b >= GRID || pixels[b * GRID + a] !== target) continue;
          pixels[b * GRID + a] = v; st.push([a+1, b], [a-1, b], [a, b+1], [a, b-1]); }
      };
      let down = false;
      const act = (e, first) => {
        const [i, y] = cellAt(e);
        if (tool === 'picker'){ const v = pixels[y * GRID + i]; if (v){ color = v; drawPaint(); } return; }
        if (first) undo.push(pixels.slice());
        if (tool === 'fill'){ if (first){ fill(i, y, color); if (mirror) fill(GRID - 1 - i, y, color); } }
        else set(i, y, tool === 'eraser' ? null : color);
        paint();
      };
      c.onpointerdown = e => { down = true; c.setPointerCapture(e.pointerId); act(e, true); };
      c.onpointermove = e => { if (down && (tool === 'pencil' || tool === 'eraser')) act(e, false); };
      c.onpointerup = c.onpointercancel = () => { down = false; };
      m.el.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { tool = b.dataset.tool; drawPaint(); });
      $('#pMirror').onclick = () => { mirror = !mirror; drawPaint(); };
      m.el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { color = b.dataset.c; if (tool === 'eraser' || tool === 'picker') tool = 'pencil'; drawPaint(); });
      $('#pCustom').oninput = e => { color = e.target.value; };
      $('#pCustom').onchange = () => { if (tool === 'eraser' || tool === 'picker') tool = 'pencil'; drawPaint(); };
      $('#pUndo').onclick = () => { if (undo.length){ pixels = undo.pop(); paint(); } };
      $('#pClear').onclick = () => { undo.push(pixels.slice()); pixels = Array(GRID * GRID).fill(null); paint(); };
      $('#pStart').onclick = () => { undo.push(pixels.slice()); fromIcon(); paint(); };
      paint();
    }

    /* ======================= SAVE / REMOVE ======================= */
    $('#avSave').onclick = async () => {
      if (!output) return;
      if (output.length > 140000) return $('#avErr').textContent = 'That picture is too detailed. Try more pixelation.';
      $('#avSave').disabled = true;
      const { error } = await sb.from('avatars').upsert({ user_id: me.id, image: output, updated_at: new Date().toISOString() });
      if (error){ $('#avSave').disabled = false; return $('#avErr').textContent = /avatars/.test(error.message)
        ? 'Profile pictures are not set up yet. Your CISO needs to run supabase/update-avatars.sql.' : error.message; }
      Core.setAvatar(me.id, output);
      document.querySelectorAll('[data-av-refresh]').forEach(el => el.dispatchEvent(new Event('avatar-changed')));
      m.close(); Core.toast('PICTURE SAVED', 'Looking sharp.');
    };
    $('#avRemove').onclick = async () => {
      if (!await Core.confirmBox('REMOVE PICTURE', 'Go back to the default pixel avatar?', 'REMOVE', true)) return;
      const { error } = await sb.from('avatars').delete().eq('user_id', me.id);
      if (error) return Core.toast('ERROR', error.message);
      Core.setAvatar(me.id, ''); m.close(); Core.toast('PICTURE REMOVED');
    };

    // start where it makes sense: a painted (16×16) picture opens in the painter
    tabs();
    if (current) fromImage(current, ok => { if (ok){ tab = 'paint'; tabs(); drawPaint(); } else { drawUpload(); } preview(); });
    else { fromIcon(); drawUpload(); preview(); }
  }

  return { open };
})();
