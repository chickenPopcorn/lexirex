// Dots are decorative. Copying, speech and the accessible name use the intact word.
function printHeadword(button, word, printed, phrase) {
  // Context is ordinary heading text. Only the target plays the word recording.
  const heading = button.parentElement;
  heading.querySelectorAll(':scope > .word-context').forEach(el => el.remove());
  const parts = typeof phrase === 'string' ? phrase.split(' ') : [];
  const target = word.split(' ');
  const matches = parts.flatMap((_, i) =>
    target.every((part, j) => parts[i+j] === part) ? [i] : []);
  if (matches.length === 1 && parts.length > target.length && parts.length <= 8 &&
      phrase.length <= 44 && parts.every(p => /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(p))) {
    const start = matches[0], end = start + target.length;
    const context = text => {
      const span = document.createElement('span');
      span.className = 'word-context';
      span.textContent = text;
      return span;
    };
    if (start) button.before(context(parts.slice(0,start).join(' ') + ' '));
    if (end < parts.length) button.after(context(' ' + parts.slice(end).join(' ')));
  }
  button.setAttribute('aria-label', word);
  button.textContent = word;
  if (typeof printed !== 'string' || !printed.includes('·') ||
      printed.replaceAll('·', '') !== word || /(?<![a-z])·|·(?![a-z])/i.test(printed)) return;
  const line = document.createElement('span');
  line.className = 'printed-headword';
  line.setAttribute('aria-hidden', 'true');
  for (const part of printed.split('·')) {
    if (line.childNodes.length) {
      const dot = document.createElement('span');
      dot.className = 'division-dot';
      line.append(dot);
    }
    line.append(part);
  }
  button.replaceChildren(line);
}
