import { arrow } from './widgets.js';
export const $ = (id) => document.getElementById(id);
export function node(tag, cls = '', text = '') {
  const out = document.createElement(tag);
  out.className = cls;
  out.textContent = text;
  return out;
}
export function button(label, cls, handler) {
  const out = node('button', cls, label);
  out.type = 'button';
  out.onclick = handler;
  return out;
}
export function link(label, route, cls = 'text-link') {
  const out = node('a', cls, label);
  out.href = '#' + route;
  if (cls.includes('back')) out.insertAdjacentHTML('afterbegin', arrow);
  if (cls.includes('forward')) out.insertAdjacentHTML('beforeend', arrow);
  return out;
}
export function picture(src, cls = 'portrait', alt = '') {
  const image = node('img', cls);
  image.alt = alt;
  image.src = src;
  image.draggable = false;
  return image;
}
export function heading(title) {
  const h = node('h1', '', title);
  h.tabIndex = -1;
  document.title = title === 'Talesaurus' ? title : title + ' · Talesaurus';
  return h;
}
export function bar(label, route, right) {
  const b = node('div', 'navbar');
  b.append(link(label, route, 'back'), right);
  return b;
}
export function shuffle(input) {
  const list = [...input];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const player = new Audio();
let sequence = 0,
  timer,
  lit = [];
export function stop() {
  sequence++;
  clearTimeout(timer);
  player.onended = null;
  player.pause();
  player.removeAttribute('src');
  player.load();
  lit.forEach((btn) => btn.classList.remove('playing'));
  lit = [];
  $('soundStatus').replaceChildren();
}
export function play(src, control, follow) {
  stop();
  const ticket = sequence;
  player.src = src;
  player.onended = () => {
    if (ticket !== sequence) return;
    lit.forEach((btn) => btn.classList.remove('playing'));
    if (follow) timer = setTimeout(() => play(...follow), 250);
  };
  player
    .play()
    .then(() => {
      if (ticket === sequence && !player.ended && control) {
        lit = [control];
        control.classList.add('playing');
      }
    })
    .catch((error) => {
      if (ticket !== sequence || error.name === 'AbortError') return;
      const message = error.name === 'NotAllowedError' ? 'Tap to hear the sound.' : 'Sound unavailable.';
      $('soundStatus').replaceChildren(
        message,
        button('Play', 'text-link', () => play(src, control, follow)),
      );
    });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') stop();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
window.addEventListener('pagehide', stop);
