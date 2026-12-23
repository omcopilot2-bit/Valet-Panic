// Shared palette for the tiny 3D silhouettes and their illustrated match badges.
export const uniforms = {
  Benny: {coat:0x2859cb, trim:0xffdb80, skin:0xe79c68, hair:0x592c22, hat:'cap'},
  Rocky: {coat:0x183f99, trim:0x65ffe3, skin:0x995339, hair:0x271830, hat:'band'},
  Sofia: {coat:0x6c36ad, trim:0xffbfdb, skin:0xc87855, hair:0x431934, hat:'beret'},
  Max:   {coat:0x007d9e, trim:0xe2ff55, skin:0xffc79c, hair:0xab4923, hat:'visor'},
  Ace:   {coat:0x172345, trim:0xffbe40, skin:0x995537, hair:0x1c1422, hat:'cap'},
};

const hex=n=>'#'+n.toString(16).padStart(6,'0');
export function rivalBadge(name, trailing=false){
  const suit=name==='You' ? {coat:0xbf2747,trim:0xffdb80,skin:0xffbb86,hair:0x422331,hat:'cap'} : uniforms[name];
  if(!suit) return '';
  const ink='#121729', hair=hex(suit.hair), coat=hex(suit.coat), accent=hex(suit.trim);
  const hat=suit.hat==='beret'
    ? `<ellipse cx="34" cy="17" rx="23" ry="12" transform="rotate(12 34 17)" fill="${coat}"/><path d="M42 11l4 6-5 4-4-6z" fill="${accent}"/>`
    : suit.hat==='band'
      ? `<path d="M12 20l4-11 7 3 7-9 6 7 10-3 5 13" fill="${hair}"/><path d="M12 19h40v7H12z" fill="${accent}"/>`
      : `<path fill="${coat}" d="M11 21Q5 5 32 4Q59 5 53 21Z"/><path fill="${accent}" d="M11 17h42v6H11zM32 7l5 5-5 5-5-5Z"/><path fill="${ink}" d="M10 22h44q-2 9-22 6t-22-6"/>`;
  return `<svg class="rival-badge" aria-hidden="true" viewBox="0 0 64 64" width="36" height="36">
    <circle cx="32" cy="32" r="30" fill="${coat}" stroke="${accent}" stroke-width="3"/>
    <path d="M9 48V28a23 23 0 0 1 46 0v20Q32 58 9 48" fill="${hair}"/>
    <path d="M17 54Q32 43 47 54L32 62Z" fill="${accent}"/>
    <g fill="${hex(suit.skin)}"><circle cx="13" cy="36" r="5"/><circle cx="51" cy="36" r="5"/><rect x="14" y="14" width="36" height="40" rx="17"/></g>
    <path d="${trailing?'M27 46q5-4 11 0':'M26 43q6 5 13-1'}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>
    ${name==='Ace'?'<path fill="#121729" d="M12 29h40l-2 9-13 1-5-7-5 7-13-1z"/>':'<path d="M20 30l7 1m10 0l7-2M24 35v2m16-2v2" stroke="#211b29" stroke-width="3.8" stroke-linecap="round"/>'}
    ${hat}</svg>`;
}
