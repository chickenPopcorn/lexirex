const relationQuestions = [
  {target:'big', similar:true, choices:['large','tiny','cold'], why:'A big elephant is a large elephant.'},
  {target:'hot', similar:false, choices:['cold','warm','tall'], why:'Hot and cold are opposites.'},
  {target:'quick', similar:true, choices:['fast','slow','soft'], why:'A quick rabbit is a fast rabbit.'},
  {target:'happy', similar:false, choices:['sad','glad','long'], why:'Happy and sad are opposite feelings.'}
];
relations.roundWords = relationQuestions.map(({target, choices}) => [target, ...choices]);

function relations(ctx) {
  const {root, round, sounds, play, answer, shuffle, button, speaker} = ctx;
  // Each sheet has three columns. Use distinct examples for related words.
  const sheets = {
    things:['big','large','tiny','cold','hot','warm','tall','long','soft'],
    animals:['quick','fast','slow','happy','sad','glad']
  };
  function pictureFor(word) {
    const sheet = sheets.animals.includes(word) ? 'animals' : 'things';
    const cell = sheets[sheet].indexOf(word);
    const rows = sheets[sheet].length / 3;
    const illustration = document.createElement('span');
    illustration.className = 'rel-art';
    illustration.setAttribute('aria-hidden','true');
    illustration.style.backgroundImage = 'url("' + ctx.relationArt[sheet] + '")';
    illustration.style.backgroundSize = '300% ' + rows * 100 + '%';
    // The cheetah's paw reaches just past the grid line. Keep the whole paw
    // with the cheetah and the neighboring snail clear of that edge.
    const x = word === 'fast' ? 50.35 : (cell % 3) * 50;
    illustration.style.backgroundPosition = x + '% ' + Math.floor(cell / 3) * 100 / (rows-1) + '%';
    if (word === 'slow') illustration.style.clipPath = 'inset(0 0 0 3%)';
    return illustration;
  }
  const {target, similar, choices, why} = relationQuestions[round];
  const correct = choices[0];
  const game = document.createElement('div');
  game.className = 'rel-game paper-table';
  const prompt = document.createElement('p');
  prompt.className = 'prompt';
  const questionText = document.createElement('span');
  questionText.textContent = similar ? 'Which word means the same as…' : 'Which word means the opposite of…';

  const question = button('', 'rel-hear', () => play(sounds[similar ? 'similar' : 'opposite'], question));
  question.setAttribute('aria-label','Hear the question');
  question.innerHTML = speaker;
  prompt.append(questionText, question);
  function listenTo(word, isTarget = false) {
    const control = button(isTarget ? word : '', isTarget ? 'rel-target' : 'rel-hear', () => play(sounds[word], control));
    control.setAttribute('aria-label', 'Hear ' + word);
    control.insertAdjacentHTML('beforeend', speaker);
    return control;
  }
  const options = document.createElement('div');
  options.className = 'choices rel-options paper-deck';
  let solved = false;
  for (const word of shuffle(choices)) {
    const pair = document.createElement('div');
    pair.className = 'rel-pair';
    const choice = button('', 'choice rel-choice', () => {
      if (solved) return;
      for (const option of options.querySelectorAll('.rel-choice')) {
        option.classList.remove('wrong');
      }
      if (word !== correct) {
        retryPaperCard(choice);
        answer(false, similar ? 'Try another word with the same meaning.' : 'Try looking for the opposite.');
        return;
      }
      solved = true;
      choice.classList.add('correct');
      for (const option of options.querySelectorAll('.rel-choice')) {
        option.setAttribute('aria-disabled', 'true');
      }
      answer(true, why);
    });
    pair.append(paperCard(choice, {word, picture:pictureFor(word)}));
    if (sounds[word]) pair.append(listenTo(word));
    options.append(pair);
  }
  const example = document.createElement('div');
  example.className = 'rel-example';
  const hearTarget = listenTo(target, true);
  example.append(pictureFor(target), hearTarget);
  game.append(prompt, example, options);
  root.append(game);
  play(sounds[target], hearTarget);
}
