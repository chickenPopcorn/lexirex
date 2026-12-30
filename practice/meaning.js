function meaning(ctx) {
  const {button, speaker, play, root, setProgress} = ctx;
  const style = document.createElement('style');
  style.textContent = `
    .paper-table:has(.meaning-board) .prompt {
      min-height:1.35em; display:grid; align-items:center;
    }
    @media(max-width:420px) {
      .paper-table:has(.meaning-board) .prompt {min-height:2.7em}
    }
    .mp-board.meaning-board {
      width:100%; grid-template-columns:minmax(0, .8fr) minmax(0,1.45fr);
      column-gap:clamp(54px,17cqw,146px);
    }
    .meaning-board .mp-entry {position:relative; display:flex; min-width:0}
    .meaning-board .mp-tile {height:auto;min-height:clamp(112px,15svh,140px)}
    .meaning-board .meaning-word .paper-face {padding:16px 22px 16px 46px}
    .meaning-board .meaning-definition .paper-face {
      padding:17px 49px 17px 26px; justify-content:flex-start; text-align:left;
      font:clamp(19px,2.9cqw,24px)/1.32 Text,Georgia,serif;
      letter-spacing:normal; text-wrap:pretty;
    }
    .meaning-board .meaning-audio {
      position:absolute; top:50%; transform:translateY(-50%); width:44px;
      color:var(--action); border-radius:10px;
    }
    .meaning-board .meaning-audio svg {width:22px}
    .meaning-word .meaning-audio {left:4px}
    .meaning-definition .meaning-audio {right:4px}
    .meaning-board .meaning-audio:hover {color:var(--active)}
    .meaning-board .mp-tile.correct .paper-face>span {text-decoration:none}
    .meaning-board .mp-tile.wrong .paper-retry {top:-6px;right:-3px;background:var(--paper);border-radius:50%}
    @media(max-height:700px) and (max-width:420px) {
      section:has(.meaning-board) #round {margin-top:5px}
      section:has(.meaning-board) .bottom {margin-top:6px}
      .mp-board.meaning-board {margin-top:12px;row-gap:15px}
    }
    @container (max-width:630px) {
      .mp-board.meaning-board {column-gap:clamp(45px,14cqw,86px);grid-template-columns:minmax(0, .78fr) minmax(0,1.36fr)}
      .meaning-board .mp-tile {min-height:112px}
      .meaning-board .meaning-word .paper-face {padding:13px 9px 44px 4px;font-size:clamp(23px,6.3cqw,31px)}
      .meaning-board .meaning-definition .paper-face {
        padding:12px 8px 44px 15px;justify-content:center;text-align:center;
        font-size:clamp(17px,4.6cqw,20px);line-height:1.23;text-wrap:balance;
      }
      .meaning-board .mp-entry .meaning-audio {
        inset:auto 0 0;transform:none;min-height:44px;margin:auto;
      }
    }
  `;
  matchingBoard(ctx,{
    left:'word',
    right:'meaning',
    boardClass:'meaning-board',
    instruction:'Tap or drag each word to its meaning.',
    onProgress:setProgress,
    makeFace(node,card,side) {
      const word = side === 'word';
      const entry = document.createElement('div');
      entry.className = 'mp-entry ' + (word ? 'meaning-word' : 'meaning-definition');
      const text = word ? card.word : card.meaning;
      paperCard(node,{word:text},'word');
      // Keep playback outside the match button for independent tap and keyboard use.
      const hear = button('', 'meaning-audio', ()=>play(word ? card.voice : card.meaningVoice, hear));
      hear.innerHTML = speaker;
      hear.setAttribute('aria-label','Hear '+text);
      entry.append(node);
      if (word || card.meaningVoice) entry.append(hear);
      return entry;
    }
  });
  root.append(style);
}
