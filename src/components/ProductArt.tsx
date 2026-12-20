import { useId, type ReactNode } from 'react';
import type { Art } from '../../shared/catalog';

/** Mahsulotlarning vektor illyustratsiyalari: rang tanlanganda kiyim rangi o'zgaradi. */

const LONG_SLEEVE =
  'M66 40 L44 48 Q32 54 30 72 L22 160 L42 164 L56 96 L58 170 Q100 176 142 170 L144 96 L158 164 L178 160 L170 72 Q168 54 156 48 L134 40 Q120 54 100 54 Q80 54 66 40 Z';
const TEE =
  'M64 42 L40 52 L22 80 L44 94 L58 84 L58 168 Q100 174 142 168 L142 84 L156 94 L178 80 L160 52 L136 42 Q128 58 100 58 Q72 58 64 42 Z';
const PANTS = 'M64 26 L136 26 L148 176 L112 176 L100 76 L88 176 L52 176 Z';

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function ProductArt({ art, color, className }: { art: Art; color: string; className?: string }) {
  const id = useId().replace(/:/g, '');
  const light = luminance(color) > 0.6;
  const line = light ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.22)';
  const deep = light ? 'rgba(0,0,0,.10)' : 'rgba(0,0,0,.28)';
  const outline = light ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.35)';
  const shade = `url(#s${id})`;

  const body = (d: string, extra?: ReactNode) => (
    <>
      <path d={d} fill={color} stroke={outline} strokeWidth="1.5" strokeLinejoin="round" />
      <path d={d} fill={shade} />
      {extra}
    </>
  );
  const L = (d: string, dash?: string, c = line, w = 2) => (
    <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeDasharray={dash} />
  );
  const dot = (x: number, y: number, r = 2.6) => <circle cx={x} cy={y} r={r} fill={line} />;

  let content: ReactNode;
  switch (art) {
    case 'tshirt':
      content = body(TEE, <>
        <path d="M72 44 Q100 68 128 44 Q118 50 100 50 Q82 50 72 44 Z" fill={deep} />
        {L('M64 42 Q72 58 100 58 Q128 58 136 42')}
        {L('M44 92 L58 82 M156 92 L142 82', undefined, line, 1.5)}
      </>);
      break;
    case 'polo':
      content = body(TEE, <>
        <path d="M74 42 L100 62 L88 76 L66 50 Z" fill={color} stroke={outline} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M126 42 L100 62 L112 76 L134 50 Z" fill={color} stroke={outline} strokeWidth="1.5" strokeLinejoin="round" />
        {L('M100 62 L100 96')}
        {dot(100, 74)}{dot(100, 88)}
        {L('M44 92 L58 82 M156 92 L142 82', undefined, line, 1.5)}
      </>);
      break;
    case 'shirt':
      content = body(LONG_SLEEVE, <>
        <path d="M66 40 L84 32 L100 54 L86 66 Z" fill={color} stroke={outline} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M134 40 L116 32 L100 54 L114 66 Z" fill={color} stroke={outline} strokeWidth="1.5" strokeLinejoin="round" />
        {L('M100 56 L100 172')}
        {[76, 98, 120, 142, 162].map((y) => <g key={y}>{dot(104, y, 2.2)}</g>)}
        <rect x="114" y="80" width="20" height="22" rx="2" fill="none" stroke={line} strokeWidth="1.5" />
        {L('M24 150 L42 154 M176 150 L158 154', undefined, line, 1.5)}
      </>);
      break;
    case 'hoodie':
      content = <>
        <path d="M68 46 Q68 12 100 10 Q132 12 132 46 Q118 56 100 56 Q82 56 68 46 Z" fill={color} stroke={outline} strokeWidth="1.5" />
        <path d="M68 46 Q68 12 100 10 Q132 12 132 46 Q118 56 100 56 Q82 56 68 46 Z" fill={shade} />
        <path d="M80 40 Q82 22 100 20 Q118 22 120 40 Q110 46 100 46 Q90 46 80 40 Z" fill={deep} />
        {body(LONG_SLEEVE, <>
          {L('M92 56 L90 86 M108 56 L110 86', undefined, line, 2)}
          <path d="M68 128 L132 128 L140 162 L60 162 Z" fill="none" stroke={line} strokeWidth="2" strokeLinejoin="round" />
          <rect x="58" y="160" width="84" height="10" rx="3" fill={deep} />
          <rect x="21" y="150" width="22" height="12" rx="3" fill={deep} transform="rotate(4 32 156)" />
          <rect x="157" y="150" width="22" height="12" rx="3" fill={deep} transform="rotate(-4 168 156)" />
        </>)}
      </>;
      break;
    case 'sweater':
      content = body(LONG_SLEEVE, <>
        <path d="M72 42 Q100 66 128 42 Q118 48 100 48 Q82 48 72 42 Z" fill={deep} />
        {L('M66 40 Q80 58 100 58 Q120 58 134 40', undefined, line, 3)}
        {[64, 76, 88, 100, 112, 124, 136].map((x) => <g key={x}>{L(`M${x} 158 L${x} 171`, undefined, line, 1.5)}</g>)}
        {L('M58 156 Q100 162 142 156', undefined, line, 1.5)}
        {L('M24 148 L42 152 M176 148 L158 152', undefined, line, 3)}
        {L('M78 90 L92 104 L78 118 M122 90 L108 104 L122 118', undefined, line, 1.5)}
      </>);
      break;
    case 'jacket':
      content = body(LONG_SLEEVE, <>
        <path d="M70 38 Q100 56 130 38 L134 46 Q100 64 66 46 Z" fill={deep} />
        {L('M100 56 L100 172', undefined, 'rgba(200,200,200,.7)', 2.5)}
        <rect x="56" y="160" width="88" height="11" rx="3" fill={deep} />
        {L('M70 110 L84 96 M130 110 L116 96', undefined, line, 2.5)}
        <rect x="21" y="150" width="22" height="12" rx="3" fill={deep} transform="rotate(4 32 156)" />
        <rect x="157" y="150" width="22" height="12" rx="3" fill={deep} transform="rotate(-4 168 156)" />
      </>);
      break;
    case 'puffer':
      content = body(LONG_SLEEVE, <>
        <path d="M66 40 L72 24 Q100 32 128 24 L134 40 Q120 54 100 54 Q80 54 66 40 Z" fill={color} stroke={outline} strokeWidth="1.5" />
        {[78, 100, 122, 144].map((y) => <g key={y}>{L(`M58 ${y} Q100 ${y + 6} 142 ${y}`, undefined, line, 2)}</g>)}
        {[80, 104, 128].map((y) => <g key={y}>{L(`M34 ${y - 4} L54 ${y}`, undefined, line, 1.5)}{L(`M166 ${y - 4} L146 ${y}`, undefined, line, 1.5)}</g>)}
        {L('M100 30 L100 172', undefined, 'rgba(200,200,200,.6)', 2)}
      </>);
      break;
    case 'coat':
      content = body('M66 34 L44 42 Q32 48 30 66 L22 162 L42 166 L56 92 L56 186 Q100 192 144 186 L144 92 L158 166 L178 162 L170 66 Q168 48 156 42 L134 34 L100 96 Z', <>
        <path d="M66 34 L84 30 L100 96 L80 82 L74 60 Z" fill={deep} stroke={outline} strokeWidth="1" />
        <path d="M134 34 L116 30 L100 96 L120 82 L126 60 Z" fill={deep} stroke={outline} strokeWidth="1" />
        {L('M100 96 L104 186')}
        {dot(92, 116, 3.2)}{dot(116, 116, 3.2)}{dot(92, 144, 3.2)}{dot(116, 144, 3.2)}
        {L('M64 136 L82 134 M118 134 L136 136', undefined, line, 2)}
      </>);
      break;
    case 'pants':
      content = body(PANTS, <>
        <rect x="64" y="26" width="72" height="10" fill={deep} />
        {L('M100 36 L100 70')}
        {L('M68 36 Q74 52 86 52 M132 36 Q126 52 114 52', undefined, line, 1.5)}
        {L('M80 80 L70 170 M120 80 L130 170', undefined, line, 1)}
      </>);
      break;
    case 'jeans':
      content = body(PANTS, <>
        <rect x="64" y="26" width="72" height="10" fill={deep} />
        {L('M64 36 L136 36', '3 3', '#d9b46a', 1.2)}
        {L('M100 36 Q104 56 98 70', '3 3', '#d9b46a', 1.2)}
        {L('M68 38 Q74 56 90 56 M132 38 Q126 56 110 56', '3 3', '#d9b46a', 1.2)}
        {L('M54 170 L86 170 M114 170 L146 170', '3 3', '#d9b46a', 1.2)}
        {dot(100, 31, 2.4)}
      </>);
      break;
    case 'joggers':
      content = body('M62 26 L138 26 L142 158 L114 166 L100 76 L86 166 L58 158 Z', <>
        <rect x="62" y="26" width="76" height="12" fill={deep} />
        {L('M92 38 L90 56 M108 38 L110 56', undefined, line, 2)}
        <path d="M58 152 L86 158 L86 168 L58 162 Z" fill={deep} />
        <path d="M142 152 L114 158 L114 168 L142 162 Z" fill={deep} />
        {L('M68 44 Q72 62 84 64 M132 44 Q128 62 116 64', undefined, line, 1.5)}
      </>);
      break;
    case 'shorts':
      content = body('M58 54 L142 54 L152 136 L108 142 L100 96 L92 142 L48 136 Z', <>
        <rect x="58" y="54" width="84" height="10" fill={deep} />
        {L('M100 64 L100 92')}
        {L('M64 64 Q70 80 84 80 M136 64 Q130 80 116 80', undefined, line, 1.5)}
        {L('M50 128 L92 134 M150 128 L108 134', undefined, line, 1.5)}
      </>);
      break;
    case 'sneakers':
      content = <>
        {body('M28 128 Q28 104 52 100 L84 96 Q96 72 114 70 Q126 70 132 82 L148 104 Q172 108 176 124 L176 132 L28 132 Z', <>
          {L('M92 92 L118 90 M96 82 L122 82 M100 74 L120 76', undefined, line, 2)}
          <path d="M60 122 Q100 102 150 118" fill="none" stroke={light ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.35)'} strokeWidth="5" strokeLinecap="round" />
        </>)}
        <path d="M22 132 L180 132 Q184 148 168 150 L36 150 Q20 148 22 132 Z" fill="#f4f3ef" stroke="rgba(0,0,0,.18)" strokeWidth="1.5" />
        {L('M30 141 L174 141', undefined, 'rgba(0,0,0,.12)', 1.5)}
      </>;
      break;
    case 'shoes':
      content = <>
        {body('M24 130 Q26 112 46 108 L92 104 Q104 88 126 88 Q152 90 168 112 Q178 118 178 128 L178 132 L24 132 Z', <>
          {L('M92 104 Q104 98 112 106 M100 96 L118 104 M106 92 L124 100', undefined, line, 1.5)}
          {L('M40 116 Q60 112 92 108', '2 3', line, 1)}
        </>)}
        <path d="M22 132 L180 132 L178 138 L24 138 Z" fill="#2a2420" />
        <path d="M150 132 L176 132 L176 144 L152 144 Z" fill="#2a2420" />
      </>;
      break;
    case 'cap':
      content = <>
        {body('M48 122 Q50 60 100 56 Q150 60 152 122 Z', <>
          {L('M100 58 Q92 90 88 122 M100 58 Q110 90 116 122 M100 58 Q70 76 64 120 M100 58 Q130 76 138 120', undefined, line, 1.2)}
          <circle cx="100" cy="57" r="4" fill={color} stroke={outline} />
        </>)}
        <path d="M40 122 Q100 110 174 130 Q178 142 160 144 Q100 132 46 134 Q34 132 40 122 Z" fill={color} stroke={outline} strokeWidth="1.5" />
        <path d="M40 122 Q100 110 174 130 Q178 142 160 144 Q100 132 46 134 Q34 132 40 122 Z" fill={deep} />
      </>;
      break;
    case 'belt':
      content = <g transform="rotate(-14 100 100)">
        {body('M18 88 L176 88 Q182 88 182 94 L182 108 Q182 114 176 114 L18 114 Z', <>
          {L('M24 92 L176 92 M24 110 L176 110', '3 3', line, 1)}
          {[120, 136, 152, 168].map((x) => <circle key={x} cx={x} cy={101} r={2.6} fill={deep} />)}
        </>)}
        <rect x="38" y="80" width="40" height="42" rx="7" fill="none" stroke="#c9ccd1" strokeWidth="6" />
        <rect x="38" y="80" width="40" height="42" rx="7" fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="1.5" />
        <rect x="56" y="98" width="30" height="6" rx="3" fill="#c9ccd1" />
      </g>;
      break;
  }

  return (
    <svg className={className} viewBox="0 0 200 200" role="img" aria-hidden="true">
      <defs>
        <linearGradient id={`s${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={light ? 0.35 : 0.18} />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity={light ? 0.08 : 0.25} />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="188" rx="62" ry="6" fill="rgba(0,0,0,.10)" />
      {content}
    </svg>
  );
}
