// The card and exposed rim share one torn edge, in hundredths of the short side.
function biteEdge(width, height) {
  const unit = Math.min(width, height) / 100;
  const edge = (x, y) => (x * unit).toFixed(2) + ' ' + (height / 2 + y * unit).toFixed(2);
  const tear = [
    `L${edge(2.2, 10.3)} ${edge(3.1, 10.7)} ${edge(4.6, 13.2)}`,
    `Q${edge(5.5, 14.2)} ${edge(5.8, 13.1)} L${edge(6.7, 9.4)}`,
    `Q${edge(9.2, 9.2)} ${edge(10.5, 6.8)} L${edge(13.9, 8.1)}`,
    `Q${edge(15.5, 8.7)} ${edge(15, 7.7)} L${edge(13.4, 4.2)}`,
    `Q${edge(16.8, 3.5)} ${edge(16.8, 1.1)} L${edge(17.8, 0.4)} ${edge(17, -0.7)}`,
    `L${edge(17, -3.3)} ${edge(16.1, -4.1)} ${edge(21.5, -10.6)}`,
    `Q${edge(22.7, -12.6)} ${edge(20.5, -11.8)} L${edge(13.2, -9)}`,
    `Q${edge(11.6, -11.1)} ${edge(9.3, -11.5)} L${edge(9.6, -15.8)}`,
    `Q${edge(9.6, -17.5)} ${edge(8.5, -16.1)} L${edge(5, -12.7)}`,
    `L${edge(2.8, -13.3)} ${edge(2, -12.7)} ${edge(0, -14)}`,
  ].join(' ');
  const lip = edge(0, 11.5);
  return {
    paper: `path("M0 0 H${width} V${height} H0 L${lip} ${tear} Z")`,
    fibers: `M${lip} ${tear}`,
  };
}

// A preview has no clocks: the pointer sets the head and jaw pose.
// The same layer becomes the bite on release, without a second entrance.
function makeRex() {
  const layer = document.createElement('div');
  layer.className = 'rex-peek';
  layer.inert = true;
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = `<div class="rex">
      <div class="jaw"></div>
      <span class="mouthful"></span>
      <div class="snout"></div>
    </div>`;
  return layer;
}

function departure(article, feed, peek) {
  const layer = feed ? peek || makeRex() : document.createElement('div');
  layer.className = 'departure ' + (feed ? 'bite' : 'keep');
  if (peek) layer.classList.add('from-drag');
  layer.inert = true;
  layer.setAttribute('aria-hidden', 'true');
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  const copy = article.cloneNode(true);
  // The outgoing card needs the current canvas pixels as well as the element.
  const painting = article.querySelector('canvas:not([hidden])');
  if (painting) copy.querySelector('canvas').getContext('2d').drawImage(painting, 0, 0);
  for (const node of copy.querySelectorAll('[id]')) node.removeAttribute('id');
  copy.className = 'outgoing';
  // Carry the last pose under the pointer straight into the toss.
  layer.style.setProperty('--start', article.style.transform || 'translateX(0px) rotate(0deg)');
  copy.style.removeProperty('transform');
  sheet.append(copy);
  layer.prepend(sheet);
  if (!feed) return layer;
  const edge = biteEdge(article.offsetWidth, article.offsetHeight);
  layer.style.setProperty('--edge', edge.paper);
  // Expose the warm core of the paper only where the teeth cut through it.
  copy.insertAdjacentHTML(
    'beforeend',
    `
    <svg class="fibers" aria-hidden="true">
      <path d="${edge.fibers}" fill="none" stroke="#c6a777" stroke-width="1.7"/>
    </svg>`,
  );
  layer.insertAdjacentHTML('beforeend', '<span class="chomp">Chomp!</span>');
  const mouth = layer.querySelector('.mouthful');
  // Three slivers stay pinched under the tooth, fanning apart on the recoil.
  for (const [index, angle] of [-46, 9, 71].entries()) {
    const slip = fragment(index);
    slip.style.setProperty('--angle', angle + 'deg');
    mouth.append(slip);
  }
  // Other fragments fly independently, with a few lighter fibers trailing them.
  // Each tuple specifies throw, height, width, spin and time after contact.
  const flight = [
    [5, -24, 6, -129, 12],
    [19, -17, 9, 156, 0],
    [28, -6, 5, -232, 31],
    [15, 2, 6, 83, 17],
    [24, 16, 7, -167, 4],
    [9, 22, 8, 195, 10],
    [-6, 20, 4, -83, 48],
    [9, -14, 3, 93, 35],
    [28, -18, 3, -110, 8],
    [33, 7, 3, 258, 52],
    [15, 14, 3, -254, 69],
  ];
  flight.forEach(([x, y, size, angle, delay], index) => {
    const piece = fragment(index);
    piece.style.cssText = `--x:${x}cqmin;--y:${y}cqmin;--size:${size}cqmin;--spin:${angle}deg;animation-delay:${305 + delay}ms;animation-duration:${500 + ((index * 41) % 154)}ms`;
    layer.append(piece);
  });
  return layer;
}

// Uneven torn paper silhouettes, with a small ochre fold on the underside.
function fragment(index) {
  const shapes = [
    ['M1 6L6 1 10 2 19 0 15 6 16 8 6 12Z', 'M6 1L10 2 19 0 8 4Z'],
    ['M1 4L8 2 10 4 19 2 16 9 12 8 7 11Z', 'M12 8L19 2 16 9Z'],
    ['M1 5L7 2 11 4 19 8 13 8 11 11 6 10Z', 'M6 10L13 8 11 11Z'],
  ];
  const [outline, fold] = shapes[index % shapes.length];
  const wrapper = document.createElement('span');
  wrapper.className = 'paper-bit';
  wrapper.innerHTML = `<svg aria-hidden="true" viewBox="0 0 20 13">
    <path d="${outline}" fill="var(--paper)" stroke="#c8ab7e" stroke-width=".36" stroke-linejoin="round"/>
    <path d="${fold}" fill="#e2cba2" stroke="none"/>
  </svg>`;
  return wrapper;
}
