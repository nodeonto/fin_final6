export type DisclaimerVariant = 'finance';

export const MEDIA_BOTTOM_NOTE_TEXT =
  'Note: Educational & informational only. Not financial or investment advice.';

export const FULL_DESCRIPTION_DISCLAIMER_TEXT =
  'Disclaimer: This content is strictly for educational and informational purposes only and does not constitute financial, investment, tax, or legal advice. Historical events, case studies, and market figures are drawn from public records and may not reflect current conditions. Please conduct your own research or consult a licensed financial advisor before making financial decisions.';

export const AI_MEDIA_DISCLOSURE_TEXT =
  'Disclosure: Created with synthetic voice narration and/or AI-assisted visuals for educational presentation.';

const FULL_DISCLAIMER_PATTERN =
  /Disclaimer:\s*This content is strictly for educational and informational purposes only/i;

const SHORT_NOTE_PATTERN =
  /Note:\s*Educational\s*&\s*informational only\.\s*Not financial or investment advice\.?/i;

const AI_DISCLOSURE_PATTERN =
  /Disclosure:\s*Created with synthetic voice narration and\/or AI-assisted visuals for educational presentation\.?/i;

// Private cleanup patterns so previously saved drafts carrying old disclaimers are stripped cleanly on re-format.
const LEGACY_FULL_PATTERNS = [
  /Disclaimer:\s*All astrology,\s*numerology,\s*palmistry,\s*horoscope and spiritual content is based on traditional beliefs[\s\S]*?Please use your own judgment when making decisions\.?/i,
  /Disclaimer:\s*Based on Valmiki Ramayana,\s*Vyasa Mahabharata[\s\S]*?cultural storytelling purposes\.?/i,
];

const LEGACY_SHORT_PATTERNS = [
  /Note:\s*For informational\s*&\s*entertainment purposes only\.\s*Not professional advice\.?/i,
  /Note:\s*Based on Valmiki Ramayana,\s*Vyasa Mahabharata\s*&\s*Puranic folklore\.?\s*(?:Educational storytelling\.?)?/i,
];

export function hasFullDisclaimer(text: string, _variant: DisclaimerVariant = 'finance'): boolean {
  return FULL_DISCLAIMER_PATTERN.test(text);
}

export function hasMediaBottomNote(text: string, _variant: DisclaimerVariant = 'finance'): boolean {
  return SHORT_NOTE_PATTERN.test(text);
}

export function hasAiDisclosure(text: string): boolean {
  return AI_DISCLOSURE_PATTERN.test(text);
}

export function stripFullDisclaimer(text: string, _variant: DisclaimerVariant = 'finance'): string {
  const clean = (text || '').trim();
  const match = clean.match(FULL_DISCLAIMER_PATTERN);
  if (!match || match.index === undefined) {
    return clean;
  }
  const before = clean.slice(0, match.index).trim();
  const after = clean.slice(match.index).replace(FULL_DESCRIPTION_DISCLAIMER_TEXT, '').trim();
  return [before, after].filter(Boolean).join('\n\n').trim();
}

