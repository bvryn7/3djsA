const BLUE_FROM = [90, 168, 255];
const BLUE_TO = [109, 91, 255];

const mixRgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;

function charSpan(ch, index, color) {
  const span = document.createElement('span');
  span.className = 'ch';
  span.textContent = ch === ' ' ? ' ' : ch;
  span.style.setProperty('--i', String(index));
  if (color) span.style.color = color;
  span.setAttribute('aria-hidden', 'true');
  return span;
}

/**
 * Splits the headline into per-character spans so it can reveal left to right.
 * Words in `.b` spans get the blue-to-violet gradient spread across their characters.
 */
export function createTagline(el) {
  const heading = el.querySelector('h1');
  const segments = Array.from(heading.children).map((node) => ({
    text: node.textContent,
    blue: node.classList.contains('b'),
  }));
  const fullText = segments.map((s) => s.text).join(' ');
  const blueLength = segments.filter((s) => s.blue).reduce((n, s) => n + s.text.length, 0);

  const pieces = segments.flatMap((s, si) => [
    ...Array.from(s.text).map((ch) => ({ ch, blue: s.blue })),
    ...(si < segments.length - 1 ? [{ ch: ' ', blue: false }] : []),
  ]);
  const spans = pieces.reduce(
    ({ list, blueIndex }, piece, i) => {
      const color = piece.blue ? mixRgb(BLUE_FROM, BLUE_TO, blueIndex / Math.max(1, blueLength - 1)) : null;
      return { list: [...list, charSpan(piece.ch, i, color)], blueIndex: blueIndex + (piece.blue ? 1 : 0) };
    },
    { list: [], blueIndex: 0 }
  ).list;

  heading.replaceChildren(...spans);
  heading.setAttribute('aria-label', fullText);
  el.style.setProperty('--n', String(spans.length));

  return {
    show: () => el.classList.add('show'),
    hide: () => el.classList.remove('show'),
  };
}
