/** While words are still arriving, close what is only half written so its marks never flash on screen. */
export function tidy(text) {
  const at = text.lastIndexOf('\n\n') + 1, head = text.slice(0, at)
  let tail = text.slice(at)
  if ((text.match(/^\s*(```|~~~)/gm) || []).length % 2) return text // inside a block of code
  tail = tail.replace(/!?\[([^\]\n]*)(\]\([^)\n]*)?$/, '$1').replace(/(\*{1,2}|`)$/, '')
  const odd = mark => (tail.split(mark).length - 1) % 2
  if (odd('`')) tail = tail.trimEnd() + '`'
  if (odd('**')) tail = tail.trimEnd() + '**' // a space before the closing marks would leave them showing
  return head + tail
}
