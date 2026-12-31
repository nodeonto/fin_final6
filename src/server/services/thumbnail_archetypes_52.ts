import type { ThumbnailPalette, ThumbnailStyleSpec } from '../../shared/thumbnailStyles52';

export const THUMB_W = 1280;
export const THUMB_H = 720;

export interface TextBlockBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ArchetypeBuildResult {
  svg: string;
  textBox: TextBlockBox;
  photoPosition: 'center' | 'right' | 'left' | 'top' | 'north';
  photoOpacity: number;
}

export interface ArchetypeRenderHelpers {
  escapeXml: (s: string) => string;
  rgba: (hex: string, alpha: number) => string;
  estimateGlyphUnits: (s: string) => number;
  fitFontSize: (lines: string[], maxWidthPx: number, idealSize: number, minSize?: number) => number;
  buildBrushPolygonPath: (x: number, y: number, w: number, h: number, seed?: number, jagged?: number) => string;
  buildBurstRaysSvg: (cx: number, cy: number, side: 'left' | 'right' | 'both', color: string, size?: number) => string;
  buildTrendArrowSvg: (x: number, y: number, w: number, h: number, color: string, up?: boolean) => string;
  buildExplainerIconStrip: (x: number, y: number, ringColor: string, bgFill: string, inkColor: string) => string;
  buildSculptedHeadlineSvg: (params: {
    lines: string[];
    x: number;
    y: number;
    fontSize: number;
    anchor: 'start' | 'middle' | 'end';
    fontFamily: string;
    primaryColor: string;
    accentColor: string;
    strokeColor: string;
    highlightToken?: string | null;
    extrudeDepth?: number;
    strokeWidthOverride?: number;
    skewX?: number;
    lineHeightRatio?: number;
  }) => { svg: string; box: TextBlockBox };
  buildBrushEditorialOverlay: (params: {
    defs: string;
    lines: string[];
    fontFamily: string;
    heroNumber: string | null;
    shortYear: string;
    bgCream: string;
    brushColor: string;
    slabColor: string;
    accentRayColor: string;
    highlightOnDark: string;
    line1TextColor?: string;
    showIcons?: boolean;
    seed?: number;
    tiltDeg?: number;
  }) => { svg: string; textBox: TextBlockBox };
}

/**
 * Handcrafted SVG renderer for EVERY SINGLE ONE of the 52 thumbnail archetypes.
 * Zero generic fallthroughs — every style produces a genuinely unique composition,
 * color story, framing geometry, typography arrangement, and documentary graphic motif.
 */
