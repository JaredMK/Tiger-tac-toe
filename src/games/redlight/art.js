// A sleepy, two-horned fluffball guarding a moonlit forest trail. The same drawing is
// posed from the attempt clock for the player, an opponent's turn and replays.
import { toonG } from '../../ui/art.js';
import { tokSvg } from '../../ui/thumbs.js';

const ink = 'var(--ink)', white = 'var(--spot)', fur = 'var(--purple)', paper = 'var(--paper)';
const dark = 'color-mix(in srgb,var(--purple) 68%,var(--ink))';
const lilac = 'color-mix(in srgb,var(--purple) 38%,var(--spot))';
const pine = 'color-mix(in srgb,var(--felt-teal) 64%,var(--ink))';
const mint = 'color-mix(in srgb,var(--felt-teal) 60%,var(--glass))';
const both = draw => [-1, 1].map(side => `<g transform="scale(${side} 1)">${draw(side)}</g>`).join('');
const outline = `stroke="${ink}" stroke-linejoin="round" stroke-linecap="round"`;

// Local origin on the monster's centre line at the top of the scene.
const coat = 'M-75 89 Q-79 66-61 52 L-70 50 Q-61 40-45 39 Q-30 26-13 29 L-23 20 Q-5 18 4 27 Q6 14 23 13 L17 28 L29 24 L25 33 Q45 33 57 49 L66 45 L64 56 Q79 69 76 89 L84 84 Q86 95 78 103 Q82 124 58 134 Q15 151-49 138 Q-84 132-79 105 L-88 107 L-82 94 L-87 84Z';
function monster() {
  return `<g transform="translate(160 0)" ${outline} stroke-width="3.5" fill="${fur}">
    <ellipse cx="0" cy="145" rx="100" ry="13" stroke="none" fill="${ink}" opacity=".35"/>
    <g data-rl="body">
      ${both(() => `<path fill="${paper}" d="M44 45 Q68 39 63 12 Q94 37 64 64Z"/>
        <path fill="none" stroke-width="2" d="M61 32 Q68 38 77 36 M55 39 Q63 48 76 47"/>
        <path d="M62 72 Q76 56 98 63 Q94 84 72 86Z"/><path d="M71 78 Q79 66 90 69 Q86 78 71 78" fill="var(--felt-pink)" stroke-width="2"/>`)}
      <path d="${coat}"/>
      <path fill="${dark}" stroke="none" d="M-69 70 Q-76 104-49 108 Q-6 136 48 109 Q70 106 73 74 L74 93 L81 89 L73 102 Q79 127 51 132 Q0 147-54 134 Q-77 126-76 101 L-82 103Z"/>
      <g data-rl="belly">
        <path d="M-48 126 C-52 83 48 81 49 126 Q48 145 0 145 Q-46 143-48 126Z" fill="${lilac}" stroke-width="2.6"/>
        <path d="M-8 130 q7 5 16 0 M-32 120 l3 -3 m3 4 3 -4" fill="none" stroke="${dark}" stroke-width="2"/>
      </g>
      ${both(() => `<path fill="${dark}" stroke="none" d="M56 69 q-3-8 6-9 q8 4 2 10Z M65 76 q-1-6 5-4 q4 5-5 4Z"/>
        <ellipse cx="47" cy="85" rx="11" ry="5" fill="var(--felt-pink)" stroke="none"/>
        <path d="M43 86l2 -3 m4 3 2 -3" stroke-width="1.5"/>
        <path d="M25 40 q7-6 15 0" fill="none" stroke-width="4"/>
        <path d="M16 82 C13 99 28 95 28 81" fill="${paper}" stroke-width="2.5"/>
        <path d="M7 84 Q17 87 25 81 Q30 77 34 81" fill="none"/>`)}
      <path d="M-13 76 Q-17 91 0 103 Q16 99 13 76Z" fill="${ink}"/>
      <path d="M-8 91 Q1 85 9 93 Q1 107-8 91Z" stroke="none" fill="var(--felt-pink)"/>
      <g data-rl="nose">
        <path fill="${dark}" d="M-17 75 C-16 60 14 58 18 73 C19 90-15 90-17 75Z"/>
        <path d="M-8 76 l1 2 M6 76 l-1 2" stroke-width="4"/>
      </g>
      ${both(side => `<g transform="translate(30 61)">
        <path data-rl="lid${side}" d="M-14 0 Q0 14 16 -2 M12 1l6 2" fill="none" stroke-width="5"/>
        <g data-rl="eye${side}" opacity="0">
          <ellipse rx="20.5" ry="22" fill="${white}"/>
          <ellipse cx="-4" cy="4" rx="9" ry="12" fill="${ink}" stroke="none"/>
          <circle cx="-7" cy="-1" r="3.5" fill="${white}" stroke="none"/>
        </g>
      </g>`)}
      ${both(() => `<path d="M69 86 Q70 105 39 101 Q20 97 21 110 Q25 123 45 120 Q72 121 78 103" stroke-width="3"/>
        <path fill="none" d="M33 110q-2 6 3 9 m8-8q-1 7 3 9" stroke-width="2.5"/>`)}
    </g>
    ${both(() => `<g transform="translate(70 129) rotate(25)">
      <path d="M-24 0 Q-23-21-13-21 Q-1-34 10-24 Q26-25 27-6 Q29 23 6 24 Q-22 26-24 0Z"/>
      <g stroke-width="2" fill="${lilac}">
        <ellipse cx="2" cy="6" rx="13" ry="10"/>
        <circle cx="-11" cy="-9" r="4"/><circle cy="-14" r="5"/><circle cx="12" cy="-10" r="4"/>
      </g></g>`)}
    <g data-rl="snort" opacity="0" stroke-width="3" fill="${white}">
      <path d="M-11 76 q-12 -5-14 4 q-11-1-8 8 q5 10 14 1 q-1-10 8-13Z M12 76 q10-4 14 3 q9-2 9 6 q-2 11-13 6 q0-11-10-15Z"/>
    </g>
    <g data-rl="sleep" fill="none" stroke-width="4" stroke="${white}">
      ${[0,1,2].map((n) => `<path data-rl="z${n}" transform="translate(${83+n*16} ${54-n*15}) rotate(${n*8-22})" d="M0 0 h10 l-10 11 h11"/>`).join('')}
    </g>
    <g data-rl="alert" fill="var(--glass)" opacity="0" stroke-width="2">
      ${both(() => `<path d="M84 57l13-26 8 8 19-12-13 21-9-5Z M88 59l34-4-5 8Z"/>`)}
    </g>
  </g>`;
}

