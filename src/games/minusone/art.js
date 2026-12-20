// Original inked gloves, drawn fingers-up. Rotate the whole drawing to face an opponent.
// Only the cuff takes the owner's colour. A closed mystery glove is always the same
// silhouette, including when one player has already thrown.
const art = {
  r: `<path d="M18 64Q5 56 7 38L8 27Q9 14 20 16Q25 9 35 13Q43 10 49 17Q62 16 62 29L61 45Q60 60 49 66Z"/>
    <path d="M20 17L20 30M35 14L34 29M49 17L47 31M61 35Q48 41 30 35" fill="none"/>
    <path d="M7 47Q5 31 15 31L33 33Q42 35 38 43Q35 49 22 47Q28 51 28 56"/>
    <path class="mohi" d="M13 24L15 21M25 20L28 18M40 19L42 19"/> `,
  p: `<path d="M18 65Q12 61 3 41C0 34 6 29 11 33L18 40L12 16C10 8 19 5 23 12L28 29L26 8C26 0 36 0 37 8L39 28L43 10C45 3 55 6 54 14L50 32L56 20C59 14 68 18 66 26L59 52Q57 61 48 66Z"/>
    <path fill="none" d="M18 40Q29 42 31 54M28 38Q39 34 47 40"/>
    <path class="mohi" d="M32 10L33 18M48 13L47 17"/> `,
  s: `<path d="M17 65Q7 57 8 43L12 38L6 12C4 3 15 0 19 8L30 31L40 7C44 -1 55 3 53 12L47 33Q53 31 57 36Q64 36 62 49Q61 60 49 66Z"/>
    <path d="M47 33Q33 30 35 44Q36 53 47 49Q56 54 61 46M48 39L47 48"/>
    <path d="M9 51Q4 34 16 34L32 37Q40 40 36 47Q34 51 23 50L28 55"/>
    <path class="mohi" d="M12 12L14 19M46 9L43 17"/> `
};
const mystery = '<path class="moquestion" d="M25 29Q27 22 35 23C47 23 48 35 40 38Q34 40 34 44M34 53L34 54" stroke-width="6" fill="none"/>';
export function glove(k, side) {
  return `<svg class="moglove" aria-hidden="true" viewBox="0 0 70 84" fill="var(--card)" stroke="var(--ink)" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round">
    <g${!k ? ' fill="var(--glass)"' : ''}>${k ? art[k] : '<path d="M18 65Q7 58 7 42V32Q7 14 24 14H45Q62 14 62 31V44Q62 59 49 66Z"/>' + mystery}</g>
    <rect x="12" y="63" width="44" height="17" rx="6" fill="var(--${side === 'computer' ? 'muted' : side === 'X' ? 'x' : 'o'})"/>
    <path d="M14 73H54" opacity=".28" stroke-width="2"/>
    <path d="M20 68H26" class="mohi"/>
  </svg>`;
}