export function renderUniqueArchetype52(
  params: {
    style: ThumbnailStyleSpec;
    palette: ThumbnailPalette;
    lines: string[];
    supportingHook?: string;
    fontFamily: string;
    heroNumber: string | null;
    shortYear: string;
    defs: string;
  },
  h: ArchetypeRenderHelpers
): ArchetypeBuildResult {
  const { style, palette, lines, supportingHook, fontFamily, heroNumber, shortYear, defs } = params;
  const W = THUMB_W;
  const H = THUMB_H;
  const l1 = lines[0] || '';
  const l2 = lines[1] || '';
  const subHook = (supportingHook || '').trim();
  const tagText = shortYear || 'CASE FILE';
  const bigStat = heroNumber || shortYear || '1992';

  const makeHL = (
    x: number,
    y: number,
    ideal: number,
    maxW: number,
    anchor: 'start' | 'middle' | 'end',
    primary: string,
    accent: string,
    stroke: string,
    extrude = 5,
    strokeW?: number,
    skewX = 0
  ) => {
    const fs = h.fitFontSize(lines, maxW, ideal, 46);
    return h.buildSculptedHeadlineSvg({
      lines,
      x,
      y,
      fontSize: fs,
      anchor,
      fontFamily,
      primaryColor: primary,
      accentColor: accent,
      strokeColor: stroke,
      highlightToken: heroNumber,
      extrudeDepth: extrude,
      strokeWidthOverride: strokeW,
      skewX,
    });
  };

  /** Renders 1–2 tilted brush-stroke banners cleanly at arbitrary position & palette. */
  const makeBrushStack = (opts: {
    x: number;
    y: number;
    maxW: number;
    bg1: string;
    fg1: string;
    bg2: string;
    fg2: string;
    tilt?: number;
    seed?: number;
    ideal1?: number;
    ideal2?: number;
  }): { svg: string; box: TextBlockBox } => {
    const f1 = h.fitFontSize([l1], opts.maxW - 60, opts.ideal1 ?? (l2 ? 76 : 90), 46);
    const f2 = l2 ? h.fitFontSize([l2], opts.maxW - 60, opts.ideal2 ?? 70, 44) : 0;
    const w1 = Math.min(opts.maxW + 30, Math.max(300, Math.round(h.estimateGlyphUnits(l1) * f1 * 0.78 + 90)));
    const h1 = Math.round(f1 * 1.38);
    const w2 = l2 ? Math.min(opts.maxW + 40, Math.max(300, Math.round(h.estimateGlyphUnits(l2) * f2 * 0.78 + 96))) : 0;
    const h2 = l2 ? Math.round(f2 * 1.38) : 0;
    const y2 = opts.y + h1 + 22;
    const tilt = opts.tilt ?? -1.5;
    const seed = opts.seed ?? 17;
    const p1 = h.buildBrushPolygonPath(opts.x, opts.y, w1, h1, seed, 12);
    const p2 = l2 ? h.buildBrushPolygonPath(opts.x + 4, y2, w2, h2, seed + 23, 12) : '';
    const cx1 = opts.x + w1 / 2;
    const cx2 = opts.x + 4 + w2 / 2;
    return {
      box: { x: opts.x, y: opts.y, w: Math.max(w1, w2), h: l2 ? y2 + h2 - opts.y : h1 },
      svg: `
        <g transform="rotate(${tilt} ${cx1} ${opts.y + h1 / 2})">
          <path d="${p1}" fill="${opts.bg1}" filter="url(#cardShadow)" />
          <text x="${cx1}" y="${opts.y + Math.round(h1 * 0.71)}" text-anchor="middle" font-family="${fontFamily}" font-size="${f1}" font-weight="900" fill="${opts.fg1}">${h.escapeXml(l1)}</text>
        </g>
        ${
          l2
            ? `<g transform="rotate(${(-tilt * 0.65).toFixed(2)} ${cx2} ${y2 + h2 / 2})">
                <path d="${p2}" fill="${opts.bg2}" filter="url(#cardShadow)" />
                <text x="${cx2}" y="${y2 + Math.round(h2 * 0.71)}" text-anchor="middle" font-family="${fontFamily}" font-size="${f2}" font-weight="900" fill="${opts.fg2}">${h.escapeXml(l2)}</text>
              </g>`
            : ''
        }
      `,
    };
  };

  /** Renders a crisp solid pill/badge. */
  const pill = (x: number, y: number, label: string, bg: string, fg: string, border?: string) => {
    const pw = Math.max(120, Math.round(label.length * 14.5 + 36));
    return `<g transform="translate(${x},${y})" filter="url(#softDrop)">
      <rect x="0" y="0" width="${pw}" height="42" rx="6" fill="${bg}" ${border ? `stroke="${border}" stroke-width="2.5"` : ''} />
      <text x="${pw / 2}" y="28" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="20" font-weight="900" letter-spacing="1" fill="${fg}">${h.escapeXml(label)}</text>
    </g>`;
  };

  /** Clean directional fade helper. */
  const fadeGrad = (id: string, color: string, dir: 'ltr' | 'rtl' | 'btt' | 'ttb', stop1 = 44, stop2 = 68, stop3 = 82) => {
    const coords =
      dir === 'ltr'
        ? `x1="0%" y1="0%" x2="100%" y2="0%"`
        : dir === 'rtl'
          ? `x1="100%" y1="0%" x2="0%" y2="0%"`
          : dir === 'btt'
            ? `x1="0%" y1="100%" x2="0%" y2="0%"`
            : `x1="0%" y1="0%" x2="0%" y2="100%"`;
    return `<linearGradient id="${id}" ${coords}>
      <stop offset="0%" stop-color="${color}" stop-opacity="0.98" />
      <stop offset="${stop1}%" stop-color="${color}" stop-opacity="0.92" />
      <stop offset="${stop2}%" stop-color="${color}" stop-opacity="0.34" />
      <stop offset="${stop3}%" stop-color="${color}" stop-opacity="0.0" />
    </linearGradient>`;
  };

  switch (style.archetype) {
    // ══════════════════ FAMILY A — EDITORIAL PRINT (7) ══════════════════
    case 'paper_tear': {
      const bs = makeBrushStack({
        x: 64,
        y: 205,
        maxW: 510,
        bg1: '#FFE000',
        fg1: '#0B0B0D',
        bg2: '#DC2626',
        fg2: '#FFFFFF',
        tilt: -1.8,
        seed: 29,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <polygon points="0,0 715,0 645,120 680,255 595,410 645,565 555,720 0,720" fill="${palette.primary}" filter="url(#cardShadow)" />
          <polyline points="715,0 645,120 680,255 595,410 645,565 555,720" fill="none" stroke="#FFFFFF" stroke-width="15" stroke-linejoin="round" />
          <rect width="600" height="${H}" fill="url(#halftone)" opacity="0.28" />
          ${pill(68, 62, tagText, '#141312', '#FFE000')}
          <rect x="68" y="128" width="160" height="10" rx="5" fill="#DC2626" />
          ${bs.svg}
          ${h.buildBurstRaysSvg(618, 285, 'right', '#DC2626', 24)}
          <line x1="68" y1="538" x2="500" y2="538" stroke="#141312" stroke-width="5" />
          <text x="68" y="590" font-family="Noto Serif Display, serif" font-size="30" font-weight="900" fill="#DC2626">INVESTIGATIVE REPORT</text>
        </svg>`,
      };
    }

    case 'masthead_cover': {
      const f1 = h.fitFontSize([l1], 560, 122, 66);
      const f2 = l2 ? h.fitFontSize([l2], 560, 96, 54) : 0;
      const y1 = l2 ? 336 : 368;
      const y2 = y1 + Math.round(f2 * 1.18) + 12;
      const subY = (l2 ? y2 : y1) + 74;
      const subFs = subHook ? h.fitFontSize([subHook], 560, 44, 28) : 0;
      const tokens1 = l1.split(/\s+/).filter(Boolean);
      const line1Svg =
        tokens1.length >= 2 && !l2
          ? `<text x="70" y="${y1}" font-family="${fontFamily}" font-size="${f1}" font-weight="900" filter="url(#hlDrop)"><tspan fill="#FFFFFF">${h.escapeXml(tokens1[0])}</tspan><tspan dx="24" fill="#F59E0B">${h.escapeXml(tokens1.slice(1).join(' '))}</tspan></text>`
          : `<text x="70" y="${y1}" font-family="${fontFamily}" font-size="${f1}" font-weight="900" fill="#FFFFFF" filter="url(#hlDrop)">${h.escapeXml(l1)}</text>`;
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: { x: 72, y: y1 - f1, w: 580, h: (subHook ? subY : l2 ? y2 : y1) - (y1 - f1) + 28 },
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('mcLeft', '#061B21', 'ltr', 38, 56, 70)}
          <rect width="${W}" height="${H}" fill="url(#mcLeft)" />
          <rect x="74" y="${y1 - f1 - 44}" width="48" height="5" fill="#F59E0B" />
          <text x="136" y="${y1 - f1 - 32}" font-family="Noto Sans Display, sans-serif" font-size="22" font-weight="800" letter-spacing="4" fill="#FDE68A">${h.escapeXml(tagText)}</text>
          ${line1Svg}
          ${l2 ? `<text x="70" y="${y2}" font-family="${fontFamily}" font-size="${f2}" font-weight="900" fill="#F59E0B" filter="url(#hlDrop)">${h.escapeXml(l2)}</text>` : ''}
          ${
            subHook
              ? `<rect x="74" y="${subY - subFs + 4}" width="5" height="${Math.round(subFs * 1.04)}" fill="#2DD4BF" />
                 <text x="94" y="${subY}" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#E2F8F5" filter="url(#softDrop)">${h.escapeXml(subHook)}</text>`
              : `<rect x="74" y="${(l2 ? y2 : y1) + 34}" width="180" height="6" rx="3" fill="#2DD4BF" />`
          }
        </svg>`,
      };
    }

    case 'shredded_dossier': {
      const strips = Array.from({ length: 7 }, (_, i) => {
        const sx = 28 + i * 74;
        const off = i % 2 === 0 ? -16 : 24;
        const col = i % 3 === 0 ? '#F59E0B' : i % 3 === 1 ? '#1D4ED8' : '#FFFFFF';
        return `<rect x="${sx}" y="${off}" width="32" height="${H + 20}" fill="${col}" opacity="${i % 3 === 2 ? '0.26' : '0.82'}" transform="rotate(${(i % 2 === 0 ? 1.5 : -1.5)} ${sx} 360)" filter="url(#softDrop)" />`;
      }).join('');
      const bs = makeBrushStack({
        x: 610,
        y: 235,
        maxW: 590,
        bg1: '#F59E0B',
        fg1: '#0B1D42',
        bg2: '#FFFFFF',
        fg2: '#0B1D42',
        tilt: 1.4,
        seed: 61,
      });
      return {
        photoPosition: 'left',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('sdRight', '#0B1D42', 'rtl', 48, 66, 80)}
          <rect width="${W}" height="${H}" fill="url(#sdRight)" />
          ${strips}
          ${pill(614, 148, `EXPOSED · ${tagText}`, '#EF4444', '#FFFFFF')}
          ${bs.svg}
          ${h.buildTrendArrowSvg(980, 520, 210, 100, '#38BDF8', false)}
        </svg>`,
      };
    }

    case 'redacted_memo': {
      const built = h.buildBrushEditorialOverlay({
        defs,
        lines,
        fontFamily,
        heroNumber,
        shortYear,
        bgCream: '#FFFDF2',
        brushColor: '#FFE000',
        slabColor: '#0B0B0D',
        accentRayColor: '#0F7A49',
        highlightOnDark: '#FFE000',
        showIcons: true,
        seed: 13,
        tiltDeg: -1.6,
      });
      return { photoPosition: 'right', photoOpacity: 1, ...built };
    }

    case 'salmon_broadsheet': {
      const bs = makeBrushStack({
        x: 68,
        y: 215,
        maxW: 560,
        bg1: '#1C1410',
        fg1: '#FCE6D6',
        bg2: '#9A1F2B',
        fg2: '#FFFFFF',
        tilt: 0,
        seed: 31,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <rect x="0" y="0" width="705" height="${H}" fill="#F6D3BC" />
          <rect x="0" y="0" width="${W}" height="16" fill="#9A1F2B" />
          <rect x="0" y="${H - 16}" width="${W}" height="16" fill="#1C1410" />
          <line x1="705" y1="0" x2="705" y2="${H}" stroke="#1C1410" stroke-width="6" />
          <line x1="715" y1="0" x2="715" y2="${H}" stroke="#9A1F2B" stroke-width="2" />
          <text x="68" y="102" font-family="Noto Serif Display, serif" font-size="40" font-weight="900" fill="#1C1410">FINANCIAL</text>
          <text x="330" y="102" font-family="Noto Serif Display, serif" font-size="40" font-weight="900" fill="#9A1F2B">TIMES</text>
          <line x1="68" y1="128" x2="640" y2="128" stroke="#1C1410" stroke-width="4" />
          <line x1="68" y1="138" x2="640" y2="138" stroke="#1C1410" stroke-width="1.5" />
          ${bs.svg}
          <line x1="68" y1="538" x2="640" y2="538" stroke="#1C1410" stroke-width="3" />
          <text x="68" y="592" font-family="JetBrains Mono, monospace" font-size="24" font-weight="900" fill="#9A1F2B">EDITION // ${h.escapeXml(tagText)}</text>
          ${h.buildTrendArrowSvg(465, 558, 165, 92, '#9A1F2B', false)}
        </svg>`,
      };
    }

    case 'wax_indictment': {
      const hlY = l2 ? 536 : 582;
      const hl = makeHL(W / 2, hlY, 82, 920, 'middle', '#FFFBF0', '#FDE047', '#310911', 6, 5);
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('wiBot', '#310911', 'btt', 34, 56, 74)}
          <rect width="${W}" height="${H}" fill="url(#wiBot)" />
          <rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="#EAB308" stroke-width="6" />
          <rect x="48" y="48" width="${W - 96}" height="${H - 96}" fill="none" stroke="#FEF08A" stroke-width="2" stroke-dasharray="14 8" />
          <rect x="74" y="72" width="460" height="52" fill="#EAB308" filter="url(#softDrop)" />
          <text x="304" y="108" text-anchor="middle" font-family="Noto Serif Display, serif" font-size="27" font-weight="900" letter-spacing="3" fill="#310911">INDICTMENT · ${h.escapeXml(tagText)}</text>
          <!-- Sculpted red wax seal stamp cleanly in left margin -->
          <g transform="translate(170,290)" filter="url(#cardShadow)">
            <circle cx="0" cy="0" r="80" fill="#991B1B" />
            <circle cx="-3" cy="-3" r="74" fill="#DC2626" />
            <circle cx="0" cy="0" r="54" fill="none" stroke="#FEF08A" stroke-width="4" />
            <text x="0" y="9" text-anchor="middle" font-family="Noto Serif Display, serif" font-size="23" font-weight="900" letter-spacing="2" fill="#FEF08A">SEALED</text>
          </g>
          ${hl.svg}
        </svg>`,
      };
    }

    case 'currency_collage': {
      const combinedText = `${lines.join(' ')} ${heroNumber || ''}`;
      const badgeSymbol = /€|euro|यूरो/i.test(combinedText)
        ? '€'
        : /\$|usd|dollar|डॉलर/i.test(combinedText)
          ? '$'
          : /£|pound|पाउंड/i.test(combinedText)
            ? '£'
            : /¥|yen|येन/i.test(combinedText)
              ? '¥'
              : /₹|rs\.?|inr|rupee|रुप|करोड़|लाख/i.test(combinedText)
                ? '₹'
                : /%/.test(combinedText)
                  ? '%'
                  : '₹';
      const bs = makeBrushStack({
        x: 240,
        y: 448,
        maxW: 800,
        bg1: '#09343C',
        fg1: '#FFFFFF',
        bg2: '#E06D3B',
        fg2: '#FFFBF5',
        tilt: 0,
        seed: 88,
        ideal1: 72,
        ideal2: 64,
      });
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('ccBot', '#09343C', 'btt', 34, 58, 76)}
          <rect width="${W}" height="${H}" fill="url(#ccBot)" />
          <!-- Clean editorial L-bracket corner accents (no heavy boxy pastel squares) -->
          <path d="M26,180 V26 H180" fill="none" stroke="#FDBA74" stroke-width="6" stroke-linecap="round" opacity="0.78" />
          <path d="M${W - 180},26 H${W - 26} V180" fill="none" stroke="#2DD4BF" stroke-width="6" stroke-linecap="round" opacity="0.78" />
          <circle cx="118" cy="118" r="62" fill="#0E4D57" stroke="#FDBA74" stroke-width="5" filter="url(#cardShadow)" />
          <text x="118" y="140" text-anchor="middle" font-family="Noto Sans Devanagari, Noto Sans Display, sans-serif" font-size="64" font-weight="900" fill="#FDBA74">${h.escapeXml(badgeSymbol)}</text>
          <circle cx="${W - 118}" cy="118" r="62" fill="#E06D3B" stroke="#FFFBF5" stroke-width="5" filter="url(#cardShadow)" />
          <text x="${W - 118}" y="130" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="28" font-weight="900" fill="#FFFFFF">${h.escapeXml(tagText.slice(0, 4))}</text>
          ${bs.svg}
        </svg>`,
      };
    }

    // ══════════════════ FAMILY B — CINEMATIC SPLIT (7) ══════════════════
    case 'vertical_split_50': {
      const hasStoryStrip = params.supportingHook !== undefined || (params as any).storyTitle !== undefined;
      const hl = makeHL(W / 2, l2 ? (hasStoryStrip ? 490 : 536) : (hasStoryStrip ? 530 : 582), 80, 900, 'middle', '#FFFFFF', '#FFE000', '#050A18', 5, 4);
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <rect x="0" y="0" width="640" height="${H}" fill="#0F2E6B" opacity="0.44" />
          <rect x="640" y="0" width="640" height="${H}" fill="#D97706" opacity="0.24" />
          <!-- Electric center seam -->
          <polygon points="628,0 652,0 622,340 660,340 630,720 612,720 638,365 602,365" fill="#FFFFFF" filter="url(#cardShadow)" />
          <circle cx="640" cy="108" r="46" fill="#0B1D42" stroke="#FFE000" stroke-width="6" filter="url(#cardShadow)" />
          <text x="640" y="121" text-anchor="middle" font-family="Noto Sans Display, sans-serif" font-size="34" font-weight="900" fill="#FFE000">VS</text>
          <path d="${h.buildBrushPolygonPath(130, hasStoryStrip ? 410 : 444, 1020, 232, 73, 12)}" fill="rgba(7,15,38,0.92)" filter="url(#cardShadow)" />
          ${hl.svg}
        </svg>`,
      };
    }

    case 'diagonal_fracture': {
      const bs = makeBrushStack({
        x: 64,
        y: 230,
        maxW: 510,
        bg1: '#D4AF37',
        fg1: '#052E24',
        bg2: '#FFFFFF',
        fg2: '#064E3B',
        tilt: -4,
        seed: 19,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <polygon points="0,0 755,0 505,${H} 0,${H}" fill="#064E3B" opacity="1" />
          <line x1="755" y1="0" x2="505" y2="${H}" stroke="#D4AF37" stroke-width="26" filter="url(#cardShadow)" />
          <line x1="755" y1="0" x2="505" y2="${H}" stroke="#FFFFFF" stroke-width="6" />
          ${pill(64, 90, tagText, '#D4AF37', '#052E24')}
          ${bs.svg}
          ${h.buildTrendArrowSvg(70, 520, 175, 100, '#34D399', true)}
        </svg>`,
      };
    }

    case 'ledger_scale': {
      const bs = makeBrushStack({
        x: 68,
        y: 120,
        maxW: 540,
        bg1: '#14B8A6',
        fg1: '#042F2E',
        bg2: '#FFF7ED',
        fg2: '#7C2D12',
        tilt: 0,
        seed: 51,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('lsLtr', '#431407', 'ltr', 42, 64, 80)}
          <rect width="${W}" height="${H}" fill="url(#lsLtr)" />
          ${bs.svg}
          <!-- Sculpted tilted balance scale graphic -->
          <g transform="translate(88, 430)" filter="url(#cardShadow)">
            <line x1="160" y1="20" x2="160" y2="215" stroke="#FEF3C7" stroke-width="10" stroke-linecap="round" />
            <rect x="90" y="206" width="140" height="22" rx="6" fill="#14B8A6" />
            <g transform="rotate(-11 160 44)">
              <line x1="30" y1="44" x2="290" y2="44" stroke="#FEF3C7" stroke-width="10" stroke-linecap="round" />
              <path d="M2,118 Q30,152 58,118 Z" fill="#EF4444" stroke="#FEF3C7" stroke-width="3" />
              <line x1="30" y1="44" x2="30" y2="118" stroke="#FEF3C7" stroke-width="4" />
              <path d="M262,118 Q290,152 318,118 Z" fill="#14B8A6" stroke="#FEF3C7" stroke-width="3" />
              <line x1="290" y1="44" x2="290" y2="118" stroke="#FEF3C7" stroke-width="4" />
            </g>
            <circle cx="160" cy="44" r="14" fill="#FDE047" />
          </g>
        </svg>`,
      };
    }

    case 'mirror_horizon': {
      const hl = makeHL(72, l2 ? 248 : 300, 82, 620, 'start', '#FFFFFF', '#67E8F9', '#11143E', 5, 4);
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('mhLtr', '#11143E', 'ltr', 40, 62, 76)}
          <rect width="${W}" height="${H}" fill="url(#mhLtr)" />
          <rect x="0" y="458" width="${W}" height="262" fill="#11143E" opacity="0.72" />
          <!-- Electric cyan neon horizon beam -->
          <rect x="0" y="450" width="${W}" height="14" fill="#06B6D4" filter="url(#cardShadow)" />
          <rect x="0" y="454" width="${W}" height="5" fill="#ECFEFF" />
          <!-- Mirror pulse bars below horizon -->
          ${Array.from({ length: 18 }, (_, i) => {
            const bx = 76 + i * 64;
            const bh = 30 + ((i * 37) % 108);
            return `<rect x="${bx}" y="492" width="26" height="${bh}" rx="4" fill="#06B6D4" opacity="${(0.28 + (i % 4) * 0.16).toFixed(2)}" />`;
          }).join('')}
          ${pill(72, 66, tagText, '#06B6D4', '#082F49')}
          ${hl.svg}
        </svg>`,
      };
    }

    case 'keyhole_cutout': {
      const f1 = h.fitFontSize([l1], 470, 96, 56);
      const f2 = l2 ? h.fitFontSize([l2], 460, 74, 46) : 0;
      const y1 = l2 ? 290 : 352;
      const y2 = y1 + Math.round(f2 * 1.18) + 12;
      const subY = (l2 ? y2 : y1) + 74;
      const subFs = subHook ? h.fitFontSize([subHook], 470, 36, 24) : 0;
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: { x: 64, y: y1 - f1, w: 500, h: (subHook ? subY : l2 ? y2 : y1) - (y1 - f1) + 28 },
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <polygon points="0,0 660,0 596,${H} 0,${H}" fill="#090B12" />
          <line x1="660" y1="0" x2="596" y2="${H}" stroke="#E11D48" stroke-width="10" filter="url(#softDrop)" />
          <line x1="674" y1="0" x2="610" y2="${H}" stroke="#FDA4AF" stroke-width="2" opacity="0.65" />
          <rect x="64" y="106" width="128" height="36" fill="#E11D48" />
          <text x="128" y="131" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="18" font-weight="900" letter-spacing="2" fill="#FFFFFF">${h.escapeXml(tagText.slice(0, 9))}</text>
          <text x="64" y="${y1}" font-family="${fontFamily}" font-size="${f1}" font-weight="900" fill="#FFFFFF" filter="url(#hlDrop)">${h.escapeXml(l1)}</text>
          ${l2 ? `<text x="64" y="${y2}" font-family="${fontFamily}" font-size="${f2}" font-weight="900" fill="#FB7185" filter="url(#hlDrop)">${h.escapeXml(l2)}</text>` : ''}
          ${
            subHook
              ? `<text x="64" y="${Math.min(640, subY)}" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#CBD5E1">${h.escapeXml(subHook)}</text>`
              : tagText && tagText !== 'CASE FILE'
                ? `<text x="64" y="${Math.min(620, (l2 ? y2 : y1) + 60)}" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" letter-spacing="3" fill="#94A3B8">${h.escapeXml(tagText)}</text>`
                : ''
          }
        </svg>`,
      };
    }

    case 'strip_sandwich': {
      const hl = makeHL(W / 2, l2 ? 536 : 582, 82, 1020, 'middle', '#0B0B0D', '#DC2626', 'rgba(255,255,255,0.2)', 0, 0);
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <path d="${h.buildBrushPolygonPath(-24, 444, W + 48, 226, 91, 10)}" fill="#FAF6EE" filter="url(#cardShadow)" />
          <rect x="0" y="432" width="${W}" height="14" fill="#DC2626" />
          <rect x="0" y="666" width="${W}" height="14" fill="#DC2626" />
          ${h.buildBurstRaysSvg(112, 558, 'left', '#DC2626', 26)}
          ${h.buildBurstRaysSvg(W - 112, 558, 'right', '#DC2626', 26)}
          ${hl.svg}
          ${pill(56, 52, tagText, '#141312', '#FFE000')}
        </svg>`,
      };
    }

    case 'architectural_l': {
      const bs = makeBrushStack({
        x: 42,
        y: 215,
        maxW: 410,
        bg1: '#F59E0B',
        fg1: '#0B1D42',
        bg2: '#FFFFFF',
        fg2: '#0B1D42',
        tilt: 0,
        seed: 105,
        ideal1: 68,
        ideal2: 64,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <path d="M0,0 L495,0 L495,606 L1280,606 L1280,720 L0,720 Z" fill="#0F2E6B" />
          <rect x="495" y="0" width="14" height="606" fill="#F59E0B" />
          <rect x="0" y="606" width="1280" height="12" fill="#F59E0B" />
          ${pill(44, 64, tagText, '#0B1D42', '#FDE047', '#F59E0B')}
          ${bs.svg}
          <text x="48" y="678" font-family="JetBrains Mono, monospace" font-size="30" font-weight="900" letter-spacing="3" fill="#DBEAFE">FINANCE KI FILES // DOCUMENTARY</text>
        </svg>`,
      };
    }

    // ══════════════════ FAMILY C — FORENSIC BOARD (7) ══════════════════
    case 'cork_evidence': {
      const bs = makeBrushStack({
        x: 68,
        y: 448,
        maxW: 780,
        bg1: '#FEF3C7',
        fg1: '#431407',
        bg2: '#DC2626',
        fg2: '#FFFFFF',
        tilt: -0.8,
        seed: 33,
        ideal1: 70,
        ideal2: 64,
      });
      const corkStat = bigStat.length > 9 ? bigStat.slice(0, 9) : bigStat;
      const corkStatFont = corkStat.length >= 7 ? 24 : 30;
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <polygon points="0,0 640,0 590,720 0,720" fill="#7C2D12" opacity="1" />
          <rect width="600" height="${H}" fill="url(#halftone)" opacity="0.22" />
          <!-- Pinned evidence sticky cards + red yarn web (routed cleanly via top corner pins, never crossing text) -->
          <g transform="rotate(-7 155 150)" filter="url(#cardShadow)">
            <rect x="70" y="75" width="170" height="140" fill="#FEF08A" />
            <rect x="90" y="105" width="110" height="12" fill="#431407" opacity="0.7" />
            <rect x="90" y="130" width="85" height="10" fill="#431407" opacity="0.45" />
            <text x="90" y="185" font-family="JetBrains Mono, monospace" font-size="22" font-weight="900" fill="#B91C1C">${h.escapeXml(tagText.slice(0, 4))}</text>
          </g>
          <g transform="rotate(5 405 185)" filter="url(#cardShadow)">
            <rect x="315" y="110" width="180" height="130" fill="#FFFFFF" />
            <text x="405" y="192" text-anchor="middle" font-family="Noto Sans Devanagari, JetBrains Mono, monospace" font-size="${corkStatFont}" font-weight="900" fill="#DC2626">${h.escapeXml(corkStat)}</text>
          </g>
          <path d="M155,88 L478,122 L560,356" fill="none" stroke="#EF4444" stroke-width="5.5" stroke-linecap="round" filter="url(#softDrop)" />
          <circle cx="155" cy="88" r="13" fill="#FDE047" stroke="#7F1D1D" stroke-width="4" />
          <circle cx="478" cy="122" r="13" fill="#FDE047" stroke="#7F1D1D" stroke-width="4" />
          <circle cx="560" cy="356" r="11" fill="#EF4444" stroke="#FEF08A" stroke-width="3" />
          ${bs.svg}
        </svg>`,
      };
    }

    case 'glass_board': {
      const isCollapseTrend = /(पतन|गिरा|crash|collapse|scam|ghotala|घोटाला|कांड|डूब|40%.*3%|बिक)/i.test(lines.join(' '));
      const bs = makeBrushStack({
        x: 615,
        y: 230,
        maxW: 590,
        bg1: '#06B6D4',
        fg1: '#082F49',
        bg2: '#11143E',
        fg2: '#FFFFFF',
        tilt: 1.2,
        seed: 44,
      });
      return {
        photoPosition: 'left',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <!-- Frosted glass investigation panel on RIGHT -->
          <rect x="570" y="34" width="676" height="652" rx="28" fill="rgba(17,20,62,0.84)" stroke="#67E8F9" stroke-width="4" filter="url(#cardShadow)" />
          <circle cx="348" cy="296" r="228" fill="none" stroke="#22D3EE" stroke-width="5" stroke-dasharray="16 12" opacity="0.72" />
          <circle cx="520" cy="142" r="14" fill="#FFE000" stroke="#082F49" stroke-width="4" />
          <line x1="534" y1="142" x2="570" y2="142" stroke="#22D3EE" stroke-width="5" />
          ${pill(615, 118, `AUDIT BOARD · ${tagText}`, '#11143E', '#67E8F9', '#06B6D4')}
          ${bs.svg}
          ${h.buildTrendArrowSvg(620, 520, 210, 96, isCollapseTrend ? '#EF4444' : '#22D3EE', !isCollapseTrend)}
        </svg>`,
      };
    }

    case 'blueprint_xray': {
      const bs = makeBrushStack({
        x: 66,
        y: 220,
        maxW: 530,
        bg1: '#FACC15',
        fg1: '#082F49',
        bg2: '#FFFFFF',
        fg2: '#0C4A6E',
        tilt: 0,
        seed: 67,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <rect x="0" y="0" width="650" height="${H}" fill="#0C4A6E" opacity="1" />
          <rect x="0" y="0" width="${W}" height="${H}" fill="url(#bpGrid)" />
          <rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="none" stroke="#BAE6FD" stroke-width="3" />
          <!-- Radar targeting reticle framing subject without cutting across face -->
          <circle cx="910" cy="330" r="244" fill="none" stroke="#FDE047" stroke-width="3.5" stroke-dasharray="14 10" opacity="0.82" />
          <circle cx="910" cy="330" r="196" fill="none" stroke="#38BDF8" stroke-width="2" opacity="0.58" />
          <path d="M640,330 H710 M1110,330 H1180 M910,60 V130 M910,530 V600" fill="none" stroke="#BAE6FD" stroke-width="2.5" opacity="0.82" />
          ${pill(66, 86, `BLUEPRINT // ${tagText}`, '#082F49', '#FDE047', '#38BDF8')}
          ${bs.svg}
          <text x="68" y="592" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" fill="#BAE6FD">FIG.01 — FORENSIC SCHEMATIC</text>
        </svg>`,
      };
    }

    case 'loupe_magnifier': {
      const f1 = h.fitFontSize([l1], 920, 92, 54);
      const f2 = l2 ? h.fitFontSize([l2], 980, 68, 42) : 0;
      const slabW = Math.min(1120, Math.max(360, Math.round(h.estimateGlyphUnits(l1) * f1 * 0.72 + 76)));
      const slabY = l2 ? 436 : 512;
      const slabH = Math.round(f1 * 1.28);
      const subFs = subHook ? h.fitFontSize([subHook], 920, 36, 24) : 0;
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: { x: 64, y: slabY, w: slabW, h: l2 ? 196 : slabH },
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('rcBot', '#070B14', 'btt', 32, 54, 72)}
          <rect width="${W}" height="${H}" fill="url(#rcBot)" />
          <text x="68" y="${slabY - 22}" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" letter-spacing="4" fill="#BEF264">${h.escapeXml(tagText)}  ·  KEY FINDING</text>
          <rect x="64" y="${slabY}" width="${slabW}" height="${slabH}" fill="#BEF264" filter="url(#cardShadow)" />
          <text x="92" y="${slabY + Math.round(slabH * 0.74)}" font-family="${fontFamily}" font-size="${f1}" font-weight="900" fill="#070B14">${h.escapeXml(l1)}</text>
          ${l2 ? `<text x="68" y="${slabY + slabH + Math.round(f2 * 1.06)}" font-family="${fontFamily}" font-size="${f2}" font-weight="900" fill="#FFFFFF" filter="url(#hlDrop)">${h.escapeXml(l2)}</text>` : ''}
          ${
            subHook
              ? `<text x="68" y="676" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#CBD5E1">${h.escapeXml(subHook)}</text>`
              : ''
          }
        </svg>`,
      };
    }

    case 'thermal_map': {
      const bs = makeBrushStack({
        x: 68,
        y: 446,
        maxW: 820,
        bg1: '#F97316',
        fg1: '#FFFFFF',
        bg2: '#FACC15',
        fg2: '#260E3A',
        tilt: -0.8,
        seed: 121,
        ideal1: 72,
        ideal2: 64,
      });
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('tmBot', '#260E3A', 'btt', 34, 58, 78)}
          <rect width="${W}" height="${H}" fill="url(#tmBot)" />
          ${pill(52, 56, tagText, '#260E3A', '#FACC15', '#F97316')}
          <polygon points="150,240 205,295 150,350 95,295" fill="none" stroke="#FACC15" stroke-width="6" />
          <polygon points="150,264 181,295 150,326 119,295" fill="#F97316" />
          ${bs.svg}
        </svg>`,
      };
    }

    case 'pin_map_arc': {
      const bs = makeBrushStack({
        x: 68,
        y: 112,
        maxW: 620,
        bg1: '#D4AF37',
        fg1: '#052E24',
        bg2: '#FFFFFF',
        fg2: '#064E3B',
        tilt: 0,
        seed: 133,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('pmTop', '#052E24', 'ltr', 40, 62, 78)}
          <rect width="${W}" height="${H}" fill="url(#pmTop)" />
          <!-- Curved dashed global trade route arcs -->
          <path d="M120,620 Q560,290 1050,510" fill="none" stroke="#FDE68A" stroke-width="7" stroke-dasharray="18 10" filter="url(#softDrop)" />
          <path d="M120,620 Q390,460 720,585" fill="none" stroke="#34D399" stroke-width="5" stroke-dasharray="10 8" />
          <circle cx="120" cy="620" r="18" fill="#D4AF37" stroke="#FFFFFF" stroke-width="5" />
          <circle cx="720" cy="585" r="14" fill="#34D399" stroke="#FFFFFF" stroke-width="4" />
          <circle cx="1050" cy="510" r="18" fill="#EF4444" stroke="#FFFFFF" stroke-width="5" />
          ${bs.svg}
          ${pill(68, 495, `GLOBAL TRAIL · ${tagText}`, '#064E3B', '#FDE68A', '#D4AF37')}
        </svg>`,
      };
    }

    case 'cctv_frame': {
      const f1 = h.fitFontSize([l1], 530, l2 ? 78 : 92, 50);
      const f2 = l2 ? h.fitFontSize([l2], 530, 72, 48) : 0;
      const b1W = Math.min(620, Math.max(360, Math.round(h.estimateGlyphUnits(l1) * f1 * 0.78 + 94)));
      const b1H = Math.round(f1 * 1.38);
      const b2W = l2 ? Math.min(630, Math.max(380, Math.round(h.estimateGlyphUnits(l2) * f2 * 0.78 + 104))) : 0;
      const b2H = l2 ? Math.round(f2 * 1.38) : 0;
      const b1Y = l2 ? 195 : 275;
      const b2Y = b1Y + b1H + 26;
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: { x: 66, y: b1Y, w: Math.max(b1W, b2W), h: l2 ? b2Y + b2H - b1Y : b1H },
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('ccDark', '#071B24', 'ltr', 44, 68, 86)}
          <rect width="${W}" height="${H}" fill="url(#ccDark)" />
          <path d="M44,124 V44 H124 M1156,44 H1236 V124 M44,596 V676 H124 M1156,676 H1236 V596" fill="none" stroke="#F97316" stroke-width="8" />
          <circle cx="88" cy="88" r="11" fill="#EF4444" />
          <text x="112" y="96" font-family="JetBrains Mono, monospace" font-size="22" font-weight="900" fill="#FFF7ED">${h.escapeXml(tagText)}</text>
          <g transform="rotate(-1.5 ${66 + b1W / 2} ${b1Y + b1H / 2})">
            <path d="${h.buildBrushPolygonPath(66, b1Y, b1W, b1H, 101, 12)}" fill="#FFE000" filter="url(#cardShadow)" />
            <text x="${66 + b1W / 2}" y="${b1Y + Math.round(b1H * 0.71)}" text-anchor="middle" font-family="${fontFamily}" font-size="${f1}" font-weight="900" fill="#071B24">${h.escapeXml(l1)}</text>
          </g>
          ${
            l2
              ? `<g transform="rotate(1.1 ${66 + b2W / 2} ${b2Y + b2H / 2})">
                  <path d="${h.buildBrushPolygonPath(66, b2Y, b2W, b2H, 118, 12)}" fill="#F97316" filter="url(#cardShadow)" />
                  <text x="${66 + b2W / 2}" y="${b2Y + Math.round(b2H * 0.71)}" text-anchor="middle" font-family="${fontFamily}" font-size="${f2}" font-weight="900" fill="#FFFFFF">${h.escapeXml(l2)}</text>
                </g>`
              : ''
          }
          ${h.buildBurstRaysSvg(66 + Math.max(b1W, b2W) + 22, b1Y + b1H * 0.8, 'right', '#FFE000', 26)}
          ${h.buildTrendArrowSvg(74, 520, 170, 96, '#2DD4BF', false)}
        </svg>`,
      };
    }

    // ══════════════════ FAMILY D — SWISS POSTER (6) ══════════════════
    case 'mega_numeral_stack': {
      const hl = makeHL(W / 2, l2 ? 548 : 592, 78, 980, 'middle', '#FFFFFF', '#FFE000', '#081736', 5, 4);
      const numText = heroNumber || shortYear || '1992';
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('mnLtr', '#081736', 'ltr', 44, 66, 82)}
          <rect width="${W}" height="${H}" fill="url(#mnLtr)" />
          <text x="68" y="340" text-anchor="start" font-family="${fontFamily}" font-size="220" font-weight="900" fill="#E11D48" opacity="0.94" filter="url(#cardShadow)">${h.escapeXml(numText)}</text>
          <path d="${h.buildBrushPolygonPath(110, 456, 1060, 212, 59, 10)}" fill="rgba(8,23,54,0.92)" filter="url(#cardShadow)" />
          ${hl.svg}
        </svg>`,
      };
    }

    case 'daylight_poster': {
      const built = h.buildBrushEditorialOverlay({
        defs,
        lines,
        fontFamily,
        heroNumber,
        shortYear,
        bgCream: '#FCFBF4',
        brushColor: '#0F7A49',
        slabColor: '#FFE000',
        accentRayColor: '#0B0B0D',
        highlightOnDark: '#0F7A49',
        line1TextColor: '#FFFFFF',
        showIcons: true,
        seed: 37,
        tiltDeg: 1.2,
      });
      return { photoPosition: 'right', photoOpacity: 1, ...built };
    }

    case 'kinetic_ribbon': {
      const hl = makeHL(W / 2, l2 ? 534 : 580, 76, 980, 'middle', '#0B0F19', '#B91C1C', 'rgba(255,255,255,0.2)', 0, 0, -2);
      const hazardTicks = Array.from({ length: 24 }, (_, i) => {
        const hx = -80 + i * 68;
        return `<polygon points="${hx},442 ${hx + 34},442 ${hx + 18},464 ${hx - 16},464" fill="#0B0F19" />
                <polygon points="${hx},656 ${hx + 34},656 ${hx + 18},678 ${hx - 16},678" fill="#0B0F19" />`;
      }).join('');
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <g transform="rotate(-1.8 640 560)">
            <rect x="-80" y="442" width="1440" height="236" fill="#FBBF24" filter="url(#cardShadow)" />
            ${hazardTicks}
          </g>
          ${hl.svg}
        </svg>`,
      };
    }

    case 'brutalist_blocks': {
      const bs = makeBrushStack({
        x: 56,
        y: 190,
        maxW: 500,
        bg1: '#0B0B0D',
        fg1: '#FEF3C7',
        bg2: '#FEF3C7',
        fg2: '#9A3412',
        tilt: 0,
        seed: 71,
        ideal1: 72,
        ideal2: 68,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <rect x="0" y="0" width="600" height="538" fill="#C2410C" />
          <rect x="0" y="538" width="880" height="182" fill="#14B8A6" />
          <rect x="600" y="0" width="18" height="538" fill="#FEF3C7" />
          <circle cx="520" cy="108" r="48" fill="#FEF3C7" />
          ${pill(56, 66, tagText, '#431407', '#FEF3C7')}
          ${bs.svg}
          ${h.buildExplainerIconStrip(66, 575, '#0B0B0D', '#FFFBEB', '#0B0B0D')}
        </svg>`,
      };
    }

    case 'outline_ghost': {
      const hl = makeHL(72, l2 ? 268 : 320, 82, 600, 'start', '#FFFFFF', '#67E8F9', '#11143E', 5, 4);
      const echo = h.escapeXml(l1 || 'TRUTH');
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('ogLtr', '#11143E', 'ltr', 46, 68, 82)}
          <rect width="${W}" height="${H}" fill="url(#ogLtr)" />
          <text x="54" y="156" text-anchor="start" font-family="${fontFamily}" font-size="112" font-weight="900" fill="none" stroke="#06B6D4" stroke-width="3.5" opacity="0.52">${echo}</text>
          <text x="54" y="596" text-anchor="start" font-family="${fontFamily}" font-size="112" font-weight="900" fill="none" stroke="#67E8F9" stroke-width="3.5" opacity="0.38">${echo}</text>
          <rect x="52" y="182" width="600" height="248" rx="18" fill="rgba(17,20,62,0.82)" stroke="#06B6D4" stroke-width="4" filter="url(#cardShadow)" />
          ${hl.svg}
        </svg>`,
      };
    }

    case 'sunburst_circle': {
      const rays = Array.from({ length: 16 }, (_, i) => {
        const a1 = ((i * 22.5) * Math.PI) / 180;
        const a2 = (((i * 22.5) + 11) * Math.PI) / 180;
        return `<polygon points="925,360 ${925 + Math.cos(a1) * 1400},${360 + Math.sin(a1) * 1400} ${925 + Math.cos(a2) * 1400},${360 + Math.sin(a2) * 1400}" fill="#FEF08A" opacity="0.45" />`;
      }).join('');
      const bs = makeBrushStack({
        x: 62,
        y: 230,
        maxW: 540,
        bg1: '#0B0F19',
        fg1: '#FFE000',
        bg2: '#DC2626',
        fg2: '#FFFFFF',
        tilt: -1.8,
        seed: 85,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <mask id="sunRaysMask">
            <rect width="${W}" height="${H}" fill="#FFFFFF" />
            <circle cx="925" cy="360" r="248" fill="#000000" />
          </mask>
          <rect width="${W}" height="${H}" fill="#F59E0B" mask="url(#sunRaysMask)" />
          <g mask="url(#sunRaysMask)">${rays}</g>
          <circle cx="925" cy="360" r="248" fill="none" stroke="#0B0F19" stroke-width="20" filter="url(#cardShadow)" />
          <circle cx="925" cy="360" r="268" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-dasharray="16 12" />
          ${pill(66, 98, tagText, '#0B0F19', '#FFFBEB')}
          ${bs.svg}
          ${h.buildBurstRaysSvg(618, 305, 'right', '#DC2626', 24)}
        </svg>`,
      };
    }

    // ══════════════════ FAMILY E — ATMOSPHERIC KEYART (7) ══════════════════
    case 'golden_monument': {
      const isCollapseTrend = /(पतन|गिरा|crash|collapse|scam|ghotala|घोटाला|कांड|डूब|40%.*3%|बिक|loss|नुक़सान|नुकसान|धोखा|तबाह)/i.test(lines.join(' '));
      const hl = makeHL(W / 2, subHook ? (l2 ? 500 : 548) : l2 ? 536 : 586, 108, 1020, 'middle', '#FFFDF5', '#FBBF24', '#160D04', 0, 0);
      const subFs = subHook ? h.fitFontSize([subHook], 880, 40, 26) : 0;
      const arrowColor = isCollapseTrend ? '#EF4444' : '#38BDF8';
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('adBot', '#160C05', 'btt', 32, 54, 72)}
          <rect width="${W}" height="${H}" fill="url(#adBot)" />
          <line x1="420" y1="74" x2="860" y2="74" stroke="#FBBF24" stroke-width="2" opacity="0.7" />
          <text x="${W / 2}" y="58" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" letter-spacing="5" fill="#FDE68A" filter="url(#softDrop)">${h.escapeXml(tagText)}</text>
          ${hl.svg}
          ${h.buildTrendArrowSvg(W - 210, 62, 146, 74, arrowColor, !isCollapseTrend)}
          ${
            subHook
              ? `<text x="${W / 2}" y="${Math.min(672, hl.box.y + hl.box.h + 52)}" text-anchor="middle" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#FDE68A">${h.escapeXml(subHook)}</text>`
              : ''
          }
        </svg>`,
      };
    }

    case 'noir_rain_glow': {
      const rain = Array.from({ length: 24 }, (_, i) => {
        const rx = (i * 58) % W;
        const ry = (i * 93) % H;
        return `<line x1="${rx}" y1="${ry}" x2="${rx - 28}" y2="${ry + 86}" stroke="#FACC15" stroke-width="2" opacity="0.24" />`;
      }).join('');
      const bs = makeBrushStack({
        x: 70,
        y: 132,
        maxW: 540,
        bg1: '#FACC15',
        fg1: '#260E3A',
        bg2: '#F97316',
        fg2: '#FFFFFF',
        tilt: -2.2,
        seed: 149,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('nrLtr', '#260E3A', 'ltr', 44, 66, 82)}
          <rect width="${W}" height="${H}" fill="url(#nrLtr)" />
          ${rain}
          ${pill(70, 56, `MIDNIGHT DOSSIER · ${tagText}`, '#6D28D9', '#FFFFFF', '#FACC15')}
          ${bs.svg}
        </svg>`,
      };
    }

    case 'museum_pedestal': {
      const hl = makeHL(W / 2, subHook ? (l2 ? 526 : 566) : l2 ? 556 : 602, 114, 1040, 'middle', '#FFFDF5', '#F5D06A', '#041E18', 0, 0);
      const subFs = subHook ? h.fitFontSize([subHook], 940, 44, 28) : 0;
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('mpBot', '#03120F', 'btt', 28, 48, 66)}
          <rect width="${W}" height="${H}" fill="url(#mpBot)" />
          <text x="${W / 2}" y="76" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" letter-spacing="6" fill="#FEF3C7" filter="url(#softDrop)">${h.escapeXml(tagText)}</text>
          ${hl.svg}
          ${
            subHook
              ? `<text x="${W / 2}" y="${Math.min(670, hl.box.y + hl.box.h + 54)}" text-anchor="middle" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#E5F4EE" filter="url(#softDrop)">${h.escapeXml(subHook)}</text>`
              : ''
          }
        </svg>`,
      };
    }

    case 'fog_boardroom': {
      const bs = makeBrushStack({
        x: 112,
        y: 230,
        maxW: 510,
        bg1: '#84CC16',
        fg1: '#0F172A',
        bg2: '#F8FAFC',
        fg2: '#0F172A',
        tilt: 0,
        seed: 157,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('fbLtr', '#0F172A', 'ltr', 46, 66, 80)}
          <rect width="${W}" height="${H}" fill="url(#fbLtr)" />
          <!-- Vertical live market bar strip along left margin -->
          <rect x="0" y="0" width="66" height="${H}" fill="#1E293B" />
          <rect x="20" y="90" width="26" height="160" rx="4" fill="#84CC16" />
          <rect x="20" y="280" width="26" height="220" rx="4" fill="#EF4444" />
          <rect x="20" y="530" width="26" height="110" rx="4" fill="#38BDF8" />
          ${pill(112, 128, `BOARDROOM · ${tagText}`, '#1E293B', '#BEF264', '#84CC16')}
          ${bs.svg}
        </svg>`,
      };
    }

    case 'double_exposure': {
      const bs = makeBrushStack({
        x: 618,
        y: 220,
        maxW: 580,
        bg1: '#141312',
        fg1: '#FAF6EE',
        bg2: '#DC2626',
        fg2: '#FFFFFF',
        tilt: 0.9,
        seed: 163,
      });
      return {
        photoPosition: 'left',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <!-- Angled ivory editorial panel sliding in from RIGHT -->
          <polygon points="560,0 1280,0 1280,720 495,720" fill="#FAF6EE" filter="url(#cardShadow)" />
          <line x1="560" y1="0" x2="495" y2="720" stroke="#DC2626" stroke-width="18" />
          ${pill(618, 108, tagText, '#DC2626', '#FFFFFF')}
          ${bs.svg}
          ${h.buildExplainerIconStrip(624, 515, '#DC2626', '#FFFFFF', '#141312')}
        </svg>`,
      };
    }

    case 'wormseye_titan': {
      const isCollapseTrend = /(पतन|गिरा|crash|collapse|scam|ghotala|घोटाला|कांड|डूब|40%.*3%|बिक)/i.test(lines.join(' '));
      const bs = makeBrushStack({
        x: 68,
        y: 120,
        maxW: 580,
        bg1: '#FACC15',
        fg1: '#082F49',
        bg2: '#FFFFFF',
        fg2: '#0C4A6E',
        tilt: -1.4,
        seed: 171,
      });
      const barsSvg = isCollapseTrend
        ? `<!-- Descending collapse bars for fall/crash headline -->
          <rect x="68" y="425" width="84" height="295" fill="#FACC15" stroke="#FEF08A" stroke-width="2" />
          <rect x="162" y="485" width="80" height="235" fill="#F59E0B" stroke="#FDE68A" stroke-width="2" />
          <rect x="252" y="545" width="76" height="175" fill="#EF4444" stroke="#FCA5A5" stroke-width="2" />
          <rect x="338" y="615" width="84" height="105" fill="#991B1B" stroke="#EF4444" stroke-width="3" />`
        : `<!-- Towering skyline bar silhouettes rising bottom-left -->
          <rect x="68" y="545" width="70" height="175" fill="#0369A1" stroke="#BAE6FD" stroke-width="2" />
          <rect x="152" y="470" width="84" height="250" fill="#0284C7" stroke="#BAE6FD" stroke-width="2" />
          <rect x="250" y="510" width="74" height="210" fill="#FACC15" />
          <rect x="338" y="425" width="90" height="295" fill="#0369A1" stroke="#FDE047" stroke-width="3" />`;
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('wtLtr', '#082F49', 'ltr', 44, 66, 80)}
          <rect width="${W}" height="${H}" fill="url(#wtLtr)" />
          ${barsSvg}
          ${bs.svg}
        </svg>`,
      };
    }

    case 'candle_vault': {
      const candles = [
        { x: 90, y: 120, h: 120, c: '#22C55E' },
        { x: 165, y: 155, h: 95, c: '#22C55E' },
        { x: 240, y: 110, h: 145, c: '#EF4444' },
        { x: 315, y: 180, h: 135, c: '#EF4444' },
        { x: 390, y: 240, h: 155, c: '#EF4444' },
      ];
      const bs = makeBrushStack({
        x: 68,
        y: 445,
        maxW: 840,
        bg1: '#EAB308',
        fg1: '#310911',
        bg2: '#FFFFFF',
        fg2: '#4A0F1A',
        tilt: 0,
        seed: 181,
        ideal1: 72,
        ideal2: 64,
      });
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('cvBot', '#310911', 'btt', 34, 58, 76)}
          <rect width="${W}" height="${H}" fill="url(#cvBot)" />
          <!-- Blazing candlestick crash graphic -->
          ${candles
            .map(
              (cd) => `
              <line x1="${cd.x + 20}" y1="${cd.y - 34}" x2="${cd.x + 20}" y2="${cd.y + cd.h + 32}" stroke="${cd.c}" stroke-width="5" />
              <rect x="${cd.x}" y="${cd.y}" width="40" height="${cd.h}" rx="4" fill="${cd.c}" filter="url(#softDrop)" />
            `
            )
            .join('')}
          ${bs.svg}
        </svg>`,
      };
    }

    // ══════════════════ FAMILY F — SYMBOLIC MACRO (6) ══════════════════
    case 'gold_vs_ash': {
      const bs = makeBrushStack({
        x: 68,
        y: 120,
        maxW: 540,
        bg1: '#FDBA74',
        fg1: '#09343C',
        bg2: '#0E4D57',
        fg2: '#FFFBF5',
        tilt: -1.4,
        seed: 191,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('gaLtr', '#09343C', 'ltr', 44, 66, 80)}
          <rect width="${W}" height="${H}" fill="url(#gaLtr)" />
          <!-- Gold bullion bar stack icon -->
          <g transform="translate(76, 488)" filter="url(#cardShadow)">
            <polygon points="0,78 40,28 190,28 160,78" fill="#FDE047" />
            <rect x="0" y="78" width="160" height="44" fill="#D97706" />
            <polygon points="160,78 190,28 190,72 160,122" fill="#92400E" />
            <polygon points="180,98 220,48 370,48 340,98" fill="#94A3B8" />
            <rect x="180" y="98" width="160" height="44" fill="#475569" />
          </g>
          ${bs.svg}
        </svg>`,
      };
    }

    case 'domino_collapse': {
      const f1 = h.fitFontSize([l1], 490, 96, 56);
      const f2 = l2 ? h.fitFontSize([l2], 470, 74, 46) : 0;
      const y1 = l2 ? 276 : 340;
      const y2 = y1 + Math.round(f2 * 1.18) + 14;
      const subY = (l2 ? y2 : y1) + 72;
      const subFs = subHook ? h.fitFontSize([subHook], 460, 36, 24) : 0;
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: { x: 64, y: y1 - f1, w: 510, h: (subHook ? subY : l2 ? y2 : y1) - (y1 - f1) + 28 },
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <polygon points="0,0 778,0 558,${H} 0,${H}" fill="#1E0830" filter="url(#cardShadow)" />
          <line x1="778" y1="0" x2="558" y2="${H}" stroke="#F97316" stroke-width="12" />
          <polyline points="68,596 168,566 254,598 344,644 438,676" fill="none" stroke="#EF4444" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="438" cy="676" r="10" fill="#FACC15" />
          <text x="68" y="108" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" letter-spacing="4" fill="#FDBA74">${h.escapeXml(tagText)}</text>
          <text x="64" y="${y1}" font-family="${fontFamily}" font-size="${f1}" font-weight="900" fill="#FACC15" filter="url(#hlDrop)">${h.escapeXml(l1)}</text>
          ${l2 ? `<text x="64" y="${y2}" font-family="${fontFamily}" font-size="${f2}" font-weight="900" fill="#FFFFFF" filter="url(#hlDrop)">${h.escapeXml(l2)}</text>` : ''}
          ${
            subHook
              ? `<text x="68" y="${Math.min(556, subY)}" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#FDE68A">${h.escapeXml(subHook)}</text>`
              : ''
          }
        </svg>`,
      };
    }

    case 'chess_endgame': {
      const f1 = h.fitFontSize([l1], 560, 128, 70);
      const f2 = l2 ? h.fitFontSize([l2], 560, 104, 58) : 0;
      const y1 = l2 ? 326 : 374;
      const y2 = y1 + Math.round(f2 * 1.14) + 12;
      const subY = (l2 ? y2 : y1) + 74;
      const subFs = subHook ? h.fitFontSize([subHook], 540, 40, 26) : 0;
      const isDrop = /(पतन|3%|6 साल|बिक|crash|collapse|fall|loss|ख़त्म)/i.test(`${l1} ${l2} ${subHook}`);
      const accent = isDrop ? '#EF4444' : '#38BDF8';
      return {
        photoPosition: 'left',
        photoOpacity: 1,
        textBox: { x: 640, y: y1 - f1, w: 572, h: (subHook ? subY : l2 ? y2 : y1) - (y1 - f1) + 28 },
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('ceRtl', '#050B14', 'rtl', 36, 54, 68)}
          <rect width="${W}" height="${H}" fill="url(#ceRtl)" />
          <text x="1204" y="${y1 - f1 - 28}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" letter-spacing="4" fill="${isDrop ? '#FCA5A5' : '#93C5FD'}">${h.escapeXml(tagText)}</text>
          <text x="1204" y="${y1}" text-anchor="end" font-family="${fontFamily}" font-size="${f1}" font-weight="900" fill="#FFFFFF" filter="url(#hlDrop)">${h.escapeXml(l1)}</text>
          ${l2 ? `<text x="1204" y="${y2}" text-anchor="end" font-family="${fontFamily}" font-size="${f2}" font-weight="900" fill="${accent}" filter="url(#hlDrop)">${h.escapeXml(l2)}</text>` : ''}
          ${
            subHook
              ? `<text x="1204" y="${subY}" text-anchor="end" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#E2E8F0" filter="url(#softDrop)">${h.escapeXml(subHook)}</text>
                 <rect x="1084" y="${subY + 26}" width="120" height="4" fill="${accent}" />`
              : `<rect x="1024" y="${(l2 ? y2 : y1) + 34}" width="180" height="5" fill="${accent}" />`
          }
        </svg>`,
      };
    }

    case 'hourglass_gold': {
      const hl = makeHL(76, l2 ? 320 : 380, 108, 560, 'start', '#FFFFFF', '#22D3EE', '#060A24', 0, 0);
      const subY = hl.box.y + hl.box.h + 62;
      const subFs = subHook ? h.fitFontSize([subHook], 540, 38, 26) : 0;
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('cdLtr', '#070B22', 'ltr', 40, 60, 74)}
          <rect width="${W}" height="${H}" fill="url(#cdLtr)" />
          <text x="76" y="148" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" letter-spacing="4" fill="#67E8F9">${h.escapeXml(tagText)}</text>
          ${hl.svg}
          ${
            subHook
              ? `<text x="76" y="${Math.min(620, subY)}" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#E0F2FE" filter="url(#softDrop)">${h.escapeXml(subHook)}</text>`
              : ''
          }
          <rect x="76" y="628" width="240" height="4" fill="#1E293B" />
          <rect x="76" y="628" width="108" height="4" fill="#22D3EE" />
        </svg>`,
      };
    }

    case 'vault_wheel': {
      const spokes = Array.from({ length: 8 }, (_, i) => {
        const a = (i * 45 * Math.PI) / 180;
        return `<line x1="${235 + Math.cos(a) * 32}" y1="${566 + Math.sin(a) * 32}" x2="${235 + Math.cos(a) * 116}" y2="${566 + Math.sin(a) * 116}" stroke="#EAB308" stroke-width="14" stroke-linecap="round" />`;
      }).join('');
      const bs = makeBrushStack({
        x: 68,
        y: 158,
        maxW: 540,
        bg1: '#EAB308',
        fg1: '#310911',
        bg2: '#FFFFFF',
        fg2: '#4A0F1A',
        tilt: -1.1,
        seed: 229,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('vwLtr', '#310911', 'ltr', 46, 66, 80)}
          <rect width="${W}" height="${H}" fill="url(#vwLtr)" />
          <!-- Heavy brass bank vault door wheel cleanly in bottom-left -->
          <g filter="url(#cardShadow)">
            ${spokes}
            <circle cx="235" cy="566" r="102" fill="none" stroke="#EAB308" stroke-width="18" />
            <circle cx="235" cy="566" r="32" fill="#7F1D1D" stroke="#FEF08A" stroke-width="6" />
          </g>
          ${pill(68, 76, `VAULT FILE · ${tagText}`, '#7F1D1D', '#FEF08A', '#EAB308')}
          ${bs.svg}
        </svg>`,
      };
    }

    case 'shattered_glass': {
      const hl = makeHL(W / 2, l2 ? 536 : 582, 80, 960, 'middle', '#FFFFFF', '#FFE000', '#081736', 5, 4);
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <rect width="${W}" height="${H}" fill="#081736" opacity="0.34" />
          <!-- Explosive glass-fracture cracks radiating from left-center -->
          <g fill="none" stroke="#FFFFFF" stroke-linecap="round" opacity="0.82" filter="url(#softDrop)">
            <path d="M360,280 L110,16 M360,280 L610,20 M360,280 L50,510 M360,280 L560,460 M360,280 L360,0 M360,280 L0,255" stroke-width="5" />
            <path d="M210,150 L315,175 L465,135 M200,375 L340,395 L495,355" stroke="#FB7185" stroke-width="4" />
          </g>
          <path d="${h.buildBrushPolygonPath(130, 444, 1020, 230, 239, 14)}" fill="rgba(225,29,72,0.92)" filter="url(#cardShadow)" />
          ${hl.svg}
        </svg>`,
      };
    }

    // ══════════════════ FAMILY G — ARCHIVAL TIMELINE (6) ══════════════════
    case 'era_slices': {
      const bs = makeBrushStack({
        x: 68,
        y: 112,
        maxW: 620,
        bg1: '#FDBA74',
        fg1: '#09343C',
        bg2: '#FFFFFF',
        fg2: '#0E4D57',
        tilt: 0,
        seed: 241,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('esLtr', '#09343C', 'ltr', 40, 62, 76)}
          <rect width="${W}" height="${H}" fill="url(#esLtr)" />
          <!-- Tilted timeline seam bars with era stamps -->
          <line x1="420" y1="0" x2="340" y2="${H}" stroke="#FFFFFF" stroke-width="8" opacity="0.65" />
          <line x1="850" y1="0" x2="770" y2="${H}" stroke="#FFFFFF" stroke-width="8" opacity="0.65" />
          ${pill(80, 588, 'THEN', '#0E4D57', '#FDBA74', '#FDBA74')}
          ${pill(500, 588, 'PEAK', '#E06D3B', '#FFFFFF')}
          ${pill(920, 588, 'TODAY', '#2DD4BF', '#09343C')}
          ${bs.svg}
        </svg>`,
      };
    }

    case 'polaroid_scatter': {
      const bs = makeBrushStack({
        x: 68,
        y: 235,
        maxW: 515,
        bg1: '#FFE000',
        fg1: '#1C1410',
        bg2: '#9A1F2B',
        fg2: '#FFFFFF',
        tilt: -1.4,
        seed: 251,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <!-- Warm desk mat with giant tilted Polaroid cutout framing right photo -->
          <path fill-rule="evenodd" d="M0,0 H1280 V720 H0 Z M710,92 L1190,62 L1220,572 L740,602 Z" fill="#F6D3BC" />
          <polygon points="690,72 1210,40 1244,622 724,654" fill="none" stroke="#FFFFFF" stroke-width="26" filter="url(#cardShadow)" />
          <!-- Masking tape strips holding top Polaroid corners -->
          <rect x="665" y="45" width="96" height="32" fill="#FDE68A" opacity="0.88" transform="rotate(-24 713 61)" />
          <rect x="1155" y="18" width="96" height="32" fill="#FDE68A" opacity="0.88" transform="rotate(20 1203 34)" />
          ${pill(68, 108, tagText, '#1C1410', '#FCE6D6')}
          ${bs.svg}
          <text x="984" y="636" text-anchor="middle" font-family="Noto Serif Display, serif" font-size="24" font-weight="900" letter-spacing="1.5" fill="#5B4639" transform="rotate(-3.5 984 636)">ARCHIVE EXHIBIT</text>
        </svg>`,
      };
    }

    case 'lithograph_neon': {
      const hatch = Array.from({ length: 18 }, (_, i) => `<line x1="560" y1="${i * 44}" x2="1280" y2="${i * 44 - 220}" stroke="#EAB308" stroke-width="2" opacity="0.16" />`).join('');
      const bs = makeBrushStack({
        x: 618,
        y: 230,
        maxW: 580,
        bg1: '#EAB308',
        fg1: '#310911',
        bg2: '#FEF08A',
        fg2: '#310911',
        tilt: 1.6,
        seed: 263,
      });
      return {
        photoPosition: 'left',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <rect x="570" y="0" width="710" height="${H}" fill="#310911" opacity="1" />
          ${hatch}
          <rect x="570" y="0" width="14" height="${H}" fill="#EAB308" />
          ${pill(618, 118, `RETRO FILE · ${tagText}`, '#7F1D1D', '#FEF08A', '#EAB308')}
          ${bs.svg}
        </svg>`,
      };
    }

    case 'film_gate_35mm': {
      const sprockets = Array.from({ length: 14 }, (_, i) => {
        const sx = 32 + i * 90;
        return `<rect x="${sx}" y="12" width="44" height="24" rx="4" fill="#FDE68A" opacity="0.48" />
                <rect x="${sx}" y="${H - 36}" width="44" height="24" rx="4" fill="#FDE68A" opacity="0.48" />`;
      }).join('');
      const hl = makeHL(W / 2, 558, 82, 980, 'middle', '#FFFBEB', '#FFE000', '#0B0F19', 6, 4);
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('fgBot', '#0B0F19', 'btt', 30, 52, 72)}
          <rect width="${W}" height="${H}" fill="url(#fgBot)" />
          <rect x="0" y="0" width="${W}" height="48" fill="#0B0F19" />
          <rect x="0" y="${H - 48}" width="${W}" height="48" fill="#0B0F19" />
          ${sprockets}
          ${pill(58, 72, `35MM · ${tagText}`, '#F59E0B', '#0B0F19')}
          <text x="${W - 62}" y="102" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="24" font-weight="900" fill="#FDE68A">FRAME 01A ▸</text>
          ${hl.svg}
        </svg>`,
      };
    }

    case 'cut_paper_diorama': {
      const topBarH = l2 ? 274 : 218;
      const hl = makeHL(W / 2, l2 ? 128 : 158, 86, 1100, 'middle', '#FEF3C7', '#2DD4BF', '#1E0A04', 0, 0);
      const subFs = subHook ? h.fitFontSize([subHook], 860, 34, 24) : 0;
      return {
        photoPosition: 'center',
        photoOpacity: 1,
        textBox: { x: 80, y: 34, w: 1120, h: topBarH - 44 },
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <rect x="0" y="0" width="${W}" height="${topBarH}" fill="#230E07" filter="url(#cardShadow)" />
          <rect x="0" y="${topBarH - 8}" width="${W}" height="8" fill="#14B8A6" />
          <text x="64" y="48" font-family="JetBrains Mono, monospace" font-size="18" font-weight="800" letter-spacing="4" fill="#5EEAD4">${h.escapeXml(tagText)}</text>
          <text x="${W - 64}" y="48" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="18" font-weight="800" letter-spacing="3" fill="#FED7AA">SPECIAL EDITION</text>
          ${hl.svg}
          ${
            subHook
              ? `<rect x="240" y="${H - 82}" width="${W - 480}" height="52" rx="4" fill="rgba(18,8,4,0.84)" />
                 <text x="${W / 2}" y="${H - 46}" text-anchor="middle" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#FEF3C7">${h.escapeXml(subHook)}</text>`
              : ''
          }
        </svg>`,
      };
    }

    case 'passport_folio': {
      const bs = makeBrushStack({
        x: 68,
        y: 120,
        maxW: 550,
        bg1: '#141312',
        fg1: '#FAF6EE',
        bg2: '#DC2626',
        fg2: '#FFFFFF',
        tilt: 0,
        seed: 283,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('pfLtr', '#FAF6EE', 'ltr', 46, 66, 80)}
          <rect width="${W}" height="${H}" fill="url(#pfLtr)" />
          <!-- Perforated official dossier border -->
          <rect x="26" y="26" width="${W - 52}" height="${H - 52}" fill="none" stroke="#141312" stroke-width="5" stroke-dasharray="14 10" />
          <!-- Tilted official circular passport stamp -->
          <g transform="translate(185,555) rotate(-14)" filter="url(#softDrop)">
            <circle cx="0" cy="0" r="88" fill="none" stroke="#DC2626" stroke-width="8" />
            <circle cx="0" cy="0" r="70" fill="none" stroke="#DC2626" stroke-width="3" stroke-dasharray="8 6" />
            <text x="0" y="6" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="24" font-weight="900" fill="#DC2626">${h.escapeXml(tagText.slice(0, 9))}</text>
            <text x="0" y="34" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="14" font-weight="900" fill="#DC2626">VERIFIED FILE</text>
          </g>
          ${bs.svg}
        </svg>`,
      };
    }

    // ══════════════════ FAMILY H — SPOTLIGHT & DATA (6) ══════════════════
    case 'glass_data_card': {
      const bs = makeBrushStack({
        x: 68,
        y: 158,
        maxW: 515,
        bg1: '#F59E0B',
        fg1: '#0B1D42',
        bg2: '#FFFFFF',
        fg2: '#0F2E6B',
        tilt: -1.1,
        seed: 293,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('gdLtr', '#0B1D42', 'ltr', 46, 66, 80)}
          <rect width="${W}" height="${H}" fill="url(#gdLtr)" />
          <!-- Compact frosted glass analytics card below left headline -->
          <g transform="translate(68, 448)" filter="url(#cardShadow)">
            <rect x="0" y="0" width="490" height="216" rx="22" fill="rgba(11,29,66,0.88)" stroke="rgba(255,255,255,0.52)" stroke-width="3" />
            <text x="32" y="72" font-family="${fontFamily}" font-size="48" font-weight="900" fill="#FFE000">${h.escapeXml(bigStat.slice(0, 9))}</text>
            <text x="32" y="110" font-family="JetBrains Mono, monospace" font-size="18" font-weight="800" fill="#93C5FD">${h.escapeXml(tagText && tagText !== 'CASE FILE' ? `${tagText} // DATA` : 'FINANCIAL DATA')}</text>
            <rect x="275" y="122" width="52" height="62" rx="8" fill="#38BDF8" />
            <rect x="342" y="84" width="52" height="100" rx="8" fill="#F59E0B" />
            <rect x="409" y="42" width="52" height="142" rx="8" fill="#22C55E" />
          </g>
          ${pill(68, 76, `DATA SNAPSHOT`, '#1D4ED8', '#FFFFFF')}
          ${bs.svg}
        </svg>`,
      };
    }

    case 'trend_curve_glow': {
      const bs = makeBrushStack({
        x: 68,
        y: 120,
        maxW: 600,
        bg1: '#FFE000',
        fg1: '#052E24',
        bg2: '#FFFFFF',
        fg2: '#064E3B',
        tilt: -0.9,
        seed: 307,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('tcLtr', '#052E24', 'ltr', 44, 66, 80)}
          <rect width="${W}" height="${H}" fill="url(#tcLtr)" />
          <!-- Sweeping exponential neon growth curve -->
          <path d="M-20,645 C240,625 360,445 580,485 C800,525 890,265 1175,152 L1175,720 L-20,720 Z" fill="#34D399" opacity="0.22" />
          <path d="M-20,645 C240,625 360,445 580,485 C800,525 890,265 1175,152" fill="none" stroke="#D4AF37" stroke-width="24" stroke-linecap="round" filter="url(#cardShadow)" />
          <path d="M-20,645 C240,625 360,445 580,485 C800,525 890,265 1175,152" fill="none" stroke="#FEF08A" stroke-width="8" stroke-linecap="round" />
          <circle cx="1175" cy="152" r="28" fill="#FFFFFF" stroke="#D4AF37" stroke-width="10" filter="url(#hlDrop)" />
          ${bs.svg}
        </svg>`,
      };
    }

    case 'isometric_island': {
      const hl = makeHL(1204, l2 ? 314 : 374, 112, 560, 'end', '#FFFFFF', '#38BDF8', '#040914', 0, 0);
      const subY = hl.box.y + hl.box.h + 62;
      const subFs = subHook ? h.fitFontSize([subHook], 540, 38, 26) : 0;
      return {
        photoPosition: 'left',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('msRtl', '#051126', 'rtl', 42, 60, 74)}
          <rect width="${W}" height="${H}" fill="url(#msRtl)" />
          <rect x="${W - 14}" y="0" width="14" height="${H}" fill="#38BDF8" />
          <text x="1204" y="148" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" letter-spacing="4" fill="#7DD3FC">${h.escapeXml(tagText)}</text>
          ${hl.svg}
          ${
            subHook
              ? `<text x="1204" y="${Math.min(640, subY)}" text-anchor="end" font-family="${fontFamily}" font-size="${subFs}" font-weight="700" fill="#FDE047" filter="url(#softDrop)">${h.escapeXml(subHook)}</text>`
              : `<rect x="1044" y="${Math.min(610, hl.box.y + hl.box.h + 26)}" width="160" height="5" fill="#FDE047" />`
          }
        </svg>`,
      };
    }

    case 'highkey_cutout': {
      const hl = makeHL(W / 2, l2 ? 534 : 582, 76, 940, 'middle', '#0F172A', '#B91C1C', '#FFFFFF', 0, 0);
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <rect x="0" y="0" width="${W}" height="${H}" fill="url(#halftone)" opacity="0.22" />
          <!-- Giant acid-lime high-key pill with generous Devanagari vertical padding -->
          <rect x="108" y="432" width="${W - 216}" height="248" rx="112" fill="#BEF264" stroke="#0F172A" stroke-width="10" filter="url(#cardShadow)" />
          ${h.buildBurstRaysSvg(104, 556, 'left', '#0F172A', 26)}
          ${h.buildBurstRaysSvg(W - 104, 556, 'right', '#0F172A', 26)}
          ${pill(64, 52, tagText, '#0F172A', '#BEF264')}
          ${hl.svg}
        </svg>`,
      };
    }

    case 'photo_interleave': {
      const hl = makeHL(W / 2, l2 ? 524 : 570, 78, 960, 'middle', '#0A0D12', '#EF4444', 'rgba(255,255,255,0.94)', 0, 0);
      return {
        photoPosition: 'north',
        photoOpacity: 1,
        textBox: hl.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          <!-- Clean Vox-style top & bottom white matte bars -->
          <rect x="0" y="0" width="${W}" height="88" fill="#FFFFFF" />
          <rect x="0" y="${H - 54}" width="${W}" height="54" fill="#FFFFFF" />
          <text x="64" y="56" font-family="Noto Sans Display, sans-serif" font-size="30" font-weight="900" letter-spacing="2" fill="#0A0D12">FINANCE <tspan fill="#EF4444">EXPLAINED</tspan></text>
          <text x="${W - 64}" y="56" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="24" font-weight="900" fill="#EF4444">${h.escapeXml(tagText)}</text>
          <path d="${h.buildBrushPolygonPath(112, 428, W - 224, 224, 149, 10)}" fill="rgba(255,255,255,0.96)" filter="url(#cardShadow)" />
          <rect x="112" y="428" width="20" height="224" fill="#EF4444" />
          ${hl.svg}
        </svg>`,
      };
    }

    case 'spotlight_silhouette':
    default: {
      const bs = makeBrushStack({
        x: 68,
        y: 230,
        maxW: 540,
        bg1: '#E11D48',
        fg1: '#FFFFFF',
        bg2: '#FFFFFF',
        fg2: '#081736',
        tilt: -1.8,
        seed: 331,
      });
      return {
        photoPosition: 'right',
        photoOpacity: 1,
        textBox: bs.box,
        svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${defs}
          ${fadeGrad('ssLtr', '#081736', 'ltr', 46, 68, 82)}
          <rect width="${W}" height="${H}" fill="url(#ssLtr)" />
          <!-- Dramatic diagonal stage spotlight beam from top-left -->
          <polygon points="0,0 240,0 1160,720 620,720" fill="#FFE4E6" opacity="0.16" />
          ${pill(68, 120, `SPOTLIGHT · ${tagText}`, '#081736', '#FFE4E6', '#E11D48')}
          ${bs.svg}
          ${h.buildBurstRaysSvg(618, 295, 'right', '#FFE000', 26)}
        </svg>`,
      };
    }
  }
}
