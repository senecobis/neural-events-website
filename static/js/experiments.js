/* Per-recording outputs and full benchmark scores have separate data sources. */
'use strict';
(() => {
  const { byId, number, segment, clamp } = window.NeuralEvents;
  const samples = window.eventExamples;
  delete window.eventExamples;
  const imagePath = (sample, map) => 'static/data/examples/' + sample.file + (map ? '-map' : '') + '.webp';

  // Give each recording its own image. Reusing one <img> and changing its src
  // can leave the previous scene beneath new annotations while the next loads.
  function gallery(id) {
    let current = byId(id);
    const panel = current.parentElement;
    const images = new Map([[current.getAttribute('src'), current]]);
    const status = document.createElement('span');
    status.className = 'image-status';
    status.setAttribute('role', 'status');
    panel.append(status);

    function update() {
      const loaded = current.complete && current.naturalWidth > 0;
      panel.classList.toggle('pending', !loaded);
      status.hidden = loaded;
      status.textContent = loaded ? '' : current.complete ? 'Recording unavailable' : 'Loading…';
    }
    function get(sample, map) {
      const path = imagePath(sample, map);
      if (!images.has(path)) {
        const img = new Image(sample.width, sample.height);
        img.id = id;
        img.onload = img.onerror = () => {
          if (!img.naturalWidth) images.delete(path);
          if (img === current) update();
        };
        images.set(path, img);
        img.src = path;
      }
      return images.get(path);
    }
    current.onload = current.onerror = update;
    return (sample, map, label) => {
      const next = get(sample, map);
      next.alt = label;
      if (next !== current) {
        current.replaceWith(next);
        current = next;
      }
      update();
    };
  }
  const bindImage = gallery('bind-image');
  const sampleImage = gallery('sample-image');

  function buttons(id, change) {
    const group = byId(id);
    const items = [...group.querySelectorAll('button')];
    function select(index) {
      segment(group, items[index]);
      change(index, items[index]);
    }
    items.forEach((item, index) => item.addEventListener('click', () => select(index)));
    return select;
  }

  // Use the same scale for the two models on a recording.
  function drawChart(target, rows, max, format, emphasize) {
    target.replaceChildren(...rows.map(([name, value], index) => {
      const row = document.createElement('tr');
      if (emphasize(name, index)) row.className = 'ours';
      const method = document.createElement('th');
      method.scope = 'row';
      method.textContent = name;
      const score = document.createElement('td');
      const scoreLine = document.createElement('div');
      const bar = document.createElement('i');
      bar.setAttribute('aria-hidden', 'true');
      bar.style.setProperty('--width', (100 * value / max) + '%');
      const valueLabel = document.createElement('span');
      valueLabel.textContent = format(value);
      scoreLine.append(bar, valueLabel);
      score.append(scoreLine);
      row.append(method, score);
      return row;
    }));
  }

  // EventBind. Changing the visual summary never changes a model prediction.
  const recordings = samples.classification;
  const thumbnails = byId('bind-samples');
  let input = recordings[0];
  let showCodes = false;
  let model = 1;
  for (const recording of recordings) {
    const button = document.createElement('button');
    const sameClass = recordings.filter(item => item.name === recording.name);
    const suffix = sameClass.length > 1 ? ' ' + (sameClass.indexOf(recording) + 1) : '';
    button.title = recording.name + suffix;
    button.setAttribute('aria-label', button.title);
    const thumb = document.createElement('img');
    thumb.alt = '';
    thumb.loading = 'lazy';
    thumb.width = 80;
    thumb.height = 60;
    thumb.src = imagePath(recording, false);
    button.append(thumb);
    thumbnails.append(button);
  }

  function showInput() {
    bindImage(input, showCodes, input.name + (showCodes ? ', dominant code per active patch' : ', accumulated event polarities'));
    byId('bind-count').textContent = showCodes ? number(input.patches) + ' patches' : number(input.events) + ' events';
  }
  function showPrediction() {
    const result = input.models[model];
    const max = Math.max(...input.models.map(m => m.top[0][1]));
    byId('bind-match').textContent = result.top[0][0];
    byId('bind-truth').textContent = 'True label · ' + input.name + '  ·  Rank ' + result.rank + ' of 101';
    drawChart(byId('bind-scores'), result.top, max, v => v.toFixed(3), (_, index) => index === 0);
  }

  buttons('bind-model', index => {
    model = index;
    showPrediction();
  });
  buttons('bind-view', index => {
    showCodes = index === 1;
    showInput();
  });
  const showRecording = buttons('bind-samples', index => {
    input = recordings[index];
    showInput();
    showPrediction();
  });
  showRecording(0);

  // Selected methods from Tables 1, 2, 3 and 8 of arXiv:2606.19835v2.
  const comparisons = {
    gen1: {
      title: 'Gen1 object detection', table: 2, page: 8,
      text: 'TokSwinT-L reaches 52.8 mAP. The smaller TokSwinT-S reaches 49.9 mAP with 0.14 MFLOPs per event for encoding.',
      rows: [['TokSwinT-L', 52.8], ['EvRT-DETR-B', 52.7], ['TokSwinT-S', 49.9], ['SAST', 48.2], ['GET', 47.9], ['EVA-L', 47.7]]
    },
    dsec: {
      title: 'DSEC object detection', table: 1, page: 7,
      text: 'With neural events, DAGr-S improves from 14.0 to 25.0 mAP using events alone. The other three methods also use camera frames.',
      rows: [['Events + YOLOX', 40.2], ['Events + YOLOv3', 28.7], ['TokDAGr-S', 25.0], ['Inception + SSD', 18.4], ['DAGr-S', 14.0]]
    },
    evdet: {
      title: 'EvDET200K object detection', table: 8, page: 23,
      text: 'On ten object classes recorded at 1280 × 720, replacing the input to MvHeat-Det with neural features raises mAP from 52.9 to 55.5.',
      metrics: ['mAP', 'AP50', 'AP75'],
      rows: [['TokMvHeat-Det', 55.5, 81.8, 58.9], ['MvHeat-Det', 52.9, 80.4, 55.9], ['vHeat†', 50.3, 72.2, 54.2],
             ['DetectoRS', 49.1, 78.8, 53.5], ['Swin-T', 49.0, 78.4, 52.7], ['Mask R-CNN', 48.8, 77.6, 52.0]]
    },
    caltech: {
      title: 'N-Caltech101 object detection', table: 2, page: 8,
      text: 'Here the detector must identify the object and locate it in the recording. TokSwinT-S scores 73.0 mAP, 2.8 points above DAGr-S.',
      rows: [['TokSwinT-S', 73.0], ['DAGr-S', 70.2], ['AsyNet', 64.3], ['Event2Vec', 62.1], ['AEGNN', 59.5], ['YOLE', 39.8]]
    },
    classification: {
      title: 'N-Caltech101 classification', table: 3, page: 9,
      text: 'TokEventBind uses the same neural representation as TokSwinT with an image–text pretrained backbone. Its accuracy is 2.1 percentage points higher than EventBind’s.',
      rows: [['TokEventBind', 95.8], ['STP', 94.7], ['EventBind (ViT-B/32)', 93.7], ['EventCLIP (ViT-L/14)', 93.6],
             ['E2VID', 86.6], ['TokSwinT-S', 86.5], ['EVA-L', 86.3]]
    }
  };

  let key;
  let sampleIndex = 0;
  let map = false;
  const layer = byId('overlay');
  const frame = byId('sample-frame');
  const boxes = byId('boxes');
  // Place labels against the nearest free edge of their box. Nearby objects can
  // share the same upper edge, especially when the display is phone-sized.
  function placeLabels() {
    const bounds = boxes.getBoundingClientRect();
    if (!bounds.width) return;
    const labels = [...boxes.children].map(rect => ({
      rect: rect.getBoundingClientRect(),
      border: rect.clientLeft,
      tag: rect.firstChild,
      size: rect.firstChild.getBoundingClientRect()
    }));
    const used = [];
    for (const { rect, border, tag, size } of labels) {
      const left = rect.left - bounds.left, top = rect.top - bounds.top;
      const right = left + rect.width, bottom = top + rect.height;
      const free = (x, y) => used.every(b => x + size.width + 2 <= b.x || x >= b.right + 2 ||
        y + size.height + 2 <= b.y || y >= b.bottom + 2);
      const xs = [left, right - size.width, (left + right - size.width) / 2];
      const ys = [top - size.height, bottom, top, bottom - size.height, (top + bottom - size.height) / 2];
      let x, y;
      find: for (const dy of ys) {
        if (dy < 0 || dy + size.height > bounds.height) continue;
        for (const dx of xs) {
          x = clamp(dx, 0, bounds.width - size.width);
          y = dy;
          if (free(x, y)) break find;
        }
      }
      used.push({ x, y, right: x + size.width, bottom: y + size.height });
      tag.style.left = (x - left - border) + 'px';
      tag.style.top = (y - top - border) + 'px';
    }
  }
  new ResizeObserver(placeLabels).observe(frame);
  document.fonts.ready.then(placeLabels);

  function drawBoxes(items, predicted) {
    boxes.classList.toggle('predicted', predicted);
    boxes.replaceChildren(...items.map(([x, y, w, h, label, score]) => {
      const rect = document.createElement('div');
      Object.assign(rect.style, {
        left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%'
      });
      const tag = document.createElement('span');
      tag.textContent = label + (predicted ? ' ' + Math.round(score * 100) + '%' : '');
      rect.append(tag);
      return rect;
    }));
    placeLabels();
    byId('box-list').textContent = [...boxes.children].map(rect => rect.textContent).join(', ');
  }
  function showExample() {
    const examples = samples[key];
    const sample = examples[sampleIndex];
    const features = key === 'evdet';
    const predicted = layer.value === 'predictions' && !!sample.predictions;
    const items = layer.value === 'off' ? [] : predicted ? sample.predictions : (sample.boxes || []);
    const view = features ? 'Features' : 'Neural codes';
    sampleImage(sample, map, sample.name + ', ' + (map ? view.toLowerCase() : 'event polarities'));
    frame.style.setProperty('--sensor', sample.width / sample.height);
    frame.classList.toggle('pixelated', map || sample.width < 640);
    byId('map-label').textContent = view;
    byId('sample-name').textContent = sample.name;
    byId('sample-index').textContent = (sampleIndex + 1) + ' / ' + examples.length;
    const count = map && sample.kept ? number(sample.kept) + ' neural events'
      : map && features ? '128 channels, shown in RGB'
      : map ? number(sample.patches) + ' patches'
      : number(sample.events) + ' events';
    const boxesLabel = (predicted ? ' prediction' : ' label') + (items.length === 1 ? '' : 's');
    byId('sample-info').textContent = count + (items.length ? ' · ' + items.length + boxesLabel : '');
    drawBoxes(items, predicted);
  }
  function step(delta) {
    const count = samples[key].length;
    sampleIndex = (sampleIndex + delta + count) % count;
    showExample();
  }
  byId('prev-sample').addEventListener('click', () => step(-1));
  byId('next-sample').addEventListener('click', () => step(1));
  layer.addEventListener('change', showExample);
  const pickView = buttons('sample-view', index => {
    map = index === 1;
    showExample();
  });

  function showMetric(index) {
    const data = comparisons[key];
    const classification = key === 'classification';
    const metric = data.metrics?.[index] || (classification ? 'Accuracy' : 'mAP');
    byId('metric').textContent = metric;
    byId('score-caption').textContent = data.title + ' · ' + metric + ' · selected methods in Table ' + data.table;
    const rows = data.rows.map(row => [row[0], row[index + 1]]).sort((a, b) => b[1] - a[1]);
    drawChart(byId('scores'), rows, Math.ceil(rows[0][1] / 10) * 10,
      v => v.toFixed(1) + (classification ? '%' : ''), name => name.startsWith('Tok'));
  }

  const pickMetric = buttons('metric-picker', showMetric);
  const tabs = [...byId('benchmark').querySelectorAll('button')];
  const showBenchmark = buttons('benchmark', (_, button) => {
    key = button.dataset.result;
    const data = comparisons[key];
    byId('task').textContent = data.title;
    byId('finding').textContent = data.text;
    byId('source').href = 'static/neural_events.pdf#page=' + data.page;
    byId('source').querySelector('span').textContent = 'Table ' + data.table + ' in the paper';
    byId('metric-picker').hidden = !data.metrics;
    byId('overlay-label').hidden = key === 'classification';
    const hasPredictions = !!samples[key][0].predictions;
    const option = layer.querySelector('[value="predictions"]');
    option.hidden = option.disabled = !hasPredictions;
    layer.value = hasPredictions ? 'predictions' : 'labels';
    sampleIndex = key === 'classification' ? recordings.indexOf(input) : 0;
    pickView(0);
    pickMetric(0);
  });
  // A link to a dataset opens its own example and table, including on file://.
  function fromLink() {
    if (location.hash === '#rate-study') byId('rate-study').open = true;
    const index = tabs.findIndex(tab => '#' + tab.id === location.hash);
    if (index >= 0) showBenchmark(index);
    else if (!key) showBenchmark(tabs.findIndex(tab => tab.dataset.result === 'evdet'));
  }
  fromLink();
  window.addEventListener('hashchange', fromLink);
  // Follow links even if a visitor returns to the same fragment after trying
  // another tab on a local copy of the site.
  for (const link of document.querySelectorAll('.highlights a, #bind-results')) {
    link.addEventListener('click', () => {
      if (location.hash === link.hash) fromLink();
    });
  }
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      // Update the shareable URL without scrolling or filling browser history.
      if (location.protocol !== 'file:') history.replaceState(null, '', '#' + tab.id);
    });
  }
})();
