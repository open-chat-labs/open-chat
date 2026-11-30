// Where a character of a textarea's value is drawn, in the viewport's px: a hidden copy of the textarea, laid out as
// it is, measures it (a textarea can't say where its characters are). For a popup over what's being typed.

const COPIED = [
  'boxSizing',
  'width',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'textTransform',
  'tabSize',
  'direction',
] as const;

/** Where the character at `index` of `el`'s value starts (its left, its line's top), as `el` is scrolled now. */
export function textareaPoint(el: HTMLTextAreaElement, index: number): { left: number; top: number } {
  const style = getComputedStyle(el);
  const copy = document.createElement('div');
  for (const prop of COPIED) copy.style[prop] = style[prop];
  copy.style.position = 'absolute';
  copy.style.visibility = 'hidden';
  copy.style.top = '0';
  copy.style.left = '-9999px';
  copy.style.whiteSpace = 'pre-wrap';
  copy.style.overflowWrap = 'break-word';
  copy.style.borderStyle = 'solid';
  copy.textContent = el.value.slice(0, index);
  const mark = document.createElement('span');
  mark.textContent = el.value.slice(index) || '.';
  copy.appendChild(mark);
  document.body.appendChild(copy);
  const box = el.getBoundingClientRect();
  const point = { left: box.left + mark.offsetLeft - el.scrollLeft, top: box.top + mark.offsetTop - el.scrollTop };
  copy.remove();
  return point;
}
