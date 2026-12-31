import sharp from 'sharp';
import {
  THUMBNAIL_HEIGHT,
  THUMBNAIL_MAX_BYTES,
  THUMBNAIL_WIDTH,
  type ThumbnailStyleSpec,
} from '../../shared/thumbnailStyles52';
import {
  FLAGSHIP_ART_DIRECTIONS,
  resolveTexturePath,
  type FlagshipStyleId,
} from './thumbnail_art_direction';
import { resizeSanitizedThumbnailSource } from './thumbnail_similarity';

const W = THUMBNAIL_WIDTH;
const H = THUMBNAIL_HEIGHT;

export interface FlagshipRenderResult {
  jpegBuffer: Buffer;
  textBox: { x: number; y: number; w: number; h: number };
  renderMode: 'ai_scene' | 'local_textured';
}

function escapeXml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function estUnits(text: string): number {
  let u = 0;
  for (const ch of text) {
    if (/[\u093E-\u094D\u0901-\u0903\u093C\u0962\u0963]/.test(ch)) u += 0.16;
    else if (/[\u0900-\u097F]/.test(ch)) u += 0.88;
    else if (ch === ' ') u += 0.36;
    else if (/[,.'!|]/.test(ch)) u += 0.32;
    else if (/[MW@₹]/.test(ch)) u += 0.96;
    else u += 0.62;
  }
  return Math.max(1, u);
}

function fitSize(text: string, maxW: number, ideal: number, minSize = 46, widthFactor = 0.64): number {
  const units = estUnits(text);
  return Math.max(minSize, Math.min(ideal, Math.floor(maxW / (units * widthFactor))));
}

function splitHeroAndRest(headline: string): {
  heroLine: string;
  restLine: string;
  heroToken: string | null;
} {
  const words = headline.trim().split(/\s+/).filter(Boolean);
  const numIdx = words.findIndex((w) => /[₹$€£%\d\u0966-\u096F]/.test(w));
  if (numIdx === 0 && words.length >= 2) {
    const take = /^(करोड़|लाख|अरब|खरब|crore|lakh|cr|billion|million)$/i.test(words[1]) ? 2 : 1;
    return {
      heroLine: words.slice(0, take).join(' '),
      restLine: words.slice(take).join(' '),
      heroToken: words[0],
    };
  }
  const mid = Math.max(1, Math.ceil(words.length / 2));
  return {
    heroLine: words.slice(0, mid).join(' '),
    restLine: words.slice(mid).join(' '),
    heroToken: numIdx >= 0 ? words[numIdx] : null,
  };
}

/** Organic hand-painted ragged highlight brush stroke (subtle texture feel, zero flat boxy edges). */
function organicBrushPath(x: number, y: number, w: number, h: number, seed = 11, amp = 10): string {
  const rng = (n: number) => {
    const v = Math.sin(seed * 19.31 + n * 71.17) * 43758.5453;
    return v - Math.floor(v);
  };
  const pts: string[] = [];
  pts.push(`${(x - rng(1) * amp).toFixed(1)},${(y + 4).toFixed(1)}`);
  for (let i = 1; i <= 8; i++) {
    pts.push(`${(x + (w * i) / 8).toFixed(1)},${(y + (rng(i + 2) - 0.5) * amp * 0.65).toFixed(1)}`);
  }
  for (let j = 1; j <= 4; j++) {
    pts.push(`${(x + w + (rng(20 + j) - 0.15) * amp * 1.5).toFixed(1)},${(y + (h * j) / 4.2).toFixed(1)}`);
  }
  for (let i = 8; i >= 0; i--) {
    pts.push(`${(x + (w * i) / 8).toFixed(1)},${(y + h + (rng(40 + i) - 0.5) * amp * 0.7).toFixed(1)}`);
  }
  for (let j = 3; j >= 1; j--) {
    pts.push(`${(x - (rng(60 + j) - 0.1) * amp * 1.5).toFixed(1)},${(y + (h * j) / 4).toFixed(1)}`);
  }
  return `M ${pts.join(' L ')} Z`;
}

/** Soft cinematic edge vignette SVG (adds genuine optical depth without harsh dark boxes). */
function vignetteSvg(opacity = 0.45): string {
  return `<radialGradient id="cineVig" cx="56%" cy="46%" r="68%">
    <stop offset="52%" stop-color="#000000" stop-opacity="0" />
    <stop offset="100%" stop-color="#000000" stop-opacity="${opacity.toFixed(2)}" />
  </radialGradient>
  <rect width="${W}" height="${H}" fill="url(#cineVig)" />`;
}

async function applyOpticalScreenOverlay(
  baseBuffer: Buffer,
  textureKey: 'light_leak_smoke' | 'cracked_glass',
  opacity = 0.42
): Promise<Buffer> {
  const texPath = resolveTexturePath(textureKey);
  if (!texPath) return baseBuffer;
  const texBuf = await sharp(texPath)
    .resize(W, H, { fit: 'cover' })
    .linear(opacity, 0)
    .toBuffer();
  return sharp(baseBuffer)
    .composite([{ input: texBuf, blend: 'screen', top: 0, left: 0 }])
    .toBuffer();
}

/** Prepares a real textured cream newsprint left half with crisp torn edge for local fallback mode. */
async function buildLocalTornPaperBase(photoPath: string): Promise<Buffer> {
  const { pipeline } = await resizeSanitizedThumbnailSource(photoPath, W, H, 'right');
  const photo = await pipeline
    .modulate({ saturation: 0.42, brightness: 1.02 })
    .linear(1.18, -10)
    .sharpen({ sigma: 1.0 })
    .ensureAlpha()
    .png()
    .toBuffer();

  const paperPath = resolveTexturePath('aged_newsprint');
  const tornEdge =
    'M0,0 L718,0 L688,68 L712,146 L664,230 L692,318 L646,412 L674,510 L622,605 L652,720 L0,720 Z';
  const paperWhiteRim =
    'M718,0 L688,68 L712,146 L664,230 L692,318 L646,412 L674,510 L622,605 L652,720 L668,720 L638,605 L690,510 L662,412 L708,318 L680,230 L728,146 L704,68 L734,0 Z';

  if (!paperPath) {
    const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <path d="${tornEdge}" fill="#EDE0C8" />
      <path d="${paperWhiteRim}" fill="#FFFFFF" opacity="0.92" />
    </svg>`;
    return sharp(photo).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).png().toBuffer();
  }

  const paperCrop = await sharp(paperPath)
    .resize(W, H, { fit: 'cover', position: 'center' })
    .ensureAlpha()
    .png()
    .toBuffer();

  const maskSvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <path d="${tornEdge}" fill="#FFFFFF" />
  </svg>`;
  const maskPng = await sharp(Buffer.from(maskSvg)).png().toBuffer();

  // Explicit PNG output preserves alpha transparency outside the torn paper polygon
  const maskedPaper = await sharp(paperCrop)
    .composite([{ input: maskPng, blend: 'dest-in' }])
    .ensureAlpha()
    .png()
    .toBuffer();

  const rimSvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs><filter id="pShadow"><feDropShadow dx="12" dy="0" stdDeviation="12" flood-color="#000000" flood-opacity="0.48"/></filter></defs>
    <path d="${paperWhiteRim}" fill="#FAF5EA" filter="url(#pShadow)" />
  </svg>`;
  const rimPng = await sharp(Buffer.from(rimSvg)).png().toBuffer();

  return sharp(photo)
    .composite([
      { input: rimPng, top: 0, left: 0 },
      { input: maskedPaper, top: 0, left: 0 },
    ])
    .png()
    .toBuffer();
}

const STORY_TITLE_UNIT_RE =
  /^(साल|सालों|टन|करोड़|लाख|अरब|खरब|हज़ार|हजार|हफ्ते|हफ़्ते|महीने|दिन|रुपये|पाउंड|डॉलर|प्रतिशत|crore|crores|lakh|lakhs|cr|billion|million|trillion|tons?|tonnes?|years?|yrs?|%|₹)$/i;

const STORY_TITLE_STOPWORDS = new Set([
  'का', 'की', 'के', 'में', 'से', 'को', 'ने', 'पर', 'तो', 'और', 'या', 'है', 'था', 'थे', 'थी', 'हैं', 'जो', 'एक', 'अपना', 'अपनी', 'अपने', 'जब', 'कैसे',
  'the', 'of', 'a', 'an', 'to', 'in', 'for', 'on', 'at', 'by', 'and', 'or', 'is', 'was', 'with',
]);

/**
 * Cleans a documentary story title for thumbnail display (strips trailing channel suffixes,
 * keeps numeric commas/decimals intact, caps cleanly at word boundary, avoids duplicating shortHeadline).
 */
export function cleanStoryTitleForThumbnail(
  raw?: string | null,
  shortHeadline?: string,
  maxChars = 88
): string | undefined {
  const cleaned = String(raw || '')
    .replace(/\s*\|\s*finance\s+ki\s+files\b.*$/i, '')
    .replace(/\s*[-–—]\s*finance\s+ki\s+files\b.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return undefined;

  const norm = (v: string) =>
    v
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '')
      .trim();
  if (shortHeadline && norm(cleaned) === norm(shortHeadline)) {
    return undefined;
  }

  if (cleaned.length <= maxChars) return cleaned;
  const words = cleaned.split(' ').filter(Boolean);
  let out = '';
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > maxChars - 1) break;
    out = next;
  }
  const outWords = out.split(' ').filter(Boolean);
  while (outWords.length > 3 && STORY_TITLE_STOPWORDS.has(outWords[outWords.length - 1].toLowerCase())) {
    outWords.pop();
  }
  const finalStr = outWords.join(' ').replace(/[,:;—–-]+$/, '').trim();
  return finalStr ? `${finalStr}…` : undefined;
}

export interface MeasuredTextBounds {
  width: number;
  ascent: number;
  descent: number;
  height: number;
}

const textBoundsCache = new Map<string, MeasuredTextBounds>();

/**
 * Measures exact rendered pixel bounds of an SVG text run via sharp/librsvg/Pango.
 * Eliminates heuristic Devanagari width errors that cause oversized empty pills or cramped edges.
 */
export async function measureSvgTextBounds(
  innerSvg: string,
  fontFamily: string,
  fontSize: number,
  fontWeight = 800
): Promise<MeasuredTextBounds> {
  const key = `${fontFamily}|${fontSize}|${fontWeight}|${innerSvg}`;
  const cached = textBoundsCache.get(key);
  if (cached) return cached;

  const fallback: MeasuredTextBounds = {
    width: Math.ceil(estUnits(innerSvg.replace(/<[^>]+>/g, '')) * fontSize * 0.62),
    ascent: Math.ceil(fontSize * 0.88),
    descent: Math.ceil(fontSize * 0.28),
    height: Math.ceil(fontSize * 1.16),
  };

  try {
    const canvasW = 1600;
    const canvasH = Math.max(120, Math.ceil(fontSize * 3.2));
    const baseX = 48;
    const baseY = Math.round(canvasH * 0.68);
    const svg = `<svg width="${canvasW}" height="${canvasH}" xmlns="http://www.w3.org/2000/svg"><text xml:space="preserve" x="${baseX}" y="${baseY}" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${fontWeight}" fill="#FFFFFF">${innerSvg}</text></svg>`;
    const { data, info } = await sharp(Buffer.from(svg, 'utf-8'))
      .raw()
      .toBuffer({ resolveWithObject: true });

    let minX = info.width;
    let maxX = -1;
    let minY = info.height;
    let maxY = -1;
    const ch = info.channels;
    for (let y = 0; y < info.height; y++) {
      const rowOff = y * info.width * ch;
      for (let x = 0; x < info.width; x++) {
        if (data[rowOff + x * ch + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return fallback;

    const measured: MeasuredTextBounds = {
      width: maxX - minX + 1,
      ascent: Math.max(Math.ceil(fontSize * 0.65), baseY - minY),
      descent: Math.max(Math.ceil(fontSize * 0.16), maxY - baseY),
      height: maxY - minY + 1,
    };
    if (textBoundsCache.size > 240) {
      const firstKey = textBoundsCache.keys().next().value;
      if (firstKey) textBoundsCache.delete(firstKey);
    }
    textBoundsCache.set(key, measured);
    return measured;
  } catch {
    return fallback;
  }
}

/**
 * Balanced 1- or 2-line Devanagari/Latin story-title wrapper.
 * Prefers natural clause breaks (`:`, `—`, `?`) and avoids breaking number+unit pairs (`47 टन`, `233 साल`).
 */
export function wrapStoryTitleLines(
  title: string,
  maxWidthPx: number,
  fontSize: number,
  maxLines = 2,
  widthFactor = 0.60
): string[] {
  const clean = String(title || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const estPx = (s: string) => estUnits(s) * fontSize * widthFactor;
  if (maxLines <= 1 || estPx(clean) <= maxWidthPx) {
    return [clean];
  }
  const words = clean.split(' ').filter(Boolean);
  if (words.length <= 2) return [clean];

  let bestIdx = Math.ceil(words.length / 2);
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const w1 = estPx(l1);
    const w2 = estPx(l2);
    let score = Math.abs(w1 - w2);

    // Strongly penalize overflow beyond maxWidthPx
    if (w1 > maxWidthPx) score += (w1 - maxWidthPx) * 4;
    if (w2 > maxWidthPx) score += (w2 - maxWidthPx) * 4;

    const prev = words[i - 1];
    const curr = words[i];
    // Natural clause break bonus right after colon / em-dash / question mark
    if (/[:—–?।|]$/.test(prev)) {
      score -= Math.min(180, maxWidthPx * 0.28);
    }
    // Never split number and its unit ("46.9" | "टन", "233" | "साल")
    if (/[\d\u0966-\u096F]/.test(prev) && STORY_TITLE_UNIT_RE.test(curr)) {
      score += 360;
    }
    // Avoid orphan single short word on line 2
    if (words.length - i === 1) score += 160;
    // Slight preference to not leave dangling preposition at end of line 1
    if (STORY_TITLE_STOPWORDS.has(prev.toLowerCase()) && !/[:—–?]$/.test(prev)) {
      score += 24;
    }

    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')].filter(Boolean);
}

/**
 * Renders a single story-title line as SVG `<tspan>` tokens with visually balanced
 * inter-word spacing (uses NBSP so librsvg never collapses spaces between `<tspan>`s,
 * adds crisp breathing room between Devanagari words, and trims excessive optical gap after colons)
 * while highlighting numbers, years, currencies, and immediately following units.
 */
export function renderStoryTitleTspans(
  line: string,
  baseColor: string,
  accentColor: string,
  fontSize = 30
): string {
  const words = line.split(/\s+/).filter(Boolean);
  const isNumToken = (w: string) => /^[₹$€£(]*[\d,.\u0966-\u096F]+[%):—–,-]*$/.test(w);
  const hasDeva = (w: string) => /[\u0900-\u097F]/.test(w);
  const devaGapDx = Math.max(2, Math.round(fontSize * 0.08));
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prev = i > 0 ? words[i - 1] : '';
    const isHighlight =
      isNumToken(w) ||
      (isNumToken(prev) && STORY_TITLE_UNIT_RE.test(w.replace(/[,:;—–?।)]+$/, '')));
    const color = isHighlight ? accentColor : baseColor;
    if (i > 0) {
      const prevEndsColon = /[:—–]$/.test(prev);
      const needsExtraBreath = !prevEndsColon && (hasDeva(prev) || hasDeva(w));
      const dxVal = prevEndsColon ? -Math.max(1, Math.round(fontSize * 0.04)) : needsExtraBreath ? devaGapDx : 0;
      const dxAttr = dxVal !== 0 ? ` dx="${dxVal}"` : '';
      out.push(`<tspan fill="${baseColor}">\u00A0</tspan>`);
      out.push(`<tspan fill="${color}"${dxAttr}>${escapeXml(w)}</tspan>`);
    } else {
      out.push(`<tspan fill="${color}">${escapeXml(w)}</tspan>`);
    }
  }
  return out.join('');
}

async function fitWrappedStoryTitleMeasured(
  text: string,
  maxWidthPx: number,
  fontFamily: string,
  idealSize: number,
  minSize: number,
  accentColor: string,
  textColor: string,
  maxLines = 2,
  widthFactor = 0.60
): Promise<{ lines: string[]; fontSize: number; bounds: MeasuredTextBounds[] }> {
  let size = idealSize;
  while (size >= minSize) {
    const lines = wrapStoryTitleLines(text, maxWidthPx, size, maxLines, widthFactor);
    const bounds = await Promise.all(
      lines.map((ln) =>
        measureSvgTextBounds(renderStoryTitleTspans(ln, textColor, accentColor, size), fontFamily, size, 800)
      )
    );
    const widest = Math.max(0, ...bounds.map((b) => b.width));
    if (widest <= maxWidthPx || size === minSize) {
      return { lines, fontSize: size, bounds };
    }
    size -= 2;
  }
  const lines = wrapStoryTitleLines(text, maxWidthPx, minSize, maxLines, widthFactor);
  const bounds = await Promise.all(
    lines.map((ln) =>
      measureSvgTextBounds(renderStoryTitleTspans(ln, textColor, accentColor, minSize), fontFamily, minSize, 800)
    )
  );
  return { lines, fontSize: minSize, bounds };
}

async function buildWrappedStoryTitleSvg(params: {
  text: string;
  x: number;
  topY: number;
  maxWidthPx: number;
  fontFamily: string;
  idealSize: number;
  minSize: number;
  textColor: string;
  accentColor: string;
  barColor?: string;
  anchor?: 'start' | 'middle';
  filterId?: string;
  lineGapRatio?: number;
  maxLines?: number;
  widthFactor?: number;
  plateFill?: string;
  plateOpacity?: number;
  padX?: number;
  padY?: number;
  maxBottomY?: number;
}): Promise<{ svg: string; topY: number; bottomY: number; plateW: number; plateH: number }> {
  const {
    text,
    x,
    topY,
    maxWidthPx,
    fontFamily,
    idealSize,
    minSize,
    textColor,
    accentColor,
    barColor,
    anchor = 'start',
    filterId,
    lineGapRatio = 0.50,
    maxLines = 2,
    widthFactor = 0.60,
    plateFill,
    plateOpacity = 0.62,
    padX = 24,
    padY = 16,
    maxBottomY = H - 20,
  } = params;

  const hasBar = Boolean(barColor && anchor === 'start');
  const barW = hasBar ? 6 : 0;
  const barGap = hasBar ? 18 : 0;
  const leftInset = plateFill ? padX : 0;
  const rightInset = plateFill ? padX : 0;
  const textMaxW = Math.max(180, maxWidthPx - (hasBar ? barW + barGap : 0) - leftInset - rightInset);

  const { lines, fontSize, bounds } = await fitWrappedStoryTitleMeasured(
    text,
    textMaxW,
    fontFamily,
    idealSize,
    minSize,
    accentColor,
    textColor,
    maxLines,
    widthFactor
  );

  const maxAscent = Math.max(Math.ceil(fontSize * 0.78), ...bounds.map((b) => b.ascent));
  const maxDescent = Math.max(Math.ceil(fontSize * 0.22), ...bounds.map((b) => b.descent));
  const maxInkH = maxAscent + maxDescent;
  const lineStep = Math.round(Math.max(fontSize * 1.48, maxInkH + Math.max(14, fontSize * lineGapRatio)));
  const widestLinePx = Math.max(1, ...bounds.map((b) => b.width));

  const contentH = maxInkH + (lines.length - 1) * lineStep;
  const plateH = contentH + (plateFill ? padY * 2 : 0);
  const clampedTopY =
    topY + plateH > maxBottomY ? Math.max(16, maxBottomY - plateH) : topY;

  const firstBaselineY = clampedTopY + (plateFill ? padY : 0) + maxAscent;
  const textX = anchor === 'middle' ? x : x + leftInset + barW + barGap;
  const plateW = Math.min(W - 40, Math.ceil(widestLinePx + (hasBar ? barW + barGap : 0) + leftInset + rightInset));
  const plateX = anchor === 'middle' ? Math.round(x - plateW / 2) : Math.round(x);
  const filterAttr = filterId ? ` filter="url(#${filterId})"` : '';

  const plateSvg = plateFill
    ? `<rect x="${Math.max(16, plateX)}" y="${Math.round(clampedTopY)}" width="${plateW}" height="${Math.round(plateH)}" rx="10" fill="${plateFill}" fill-opacity="${plateOpacity.toFixed(2)}" />`
    : '';
  const barY = plateFill ? clampedTopY + 10 : clampedTopY + 2;
  const barH = plateFill ? Math.max(20, plateH - 20) : Math.max(20, contentH - 4);
  const barSvg = hasBar
    ? `<rect x="${Math.round(x + leftInset)}" y="${Math.round(barY)}" width="${barW}" height="${Math.round(barH)}" rx="3" fill="${barColor}" />`
    : '';

  const linesSvg = lines
    .map((ln, idx) => {
      const ly = firstBaselineY + idx * lineStep;
      return `<text xml:space="preserve" x="${Math.round(textX)}" y="${Math.round(ly)}" text-anchor="${anchor}" font-family="${fontFamily}" font-size="${fontSize}" font-weight="800"${filterAttr}>${renderStoryTitleTspans(ln, textColor, accentColor, fontSize)}</text>`;
    })
    .join('\n      ');

  return {
    svg: `${plateSvg}${barSvg}${linesSvg}`,
    topY: clampedTopY,
    bottomY: clampedTopY + plateH,
    plateW,
    plateH,
  };
}

/**
 * Studio-grade Hybrid Compositor for the 5 Flagship Art Direction styles.
 * - Uses full photorealistic scene backdrops when AI scene art is provided (zero cartoon SVG props!).
 * - Uses real optical PNG textures (`light_leak_smoke`, `cracked_glass`, `aged_newsprint`) on local fallback.
 * - Renders installed display fonts (`Noto Sans Devanagari`, `Noto Serif Devanagari`, `Noto Sans Display`, `Noto Serif Display`, `JetBrains Mono`)
 *   with multi-scale focal typography, metallic gradients, balanced story titles, and realistic ambient shadow bloom.
 */
export async function renderFlagshipThumbnailHybrid(params: {
  style: ThumbnailStyleSpec;
  imagePath: string;
  headline: string;
  supportingHook?: string;
  storyTitle?: string;
  yearTag?: string;
  isAiScene: boolean;
}): Promise<FlagshipRenderResult> {
  const { style, imagePath, headline, supportingHook, storyTitle, yearTag, isAiScene } = params;
  const spec = FLAGSHIP_ART_DIRECTIONS[style.id as FlagshipStyleId];
  const { heroLine, restLine } = splitHeroAndRest(headline);
  const subHook = (supportingHook || '').trim();
  const displayStoryTitle = cleanStoryTitleForThumbnail(storyTitle, headline) || subHook;
  const tag = (yearTag || 'CASE FILE').trim().toUpperCase();
  const hasDevanagari = /[\u0900-\u097F]/.test(`${headline} ${displayStoryTitle}`);

  let base: Buffer;

  if (style.id === 'a01_paper_tear' && !isAiScene) {
    base = await buildLocalTornPaperBase(imagePath);
  } else {
    const { pipeline } = await resizeSanitizedThumbnailSource(
      imagePath,
      W,
      H,
      style.id === 'b08_vertical_split_50' ? 'north' : 'right'
    );
    base = await pipeline
      .modulate({
        saturation: style.id === 'a04_redacted_memo' ? 1.12 : 1.18,
        brightness: style.id === 'a04_redacted_memo' ? 1.04 : 1.02,
      })
      .linear(style.id === 'e29_noir_rain_glow' ? 1.12 : 1.08, style.id === 'e29_noir_rain_glow' ? -5 : -3)
      .sharpen({ sigma: 0.9 })
      .toBuffer();
  }

  // Real optical screen-blend finishes (only subtle on AI scenes, stronger on local fallback!)
  if (style.id === 'e29_noir_rain_glow' || style.id === 'f35_gold_vs_ash') {
    base = await applyOpticalScreenOverlay(base, 'light_leak_smoke', isAiScene ? 0.24 : 0.56);
  } else if (style.id === 'b08_vertical_split_50') {
    base = await applyOpticalScreenOverlay(base, 'cracked_glass', isAiScene ? 0.22 : 0.42);
  }

  let overlaySvg = '';
  let textBox = { x: 64, y: 180, w: 620, h: 360 };

  // ── 1) DARK CINEMA INVESTIGATION (MagnatesMedia) ───────────────────────────
  if (style.id === 'e29_noir_rain_glow') {
    const hasStoryTitle = Boolean(displayStoryTitle);
    const f1 = fitSize(heroLine, 600, hasDevanagari ? 116 : 132, 68);
    const f2 = restLine ? fitSize(restLine, 580, hasDevanagari ? 62 : 68, 38) : 0;
    const heroFont = hasDevanagari ? 'Noto Sans Devanagari, Noto Sans Display, sans-serif' : 'Noto Sans Display, sans-serif';
    const subFont = 'Noto Sans Devanagari, Noto Sans Display, sans-serif';
    const y1 = hasStoryTitle ? (restLine ? 250 : 292) : restLine ? 316 : 386;
    const y2 = restLine ? y1 + Math.round(f2 * 1.32) + 18 : y1;
    const ruleY = y2 + 28;
    const storyBlock = hasStoryTitle
      ? await buildWrappedStoryTitleSvg({
          text: displayStoryTitle,
          x: 72,
          topY: ruleY + 26,
          maxWidthPx: 620,
          fontFamily: subFont,
          idealSize: 34,
          minSize: 24,
          textColor: '#F8FAFC',
          accentColor: '#FDE047',
          barColor: '#EF4444',
          filterId: 'subShadow',
          plateFill: '#05070D',
          plateOpacity: isAiScene ? 0.62 : 0.48,
          padX: 20,
          padY: 16,
          maxBottomY: 684,
        })
      : null;
    textBox = {
      x: 70,
      y: y1 - f1,
      w: 620,
      h: (storyBlock ? storyBlock.bottomY : y2) - (y1 - f1) + 28,
    };

    overlaySvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="leftObs" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#05060A" stop-opacity="${isAiScene ? '0.88' : '0.96'}" />
          <stop offset="48%" stop-color="#06080E" stop-opacity="${isAiScene ? '0.62' : '0.88'}" />
          <stop offset="76%" stop-color="#06080E" stop-opacity="0.0" />
        </linearGradient>
        <linearGradient id="goldMetal" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFF3B0" />
          <stop offset="38%" stop-color="#F5B82E" />
          <stop offset="72%" stop-color="#D97706" />
          <stop offset="100%" stop-color="#9A3412" />
        </linearGradient>
        <filter id="bloom" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="8" stdDeviation="14" flood-color="#000000" flood-opacity="0.92" />
          <feDropShadow dx="0" dy="0" stdDeviation="18" flood-color="#D97706" flood-opacity="0.34" />
        </filter>
        <filter id="subShadow" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="5" stdDeviation="8" flood-color="#000000" flood-opacity="0.95" />
        </filter>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#leftObs)" />
      ${vignetteSvg(0.46)}
      <text x="76" y="${hasStoryTitle ? 124 : 156}" font-family="JetBrains Mono, monospace" font-size="24" font-weight="800" letter-spacing="4" fill="#FDE68A">${escapeXml(tag)}</text>
      <text x="72" y="${y1}" font-family="${heroFont}" font-size="${f1}" font-weight="900" fill="url(#goldMetal)" filter="url(#bloom)">${escapeXml(heroLine)}</text>
      ${
        restLine
          ? `<text x="76" y="${y2}" font-family="${subFont}" font-size="${f2}" font-weight="800" fill="#F8FAFC" filter="url(#subShadow)">${escapeXml(restLine)}</text>`
          : ''
      }
      <rect x="76" y="${ruleY}" width="180" height="6" rx="3" fill="#EF4444" />
      ${storyBlock ? storyBlock.svg : ''}
    </svg>`;
  }

  // ── 2) TORN-PAPER INVESTIGATIVE PRINT (Johnny Harris / FT) ─────────────────
  else if (style.id === 'a01_paper_tear') {
    const hasStoryTitle = Boolean(displayStoryTitle);
    const f1 = fitSize(heroLine, 470, hasDevanagari ? 96 : 112, 56, hasDevanagari ? 0.74 : 0.64);
    const f2 = restLine ? fitSize(restLine, 515, hasDevanagari ? 66 : 72, 42, hasDevanagari ? 0.72 : 0.64) : 0;
    const serifFont = hasDevanagari ? 'Noto Serif Devanagari, Noto Serif Display, serif' : 'Noto Serif Display, serif';
    const y1 = hasStoryTitle ? (restLine ? 252 : 298) : restLine ? 316 : 380;
    const y2 = restLine ? y1 + Math.round(f2 * 1.32) + 20 : y1;
    const ruleY = y2 + 30;
    const brushW = Math.min(545, Math.max(300, Math.round(estUnits(heroLine) * f1 * (hasDevanagari ? 0.88 : 0.74) + 84)));
    const storyBlock = hasStoryTitle
      ? await buildWrappedStoryTitleSvg({
          text: displayStoryTitle,
          x: 66,
          topY: ruleY + 30,
          maxWidthPx: 530,
          fontFamily: serifFont,
          idealSize: 30,
          minSize: 22,
          textColor: '#1C1612',
          accentColor: '#B91C1C',
          barColor: '#991B1B',
          lineGapRatio: 0.54,
          widthFactor: 0.62,
          maxBottomY: 680,
        })
      : null;
    textBox = {
      x: 56,
      y: y1 - f1,
      w: 545,
      h: (storyBlock ? storyBlock.bottomY : y2) - (y1 - f1) + 24,
    };

    overlaySvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="inkPress" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="3" stdDeviation="2" flood-color="#FFFFFF" flood-opacity="0.45" />
        </filter>
        <filter id="hlDrop" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#3F2B1D" flood-opacity="0.28" />
        </filter>
      </defs>
      ${vignetteSvg(0.24)}
      <line x1="66" y1="78" x2="540" y2="78" stroke="#1F1915" stroke-width="5" />
      <line x1="66" y1="88" x2="540" y2="88" stroke="#1F1915" stroke-width="1.5" />
      <text x="66" y="124" font-family="Noto Sans Display, sans-serif" font-size="24" font-weight="800" letter-spacing="4" fill="#991B1B">INVESTIGATION  ·  ${escapeXml(tag)}</text>
      <path d="${organicBrushPath(54, y1 - Math.round(f1 * 0.88), brushW, Math.round(f1 * 1.16), 29, 8)}" fill="#DC2626" opacity="0.94" filter="url(#hlDrop)" />
      <text x="${54 + brushW / 2}" y="${y1}" text-anchor="middle" font-family="${serifFont}" font-size="${f1}" font-weight="900" fill="#FFFDF8" filter="url(#inkPress)">${escapeXml(heroLine)}</text>
      ${
        restLine
          ? `<text x="66" y="${y2}" font-family="${serifFont}" font-size="${f2}" font-weight="900" fill="#1C1612">${escapeXml(restLine)}</text>`
          : ''
      }
      <line x1="66" y1="${ruleY}" x2="510" y2="${ruleY}" stroke="#1F1915" stroke-width="3" />
      ${
        storyBlock
          ? storyBlock.svg
          : `<text x="66" y="${ruleY + 46}" font-family="JetBrains Mono, monospace" font-size="22" font-weight="700" fill="#574336">FINANCE KI FILES</text>`
      }
    </svg>`;
  }

  // ── 3) HIGH-ENERGY DAYLIGHT EDITORIAL (Think School / Dhruv Rathee) ────────
  else if (style.id === 'a04_redacted_memo') {
    const hasStoryTitle = Boolean(displayStoryTitle);
    const f1 = fitSize(heroLine, 515, hasDevanagari ? 92 : 108, 54, hasDevanagari ? 0.74 : 0.64);
    const f2 = restLine ? fitSize(restLine, 515, hasDevanagari ? 66 : 72, 42, hasDevanagari ? 0.74 : 0.64) : 0;
    const boldFont = hasDevanagari ? 'Noto Sans Devanagari, Noto Sans Display, sans-serif' : 'Noto Sans Display, sans-serif';
    const b1W = Math.min(640, Math.max(360, Math.round(estUnits(heroLine) * f1 * (hasDevanagari ? 0.86 : 0.72) + 112)));
    const b1H = Math.round(f1 * 1.38);
    const b1Y = hasStoryTitle ? (restLine ? 148 : 216) : restLine ? 196 : 272;
    const b2W = restLine ? Math.min(655, Math.max(370, Math.round(estUnits(restLine) * f2 * (hasDevanagari ? 0.86 : 0.72) + 116))) : 0;
    const b2H = restLine ? Math.round(f2 * 1.38) : 0;
    const b2Y = b1Y + b1H + 18;
    const storyTopY = (restLine ? b2Y + b2H : b1Y + b1H) + 34;
    const storyBlock = hasStoryTitle
      ? await buildWrappedStoryTitleSvg({
          text: displayStoryTitle,
          x: 66,
          topY: Math.min(542, storyTopY),
          maxWidthPx: 600,
          fontFamily: boldFont,
          idealSize: 31,
          minSize: 22,
          textColor: '#111827',
          accentColor: '#B91C1C',
          barColor: '#065F46',
          plateFill: '#FFFDF5',
          plateOpacity: isAiScene ? 0.90 : 0.0,
          padX: 18,
          padY: 14,
          maxBottomY: 682,
        })
      : null;
    textBox = {
      x: 60,
      y: b1Y,
      w: Math.max(b1W, b2W, 580),
      h: (storyBlock ? storyBlock.bottomY : restLine ? b2Y + b2H : b1Y + b1H) - b1Y,
    };

    overlaySvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        ${
          !isAiScene
            ? `<linearGradient id="creamSweep" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#FFFDF5" stop-opacity="0.99" />
                <stop offset="50%" stop-color="#FFFBF0" stop-opacity="0.95" />
                <stop offset="72%" stop-color="#FFFBF0" stop-opacity="0.0" />
              </linearGradient>`
            : ''
        }
        <filter id="cardPop" x="-12%" y="-12%" width="128%" height="136%">
          <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#1E1B16" flood-opacity="0.22" />
        </filter>
      </defs>
      ${!isAiScene ? `<rect width="${W}" height="${H}" fill="url(#creamSweep)" />` : ''}
      <rect x="66" y="88" width="${Math.max(150, tag.length * 16 + 44)}" height="44" rx="8" fill="#065F46" />
      <text x="${66 + Math.max(150, tag.length * 16 + 44) / 2}" y="119" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="22" font-weight="800" letter-spacing="2" fill="#FEFCE8">${escapeXml(tag)}</text>
      <g transform="rotate(-1.8 ${62 + b1W / 2} ${b1Y + b1H / 2})">
        <path d="${organicBrushPath(62, b1Y, b1W, b1H, 13, 12)}" fill="#FFE000" filter="url(#cardPop)" />
        <text x="${62 + b1W / 2}" y="${b1Y + Math.round(b1H * 0.71)}" text-anchor="middle" font-family="${boldFont}" font-size="${f1}" font-weight="900" fill="#0B0B0D">${escapeXml(heroLine)}</text>
      </g>
      ${
        restLine
          ? `<g transform="rotate(1.1 ${66 + b2W / 2} ${b2Y + b2H / 2})">
              <path d="${organicBrushPath(66, b2Y, b2W, b2H, 37, 12)}" fill="#0D1117" filter="url(#cardPop)" />
              <text x="${66 + b2W / 2}" y="${b2Y + Math.round(b2H * 0.71)}" text-anchor="middle" font-family="${boldFont}" font-size="${f2}" font-weight="900" fill="#FFFFFF">${escapeXml(restLine)}</text>
            </g>`
          : ''
      }
      ${
        storyBlock
          ? storyBlock.svg
          : `<rect x="66" y="592" width="46" height="8" rx="4" fill="#065F46" />
             <text x="128" y="605" font-family="Noto Sans Display, sans-serif" font-size="22" font-weight="800" fill="#1F2937">FINANCE KI FILES</text>`
      }
    </svg>`;
  }

  // ── 4) DRAMATIC SPLIT KEY ART (James Jani / Netflix Doc) ───────────────────
  else if (style.id === 'b08_vertical_split_50') {
    const hasStoryTitle = Boolean(displayStoryTitle);
    const fullLine = `${heroLine}${restLine ? ' ' + restLine : ''}`;
    const f1 = fitSize(heroLine, 470, hasDevanagari ? 92 : 108, 56);
    const f2 = restLine ? fitSize(restLine, 640, hasDevanagari ? 68 : 76, 44) : 0;
    const displayFont = hasDevanagari ? 'Noto Sans Devanagari, Noto Sans Display, sans-serif' : 'Noto Sans Display, sans-serif';
    // Keep title safely centered & well clear of YouTube bottom-right duration badge
    const storyBlock = hasStoryTitle
      ? await buildWrappedStoryTitleSvg({
          text: displayStoryTitle,
          x: W / 2,
          topY: 576,
          maxWidthPx: 960,
          fontFamily: displayFont,
          idealSize: 31,
          minSize: 22,
          textColor: '#F8FAFC',
          accentColor: '#FDE047',
          anchor: 'middle',
          filterId: 'cinemaGlow',
          lineGapRatio: 0.44,
          plateFill: '#05080F',
          plateOpacity: 0.66,
          padX: 28,
          padY: 13,
          maxBottomY: 688,
        })
      : null;
    textBox = { x: 80, y: 446, w: 1120, h: 250 };

    overlaySvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        ${
          !isAiScene
            ? `<linearGradient id="dualTint" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#0C4A6E" stop-opacity="0.52" />
                <stop offset="48%" stop-color="#0C4A6E" stop-opacity="0.32" />
                <stop offset="52%" stop-color="#9A3412" stop-opacity="0.32" />
                <stop offset="100%" stop-color="#7C2D12" stop-opacity="0.52" />
              </linearGradient>`
            : ''
        }
        <linearGradient id="splitBot" x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stop-color="#04060A" stop-opacity="0.98" />
          <stop offset="38%" stop-color="#04060A" stop-opacity="${isAiScene ? '0.78' : '0.92'}" />
          <stop offset="58%" stop-color="#04060A" stop-opacity="0.0" />
        </linearGradient>
        <linearGradient id="fireGold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FEF08A" />
          <stop offset="55%" stop-color="#F59E0B" />
          <stop offset="100%" stop-color="#EA580C" />
        </linearGradient>
        <filter id="cinemaGlow" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="6" stdDeviation="12" flood-color="#000000" flood-opacity="0.96" />
        </filter>
      </defs>
      ${!isAiScene ? `<rect width="${W}" height="${H}" fill="url(#dualTint)" />` : ''}
      ${!isAiScene ? `<rect x="636" y="0" width="8" height="440" fill="#E0F2FE" opacity="0.82" />` : ''}
      <rect width="${W}" height="${H}" fill="url(#splitBot)" />
      <line x1="88" y1="${hasStoryTitle ? 446 : 498}" x2="${W - 88}" y2="${hasStoryTitle ? 446 : 498}" stroke="rgba(255,255,255,0.22)" stroke-width="2" />
      <text xml:space="preserve" x="${W / 2}" y="${hasStoryTitle ? 542 : restLine ? 598 : 620}" text-anchor="middle" font-family="${displayFont}" font-size="${restLine ? f1 : fitSize(fullLine, 1080, 92, 54)}" font-weight="900" filter="url(#cinemaGlow)"><tspan fill="url(#fireGold)">${escapeXml(heroLine)}</tspan>${restLine ? `<tspan fill="#FFFFFF">\u00A0</tspan><tspan fill="#FFFFFF" dx="8" font-size="${f2}">${escapeXml(restLine)}</tspan>` : ''}</text>
      ${
        storyBlock
          ? storyBlock.svg
          : `<text x="${W / 2}" y="660" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="22" font-weight="700" letter-spacing="5" fill="#93C5FD">${escapeXml(`${tag}  ·  FINANCE KI FILES`)}</text>`
      }
    </svg>`;
  }

  // ── 5) SYMBOLIC MACRO OBJECT (ColdFusion / Netflix Macro) ──────────────────
  else {
    const hasStoryTitle = Boolean(displayStoryTitle);
    const f1 = fitSize(heroLine, 580, hasDevanagari ? 112 : 124, 62, hasDevanagari ? 0.72 : 0.64);
    const f2 = restLine ? fitSize(restLine, 560, hasDevanagari ? 64 : 70, 38, 0.70) : 0;
    const macroFont = hasDevanagari ? 'Noto Sans Devanagari, Noto Sans Display, sans-serif' : 'Noto Sans Display, sans-serif';
    const y1 = hasStoryTitle ? (restLine ? 248 : 292) : restLine ? 276 : 320;
    const y2 = restLine ? y1 + Math.round(f2 * 1.32) + 18 : y1;
    const ruleY = y2 + 28;
    const storyBlock = hasStoryTitle
      ? await buildWrappedStoryTitleSvg({
          text: displayStoryTitle,
          x: 70,
          topY: ruleY + 26,
          maxWidthPx: 620,
          fontFamily: macroFont,
          idealSize: 33,
          minSize: 23,
          textColor: '#F8FAFC',
          accentColor: '#FDE047',
          barColor: '#34D399',
          filterId: 'macroBloom',
          plateFill: '#030B08',
          plateOpacity: isAiScene ? 0.64 : 0.52,
          padX: 20,
          padY: 16,
          maxBottomY: 684,
        })
      : null;
    textBox = {
      x: 70,
      y: y1 - f1,
      w: 615,
      h: (storyBlock ? storyBlock.bottomY : y2) - (y1 - f1) + 28,
    };

    overlaySvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="macroLeft" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#030B08" stop-opacity="${isAiScene ? '0.88' : '0.96'}" />
          <stop offset="48%" stop-color="#04110D" stop-opacity="${isAiScene ? '0.62' : '0.86'}" />
          <stop offset="76%" stop-color="#04110D" stop-opacity="0.0" />
        </linearGradient>
        <linearGradient id="bullionGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFFBEB" />
          <stop offset="35%" stop-color="#FDE047" />
          <stop offset="72%" stop-color="#D97706" />
          <stop offset="100%" stop-color="#92400E" />
        </linearGradient>
        <filter id="macroBloom" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="12" flood-color="#000000" flood-opacity="0.94" />
          <feDropShadow dx="0" dy="0" stdDeviation="18" flood-color="#F59E0B" flood-opacity="0.28" />
        </filter>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#macroLeft)" />
      ${vignetteSvg(0.38)}
      <text x="74" y="${hasStoryTitle ? 112 : 112}" font-family="JetBrains Mono, monospace" font-size="23" font-weight="800" letter-spacing="4" fill="#6EE7B7">${escapeXml(tag)}</text>
      <text x="70" y="${y1}" font-family="${macroFont}" font-size="${f1}" font-weight="900" fill="url(#bullionGrad)" filter="url(#macroBloom)">${escapeXml(heroLine)}</text>
      ${
        restLine
          ? `<text x="74" y="${y2}" font-family="${macroFont}" font-size="${f2}" font-weight="800" fill="#F8FAFC" filter="url(#macroBloom)">${escapeXml(restLine)}</text>`
          : ''
      }
      <line x1="74" y1="${ruleY}" x2="290" y2="${ruleY}" stroke="#34D399" stroke-width="5" stroke-linecap="round" />
      ${storyBlock ? storyBlock.svg : ''}
    </svg>`;
  }

  let jpegBuffer = await sharp(base)
    .composite([{ input: Buffer.from(overlaySvg, 'utf-8'), top: 0, left: 0 }])
    .jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: '4:4:4' })
    .toBuffer();

  if (jpegBuffer.length > THUMBNAIL_MAX_BYTES) {
    jpegBuffer = await sharp(base)
      .composite([{ input: Buffer.from(overlaySvg, 'utf-8'), top: 0, left: 0 }])
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
  }

  void spec;
  return {
    jpegBuffer,
    textBox,
    renderMode: isAiScene ? 'ai_scene' : 'local_textured',
  };
}
