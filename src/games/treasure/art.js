// The pegboard keys share one pivot and scale. Their silhouettes are fixed by
// public key ID only, with no relation to the private draw inside the chest.
export const keyNames = ['Skeleton', 'Gold', 'Rusty', 'Star', 'Tiny', 'Giant', 'Heart', 'Moon', 'Flower', 'Diamond', 'Anchor', 'Clover'];
const ink = 'var(--line)', brass = 'color-mix(in srgb,var(--wood) 54%,var(--o-soft))', pale = 'var(--panel)';
const outline = 'stroke="var(--line)" stroke-linejoin="round" stroke-linecap="round"';
const colors = ['--panel', '', '--wood', '--purple', '--felt-pink', '--sea-2', '--felt-pink', '--glass', '--sea', '--glass', '--wall', '--green'];
const bows = [
  'M-12 15C-26-3-12-17 0-17S26-3 12 15V23H-12ZM-8 18V23M0 18V23M8 18V23',
  'M-19 2a19 19 0 1 0 38 0a19 19 0 1 0-38 0M-10 2a10 10 0 1 0 20 0a10 10 0 1 0-20 0',
  'M-14-16L14-16 19-10 19 13 8 20-8 20-19 12-19-9ZM-9-6H9V8H-9Z',
  'M0-20L7-7 22-5 11 6 14 21 0 14-14 21-11 6-22-5-7-7Z',
  'M-17 2a17 17 0 1 0 34 0a17 17 0 1 0-34 0M-7 2a7 7 0 1 0 14 0a7 7 0 1 0-14 0',
  'M-19-15H19V-6H12V10H20V20H-20V10H-12V-6H-19ZM-5-6H5V10H-5Z',
  'M0 22C-46-6-11-27 0-9C11-27 46-6 0 22ZM0 9Q-14-4 0 0Q14-4 0 9Z',
  'M12-15C-17-30-34 11-5 19Q10 24 20 6Q-9 12 12-15Z',
  'M-10-8C-9-24 10-24 11-8C29-8 25 13 12 12C12 27-11 27-12 12C-26 13-28-8-10-8ZM-6 2a6 6 0 1 0 12 0a6 6 0 1 0-12 0',
  'M0-19L20 1 0 21-20 1ZM0-7L8 1 0 9-8 1Z',
  'M-4-2A10 10 0 1 1 4-2V9Q12 6 12 0L21 1Q19 17 0 21Q-19 17-21 1L-12 0Q-12 6-4 9ZM-3-11a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  'M-9-7C-16-24 16-24 9-7C30-11 24 20 6 13L6 19H-6V13C-24 20-30-11-9-7Z'
];
const teeth = ['h13v8h-6v6h6v7h-13', 'h7v6h7v15h-7v-6h-7', 'h15v9h-8v6h8v6h-15', 'h12v5l-4 5 4 5v6h-12'];
export const keyTip = id => 32 + 51 * (id === 4 ? .71 : id === 5 ? 1.12 : 1);
export function keyArt(id) {
  const color = colors[id] ? 'var(' + colors[id] + ')' : brass;
  const size = id === 4 ? .71 : id === 5 ? 1.12 : 1;
  return `<svg viewBox="-28 -26 56 118" aria-hidden="true"><g transform="translate(0 32) scale(${size}) translate(0 -32)" fill="${color}" ${outline} stroke-width="3.6">
    <g class="tkshaft"><path d="M-5 16H5V58${teeth[id % 4]}V83H-5Z"/>
    <rect x="-9" y="25" width="18" height="6" rx="3"/>${id % 3 === 1 ? '<path d="M-7 50H7"/>' : ''}</g>
    <path fill-rule="evenodd" d="${bows[id]}"/>
    ${id === 0 ? '<path stroke="none" fill="var(--line)" d="M-12 1a5 5 0 1 0 10 0a5 5 0 1 0-10 0M2 1a5 5 0 1 0 10 0a5 5 0 1 0-10 0M0 8l-3 5h6Z"/>' : ''}
    ${[3,11].includes(id) ? '<circle r="5" cy="2" fill="var(--panel)"/>' : ''}
    ${id === 2 ? '<path d="M-18-5l6-4M4 35l-7 7M2 72l4-4" stroke="var(--wood-2)" stroke-width="3"/>' : ''}
  </g></svg>`;
}
const both = fn => [-1, 1].map(s => `<g transform="translate(110 0) scale(${s} 1)">${fn(s)}</g>`).join('');
export function chest() {
  // The lock is exactly at (110,75), the shared centre of all key flights.
  return `<g ${outline} stroke-width="5">
    <ellipse cx="110" cy="138" rx="103" ry="9" fill="${ink}" opacity=".2" stroke="none"/>
    <path d="M30 110h32v28H30zM158 110h32v28h-32z" fill="var(--wood-2)"/>
    <path d="M19 59H201L194 128H26Z" fill="var(--wood)"/>
    <path d="M23 92H197M26 112H193" stroke-width="3"/>
    <path d="M19 63L29 45H191L201 63Z" fill="${ink}"/>
    <path d="M24 116H196L194 130H26Z" fill="${brass}"/>
    ${both(() => `<path d="M51 66H74V129H51Z" fill="${brass}"/><path d="M62 81v1M62 103v1M62 121v1" stroke-width="7"/>`)}
    <g class="tklid">
      <path d="M13 64V46Q13 10 50 10H170Q207 10 207 46V64Z" fill="var(--wood)"/>
      <path d="M17 32H203" stroke-width="3"/>
      ${both(() => `<path d="M50 58V42Q50 14 35 10H57Q74 13 74 42V58Z" fill="${brass}"/><path d="M60 39v1M53 21v1" stroke-width="7"/>`)}
      <rect x="12" y="54" width="196" height="16" rx="4" fill="${brass}"/>
      ${both(() => `<g class="tkeye"><ellipse cx="20" cy="34" rx="13" ry="17" fill="${pale}" stroke-width="3.6"/><ellipse cx="16" cy="40" rx="5" ry="7" fill="${ink}" stroke="none"/></g>`)}
    </g>
    <path d="M86 57H134V84Q131 99 110 103Q89 99 86 84Z" fill="${pale}"/>
    <path d="M106 79a8 8 0 1 1 8 0l3 12h-14Z" fill="${ink}" stroke-width="2"/>
    <path class="tktongue" d="M98 85H122V112C122 135 98 135 98 112ZM110 86V104" fill="var(--felt-pink)" stroke-width="4"/>
  </g>`;
}