function forest() {
  const trees = [[0,41,1.3],[48,71,.88],[239,88,.6],[281,73,.9],[320,29,1.45]];
  const stars = [[13,18],[72,23],[86,47],[107,11],[208,29],[246,10],[273,60],[296,18],[311,35],[18,76]];
  return `<g ${outline} stroke-width="2.5">
    <path fill="var(--felt-blue)" stroke="none" d="M0 0H320V180H0Z"/>
    <g stroke="none" fill="var(--glass)">
      <path d="M48 12a22 22 0 1 0 19 32Q33 47 48 12Z"/>
      ${stars.map(([x,y],i) => i%3 ? `<circle cx="${x}" cy="${y}" r="1.7"/>` : `<path transform="translate(${x} ${y})" d="M0-7L2-2L6 0L2 2L0 7L-2 2L-6 0L-2-2Z"/>`).join('')}
    </g>
    <path fill="var(--wall)" d="M-3 106Q45 79 117 111Q203 68 323 85V166H-3Z"/>
    ${trees.map(([x,y,s]) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${pine}" d="M0 0L-22 40l12-4-21 35 13-4-19 32H37L20 66l12 4-23-34 15 5Z"/>`).join('')}
    <path fill="var(--felt-teal)" d="M-3 115Q6 97 24 113Q35 86 57 116Q75 106 87 129H233Q253 100 269 120Q286 89 300 116Q309 105 324 114V434H-3Z"/>
    <g transform="translate(160 0)">
      ${both(() => `<path fill="${mint}" d="M55 138Q64 117 92 131Q110 112 133 133Q151 117 165 127V437H7Z"/>
        <path fill="none" stroke="${pine}" stroke-width="3" d="M140 156l4 4 5-8 M117 230l5 5 4-6 M144 277l4 5 6-8 M130 342l5 6 7-10 M147 397l4 6 5-9"/>
        <path fill="${pine}" stroke="none" d="M101 190l7 2-3 2-8-2Z M149 211l4 3-11 1Z M122 271l8 3-3 2-9-2Z M138 368l10-3 3 4Z"/>`)}
    </g>
  </g>`;
}
function track() {
  return `<g ${outline} stroke-width="3" transform="translate(160 0)">
    <path fill="var(--panel-2)" d="M-71 143H71L136 435H-136Z"/>
    <path fill="none" stroke="var(--muted)" stroke-dasharray="11 10" stroke-width="2.6" d="M0 192V392"/>
    ${both(() => `<path fill="var(--paper)" d="M67 143H76L143 435H129Z"/>
      <path stroke="var(--stone)" fill="none" stroke-width="4" d="M31 236l10-7 10 7 m-12 55 9-8 11 8 m-15 57 10-8 12 8"/>
      <path d="M90 191H109" stroke-width="5"/>
      <path d="M100 175L103 140L144 149L101 165" fill="var(--glass)"/>
      <path d="M103 141L120 145V152H102L101 164L120 157V152H134L144 149L120 145V152" fill="${ink}" stroke="none"/>
      <path d="M103 140L100 190" stroke-width="4"/>
      ${[0,1,2,3,4].map(i=>`<path d="M${78+i*9} ${193+i*40}h${9+i*.5}l5 20h-${9+(i+1)*.5}Z" fill="var(--wall)" stroke-width="1.7"/>`).join('')}
    `)}
    <path fill="${white}" d="M-84 172H84L88 190H-88Z"/>
    <path stroke-dasharray="9 9" stroke-width="9" stroke-linecap="butt" d="M-81 176.5H81 M-72 185.5H86 M-86 185.5h5"/>
    <path fill="none" stroke-width="4" d="M-120 395H120"/>
    <path stroke="var(--paper)" stroke-width="6" d="M-117 389H117"/>
  </g>`;
}
const clamp = n => Math.min(1, Math.max(0, n || 0));
const pos = (side, f) => `translate(${160+(side === 'X' ? -1 : 1)*(59-18*f)} ${395-206*f}) scale(${.64-.18*f})`;
// After crossing the line, skirt the monster's feet, pass behind it and
// disappear into the forest. Reuse the same accessorized runner in both layers.
const escapePos = (side, f) => `translate(${160+(side === 'X' ? -1 : 1)*(41*(1-f)+64*Math.sin(Math.PI*f))} ${189-150*f}) scale(${.46-.24*f})`;
function runner(p) {
  return `<g data-rl="${p}" transform="${pos(p,0)}">
    <ellipse cy="-1" rx="50" ry="10" fill="${ink}" opacity=".24"/>
    <g data-rl="step${p}" class="pc p${p}" transform="translate(-50 -98)">${toonG(p)}</g>
  </g>`;
}
export function scene() {
  return `<svg class="rl-scene" viewBox="0 0 320 430" aria-hidden="true">
    <rect x="3" y="5" width="317" height="425" rx="14" fill="${ink}"/>
    <defs><clipPath id="rl-clip"><rect x="1" y="1" width="318" height="427" rx="13"/></clipPath></defs>
    <g transform="scale(.99)" clip-path="url(#rl-clip)">
    ${forest()}${track()}<g data-rl="behind"></g>${monster()}<g data-rl="runners">${runner('X')}${runner('O')}</g>
    <g data-rl="shade" fill="${ink}" opacity="0">
      <path fill-rule="evenodd" d="M0 0H320V430H0Z M160 7Q15 0 13 216Q11 422 160 421Q309 421 307 216Q302 1 160 7Z"/>
      <path fill-rule="evenodd" opacity=".48" d="M0 0H320V430H0Z M160 20Q33 23 34 216Q30 402 160 402Q290 401 286 216Q288 22 160 20Z"/>
    </g>
    </g>
    <rect x="1.5" y="1.5" width="314" height="423" rx="13" fill="none" stroke="${ink}" stroke-width="3"/>
  </svg>`;
}

// Cache the poseable parts for the lifetime of the drawing. Keep gear, blinks and
// all static scenery in place when animating the strides and the monster's face.
const parts = new WeakMap();
export function paint(svg, { X, O, escapeX = 0, escapeO = 0, mover, walking, fake, scare, wake, tension, caught, t = 0 }) {
  let g = parts.get(svg);
  if (!g) {
    g = Object.fromEntries(Array.from(svg.querySelectorAll('[data-rl]'), el => [el.dataset.rl, el]));
    parts.set(svg, g);
  }
  const set = (name, attr, v) => {
    if (g[name].getAttribute(attr) !== String(v)) g[name].setAttribute(attr, v);
  };
  const transform = (name, v) => set(name, 'transform', v);
  const show = (name, v) => set(name, 'opacity', v);
  const step = Math.sin(t/72), w = clamp(wake), f = clamp(scare) * (1-w);
  for (const p of ['X', 'O']) {
    const escape = clamp(p === 'X' ? escapeX : escapeO);
    const stride = mover === p && (walking || escape > 0 && escape < 1) ? step : 0;
    const bump = mover === p && caught ? Math.sin(t/38) * 5 : 0;
    const layer = escape >= .45 ? g.behind : g.runners;
    if (layer?.appendChild && g[p].parentNode !== layer) layer.appendChild(g[p]);
    transform(p, escape ? escapePos(p, escape) : pos(p, clamp(p === 'X' ? X : O)));
    show(p, escape > .85 ? (1-escape)/.15 : 1);
    transform('step'+p, `translate(${bump} ${-48-9*Math.abs(stride)}) rotate(${6*stride+bump}) translate(-50 -50)`);
  }
  const breath = (1-w)*Math.sin(2*Math.PI*t/1280);
  const shift = fake === 'shuffle' ? 9*f : fake === 'twitch' ? 6*f*Math.sin(t/21) : 0;
  transform('body', `translate(${shift} ${-3*breath-w*6}) rotate(${shift*.6} 0 138)`);
  transform('belly', `translate(0 145) scale(${1+breath*.04} ${1+breath*.11}) translate(0 -145)`);
  const puff = fake === 'snort' ? f : 0;
  transform('nose', `translate(0 75) scale(${1+.25*puff+breath*.05}) translate(0 -75)`);
  show('snort', puff);
  show('sleep', 1-w);
  show('alert', clamp(3*w-1));
  show('shade', .24*clamp(tension));
  for (const side of [-1,1]) {
    const eye = Math.max(w, fake === 'eye' && side === 1 ? .54*f : 0);
    show('lid'+side, eye < .07 ? 1 : 0);
    show('eye'+side, eye < .07 ? 0 : 1);
    transform('eye'+side, `scale(1 ${eye})`);
  }
  for (let i = 0; i < 3; i++) {
    const z = (t/1900+i/3)%1;
    transform('z'+i, `translate(${82+z*51} ${53-z*40+3*Math.sin(z*7)}) rotate(${-23+z*33}) scale(${.67+z*.85})`);
    show('z'+i, clamp(Math.min(z,1-z)*8));
  }
}

// A side-on view for a small square. Positions use the full width of each lane.
export function miniature(X, O) {
  return `<svg viewBox="0 0 160 94" aria-label="Red Light Green Light, X ${Math.floor(100*clamp(X))}%, O ${Math.floor(100*clamp(O))}%" role="img" style="width:94%;height:96%;display:block">
    <g fill="none" ${outline} stroke-width="3">
      <path d="M17 26H98M17 69H98" stroke="var(--muted)" stroke-dasharray="4 6"/>
      <path d="M100 6V88" stroke-width="4"/>
      <path d="M99 10L110 15L99 20Z" fill="${ink}"/>
    </g>
    <g transform="translate(129 20) scale(.36)" ${outline} stroke-width="7" fill="${fur}">
      ${both(() => `<path fill="${paper}" d="M44 45Q68 39 63 12Q94 37 64 64Z"/>`)}
      <path d="${coat}"/>
      <path fill="${lilac}" d="M-51 121C-50 79 49 79 51 121Q5 159-51 121Z"/>
      <path fill="none" d="M-53 60q16 17 33 0M20 60q16 17 33 0" stroke-width="10"/>
      <ellipse cy="79" rx="12" ry="14" fill="${ink}"/>
    </g>
    ${tokSvg('X',18+66*clamp(X),26,16)}${tokSvg('O',18+66*clamp(O),69,16)}
  </svg>`;
}
