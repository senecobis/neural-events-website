/* Classic scripts and local assets keep the page usable over file://. */
'use strict';
window.NeuralEvents = (() => {
  const byId = id => document.getElementById(id);
  const number = value => value.toLocaleString('en-US');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  const svgIcon = (el, icon) => el.querySelector('use').setAttribute('href', '#i-' + icon);
  const colors = [
    '#6943e4', '#009ca6', '#eb458e', '#fc9140', '#2873e4', '#8658ea', '#179580', '#e26849',
    '#dd3973', '#8946b8', '#1968ef', '#31a557', '#bb50ce', '#f38b22', '#00acbe', '#5453cb'
  ];

  // Each group of 16 codes has a different tint, so the cloud and the score
  // bars share one stable categorical color per code.
  const codeColors = Array.from({ length: 64 }, (_, code) => {
    const group = code >> 4;
    const base = colors[(code * 7 + group * 3) % colors.length];
    const tint = [0, -.14, .19, -.26][group];
    return base.replace(/[0-9a-f]{2}/gi, channel => {
      const value = parseInt(channel, 16) * (1 - Math.abs(tint)) + Math.max(0, tint) * 255;
      return Math.round(value).toString(16).padStart(2, '0');
    });
  });
  const colorOf = code => codeColors[code];

  function eventText(scene, i) {
    const p = scene.points;
    const offset = 5 * i;
    return 'x ' + p[offset] + ' · y ' + p[offset + 1] + ' · ' +
      (scene.times[i] / 1000).toFixed(3) + ' ms · ' + (p[offset + 4] >> 6 ? 'ON' : 'OFF');
  }

  function chooseScene(id) {
    document.dispatchEvent(new CustomEvent('scenechange', { detail: id }));
  }

  function slider(input, value, text) {
    input.value = value;
    input.setAttribute('aria-valuetext', text);
    input.style.setProperty('--progress', ((value - input.min) / (input.max - input.min) * 100) + '%');
  }

  function setButton(button, icon, label) {
    svgIcon(button, icon);
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  function segment(group, selected) {
    for (const button of group.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button === selected));
    }
  }

  // Both replays stop when hidden. Only an explicit play request starts the clock.
  function player(button, input, label, durationMs, render) {
    let request = 0;
    let start;
    function pause() {
      cancelAnimationFrame(request);
      request = 0;
      setButton(button, 'play', 'Play ' + label);
    }
    function tick(now) {
      const fraction = clamp((now - start) / durationMs, 0, 1);
      const step = Number(input.step);
      const next = Math.round(fraction * Number(input.max) / step) * step;
      if (next !== Number(input.value)) render(next);
      if (fraction < 1) request = requestAnimationFrame(tick);
      else pause();
    }
    button.addEventListener('click', () => {
      if (request) return pause();
      const fraction = Number(input.value) / Number(input.max);
      start = performance.now() - (fraction === 1 ? 0 : fraction * durationMs);
      setButton(button, 'pause', 'Pause ' + label);
      request = requestAnimationFrame(tick);
    });
    input.addEventListener('input', () => {
      pause();
      render(Number(input.value));
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) pause();
      }).observe(button.closest('figure'));
    }
    return pause;
  }

  function decode(base64) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  // Only the encoder rankings are precomputed. Apply the actual change trigger
  // in time order, maintaining the previous nonzero code separately per patch.
  function unpack(recording) {
    const { name, count, duration, kept, source } = recording;
    const points = decode(recording.points);
    const ranking = new DataView(decode(recording.ranking).buffer);
    if (points.length !== 5 * count || ranking.byteLength !== 8 * count) {
      throw new Error('Incomplete event recording in ' + source);
    }
    const patches = new Map();
    const times = new Uint16Array(count);
    const previous = new Uint8Array(count);
    const prefix = new Uint32Array(count + 1);
    const last = new Uint8Array(60 * 45);
    for (let i = 0; i < count; i++) {
      const off = i * 5;
      const patch = (points[off] >> 2) + 60 * (points[off + 1] >> 2);
      const code = points[off + 4] & 63;
      times[i] = points[off + 2] + 256 * points[off + 3];
      if (!patches.has(patch)) patches.set(patch, []);
      patches.get(patch).push(i);
      previous[i] = last[patch];
      const emit = code !== 0 && code !== last[patch];
      if (emit) last[patch] = code;
      prefix[i + 1] = prefix[i] + Number(emit);
    }
    if (prefix[count] !== kept) throw new Error('Unexpected emission count in ' + source);
    return { name, count, duration, source, points, ranking, patches, times, previous, prefix };
  }

  const scenes = window.eventScenes.map(unpack);
  delete window.eventScenes;
  const theme = byId('theme');
  const html = document.documentElement;
  function displayTheme() {
    const dark = html.dataset.theme === 'dark';
    setButton(theme, dark ? 'sun' : 'moon', 'Switch to ' + (dark ? 'light' : 'dark') + ' theme');
    document.dispatchEvent(new Event('themechange'));
  }
  theme.addEventListener('click', () => {
    html.dataset.theme = html.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('neural-events-theme', html.dataset.theme); } catch {}
    displayTheme();
  });
  displayTheme();

  const nav = byId('nav');
  const menu = byId('menu');
  const links = [...nav.querySelectorAll('a')];
  const sections = links.map(a => document.querySelector(a.hash));
  function openMenu(open) {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    svgIcon(menu, open ? 'close' : 'menu');
  }
  menu.addEventListener('click', () => openMenu(!nav.classList.contains('open')));
  document.addEventListener('click', event => {
    if (nav.classList.contains('open') && !menu.contains(event.target)) openMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      openMenu(false);
      menu.focus();
    }
  });
  const markSection = () => {
    const atEnd = Math.ceil(window.scrollY + innerHeight) >= html.scrollHeight - 2;
    let current = 0;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= 0.28 * innerHeight || atEnd) current = i;
    });
    links.forEach((link, i) => {
      if (i === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  window.addEventListener('scroll', markSection, { passive: true });
  window.addEventListener('resize', markSection);
  markSection();

  // Values from Tables 1–3 of the linked June 2026 preprint.
  const comparisons = {
    gen1: {
      title: 'Gen1 object detection', table: 2, page: 7,
      text: 'TokSwinT reaches 49.9 mAP. Building the event representation takes 0.14 MFLOPs per event, compared with 2.32 for EVA-L. These costs exclude the detector.',
      rows: [['TokSwinT', 49.9], ['GET', 47.9], ['EVA-L', 47.7], ['RVT-B', 47.2], ['HMNet-L3', 47.1], ['DAGr-S', 30.4]]
    },
    dsec: {
      title: 'DSEC object detection', table: 1, page: 7,
      text: 'With neural events, the asynchronous DAGr-S detector reaches 25.0 mAP using only events. The three image-based baselines also receive camera frames.',
      rows: [['Events + YOLOX', 40.2], ['Events + YOLOv3', 28.7], ['TokDAGr-S', 25], ['Inception + SSD', 18.4], ['DAGr-S', 14]]
    },
    caltech: {
      title: 'N-Caltech101 object detection', table: 2, page: 7,
      text: 'TokSwinT detects objects at 73.0 mAP on N-Caltech101. This task requires both a class prediction and a bounding box.',
      rows: [['TokSwinT', 73], ['DAGr-S', 70.2], ['AsyNet', 64.3], ['AEGNN', 59.5], ['YOLE', 39.8], ['NVS-S', 34.6]]
    },
    classification: {
      title: 'N-Caltech101 classification', table: 3, page: 8,
      text: 'After pretraining on Gen1 and fine-tuning on N-Caltech101, Neural Events classifies 86.5% of the examples correctly. This is within 0.1 percentage point of E2VID.',
      rows: [['E2VID', 86.6], ['Neural Events', 86.5], ['EVA-L', 86.3], ['Pillar', 85.3], ['Matrix-LSTM', 84.3], ['EST', 83.7]]
    }
  };

  function showResults(button) {
    const key = button.dataset.result;
    const data = comparisons[key];
    segment(byId('benchmark'), button);
    byId('task').textContent = data.title;
    byId('finding').textContent = data.text;
    byId('source').href = 'static/neural_events.pdf#page=' + data.page;
    byId('source').querySelector('span').textContent = 'Table ' + data.table + ' in the paper';
    const percent = key === 'classification';
    byId('metric').textContent = percent ? 'Accuracy' : 'mAP';
    byId('scores').replaceChildren(...data.rows.map(([name, value]) => {
      const row = document.createElement('tr');
      const ours = name.startsWith('Tok') || name === 'Neural Events';
      if (ours) row.className = 'ours';
      const method = document.createElement('th');
      method.scope = 'row';
      method.textContent = name + (ours && !percent ? ' (ours)' : '');
      const score = document.createElement('td');
      const scoreLine = document.createElement('div');
      const bar = document.createElement('i');
      const scale = Math.ceil(data.rows[0][1] / 10) * 10;
      bar.style.setProperty('--width', (100 * value / scale) + '%');
      const valueLabel = document.createElement('span');
      valueLabel.textContent = value.toFixed(1) + (percent ? '%' : '');
      scoreLine.append(bar, valueLabel);
      score.append(scoreLine);
      row.append(method, score);
      return row;
    }));
  }
  const tabs = byId('benchmark').querySelectorAll('button');
  tabs.forEach(tab => tab.addEventListener('click', () => showResults(tab)));
  showResults(tabs[0]);

  const copy = byId('copy');
  const code = byId('bib');
  // Browsers can treat two local files as separate origins and ignore the
  // download attribute. Keep a same-document version for offline visitors.
  if (location.protocol === 'file:') {
    const citation = new Blob([code.textContent + '\n'], { type: 'text/plain;charset=utf-8' });
    byId('download').href = URL.createObjectURL(citation);
  }
  let reset;
  copy.addEventListener('click', async () => {
    let success = false;
    try {
      await navigator.clipboard.writeText(code.textContent);
      success = true;
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection.removeAllRanges();
      selection.addRange(range);
      try { success = document.execCommand('copy'); } catch {}
      if (success) selection.removeAllRanges();
    }
    svgIcon(copy, success ? 'check' : 'copy');
    copy.querySelector('span').textContent = success ? 'Copied!' : 'Selected for copy';
    clearTimeout(reset);
    reset = setTimeout(() => {
      svgIcon(copy, 'copy');
      copy.querySelector('span').textContent = 'Copy BibTeX';
    }, 2500);
  });

  return { byId, clamp, number, colorOf, scenes, eventText, chooseScene, slider, player, segment, setButton, reduced };
})();