export function cavern() {
  return `<svg class="tkcave" viewBox="0 0 360 250" preserveAspectRatio="none" aria-hidden="true"><g ${outline} stroke-width="3">
    <path d="M0 0V137L42 82L62 128L101 97L177 133L255 82L306 129L345 50L360 66V0Z" fill="var(--felt-blue)" opacity=".23" stroke="none"/>
    <path d="M-5-5V88L19 36L36 60L52 23L75 34L92 12L103 17L138-5M364-5V77L342 41L332 61L312 26L290 42L274 14L252 19L239-5" fill="var(--wall)"/>
    <path d="M-5 174Q180 136 365 174V254H-5Z" fill="var(--stone)"/>
    <path d="M-5 212Q60 199 96 210M185 185L240 183M316 216L370 218M0 231L370 241" stroke="var(--wood)" fill="none"/>
    <path d="M-4 152L6 97L28 120L22 147L38 109L55 122L38 162L8 171ZM310 145L321 94L339 111L336 130L356 104L368 122L358 161L320 159Z" fill="var(--purple)"/>
    <path d="M6 97L16 126L8 171M38 109L41 126L22 156M321 94L331 120L320 159M356 104L355 126L337 156" fill="none" stroke-width="2"/>
    <path d="M92 23L95 34L105 37L95 40L92 50L89 40L79 37L89 34ZM272 48L274 56L282 58L274 60L272 69L270 60L262 58L270 56Z" fill="${pale}" stroke-width="2"/>
  </g></svg>`;
}
