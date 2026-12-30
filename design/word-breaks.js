// Dots are decorative. Copying, speech and the accessible name use the intact word.
function printHeadword(button, word, printed) {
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