export function stripLegacyDisclaimers(text: string): string {
  let clean = (text || '').trim();
  for (const pat of LEGACY_FULL_PATTERNS) {
    clean = clean.replace(pat, '');
  }
  for (const pat of LEGACY_SHORT_PATTERNS) {
    clean = clean.replace(pat, '');
  }
  return clean.replace(/\n{3,}/g, '\n\n').trim();
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function stripAnyDisclaimer(
  text: string,
  options?: { customDisclaimer?: string; alteredOrSyntheticLabel?: string }
): string {
  let clean = stripFullDisclaimer(stripLegacyDisclaimers(text));
  const customDisclaimer = options?.customDisclaimer?.trim();
  if (customDisclaimer) {
    clean = clean.replace(new RegExp(escapeRegExp(customDisclaimer), 'gi'), '');
  }
  const customLabel = options?.alteredOrSyntheticLabel?.trim();
  if (customLabel) {
    const normalizedLabel = /^Disclosure:/i.test(customLabel)
      ? customLabel
      : `Disclosure: ${customLabel}`;
    clean = clean
      .replace(new RegExp(escapeRegExp(normalizedLabel), 'gi'), '')
      .replace(new RegExp(escapeRegExp(customLabel), 'gi'), '');
  }
  return clean
    .replace(SHORT_NOTE_PATTERN, '')
    .replace(AI_DISCLOSURE_PATTERN, '')
    .replace(/^Disclosure:\s+.+$/gim, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const CHAPTERS_BLOCK_RE = /\n{0,2}(Chapters:\s*\n(?:\s*(?:\d{1,2}:)?\d{1,2}:\d{2}\s+[^\n]*\n?)+)\s*$/i;

/**
 * Trims text to maxLength while preserving a trailing `Chapters:` block intact
 * whenever possible (shortening body text above the chapters list first).
 */
export function trimPreservingChapters(text: string, maxLength: number): string {
  const clean = (text || '').trim();
  if (!Number.isFinite(maxLength) || maxLength <= 0) return '';
  if (clean.length <= maxLength) return clean;

  const chapMatch = clean.match(CHAPTERS_BLOCK_RE);
  if (chapMatch && chapMatch.index !== undefined) {
    const chaptersBlock = chapMatch[1].trim();
    const before = clean.slice(0, chapMatch.index).trim();
    if (chaptersBlock.length + 12 <= maxLength) {
      const bodyBudget = maxLength - chaptersBlock.length - 5; // "\n\n" + "..."
      if (bodyBudget >= 24 && before) {
        const clippedBefore =
          before.length > bodyBudget ? `${before.slice(0, bodyBudget).trimEnd()}...` : before;
        return `${clippedBefore}\n\n${chaptersBlock}`;
      }
      return chaptersBlock;
    }
    // Chapters block alone exceeds budget: keep complete chapter lines from the top
    const lines = chaptersBlock.split('\n');
    const kept: string[] = [];
    let used = 0;
    for (const line of lines) {
      const next = used === 0 ? line.length : used + 1 + line.length;
      if (next > maxLength) break;
      kept.push(line);
      used = next;
    }
    if (kept.length >= 2) {
      return kept.join('\n').trim();
    }
  }

  return `${clean.slice(0, Math.max(1, maxLength - 3)).trimEnd()}...`;
}

/**
 * Ensures any description/caption carries the required financial/educational Disclaimer cleanly once.
 * Also strips any legacy disclaimer text left over in older saved drafts.
 * When `customDisclaimer` is provided, any default English Disclaimer is stripped first so both never coexist.
 * Preserves the full Disclaimer whenever maxLength permits; for ultra-tight
 * caps such as X/Twitter (270–280 chars), trims body safely and appends the compact Note.
 */
export function appendFullDisclaimer(
  text: string,
  options?: { maxLength?: number; variant?: DisclaimerVariant; customDisclaimer?: string }
): string {
  const custom = options?.customDisclaimer?.trim();
  const fullText = custom || FULL_DESCRIPTION_DISCLAIMER_TEXT;
  const shortText = MEDIA_BOTTOM_NOTE_TEXT;

  let clean = stripLegacyDisclaimers(text || '');
  if (custom) {
    clean = stripFullDisclaimer(clean);
  }
  const maxLength = options?.maxLength;

  if ((custom && clean.includes(custom)) || (!custom && hasFullDisclaimer(clean))) {
    if (!maxLength || clean.length <= maxLength) {
      return clean;
    }
    if (maxLength >= fullText.length + 40) {
      const before = custom ? clean.replace(custom, '').trim() : stripFullDisclaimer(clean);
      const budget = Math.max(24, maxLength - fullText.length - 6);
      const clipped = before.length > budget ? trimPreservingChapters(before, budget) : before;
      return clipped ? `${clipped}\n\n${fullText}` : fullText;
    }
    clean = custom ? clean.replace(custom, '').trim() : stripFullDisclaimer(clean);
  }

  const withFull = clean ? `${clean}\n\n${fullText}` : fullText;

  if (!maxLength || withFull.length <= maxLength) {
    return withFull;
  }

  if (maxLength >= fullText.length + 40) {
    const budget = Math.max(24, maxLength - fullText.length - 6);
    const clippedBody = clean.length > budget ? trimPreservingChapters(clean, budget) : clean;
    return clippedBody ? `${clippedBody}\n\n${fullText}` : fullText;
  }

  if (hasMediaBottomNote(clean)) {
    return clean.length <= maxLength ? clean : `${clean.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
  }
  const withShort = clean ? `${clean}\n\n${shortText}` : shortText;
  if (withShort.length <= maxLength) {
    return withShort;
  }
  if (maxLength >= shortText.length + 24) {
    const budget = maxLength - shortText.length - 5;
    const clippedBody = `${clean.slice(0, Math.max(10, budget)).trimEnd()}…`;
    return `${clippedBody}\n\n${shortText}`;
  }
  return `${clean.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

const CAUTIONARY_FINANCIAL_CONTEXT_RE =
  /(?:rule\s+of\s+72|रूल\s+ऑफ़?\s+72|रूल\s+ऑफ\s+72|चिट\s*फ़ंड|चिट\s*फंड|chit\s*funds?|ponzi|पोंज़ी|पोंजी|saradha|शारदा|स्कीम(?:ों|ें)?|जाल|scam|fraud|घोटाला|धोखाधड़ी|dhokha|लुट(?:ती|ने|ा)?|से\s+बच(?:ें|िए)?|bachein|bachao|beware|warning|सावधान|खतरे|unregistered|अनियंत्रित|अनरजिस्टर्ड|misleading|भ्रामक|फ़र्ज़ी|फर्जी|fake|finfluencer|sebi|सेबी|rbi|आरबीआई|irdai|benefit\s+illustrations?|guidelines?|tight\s+rules|सख़्त\s+नियम|नियम|compounding|कंपाउंडिंग|क़र्ज़|कर्ज़|debt|बचत\s+ग़ायब|बचत\s+गायब|गायब\s+हो\s+जाती|ग़ायब\s+हो\s+जाती|कहे\s*[‘'"“])/i;

/**
 * Returns matched risky investment-advice phrases after filtering out clearly
 * educational, regulatory, anti-scam, and Rule-of-72 cautionary mentions
 * (as well as "non-guaranteed returns").
 */
export function findRiskyFinancialAdviceMatches(text: string, pattern: RegExp): string[] {
  const input = String(text || '');
  if (!input) return [];
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const globalRe = new RegExp(pattern.source, flags);
  const hits: string[] = [];

  let match: RegExpExecArray | null;
  while ((match = globalRe.exec(input)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const prefix4 = input.slice(Math.max(0, start - 4), start).toLowerCase();
    // Skip "non-guaranteed" / "non guaranteed"
    if (/(?:^|[^\p{L}])non[\s-]$/iu.test(prefix4) && /^guaranteed/i.test(match[0])) {
      continue;
    }
    const windowText = input.slice(Math.max(0, start - 90), Math.min(input.length, end + 90));
    if (CAUTIONARY_FINANCIAL_CONTEXT_RE.test(windowText)) {
      continue;
    }
    hits.push(match[0]);
    if (match[0].length === 0) {
      globalRe.lastIndex += 1;
    }
  }
  return hits;
}

export function hasRiskyFinancialAdvice(text: string, pattern: RegExp): boolean {
  return findRiskyFinancialAdviceMatches(text, pattern).length > 0;
}
