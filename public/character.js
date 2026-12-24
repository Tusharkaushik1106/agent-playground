// The two characters that come with the app: Pip, a honey bun with a thoughtful face, for Claude agents, and a
// little terminal for Codex agents. To use your own, put a character.js with these same three exports in the
// .agent-playground folder in your user folder. Outfits expect a head 18 wide from (3, 5) with eyes at y 8 to 11.

export const COLOR = '#e0ad62'

/** `w` is what it wears. Keep the class names: they are what the animations move. */
export const person = ({ w, r, eye, arms, legs }) => `<g class="legs">${r(6.2, 16.6, 3.6, 3, legs, ' class="leg a"')}${r(14.2, 16.6, 3.6, 3, legs, ' class="leg b last"')}</g>
<g class="bob">${w.back || ''}<g class="arm l">${r(1.2, 11.8, 2.4, 3.4, arms)}</g><g class="arm r">${r(20.4, 11.8, 2.4, 3.4, arms)}</g>
${r(4.5, 5, 15, 1.5, 'currentColor')}${r(3, 6.5, 18, 9, 'currentColor')}${r(4.5, 15.5, 15, 1.6, 'currentColor')}${w.body ? '' : `${r(6.4, 6, 4.2, .9, '#f4d9a4')}${r(4.3, 11.8, 2.4, 1.2, '#d98a5b')}${r(17.3, 11.8, 2.4, 1.2, '#d98a5b')}`}${w.skin || ''}${w.body || w.skin || w.face ? '' : r(11, 11.6, 2, .8, eye)}
<g class="eyes"><g class="lids">${r(6.9, 8.3, 1.9, 2.1, eye)}${r(15.2, 8.3, 1.9, 2.1, eye)}${r(6.9, 8.3, .8, .8, '#fff')}${r(15.2, 8.3, .8, .8, '#fff')}</g></g>
<g class="joy" fill="${eye}"><path d="M5.2 10.600v-1.200h1v-1h1.200v1h1v1.200h-1v-1h-1.200v1zM15.700 10.600v-1.200h1v-1h1.200v1h1v1.200h-1v-1h-1.200v1z"/></g>
<g class="shut" fill="${eye}">${r(5.4, 10, 2.7, .9, eye)}${r(15.9, 10, 2.7, .9, eye)}</g>
<g class="oops" fill="none" stroke="${eye}" stroke-width="1"><path d="M5.4 8.200l2.6 2.600m0-2.600l-2.6 2.600M16 8.200l2.6 2.600m0-2.600l-2.6 2.6"/></g>
${w.face || ''}${w.neck || ''}<g class="hat">${w.hat || ''}</g></g>`

/** `id` is for shading, and different for every copy on the page. */
export const mark = id => `<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#faf9f6"/><stop offset="1" stop-color="#b9b7b0"/></linearGradient></defs><path fill="url(#${id})" d="M5.500 2.500h13a3.500 3.500 0 0 1 3.500 3.500v10a3.500 3.500 0 0 1-3.500 3.500h-4l1.500 2.500h-8l1.500-2.500h-4A3.500 3.500 0 0 1 2 16V6a3.500 3.500 0 0 1 3.500-3.500z"/><path class="glyph" d="M6.800 7.600l3 3.200-3 3.200"/><path class="glyph cursor" d="M12.700 14.400h4.600"/>`
