function listen(ctx) {
  const { root, deck, round, play, answer, shuffle, button, speaker } = ctx;
  const target = deck[(round + 1) % deck.length];
  let solved = false;
  const activity = document.createElement('div');
  activity.className = 'lf-activity paper-table';
  const prompt = document.createElement('p');
  prompt.className = 'prompt';
  prompt.textContent = 'Which word did you hear?';
  const replay = () => play(target.voice, hear);
  const hear = button('Listen again', 'listen-btn lf-replay', replay);
  hear.insertAdjacentHTML('afterbegin', speaker);
  const options = document.createElement('div');
  options.className = 'choices paper-deck';

  if (deck.length === 2) options.classList.add('two-choices');
  for (const item of shuffle(deck)) {
    const choice = button('', 'choice lf-card', () => {
      if (solved) return;
      for (const other of options.children) other.classList.remove('wrong');
      if (item !== target) {
        retryPaperCard(choice);
        answer(false, 'Listen again and try another picture.');
        replay();
        return;
      }
      solved = true;
      choice.classList.add('correct');
      for (const other of options.children) other.setAttribute('aria-disabled', 'true');
      answer(true, 'You found ' + target.word + '!');
    });
    options.append(paperCard(choice, item));
  }
  activity.append(prompt, hear, options);
  root.append(activity);
  replay();
}
