// What Bobo can wear. Stars earn it, he puts it on at once, and he wears it on every page: the reward a child can see.
// Drawn in Bobo's own space, where he is 100 wide, his flat top lies at y = -47 and his eyes at (-16, -15) and (16, -15).
import { store } from './store.js'

const TAU = Math.PI * 2
const oval = (c, x, y, w, h, col) => { c.beginPath(); c.ellipse(x, y, w / 2, h / 2, 0, 0, TAU); c.fillStyle = col; c.fill() }
const shape = (c, col, d) => { c.fillStyle = col; c.fill(new Path2D(d)) }
const stroke = (c, col, w, d) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(d)) }
const star = (c, x, y, r, col) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.5 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) } c.closePath(); c.fillStyle = col; c.fill() }

export const HATS = [
  { id: 'bow', stars: 5, title: ['蝴蝶结', 'Bow'], draw(c) {
    shape(c, '#D6336C', 'M24 -48C10 -66 0 -60 4 -46C0 -34 12 -32 24 -44C36 -32 48 -34 44 -46C48 -60 38 -66 24 -48Z'); shape(c, '#FF6FA3', 'M24 -48C12 -62 4 -58 8 -47C4 -37 14 -36 24 -45C34 -36 44 -37 40 -47C44 -58 36 -62 24 -48Z'); oval(c, 24, -47, 12, 13, '#D6336C') } },
  { id: 'cap', stars: 12, title: ['棒球帽', 'Cap'], draw(c) {
    shape(c, '#2F62BD', 'M-33 -43C-33 -78 33 -78 33 -43Z'); shape(c, '#4A86E8', 'M-29 -45C-29 -74 29 -74 29 -45Z'); shape(c, '#2F62BD', 'M4 -48C28 -52 58 -50 62 -40C44 -44 20 -42 4 -40Z'); stroke(c, '#2F62BD', 2, 'M0 -66V-46'); oval(c, 0, -67, 8, 6, '#FFB224') } },
  { id: 'shades', stars: 20, title: ['太阳镜', 'Shades'], draw(c) {
    stroke(c, '#2A2A48', 5, 'M-40 -20L-28 -18M40 -20L28 -18M-5 -18Q0 -22 5 -18'); for (const s of [-1, 1]) { star(c, s * 17, -14, 18, '#2A2A48'); star(c, s * 17, -14, 13.5, '#FF6B57'); oval(c, s * 17 - 4, -19, 7, 4, 'rgba(255,255,255,.7)') } } },
  { id: 'party', stars: 30, title: ['派对帽', 'Party hat'], draw(c) {
    shape(c, '#23B58A', 'M-23 -42L2 -98L25 -44Q0 -34 -23 -42Z'); stroke(c, '#FFE08A', 5, 'M-13 -60Q3 -54 15 -64M-5 -78Q3 -75 9 -80'); for (const [x, y] of [[-8, -49], [10, -50], [1, -68]]) oval(c, x, y, 6, 6, '#fff'); for (let i = 0; i < 7; i++) oval(c, 2 + Math.cos(i) * 6, -98 + Math.sin(i * 2) * 5, 9, 9, i % 2 ? '#FF6B57' : '#FFB224') } },
  { id: 'straw', stars: 42, title: ['草帽', 'Straw hat'], draw(c) {
    oval(c, 0, -43, 112, 20, '#C98F3C'); oval(c, 0, -46, 108, 17, '#F2C879'); shape(c, '#E9B75F', 'M-29 -47C-27 -80 27 -80 29 -47Q0 -40 -29 -47Z'); shape(c, '#E2473B', 'M-30 -52Q0 -44 30 -52V-46Q0 -38 -30 -46Z'); stroke(c, 'rgba(150,100,30,.35)', 1.6, 'M-22 -62Q0 -56 22 -62M-46 -45Q0 -34 46 -45') } },
  { id: 'flowers', stars: 55, title: ['花环', 'Flower crown'], draw(c) {
    stroke(c, '#3F9A72', 6, 'M-42 -40Q0 -58 42 -40'); [[-36, -44, '#FF8FA3'], [-18, -50, '#FFD45E'], [0, -53, '#fff'], [18, -50, '#8FB8FF'], [36, -44, '#FF8FA3']].forEach(([x, y, col]) => { for (let i = 0; i < 5; i++) { const a = i * TAU / 5; oval(c, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 9, 9, col) } oval(c, x, y, 7, 7, col === '#FFD45E' ? '#fff' : '#FFB224') }) } },
  { id: 'pirate', stars: 70, title: ['海盗帽', 'Pirate hat'], draw(c) {
    shape(c, '#2A2A48', 'M-52 -38C-46 -58 -34 -50 -26 -66C-16 -84 16 -84 26 -66C34 -50 46 -58 52 -38Q0 -54 -52 -38Z'); stroke(c, '#FFD45E', 3.5, 'M-50 -39Q0 -55 50 -39'); oval(c, 0, -65, 17, 15, '#fff'); c.fillStyle = '#fff'; c.fillRect(-5, -60, 10, 7); for (const x of [-3.7, 3.7]) oval(c, x, -65, 4.4, 5, '#2A2A48') } },
  { id: 'wizard', stars: 86, title: ['魔法帽', 'Wizard hat'], draw(c) {
    oval(c, 0, -43, 102, 18, '#3B2F86'); shape(c, '#5B49BD', 'M-29 -46C-20 -66 -12 -84 14 -108C10 -90 22 -66 29 -46Q0 -38 -29 -46Z'); shape(c, '#FFB224', 'M-29 -50Q0 -41 29 -50V-44Q0 -35 -29 -44Z'); star(c, -5, -64, 7, '#FFE08A'); star(c, 9, -80, 5, '#FFE08A'); star(c, 12, -57, 4, '#fff') } },
  { id: 'space', stars: 104, title: ['太空头盔', 'Space helmet'], draw(c) {
    c.beginPath(); c.arc(0, -13, 54, 0, TAU); c.fillStyle = 'rgba(190,225,255,.28)'; c.fill(); c.strokeStyle = '#E6ECF7'; c.lineWidth = 7; c.stroke(); stroke(c, 'rgba(255,255,255,.85)', 5, 'M-38 -34Q-28 -52 -10 -56'); oval(c, -55, -12, 13, 24, '#FF6B57'); oval(c, 55, -12, 13, 24, '#FF6B57'); stroke(c, '#E6ECF7', 4, 'M0 -67V-80'); oval(c, 0, -83, 11, 11, '#FFB224') } },
  { id: 'crown', stars: 125, title: ['皇冠', 'Crown'], draw(c) {
    shape(c, '#D98A00', 'M-37 -40L-43 -78L-21 -60L0 -88L21 -60L43 -78L37 -40Q0 -30 -37 -40Z'); shape(c, '#FFC93C', 'M-33 -43L-38 -70L-20 -55L0 -80L20 -55L38 -70L33 -43Q0 -34 -33 -43Z'); for (const [x, y, col] of [[-42, -79, '#FF6B57'], [0, -89, '#4A86E8'], [42, -79, '#FF6B57']]) oval(c, x, y, 11, 11, col); for (const [x, y, col] of [[-18, -47, '#4A86E8'], [0, -45, '#FF6B57'], [18, -47, '#23B58A']]) oval(c, x, y, 9, 10, col) } },
]
export const findHat = id => HATS.find(h => h.id === id)
/** The hats that the stars so far have earned */
export const earned = () => HATS.filter(h => store.totalStars >= h.stars)
export const nextHat = () => HATS.find(h => store.totalStars < h.stars)
/** Is there one that has not been shown yet? It is put on at once. */
export function unwrap() {
  const n = earned().length
  if (n <= store.hatsSeen) return null
  const hat = HATS[n - 1]
  store.change(s => { s.hatsSeen = n; s.hat = hat.id })
  return hat
}
