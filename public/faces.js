// Draws a captain from eight choices: body, skin, hair, hair colour, beard, hat, mark, colours.
// Hard planes of light and shade, a low brow, and a face half in shadow.
const INK = '#22150f';
export const SKINS = ['#efc4a4', '#e0a982', '#cf9264', '#b5784a', '#965c37', '#77462b', '#593322', '#41251b'];
export const DYES = ['#26232e', '#4a2b1c', '#7c3a1e', '#b8451f', '#dca845', '#cfcabf', '#8a2342', '#22757c'];
export const COATS = [['#8c2328', '#24222b', '#22384a'], ['#24456c', '#24222b', '#5e2226'], ['#34323e', '#8c2328', '#3f5030'], ['#285e48', '#4a2d1d', '#48284f'], ['#64307a', '#24222b', '#1f5058'], ['#96642a', '#4a2d1d', '#22345a'], ['#d8cba8', '#34323e', '#702226'], ['#187078', '#6a2c1a', '#322840']];
const EYES = ['#5fd0c8', '#e0a030', '#7fb4e8', '#8fc060', '#c87838'];
const mix = (a, b, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const lo = (c, k) => mix(c, '#1a0c1c', k), hi = (c, k) => mix(c, '#ffeecb', k);
const q = (d, c, sw = 2.6) => `<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`, f = (d, c, x = '') => `<path d="${d}" fill="${c}" ${x}/>`, l = (d, c, sw) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
const rope = (d, c, sw = 7) => l(d, INK, sw + 3) + l(d, c, sw) + l(d, hi(c, 0.22), sw * 0.3);
const bead = (x, y, c = '#f2b632') => `<rect x="${x - 4}" y="${y - 2.5}" width="8" height="5" fill="${c}" stroke="${INK}" stroke-width="1.6"/>`, ball = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${INK}" stroke-width="2.4"/>`;
const plait = (x, y0, n, c, lean = 0) => Array.from({ length: n }, (_, i) => q(`M${x - 6 + i * lean} ${y0 + i * 9}q6 -6 12 0q0 9 -6 11q-6 -2 -6 -11z`, i % 2 ? c : hi(c, 0.16), 2)).join('') + bead(x + n * lean, y0 + n * 9 + 1);
const HEAD = ['M38 46Q36 66 43 81L54 97Q60 101 66 97L77 81Q84 66 82 46Q80 27 60 27Q40 27 38 46z', 'M35 46Q33 68 37 83L48 98Q60 105 72 98L83 83Q87 68 85 46Q83 26 60 26Q37 26 35 46z', 'M37 46Q35 67 41 82L51 97Q60 103 69 97L79 82Q85 67 83 46Q81 26 60 26Q39 26 37 46z'];

export function drawFace(spec) {
  const [body, sk, hair, dy, beard, hat, mark, co] = spec.split('-').map(Number), skin = SKINS[sk], dye = DYES[dy], [coat, felt, back] = COATS[co], gold = '#f2b632';
  const man = body === 1, woman = body === 0, eye = EYES[(sk * 3 + dy + hair + co) % 5], covered = hat === 6, capped = hat && hat !== 7, id = `h${spec}`, dark = lo(dye, 0.35), shine = hi(dye, 0.24), g = (s) => `<g clip-path="url(#${id})">${s}</g>`;
  let s = `<svg viewBox="0 0 120 140"><defs><clipPath id="${id}"><path d="${HEAD[body]}"/></clipPath><clipPath id="o${id}"><path d="M-10 -20H130V46H108V70A48 59 0 0 1 12 70V46H-10z"/></clipPath><clipPath id="b${id}"><ellipse cx="60" cy="70" rx="47" ry="58"/></clipPath></defs><ellipse cx="60" cy="70" rx="55" ry="66" fill="#8a5a24" stroke="${INK}" stroke-width="2.5"/>${l('M10 52A52 63 0 0 1 60 7', gold, 3)}<ellipse cx="60" cy="70" rx="48" ry="59" fill="${back}" stroke="${INK}" stroke-width="2"/><g clip-path="url(#o${id})"><g clip-path="url(#b${id})">${f('M-4 40L70 4L20 140H-4z', hi(back, 0.13))}${f('M96 0H124V140H70z', lo(back, 0.4))}</g>`;
  // hair behind the head
  if (!covered && hat !== 5) {
    if (hair === 2) s += q('M36 30Q14 66 20 116Q36 122 44 98H76Q84 122 100 114Q106 66 84 30z', dye) + f('M84 40Q100 70 96 112Q86 116 80 96z', dark) + l('M30 56Q24 84 28 108', shine, 2.4);
    if (hair === 3) s += [[34, 20], [30, 28], [88, 98], [84, 91], [40, 36], [80, 84]].map(([x, e], i) => rope(`M${x} 40Q${e - (e < 60 ? 6 : -6)} 78 ${e} ${104 + (i % 3) * 7}`, i % 2 ? dye : hi(dye, 0.1))).join('') + bead(20, 98) + bead(98, 100) + bead(36, 104);
    if (hair === 5) s += [[30, 44, 15], [24, 62, 14], [28, 80, 13], [90, 44, 15], [96, 62, 14], [92, 80, 13], [40, 28, 15], [80, 28, 15]].map(([x, y, r], i) => ball(x, y, r, i > 2 && i < 6 ? dark : dye)).join('');
    if (hair === 8) s += q('M66 20Q108 34 100 112Q88 120 78 96z', dye) + l('M92 50Q98 78 92 106', shine, 2.4);
    if (hair === 9) s += q('M32 36L14 50L24 58L8 76L24 82L14 104L34 100L40 116L82 116L88 100L106 106L98 84L112 76L97 58L106 48L88 36z', dye) + f('M88 40L97 58L104 74L92 84L100 100L84 98z', dark);
  }
  // coat: high collar, crossed belt, gold buttons
  const wide = woman ? 6 : 0;
  s += q(`M${2 + wide} 144Q${4 + wide} 112 40 102L60 116L80 102Q${116 - wide} 112 ${118 - wide} 144z`, coat) + f(`M80 104Q${113 - wide} 113 ${115 - wide} 144H74z`, lo(coat, 0.32)) + q('M46 84V106L60 120L74 106V84z', lo(skin, 0.3)) + f('M48 92L60 104L54 114L48 106z', lo(skin, 0.1)) + q('M44 98L58 120L46 134L28 108L38 92z', hi(coat, 0.13)) + q('M76 98L62 120L74 134L92 108L82 92z', lo(coat, 0.18)) + l('M30 107L46 131', gold, 2.4) + l('M90 107L74 131', gold, 2.4) + l('M47 101Q60 116 73 101', gold, 2) + ball(60, 113, 3.4, gold);
  // ears and head
  if (!covered) s += q('M37 56Q29 53 31 63Q33 72 39 72z', skin, 2.2) + q('M83 56Q91 53 89 63Q87 72 81 72z', lo(skin, 0.35), 2.2) + `<circle cx="33" cy="77" r="4.4" fill="none" stroke="${INK}" stroke-width="4.6"/><circle cx="33" cy="77" r="4.4" fill="none" stroke="${gold}" stroke-width="2.6"/>`;
  s += q(HEAD[body], skin);
  s += g(f('M68 22L72 50L64 58L67 75L73 80L64 90L62 108H92V22z', lo(skin, 0.24)) + f(man ? 'M80 60L70 84L73 100L90 84z' : 'M80 64L73 82L72 94L88 82z', lo(skin, 0.42)) + f('M39 62L51 67L46 76L40 72z', hi(skin, 0.3)) + f('M37 74L45 84L50 97L38 88z', lo(skin, 0.16)) + f('M44 38L58 39L55 47L43 46z', hi(skin, 0.2)) + (capped ? f('M30 24H90V53Q60 43 30 53z', lo(skin, 0.45)) : ''));
  if (mark === 4) s += g(f('M30 20H90V110H30z', '#e6dfcc') + f('M70 20L74 52L66 60L70 80L66 110H92V20z', '#a99f94') + f('M36 74L48 80L44 92zM84 74L72 80L76 92z', '#2a2028') + (capped ? f('M30 24H90V50Q60 42 30 50z', '#8b8178') : ''));
  if (mark === 3) s += g(f('M30 51L90 51L88 68Q72 70 62 63H58Q48 70 32 68z', '#241c26') + f('M42 68L46 82L49 68zM71 68L74 80L78 67z', '#241c26'));
  // eyes: narrow, under a heavy brow
  const sock = mark === 4 ? '#2a2028' : lo(skin, 0.42), eyeAt = (m) => { const X = (x) => (m ? 120 - x : x), P = (a) => a.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x)} ${y}`).join('');
    return (mark === 4 ? `<ellipse cx="${X(50)}" cy="61" rx="10" ry="8.5" fill="${sock}"/>` : mark === 3 ? '' : f(P([[41, 55], [58, 58], [57, 65], [45, 66]]) + 'z', m ? lo(skin, 0.52) : sock)) + f(P([[43, 60], [49, 57.6], [57, 62], [50, 64.4]]) + 'z', m ? '#cbbd9e' : '#efe4c8') + `<circle cx="${m ? 69 : 51}" cy="61" r="2.5" fill="${eye}"/><circle cx="${m ? 69 : 51}" cy="61" r="1.3" fill="${INK}"/>`
      + l(P([[42, 58.4], [49, 56.8], [57.5, 61]]), INK, woman ? 3 : 2.6) + (woman ? l(P([[43, 59], [38, 55]]), INK, 2.4) : '') + q(P(man ? [[38, 52], [41, 46.5], [58, 53], [58, 58.5]] : [[39, 50.5], [43, 47], [57, 53], [57, 57]]) + 'z', mark === 4 ? '#2a2028' : dark, 1.2); };
  s += eyeAt(0) + eyeAt(1);
  if (mark === 2) s += f('M44 60L50 58L56 61.5L50 64z', '#dfe8ea') + l('M44 42L50 58L48 78', '#7c2a26', 4.4) + l('M44 42L50 58L48 78', '#e9a58c', 2);
  // nose
  s += f('M60 57L67 74L60 79z', mark === 4 ? '#2a2028' : lo(skin, 0.42)) + (mark === 4 ? f('M60 66L54 77H60z', '#2a2028') : f('M57 58L60 58L59 74L55 75z', hi(skin, 0.26)) + l('M53.5 76Q57 79.5 60 78.5Q64 79 66.5 75', lo(skin, 0.7), 2));
  // beard, then the mouth over it
  const by = woman ? 0 : 1;
  if (beard === 1) s += g(f('M34 70Q42 79 50 80L52 83H69L71 80Q79 78 86 69V104H34z', mix(skin, dye, 0.42)) + f('M71 80Q79 78 86 69V104H66z', lo(mix(skin, dye, 0.5), 0.25)));
  if (beard === 2) s += q('M50 82Q60 78 70 82L69 96L60 110L51 96z', dye, 2) + f('M61 82L69 83L68 96L61 107z', dark);
  if (beard === 3 || beard === 4 || beard === 6) s += q(`M36 64Q41 77 51 78Q60 74 69 78Q79 77 84 64L85 84Q80 104 ${beard === 3 ? '60 110' : '60 106'}Q40 104 35 84z`, dye) + f('M70 79Q79 77 83 68L83 86Q78 102 64 106L66 92z', dark) + l('M42 82L48 98M52 94L56 104', shine, 2);
  if (beard === 4) s += plait(50, 102, 3, dye) + plait(70, 102, 3, dark);
  if (beard === 6) s += q('M42 96L46 134L58 112L60 136L64 112L76 132L79 96z', dye) + f('M62 104L76 98L75 126L65 110z', dark);
  if (mark === 8) s += q('M47 84Q60 81 73 82Q71 93 60 93Q50 93 47 84z', '#3a1218', 2) + f('M50 85H71L70 88.5H51z', '#efe6d0') + f('M56 84.8H60.5V89H56z', gold) + l('M55 85V88M61 85V88M66 85V88', INK, 1);
  else if (mark === 4) s += l('M42 86H78', '#2a2028', 2.4) + l('M47 82V90M53 82V91M60 82V91M67 82V91M73 82V90', '#2a2028', 2);
  else if (woman) s += f('M49 86L57 83L60 84.6L64 82.6L71 84.6Q64 92 56 91z', mix(skin, '#8a1428', 0.6)) + l('M49 86.4Q60 88.4 71 84.8', INK, 2);
  else s += l('M48 88Q59 89 72 83.4', INK, 2.8) + (beard ? '' : f('M53 91.5L66 90.5L61 94z', lo(skin, 0.36)));
  if (beard === 5) s += q('M60 78Q50 76 44 83L33 78Q38 92 50 89Q57 87 60 82Q63 87 70 89Q82 92 87 78L76 83Q70 76 60 78z', dye, 2);
  if (mark === 5) s += g(l('M38 70Q48 68 47 77Q42 80 41 74M39 82Q48 82 50 92', '#1d4a5c', 2.6) + l('M60 30V44M55 34L60 40L65 34M53 42H67', '#1d4a5c', 2.4) + l('M57 95V100M61 95V101M65 95V99', '#1d4a5c', 2));
  if (mark === 6) s += `<circle cx="57" cy="80" r="3.4" fill="none" stroke="${INK}" stroke-width="3.6"/><circle cx="57" cy="80" r="3.4" fill="none" stroke="${gold}" stroke-width="2"/>` + l('M54 80Q42 84 35 72', gold, 1.8);
  if (mark === 7) s += g(l('M38 66L52 74M37 72L50 80M38 78L49 86', '#a81e24', 3.4) + l('M69 72L84 64M71 78L84 70', '#7c1620', 3.4));
  // hair in front
  const cap = 'M34 58Q26 22 60 17Q94 22 86 58Q84 42 66 32Q46 38 34 58z';
  if (!covered && hat !== 5) {
    if (hair === 0 || hair === 6 || hair === 8) s += g(f('M30 20H90V50Q84 38 74 35Q60 31 46 35Q37 39 34 52z', mix(skin, dye, 0.5)));
    if (hair === 1) s += q('M33 54Q26 24 56 17Q90 14 88 52L83 45Q78 35 68 34Q52 40 43 37Q37 43 33 54z', dye) + f('M72 20Q88 24 87 48L80 39z', dark) + l('M42 30Q52 22 64 23', shine, 2.6);
    if (hair === 2 || hair === 4 || hair === 9) s += q(cap, dye) + f('M70 22Q92 28 86 54Q82 40 68 32z', dark) + l('M40 38Q46 27 57 23', shine, 2.6);
    if (hair === 3) s += q(cap, dye) + rope('M44 26Q34 40 32 62', dye, 6) + rope('M52 22Q42 34 38 50', hi(dye, 0.1), 5) + rope('M76 26Q88 42 88 66', dark, 6);
    if (hair === 4) s += plait(30, 58, 6, dye, -0.6) + plait(90, 58, 6, dark, 0.6);
    if (hair === 5) s += (capped ? [[36, 46, 8], [84, 46, 8]] : [[38, 36, 11], [50, 25, 12], [66, 22, 12], [80, 32, 12], [86, 46, 8], [34, 48, 8]]).map(([x, y, r]) => ball(x, y, r, x > 72 ? dark : dye)).join('') + (capped ? '' : l('M44 24Q50 16 58 17', shine, 2.6));
    if (hair === 6 && !capped) s += q('M48 38L42 18L50 20L48 2L58 12L64 -4L70 10L82 2L78 20L84 24L73 38Q60 30 48 38z', dye) + f('M64 0L70 12L80 6L76 22L82 25L72 36L64 32z', dark);
    if (hair === 7) s += (capped ? '' : ball(61, 11, 10, dye) + l('M53 19H69', '#a81e24', 3.4)) + q('M34 54Q28 24 60 18Q92 24 86 54Q80 38 60 32Q40 38 34 54z', dye) + l('M46 32Q52 25 60 24M74 32Q70 26 64 24', shine, 2);
    if (hair === 8) s += q('M46 36Q54 12 82 20Q102 34 92 78Q88 50 72 40Q58 42 46 36z', dye) + l('M60 26Q80 24 88 48', shine, 2.6);
  }
  if (mark === 1) s += l('M34 42L64 56M79 56L88 48', INK, 3.4) + q('M62 53L80 54Q80 69 71 69Q62 67 62 53z', '#26232e', 2) + l('M66 57L70 56', '#6a6474', 2);
  // hats
  const skull = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${l('M-12 6L12 -4M-12 -4L12 6', INK, 6)}${l('M-12 6L12 -4M-12 -4L12 6', '#efe6d0', 3)}${q('M-7 -2Q-7 -10 0 -10Q7 -10 7 -2L4 2V6H-4V2z', '#efe6d0', 2)}<rect x="-4.6" y="-4" width="3.6" height="3.6" fill="${INK}"/><rect x="1" y="-4" width="3.6" height="3.6" fill="${INK}"/></g>`;
  if (hat === 1) s += q('M8 44Q18 18 38 16Q46 2 62 3Q80 2 85 16Q104 20 112 44Q88 31 60 36Q32 31 8 44z', felt) + f('M64 4Q80 4 84 17Q102 22 108 40Q88 30 66 34z', lo(felt, 0.35)) + l('M11 41Q34 28 60 33Q86 28 109 41', gold, 3) + l('M40 17Q50 10 60 14', hi(felt, 0.2), 2);
  if (hat === 2) s += q('M2 46Q18 4 60 -3Q102 4 118 46Q90 32 60 38Q30 32 2 46z', '#24222b') + f('M64 -2Q100 6 114 42Q90 31 66 36z', '#15131a') + l('M5 43Q30 29 60 35Q90 29 115 43', gold, 3) + skull(60, 18, 1.15);
  if (hat === 3) s += q('M85 42L106 54L98 60L108 76L86 54z', lo(felt === '#24222b' ? coat : felt, 0.2)) + q('M33 50Q27 15 60 13Q93 15 87 50Q74 38 60 38Q46 38 33 50z', felt === '#24222b' ? coat : felt) + f('M68 15Q92 20 86 46L76 40z', lo(felt === '#24222b' ? coat : felt, 0.34)) + f('M42 28h4v4h-4zM54 20h4v4h-4zM56 31h4v4h-4zM70 24h4v4h-4zM77 34h4v4h-4z', '#efe6d0');
  if (hat === 4) s += q('M34 36Q32 6 58 7Q86 5 87 34z', felt) + f('M66 7Q86 8 86 33H70z', lo(felt, 0.35)) + l('M36 31Q60 37 86 30', gold, 3.6) + q('M0 42Q28 25 60 33Q94 22 120 34Q104 50 60 44Q20 52 0 42z', hi(felt, 0.08)) + q('M80 30Q92 -6 116 2Q122 14 112 22Q104 32 82 34z', '#efe6d0') + l('M84 30Q98 14 112 8', '#a89e90', 2);
  if (hat === 5) s += q('M16 122Q4 20 60 5Q116 20 104 122Q96 118 90 104Q92 66 84 46Q60 24 36 46Q28 66 30 104Q24 118 16 122z', felt) + f('M66 8Q112 22 102 116L92 102Q94 64 84 46L70 34z', lo(felt, 0.4)) + l('M33 100Q31 66 38 48Q60 28 82 48', gold, 2.2);
  if (covered) { const c = felt === '#24222b' ? coat : felt; s += `<path fill-rule="evenodd" d="M24 124Q16 18 60 12Q104 18 96 124Q78 128 60 118Q42 128 24 124zM60 33Q41 34 40 54Q39 72 46 83L56 95H64L74 83Q81 72 80 54Q79 34 60 33z" fill="${c}" stroke="${INK}" stroke-width="2.6"/>` + f('M80 24Q100 40 94 120L78 122Q90 90 82 60z', lo(c, 0.34)) + l('M32 60Q30 90 38 116M44 100Q54 112 70 108', lo(c, 0.4), 2.2) + l('M40 44Q60 26 80 44', gold, 3) + ball(60, 34, 3.6, '#a81e24'); }
  if (hat === 7) s += l('M35 44Q60 32 85 44', INK, 8) + l('M35 44Q60 32 85 44', felt === '#24222b' ? coat : felt, 5) + [40, 50, 60, 70, 80].map((x) => ball(x, 47 - Math.abs(60 - x) * -0.12 - 4, 3.4, gold)).join('');
  return s + '</g></svg>';
}
