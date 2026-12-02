// Gera os ícones do PWA (public/icons) a partir do logotipo em SVG.  Uso: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const OUT = join(import.meta.dirname, '../public/icons');
mkdirSync(OUT, { recursive: true });

/** Logo: folha de cartão-resposta com uma bolha marcada e o visto verde da correção. */
function logo(size: number, opts: { pad: number; bg: string; radius: number }) {
  const p = opts.pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${opts.radius}" fill="${opts.bg}"/>
  <g transform="translate(${p} ${p}) scale(${(100 - 2 * p) / 100})">
    <rect x="18" y="10" width="64" height="80" rx="7" fill="#fff" stroke="#16181c" stroke-width="4"/>
    <circle cx="36" cy="32" r="7" fill="none" stroke="#16181c" stroke-width="3.2"/>
    <circle cx="57" cy="32" r="7" fill="#16181c"/>
    <circle cx="36" cy="54" r="7" fill="#16181c"/>
    <circle cx="57" cy="54" r="7" fill="none" stroke="#16181c" stroke-width="3.2"/>
    <circle cx="66" cy="72" r="19" fill="#14955b"/>
    <path d="M57 72.5l6.5 6.5 12-13" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;
}

const png = (svg: string, size: number) => new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
const any = logo(512, { pad: 4, bg: '#f6f5f1', radius: 22 });
writeFileSync(join(OUT, 'icon-192.png'), png(any, 192));
writeFileSync(join(OUT, 'icon-512.png'), png(any, 512));
// maskable: fundo cheio e conteúdo dentro da zona segura (80%)
writeFileSync(join(OUT, 'maskable-512.png'), png(logo(512, { pad: 14, bg: '#f6f5f1', radius: 0 }), 512));
// iOS: sem transparência, sem cantos (o sistema arredonda)
writeFileSync(join(OUT, 'apple-touch-icon-180.png'), png(logo(180, { pad: 8, bg: '#f6f5f1', radius: 0 }), 180));
writeFileSync(join(OUT, 'favicon.svg'), logo(64, { pad: 0, bg: 'none', radius: 0 }));
console.log('ícones gerados em', OUT);
