// A 100 × 100 illustration inside the celebration's own SVG. A different silhouette
// for each prize. Paper, copper and pink stand in for gold and rubies on the player-coloured board.
const ink = 'var(--line)', ivory = 'var(--panel)', white = 'var(--spot)', cream = 'var(--bg)',
  copper = 'var(--wood)', brown = 'var(--wood-2)', lilac = 'var(--purple)', blue = 'var(--felt-blue)',
  pink = 'var(--felt-pink)', green = 'var(--green)', mint = 'var(--felt-teal)', ice = 'var(--glass)', sea = 'var(--sea-2)';
const path = (f, d, sw = 3.5) => `<path fill="${f}" d="${d}" stroke-width="${sw}"/>`;
const line = (d, sw = 2.7) => path('none', d, sw);
const dot = (x, y, r, f = ink, sw = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke-width="${sw}"/>`;
const oval = (x, y, rx, ry, f, sw = 3.5) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" stroke-width="${sw}"/>`;
const box = (x, y, w, h, r, f, sw = 3.5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke-width="${sw}"/>`;
const at = (x, y, s, contents, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${contents}</g>`;
const gleam = (x, y, s = 1) => at(x, y, s, path(white, 'M0-12 Q2-1 9 0 Q2 1 0 12 Q-2 1-9 0 Q-2-1 0-12Z', 2));
const star = (x, y, s, f) => at(x, y, s, path(f, 'M0-22 7-7 23-5 11 6 14 22 0 14-14 22-11 6-23-5-7-7Z'));
const eyes = (x, y, w) => dot(x-w, y, 3) + dot(x+w, y, 3);
const face = (x, y, w) => eyes(x, y, w) + at(x, y, 1, line('M-4 4Q0 10 4 4'));
const label = (y, size, words, color = ink) => `<text x="50" y="${y}" stroke="none" fill="${color}" text-anchor="middle" style="font-family:var(--font-display);font-size:${size}px">${words}</text>`;
const art = {};
export function prizeArt(id) {
  const draw = Object.hasOwn(art, id) && art[id];
  return draw ? `<g stroke="${ink}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">${draw()}</g>` : '';
}

// Gems and heirlooms
const gem = (f = sea, light = ice) => path(f, 'M-34-8-18-24H18L34-8 0 29Z')
  + path(light, 'M-34-8-18-24H18L34-8Z', 2.5) + line('M-18-24-12-8 0-24 12-8 18-24M-12-8 0 29 12-8', 2.4);
art.pearls = () => {
  const pearl = (x,y,r) => dot(x,y,r,ice,2.6) + dot(x-2,y-2,r*.34,white);
  return [[43,14],[56,14],[30,18],[69,18],[19,29],[80,29],[13,44],[86,44],[15,60],[84,60],[23,73],[76,73],[35,82],[64,82],[50,86]]
    .map(([x,y],i) => pearl(x,y,6+i*.29)).join('') + gleam(32,47) + gleam(56,68,.7);
};
art.diamonds = () => at(29,36,.66,gem(lilac,ivory),-16) + at(76,30,.54,gem(mint,ice),19) + at(54,63,1.02,gem(),9) + gleam(29,54);
art.gold = () => path(brown,'M6 62 20 34 73 22 93 54 91 67 24 83 6 73Z')
  + path(copper,'M20 34 73 22 85 34 32 49Z') + path(cream,'M20 34 73 22 78 30 29 43Z',2.5)
  + path(copper,'M32 49 85 34 93 64 24 83Z') + at(0,15,1,label(63,14,'999',ivory),-15) + gleam(20,31) + gleam(84,21,.8);
const bill = (f) => box(-36,-17,72,34,3,f) + box(-29,-10,58,20,4,'none',2) + dot(0,0,12,ivory,2) + line('M4-5C-3-9-8-2 0 0S4 9-4 5M0-9V9',2.5);
art.cash = () => at(48,69,1,bill(green),-10) + at(51,54,1.07,bill(mint),11) + at(50,36,1.1,bill(green),-12) + gleam(78,14,.9);
art.crown = () => path(copper,'M10 30 31 50 50 15 70 50 90 30 81 78 19 78Z') + box(17,70,66,13,5,cream)
  + dot(10,29,6,ivory,3)+dot(50,15,7,pink,3)+dot(90,29,6,ivory,3)
  + path(lilac,'M50 39 60 52 50 65 40 52Z') + dot(27,60,4,ice,2)+dot(73,60,4,ice,2);
art.ruby = () => at(49,50,1.14,gem(pink,ivory),-12) + gleam(21,35) + gleam(81,64,.8);
art.ring = () => dot(49,59,31,copper,4)+dot(49,59,20,'none',3)+dot(49,59,18,ivory) + at(54,27,.72,gem(),10)+gleam(23,59,.8);
art.watch = () => dot(50,15,10,'none',4)+box(42,21,16,11,3,copper)+dot(50,58,35,copper,4)+dot(50,58,28,ivory,3)
  + line('M50 35V38 M50 78V81M26 58H30M70 58H74 M37 49 50 58 59 42',4) + dot(50,58,4,blue,2);
art.emerald = () => at(50,50,1,path(green,'M-29-28-16-40H16L29-28V28L16 40H-16L-29 28Z')
  + box(-17,-28,34,56,6,mint,2.5)+line('M-16-26-27-29M-15-26-17-38M16-26 27-29M15-26 17-38M-16 26-27 29M-15 26-17 38M16 26 27 29M15 26 17 38',2),18)+gleam(28,27);
art.goblet = () => path(copper,'M41 50H59V72Q61 80 75 82V89H25V82Q40 80 41 72Z')
  + path(copper,'M17 20H83Q80 61 50 61Q20 61 17 20Z') + oval(50,20,33,8,brown) + path(pink,'M50 30 60 42 50 54 40 42Z',3) + gleam(77,22);
art.scepter = () => at(50,50,.87,box(-5,-9,10,58,5,copper)+box(-11,-11,22,10,4,cream)+star(0,-26,1.02,lilac)+dot(0,-25,7,ice,3),34)+gleam(84,19);
art.vase = () => path(ice,'M35 13H65Q55 28 68 37Q94 57 62 87H38Q6 57 32 37Q45 28 35 13Z')
  + box(32,10,36,8,3,blue) + box(33,84,34,7,2,blue) + path(blue,'M24 49Q50 57 76 49L75 61Q50 71 25 61Z',2)
  + path(blue,'M33 37Q50 42 67 37L61 30Q50 33 39 30Z',2)+star(50,58,.54,ivory);
art.brooch = () => Array.from({length:8},(_,i)=>at(50,50,1,oval(0,-21,11,20,i%2?pink:lilac,3),i*45)).join('')
  + dot(50,50,19,copper,3)+dot(50,50,13,ice,3)+gleam(47,45,.9);
art.meteor = () => path(blue,'M9 37 28 11 72 11 91 37 73 79 50 94 27 79Z')
  + path(lilac,'M9 37 28 11 72 11 91 37 50 94Z',2.7) + path(ice,'M28 11H72L50 33Z',2)
  + star(50,44,1.23,ivory)+gleam(78,20,1.15)+gleam(17,72,.94);

// The odd stuff
art.steak = () => path(brown,'M12 50Q13 24 54 18C86 14 98 40 86 65Q78 85 58 77C37 68 41 92 20 79Q8 72 12 50Z')
  + path(ivory,'M11 45Q16 19 54 15C86 12 98 37 86 59Q78 77 58 68C37 60 41 83 20 72Q6 65 11 45Z')
  + path(copper,'M18 45Q26 23 56 22C83 20 91 42 79 58Q76 65 58 61Q44 57 32 66Q11 71 18 45Z',2)
  + oval(64,40,11,9,ivory,2.6)+dot(64,40,4,pink,2) + line('M32 38 26 54M43 33 36 54M50 39 45 51',3);
art.player = () => at(47,50,1,box(-26,-40,52,80,7,ivory)+box(-19,-33,38,28,3,ice,2.5)
  + line('M-3-17V-24L8-26V-18',3)+dot(-6,-16,4)+dot(5,-17,4)+dot(0,16,15,lilac,2.5)+dot(0,16,6,white,2),-10)
  + path(ink,'M81 45V21L92 17V23L85 26V45Z',1)+oval(78,46,7,5,ink,0);
art.duck = () => path(copper,'M20 58C39 50 56 70 76 48L92 40Q96 88 51 88Q8 89 20 58Z')
  + dot(40,38,23,cream,3.6)+path(copper,'M25 40 6 37Q5 54 29 51Z',3)+dot(33,32,4)+dot(32,31,1.4,white)
  + path(cream,'M45 65Q56 72 76 60Q73 82 50 77Q41 75 45 65Z',3);
const sock = () => path(ivory,'M-14-39H15V13Q16 33-2 39L-28 44C-43 45-47 23-33 18L-15 11Z')
  + box(-18,-40,36,12,3,sea,3)+path(blue,'M-41 25Q-25 25-26 43Q-41 47-41 25Z',2.5)
  + path(mint,'M-14-21H14V-11H-14Z',2.3)+line('M14 10Q-5 10 2 36',2.5);
art.sock = () => at(59,49,.9,sock(),15);
art.burrito = () => at(50,50,.95,box(-22,-35,44,76,14,cream)+oval(0,-29,22,12,copper)
  + dot(-9,-33,7,green,2)+dot(7,-29,8,pink,2)+dot(0,-37,5,ivory,2)
  + path(ivory,'M-21-26Q0-10 21-26Q1-4 19 27L-19 32Z',2.5)
  + path(ice,'M-24-2 24 9 21 34Q20 41 9 42H-7Q-22 42-22 29Z',3)
  + line('M-21 11-2 23-11 34M22 18 9 31 14 36',2.4),33);
art.cat = () => path(copper,'M17 42 17 11 37 27Q51 24 63 27L83 11V42C105 94-6 95 17 42Z')
  + path(pink,'M23 34 23 23 30 30M77 34 77 23 70 30',2) + oval(34,48,7,9,ivory,2.7)+oval(66,48,7,9,ivory,2.7)+eyes(50,48,15)
  + path(pink,'M44 56H56L50 62Z',2) + line('M50 62Q46 70 39 65M50 62Q54 70 61 65M28 59 6 54M29 65 8 69M72 59 94 54M71 65 92 69M41 28 43 36M50 27V38M59 28 57 36');
const bread = () => path(copper,'M-21 22V-5C-43-23 1-37 20-23Q34-17 21-5V22Z')+path(cream,'M-15 16V-8C-32-21 4-28 17-17Q23-13 15-8V16Z',2.4);
art.toaster = () => at(43,34,.94,bread(),-13)+box(12,38,69,45,10,sea)+box(21,80,12,8,2,ink)+box(62,80,12,8,2,ink)
  + line('M23 45H60M81 62H91M70 50V70',4)+box(84,55,10,10,3,pink,2.5)+face(41,60,12);
const cup = f => line('M24 20H10Q9 45 34 46M76 20H90Q91 45 66 46',6)
  + path(f,'M22 14H78Q76 50 56 55V64H44V55Q24 50 22 14Z')+box(19,11,62,9,4,ivory,3)
  + box(16,63,68,27,4,ivory);
art.participation = () => cup(lilac)+star(50,35,.54,pink)+label(83,16,'I TRIED');
art.champ = () => cup(copper)+label(47,24,'#1')+label(75,11,'KEY')+label(86,11,'GUESSER');
const chest = () => path(copper,'M9 48V27Q10 12 25 12H75Q90 12 91 27V48Z')+box(14,20,72,25,6,brown)+box(10,49,80,38,6,copper)
  + box(17,50,9,37,1,cream,2)+box(74,50,9,37,1,cream,2)+box(40,49,20,21,4,cream,3)+dot(50,57,4)+line('M50 57V64');
art.chest = () => chest() + at(26,15,.48,chest());
art.hotdog = () => at(50,50,.93,box(-26,-40,46,80,21,cream)+box(-11,-45,22,90,11,copper)
  + path(cream,'M12-39C34-29 30 42 10 39Q3 35 10 19Q14 11 10-22Q5-39 12-39Z',3)
  + '<path fill="none" stroke="var(--panel)" d="M-2-32C-20-21 16-20 0-9S14 3 0 13S12 23-1 32"/>',45);
art.ticket = () => at(50,49,.94,path(mint,'M-43-25H43V-7Q30 0 43 7V25H-43V7Q-30 0-43-7Z') +
  box(-29,-16,58,32,4,ivory,2.6) + at(-50,-3,1,label(11,22,'777')) + line('M-32-24V-20M32 20V24'),-22)+gleam(75,15,.8);
art.plant = () => path(green,'M49 61C21 60 7 34 10 26Q34 22 44 41Q32 19 49 6Q69 20 55 45Q70 20 91 25Q86 56 49 61Z')
  + line('M50 57V23M50 56 25 37M50 56 74 37')+path(copper,'M25 58H75L67 91H33Z')+box(20,53,60,11,3,cream)+face(50,74,11);
art.boot = () => path(brown,'M36 13H80L75 80H13Q8 59 26 56L39 51Z') +box(32,10,51,14,5,copper)
  +path(ink,'M10 76H77V88H55V83H40L36 87H10Z',2)+box(35,31,20,8,3,cream,2)+box(36,43,19,8,3,cream,2)+line('M24 58Q34 61 32 75');
art.fish = () => path(blue,'M26 32 46 12Q58 14 62 33M34 67 59 82 63 65M67 50 92 23 88 53 93 79Z')
  + oval(40,49,33,24,mint)+path(ice,'M33 26Q50 45 33 72C-2 67-3 30 33 26Z',3)
  +dot(22,44,6,white,2)+dot(21,44,3)+line('M9 55Q19 60 23 54M52 43Q42 50 53 56L63 45Z');
art.bowling = () => dot(50,50,41,blue,4) + [[32,36],[54,29],[51,53]].map(([x,y])=>dot(x,y,7,lilac,2)+dot(x+1,y+1,5)).join('') +gleam(76,36,.8);

art.sandwich = () => at(50,63,1,bread()) + box(17,47,66,17,7,pink) + path(green,'M15 38H85Q96 58 77 52Q66 67 52 53Q43 65 28 55Q6 57 15 38Z') + at(50,31,1,bread());
const slipper = () => sock() + box(-44,28,60,16,6,brown)+path(blue,'M-38 21-24 15-14 32-28 34ZM-16 13-2 12 3 31-9 32Z',3);
art.sandals = () => at(36,42,.69,slipper(),-9) + at(76,54,.77,slipper(),8);
art.banana = () => path(cream,'M8 61Q60 78 68 24L65 12 76 10 79 21Q107 56 69 76Q29 94 8 67Z')
  + path(copper,'M8 67Q70 85 78 24L81 25Q86 77 35 81Q16 78 8 67Z',2.4)+box(6,59,8,9,2,brown,2)+line('M66 16 76 14',4);
art.grape = () => line('M48 48Q42 20 64 9',5)+path(green,'M50 22Q18 4 14 21Q29 43 50 22Z')+oval(52,60,26,30,lilac)+face(52,62,12)+gleam(39,44,.62);
art.bear = () => oval(50,64,23,26,copper)+oval(50,67,14,17,cream,2)+oval(25,59,10,17,copper)+oval(75,59,10,17,copper)
  +[24,76].map(x=>dot(x,19,13,copper,3)+dot(x,19,7,pink,2)+dot(x,80,13,copper,3)+dot(x,80,7,cream,2)).join('')
  + oval(50,32,29,24,copper)+eyes(50,28,12)+oval(50,42,13,10,ivory,2)+oval(50,38,6,4,ink,0)+line('M50 42V45');
art.tape = () => at(50,50,1,box(-42,-28,84,56,5,blue)+box(-34,-17,68,32,3,ink)+box(-14,-14,28,26,1,ivory,1)
  +dot(-24,-1,8,ice,1)+dot(24,-1,8,ice,1)+dot(-24,-1,4)+dot(24,-1,4)+at(-50,0,1,label(4,12,'VHS'))+line('M-34 22H34M-33-23H33'),-17);
art.disco = () => line('M50 4V19',5)+dot(50,55,37,ice,4)+path(lilac,'M14 55Q48 49 87 55L84 69Q50 64 17 69Z',2)
  +path(mint,'M34 21Q24 56 35 88L49 92V18Z',2)+path(sea,'M49 18 66 22Q74 55 66 88L49 92Z',2)
  +line('M17 40Q50 30 83 40M14 55Q48 49 87 55M17 69Q50 64 84 69',2.4)+gleam(29,31,1.1)+gleam(76,64);
art.pickle = () => path(green,'M44 17C75-7 96 55 61 83Q39 102 21 82Q12 70 33 54Q46 46 38 35Q33 23 44 17Z')
  + face(56,35,10) + line('M58 52 59 55M37 71 39 75M51 68 53 72M54 17 58 17',4);
art.pizza = () => at(50,50,.81,path(cream,'M-35-28 0 45 35-28Z')+path(copper,'M-37-26Q0-41 37-26L41-37Q0-54-41-37Z')
  +dot(-12,-14,8,copper,2)+dot(9,1,6,copper,2)+dot(-2,20,5,copper,2)+dot(12,-20,6,green,2),25);
art.cone = () => path(copper,'M26 41H74L50 93Z') + line('M34 58 64 49M40 70 62 62M35 43 58 75M51 45 64 60',2)
  + path(pink,'M20 37C19 5 77-9 81 37C97 48 72 65 66 51Q53 63 43 51Q31 60 24 51Q10 50 20 37Z')
  + face(49,32,13)+dot(57,12,7,lilac,3);
art.ufo = () => path(mint,'M15 54Q20 94 80 76L90 54Z') + oval(50,55,44,17,lilac)
  + path(ice,'M21 48C21 5 79 5 79 48Q50 61 21 48Z') + dot(50,37,14,green,3)+face(50,36,7)
  + [20,40,60,80].map((x,i)=>dot(x,i===0||i===3?56:62,5,white,2)).join('');
art.dino = () => path(lilac,'M18 47 19 25 34 34 38 12 49 29 61 9 68 28 78 16 79 36Z')
  + path(mint,'M7 41Q23 57 39 37Q64 10 85 34Q93 44 91 55Q86 68 67 61L68 84H54L52 72H37L33 84H20L22 62Q10 58 7 41Z')
  +dot(67,38,7,ivory,2.4)+dot(68,39,3)+line('M91 50H75L79 58M27 55 30 52M40 56 43 53',3);
art.mug = () => line('M25 46C0 36 4 76 29 70',8) + path(lilac,'M22 39H86Q86 91 54 90Q22 90 22 39Z')
  +oval(54,38,32,8,brown)+line('M37 24Q28 17 38 9M56 24Q47 17 57 9M74 24Q65 17 75 9') +face(54,63,15);
art.brush = () => at(45,49,.85,box(-10,-45,13,92,6,mint)+box(1,-44,19,31,3,ivory,3)+line('M11-36H20M11-29H20M11-22H20')
  +path(sea,'M21-44Q31-55 31-28Q31-15 21-13Z',2.7),37);
art.snail = () => path(mint,'M6 71Q59 74 63 48Q72 28 86 46Q96 70 72 81Q39 92 6 71Z')
  +line('M71 43 66 24M82 43 86 22',4)+dot(66,24,7,ivory,2.8)+dot(86,22,7,ivory,2.8)+dot(66,25,3)+dot(86,23,3)
  +line('M72 52Q77 59 82 52')+dot(35,50,26,pink,3.5)+line('M31 74C7 65 19 29 41 36C60 43 47 67 35 58Q29 53 34 48',4);

