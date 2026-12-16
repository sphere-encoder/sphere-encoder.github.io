(function () {
  'use strict';
  const D = window.SITE_DATA;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const preload = urls => urls.forEach(u => { const i = new Image(); i.src = u; });

  function stack(frame, srcs, alts) {
    frame.querySelectorAll('img:not(.overlay)').forEach(i => i.remove());
    const imgs = srcs.map((src, k) => {
      const im = el('img');
      im.src = src; im.alt = alts ? alts[k] : ''; im.decoding = 'async';
      frame.insertBefore(im, frame.firstChild);
      return im;
    });
    return { show: k => imgs.forEach((im, j) => im.classList.toggle('on', j === k)) };
  }

  function group(root, cls, items, render, onPick) {
    root.textContent = '';
    const btns = items.map((item, k) => {
      const b = el('button', cls);
      b.type = 'button'; b.setAttribute('role', 'tab');
      render(b, item);
      b.addEventListener('click', () => pick(k));
      root.appendChild(b);
      return b;
    });
    function pick(k) {
      btns.forEach((b, j) => { b.classList.toggle('on', j === k); b.setAttribute('aria-selected', j === k); });
      onPick(k);
    }
    return pick;
  }

  function carousel(root, n, render, label) {
    const count = $('.count', root), name = $('.label', root);
    let k = 0;
    function go(j) {
      k = ((j % n) + n) % n;
      count.textContent = (k + 1) + ' / ' + n;
      name.textContent = label ? label(k) : '';
      render(k, ((k + 1) % n));
    }
    $('.nav.prev', root).addEventListener('click', () => go(k - 1));
    $('.nav.next', root).addEventListener('click', () => go(k + 1));
    root.addEventListener('keydown', e => {
      if (e.target.matches('input')) return;
      if (e.key === 'ArrowLeft') { go(k - 1); e.preventDefault(); }
      if (e.key === 'ArrowRight') { go(k + 1); e.preventDefault(); }
    });
    let x0 = null;
    root.addEventListener('touchstart', e => { x0 = e.target.closest('input, .ticks, .abl-cell') ? null : e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', e => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 50) go(k + (dx < 0 ? 1 : -1));
    }, { passive: true });
    go(0);
  }

  // Lightbox
  const box = $('#lightbox');
  const boxImg = $('img', box), boxCap = $('figcaption', box);
  let set = [], at = 0;
  const arrow = (cls, label, d) => {
    const b = el('button', 'lb-nav ' + cls);
    b.type = 'button'; b.setAttribute('aria-label', label);
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (d < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7') +
      '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    b.addEventListener('click', e => { e.stopPropagation(); step(d); });
    box.appendChild(b);
    return b;
  };
  const prevBtn = arrow('prev', 'Previous image', -1), nextBtn = arrow('next', 'Next image', 1);
  const count = el('span', 'lb-count'); box.appendChild(count);
  function show(i) {
    at = (i + set.length) % set.length;
    boxImg.src = set[at].src; boxImg.alt = set[at].alt || ''; boxCap.textContent = set[at].alt || '';
    const many = set.length > 1;
    prevBtn.hidden = nextBtn.hidden = count.hidden = !many;
    count.textContent = many ? (at + 1) + ' / ' + set.length : '';
  }
  function step(d) { if (set.length > 1) show(at + d); }
  let openedAt = 0;
  function zoom(src, alt, list, i) {
    set = list && list.length ? list : [{ src, alt }];
    show(list && list.length ? i || 0 : 0);
    box.hidden = false;
    openedAt = performance.now();
  }
  box.addEventListener('click', e => { if (e.target === boxImg) return; box.hidden = true; boxImg.removeAttribute('src'); });
  boxImg.addEventListener('click', e => { e.stopPropagation(); if (set.length > 1) step(1); else box.click(); });
  document.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'Escape') box.click();
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); step(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); step(1); }
  }, true);
  let sx = null, sy = null;
  box.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', e => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    sx = sy = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    else if (Math.abs(dy) > 50) box.click();
  }, { passive: true });
  box.addEventListener('wheel', () => { if (!box.hidden && performance.now() - openedAt > 400) box.click(); }, { passive: true });
  document.addEventListener('click', e => {
    const z = e.target.closest('.zoomable');
    if (!z) return;
    const pick = el => (el.tagName === 'IMG' ? el : (el.querySelector('img.on') || el.querySelector('img')));
    const im = pick(z);
    if (!im) return;
    zoom(im.dataset.full || im.currentSrc || im.src, im.alt);
  });

  // Gallery
  (function gallery() {
    const root = $('#mosaic'), bar = $('#mosaic-prompt');
    const touch = window.matchMedia('(hover: none)').matches;
    const idle = touch ? 'Tap an image to read its prompt.' : 'Hover an image to read its prompt.';
    let active = null;
    const heroSet = D.hero.map(t => ({ src: t.src, alt: t.prompt }));
    function set(tile, prompt) {
      if (active) active.classList.remove('on');
      active = tile;
      root.classList.toggle('active', !!tile);
      if (tile) tile.classList.add('on');
      bar.classList.toggle('idle', !tile);
      bar.textContent = tile ? prompt : idle;
    }
    set(null);
    D.hero.forEach(t => {
      const tile = el('div', 'tile' + (t.large ? ' large' : ''));
      tile.tabIndex = 0;
      tile.style.gridColumn = t.col + ' / span ' + (t.large ? 2 : 1);
      tile.style.gridRow = t.row + ' / span ' + (t.large ? 2 : 1);
      const im = el('img'); im.src = t.src; im.alt = t.prompt; im.loading = 'lazy';
      tile.appendChild(im);
      tile.addEventListener('mouseenter', () => set(tile, t.prompt));
      tile.addEventListener('focus', () => set(tile, t.prompt));
      let wasOn = false;
      tile.addEventListener('pointerdown', () => { wasOn = active === tile; });
      tile.addEventListener('click', () => {
        if (touch && !wasOn) set(tile, t.prompt);
        else zoom(t.src, t.prompt, heroSet, D.hero.indexOf(t));
      });
      tile.addEventListener('keydown', e => { if (e.key === 'Enter') zoom(t.src, t.prompt, heroSet, D.hero.indexOf(t)); });
      root.appendChild(tile);
    });
    if (!touch) root.addEventListener('mouseleave', () => set(null));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => { if (!es[0].isIntersecting && active) set(null); }, { threshold: 0.15 }).observe(root);
    }
  })();

  // One-step editing row
  (function editRow() {
    const groups = {};
    document.querySelectorAll('#erow .etile').forEach(f => (groups[f.dataset.group] = groups[f.dataset.group] || []).push(f));
    Object.values(groups).forEach(tiles => {
      const set = tiles.map(f => { const im = f.querySelector('.eimg img'); return { src: im.dataset.full || im.getAttribute('src'), alt: im.alt }; });
      tiles.forEach((f, i) => {
        const t = f.querySelector('.eimg');
        t.tabIndex = 0;
        t.addEventListener('click', () => zoom(null, null, set, i));
        t.addEventListener('keydown', e => { if (e.key === 'Enter') zoom(null, null, set, i); });
      });
    });
  })();

  // Zoom box shared by a set of images
  function linkedZoom(cells, cx, cy, mode, size) {
    const inset = mode === 'inset' || mode === true, side = mode === 'side';
    let W = inset ? 0.2 : side ? size || 0.125 : 0.3, H = inset ? 0.2 : side ? size || 0.125 : 0.15;
    const IN = 0.04, IW = 0.42;
    const st = { cx, cy, corner: '' };
    const frames = cells.map(cell => {
      const im = $('img', cell);
      const frame = el('span', 'zc-frame'), detail = el('span', inset ? 'zc-inset' : side ? 'zc-side' : 'zc-detail');
      cell.insertBefore(frame, im);
      frame.append(im, el('span', 'zc-lens'));
      detail.style.backgroundImage = 'url("' + (im.dataset.full || im.getAttribute('src')) + '")';
      detail.setAttribute('aria-hidden', 'true');
      if (inset) frame.append(detail);
      else if (side) { cell.after(detail); detail.style.setProperty('--w', W); detail.style.setProperty('--h', H); }
      else cell.append(detail);
      cell.style.setProperty('--w', W);
      cell.style.setProperty('--h', H);
      frame.tabIndex = 0;
      frame.setAttribute('role', 'img');
      frame.setAttribute('aria-label', im.alt);
      return frame;
    });
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    function place(nx, ny) {
      st.cx = clamp(nx, W / 2, 1 - W / 2);
      st.cy = clamp(ny, H / 2, 1 - H / 2);
      const x = st.cx - W / 2, y = st.cy - H / 2;
      if (inset) {
        const overlap = c => {
          const ix = c.includes('l') ? IN : 1 - IN - IW, iy = c.includes('t') ? IN : 1 - IN - IW;
          const w = Math.min(x + W, ix + IW) - Math.max(x, ix), h = Math.min(y + H, iy + IW) - Math.max(y, iy);
          return w > 0 && h > 0 ? w * h : 0;
        };
        if (overlap(st.corner) > 0) st.corner = ['', 'l', 't', 'lt'].reduce((b, c) => (overlap(c) < overlap(b) ? c : b), '');
      }
      cells.forEach(cell => {
        const sd = side && cell.nextElementSibling;
        if (sd) { sd.style.setProperty('--x', x.toFixed(4)); sd.style.setProperty('--y', y.toFixed(4)); }
        cell.style.setProperty('--x', x.toFixed(4));
        cell.style.setProperty('--y', y.toFixed(4));
        cell.classList.toggle('at-l', st.corner.includes('l'));
        cell.classList.toggle('at-t', st.corner.includes('t'));
      });
    }
    const at = (f, e) => { const b = f.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
    place(cx, cy);
    frames.forEach(frame => {
      const im = $('img', frame);
      const big = () => {
        const items = frames.map(f => $('img', f));
        zoom(null, null, items.map(i => ({ src: i.dataset.full || i.currentSrc || i.src, alt: i.alt })), items.indexOf(im));
      };
      const off = () => !!frame.closest('.zoom-off');
      frame.addEventListener('pointerdown', e => { if (e.button === 0 && !off()) place(...at(frame, e)); });
      frame.addEventListener('pointermove', e => { if (e.buttons & 1 && !off()) place(...at(frame, e)); });
      frame.addEventListener('click', () => { if (off()) big(); });
      frame.addEventListener('dblclick', () => { if (!off()) big(); });
      frame.addEventListener('keydown', e => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (d) { e.preventDefault(); e.stopPropagation(); place(st.cx + d[0] * 0.04, st.cy + d[1] * 0.04); }
        else if (e.key === 'Enter') big();
      });
    });
    st.setSize = v => {
      W = H = v;
      cells.forEach(cell => {
        [cell, cell.nextElementSibling].forEach(n => { if (n) { n.style.setProperty('--w', W); n.style.setProperty('--h', H); } });
      });
      place(st.cx, st.cy);
    };
    return st;
  }

  // One step, from scratch
  (function compare() {
    const root = $('#compare'), quote = $('.prompt', root), triple = $('.triple', root);
    const bundles = {};
    const thumbs = k => bundles[k] || (bundles[k] = fetch('preview/compare-thumbs/' + String(k + 1).padStart(2, '0') + '.json')
      .then(r => (r.ok ? r.json() : {})).catch(() => ({})));
    function shot(image, alt) {
      const s = el('div', 'shot abl-cell'), im = el('img');
      im.alt = alt; im.decoding = 'async'; im.dataset.full = image.src;
      im.addEventListener('load', () => im.classList.add('ready'));
      im.src = image.src;
      s.appendChild(im);
      return s;
    }
    const zoomToggle = $('#compare-zoom');
    if (zoomToggle) zoomToggle.addEventListener('change', () => root.classList.toggle('zoom-off', !zoomToggle.checked));
    const PAPERS = { 'Priming': 'https://arxiv.org/abs/2610.20331', 'TiM': 'https://arxiv.org/abs/2509.04394' };
    let cur = 0;
    let ticket = 0, seed = 0, zoomAt = null, zoomSize = 0.195;
    root.querySelectorAll('.zoom-level button').forEach(btn => btn.addEventListener('click', () => {
      zoomSize = Number(btn.dataset.size);
      root.querySelectorAll('.zoom-level button').forEach(x => x.classList.toggle('on', x === btn));
      if (zoomAt) zoomAt.setSize(zoomSize);
    }));
    function draw(S) {
      triple.textContent = '';
      S.models.forEach(m => {
        const fig = el('figure', 'zfig'), cap = el('figcaption');
        const many = m.images.length > 1, sd = Math.min(seed, m.images.length - 1);
        const alt = s => m.model + (many ? ', seed ' + s : '') + ': ' + S.prompt;
        fig.appendChild(shot(m.images[sd], alt(sd)));
        if (many) {
          const row = el('div', 'seeds');
          m.images.forEach((image, j) => {
            const t = el('button', 'seed-thumb' + (j === sd ? ' on' : '')), ti = el('img');
            t.type = 'button'; t.setAttribute('aria-label', 'Show seed ' + j);
            t.setAttribute('aria-pressed', j === sd);
            ti.alt = ''; ti.decoding = 'async'; ti.dataset.thumb = image.thumb; ti.dataset.fallback = image.src;
            t.append(ti, el('span', 'seed-lab', 'seed ' + j));
            t.addEventListener('click', () => { if (j !== seed) { seed = j; draw(S); } });
            row.appendChild(t);
          });
          fig.appendChild(row);
        }
        const paper = PAPERS[m.model];
        if (paper) { const a = el('a', null, m.model); a.href = paper; a.target = '_blank'; a.rel = 'noopener'; cap.append(a); }
        else cap.append(m.model);
        fig.appendChild(cap);
        triple.appendChild(fig);
      });
      const cells = Array.from(triple.querySelectorAll('.shot.abl-cell'));
      const def = S.zoom || [0.5, 0.5];
      if (cells.length) {
        zoomAt = linkedZoom(cells, zoomAt ? zoomAt.cx : def[0], zoomAt ? zoomAt.cy : def[1], 'side', zoomSize);
      }
      const mine = ticket;
      thumbs(cur).then(b => {
        if (mine !== ticket) return;
        triple.querySelectorAll('.seed-thumb img').forEach(im => { if (!im.src) im.src = b[im.dataset.thumb] || im.dataset.fallback; });
      });
    }
    carousel(root, D.compare.length, (k, next) => {
      const S = D.compare[k];
      ticket++;
      quote.textContent = S.prompt;
      seed = 0; zoomAt = null; cur = k;
      draw(S);
      thumbs(next);
      preload(D.compare[next].models.map(m => m.images[0].src));
    });
  })();

  // Zero-shot editing
  (function edit() {
    const root = $('#edit');
    const inFrame = $('#edit-input'), outFrame = $('#edit-output');
    const label = $('#edit-output-label'), mask = $('#edit-mask');
    const overlay = el('img', 'overlay on'); overlay.alt = '';
    inFrame.appendChild(overlay);
    mask.addEventListener('change', () => overlay.classList.toggle('on', mask.checked));
    let last = 0;
    carousel(root, D.edit.length, (s, next) => {
      const S = D.edit[s];
      stack(inFrame, [S.input], ['Input: ' + S.label]).show(0);
      overlay.src = S.subject;
      const out = stack(outFrame, S.ops.map(o => o.src), S.ops.map(o => S.label + ', ' + o.name.toLowerCase() + (o.sub ? ', ' + o.sub : '')));
      group($('#edit-ops'), 'opt', S.ops, (b, o) => {
        b.textContent = o.name;
        if (o.sub) b.appendChild(el('small', null, o.sub));
      }, k => {
        last = k;
        const o = S.ops[k];
        out.show(k);
        label.textContent = o.name;
        if (o.sub) label.appendChild(el('span', 'sub', ' ' + o.sub));
      })(Math.min(last, S.ops.length - 1));
      const N = D.edit[next];
      preload([N.input, N.subject, N.ops[Math.min(last, N.ops.length - 1)].src]);
    }, s => D.edit[s].label);
  })();

  // Zero-shot layout control
  (function layout() {
    const root = $('#layout'), quote = $('.prompt', root);
    const slider = $('#layout-slider'), ticks = $('#layout-ticks'), play = $('#layout-play');
    let out, maps, ex, timer = null;
    function show(k) {
      k = Number(k);
      slider.value = k; out.show(k); maps.show(k);
      ticks.querySelectorAll('span').forEach((t, j) => t.classList.toggle('on', j === k));
    }
    function stop() { clearInterval(timer); timer = null; play.classList.remove('on'); play.setAttribute('aria-label', 'Play'); }
    function start() {
      play.classList.add('on'); play.setAttribute('aria-label', 'Pause');
      timer = setInterval(() => show((Number(slider.value) + 1) % ex.frames.length), 1100);
    }
    slider.addEventListener('input', () => { stop(); show(slider.value); });
    play.addEventListener('click', () => (timer ? stop() : start()));
    carousel(root, D.layout.length, (e, next) => {
      stop();
      ex = D.layout[e];
      quote.textContent = ex.caption;
      out = stack($('#layout-out'), ex.frames.map(f => f.src), ex.frames.map((f, j) => ex.caption + ' (painted map ' + f.tick + ')'));
      maps = stack($('#layout-map'), ex.frames.map(f => f.map), ex.frames.map(f => 'Painted class map ' + f.tick));
      slider.max = ex.frames.length - 1;
      ticks.textContent = '';
      ex.frames.forEach((f, j) => {
        const t = el('span', null, f.tick);
        t.addEventListener('click', () => { stop(); show(j); });
        ticks.appendChild(t);
      });
      show(0);
      const N = D.layout[next];
      preload([N.frames[0].src, N.frames[0].map]);
    }, e => D.layout[e].label);
  })();

  // Fine-tuned editing and control
  (function controls() {
    const root = $('#controls');
    const inFrame = $('#controls-in'), outFrame = $('#controls-out'), inLabel = $('#controls-in-label');
    const text = $('#controls-text'), kind = $('#controls-kind');
    let last = 0;
    carousel(root, D.controls.length, (c, next) => {
      const C = D.controls[c];
      stack($('#controls-src'), [C.input], [C.label + ': source image']).show(0);
      const ins = stack(inFrame, C.tasks.map(t => t.in), C.tasks.map(t => C.label + ', ' + t.name.toLowerCase() + ': ' + t.in_title.toLowerCase()));
      const outs = stack(outFrame, C.tasks.map(t => t.out), C.tasks.map(t => C.label + ', ' + t.name.toLowerCase() + ': ' + t.text));
      group($('#controls-tasks'), 'opt', C.tasks, (b, t) => { b.textContent = t.name; }, k => {
        last = k;
        const t = C.tasks[k];
        ins.show(k); outs.show(k);
        const same = t.in === C.input;
        inFrame.hidden = same;
        $('#controls-instr').hidden = !same;
        $('p', $('#controls-instr')).textContent = same ? t.text : '';
        inLabel.textContent = same ? (t.kind === 'instruction' ? 'Instruction' : 'Caption') : t.in_title;
        if (!same && t.in_note) inLabel.appendChild(el('span', 'sub', ' (' + t.in_note + ')'));
        kind.textContent = t.kind;
        text.textContent = t.text;
      })(last);
      const N = D.controls[next].tasks[last];
      preload([D.controls[next].input, N.in, N.out]);
    }, c => D.controls[c].label);
  })();

  // Loss ablation
  (function ablationZoom() {
    const root = $('#ablation');
    if (!root) return;
    root.querySelectorAll('.abl-row[data-row]').forEach(r => {
      const c = (r.dataset.zoom || '0.5 0.5').split(/\s+/).map(Number);
      const cells = Array.from(root.querySelectorAll('.abl-cell[data-row="' + r.dataset.row + '"]'));
      if (cells.length) linkedZoom(cells, c[0], c[1], 'inset');
    });
  })();

  // Walks on the sphere
  (function walks() {
    const root = $('#walks');
    if (!root) return;
    const SW = window.SITE_WALKS || {};
    const KINDS = [
      { id: 'caption', from: 'text', name: 'Caption', group: 'S3-L', title: 'Caption walk' },
      { id: 'noise', from: 'noise', name: 'Noise', group: 'S3-L', title: 'Noise walk' },
      { id: 'both', from: 'joint', name: 'Both', group: 'S3-L', title: 'Caption and noise walk' },
      { id: 'attribute', from: 'attribute', name: 'Attribute', group: 'S3-L', title: 'Attribute walk' },
      { id: 'edit', from: 'edit', name: 'Edit strength', group: 'Fine-tuned', title: 'Edit-strength walk' },
      { id: 'depth', from: 'depth', name: 'Shape control', group: 'Fine-tuned', title: 'Caption walk with a fixed shape (depth map)' },
    ];
    const PICK = { noise: ['balloon', 'bell-pepper', 'tulip', 'ocean-wave', 'floating-island', 'autumn-leaf', 'cloud-sunset',
      'mandala', 'stained-glass-lighthouse', 'charcoal-lighthouse', 'butterfly', 'rose'] };
    const DIR_COLORS = ['#b45309', '#7c3aed', '#374151', '#0f766e', '#2563eb'];
    const DIRECTION_NAMES = { impressionist: 'impressionist painting' };
    const all = [];
    KINDS.forEach(k => {
      let list = k.from && SW[k.from] || [];
      if (PICK[k.from]) list = PICK[k.from].map(s => list.find(w => w.slug === s)).filter(Boolean);
      list.forEach(w => all.push(Object.assign({}, w, { kind: k.id })));
    });
    const kinds = KINDS.filter(k => all.some(w => w.kind === k.id));
    if (!kinds.length) return;

    const NS = 'http://www.w3.org/2000/svg';
    const svg = $('#walk-sphere'), stage = $('#walk-stage'), link = $('#walk-link path');
    const CX = 280, CY = 236, R = 190, RAD = Math.PI / 180;
    let yaw = 0, pitch = 18;
    const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const vec = (lat, lon) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
    function turn(v) {
      const cy = Math.cos(yaw * RAD), sy = Math.sin(yaw * RAD), cp = Math.cos(pitch * RAD), sp = Math.sin(pitch * RAD);
      const x = cy * v[0] + sy * v[2], z = -sy * v[0] + cy * v[2];
      return [x, cp * v[1] - sp * z, sp * v[1] + cp * z];
    }
    const scr = u => [CX + R * u[0], CY - R * u[1]];
    function slerp(p, q, t) {
      const om = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
      if (om < 1e-6) return p;
      const a = Math.sin((1 - t) * om) / Math.sin(om), b = Math.sin(t * om) / Math.sin(om);
      return [a * p[0] + b * q[0], a * p[1] + b * q[1], a * p[2] + b * q[2]];
    }
    const svgEl = (tag, attrs, parent) => {
      const e = document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(a => e.setAttribute(a, attrs[a]));
      if (parent) parent.appendChild(e);
      return e;
    };
    function split(vs) {
      let f = '', b = '', side = null, prev = null;
      vs.forEach(v => {
        const u = turn(v), s = u[2] >= 0, [x, y] = scr(u), p = x.toFixed(1) + ' ' + y.toFixed(1);
        if (s !== side) {
          if (side !== null) { if (side) f += 'L' + p; else b += 'L' + p; }
          if (s) f += 'M' + (prev || p); else b += 'M' + (prev || p);
          if (prev) { if (s) f += 'L' + p; else b += 'L' + p; }
          side = s;
        } else if (s) f += 'L' + p; else b += 'L' + p;
        prev = p;
      });
      return [f, b];
    }
    const GRID = [];
    const circle = f => Array.from({ length: 97 }, (_, i) => f(i * 3.75));
    [-45, 45].forEach(lat => GRID.push(['grat', circle(l => vec(lat, l))]));
    [0, 45, 90, 135].forEach(lon => GRID.push(['grat', circle(a => vec(90 - a, lon))]));
    GRID.push(['eq', circle(l => vec(0, l))]);
    const gridEls = GRID.map(([c]) => [svgEl('path', { class: c + '-back' }, svg), svgEl('path', { class: c + '-front' }, svg)]);
    svgEl('circle', { cx: CX, cy: CY, r: R, class: 'globe' }, svg);
    const layer = svgEl('g', { class: 'walk-layer' }, svg);

    function place(count) {
      const L = Math.min(26, Math.max(15, 64 / Math.sqrt(count))) * RAD, out = [];
      for (let i = 0; i < count; i++) {
        const y = 1 - 2 * (i + 0.5) / count, r = Math.sqrt(1 - y * y), phi = i * 2.399963 + 0.6;
        const m = [r * Math.sin(phi), y * 0.92, r * Math.cos(phi)];
        const east = norm(cross([0, 1, 0], m)), north = cross(norm(m), east), th = i * 1.7 + 0.4;
        const dir = [0, 1, 2].map(k => Math.cos(th) * east[k] + Math.sin(th) * north[k]);
        out.push({ m: norm(m), dir, L });
      }
      return out;
    }
    function nodeKeys(w, n) {
      const s = w.points || (w.point != null ? [w.point] : null);
      if (!s) return Array.from({ length: n }, (_, k) => w.label + '|' + k);
      return Array.from({ length: n }, (_, k) => {
        const pt = w.points ? w.points[Math.round(k * (w.points.length - 1) / Math.max(1, n - 1))] : w.point;
        const cap = w.caption != null ? w.caption : (k === 0 ? w.from : k === n - 1 ? w.to : w.label + '#' + k);
        return cap + '|' + pt;
      });
    }
    function directional(list) {
      const dirs = [...new Set(list.map(w => w.direction))], bases = [...new Set(list.map(w => w.base))];
      const L = 17 * RAD, SPOTS = [[-20, 22], [70, -26], [160, 28], [250, -22], [115, 60], [205, -60]];
      bundles = bases.map((d, g) => {
        const [lo, la] = SPOTS[g % SPOTS.length];
        const m = norm([Math.cos(la * RAD) * Math.sin(lo * RAD), Math.sin(la * RAD), Math.cos(la * RAD) * Math.cos(lo * RAD)]);
        const east = norm(cross([0, 1, 0], m)), north = cross(m, east);
        return { d, m, east, north, base: true, tip: m };
      });
      return list.map(w => {
        const B = bundles[bases.indexOf(w.base)], th = Math.PI / 2 - dirs.indexOf(w.direction) * 2 * Math.PI / dirs.length;
        const hd = [0, 1, 2].map(i => Math.cos(th) * B.east[i] + Math.sin(th) * B.north[i]);
        const at = (w.ticks && w.ticks.length > 1 ? w.ticks : [{ at: 0 }, { at: w.n - 1 }]).map(t => t.at);
        return at.map(f => { const a2 = L * f / (w.n - 1); return { f, v: [0, 1, 2].map(i => Math.cos(a2) * B.m[i] + Math.sin(a2) * hd[i]) }; });
      });
    }
    function layout(list, off) {
      bundles = [];
      if (list.length && list.every(w => w.direction)) return directional(list);
      const ids = new Map(), edges = [], per = [];
      list.forEach(w => {
        const at = (w.ticks && w.ticks.length > 1 ? w.ticks : [{ at: 0 }, { at: w.n - 1 }]).map(t => t.at);
        const keys = nodeKeys(w, at.length).map(k => { if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
        keys.slice(1).forEach((b, k) => edges.push([keys[k], b]));
        per.push({ at, keys });
      });
      const N = ids.size, D = Math.min(48, Math.max(24, 120 / Math.sqrt(N))) * RAD;
      const adj = Array.from({ length: N }, () => []);
      edges.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
      const order = [], seen = new Array(N).fill(false);
      for (let s = 0; s < N; s++) {
        if (seen[s]) continue;
        const q = [s]; seen[s] = true;
        while (q.length) { const x = q.shift(); order.push(x); adj[x].forEach(y => { if (!seen[y]) { seen[y] = true; q.push(y); } }); }
      }
      const P = new Array(N);
      order.forEach((id, i0) => {
        const i = (i0 + Math.round((off || 0) * 5)) % N;
        const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), phi = i * 2.399963 + 0.6 + (off || 0);
        P[id] = norm([r * Math.sin(phi), y * 0.9, r * Math.cos(phi)]);
      });
      const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
      for (let it = 0; it < 600; it++) {
        const F = P.map(() => [0, 0, 0]), cool = 1 - it / 600;
        const push = (i, j2, s) => {
          const a = P[i], b = P[j2], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const dot = d[0] * a[0] + d[1] * a[1] + d[2] * a[2], tng = norm([d[0] - dot * a[0], d[1] - dot * a[1], d[2] - dot * a[2]]);
          for (let k = 0; k < 3; k++) F[i][k] -= s * tng[k];
        };
        for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
          const d = ang(P[a], P[b]);
          if (d < 2 * D) { const s = 0.07 * (2 * D - d) / D; push(a, b, s); push(b, a, s); }
        }
        edges.forEach(([a, b]) => { const d = ang(P[a], P[b]), s = -0.25 * (d - D) / D; push(a, b, s); push(b, a, s); });
        for (let i = 0; i < N; i++) P[i] = norm([0, 1, 2].map(k => P[i][k] + F[i][k] * (0.25 + 0.75 * cool)));
      }
      return per.map(({ at, keys }) => at.map((f, k) => ({ f, v: P[keys[k]] })));
    }

    function along(c, f) {
      let k = 0;
      while (k < c.length - 2 && f > c[k + 1].f) k++;
      const a = c[k], b = c[k + 1];
      return slerp(a.v, b.v, Math.max(0, Math.min(1, (f - a.f) / ((b.f - a.f) || 1))));
    }

    const loaded = {};
    function frames(w) {
      if (loaded[w.slug + w.kind]) return loaded[w.slug + w.kind];
      const P = { imgs: new Array(w.n), ok: new Array(w.n).fill(false), loaded: 0, subs: [] };
      loaded[w.slug + w.kind] = P;
      const add = (j, src) => {
        const im = new Image();
        im.decoding = 'async';
        im.onload = () => {
          P.ok[j] = true; P.loaded++;
          P.subs.forEach(f => f(j));
          if (on && on.w === w) { if (j === frameAt(t) || !drawn) draw(); if (j === 0 || j === w.n - 1) ends2(); progress(); }
        };
        im.onerror = () => { P.failed = true; if (on && on.w === w) progress(); };
        im.src = src;
        P.imgs[j] = im;
      };
      for (let j = 0; j < w.n; j++) add(j, w.dir + String(j).padStart(3, '0') + '.webp');
      return P;
    }

    const modes = $('#walk-modes'), list = $('#walk-list'), card = $('#walk-card'), frameEl = $('#walk-frame');
    const slider = $('#walk-slider'), play = $('#walk-play'), readout = $('#walk-readout');
    const tickRow = $('#walk-ticks'), status = $('#walk-status');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let kind, walks = [], arcs = [], picks = [], on = null, t = 0, raf = 0, dir = 1, last = 0;
    let canvas = null, ctx = null, drawn = false, F = null, userPaused = still, visible = false, near = !('IntersectionObserver' in window);
    let dot, halo, thumbs, scrubbing = false, pressed = -1, dirMode = false, bundles = [], bundleEls = [];

    let g = null;
    kinds.forEach((k, i) => {
      if (k.group !== g) { g = k.group; modes.appendChild(el('span', 'eyebrow', g)); }
      const b = el('button', 'walk-mode', k.name);
      b.type = 'button'; b.setAttribute('role', 'tab');
      b.addEventListener('click', () => setKind(i));
      modes.appendChild(b);
    });

    function setKind(i, slug) {
      stop();
      kind = kinds[i];
      modes.querySelectorAll('.walk-mode').forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-selected', j === i); });
      walks = all.filter(w => w.kind === kind.id);
      const spots = place(walks.length), shapes = layout(walks, kinds.indexOf(kind) * 1.3);
      const dirList = [...new Set(walks.map(w => w.direction).filter(Boolean))];
      dirMode = kind.id === 'attribute';
      layer.classList.toggle('dir-mode', dirMode);
      list.classList.toggle('dirs', dirMode);
      stage.classList.toggle('dirs', dirMode);
      let grpEl = list;
      layer.textContent = ''; list.textContent = ''; arcs = []; picks = [];
      layer.classList.remove('fade'); void layer.getBoundingClientRect(); layer.classList.add('fade');
      walks.forEach((w, j) => {
        const c = shapes[j];
        const grp = svgEl('g', { class: 'walk', tabindex: 0, role: 'button', 'aria-label': w.label }, layer);
        const dIdx = w.direction ? dirList.indexOf(w.direction) : -1;
        if (dIdx >= 0) { grp.classList.add('has-dir'); grp.style.setProperty('--dc', DIR_COLORS[dIdx % DIR_COLORS.length]); }
        const hit = svgEl('path', { class: 'hit' }, grp);
        const back = svgEl('path', { class: 'arc-back' }, grp);
        const line = svgEl('path', { class: 'arc' }, grp);
        const mids = c.slice(1, -1).map(() => svgEl('circle', { r: 3.2, class: 'mid' }, grp));
        const trail = svgEl('path', { class: 'trail' }, grp);
        const e0 = svgEl('circle', { r: 4.5, class: 'end first' }, grp), e1 = svgEl('circle', { r: 4.5, class: 'end last' }, grp);
        const head = svgEl('path', { class: 'arrowhead' }, grp);
        const lbl = svgEl('text', { class: 'lbl' }, grp);
        lbl.textContent = w.direction || w.label;
        grp.addEventListener('pointerdown', e => {
          if (e.button !== 0) return;
          if (on && on.j === j) { e.preventDefault(); e.stopPropagation(); userPaused = true; scrubbing = true; seekTo(e); }
          else pressed = j;
        });
        grp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { select(j, true); e.preventDefault(); } });
        grp.addEventListener('mouseenter', () => hl(j, true));
        grp.addEventListener('mouseleave', () => hl(j, false));
        arcs.push({ w, c, j, grp, hit, back, line, trail, mids, e0, e1, head, lbl, spot: spots[j], pts: [] });
        if (dIdx >= 0 && (j === 0 || walks[j - 1].direction !== w.direction)) {
          grpEl = el('div', 'walk-group'); list.appendChild(grpEl);
          const h = el('span', 'walk-dir', w.direction); h.style.setProperty('--dc', DIR_COLORS[dIdx % DIR_COLORS.length]); grpEl.appendChild(h);
        }
        const p = el('button', 'walk-pick', dIdx >= 0 && w.base ? w.base[0].toUpperCase() + w.base.slice(1) : w.label);
        p.type = 'button';
        if (dIdx >= 0) p.setAttribute('aria-label', w.label);
        p.addEventListener('click', () => select(j, true));
        p.addEventListener('mouseenter', () => hl(j, true));
        p.addEventListener('mouseleave', () => hl(j, false));
        grpEl.appendChild(p); picks.push(p);
      });
      bundleEls = bundles.map((B, g) => {
        const t2 = svgEl('text', { class: 'bundle-lbl' + (B.base ? ' base-lbl' : ''), 'text-anchor': 'middle' }, layer);
        t2.textContent = B.d; if (!B.base) t2.style.setProperty('--dc', DIR_COLORS[g % DIR_COLORS.length]);
        return t2;
      });
      thumbs = svgEl('g', { class: 'thumbs' }, layer);
      halo = svgEl('circle', { r: 12, class: 'halo' }, layer);
      dot = svgEl('circle', { r: 6.5, class: 'dot' }, layer);
      on = null;
      select(Math.max(0, walks.findIndex(w => w.slug === slug)), true);
    }

    function hl(j, v) { arcs[j].grp.classList.toggle('hl', v); picks[j].classList.toggle('hl', v); }

    const points = n => (n > 2 ? 'through ' + ['', '', 'two', 'three', 'four', 'five'][n] : 'between two') + ' random starting points on the sphere';

    function ends(w) {
      const box = $('#walk-ends'); box.textContent = '';
      box.classList.toggle('with-input', !!w.input);
      const q = s => el('span', 'q', s), note = s => el('span', 'note', s);
      const row = (end, label, body) => {
        const r = el('div', 'end-row ' + end);
        r.append(el('span', 'mk'), el('span', 'lab', label), body);
        box.appendChild(r);
      };
      if (w.kind === 'caption') {
        row('first', 'Start', q(w.from)); row('last', 'End', q(w.to));
        row('none', 'Noise', note('one random starting point, held fixed'));
      } else if (w.kind === 'both') {
        row('first', 'Start', q(w.from)); row('last', 'End', q(w.to));
        row('none', 'Noise', note('also moves ' + points(w.points.length)));
      } else if (w.kind === 'noise') {
        row('both', 'Caption', q(w.caption));
        row('none', 'Noise', note('moves ' + points(w.points.length)));
      } else if (w.kind === 'attribute') {
        const body = el('span', 'note');
        if (w.input) {
          const im = el('img', 'in-thumb'); im.src = w.input; im.alt = 'Input: ' + w.from.toLowerCase();
          im.addEventListener('click', () => zoom(w.input, im.alt));
          body.appendChild(im);
        }
        body.append(w.from);
        row('first', 'Input', body); row('toward', 'Direction', note(DIRECTION_NAMES[w.direction] || w.direction));
      }
      else if (w.kind === 'edit') {
        row('first', 'Start', q(w.from)); row('last', 'End', q(w.to));
        row('none', 'Image', note('the same input image on every frame'));
      } else if (w.kind === 'depth') {
        row('first', 'Start', q(w.from)); row('last', 'End', q(w.to));
        row('none', 'Depth', note('the same depth map on every frame'));
      } else { row('first', 'Start', q(w.from)); row('last', 'End', q(w.to)); }
    }

    function select(j, turnTo) {
      if (on && on.j === j) return;
      if (on && on.trail) on.trail.setAttribute('d', '');
      const a = arcs[j], w = a.w;
      on = a; t = 0; dir = 1; drawn = false;
      arcs.forEach((x, i) => x.grp.classList.toggle('on', i === j));
      if (dirMode) {
        arcs.forEach(x => { x.grp.classList.toggle('dim', x.w.direction !== w.direction); x.grp.classList.toggle('here', x.w.base === w.base); });
        bundleEls.forEach((e2, g) => e2.classList.toggle('dim', bundles[g].d !== w.base));
      }
      picks.forEach((x, i) => x.classList.toggle('on', i === j));
      layer.insertBefore(a.grp, thumbs);
      $('#walk-kind').textContent = kind.title;
      $('#walk-title').textContent = w.label;
      ends(w);
      frameEl.textContent = ''; thumbs.textContent = '';
      canvas = el('canvas'); canvas.width = canvas.height = 512; ctx = canvas.getContext('2d');
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', w.kind === 'noise' ? 'Noise walk for "' + w.caption + '" between ' + w.points.length + ' random starting points'
          : w.kind === 'attribute' ? kind.title + ' on the ' + w.base + ', direction ' + (DIRECTION_NAMES[w.direction] || w.direction)
          : kind.title + ' from "' + w.from + '" to "' + w.to + '"');
        frameEl.appendChild(canvas);
        F = near ? frames(w) : null;
        (dirMode ? ['first'] : ['first', 'last']).forEach((end, k) => {
          const id = 'walk-clip-' + k, cp = svgEl('clipPath', { id }, thumbs);
          a['clip' + k] = svgEl('circle', { r: 15 }, cp);
          a['img' + k] = svgEl('image', { width: 30, height: 30, 'clip-path': 'url(#' + id + ')', preserveAspectRatio: 'xMidYMid slice' }, thumbs);
          a['ring' + k] = svgEl('circle', { r: 15, class: 'thumb-ring' }, thumbs);
        });
      tickRow.textContent = '';
      (w.ticks || []).forEach(tk => {
        const s = el('button', null, tk.label);
        s.type = 'button';
        s.style.left = (100 * tk.at / (w.n - 1)) + '%';
        s.addEventListener('click', () => { userPaused = true; stop(); setT(tk.at / (w.n - 1)); });
        tickRow.appendChild(s);
      });
      card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
      if (turnTo) face(a); else render();
      setT(0); progress(); auto();
    }

    const frameAt = v => on ? Math.round(v * (on.w.n - 1)) : 0;
    function draw() {
      if (!F || !ctx) return;
      let j = frameAt(t);
      while (j > 0 && !F.ok[j]) j--;
      if (!F.ok[j]) return;
      ctx.drawImage(F.imgs[j], 0, 0, 512, 512); drawn = true;
      ends2();
    }
    function ends2() {
      if (!F || !on) return;
      [[0, 0], [1, on.w.n - 1]].forEach(([k, f]) => {
        const im = on['img' + k];
        if (!im || im.getAttribute('href')) return;
        if (k === 0 && on.w.input) im.setAttribute('href', on.w.input);
        else if (F.ok[f]) im.setAttribute('href', F.imgs[f].src);
      });
    }
    function progress() {
      status.textContent = F && F.failed ? 'Could not load this walk.' : F && F.loaded < on.w.n ? 'Loading frames: ' + Math.floor(100 * F.loaded / on.w.n) + '%' : '';
    }

    function setT(v) {
      t = Math.max(0, Math.min(1, v));
      slider.value = Math.round(t * 1000);
      const w = on.w;
      const pct = Math.round(100 * frameAt(t) / (w.n - 1)) + '%';
      readout.textContent = pct;
      draw();
      $('#walk-ends').style.setProperty('--t', t.toFixed(3));
      renderDot();
    }

    function render() {
      GRID.forEach(([, vs], i) => { const [f, b] = split(vs); gridEls[i][1].setAttribute('d', f); gridEls[i][0].setAttribute('d', b); });
      arcs.forEach(a => {
        const n = a.w.n, S = 48, vs = Array.from({ length: S + 1 }, (_, s) => along(a.c, s / S * (n - 1)));
        const [f, b] = split(vs);
        a.line.setAttribute('d', f); a.back.setAttribute('d', b); a.hit.setAttribute('d', f + b);
        a.pts = vs.map(v => scr(turn(v)));
        const put = (c, v) => { const u = turn(v), [x, y] = scr(u); c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.classList.toggle('behind', u[2] < 0); };
        put(a.e0, a.c[0].v); put(a.e1, a.c[a.c.length - 1].v);
        if (dirMode) { const uE = turn(a.c[a.c.length - 1].v), pE = a.pts[S], pP = a.pts[S - 3];
          const dx = pE[0] - pP[0], dy = pE[1] - pP[1], L2 = Math.hypot(dx, dy) || 1, ux = dx / L2, uy = dy / L2, h = 8, wd = 4.5;
          a.head.setAttribute('d', 'M' + (pE[0] + ux * 2).toFixed(1) + ' ' + (pE[1] + uy * 2).toFixed(1) +
            'L' + (pE[0] - ux * h - uy * wd).toFixed(1) + ' ' + (pE[1] - uy * h + ux * wd).toFixed(1) +
            'L' + (pE[0] - ux * h + uy * wd).toFixed(1) + ' ' + (pE[1] - uy * h - ux * wd).toFixed(1) + 'Z');
          a.head.classList.toggle('behind', uE[2] < 0); } else a.head.setAttribute('d', '');
        a.mids.forEach((c, k) => put(c, a.c[k + 1].v));
        const mu = turn(along(a.c, (n - 1) / 2)), [mx, my] = scr(mu), p0 = a.pts[0], p1 = a.pts[S];
        const cx = p1[0] - p0[0], cy = p1[1] - p0[1], L = Math.hypot(cx, cy) || 1;
        let nx = -cy / L, ny = cx / L;
        if (ny < 0) { nx = -nx; ny = -ny; }
        const upright = ny < 0.75;
        if (upright && nx * (mx - CX) < 0) { nx = -nx; ny = -ny; }
        const off = upright ? 14 : 24;
        if (dirMode) {
          const ux = cx / L, uy = cy / L;
          a.lbl.setAttribute('x', (p1[0] + ux * 14).toFixed(1)); a.lbl.setAttribute('y', (p1[1] + uy * 14 + 4).toFixed(1));
          a.lbl.setAttribute('text-anchor', Math.abs(ux) < 0.35 ? 'middle' : ux > 0 ? 'start' : 'end');
        } else {
        a.lbl.setAttribute('x', (mx + nx * off).toFixed(1));
        a.lbl.setAttribute('y', (my + ny * off + 4).toFixed(1));
        a.lbl.setAttribute('text-anchor', upright ? (nx > 0 ? 'start' : 'end') : 'middle');
        }
        a.grp.classList.toggle('away', mu[2] < 0);
        if (a === on && a.img0) [0, 1].filter(k => a['img' + k]).forEach(k => {
          const u = turn(a.c[k ? a.c.length - 1 : 0].v), [x, y] = scr(u);
          a['clip' + k].setAttribute('cx', x); a['clip' + k].setAttribute('cy', y);
          a['img' + k].setAttribute('x', x - 15); a['img' + k].setAttribute('y', y - 15);
          a['ring' + k].setAttribute('cx', x); a['ring' + k].setAttribute('cy', y);
          [a['img' + k], a['ring' + k]].forEach(e => e.classList.toggle('behind', u[2] < 0));
        });
      });
      bundles.forEach((B, g) => {
        const u = turn(B.tip), [x, y] = scr(u), e2 = bundleEls[g];
        if (!e2) return;
        e2.setAttribute('x', x.toFixed(1)); e2.setAttribute('y', (y + (B.base ? 26 : 4)).toFixed(1));
        e2.classList.toggle('behind', u[2] < 0.05);
      });
      renderDot();
    }
    function renderDot() {
      if (!on) return;
      { const n = on.w.n, S = 40, vs = Array.from({ length: S + 1 }, (_, s) => along(on.c, s / S * t * (n - 1)));
        const [f] = split(vs); on.trail.setAttribute('d', dirMode && t > 0.002 ? f : ''); }
      const u = turn(along(on.c, t * (on.w.n - 1))), [x, y] = scr(u);
      dot.setAttribute('cx', x); dot.setAttribute('cy', y); halo.setAttribute('cx', x); halo.setAttribute('cy', y);
      dot.classList.toggle('behind', u[2] < 0); halo.classList.toggle('behind', u[2] < 0);
      drawLink(x, y, u[2] < 0);
    }
    function drawLink(x, y, behind) {
      const s = stage.getBoundingClientRect(), b = svg.getBoundingClientRect(), f = frameEl.getBoundingClientRect();
      if (!s.width || behind || f.top >= b.bottom - 4) { link.setAttribute('d', ''); return; }
      const k = b.width / 560;
      const x0 = b.left - s.left + x * k, y0 = b.top - s.top + y * k;
      const x1 = f.left - s.left - 6, y1 = f.top - s.top + f.height / 2;
      const c = Math.max(30, (x1 - x0) * 0.45);
      link.setAttribute('d', 'M' + x0.toFixed(1) + ' ' + y0.toFixed(1) + 'C' + (x0 + c).toFixed(1) + ' ' + (y0 - 30).toFixed(1) + ',' + (x1 - c).toFixed(1) + ' ' + y1.toFixed(1) + ',' + x1.toFixed(1) + ' ' + y1.toFixed(1));
    }

    let spin = 0;
    function face(a) {
      const B = dirMode && bundles.find(b => b.d === a.w.base), m = B ? B.m : along(a.c, (a.w.n - 1) / 2);
      const ty = Math.atan2(-m[0], m[2]) / RAD, tp = Math.max(-70, Math.min(70, Math.atan2(m[1], Math.hypot(m[0], m[2])) / RAD + 8));
      const y0 = yaw, p0 = pitch, dy = ((ty - y0 + 540) % 360) - 180, T0 = performance.now(), dur = still ? 0 : 650;
      cancelAnimationFrame(spin);
      const go = now => {
        const k = dur ? Math.min(1, (now - T0) / dur) : 1, e = 1 - Math.pow(1 - k, 3);
        yaw = y0 + dy * e; pitch = p0 + (tp - p0) * e; render();
        if (k < 1) spin = requestAnimationFrame(go);
      };
      spin = requestAnimationFrame(go);
    }
    let drag = null;
    svg.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      cancelAnimationFrame(spin);
      drag = { x: e.clientX, y: e.clientY, t: performance.now(), vx: 0, vy: 0, moved: 0, arc: pressed };
      pressed = -1;
      svg.setPointerCapture(e.pointerId); svg.classList.add('turning');
    });
    svg.addEventListener('pointermove', e => {
      if (!drag) return;
      const now = performance.now(), dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(1, now - drag.t);
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved < 5) return;
      yaw += dx * 0.45; pitch = Math.max(-80, Math.min(80, pitch + dy * 0.45));
      drag.vx = dx * 0.45 / dt; drag.vy = dy * 0.45 / dt; drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
      render();
    });
    const release = () => {
      if (!drag) return;
      let { vx, vy } = drag, prev = performance.now();
      const click = drag.moved < 5 ? drag.arc : -1;
      drag = null; svg.classList.remove('turning');
      if (click >= 0) { select(click, true); return; }
      if (still || Math.hypot(vx, vy) < 0.02) return;
      const coast = now => {
        const dt = now - prev; prev = now;
        yaw += vx * dt; pitch = Math.max(-80, Math.min(80, pitch + vy * dt));
        vx *= Math.pow(0.994, dt); vy *= Math.pow(0.994, dt);
        render();
        if (Math.hypot(vx, vy) > 0.004) spin = requestAnimationFrame(coast);
      };
      spin = requestAnimationFrame(coast);
    };
    svg.addEventListener('pointerup', release);
    svg.addEventListener('pointercancel', release);
    svg.addEventListener('lostpointercapture', release);

    function seekTo(e) {
      if (!on || !svg.getScreenCTM) return;
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const q = pt.matrixTransform(svg.getScreenCTM().inverse());
      let best = 0, bd = Infinity;
      on.pts.forEach((p, i) => { const d = (p[0] - q.x) ** 2 + (p[1] - q.y) ** 2; if (d < bd) { bd = d; best = i; } });
      const S = on.pts.length - 1, i0 = Math.max(0, best - 1), i1 = Math.min(S, best + 1), n = on.w.n;
      let tb = best / S, db = bd;
      for (let s = 0; s <= 24; s++) {
        const tt = (i0 + (i1 - i0) * s / 24) / S, [x, y] = scr(turn(along(on.c, tt * (n - 1))));
        const d = (x - q.x) ** 2 + (y - q.y) ** 2; if (d < db) { db = d; tb = tt; }
      }
      stop(); setT(tb);
    }
    window.addEventListener('pointermove', e => { if (scrubbing) seekTo(e); });
    ['pointerup', 'pointercancel'].forEach(ev => window.addEventListener(ev, () => { scrubbing = false; }));

    function stop() { cancelAnimationFrame(raf); raf = 0; play.classList.remove('on'); play.setAttribute('aria-label', 'Play'); }
    function start() {
      play.classList.add('on'); play.setAttribute('aria-label', 'Pause');
      if (t >= 1) dir = -1; else if (t <= 0) dir = 1;
      last = performance.now();
      const step = now => {
        const w = on.w, span = (w.n - 1) / 24 * 1000, dt = now - last; last = now;
        let v = t + dir * dt / span;
        if (F && dir > 0) { let k = frameAt(v); if (!F.ok[Math.min(k, w.n - 1)]) v = t; }
        if (v >= 1) { v = 1; dir = -1; } else if (v <= 0) { v = 0; dir = 1; }
        setT(v);
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    const auto = () => { stop(); if (visible && !userPaused) start(); };
    slider.addEventListener('input', () => { userPaused = true; stop(); setT(slider.value / 1000); });
    play.addEventListener('click', () => { if (raf) { userPaused = true; stop(); } else { userPaused = false; start(); } });
    frameEl.addEventListener('click', () => {
      if (!F || !on) return;
      let j = frameAt(t); while (j > 0 && !F.ok[j]) j--;
      if (F.ok[j]) zoom(F.imgs[j].src, on.w.label + ', frame ' + (j + 1) + ' of ' + on.w.n);
    });
    window.addEventListener('resize', () => { if (on) renderDot(); });
    if (window.ResizeObserver) new ResizeObserver(() => { if (on) renderDot(); }).observe(stage);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => { visible = es[0].isIntersecting; if (on) auto(); }, { threshold: 0.3 }).observe(stage);
      const io = new IntersectionObserver(es => {
        if (!es[0].isIntersecting || near) return;
        near = true; io.disconnect();
        if (on) { F = frames(on.w); draw(); progress(); }
      }, { rootMargin: '600px 0px' });
      io.observe(root);
    }

    document.addEventListener('walk:open', e => {
      const { kind: id, slug, at } = e.detail, i = kinds.findIndex(k => k.id === id);
      if (i < 0) return;
      if (kind !== kinds[i] || !on || on.w.slug !== slug) setKind(i, slug);
      if (on && on.w.slug === slug) { setT(at / (on.w.n - 1)); auto(); }
    });

    setKind(0);

    const SYNC = { list: [], T0: 0, loop: 0, SPAN: 6000 };
    function syncTick(now) {
      const live = SYNC.list.filter(p => p.auto());
      if (!live.length) { SYNC.loop = 0; return; }
      const ph = ((now - SYNC.T0) / SYNC.SPAN) % 2, v = ph <= 1 ? ph : 2 - ph;
      live.forEach(p => p.put(v));
      SYNC.loop = requestAnimationFrame(syncTick);
    }
    function syncCheck() {
      const live = SYNC.list.filter(p => p.auto());
      SYNC.list.forEach(p => p.mark(live.includes(p) && live.every(q => q.ready())));
      if (SYNC.loop || !live.length || !live.every(p => p.ready())) return;
      if (!SYNC.T0) SYNC.T0 = performance.now();
      SYNC.loop = requestAnimationFrame(syncTick);
    }
    document.querySelectorAll('#wrow .wplay').forEach(box => {
      let [id, slug] = box.dataset.walk.split(':'), w = all.find(x => x.kind === id && x.slug === slug);
      if (!w) return;
      const cv = $('canvas', box), cx = cv.getContext('2d'), poster = $('.wframe img', box);
      const range = $('input', box), btn = $('.play', box), read = $('.wread', box);
      let P = null, tt = still ? 0.5 : 0, d = 1, loop = 0, prev = 0, held = still, seen = false, shown = -1, manual = false;
      const at = v => Math.round(v * (w.n - 1));
      function paint() {
        if (!P) return;
        let j = at(tt); while (j > 0 && !P.ok[j]) j--;
        if (!P.ok[j] || j === shown) return;
        cx.drawImage(P.imgs[j], 0, 0, 512, 512); shown = j; poster.hidden = true;
      }
      function put(v) {
        tt = Math.max(0, Math.min(1, v));
        range.value = Math.round(tt * 1000);
        read.textContent = Math.round(100 * at(tt) / (w.n - 1)) + '%';
        paint();
      }
      function halt() { cancelAnimationFrame(loop); loop = 0; btn.classList.remove('on'); btn.setAttribute('aria-label', 'Play'); }
      function go() {
        btn.classList.add('on'); btn.setAttribute('aria-label', 'Pause');
        if (tt >= 1) d = -1; else if (tt <= 0) d = 1;
        prev = performance.now();
        const step = now => {
          const span = (w.n - 1) / 24 * 1000, dt = now - prev; prev = now;
          let v = tt + d * dt / span;
          if (P && d > 0 && !P.ok[Math.min(at(v), w.n - 1)]) v = tt;
          if (v >= 1) { v = 1; d = -1; } else if (v <= 0) { v = 0; d = 1; }
          put(v);
          loop = requestAnimationFrame(step);
        };
        loop = requestAnimationFrame(step);
      }
      const run = () => {
        if (!manual) return syncCheck();
        halt(); if (seen && !held && P) go();
      };
      SYNC.list.push({
        auto: () => !manual && !held && seen,
        ready: () => !!P && P.ok.every(Boolean),
        put: v => put(v),
        mark: on => { if (manual) return; btn.classList.toggle('on', on); btn.setAttribute('aria-label', on ? 'Pause' : 'Play'); },
      });
      const subbed = new WeakSet();
      function load() {
        if (P) return;
        P = frames(w);
        if (!subbed.has(P)) {
          subbed.add(P);
          P.subs.push(j => { if (j === at(tt) || shown < 0) paint(); if (!loop) run(); });
        }
        paint(); run();
      }
      range.addEventListener('input', () => { manual = true; held = true; halt(); put(range.value / 1000); syncCheck(); });
      btn.addEventListener('click', () => {
        const playing = loop || (!manual && btn.classList.contains('on'));
        manual = true;
        if (playing) { held = true; halt(); } else { held = false; load(); go(); }
        syncCheck();
      });
      $('.wframe', box).addEventListener('click', () => {
        if (!P) return;
        let j = at(tt); while (j > 0 && !P.ok[j]) j--;
        if (P.ok[j]) zoom(P.imgs[j].src, w.label + ', frame ' + (j + 1) + ' of ' + w.n);
      });
      const inp = $('.win img', box);
      if (inp) inp.addEventListener('click', () => zoom(inp.src, inp.alt));
      const openHere = e => {
        e.preventDefault(); manual = true; held = true; halt(); syncCheck();
        document.dispatchEvent(new CustomEvent('walk:open', { detail: { kind: id, slug, at: at(tt) } }));
        const target = document.getElementById('interp');
        if (target) target.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
      };
      $('.wopen', box).addEventListener('click', openHere);
      const head = box.previousElementSibling;
      if (head && head.matches('a.ehead')) head.addEventListener('click', openHere);
      const switches = Array.from(box.querySelectorAll('.wswitch button'));
      switches.forEach(b => b.addEventListener('click', () => {
        const [nid, nslug] = b.dataset.walk.split(':');
        if (nid === id && nslug === slug) return;
        const next = all.find(x => x.kind === nid && x.slug === nslug);
        if (!next) return;
        halt();
        id = nid; slug = nslug; w = next;
        box.dataset.walk = b.dataset.walk;
        P = null; shown = -1;
        poster.src = w.dir + '000.webp'; poster.hidden = false;
        const k2 = kinds.find(k => k.id === id);
        cv.setAttribute('aria-label', (k2 ? k2.title + ': ' : '') + w.label);
        const title = $('.wtitle', box);
        if (title && b.dataset.title) title.textContent = b.dataset.title;
        const note = $('.win span', box);
        if (note && b.dataset.note) note.textContent = b.dataset.note;
        const ticks = $('.wticks', box);
        if (ticks && b.dataset.ticks) {
          ticks.textContent = '';
          b.dataset.ticks.split('|').forEach(t2 => {
            const s = document.createElement('span');
            s.textContent = t2;
            ticks.appendChild(s);
          });
        }
        switches.forEach(x => x.classList.toggle('on', x === b));
        manual = true; held = false; d = 1;
        put(0);
        load();
        syncCheck();
      }));
      put(tt);
      if ('IntersectionObserver' in window) {
        const near2 = new IntersectionObserver(es => { if (es[0].isIntersecting) { near2.disconnect(); load(); } }, { rootMargin: '400px 0px' });
        near2.observe(box);
        new IntersectionObserver(es => { seen = es[0].isIntersecting; run(); }, { threshold: 0.3 }).observe(box);
      } else { seen = true; load(); }
    });
  })();

  // Contents
  (function toc() {
    const pairs = Array.from(document.querySelectorAll('.toc a'))
      .map(a => [a, document.getElementById(a.getAttribute('href').slice(1))]).filter(p => p[1]);
    if (!pairs.length) return;
    let ticking = false;
    function update() {
      ticking = false;
      const shown = pairs.filter(p => !p[1].hidden && p[1].getClientRects().length);
      const y = window.innerHeight * 0.3;
      let cur = null;
      shown.forEach(p => { if (p[1].getBoundingClientRect().top <= y) cur = p; });
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atEnd && shown.length) cur = shown[shown.length - 1];
      pairs.forEach(p => p[0].classList.toggle('on', p === cur));
    }
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener('resize', update);
    update();
  })();

  // BibTeX
  const copy = $('#copy-bibtex');
  if (copy) copy.addEventListener('click', () => {
    const done = () => { copy.classList.add('done'); copy.textContent = 'Copied'; setTimeout(() => { copy.classList.remove('done'); copy.textContent = 'Copy'; }, 2000); };
    const t = $('#bibtex-code').textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, () => {});
    else { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); done(); }
  });
})();
