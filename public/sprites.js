// What the characters wear, and what they act out.
// Everything is drawn on the character's own pixel grid. An outfit is picked at random for each new
// agent; an act is picked at random from those that suit what the agent is doing.

import { COLOR, person, mark } from './character.js'

const r = (x, y, w, h, c, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"${extra}/>`
const line = (d, c, w = .6, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`
const RED = '#d9473f', CREAM = '#f3efe6', WHITE = '#faf9f6', GOLD = '#e5a01a', PINK = '#f2a7c3', PLUM = '#a883d8', TEAL = '#799c92'
const INK = '#383b39', DARK = '#565a57', STEEL = '#9aa09d', WOOD = '#8a6a4a', SKY = '#8fb7c7', CLAY = '#d97757'

// ── Wardrobe ─────────────────────────────────────────────────────────────
// back: behind the body. skin: on the body, under the eyes. face, neck, hat: on top, in that order.
// body, limbs, eye: colours. The head is 18 wide from (3, 5); the eyes sit at y 8 to 11.

const kerchief = c => `${r(4, 14.1, 16, 1.6, c)}${r(9, 15.6, 6, 1.4, c)}${r(10.6, 17, 2.8, 1.1, c)}`
const bulbs = (y, from) => [0, 1, 2, 3, 4, 5].map(i => r(3.6 + i * 3.1, y, 1.5, 1.9, [RED, GOLD, TEAL, PINK, WHITE, PLUM][(i + from) % 6], ` class="bulb" style="animation-delay:${-i * .35}s"`)).join('')
const wing = (x, c, side) => `<g class="flap ${side}">${r(x, 7.6, 5, 2.4, c)}${r(x + (side === 'l' ? -1.4 : 1.4), 9.4, 5, 2.4, c)}</g>`

export const LOOKS = {
  // Winter
  reindeer: { name: 'Reindeer', kind: 'Winter', body: '#a9744a', hat: `<g class="tip">${r(5.4, -1.8, 1.3, 7, '#6b4a33')}${r(3.4, -.6, 2, 1.3, '#6b4a33')}${r(6.7, -2.4, 1.8, 1.3, '#6b4a33')}</g><g class="tip">${r(17.3, -1.8, 1.3, 7, '#6b4a33')}${r(18.6, -.6, 2, 1.3, '#6b4a33')}${r(15.5, -2.4, 1.8, 1.3, '#6b4a33')}</g>`, face: r(10.7, 10.8, 2.6, 2.1, RED, ' class="bulb"') },
  elf: { name: 'Elf', kind: 'Winter', back: `${r(.4, 7.4, 2.8, 1.8, 'currentColor')}${r(20.8, 7.4, 2.8, 1.8, 'currentColor')}`, hat: `${r(3.2, 2.6, 17.6, 3, '#4f7d68')}${r(5.8, 0, 12.4, 2.7, '#4f7d68')}<g class="tip">${r(10.5, -2.6, 8.6, 2.7, '#5f9079')}${r(18.6, -2.2, 2.2, 2.2, GOLD)}</g>${r(3.2, 4.6, 17.6, 1.1, RED)}`, neck: [3.4, 7, 10.6, 14.2, 17.8].map(x => r(x, 14, 2.6, 2.2, RED)).join('') + r(3, 13.6, 18, 1, '#4f7d68') },
  snowman: { name: 'Snowman', kind: 'Winter', body: '#f4f5f2', arms: '#6b4a33', hat: `${r(4.6, 3.4, 14.8, 1.7, INK)}${r(7, -2.4, 10, 6, INK)}${r(7, 1.6, 10, 1.4, RED)}`, face: `${r(11, 11, 5.4, 1.4, '#e0832f')}${r(7.4, 13, 1, 1, INK)}${r(9.4, 13.6, 1, 1, INK)}${r(13.6, 13.6, 1, 1, INK)}`, neck: `${r(2.4, 14.9, 19.2, 2, TEAL)}<g class="tail">${r(4.4, 14.9, 3, 4.6, '#5f8378')}</g>` },
  gingerbread: { name: 'Gingerbread', kind: 'Winter', body: '#b8743f', skin: `${line('M3.6 6.3l1.5-.9 1.5.9 1.5-.9 1.5.9 1.5-.9 1.5.9 1.5-.9 1.5.9 1.5-.9 1.5.9 1.5-.9', WHITE, .7)}${r(3, 15.6, 18, .8, WHITE)}${r(11.2, 12.6, 1.6, 1.4, RED)}${r(4, 11.4, 2, 1.1, '#e79aa9')}${r(18, 11.4, 2, 1.1, '#e79aa9')}` },
  lights: { name: 'String lights', kind: 'Winter', skin: `${line('M3 6.2q4.5 1.4 9 0t9 0M3 13.6q4.5 1.4 9 0t9 0', DARK, .5)}${bulbs(5.2, 0)}${bulbs(13.4, 3)}` },
  parka: { name: 'Fur-lined parka', kind: 'Winter', hat: `${r(1.4, 2.4, 21.2, 3.2, '#7a4b3a')}${r(1, 4.4, 22, 2.2, '#e0cba8')}${r(1, 6.4, 2.6, 8.4, '#e0cba8')}${r(20.4, 6.4, 2.6, 8.4, '#e0cba8')}`, neck: `${r(2.4, 14, 19.2, 3.1, '#7a4b3a')}${r(11.5, 14, 1, 3.1, '#e0cba8')}` },
  skier: { name: 'Skier', kind: 'Winter', hat: `${r(2.6, 3.4, 18.8, 3.6, INK)}${r(4, 4.1, 16, 2.2, GOLD)}${r(5, 4.5, 3.6, .8, '#fbe3a8')}${r(5, .8, 14, 2.8, '#c9cecb')}`, neck: r(2.4, 14.2, 19.2, 2.9, RED), back: `${line('M-2 8.5V21', STEEL, .7)}${line('M26 8.5V21', STEEL, .7)}` },
  penguin: { name: 'Penguin', kind: 'Winter', body: '#3d413f', legs: GOLD, skin: `${r(5.4, 7, 13.2, 10, CREAM)}${r(10.9, 6, 2.2, 1.4, '#3d413f')}`, face: r(10.5, 11.2, 3, 1.5, GOLD) },
  present: { name: 'Wrapped present', kind: 'Winter', body: '#b5423c', skin: `${r(10.7, 5, 2.6, 12, '#f0d9a6')}${r(3, 12.4, 18, 1.8, '#f0d9a6')}`, hat: `<g class="tip">${r(7, 1.8, 4, 3.2, '#f0d9a6')}${r(8.2, 2.8, 1.6, 1.2, '#b5423c')}${r(13, 1.8, 4, 3.2, '#f0d9a6')}${r(14.2, 2.8, 1.6, 1.2, '#b5423c')}${r(10.8, 2.8, 2.4, 2.4, '#e5c886')}</g>` },
  polarbear: { name: 'Polar bear', kind: 'Winter', body: '#eef0ee', hat: `${r(3.4, 2.2, 4.4, 3.4, '#eef0ee')}${r(4.6, 3.2, 2, 1.8, '#c9d3d6')}${r(16.2, 2.2, 4.4, 3.4, '#eef0ee')}${r(17.4, 3.2, 2, 1.8, '#c9d3d6')}`, face: `${r(8.8, 10.6, 6.4, 3.8, WHITE)}${r(10.8, 10.6, 2.4, 1.5, INK)}`, neck: `${r(2.4, 14.6, 19.2, 1.9, RED)}<g class="tail">${r(16.4, 14.6, 2.8, 4.4, '#b5342d')}</g>` },
  yeti: { name: 'Yeti', kind: 'Winter', body: '#cfe0e6', limbs: '#b4cdd6', hat: `${r(3.6, 2.8, 3, 2.8, '#cfe0e6')}${r(7.4, 1.4, 3.4, 4, '#cfe0e6')}${r(11.6, 2.2, 3.2, 3.2, '#cfe0e6')}${r(15.8, 1.6, 3.6, 3.8, '#cfe0e6')}${r(1.6, 1.4, 1.8, 4, CREAM)}${r(20.6, 1.4, 1.8, 4, CREAM)}`, skin: r(4.6, 7, 14.8, 5.6, '#8fb1bf'), face: `${r(8.6, 13.2, 6.8, 1.3, INK)}${r(9.4, 13.2, 1.1, 1.1, WHITE)}${r(13.5, 13.2, 1.1, 1.1, WHITE)}` },
  boarder: { name: 'Snowboarder', kind: 'Winter', hat: `${r(4, 1.6, 16, 3.2, PLUM)}${r(3.4, 3.8, 17.2, 1.4, '#7d5a8c')}<g class="tip">${r(10.6, -.8, 2.8, 2.6, WHITE)}</g>${r(3, 5.4, 18, 2, INK)}${r(4.4, 5.7, 15.2, 1.3, SKY)}${r(5.4, 5.9, 3.4, .5, WHITE)}`, neck: `${r(2.4, 14, 19.2, 3.1, '#5f8378')}${r(11.5, 14, 1, 3.1, CREAM)}` },
  frost: { name: 'Ice crown', kind: 'Winter', hat: `${r(4, 3, 16, 2.4, '#bfe0ea')}${r(4.6, .4, 2, 2.8, '#dff1f6')}${r(8, -1.4, 2, 4.6, '#bfe0ea')}${r(11, -3, 2, 6.2, '#dff1f6')}${r(14, -1.4, 2, 4.6, '#bfe0ea')}${r(17.4, .4, 2, 2.8, '#dff1f6')}${r(11.2, 3.4, 1.6, 1.4, WHITE, ' class="bulb"')}`, neck: `${r(2.4, 14.2, 19.2, 2.7, '#e7f1f3')}${[4.4, 9, 13.8, 18.4].map(x => r(x, 15, 1.1, 1.1, SKY)).join('')}` },
  // Everyday
  painter: { name: 'Beret and moustache', kind: 'Everyday', hat: `${r(3.6, 2.6, 17.4, 2.8, '#7d2f3a')}${r(5.6, 1, 12.4, 1.8, '#7d2f3a')}${r(11, -.4, 1.5, 1.6, '#5e222b')}`, face: `${r(8.2, 12.2, 3.2, 1.2, '#3a2a22')}${r(12.6, 12.2, 3.2, 1.2, '#3a2a22')}${r(7.2, 11.4, 1.3, 1.2, '#3a2a22')}${r(15.5, 11.4, 1.3, 1.2, '#3a2a22')}` },
  ballcap: { name: 'Baseball cap', kind: 'Everyday', hat: `${r(4, 1.6, 16, 3.8, '#a5483f')}${r(6, .4, 12, 1.4, '#a5483f')}${r(16, 4.2, 9, 1.5, '#7f342d')}${r(9.6, 2, 4, 2.6, CREAM)}${r(11, 2.7, 1.3, 1.2, '#a5483f')}` },
  scholar: { name: 'Round glasses and bow tie', kind: 'Everyday', face: `${line('M4.4 7.2h4.8v4.6H4.4zM14.8 7.2h4.8v4.6h-4.8zM9.2 9h5.6', INK, .8)}`, neck: `${r(8.2, 13.9, 3, 2.6, '#7d2f3a')}${r(12.8, 13.9, 3, 2.6, '#7d2f3a')}${r(11, 14.5, 2, 1.5, '#a5483f')}` },
  raincoat: { name: 'Yellow raincoat', kind: 'Everyday', hat: `${r(2, 2.4, 20, 3.2, '#e3b02c')}${r(4, 1.2, 16, 1.4, '#e3b02c')}${r(2, 5.4, 1.9, 9, '#c9971d')}${r(20.1, 5.4, 1.9, 9, '#c9971d')}`, neck: `${r(2, 13.9, 20, 3.2, '#e3b02c')}${r(11.4, 14.4, 1.2, 1, INK)}${r(11.4, 15.9, 1.2, 1, INK)}` },
  propeller: { name: 'Propeller cap', kind: 'Everyday', hat: `${r(5, 1.6, 4.7, 3.4, RED)}${r(9.7, 1.6, 4.6, 3.4, GOLD)}${r(14.3, 1.6, 4.7, 3.4, TEAL)}${r(3.4, 4.6, 17.2, 1.2, CREAM)}${r(11.5, -.8, 1, 2.4, DARK)}<g class="whirl">${r(6.6, -1.8, 10.8, 1.2, STEEL)}</g>` },
  sweatband: { name: 'Sweatband', kind: 'Everyday', hat: `${r(2.6, 5.4, 18.8, 2, WHITE)}${r(2.6, 6.1, 18.8, .6, RED)}`, neck: `${r(-.2, 12.2, 3.4, 1.4, WHITE)}${r(20.8, 12.2, 3.4, 1.4, WHITE)}` },
  graduate: { name: 'Graduation cap', kind: 'Everyday', hat: `${r(6, 3.2, 12, 2.4, DARK)}${r(2.6, 1.8, 18.8, 1.7, INK)}<g class="tail">${r(19.4, 2.6, .9, 4.4, GOLD)}${r(18.9, 6.6, 1.9, 1.5, GOLD)}</g>` },
  beach: { name: 'Straw hat', kind: 'Everyday', hat: `${r(-.4, 3.8, 24.8, 1.6, '#d9b36a')}${r(5.4, 0, 13.2, 3.9, '#e6c783')}${r(5.4, 2.3, 13.2, 1.5, RED)}` },
  gentleman: { name: 'Top hat and monocle', kind: 'Everyday', hat: `${r(3.6, 3.6, 16.8, 1.6, INK)}${r(6.4, -3.4, 11.2, 7.2, INK)}${r(6.4, 1.8, 11.2, 1.4, PLUM)}`, face: `${line('M14.6 7h5v5h-5zM19.4 12v3', GOLD, .7)}` },
  plain: { name: 'Nothing', kind: 'Everyday' },
  // Jobs
  chef: { name: 'Chef', kind: 'Jobs', hat: `${r(4.6, 2.4, 14.8, 3.2, CREAM)}${r(3.2, -1.8, 17.6, 4.4, WHITE)}${r(5, -3.2, 5.4, 1.6, WHITE)}${r(13, -3.2, 5.6, 1.6, WHITE)}${r(8.4, -.8, .8, 3, '#dcd8cd')}${r(14.6, -.8, .8, 3, '#dcd8cd')}`, neck: kerchief(RED) },
  builder: { name: 'Hard hat', kind: 'Jobs', hat: `${r(4, 1.2, 16, 3.8, '#e3b02c')}${r(1.8, 4.4, 20.4, 1.5, '#c9971d')}${r(10.6, 0, 2.8, 4.6, '#f3d06a')}`, neck: `${r(5, 12.6, 1.8, 4.5, '#e0832f')}${r(17.2, 12.6, 1.8, 4.5, '#e0832f')}${r(3, 14.6, 18, 1.2, '#f3e08a')}` },
  detective: { name: 'Detective', kind: 'Jobs', hat: `${r(4.6, 1, 14.8, 4, '#8b6b48')}${r(1.2, 4.2, 21.6, 1.6, '#74583a')}${r(10.2, -.4, 3.6, 1.5, '#74583a')}${[6.4, 10.2, 14, 17.4].map(x => r(x, 1, .7, 4, '#a58460')).join('')}`, neck: `${r(2.4, 14, 8, 3.1, '#8b6b48')}${r(13.6, 14, 8, 3.1, '#8b6b48')}` },
  astronaut: { name: 'Astronaut', kind: 'Jobs', back: r(.8, 2, 22.4, 13.4, '#c9cecb'), face: `${r(3, 5, 18, 9.2, 'rgb(143 183 199 / .16)')}${r(4.6, 6, 1.1, 3.2, 'rgb(250 249 246 / .55)')}`, neck: `${r(1.4, 14, 21.2, 3.1, '#e6e9e6')}${r(5, 15, 3.4, 1.3, RED)}${r(15.4, 14.8, 1.3, 1.3, GOLD)}${r(17.4, 14.8, 1.3, 1.3, TEAL)}`, hat: `${r(21.4, -1.6, .8, 4, STEEL)}${r(20.9, -2.6, 1.8, 1.4, RED, ' class="bulb"')}` },
  cowboy: { name: 'Cowboy', kind: 'Jobs', hat: `${r(-.8, 3.6, 25.6, 1.7, '#8a5a34')}${r(-1.6, 2.2, 2, 1.6, '#8a5a34')}${r(23.6, 2.2, 2, 1.6, '#8a5a34')}${r(6, -1.4, 12, 5, '#9c6a40')}${r(10, -1.4, 4, 1.2, '#7c4f2c')}${r(6, 2.3, 12, 1.4, '#4b2f1b')}`, neck: kerchief('#b5423c') },
  pilot: { name: 'Aviator', kind: 'Jobs', hat: `${r(2.6, 2.6, 18.8, 4.2, '#6b4a33')}${r(4.4, 1.4, 15.2, 1.4, '#6b4a33')}${r(1.8, 5.6, 2, 7, '#5a3d29')}${r(20.2, 5.6, 2, 7, '#5a3d29')}${r(5, 2.8, 6, 3.2, '#c9cecb')}${r(13, 2.8, 6, 3.2, '#c9cecb')}${r(6, 3.6, 4, 1.6, SKY)}${r(14, 3.6, 4, 1.6, SKY)}`, neck: `${r(2.4, 14, 19.2, 2.4, CREAM)}<g class="flap r">${r(19, 13.8, 7, 2, CREAM)}</g>` },
  sailor: { name: 'Sailor', kind: 'Jobs', hat: `${r(4.6, 1.2, 14.8, 2.4, WHITE)}${r(3.4, 3.4, 17.2, 2, WHITE)}${r(3.4, 3.2, 17.2, .7, '#2e5d9e')}`, neck: `${r(3, 14, 18, 1.8, '#2e5d9e')}${r(3, 14.6, 18, .5, WHITE)}${r(10.6, 15.2, 2.8, 2.2, RED)}` },
  doctor: { name: 'Doctor', kind: 'Jobs', hat: `${r(3, 5, 18, 1.2, DARK)}${r(10, 2.8, 4, 3.8, '#dfe3e1')}${r(11.3, 4, 1.4, 1.4, STEEL)}`, neck: `${r(3, 14.4, 18, 2.7, WHITE)}${line('M7 13.6v2q0 1.4 1.6 1.4h5q1.6 0 1.6-1.4v-2', DARK, .8)}${r(10.6, 16.4, 2.4, 1.8, STEEL)}` },
  rocker: { name: 'Mohawk', kind: 'Jobs', hat: `${r(10.4, -4, 3.2, 9, '#bf409d')}${r(7.6, -1.6, 3, 6.6, '#a8348a')}${r(13.4, -1.6, 3, 6.6, '#a8348a')}`, neck: `${r(3, 14.2, 18, 1.7, INK)}${[5, 8.4, 11.6, 15, 18].map(x => r(x, 14.6, 1, 1, STEEL)).join('')}` },
  // Adventure
  pirate: { name: 'Pirate', kind: 'Adventure', hat: `${r(1, 3.4, 22, 1.8, INK)}${r(3, 1.2, 18, 2.4, INK)}${r(7, -1.2, 10, 2.6, INK)}${r(10.4, .2, 3.2, 2.2, CREAM)}${r(11, 2.4, 2, 1, CREAM)}`, face: `${r(3, 6.9, 18, .8, INK)}${r(15.2, 7.4, 4, 4, INK)}` },
  ninja: { name: 'Ninja', kind: 'Adventure', skin: `${r(3, 5, 18, 2.4, INK)}${r(3, 11.7, 18, 5.4, INK)}`, limbs: INK, hat: `${r(2.8, 5.2, 18.4, 1.6, RED)}<g class="flap r">${r(20.6, 5, 5, 1.2, RED)}${r(20.6, 6.4, 4, 1.2, RED)}</g>` },
  knight: { name: 'Knight', kind: 'Adventure', hat: `<g class="tip">${r(11, -4.4, 7, 2.4, RED)}${r(10.4, -2.4, 4.6, 4, RED)}</g>${r(3, 1.4, 18, 2.2, '#b5bbb8')}${r(2.2, 3.4, 19.6, 4, STEEL)}${r(2.2, 7.2, 2.8, 7, STEEL)}${r(19, 7.2, 2.8, 7, STEEL)}${r(11.2, 7.2, 1.6, 4, STEEL)}${r(6, 5, 12, .8, INK)}` },
  viking: { name: 'Viking', kind: 'Adventure', hat: `${r(4, 1.4, 16, 3.4, STEEL)}${r(3, 4.2, 18, 1.7, WOOD)}${r(.4, 1.6, 3.4, 2.8, CREAM)}${r(-.6, -1.4, 2.2, 3.4, CREAM)}${r(20.2, 1.6, 3.4, 2.8, CREAM)}${r(22.4, -1.4, 2.2, 3.4, CREAM)}`, neck: `${r(4.4, 12.4, 15.2, 4, '#c98a3c')}${r(6.4, 16.2, 11.2, 2, '#c98a3c')}${r(9.4, 18, 5.2, 1.4, '#c98a3c')}${r(10.4, 13, 3.2, .9, '#6b4a33')}` },
  hero: { name: 'Superhero', kind: 'Adventure', eye: WHITE, back: `<g class="cape">${r(1.4, 11.6, 21.2, 8.6, '#b5423c')}</g>`, skin: `${r(3, 7.2, 18, 4.4, INK)}${r(10, 13, 4, 1.3, GOLD)}${r(10.7, 14.3, 2.6, 1.2, GOLD)}` },
  angel: { name: 'Halo and wings', kind: 'Adventure', back: `${wing(-3.4, WHITE, 'l')}${wing(22.4, WHITE, 'r')}`, hat: `<g class="hover">${r(6.6, .4, 10.8, 1.3, '#f3d77a')}${r(5.4, -.6, 1.6, 1.3, '#f3d77a')}${r(17, -.6, 1.6, 1.3, '#f3d77a')}${r(6.6, -1.6, 10.8, 1.1, '#e5c25a')}</g>` },
  jester: { name: 'Jester', kind: 'Adventure', hat: `${r(3, 2.8, 9, 3, PLUM)}${r(12, 2.8, 9, 3, GOLD)}<g class="tip">${r(-.6, .2, 6, 3, PLUM)}${r(-2, 2.6, 2.2, 2.2, WHITE)}</g><g class="tip">${r(18.6, .2, 6, 3, GOLD)}${r(23.8, 2.6, 2.2, 2.2, WHITE)}</g>`, neck: [3, 6.6, 10.2, 13.8, 17.4].map((x, i) => r(x, 14, 3.6, 2.2, i % 2 ? GOLD : PLUM)).join('') },
  samurai: { name: 'Samurai', kind: 'Adventure', hat: `${r(4.4, 1, 15.2, 3.8, '#7d2f3a')}${r(1.4, 4.4, 21.2, 1.7, '#5e222b')}${r(.4, 6, 3, 2.4, '#5e222b')}${r(20.6, 6, 3, 2.4, '#5e222b')}${r(9, .2, 6, 1.6, GOLD)}${r(7.4, -2.8, 1.7, 3.6, GOLD)}${r(14.9, -2.8, 1.7, 3.6, GOLD)}`, neck: r(3, 14.4, 18, 2.7, '#5e222b') },
  pharaoh: { name: 'Pharaoh', kind: 'Adventure', hat: `${r(3, 2.4, 18, 3.4, GOLD)}${[5.4, 9, 13.8, 17.4].map(x => r(x, 2.4, 1.2, 3.4, '#3f6f8c')).join('')}${r(1, 4.4, 3, 11, GOLD)}${r(20, 4.4, 3, 11, GOLD)}${[6.4, 9.4, 12.4].map(y => r(1, y, 3, 1.2, '#3f6f8c') + r(20, y, 3, 1.2, '#3f6f8c')).join('')}${r(11, 1, 2, 3, '#f3d77a')}` },
  diver: { name: 'Snorkel', kind: 'Adventure', face: `${r(4, 7, 16, 5, 'rgb(143 183 199 / .3)')}${line('M4 7h16v5H4z', GOLD, 1)}`, hat: `${r(21.4, 0, 1.6, 11.6, RED)}${r(21.4, 0, 1.6, 1.6, WHITE)}` },
  // Creatures
  bee: { name: 'Bee', kind: 'Creatures', body: '#e3b02c', limbs: INK, back: `${wing(-3.6, 'rgb(250 249 246 / .55)', 'l')}${wing(22.6, 'rgb(250 249 246 / .55)', 'r')}`, skin: `${r(3, 12, 18, 1.8, INK)}${r(3, 15.2, 18, 1.9, INK)}`, hat: `<g class="tip">${r(7.4, 1.4, .9, 3.8, INK)}${r(6.6, 0, 2, 1.7, INK)}</g><g class="tip">${r(15.7, 1.4, .9, 3.8, INK)}${r(15.4, 0, 2, 1.7, INK)}</g>` },
  frog: { name: 'Frog', kind: 'Creatures', body: '#7f9f6a', hat: `${r(4.4, 2, 5, 3.4, '#7f9f6a')}${r(14.6, 2, 5, 3.4, '#7f9f6a')}${r(5.8, 3, 2.2, 1.6, CREAM)}${r(16, 3, 2.2, 1.6, CREAM)}`, face: `${r(8, 13, 8, .8, '#4d6640')}${r(4, 11.6, 2, 1.1, '#e79aa9')}${r(18, 11.6, 2, 1.1, '#e79aa9')}` },
  cat: { name: 'Tabby cat', kind: 'Creatures', back: `<g class="tail2">${r(20, 12.6, 6, 1.6, 'currentColor')}${r(24.6, 8.6, 1.6, 5, '#b35c3f')}</g>`, hat: `${r(3.4, 1.6, 4.4, 3.6, 'currentColor')}${r(4.7, 2.8, 1.9, 2.4, PINK)}${r(16.2, 1.6, 4.4, 3.6, 'currentColor')}${r(17.4, 2.8, 1.9, 2.4, PINK)}`, face: `${[8.8, 11.4, 14].map(x => r(x, 5, 1.2, 2, '#b35c3f')).join('')}${r(11.2, 11.2, 1.6, 1.1, PINK)}${line('M4 11.6H.8M4 13l-3 .8M20 11.6h3.2M20 13l3 .8', CREAM, .4)}` },
  bunny: { name: 'Bunny', kind: 'Creatures', body: '#eee7da', hat: `<g class="tip">${r(6, -4.6, 3.6, 9.8, '#eee7da')}${r(7, -3.2, 1.6, 7.4, PINK)}</g><g class="tip late">${r(14.4, -4.6, 3.6, 9.8, '#eee7da')}${r(15.4, -3.2, 1.6, 7.4, PINK)}</g>`, face: `${r(11.1, 11.2, 1.8, 1.2, PINK)}${r(11.3, 12.8, 1.4, 1.6, WHITE)}` },
  panda: { name: 'Panda', kind: 'Creatures', body: '#efece4', limbs: INK, eye: WHITE, hat: `${r(2.6, 1.8, 4.8, 4, INK)}${r(16.6, 1.8, 4.8, 4, INK)}`, skin: `${r(4.8, 7.2, 4, 4.6, INK)}${r(15.2, 7.2, 4, 4.6, INK)}`, face: r(10.8, 11.6, 2.4, 1.4, INK) },
  dino: { name: 'Dinosaur', kind: 'Creatures', body: '#6f9a8d', back: `<g class="tail2">${r(20, 12.8, 5, 3.4, '#6f9a8d')}${r(24, 14.2, 3.4, 2, '#6f9a8d')}</g>`, hat: `${r(6, 2.8, 3, 2.4, GOLD)}${r(10.5, 1, 3, 4.2, GOLD)}${r(15, 2.8, 3, 2.4, GOLD)}`, skin: `${r(7, 12.6, 10, 4.5, '#cfe0d2')}` },
  ghost: { name: 'Ghost', kind: 'Creatures', body: '#f2f1ec', hat: `${r(4.6, 3.4, 14.8, 1.8, '#f2f1ec')}${r(7, 2.2, 10, 1.4, '#f2f1ec')}`, face: `${r(10.7, 12, 2.6, 2.8, 'var(--eye, #121212)')}` },
  shark: { name: 'Shark', kind: 'Creatures', body: '#8794a0', back: `<g class="tail2">${r(20.4, 10, 5, 2.2, '#8794a0')}${r(24, 6.6, 2.2, 8.4, '#8794a0')}</g>`, hat: `${r(11.4, -.6, 3, 2.4, '#8794a0')}${r(9.6, 1.6, 5.4, 1.9, '#8794a0')}${r(8, 3.4, 7.4, 1.8, '#8794a0')}`, skin: `${r(6, 12, 12, 5.1, '#e7ebee')}`, face: [7, 9.4, 11.8, 14.2].map(x => r(x, 12, 1.4, 1.3, WHITE) + r(x, 11.6, 1.4, .5, DARK)).join('') },
  axolotl: { name: 'Axolotl', kind: 'Creatures', body: '#efa9c0', back: `<g class="flap l">${r(-2, 5.4, 5.4, 1.5, '#d9638f')}${r(-2.8, 8, 6, 1.5, '#d9638f')}</g><g class="flap r">${r(20.6, 5.4, 5.4, 1.5, '#d9638f')}${r(20.8, 8, 6, 1.5, '#d9638f')}</g>`, face: `${line('M10 12.4q2 1.6 4 0', '#8f3b5c', .7)}${r(4, 11.6, 2, 1.1, '#d9638f')}${r(18, 11.6, 2, 1.1, '#d9638f')}` },
  mushroom: { name: 'Mushroom', kind: 'Creatures', body: '#efdfc3', hat: `${r(5, -2.2, 14, 2, RED)}${r(2.4, -.4, 19.2, 2.6, RED)}${r(.6, 2, 22.8, 4, RED)}${r(4, .8, 3.4, 2.6, CREAM)}${r(11, -1.6, 3, 2.2, CREAM)}${r(16.4, 1.6, 3.6, 2.8, CREAM)}` },
  pumpkin: { name: 'Pumpkin', kind: 'Creatures', body: '#d9822b', skin: [6.6, 11.3, 16].map(x => r(x, 5, 1.3, 12.1, '#bb6a1e')).join(''), hat: `${r(10.8, 1.4, 2.4, 3.8, '#6b7f4e')}<g class="tip">${r(13, 1.8, 4, 1.4, '#6b7f4e')}</g>` },
  unicorn: { name: 'Unicorn', kind: 'Creatures', body: '#f1ece6', hat: `${r(11.4, -4.4, 1.2, 3, '#f3d77a')}${r(10.8, -1.6, 2.4, 3.2, GOLD)}${r(10.2, 1.4, 3.6, 3.8, '#f3d77a')}${r(3.4, 2.4, 3, 2.8, '#f1ece6')}${r(17.6, 2.4, 3, 2.8, '#f1ece6')}`, back: `<g class="flap l">${r(-.6, 4, 4, 3.4, PLUM)}${r(-1.6, 7, 4.6, 3.2, PINK)}${r(-.6, 10, 4, 3, SKY)}</g>` },
  fox: { name: 'Fox', kind: 'Creatures', body: '#cf6a2c', back: `<g class="tail2">${r(20, 12, 5.4, 3.4, '#cf6a2c')}${r(24.6, 9.8, 3, 4, CREAM)}</g>`, hat: `${r(3.2, .8, 4.6, 4.4, '#cf6a2c')}${r(3.2, .8, 4.6, 1.5, INK)}${r(16.2, .8, 4.6, 4.4, '#cf6a2c')}${r(16.2, .8, 4.6, 1.5, INK)}`, skin: `${r(3, 12, 7.4, 5.1, CREAM)}${r(13.6, 12, 7.4, 5.1, CREAM)}`, face: r(11, 11.4, 2, 1.5, INK) },
}
export const KINDS = [...new Set(Object.values(LOOKS).map(l => l.kind))]
/** Any outfit at all, for characters that aren't an agent yet. */
export const anyLook = () => { const all = Object.keys(LOOKS).filter(l => l !== 'plain'); return all[Math.floor(Math.random() * all.length)] }

// ── Acts ─────────────────────────────────────────────────────────────────
// Each is a pose for the eyes, body, arms and legs (style.css has the motions) plus anything it uses,
// drawn in front of or behind the character. `any` marks the ones the Codex mark can do too.

const note = (x, y, i) => `<g class="note n${i}">${r(x, y, .8, 3.4, WHITE)}${r(x + .8, y, 1.6, .9, WHITE)}${r(x - 1.3, y + 2.6, 2.1, 1.5, WHITE)}</g>`
const heart = (x, y, i) => `<path class="heart n${i}" d="M${x} ${y}h1.2v.9h.9v-.9h1.2v.9h.9v1.4h-.9v.9h-.9v.9h-.9v-.9h-.9v-.9h-.9v-1.4h.9z" fill="${PINK}"/>`
const burst = (x, y, i, c) => `<g class="burst b${i}">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => { const k = a * Math.PI / 180; return r(x + Math.cos(k) * 3 - .5, y + Math.sin(k) * 3 - .5, 1, 1, a % 90 ? c : WHITE) }).join('')}</g>`
const thought = inside => `${r(22.4, 3.2, 1.3, 1.3, WHITE)}${r(24, .8, 1.8, 1.8, WHITE)}${r(25, -7.4, 11.4, 6.6, WHITE)}${r(26.4, -8.6, 8.4, 9, WHITE)}${inside}`

// Snow
const flakes = (xs, y = -8) => xs.map((x, i) => r(x, y, 1.1, 1.1, WHITE, ` class="flake" style="animation-delay:${-i * .8}s"`)).join('')
const ICE = '#dfe8ea', drift = (x, w) => `${r(x, 19.8, w, 1.3, ICE)}${r(x + 1.6, 19.1, w * .3, .8, WHITE)}${r(x + w * .6, 19.2, w * .26, .7, WHITE)}`

export const ACTS = {
  rest: { eyes: 'open', body: 'breathe', any: true },
  smile: { eyes: 'joy', body: 'breathe', any: true },

  // Thinking
  bulb: { eyes: 'up', body: 'breathe', arms: 'chin', any: true, front: `<g class="flick">${r(24.2, -3.6, 5, 4.4, '#f3d77a')}${r(25, .8, 3.4, 1, '#f3d77a')}</g>${r(25.4, 1.9, 2.6, 1.4, STEEL)}` },
  wonder: { eyes: 'up', body: 'tilt', any: true, front: thought(`<g class="slide s1">${line('M29 -6.4l-1.8 2.2 1.8 2.2M32.4 -6.4l1.8 2.2-1.8 2.2', DARK, .8)}</g><g class="slide s2">${r(28.4, -6, 4.4, 1.1, CLAY)}${r(28.4, -4.4, 3, 1.1, DARK)}${r(28.4, -2.8, 3.8, 1.1, DARK)}</g><g class="slide s3">${line('M28.2 -4l1.8 1.9 3.6-4', '#5f8378', 1)}</g>`) },
  cogs: { eyes: 'scan', body: 'nod', any: true, front: `<g class="turn">${r(27, -5, 2, 7, STEEL)}${r(24.5, -2.5, 7, 2, STEEL)}${r(25.4, -4.1, 5.2, 5.2, STEEL)}${r(27, -2.5, 2, 2, '#121212')}</g><g class="turn back">${r(32.2, 0, 1.6, 5.4, WOOD)}${r(30.3, 1.9, 5.4, 1.6, WOOD)}${r(31, .7, 4, 4, WOOD)}${r(32.2, 1.9, 1.6, 1.6, '#121212')}</g>` },
  stir: { eyes: 'down', body: 'breathe', arms: 'stir', front: `${r(15.4, 14, 5.4, 4.6, CREAM)}${r(20.8, 15, 1.4, 2.6, CREAM)}${r(16, 14, 4.2, 1, '#6b4a33')}<g class="spoon">${r(17.6, 10.4, .8, 4.2, STEEL)}</g><g class="steam">${r(16.8, 9.4, .7, 2, WHITE)}${r(19, 8.6, .7, 2, WHITE)}</g>` },

  // Reading and searching
  book: { eyes: 'read', body: 'breathe', arms: 'hold', front: `${r(4, 13, 16, 6.2, '#7d2f3a')}${r(4.8, 12.4, 6.8, 6, CREAM)}${r(12.4, 12.4, 6.8, 6, CREAM)}${[14, 15.6].map(y => r(6, y, 4.4, .6, '#b9b2a2') + r(13.6, y, 4.4, .6, '#b9b2a2')).join('')}<g class="leaf">${r(12.2, 12.2, 6.8, 6, '#fffdf7')}</g>` },
  lens: { eyes: 'wide', body: 'lean', arms: 'hold', front: `<g class="sweep">${line('M13.4 6.4h6v6h-6z', STEEL, 1.3)}${r(14, 7, 4.8, 4.8, 'rgb(143 183 199 / .28)')}${r(18.8, 12.2, 1.8, 4.8, WOOD, ' style="rotate:-38deg"')}</g>` },
  scope: { eyes: 'right', body: 'breathe', arms: 'hold', front: `<g class="aim">${r(17, 7.6, 5, 3.2, WOOD)}${r(22, 7, 5, 4.2, GOLD)}${r(27, 6.4, 2, 5.4, '#c9971d')}</g>${line('M23 11.4l-3 8.4M23 11.4l3 8.4', DARK, .7)}<g class="flick">${r(34, 1, 1.2, 1.2, WHITE)}${r(37, 5, .9, .9, WHITE)}</g>` },
  chart: { eyes: 'read', body: 'breathe', arms: 'hold', front: `${r(3, 12, 18, 7.4, '#e6d2a4')}${r(8.8, 12, .5, 7.4, '#c9b27e')}${r(14.8, 12, .5, 7.4, '#c9b27e')}${line('M5 17.6l3-2.6 3.4 1.6 3.6-2.8 2.6 1', RED, .7, ' stroke-dasharray="1.2 1.2" class="march"')}${line('M17 12.9l1.8 1.8m0-1.8l-1.8 1.8', RED, .7)}` },

  // Making and changing things
  typist: { eyes: 'down', body: 'breathe', arms: 'tap', front: `<g class="carriage">${r(8, 9.6, 8, 4.8, WHITE)}${r(9.2, 10.8, 5.4, .6, STEEL)}${r(9.2, 12.2, 3.8, .6, STEEL)}${r(5.4, 13.6, 13.2, 1.3, STEEL)}</g>${r(4.6, 14.8, 14.8, 4.8, '#3f5f58')}${[6.4, 8.8, 11.2, 13.6, 16].map(x => r(x, 16.2, 1.4, 1, CREAM)).join('')}${r(8, 17.8, 8, .9, CREAM)}` },
  paint: { eyes: 'right', body: 'lean', arms: 'brush', front: `${line('M26.4 6v14M25 20l1.6-13M34 20L32.6 7', WOOD, .8)}${r(24.4, 3.6, 10.6, 10.6, CREAM)}<g class="slide k1">${r(25.6, 10, 8.2, 3, '#5f8378')}</g><g class="slide k2">${r(29.8, 5, 2.8, 2.8, GOLD)}</g><g class="slide k3">${r(26.4, 8, 3, 2.4, CLAY)}</g>` },
  blocks: { eyes: 'right', body: 'nod', arms: 'place', front: `<g class="drop d1">${r(25, 16.4, 4, 3.6, CLAY)}</g><g class="drop d2">${r(29.4, 16.4, 4, 3.6, TEAL)}</g><g class="drop d3">${r(27.2, 12.6, 4, 3.6, GOLD)}</g><g class="drop d4">${r(27.4, 8.8, 3.6, 3.6, PLUM)}</g>` },
  sew: { eyes: 'down', body: 'breathe', arms: 'tap', front: `${r(7, 14.4, 10, 5, '#7d5a8c')}${[15.6, 17.2].map(y => line(`M7.6 ${y}l1.2.9 1.2-.9 1.2.9 1.2-.9 1.2.9 1.2-.9 1.2.9 1.2-.9`, '#a883d8', .5)).join('')}${line('M6 11.4l6 4M18 11.4l-6 4', STEEL, .8)}${line('M17 18.6q5 2 8.4-.4', PLUM, .6)}<g class="turn">${r(25, 15.4, 4.6, 4.6, PLUM)}${line('M25.4 16.6h3.8M25.4 18.6h3.8', '#7d5a8c', .5)}</g>` },

  // Running things
  forge: { eyes: 'right', body: 'breathe', arms: 'swing', front: `${r(24.4, 15.4, 8.4, 1.9, STEEL)}${r(26.4, 17.2, 4.4, 2.8, DARK)}<g class="hammer">${r(22.6, 8.4, 1.2, 6.4, WOOD)}${r(20.8, 6.6, 5, 2.6, '#b5bbb8')}</g><g class="spark">${r(26.4, 13, .9, .9, GOLD)}${r(28.6, 11.8, .9, .9, '#f3d77a')}${r(30.8, 13.2, .9, .9, CLAY)}</g>` },
  crank: { eyes: 'right', body: 'nod', arms: 'swing', front: `${r(26, 9.4, 8, 10.6, DARK)}${r(27.4, 11, 5.2, 2.6, '#121212')}<g class="slide s1">${r(28, 11.7, 1.2, 1.2, GOLD)}</g><g class="slide s2">${r(29.6, 11.7, 1.2, 1.2, GOLD)}</g><g class="slide s3">${r(31.2, 11.7, 1.2, 1.2, GOLD)}</g><g class="turn fast">${r(24.2, 13, .9, 5, STEEL)}${r(23.4, 12, 2.4, 1.6, RED)}${r(23.8, 17.2, 1.7, 1, 'transparent')}</g><g class="steam">${r(29, 6, 1.6, 1.6, WHITE)}${r(31.4, 5, 1.6, 1.6, WHITE)}</g>` },
  cook: { eyes: 'up', body: 'breathe', arms: 'hold', front: `${r(18.6, 13.4, 5, 1.1, DARK)}${r(23.4, 13, 8.6, 1.9, INK)}<g class="toss">${r(24.8, 11.8, 5.8, 1.4, '#e6c783')}</g>` },
  pump: { eyes: 'down', body: 'squat', arms: 'pump', front: `${r(10.4, 17.4, 9, 2.6, DARK)}${r(14.4, 12, 1.2, 5.6, STEEL)}<g class="plunge">${r(12, 11, 6, 1.4, RED)}</g>${line('M19.4 18.8q4 1.6 6.4-1.4', DARK, .8)}<g class="swell">${r(24.4, 9, 7, 8, CLAY)}${r(25.4, 7.8, 5, 10.4, CLAY)}${r(26.2, 9.8, 1.2, 2.6, '#f0b49f')}</g>` },

  // Directing other agents
  conduct: { eyes: 'joy', body: 'sway', arms: 'conduct', front: `<g class="wand">${r(22.6, 4.4, .7, 7, WHITE)}</g>${note(27, 1, 1)}${note(31, 4, 2)}` },
  announce: { eyes: 'wide', body: 'lean', arms: 'hold', front: `<g class="aim">${r(20, 10, 3, 2.6, STEEL)}${r(23, 9, 3, 4.6, RED)}${r(26, 7.6, 2.4, 7.4, RED)}</g><g class="slide s1">${r(30, 10.6, 2, 1, WHITE)}</g><g class="slide s2">${r(30, 7.2, 2.4, 1, WHITE, ' style="rotate:-24deg"')}${r(30, 14, 2.4, 1, WHITE, ' style="rotate:24deg"')}</g>` },

  // Waiting for you
  sign: { eyes: 'open', body: 'bounce', arms: 'up', any: true, front: `<g class="wag">${r(27.4, 2, 1.2, 12, WOOD)}${r(23, -8.4, 10, 10.4, GOLD)}${r(24, -7.4, 8, 8.4, '#f7e3b4')}${r(26, -6.4, 4, 1.2, INK)}${r(29, -5.6, 1.2, 2, INK)}${r(27.4, -4, 1.8, 1.2, INK)}${r(27.4, -3.4, 1.2, 1.2, INK)}${r(27.4, -1.2, 1.2, 1.2, INK)}</g>` },
  bell: { eyes: 'open', body: 'bounce', arms: 'ring', front: `<g class="ring">${r(23, 4.6, 1.4, 3, WOOD)}${r(21.6, 7.4, 4.2, 3, GOLD)}${r(20.8, 10.2, 5.8, 1.3, '#c9971d')}${r(23, 11.4, 1.4, 1.1, DARK)}</g><g class="slide s1">${line('M28 6.4l2-1.4M28.4 9h2.4', GOLD, .8)}</g>` },
  flag: { eyes: 'open', body: 'sway', arms: 'up', any: true, front: `<g class="wag">${r(23.4, -5, 1, 17, STEEL)}<g class="flap r">${r(24.4, -5, 9, 5.8, GOLD)}${r(27.8, -3.9, 1.6, 2.4, INK)}${r(27.8, -.9, 1.6, 1, INK)}</g></g>` },

  // Just finished
  fireworks: { eyes: 'joy', body: 'jump', arms: 'up', any: true, front: `${burst(-2, 0, 1, GOLD)}${burst(26, -3, 2, CLAY)}${burst(12, -9, 3, PLUM)}` },
  trophy: { eyes: 'joy', body: 'bounce', arms: 'raise', front: `<g class="hover">${r(8, -8, 8, 5, '#f3c24a')}${r(6.4, -7.4, 1.8, 3, GOLD)}${r(15.8, -7.4, 1.8, 3, GOLD)}${r(9.4, -3.2, 5.2, 1.4, '#f3c24a')}${r(11.2, -1.8, 1.6, 1.8, GOLD)}${r(9, -.2, 6, 1.4, WOOD)}${r(9.2, -7, 1, 2.6, '#fbe3a8')}</g><g class="flick">${r(18, -9, 1.2, 1.2, WHITE)}${r(4.6, -5, 1, 1, WHITE)}</g>` },
  backflip: { eyes: 'joy', body: 'flip', arms: 'up', legs: 'flip', any: true, back: `<g class="puff">${r(1, 18.8, 2.4, 1.2, STEEL)}${r(20.6, 18.8, 2.4, 1.2, STEEL)}${r(-2, 19, 1.6, 1, STEEL)}${r(24.4, 19, 1.6, 1, STEEL)}</g>` },
  popper: { eyes: 'joy', body: 'bounce', arms: 'up', any: true, front: [[-3, 4, GOLD], [2, -4, WHITE], [8, -8, CLAY], [14, -9, PLUM], [20, -6, TEAL], [26, 1, GOLD], [-5, -2, PINK], [28, -5, WHITE]].map(([x, y, c], i) => r(x, y, 1.5, 1.5, c, ` class="bit" style="--dx:${(x - 12) * .32}px;--i:${i}"`)).join('') },

  // Something went wrong
  storm: { eyes: 'oops', body: 'shiver', any: true, front: `${r(5, -6.4, 14, 4, '#6f7674')}${r(7, -8.4, 7, 2.4, '#6f7674')}${r(3.4, -4.4, 17.2, 2.6, '#5c6361')}${[5, 9, 13, 17].map((x, i) => r(x, -1, .9, 2.4, SKY, ` class="rain" style="animation-delay:${-i * .27}s"`)).join('')}` },
  dizzy: { eyes: 'oops', body: 'tilt', any: true, front: [0, 1, 2].map(i => `<g class="orbit" style="animation-delay:${-i * .8}s">${r(11, .4, 2.2, .8, GOLD)}${r(11.7, -.3, .8, 2.2, GOLD)}</g>`).join('') },

  // With nothing to do
  dance: { eyes: 'joy', body: 'sway', arms: 'swing2', legs: 'step', idle: true, front: `${note(-3, 0, 1)}${note(25, -2, 2)}` },
  strum: { eyes: 'joy', body: 'nod', arms: 'strum', idle: true, front: `<g style="rotate:-16deg">${r(4.6, 12.4, 7.4, 6, '#b8743f')}${r(3.8, 13.4, 9, 4, '#b8743f')}${r(7.2, 14.4, 2.2, 2.2, INK)}${r(12, 14.6, 10, 1.6, '#6b4a33')}${r(21.6, 13.8, 2.6, 3, INK)}${r(8, 15, 13, .4, CREAM)}</g>${note(24, 2, 1)}${note(27, 6, 2)}` },
  snap: { eyes: 'shut', body: 'breathe', arms: 'hold', idle: true, front: `${r(6.4, 7, 11.2, 6.6, DARK)}${r(8, 5.8, 4, 1.3, INK)}${r(9.8, 8, 4.6, 4.6, STEEL)}${r(10.9, 9.1, 2.4, 2.4, INK)}${r(15.4, 7.8, 1.3, 1, RED)}<g class="flash">${r(6, 1, 12, .9, WHITE)}${r(11.6, -3, .9, 7, WHITE)}${r(7, -2, 9, 5, 'rgb(250 249 246 / .5)')}</g>` },
  butterfly: { eyes: 'chase', body: 'breathe', idle: true, any: true, front: `<g class="flutter"><g class="wings">${r(23, -2, 2.4, 2.6, PLUM)}${r(23.4, .6, 1.8, 1.6, PINK)}${r(26, -2, 2.4, 2.6, PLUM)}${r(26, .6, 1.8, 1.6, PINK)}</g>${r(25.3, -2.2, .8, 4.4, INK)}</g>` },
  yoga: { eyes: 'shut', body: 'balance', arms: 'namaste', legs: 'tree', idle: true, back: r(-2, 19.7, 28, 1, '#7d5a8c') },
  lift: { eyes: 'down', body: 'squat', arms: 'press', idle: true, front: `<g class="press">${r(-2, 3.6, 28, 1, STEEL)}${r(-3.4, .6, 2.6, 7, DARK)}${r(-1, 1.6, 1.6, 5, INK)}${r(24.8, .6, 2.6, 7, DARK)}${r(23.4, 1.6, 1.6, 5, INK)}</g>` },
  fish: { eyes: 'right', body: 'breathe', arms: 'hold', legs: 'sit', idle: true, front: `${line('M21 12.6L32 3.4', WOOD, .9)}<g class="nibble">${line('M32 3.4V17.4', CREAM, .3)}${r(31.2, 16, 1.6, 1.6, RED)}</g>${r(26.6, 18.6, 11, 1.6, SKY)}${r(28.4, 18.4, 3, .5, WHITE)}<g class="leap">${r(34, 13, 3.4, 1.8, CLAY)}${r(37, 12.6, 1.2, 2.6, CLAY)}</g>` },
  gum: { eyes: 'open', body: 'breathe', idle: true, front: `<g class="gum">${r(9.4, 9.8, 6.6, 6, PINK)}${r(10.4, 9, 4.6, 7.6, PINK)}${r(10.6, 10.4, 1.4, 1.4, '#fbdbe6')}</g>` },
  hattrick: { eyes: 'up', body: 'breathe', arms: 'raise', hat: 'toss', idle: true },
  juggle: { eyes: 'up', body: 'nod', arms: 'tap', idle: true, front: [CLAY, GOLD, TEAL].map((c, i) => `<g class="arc" style="animation-delay:${-i * .5}s">${r(11, 6, 2.2, 2.2, c)}</g>`).join('') },
  impatient: { eyes: 'side', body: 'breathe', legs: 'tap', idle: true },
  skate: { eyes: 'joy', body: 'glide', arms: 'swing2', legs: 'glide', idle: true, front: `<g class="ride">${r(2, 20, 20, 1.1, RED)}${r(4.4, 21, 2.2, 1.5, STEEL)}${r(17.4, 21, 2.2, 1.5, STEEL)}</g>` },
  skip: { eyes: 'joy', body: 'hop', arms: 'hold', legs: 'hop', idle: true, front: `<g class="rope">${line('M1 13C-3 24 27 24 23 13', GOLD, .7)}</g>`, back: `<g class="rope over">${line('M1 13C-3 -9 27 -9 23 13', '#a87512', .7)}</g>` },
  sneeze: { eyes: 'shut', body: 'sneeze', hat: 'hop', idle: true, any: true, front: `<g class="achoo">${r(23, 10, 1.6, 1.4, WHITE)}${r(25.6, 8.6, 1.3, 1.2, WHITE)}${r(25.6, 11.8, 1.3, 1.2, WHITE)}${r(28, 10, 1.2, 1.1, WHITE)}</g>` },
  kite: { eyes: 'up', body: 'lean', arms: 'up', idle: true, front: `<g class="soar">${line('M23.4 8Q27 2 31.6 -5', CREAM, .3)}${r(30, -10, 5, 5, RED, ' style="rotate:45deg"')}${r(32.2, -10.4, .6, 6, CREAM)}${line('M32.5 -4.2q2 1.6 0 3.2t0 3', GOLD, .7)}</g>` },
  chill: { eyes: 'open', body: 'shiver', arms: 'hug', idle: true, any: true, front: [-3, 4, 12, 20, 26].map((x, i) => r(x, -8, 1.1, 1.1, WHITE, ` class="flake" style="animation-delay:${-i * .8}s"`)).join('') },

  // Snow days
  snowman: { eyes: 'right', body: 'lean', arms: 'place', idle: true, any: true, back: drift(-3, 42), front: `${flakes([-2, 8, 20, 30, 38])}<g class="sm">${r(25.4, 13.6, 10.2, 6.2, WHITE)}${r(26.6, 12.6, 7.8, 7.4, WHITE)}${r(25.4, 18, 10.2, 1.8, ICE)}</g><g class="sm p2">${r(26.6, 8.8, 7.8, 4.6, WHITE)}${r(27.4, 8, 6.2, 5.6, WHITE)}${r(26.6, 12, 7.8, 1.2, ICE)}</g><g class="sm p3">${r(27.4, 3.4, 6.2, 5, WHITE)}${r(28.2, 2.8, 4.6, 5.8, WHITE)}</g><g class="sm p4">${line('M26.8 10.4l-3-2M34.2 10.4l3-2', WOOD, .8)}${r(26.9, 8, 7.2, 1.3, RED)}${r(32, 8.6, 1.5, 3.4, '#b5342d')}</g><g class="sm p5">${r(28.8, 4.8, 1, 1, INK)}${r(31.4, 4.8, 1, 1, INK)}${r(30, 6, 3.2, 1, '#e0832f')}${r(30.1, 10.4, .9, .9, INK)}${r(30.1, 14.2, .9, .9, INK)}</g><g class="sm p6">${r(26.4, 2.2, 8.2, 1.1, INK)}${r(27.8, -1.8, 5.4, 4.2, INK)}${r(27.8, 1.1, 5.4, 1, RED)}</g>` },
  snowball: { eyes: 'right', body: 'bob', arms: 'swing', idle: true, back: drift(-3, 28), front: `<g class="lob">${r(23, 7.4, 2.6, 2.6, WHITE)}${r(23, 9.2, 2.6, .8, ICE)}</g><g class="splat">${[0, 60, 120, 180, 240, 300].map(a => { const k = a * Math.PI / 180; return r(39.4 + Math.cos(k) * 2.4, 8.4 + Math.sin(k) * 2.4, 1.1, 1.1, WHITE) }).join('')}${r(38.6, 7.6, 2.4, 2.4, WHITE)}</g>${r(-2.4, 17.2, 2.6, 2.6, WHITE)}${r(-4.6, 17.6, 2.4, 2.2, ICE)}${r(-3.4, 15.4, 2.4, 2.2, WHITE)}` },
  sled: { eyes: 'joy', body: 'glide', arms: 'up', legs: 'glide', idle: true, front: `<g class="ride">${r(.4, 17.6, 23.2, 1.6, RED)}${r(23, 16, 1.6, 2.4, RED)}${r(3.4, 19, 1.3, 1.6, WOOD)}${r(18.6, 19, 1.3, 1.6, WOOD)}${r(-.4, 20.4, 25.4, .9, STEEL)}</g><g class="whoosh">${r(-5, 19, 2.4, 1, WHITE)}</g><g class="whoosh n2">${r(-4, 17.2, 1.6, .9, WHITE)}</g><g class="whoosh n3">${r(-6, 20.4, 2, .9, ICE)}</g>${flakes([2, 12, 22])}`, back: r(-8, 21.2, 40, .9, ICE) },
  iceskate: { eyes: 'shut', body: 'glide', arms: 'namaste', legs: 'glide', idle: true, front: `<g class="ride">${r(4, 20, 5, .8, STEEL)}${r(14.6, 20, 5, .8, STEEL)}</g>${flakes([0, 10, 21])}`, back: `${r(-8, 20.8, 40, 1.3, SKY)}${r(-3, 21.1, 9, .4, WHITE)}${r(16, 21.4, 7, .4, WHITE)}` },
  shovel: { eyes: 'right', body: 'nod', arms: 'stir', idle: true, back: drift(-3, 24), front: `${r(26, 16.6, 10, 3.4, WHITE)}${r(28, 14.8, 6.4, 2.4, WHITE)}${r(26, 18.8, 10, 1.2, ICE)}<g class="scoop">${r(17, 13, 9, 1, WOOD)}${r(25.4, 11.6, 4.4, 3.8, STEEL)}${r(26, 10.8, 3.4, 1.4, WHITE)}</g>${[[3, 0], [6, 1], [9, 2]].map(([dx, i]) => r(28 + i * 1.6, 5 + i, 1.1, 1.1, WHITE, ` class="spray" style="--dx:${dx}px"`)).join('')}` },
  tongue: { eyes: 'up', body: 'breathe', arms: 'raise', idle: true, front: `${r(10.4, 12, 3.2, 1.2, '#5a2a1e')}${r(10.9, 12.8, 2.2, 1.7, PINK)}${flakes([-4, 3, 11.4, 19, 26], -10)}` },
  globe: { eyes: 'down', body: 'breathe', arms: 'hold', idle: true, front: `${r(6.6, 17.4, 10.8, 2.2, '#7d2f3a')}${r(7, 11.8, 10, 5.8, 'rgb(191 224 234 / .5)')}${r(8.2, 10.8, 7.6, 7, 'rgb(191 224 234 / .35)')}${r(7.4, 16.4, 9.2, 1.2, WHITE)}${r(11.6, 15.4, .8, 1.4, WOOD)}${r(10.2, 14.2, 3.6, 1.4, '#4f7d68')}${r(10.8, 13, 2.4, 1.3, '#5f9079')}${[8.2, 10, 13.4, 15].map((x, i) => r(x, 11.8, .7, .7, WHITE, ` class="swirl" style="animation-delay:${-i * .65}s"`)).join('')}` },
  igloo: { eyes: 'shut', body: 'slumber', legs: 'sit', back: `${r(-5, 6, 34, 14.4, ICE)}${r(-2.6, 1.4, 29.2, 5, ICE)}${r(2, -2, 20, 3.8, ICE)}${[1.4, 6, 10.8, 15.6].map(y => r(y < 6 ? -2.6 : -5, y, y < 6 ? 29.2 : 34, .5, '#b9cace')).join('')}${[[7, -2, 3.4], [16, -2, 3.4], [2, 1.6, 4.4], [21, 1.6, 4.4], [-1.4, 6, 4.8], [25, 6, 4.8], [-3, 10.8, 4.8], [26.6, 10.8, 4.8], [-1.4, 15.6, 4.8], [25, 15.6, 4.8]].map(([x, y, h]) => r(x, y, .5, h, '#b9cace')).join('')}${r(1, 3.6, 22, 16.8, '#26302f')}${drift(-8, 40)}`, front: flakes([-7, 6, 18, 31], -10) },

  // Left alone long enough
  nap: { eyes: 'shut', body: 'slumber', legs: 'sit', any: true, front: `<g class="snot">${r(14, 9.8, 4.4, 4, 'rgb(143 183 199 / .55)')}${r(14.6, 9.2, 3.2, 5.2, 'rgb(143 183 199 / .55)')}${r(15, 10, 1, 1, WHITE)}</g>` },
  dream: { eyes: 'shut', body: 'slumber', legs: 'sit', any: true, front: `<g class="drowse">${thought(`<g class="slide k1">${r(28.2, -6.6, 5, 4.6, '#c98a3c')}${r(29.2, -5.6, 1, 1, '#5a3d29')}${r(31.4, -4, 1, 1, '#5a3d29')}${r(31, -6, .9, .9, '#5a3d29')}</g><g class="slide k2">${r(28.8, -4, 4, 2.6, CREAM)}${r(28.4, -6, 4.8, 2.2, PINK)}</g><g class="slide k3">${r(27.6, -3, 6.4, 1.2, STEEL)}${r(29, -5.4, 3.6, 2.4, GOLD)}</g>`)}</g>` },

  // Reactions
  hello: { eyes: 'open', body: 'breathe', arms: 'wave', any: true },
  bow: { eyes: 'joy', body: 'bow', arms: 'hold', any: true },
  peek: { eyes: 'wide', body: 'hopOnce', any: true },
  yawn: { eyes: 'shut', body: 'stretch', arms: 'raise', front: `<g class="mouth">${r(10.6, 12, 2.8, 2.6, '#5a2a1e')}</g>` },
  love: { eyes: 'joy', body: 'sway', any: true, front: `${heart(-2, 1, 1)}${heart(23, -1, 2)}${heart(10, -7, 3)}` },
  held: { eyes: 'wide', body: 'dangle', arms: 'flail', legs: 'dangle', any: true },
  stroll: { eyes: 'right', body: 'bob', arms: 'swing2', legs: 'step', any: true },
  give: { eyes: 'joy', body: 'lean', arms: 'raise', any: true },
  catch: { eyes: 'up', body: 'hopOnce', arms: 'up', any: true },
  leap: { eyes: 'open', arms: 'up', legs: 'tuck' },
}

/** Which acts suit what an agent is doing. */
const SETS = {
  think: ['bulb', 'wonder', 'cogs', 'stir', 'globe'], read: ['book', 'lens', 'scope', 'chart'], make: ['typist', 'paint', 'blocks', 'sew', 'snowman'],
  run: ['forge', 'crank', 'cook', 'pump', 'shovel'], lead: ['conduct', 'announce'], wait: ['sign', 'bell', 'flag'],
  cheer: ['fireworks', 'trophy', 'backflip', 'popper'], oops: ['storm', 'dizzy'], rest: ['rest'], smile: ['smile'], sleep: ['nap', 'dream', 'igloo'],
  idle: Object.keys(ACTS).filter(k => ACTS[k].idle), greet: ['hello', 'bow', 'peek'],
}

/** What an agent is doing, as one of the sets above. */
export function mood(a, now = Date.now()) {
  if (a.status === 'waiting') return 'wait'
  if (a.status === 'error') return 'oops'
  if (a.status === 'working') {
    const s = a.activity || ''
    return !s || /^(Think|Plan|Continu|Work$|Getting|Summar)/.test(s) || s === 'Starting' ? 'think'
      : /^(Read|Search|Look|Find|List|Check)/.test(s) ? 'read' : /^(Edit|Writ|Making|Creat|Add)/.test(s) ? 'make'
      : /agent|^Connecting a thread/i.test(s) ? 'lead' : 'run'
  }
  if (a.unseen) return 'cheer'
  if (a.sub) return a.status === 'done' ? 'smile' : 'rest'
  return now - (a.statusAt || a.createdAt) > 6 * 60e3 ? 'sleep' : 'rest'
}

const cast = new WeakMap() // element -> { set, name }
export const acting = el => cast.get(el)?.name

/** Put an element's character into one particular act. */
export function show(el, name) {
  const act = ACTS[name] || ACTS.rest, svg = el.querySelector('.sprite')
  el.dataset.act = name
  for (const part of ['eyes', 'body', 'arms', 'legs', 'hat']) act[part] ? el.dataset[part] = act[part] : delete el.dataset[part]
  if (!svg) return
  const eyes = svg.querySelector('.eyes')
  if (eyes) eyes.style.transform = ''
  svg.querySelector('.props.f').innerHTML = act.front || ''
  svg.querySelector('.props.b').innerHTML = act.back || ''
}

/** An act from a set, at random and never the same twice running. */
export function pick(set, { last, codex, small } = {}) {
  // Small helpers stand right under their labels, so they only use what they can hold in front of them.
  const roomy = k => !small || set === 'cheer' || !/[ "(](2[3-9]|3\d)[. ]/.test((ACTS[k].front || '').replace(/ (width|height|y)="[^"]*"/g, ''))
  let from = SETS[set].filter(k => (!codex || ACTS[k].any) && roomy(k))
  if (from.length > 1) from = from.filter(k => k !== last)
  return from[Math.floor(Math.random() * from.length)] || 'rest'
}

/** Have a character do something that suits, and keep at it until what it is doing changes. */
export function direct(el, set, { again = false, ...who } = {}) {
  const now = cast.get(el)
  if (now?.set === set && !again) return now.name
  const name = pick(set, { last: now?.name, ...who })
  cast.set(el, { set, name })
  show(el, name)
  // A celebration ends in a smile that lasts until you look.
  if (set === 'cheer') setTimeout(() => { if (cast.get(el)?.set === 'cheer') { cast.set(el, { set, name: 'smile' }); if (el.dataset.act === name) show(el, 'smile') } }, 4200)
  return name
}
/** The drawing was replaced (a new outfit): carry on with the same act. */
export const redraw = el => show(el, acting(el) || 'rest')

// ── The characters ───────────────────────────────────────────────────────
// Who wears all this is in character.js, which can be swapped for another without touching anything here.

const EYE = 'var(--eye, #121212)'
const props = side => `<g class="props ${side}"></g>`

function claude(look) {
  const w = LOOKS[look] || LOOKS.plain, limbs = w.limbs || 'currentColor'
  const style = `color:${w.body || COLOR}${w.eye ? `;--eye:${w.eye}` : ''}`
  return `<svg class="sprite wearer" viewBox="0 4 24 17" aria-hidden="true" shape-rendering="geometricPrecision" style="${style}">${props('b')}
${person({ w, r, eye: EYE, arms: w.arms || limbs, legs: w.legs || limbs })}
<g class="sweat">${r(21.6, 6.2, 1.5, 1.5, WHITE)}${r(21.6, 7.7, 1.5, 1.5, SKY)}</g>${props('f')}</svg>`
}

let n = 0
/** Each copy needs its own id for its shading. */
const codex = () => `<svg class="sprite codex" viewBox="0 0 24 24" aria-hidden="true">${props('b')}<g class="bob">${mark(`cx${++n}`)}</g>${props('f')}</svg>`

export const sprite = (kind, look) => (kind === 'codex' ? codex() : claude(look))
export const portrait = a => sprite(a.kind, a.look)
