'use strict';
(() => {
  const { byId, number, clamp, scenes, colorOf, eventText, chooseScene, player, slider, segment, setButton, reduced } = window.NeuralEvents;
  const figure = byId('cloud');
  const canvas = byId('cloud-canvas');
  const ctx = canvas.getContext('2d');
  const mode = byId('mode');
  const dialog = byId('cloud-dialog');
  const expand = byId('expand');
  const time = byId('time');
  const angle = byId('angle');
  const detail = byId('point-detail');
  const ring = byId('point-ring');
  // Keep screen coordinates for hit testing without rerunning the projection.
  const projected = new Float32Array(2 * Math.max(...scenes.map(s => s.count)));
  let selected = null;
  let cameraMotion;
  let scene = scenes[0];
  let cutoff = scene.count;
  let neural = false;
  let skipped = false;
  let mix = 0;
  let skipMix = 0;
  let style;
  let frame = 0;
  let animation = 0;

  const initial = { yaw: -.016, pitch: -.023, zoom: 1 };
  const view = { ...initial };
  const codeColors = Array.from({ length: 64 }, (_, id) => colorOf(id));
  let palette;
  const readColors = () => {
    const css = getComputedStyle(figure);
    style = ['--on', '--off', '--grid', '--muted', '--accent'].map(key => css.getPropertyValue(key).trim());
    palette = [...codeColors, style[1], style[0]].map(hex => [
      parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5), 16)
    ]);
  };
  readColors();
  let raster;
  // Rasterize all points into a reused pixel buffer. This avoids a separate
  // browser drawing operation per dot and also works without a GPU.
  function splat(data, w, h, px, py, radius, opacity, rgb) {
    const x0 = Math.max(0, Math.ceil(px - radius - .5));
    const x1 = Math.min(w - 1, Math.floor(px + radius + .5));
    const y0 = Math.max(0, Math.ceil(py - radius - .5));
    const y1 = Math.min(h - 1, Math.floor(py + radius + .5));
    const outer = (radius + .5) * (radius + .5);
    for (let y = y0; y <= y1; y++) {
      const span = outer - (y - py) * (y - py);
      let off = 4 * (y * w + x0);
      for (let x = x0; x <= x1; x++, off += 4) {
        const area = span - (x - px) * (x - px);
        if (area <= 0) continue;
        const alpha = Math.min(1, area / (2 * radius)) * opacity;
        const old = data[off + 3] * (1 - alpha);
        const result = 255 * alpha + old;
        const ratio = 255 * alpha / result;
        for (let c = 0; c < 3; c++) data[off + c] += (rgb[c] - data[off + c]) * ratio;
        data[off + 3] = result;
      }
    }
  }

  // Orthographic camera. The first two axes are pixel coordinates. Only time
  // is rescaled for display. No approximated or generated points are added.
  const halfDepth = 51;
  function draw() {
    frame = 0;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sy = Math.sin(view.yaw);
    const cy = Math.cos(view.yaw);
    const sp = Math.sin(view.pitch);
    const cp = Math.cos(view.pitch);
    const halfW = scene.width / 2, halfH = scene.height / 2;
    const dx = halfW * Math.abs(cy) + halfDepth * Math.abs(sy);
    const dy = halfW * Math.abs(sy * sp) + halfH * Math.abs(cp) + halfDepth * Math.abs(sp * cy);
    const pad = width < 450 ? 18 + 4 * Math.abs(sy) : 21;
    const scale = Math.min((width / 2 - pad) / dx, (height / 2 - pad) / dy) * view.zoom;
    const x0 = width / 2;
    const y0 = height / 2 + 3;
    function project(x, y, z) {
      return [x0 + scale * (x * cy + z * sy), y0 + scale * (y * cp + (x * sy - z * cy) * sp)];
    }
    const [, , grid, label, accent] = style;
    const { points, times, prefix, duration } = scene;
    const farZ = (cy * cp >= 0 ? -1 : 1) * halfDepth;
    const radius = clamp(scale * (.49 + .26 * mix), .64, 3.6) * dpr;
    if (!raster || raster.width !== w || raster.height !== h) raster = ctx.createImageData(w, h);
    else raster.data.fill(0);
    for (let i = 0; i < cutoff; i++) {
      const idx = farZ < 0 ? i : cutoff - i - 1;
      const o = idx * 5;
      const emitted = prefix[idx] !== prefix[idx+1];
      const rawX = points[o], rawY = points[o + 1];
      const x = rawX - halfW + .5 + mix * (1.5 - (rawX & 3));
      const y = rawY - halfH + .5 + mix * (1.5 - (rawY & 3));
      const z = (2 * times[idx] / duration - 1) * halfDepth;
      const px = x0 + scale * (x * cy + z * sy);
      const py = y0 + scale * (y * cp + (x * sy - z * cy) * sp);
      projected[2 * idx] = px;
      projected[2 * idx + 1] = py;
      if (emitted ? skipMix >= .99 : mix >= .99) continue;
      const polarity = points[o + 4] >> 6;
      const code = points[o + 4] & 63;
      const converted = emitted && mix * 1.3 > times[idx] / duration + .15;
      const color = palette[converted ? code : polarity + 64];
      const opacity = (.61 + .31 * i / scene.count) * (1 - (emitted ? skipMix : mix));
      splat(raster.data, w, h, px * dpr - .5, py * dpr - .5, radius, opacity, color);
    }
    ctx.putImageData(raster, 0, 0);
    ctx.globalCompositeOperation = 'destination-over';

    // Reference planes are always placed behind the sample.
    const edgeX = (sy < 0 ? -1 : 1) * halfW;
    function line(x, y, z, x2, y2, z2) {
      ctx.moveTo(...project(x,y,z));
      ctx.lineTo(...project(x2,y2,z2));
    }
    ctx.strokeStyle = grid;
    ctx.lineWidth = .8;
    ctx.globalAlpha = .47;
    ctx.beginPath();
    for (let x = -halfW; x <= halfW; x += halfW / 4) {
      line(x, -halfH, farZ, x, halfH, farZ);
      line(x, halfH, farZ, x, halfH, -farZ);
    }
    for (let y = -halfH; y <= halfH; y += halfH / 3) {
      line(-halfW, y, farZ, halfW, y, farZ);
      line(edgeX, y, farZ, edgeX, y, -farZ);
    }
    for (let k = -2; k <= 2; k++) {
      const z = k / 2 * halfDepth;
      line(-halfW, halfH, z, halfW, halfH, z);
      line(edgeX, -halfH, z, edgeX, halfH, z);
    }
    ctx.stroke();
    ctx.globalAlpha = .9;
    ctx.lineWidth = 1;
    ctx.beginPath();
    line(-halfW, -halfH, farZ, halfW, -halfH, farZ);
    line(-halfW, halfH, farZ, halfW, halfH, farZ);
    line(-halfW, -halfH, farZ, -halfW, halfH, farZ);
    line(halfW, -halfH, farZ, halfW, halfH, farZ);
    line(edgeX, -halfH, -farZ, edgeX, halfH, -farZ);
    line(-halfW, halfH, -farZ, halfW, halfH, -farZ);
    line(edgeX, -halfH, farZ, edgeX, -halfH, -farZ);
    line(edgeX, halfH, farZ, edgeX, halfH, -farZ);
    line(-edgeX, halfH, farZ, -edgeX, halfH, -farZ);
    ctx.stroke();
    ctx.fillStyle = label;
    ctx.font = 'italic 14px Georgia, serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    let pt = project(0, halfH, sp * cy < 0 ? halfDepth : -halfDepth);
    ctx.fillText('x', pt[0], pt[1] + 10);
    pt = project(-halfW * Math.sign(cy || 1), 0, (sy < 0 ? 1 : -1) * halfDepth);
    ctx.fillText('y', pt[0] - 10, pt[1]);
    ctx.globalCompositeOperation = 'source-over';
    if (Math.abs(scale * sy * halfDepth) > 27 && Math.abs(cy) > .36 && view.zoom <= 1.01) {
      // Label the outer time edge only where the two endpoints are distinct.
      const side = sy * sp < 0 ? -halfW : halfW;
      const start = project(side, halfH, -halfDepth);
      const end = project(side, halfH, halfDepth);
      ctx.strokeStyle = accent;
      ctx.fillStyle = accent;
      ctx.font = '500 ' + (width < 450 ? 10 : 11) + 'px JetBrains, monospace';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(...start);
      ctx.lineTo(...end);
      ctx.stroke();
      ctx.fillText('0 ms', start[0], start[1] + 10);
      ctx.fillText(duration / 1000 + ' ms', end[0], end[1] + 10);
    } else {
      pt = project(halfW * Math.sign(cy || 1), halfH, 0);
      ctx.fillText('t', pt[0] + Math.max(10, Math.abs(scale * sy * halfDepth)), pt[1] + 8);
    }
    if (cutoff < scene.count && (Math.abs(sy) > .22 || Math.abs(sp) > .22)) {
      const z = (2 * Number(time.value) / duration - 1) * halfDepth;
      ctx.beginPath();
      line(-halfW,-halfH,z,halfW,-halfH,z);
      line(halfW,-halfH,z,halfW,halfH,z);
      line(halfW,halfH,z,-halfW,halfH,z);
      line(-halfW,halfH,z,-halfW,-halfH,z);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = .5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (selected !== null) positionDetail();
  }

  function invalidate() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function updateCount() {
    const kept = scene.prefix[cutoff];
    const total = skipped ? cutoff - kept : neural ? kept : cutoff;
    byId('point-count').textContent = (neural ? number(cutoff) + ' → ' : '') + number(total);
    byId('point-label').textContent = skipped ? 'skipped' : total === 1 ? 'event' : 'events';
    byId('point-info').title = number(cutoff) + ' raw events, ' + number(kept) + ' neural events, ' + number(cutoff - kept) + ' skipped';
  }

  function seek(us) {
    deselect();
    const value = (us / 1000).toFixed(1) + ' ms';
    slider(time, us, value);
    byId('elapsed').value = value;
    // Every displayed time interval includes all simultaneous events.
    let lo = 0, hi = scene.count;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (scene.times[mid] < us) lo = mid + 1;
      else hi = mid;
    }
    cutoff = lo;
    updateCount();
    invalidate();
  }

  const pause = player(byId('cloud-play'), time, 'event stream', 6500, seek);
  function convert() {
    cancelAnimationFrame(animation);
    const target = Number(neural), skipTarget = Number(skipped);
    if (reduced.matches) {
      mix = target;
      skipMix = skipTarget;
      invalidate();
      return;
    }
    const from = mix, skipFrom = skipMix;
    const start = performance.now();
    function tick(now) {
      const t = clamp((now - start) / 700, 0, 1);
      const blend = t * t * (3 - 2 * t);
      mix = from + (target - from) * blend;
      skipMix = skipFrom + (skipTarget - skipFrom) * blend;
      invalidate();
      if (t < 1) animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }
  mode.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    deselect();
    segment(mode, button);
    neural = button.dataset.mode === 'neural';
    skipped = button.dataset.mode === 'skipped';
    updateCount();
    convert();
  }));

  function markAngle(oblique) {
    angle.setAttribute('aria-pressed', String(oblique));
    angle.title = oblique ? 'Return to front view' : 'Show the time axis';
  }
  function reset() {
    cancelAnimationFrame(cameraMotion);
    deselect();
    markAngle(false);
    Object.assign(view, initial);
    invalidate();
  }
  angle.addEventListener('click', () => {
    deselect();
    cancelAnimationFrame(cameraMotion);
    const oblique = angle.getAttribute('aria-pressed') !== 'true';
    markAngle(oblique);
    const target = oblique ? { yaw: -.8, pitch: -.27, zoom: 1 } : initial;
    const from = { ...view };
    // Choose the shorter rotation after the visitor has spun the camera.
    const delta = target.yaw - from.yaw;
    from.yaw += Math.round(delta / (2 * Math.PI)) * 2 * Math.PI;
    const start = performance.now();
    function move(now) {
      const t = reduced.matches ? 1 : clamp((now - start) / 520, 0, 1);
      for (const key of ['yaw', 'pitch', 'zoom']) {
        view[key] = from[key] + (target[key] - from[key]) * t * t * (3 - 2 * t);
      }
      invalidate();
      if (t < 1) cameraMotion = requestAnimationFrame(move);
    }
    move(start);
  });
  const resetButton = byId('reset');
  resetButton.addEventListener('click', reset);
  // Some touch browsers suppress the click immediately after a pinch. A
  // completed tap inside Reset is safe to handle twice since it is idempotent.
  resetButton.addEventListener('pointerup', event => {
    if (!dialog.open || event.pointerType !== 'touch' || !event.isPrimary) return;
    if (resetButton.contains(document.elementFromPoint(event.clientX, event.clientY))) reset();
  });
  byId('scene').addEventListener('change', event => chooseScene(Number(event.target.value)));
  function changeScene(id) {
    scene = scenes[id];
    byId('scene').value = String(id);
    byId('cloud-dataset').textContent = scene.dataset;
    byId('cloud-scene').textContent = scene.name;
    canvas.setAttribute('aria-describedby', 'cloud-dataset cloud-scene point-info');
    time.max = scene.duration;
    seek(scene.duration);
  }
  document.addEventListener('scenechange', event => {
    pause();
    reset();
    changeScene(event.detail);
  });

  function deselect() {
    if (selected === null) return;
    selected = null;
    ring.hidden = detail.hidden = true;
  }

  function positionDetail() {
    const x = projected[2 * selected], y = projected[2 * selected + 1];
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    const w = detail.offsetWidth, h = detail.offsetHeight;
    let left = x + 18, top = y - h / 2;
    if (left + w > canvas.clientWidth - 8) left = x - w - 18;
    if (left < 8) {
      left = clamp(x - w / 2, 8, canvas.clientWidth - w - 8);
      top = y < canvas.clientHeight / 2 ? y + 14 : y - h - 14;
    }
    detail.style.left = left + 'px';
    detail.style.top = clamp(top, 6, canvas.clientHeight - h - 6) + 'px';
  }

  function pick(x, y, keyboard = false) {
    deselect();
    if (frame) {
      cancelAnimationFrame(frame);
      draw();
    }
    const width = canvas.clientWidth, height = canvas.clientHeight;
    let nearest = keyboard ? Infinity : 22 ** 2;
    for (let i = 0; i < cutoff; i++) {
      const emitted = scene.prefix[i] !== scene.prefix[i + 1];
      if (emitted ? skipped : neural) continue;
      const px = projected[2 * i], py = projected[2 * i + 1];
      if (px < 0 || px > width || py < 0 || py > height) continue;
      const distance = (x - px) ** 2 + (y - py) ** 2;
      if (distance <= nearest) {
        nearest = distance;
        selected = i;
      }
    }
    if (selected === null) return;
    pause();
    const code = scene.points[5 * selected + 4] & 63;
    const emitted = scene.prefix[selected] !== scene.prefix[selected + 1];
    byId('point-code').textContent = 'Code #' + code + (emitted ? ' · Emitted' : ' · Skipped');
    byId('point-tuple').textContent = eventText(scene, selected);
    const px = scene.points[5 * selected] >> 2, py = scene.points[5 * selected + 1] >> 2;
    byId('inspect-point').querySelector('span').textContent = 'Inspect patch (' + px + ', ' + py + ')';
    ring.hidden = detail.hidden = false;
    positionDetail();
    if (keyboard) byId('inspect-point').focus({ preventScroll: true });
  }

  byId('inspect-point').addEventListener('click', () => {
    const i = selected;
    deselect();
    const inspect = () => document.dispatchEvent(new CustomEvent('inspectevent', { detail: i }));
    if (dialog.open) {
      dialog.addEventListener('close', inspect, { once: true });
      dialog.close();
    } else inspect();
  });
  byId('dismiss').addEventListener('click', () => {
    deselect();
    canvas.focus({ preventScroll: true });
  });
  document.addEventListener('pointerdown', event => {
    if (!figure.contains(event.target)) deselect();
  });
  figure.addEventListener('keydown', event => {
    if (event.key === 'Escape' && selected !== null) {
      event.preventDefault();
      deselect();
      canvas.focus({ preventScroll: true });
    }
  });
  let drag;
  const touches = new Map();
  function separation() {
    const [a, b] = touches.values();
    return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  }
  function rotate(dx, dy) {
    cancelAnimationFrame(cameraMotion);
    deselect();
    markAngle(false);
    view.yaw += dx;
    view.pitch = clamp(view.pitch + dy, -1.54, 1.54);
    invalidate();
  }
  function zoom(delta) {
    cancelAnimationFrame(cameraMotion);
    deselect();
    view.zoom = clamp(view.zoom * delta, .55, 3.5);
    invalidate();
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    if (dialog.open && e.pointerType === 'touch') {
      touches.set(e.pointerId, e);
      if (touches.size > 1) {
        drag = null;
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (!e.isPrimary) return;
    drag = { x: e.clientX, y: e.clientY, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId) && touches.size >= 2) {
      const previous = separation();
      touches.set(e.pointerId, e);
      zoom(separation() / previous);
      return;
    }
    if (touches.has(e.pointerId)) touches.set(e.pointerId, e);
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX - drag.x, dy = drag.y - e.clientY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    const factor = 4 / canvas.clientWidth;
    rotate(dx * factor, dy * factor);
    drag = { x: e.clientX, y: e.clientY, moved: true };
  });
  canvas.addEventListener('pointerup', e => {
    if (!drag || drag.moved || !e.isPrimary) return;
    const rect = canvas.getBoundingClientRect();
    pick(e.clientX - rect.left, e.clientY - rect.top);
  });
  canvas.addEventListener('lostpointercapture', e => {
    touches.delete(e.pointerId);
    drag = null;
  });
  canvas.addEventListener('dblclick', reset);
  canvas.addEventListener('wheel', e => {
    if (!dialog.open && !e.ctrlKey) return;
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * .0018));
  }, { passive: false });
  canvas.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key) {
      case 'ArrowRight': rotate(.12, 0); break;
      case 'ArrowLeft': rotate(-.12, 0); break;
      case 'ArrowUp': rotate(0, .12); break;
      case 'ArrowDown': rotate(0, -.12); break;
      case '+': case '=': zoom(1.15); break;
      case '-': zoom(1 / 1.15); break;
      case 'Home': reset(); break;
      case 'Enter': pick(canvas.clientWidth / 2, canvas.clientHeight / 2, true); break;
      default: return;
    }
    e.preventDefault();
  });

  expand.addEventListener('click', () => {
    deselect();
    if (dialog.open) return dialog.close();
    byId('cloud-home').style.minHeight = figure.offsetHeight + 'px';
    dialog.append(figure);
    setButton(expand, 'close', 'Close expanded viewer');
    dialog.showModal();
    expand.focus();
    invalidate();
  });
  dialog.addEventListener('close', () => {
    touches.clear();
    drag = null;
    deselect();
    dialog.before(figure);
    byId('cloud-home').style.minHeight = '';
    setButton(expand, 'expand', 'Expand viewer');
    expand.focus({ preventScroll: true });
    invalidate();
  });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  document.addEventListener('themechange', () => { readColors(); invalidate(); });
  new ResizeObserver(invalidate).observe(canvas);
  document.fonts.ready.then(invalidate);
  changeScene(0);
})();
