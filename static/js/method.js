'use strict';
(() => {
  const { byId, scenes, colorOf, clamp, chooseScene, eventText } = window.NeuralEvents;
  const selector = byId('patch-scene');
  const canvas = byId('patch-map');
  const ctx = canvas.getContext('2d');
  const steps = byId('patch-steps');
  const cells = Array.from({ length: 16 }, () => document.createElement('span'));
  const grid = byId('pixel-grid');
  grid.replaceChildren(...cells);
  // Patches with a short sequence containing both changes and repeats.
  const examples = {
    Car: [2320, 2755, 2334, 2774],
    Cyclist: [2015, 2072, 2337, 2936],
    Street: [2241, 2984, 2185, 2924],
    Butterfly: [633, 614, 460, 579],
    Motorbike: [1280, 1390, 819, 1421],
    Helicopter: [1099, 1526, 1713, 1227]
  };
  const buttonPrev = byId('back-step');
  const buttonNext = byId('forward-step');
  let scene;
  let patch;
  let indices;
  let step;
  const emitted = i => scene.prefix[i] !== scene.prefix[i + 1];
  const codeAt = i => scene.points[5 * i + 4] & 63;

  function drawMap() {
    const css = getComputedStyle(canvas);
    const ink = key => css.getPropertyValue(key).trim();
    const points = scene.points;
    ctx.save();
    ctx.scale(canvas.width / scene.width, canvas.height / scene.height);
    ctx.clearRect(0, 0, scene.width, scene.height);
    ctx.strokeStyle = ink('--grid');
    ctx.lineWidth = .23;
    ctx.globalAlpha = .4;
    ctx.beginPath();
    for (let x = 4; x < scene.width; x += 4) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, scene.height);
    }
    for (let y = 4; y < scene.height; y += 4) {
      ctx.moveTo(0, y);
      ctx.lineTo(scene.width, y);
    }
    ctx.stroke();
    const colors = [ink('--off'), ink('--on')];
    ctx.globalAlpha = .54;
    for (let i = 0; i < points.length; i += 5) {
      ctx.fillStyle = colors[points[i + 4] >> 6];
      ctx.fillRect(points[i], points[i + 1], 1, 1);
    }
    const cx = patch % scene.cols * 4 + 2;
    const cy = Math.floor(patch / scene.cols) * 4 + 2;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = ink('--paper');
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = ink('--ink');
    ctx.stroke();
    ctx.lineWidth = 1.1;
    ctx.strokeRect(cx - 2, cy - 2, 4, 4);
    ctx.restore();
  }

  function rankingRow(code, value, highest) {
    const row = document.createElement('div');
    const label = document.createElement('span');
    const bar = document.createElement('i');
    const score = document.createElement('span');
    label.textContent = '#' + code;
    bar.style.setProperty('--score', (value * 100 / highest).toFixed(1) + '%');
    bar.style.setProperty('--color', colorOf(code));
    score.textContent = (value / 10).toFixed(1) + '%';
    row.append(label, bar, score);
    return row;
  }

  function inspect(index) {
    step = clamp(index, 0, indices.length - 1);
    const i = indices[step], offset = i * 5;
    const { points, ranking, previous } = scene;
    const code = codeAt(i), last = previous[i];
    const on = points[offset + 4] >> 6;
    const text = eventText(scene, i);
    byId('raw-tuple').textContent = text;
    grid.setAttribute('aria-label', '4 by 4 patch, current pixel at ' + text);
    cells.forEach(cell => { cell.className = ''; cell.textContent = ''; });
    // Older activity is dimmed. The current event is marked by a plus or minus.
    for (let j = 0; j <= step; j++) {
      const pos = 5 * indices[j];
      const cell = cells[(points[pos + 1] % 4) * 4 + points[pos] % 4];
      cell.className = (points[pos + 4] >> 6 ? 'positive' : 'negative') + (j === step ? ' now' : '');
      if (j === step) cell.textContent = on ? '+' : '−';
    }
    const codes = [code, ranking.getUint8(8 * i), ranking.getUint8(8 * i + 1)];
    const scores = codes.map((_, j) => ranking.getUint16(8 * i + 2 + 2 * j, true));
    byId('rankings').replaceChildren(...codes.map((id, j) => rankingRow(id, scores[j], scores[0])));
    let explanation;
    if (code === 0) explanation = last ? 'Code 0 is silent. The patch remembers code ' + last + '.' : 'Code 0 is silent. This patch has not emitted yet.';
    else if (!last) explanation = 'Code ' + code + ' is the first nonzero assignment in this patch.';
    else if (code === last) explanation = 'The code is still ' + code + ', so this patch sends no update.';
    else explanation = 'The code changed from ' + last + ' to ' + code + '. The neural event keeps this timestamp.';
    byId('decision').textContent = explanation;
    const verdict = byId('verdict');
    verdict.classList.toggle('emitted', emitted(i));
    verdict.textContent = emitted(i) ? 'Emit #' + code : 'Skip';
    const count = 'Event ' + (step + 1) + ' of ' + indices.length;
    byId('step-count').textContent = count;
    byId('step-status').textContent = [count, text, explanation].join('. ');
    buttonPrev.disabled = step === 0;
    buttonNext.disabled = step === indices.length - 1;
    for (const [j, item] of [...steps.children].entries()) {
      item.setAttribute('aria-pressed', String(step === j));
      item.tabIndex = step === j ? 0 : -1;
    }
    const active = steps.children[step];
    const left = active.offsetLeft - (steps.clientWidth - active.offsetWidth) / 2;
    steps.scrollLeft = left;
  }

  function selectPatch(id, example = false, selected = null) {
    patch = id;
    indices = scene.patches.get(patch);
    byId('patch-location').textContent = '(' + patch % scene.cols + ', ' + Math.floor(patch / scene.cols) + ')';
    steps.replaceChildren(...indices.map((i, j) => {
      const button = document.createElement('button');
      button.className = emitted(i) ? 'kept' : 'skipped';
      button.textContent = codeAt(i);
      button.title = 'Event ' + (j + 1) + ' · code ' + codeAt(i) + (emitted(i) ? ' · emitted' : ' · skipped');
      button.setAttribute('aria-label', button.title);
      button.addEventListener('click', () => inspect(j));
      return button;
    }));
    drawMap();
    const firstRepeat = indices.findIndex(i => !emitted(i) && codeAt(i) !== 0);
    if (selected !== null) inspect(indices.indexOf(selected));
    else inspect(example && firstRepeat >= 0 ? firstRepeat : 0);
  }

  function changeScene(id) {
    selector.value = String(id);
    scene = scenes[id];
    canvas.width = 3 * scene.width;
    canvas.height = 3 * scene.height;
    byId('patch-dataset').textContent = scene.dataset;
    selectPatch(examples[scene.name][0], true);
  }
  document.addEventListener('scenechange', event => changeScene(event.detail));
  selector.addEventListener('change', () => chooseScene(Number(selector.value)));
  document.addEventListener('inspectevent', event => {
    const i = event.detail;
    const x = scene.points[5 * i], y = scene.points[5 * i + 1];
    selectPatch((x >> 2) + scene.cols * (y >> 2), false, i);
    // Keep the controls in reach on a phone, where the sensor map stacks above.
    const panel = byId('inspector');
    panel.focus({ preventScroll: true });
    if (panel.offsetHeight > innerHeight - 85) {
      panel.querySelector('.patch-timeline').scrollIntoView({ block: 'end' });
    } else {
      panel.scrollIntoView({ block: 'center' });
    }
  });
  document.addEventListener('themechange', drawMap);
  byId('next-patch').addEventListener('click', () => {
    const list = examples[scene.name];
    selectPatch(list[(list.indexOf(patch) + 1) % list.length], true);
  });
  buttonPrev.addEventListener('click', () => inspect(step - 1));
  buttonNext.addEventListener('click', () => inspect(step + 1));
  steps.addEventListener('keydown', event => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    inspect({ ArrowRight: step + 1, ArrowLeft: step - 1, Home: 0, End: indices.length - 1 }[event.key]);
    steps.children[step].focus({ preventScroll: true });
  });

  function nearest(x, y, dx = 0, dy = 0) {
    let best = Infinity, id = patch;
    for (const key of scene.patches.keys()) {
      const rx = key % scene.cols - x;
      const ry = Math.floor(key / scene.cols) - y;
      if ((dx || dy) && rx * dx + ry * dy <= 0) continue;
      const distance = rx * rx + ry * ry + 2 * Math.abs(rx * dy - ry * dx);
      if (distance < best) { best = distance; id = key; }
    }
    selectPatch(id);
  }
  canvas.addEventListener('click', event => {
    const rect = canvas.getBoundingClientRect();
    nearest((event.clientX - rect.left) / rect.width * scene.cols - .5,
            (event.clientY - rect.top) / rect.height * scene.rows - .5);
  });
  canvas.addEventListener('keydown', event => {
    const directions = { ArrowRight: [1,0], ArrowLeft: [-1,0], ArrowUp: [0,-1], ArrowDown: [0,1] };
    if (!directions[event.key]) return;
    event.preventDefault();
    nearest(patch % scene.cols, Math.floor(patch / scene.cols), ...directions[event.key]);
  });
  changeScene(0);
})();
