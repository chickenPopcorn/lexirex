// Each row corresponds to one row of the 3 × 3 watercolor sheet.
const oddGroups = [
  ['apple', 'pear', 'strawberry'],
  ['mitten', 'hat', 'scarf'],
  ['tulip', 'daisy', 'sunflower']
];
const oddQuestions = [
  ['scarf', 'You wear a scarf. The other three are fruits.', 'Which one would you wear?'],
  ['tulip', 'A tulip is a flower. The other three keep you warm.', 'Which one grows in a garden?'],
  ['pear', 'A pear is a fruit. The other three are flowers.', 'Which one grows on a fruit tree?']
];
// Include both the correct answer and the other choices when filtering known words.
odd.roundWords = oddQuestions.map(([target], index) => [...oddGroups[index], target]);

function odd(ctx) {
  const { root, illustrations, round, button, shuffle, answer, speaker, play, sounds } = ctx;
  const [target, explanation, hint] = oddQuestions[round];
  const cells = oddGroups.flat();
  let solved = false;

  const activity = document.createElement('div');
  activity.className = 'odd-game paper-table';
  const prompt = document.createElement('p');
  prompt.className = 'prompt';
  prompt.textContent = 'Three go together. Tap the one that’s different.';
  const options = document.createElement('div');
  options.className = 'choices paper-deck odd-options';
  for (const word of shuffle([...oddGroups[round], target])) {
    const choice = button('', 'choice odd-card', () => {
      if (solved) return;
      for (const other of options.children) other.classList.remove('wrong');
      if (word !== target) {
        retryPaperCard(choice);
        answer(false, hint);
        return;
      }
      solved = true;
      for (const option of options.children) {
        option.setAttribute('aria-disabled', 'true');
      }
      choice.classList.add('correct');
      answer(true, explanation);
    });
    const picture = document.createElement('span');
    picture.className = 'odd-picture';
    picture.setAttribute('aria-hidden', 'true');
    const cell = cells.indexOf(word);
    picture.style.backgroundImage = 'url("' + illustrations + '")';
    picture.style.backgroundPosition = (cell % 3) * 50 + '% ' + Math.floor(cell / 3) * 50 + '%';
    options.append(paperCard(choice, {word, picture}));
  }
  const hear = button('Listen', 'listen-btn odd-hear', () => play(sounds.odd, hear));
  hear.setAttribute('aria-label', 'Listen to the question');
  hear.insertAdjacentHTML('afterbegin',speaker);
  activity.append(prompt, hear, options);
  root.append(activity);
}
