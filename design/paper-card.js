// Attach to a native button within .paper-table > .paper-deck.
// Keep the interactive target stationary and animate its paper face only.
function paperCard(choice, item, face = 'both') {
  choice.classList.add('paper-card');
  const check = `<svg class="paper-check" aria-hidden="true" viewBox="0 0 56 56">
    <path fill="var(--seal)" stroke="none" d="M26 2Q40 1 49 12T52 40Q45 54 28 54Q12 54 5 40Q-2 26 8 12Q14 3 26 2"/>
    <path opacity=".5" fill="none" stroke="var(--paper)" stroke-width="1" d="M28 5C56 4 60 50 28 51C-1 50-4 7 28 5Z"/>
    <path class="paper-tick" pathLength="1" d="M15 29Q20 32 24 38Q31 26 41 18" stroke="var(--paper)" stroke-width="4"/>
  </svg>`;
  const retry = `<svg class="paper-retry" aria-hidden="true" viewBox="0 0 32 32">
    <path d="M7 13C9 5 21 3 25 12S21 29 13 26Q7 24 6 20M5 6l1 8 8-2" stroke-width="2.2"/>
  </svg>`;

  choice.setAttribute('aria-label', face === 'picture' ? item.alt : item.word);
  const paper = document.createElement('span');
  paper.className = 'paper-face';
  if (item.picture && face !== 'word') {
    // A sprite can supply an individual painting without duplicating the sheet.
    item.picture.classList.add('paper-picture');
    paper.append(item.picture);
  } else if (face !== 'word') {
    const image = document.createElement('img');
    image.className = 'paper-picture';
    image.src = item.src;
    image.alt = face === 'picture' ? item.alt : '';
    image.draggable = false;
    paper.append(image);
  }
  if (face !== 'picture') {
    const label = document.createElement('span');
    if(!item.word.includes(' ')){
      label.className='printed-word';
      label.style.setProperty('--length',item.word.length);
    }
    label.textContent = item.word;
    paper.append(label);
  }
  paper.insertAdjacentHTML('beforeend', (check + retry).replace(/>\s+</g, '><'));
  choice.append(paper);
  return choice;
}

function retryPaperCard(choice) {
  choice.classList.add('wrong');
  // A second miss on the same card should restart its wobble.
  for (const motion of choice.getAnimations({subtree:true})) {
    if (motion.animationName === 'paper-try') motion.currentTime = 0;
  }
}
