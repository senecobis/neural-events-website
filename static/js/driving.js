'use strict';
(() => {
  const { byId, number, slider, segment, player, clamp } = window.NeuralEvents;
  const clips = window.drivingClips;
  const canvas = byId('road');
  const ctx = canvas.getContext('2d');
  const time = byId('drive-time');
  const threshold = byId('confidence');
  const choices = [...document.querySelectorAll('input[name=policy]')];
  const counts = choices.map(choice => choice.parentElement.querySelector('b'));
  const classNames = ['Car', 'Pedestrian'];
  const colors = ['#54ffcf', '#ffdf71'];
  let clip, frame, policy = 0;
  const images = new Map();

  function paint(boxes) {
    const image = images.get(clip.atlas);
    if (!image || !image.naturalWidth) return;
    const scale = canvas.width / 304;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, frame % 10 * 304, Math.floor(frame / 10) * 240, 304, 240, 0, 0, 304, 240);
    ctx.font = '600 8px Geist, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1.15;
    for (const [x, y, w, h, cls, score] of boxes) {
      const label = classNames[cls] + ' ' + (score * 100).toFixed(1) + '%';
      ctx.strokeStyle = colors[cls];
      ctx.strokeRect(x, y, w, h);
      const width = ctx.measureText(label).width + 8;
      const left = clamp(x - .58, 0, 304 - width);
      const top = Math.max(y - 13, 0);
      ctx.fillStyle = colors[cls];
      ctx.fillRect(left, top, width, 13);
      ctx.fillStyle = '#0d1025';
      ctx.fillText(label, left + 4, top + 6.5);
    }
    canvas.setAttribute('aria-busy', 'false');
  }

  function showFrame(index) {
    frame = index;
    const t = (index * .05).toFixed(2) + ' s';
    slider(time, index, t);
    byId('drive-elapsed').value = t;
    const current = clip.frames[index];
    const cutoff = Number(threshold.value);
    slider(threshold, cutoff, cutoff + '%');
    byId('cutoff').value = cutoff + '%';
    const [count, boxes] = current.modes[policy];
    const shown = boxes.filter(box => box[5] >= cutoff / 100);
    counts.forEach((el, i) => { el.textContent = number(current.modes[i][0]); });
    const stats = number(count) + ' codes from ' + number(current.raw) + ' raw events over 500 ms.';
    byId('drive-stats').textContent = stats;
    const summary = classNames.map((label, i) => {
      const n = shown.filter(box => box[4] === i).length;
      return n + ' ' + label.toLowerCase() + (n === 1 ? '' : 's');
    });
    byId('predictions').replaceChildren(...summary.map((label, i) => {
      const item = document.createElement('span');
      item.textContent = label;
      return item;
    }));
    canvas.setAttribute('aria-label', clip.label + ' at ' + t + '. Predictions include ' + summary.join(' and ') + '.');
    paint(shown);
  }

  const pause = player(byId('drive-play'), time, 'driving sequence', 3950, showFrame);
  function selectClip(button) {
    pause();
    segment(byId('drive-clip'), button);
    clip = clips[Number(button.dataset.clip)];
    const file = clip.atlas;
    byId('drive-error').hidden = true;
    canvas.setAttribute('aria-busy', 'true');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!images.has(file)) {
      const image = new Image();
      image.fetchPriority = 'low';
      images.set(file, image);
      image.onload = () => { if (clip.atlas === file) showFrame(frame); };
      image.onerror = () => {
        images.delete(file);
        if (clip.atlas === file) {
          canvas.setAttribute('aria-busy', 'false');
          byId('drive-error').hidden = false;
        }
      };
      image.src = 'static/data/' + file;
    }
    showFrame(0);
  }
  const buttons = byId('drive-clip').querySelectorAll('button');
  buttons.forEach(button => button.addEventListener('click', () => selectClip(button)));
  choices.forEach(choice => choice.addEventListener('change', () => {
    policy = Number(choice.value);
    showFrame(frame);
  }));
  threshold.addEventListener('input', () => showFrame(frame));
  selectClip(buttons[0]);
  document.fonts.ready.then(() => showFrame(frame));
})();
