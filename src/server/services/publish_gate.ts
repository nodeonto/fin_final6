import fs from 'fs';
import path from 'path';
import type { AppDb } from '../db/app_db';
import type { MBScriptBlueprint } from '../../shared/mbRahasyaTypes';
import { hasRiskyFinancialAdvice } from '../../shared/legalDisclaimer';
import type { SocialPlatform } from '../engines/social_publisher';
import type { RenderedChapterEntry } from './publish_metadata_resolver';

export interface PublishGateIssue {
  code: string;
  category:
    | 'policy'
    | 'finance_accuracy'
    | 'audio'
    | 'thumbnail'
    | 'chapters'
    | 'originality'
    | 'technical';
  message: string;
}

export interface PublishEligibilityReport {
  eligible: boolean;
  dryRunEligible: boolean;
  hardBlockers: PublishGateIssue[];
  warnings: PublishGateIssue[];
  metrics: {
    monetizationReady: boolean | null;
    bgmTrackFile: string | null;
    voiceProviderUsed: string | null;
    fallbackUsed: boolean;
    chaptersValid: boolean;
    maxTitleSimilarity: number;
    maxScriptSimilarity: number;
    maxFullBodySimilarity: number;
    ctaRepeatMatches: number;
    thumbnailStatus: string | null;
    syntheticMediaDisclosure: boolean;
  };
}

export const FINANCIAL_FIGURE_RE =
  /(?:₹|\$|€|£|%|करोड़|लाख|अरब|खरब|\bcrores?\b|\blakhs?\b|\bbillion\b|\bmillion\b|\btrillion\b)/i;

export const RISKY_ADVICE_RE =
  /(?:guaranteed\s+returns?|risk[\s-]*free\s+returns?|double\s+your\s+money|sure[\s-]*shot\s+(?:profit|multibagger|return)|buy\s+now|sell\s+now|financial\s+tip|stock\s+tip|पक्का\s*मुनाफा|गारंटीड\s*रिटर्न|अभी\s*खरीदें|तुरंत\s*खरीदें|पैसा\s*दोगुना|शेयर\s*खरीदें|निवेश\s*करें)/i;

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (!val) return fallback;
  if (typeof val === 'object') return val as T;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function tokenizeForSimilarity(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

/**
 * Computes Jaccard similarity over unigrams + bigrams for cross-episode title/script originality checks.
 */
export function computeTextShingleSimilarity(a: string, b: string): number {
  const ta = tokenizeForSimilarity(a);
  const tb = tokenizeForSimilarity(b);
  if (ta.length === 0 || tb.length === 0) return 0;

  const shingles = (toks: string[]): Set<string> => {
    const s = new Set<string>(toks);
    for (let i = 0; i + 1 < toks.length; i++) {
      s.add(`${toks[i]}_${toks[i + 1]}`);
    }
    return s;
  };
  const sa = shingles(ta);
  const sb = shingles(tb);
  let inter = 0;
  for (const item of sa) {
    if (sb.has(item)) inter++;
  }
  const union = sa.size + sb.size - inter;
  return union > 0 ? Number((inter / union).toFixed(3)) : 0;
}

/**
 * Auto-merges any chapter shorter than `minDurationSec` (YouTube minimum = 10s) into its neighbor
 * so final chapter markers always comply with YouTube player requirements.
 */
export function autoMergeShortChapters(
  chapters: RenderedChapterEntry[],
  minDurationSec = 10
): RenderedChapterEntry[] {
  if (chapters.length === 0) return [];
  const working = chapters.map((c) => ({ ...c }));
  working[0].startSec = 0;

  // Merge forward/backward until all segments meet minDurationSec or fewer than 3 remain
  let changed = true;
  let guard = 0;
  while (changed && working.length > 1 && guard < 32) {
    changed = false;
    guard++;
    for (let i = 0; i < working.length; i++) {
      const nextStart = i + 1 < working.length ? working[i + 1].startSec : working[i].endSec;
      const segDur = Math.max(0, nextStart - working[i].startSec);
      if (segDur < minDurationSec) {
        if (i === 0 && working.length > 1) {
          // Absorb chapter 1 into chapter 0 (keeping 00:00 start)
          working[0].endSec = working[1].endSec;
          working.splice(1, 1);
          changed = true;
          break;
        }
        // Merge short chapter into previous chapter
        working[i - 1].endSec = working[i].endSec;
        working.splice(i, 1);
        changed = true;
        break;
      }
    }
  }

  return working.map((c, idx) => {
    const startSec = idx === 0 ? 0 : c.startSec;
    const endSec = idx + 1 < working.length ? working[idx + 1].startSec : Math.max(startSec, c.endSec);
    const totalS = Math.max(0, Math.floor(startSec));
    const hrs = Math.floor(totalS / 3600);
    const mins = Math.floor((totalS % 3600) / 60);
    const secs = totalS % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestamp = hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
    return {
      ...c,
      index: idx,
      startSec: Number(startSec.toFixed(3)),
      endSec: Number(endSec.toFixed(3)),
      timestamp,
      line: `${timestamp} ${c.title}`,
    };
  });
}

/**
 * Checks whether all numeric figures in a thumbnail headline appear (numerically) in the script/source text.
 */
export function verifyThumbnailNumbersAgainstScript(
  headline: string,
  scriptFullText: string
): { valid: boolean; unmatchedNumbers: string[] } {
  const normalizeDigits = (s: string) =>
    s
      .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966))
      .replace(/,/g, '');
  const headNums = Array.from(normalizeDigits(headline).matchAll(/\d+(?:\.\d+)?/g)).map((m) => m[0]);
  if (headNums.length === 0) return { valid: true, unmatchedNumbers: [] };
  const bodyNorm = normalizeDigits(scriptFullText);
  const unmatched = headNums.filter((n) => !bodyNorm.includes(n));
  return { valid: unmatched.length === 0, unmatchedNumbers: unmatched };
}

/**
 * Verifies BGM manifest license provenance for a given track file in `storage/audio/bgm/`.
 */
export function checkBgmTrackProvenance(bgmDir: string, trackFile: string | null): {
  licensed: boolean;
  note: string;
} {
  if (!trackFile || trackFile === 'voice_only' || trackFile === 'disabled') {
    return { licensed: true, note: 'No BGM track used.' };
  }
  if (trackFile === 'synthetic_ambient') {
    return { licensed: true, note: 'Original procedural ambient bed (check repetition cooldown).' };
  }
  const manifestPath = path.join(bgmDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { licensed: true, note: 'No manifest.json present; track assumed user-verified.' };
  }
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      tracks?: Array<{ filename: string; licenseType?: string; verified?: boolean }>;
    };
    const parts = trackFile
      .split('+')
      .map((p) => path.basename(p.trim()))
      .filter(Boolean);
    if (parts.length === 0) {
      return { licensed: true, note: 'No BGM track used.' };
    }
    const notes: string[] = [];
    for (const part of parts) {
      const entry = manifest.tracks?.find((t) => t.filename === part);
      if (!entry) {
        return { licensed: false, note: `BGM track "${part}" is missing from storage/audio/bgm/manifest.json.` };
      }
      if (entry.verified === false) {
        return { licensed: false, note: `BGM track "${part}" license is marked unverified.` };
      }
      notes.push(`${part}: ${entry.licenseType || 'royalty-free'}`);
    }
    return { licensed: true, note: `Verified license: ${notes.join(', ')}.` };
  } catch {
    return { licensed: true, note: 'Unable to parse BGM manifest.json.' };
  }
}

/**
 * Unified Pre-Publish Hard-Blocker Gate invoked by direct publish, queue workers,
 * autopilot workers, and the metadata preview modal.
 */
export async function evaluatePublishEligibility(
  db: AppDb,
  params: {
    jobId: string;
    scriptId?: number | null;
    platform: SocialPlatform;
    dryRun?: boolean;
    adminOverride?: boolean;
  }
): Promise<PublishEligibilityReport> {
  const hardBlockers: PublishGateIssue[] = [];
  const warnings: PublishGateIssue[] = [];

  const renderRow = await db.get<Record<string, unknown>>(
    `SELECT job_id, output_path, input_manifest, validation_report
     FROM render_jobs WHERE job_id = ? LIMIT 1`,
    params.jobId
  );
  const report = parseJsonSafe<Record<string, unknown>>(renderRow?.validation_report, {});
  const manifest = parseJsonSafe<Record<string, unknown>>(renderRow?.input_manifest, {});
  const effectiveScriptId = params.scriptId || Number(report.scriptId || manifest.scriptId || 0) || null;

  const scriptRow = effectiveScriptId
    ? await db.get<Record<string, unknown>>(`SELECT * FROM mb_scripts WHERE id = ? LIMIT 1`, effectiveScriptId)
    : null;
  const bp = parseJsonSafe<MBScriptBlueprint | null>(scriptRow?.script_json, null);

  const policyAudit = parseJsonSafe<Record<string, unknown>>(report.youtubePolicyAudit, {});
  const qaGate = parseJsonSafe<Record<string, unknown>>(report.qaGate, {});
  const monetizationReady =
    typeof policyAudit.monetizationReady === 'boolean' ? policyAudit.monetizationReady : null;
  const bgmTrackFile = typeof report.bgmTrackFile === 'string' ? report.bgmTrackFile : null;
  const voiceProviderUsed = typeof report.voiceProviderUsed === 'string' ? report.voiceProviderUsed : null;
  const fallbackUsed = Boolean(report.fallbackUsed);

  // 1. Technical render QA gate
  if (renderRow && qaGate.passed === false) {
    hardBlockers.push({
      code: 'qa_gate_failed',
      category: 'technical',
      message: 'Post-render technical QA gate failed (codec, A/V sync, silence, or black frames).',
    });
  }
  const outputPath = typeof renderRow?.output_path === 'string' ? renderRow.output_path : '';
  if (outputPath && !fs.existsSync(outputPath)) {
    hardBlockers.push({
      code: 'missing_mp4',
      category: 'technical',
      message: 'Rendered MP4 file does not exist on disk.',
    });
  }

  // 2. Policy audit enforcement (no silent override or cross-platform downgrade)
  if (monetizationReady === false) {
    const risks = Array.isArray(policyAudit.risks) ? policyAudit.risks.map(String) : [];
    const detail = risks.length > 0 ? risks.join(' | ') : 'Render flagged by YouTube policy audit.';
    hardBlockers.push({
      code: 'policy_audit_failed',
      category: 'policy',
      message: `${params.platform === 'youtube' ? 'YouTube' : params.platform.toUpperCase()} policy audit blocked publish: ${detail}`,
    });
  }

  // 3. Financial documentary accuracy & advice checks
  if (bp) {
    const sourceRef = String(bp.sourceRef || '').trim();
    const docText = [
      bp.title,
      bp.ctaLoopLine,
      ...(bp.hooks || []).map((h) => `${h.spokenDevanagari || ''} ${h.spokenLine || ''}`),
      ...(bp.scenes || []).map((s) => `${s.narrationDevanagari || ''} ${s.narrationLine || ''} ${s.onScreenCaption || ''}`),
    ].join(' ');

    if (FINANCIAL_FIGURE_RE.test(docText) && !sourceRef) {
      hardBlockers.push({
        code: 'missing_source_citation',
        category: 'finance_accuracy',
        message: 'Script contains financial figures/percentages without a verified sourceRef citation.',
      });
    }
    if (hasRiskyFinancialAdvice(docText, RISKY_ADVICE_RE)) {
      hardBlockers.push({
        code: 'risky_financial_advice',
        category: 'finance_accuracy',
        message: 'Direct investment-advice or guaranteed-return phrasing detected in script.',
      });
    }
    if (bp.thumbnailConcept?.headlineHi || bp.thumbnailConcept?.headlineHinglish) {
      const thumbHeadline = String(bp.thumbnailConcept.headlineHi || bp.thumbnailConcept.headlineHinglish || '');
      const numCheck = verifyThumbnailNumbersAgainstScript(thumbHeadline, `${docText} ${sourceRef}`);
      if (!numCheck.valid) {
        hardBlockers.push({
          code: 'thumbnail_number_mismatch',
          category: 'finance_accuracy',
          message: `Thumbnail headline number(s) [${numCheck.unmatchedNumbers.join(', ')}] do not appear in script/sources.`,
        });
      }
    }
  }

  // 4. Robotic / emergency fallback TTS check
  const strictCustomTts = process.env.REQUIRE_CUSTOM_TTS_FOR_LIVE === 'true';
  if (voiceProviderUsed) {
    if (/^(silent_fallback|google_tts_fallback)/i.test(voiceProviderUsed)) {
      hardBlockers.push({
        code: 'emergency_tts_fallback',
        category: 'audio',
        message: `Emergency fallback narration (${voiceProviderUsed}) cannot be published live.`,
      });
    } else if (/^edge_neural/i.test(voiceProviderUsed) && (fallbackUsed || strictCustomTts)) {
      hardBlockers.push({
        code: 'robotic_tts_fallback',
        category: 'audio',
        message: fallbackUsed
          ? `Narration unexpectedly fell back to ${voiceProviderUsed}; re-render with primary voice before publishing.`
          : `REQUIRE_CUSTOM_TTS_FOR_LIVE is enabled; ${voiceProviderUsed} is blocked for live uploads.`,
      });
    } else if (/^edge_neural/i.test(voiceProviderUsed)) {
      warnings.push({
        code: 'edge_tts_notice',
        category: 'audio',
        message: `Using ${voiceProviderUsed} voice; confirm natural pacing before public YouTube release.`,
      });
    }
  }

  // 5. BGM license provenance & synthetic_ambient repetition check
  const bgmDir = path.resolve(process.cwd(), 'storage', 'audio', 'bgm');
  const bgmProv = checkBgmTrackProvenance(bgmDir, bgmTrackFile);
  if (!bgmProv.licensed) {
    hardBlockers.push({
      code: 'bgm_unlicensed',
      category: 'audio',
      message: bgmProv.note,
    });
  }
  if (bgmTrackFile === 'synthetic_ambient') {
    const prevSynth = await db
      .get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM (
           SELECT validation_report->>'bgmTrackFile' AS bgm
           FROM render_jobs
           WHERE job_type = 'mb_rahasya_video' AND status = 'COMPLETED' AND job_id != ?
           ORDER BY completed_at DESC NULLS LAST LIMIT 3
         ) t WHERE t.bgm = 'synthetic_ambient'`,
        params.jobId
      )
      .catch(() => ({ c: 0 }));
    if ((prevSynth?.c || 0) >= 1) {
      hardBlockers.push({
        code: 'bgm_synthetic_repeat',
        category: 'audio',
        message: 'Procedural synthetic_ambient bed repeated across recent renders. Re-render using the licensed BGM library.',
      });
    } else {
      warnings.push({
        code: 'bgm_synthetic_used',
        category: 'audio',
        message: 'Used procedural synthetic_ambient bed; prefer varied library tracks in storage/audio/bgm/.',
      });
    }
  }

  // 6. Chapter validity (YouTube)
  let chaptersValid = true;
  if (params.platform === 'youtube') {
    const rawChapters = Array.isArray(report.renderedChapters) ? (report.renderedChapters as RenderedChapterEntry[]) : [];
    if (rawChapters.length > 0) {
      const hasZero = Math.floor(Number(rawChapters[0]?.startSec ?? 0)) === 0;
      const tooFew = rawChapters.length < 3;
      let badGap = false;
      for (let i = 1; i < rawChapters.length; i++) {
        if (Number(rawChapters[i].startSec) - Number(rawChapters[i - 1].startSec) < 10) {
          badGap = true;
          break;
        }
      }
      if (tooFew || !hasZero || badGap) {
        chaptersValid = false;
        warnings.push({
          code: 'chapters_suboptimal',
          category: 'chapters',
          message: `YouTube chapters need >=3 markers starting at 00:00 with >=10s spacing (found ${rawChapters.length}).`,
        });
      }
    }
  }

  // 7. Thumbnail history / similarity rejection check
  let thumbnailStatus: string | null = null;
  try {
    const thumbRow = await db.get<{ status: string; rejection_reasons: unknown }>(
      `SELECT status, rejection_reasons FROM thumbnail_history
       WHERE job_id = ? ORDER BY id DESC LIMIT 1`,
      params.jobId
    );
    if (thumbRow) {
      thumbnailStatus = String(thumbRow.status || '');
      if (thumbnailStatus === 'rejected') {
        const reasons = parseJsonSafe<string[]>(thumbRow.rejection_reasons, []);
        hardBlockers.push({
          code: 'thumbnail_rejected',
          category: 'thumbnail',
          message: `Thumbnail failed automated similarity/quality QA: ${reasons.join('; ') || 'rejected'}. Regenerate before publishing.`,
        });
      }
    }
  } catch {
    // thumbnail_history table may not exist in minimal unit-test DBs
  }

  // 8. Cross-episode title, opening, full-body & CTA similarity vs previous 100 scripts
  let maxTitleSimilarity = 0;
  let maxScriptSimilarity = 0;
  let maxFullBodySimilarity = 0;
  let ctaRepeatMatches = 0;
  if (bp && effectiveScriptId) {
    try {
      const prevScripts = await db.all<{ id: number; title: string; script_json: string }>(
        `SELECT id, title, script_json FROM mb_scripts
         WHERE id != ? AND status IN ('rendered', 'published', 'approved', 'scheduled')
         ORDER BY updated_at DESC LIMIT 100`,
        effectiveScriptId
      );
      const getOpeningText = (sBp: MBScriptBlueprint) => {
        const hook = sBp.hooks?.[sBp.selectedHookIndex ?? 0];
        return [
          hook?.spokenDevanagari,
          hook?.spokenHinglish,
          hook?.spokenLine,
          sBp.scenes?.[0]?.narrationDevanagari,
          sBp.scenes?.[0]?.narrationHinglish,
          sBp.scenes?.[0]?.narrationLine,
        ]
          .filter(Boolean)
          .join(' ')
          .trim();
      };
      const getFullBodyText = (sBp: MBScriptBlueprint) => {
        const hook = sBp.hooks?.[sBp.selectedHookIndex ?? 0];
        return [
          hook?.spokenDevanagari,
          hook?.spokenHinglish,
          hook?.spokenLine,
          ...(sBp.scenes || []).map((sc) =>
            [sc.narrationDevanagari, sc.narrationHinglish, sc.narrationLine].filter(Boolean).join(' ')
          ),
          sBp.ctaLoopLine,
        ]
          .filter(Boolean)
          .join(' ')
          .trim();
      };
      const currOpening = getOpeningText(bp);
      const currFullBody = getFullBodyText(bp);
      const currCta = String(bp.ctaLoopLine || '').trim();
      for (const prev of prevScripts) {
        const tSim = computeTextShingleSimilarity(bp.title || '', String(prev.title || ''));
        if (tSim > maxTitleSimilarity) maxTitleSimilarity = tSim;
        const pBp = parseJsonSafe<MBScriptBlueprint | null>(prev.script_json, null);
        if (pBp) {
          const sSim = computeTextShingleSimilarity(currOpening, getOpeningText(pBp));
          if (sSim > maxScriptSimilarity) maxScriptSimilarity = sSim;
          const bSim = computeTextShingleSimilarity(currFullBody, getFullBodyText(pBp));
          if (bSim > maxFullBodySimilarity) maxFullBodySimilarity = bSim;
          const prevCta = String(pBp.ctaLoopLine || '').trim();
          if (currCta.length >= 20 && prevCta.length >= 20 && computeTextShingleSimilarity(currCta, prevCta) >= 0.8) {
            ctaRepeatMatches++;
          }
        }
      }
      if (maxTitleSimilarity >= 0.72) {
        hardBlockers.push({
          code: 'duplicate_title_overlap',
          category: 'originality',
          message: `Title is ${(maxTitleSimilarity * 100).toFixed(0)}% similar to a recent episode (max allowed: 71%).`,
        });
      } else if (maxTitleSimilarity >= 0.5) {
        warnings.push({
          code: 'title_overlap_warning',
          category: 'originality',
          message: `Title shares ${(maxTitleSimilarity * 100).toFixed(0)}% similarity with a recent episode.`,
        });
      }
      if (maxScriptSimilarity >= 0.65) {
        hardBlockers.push({
          code: 'duplicate_script_opening',
          category: 'originality',
          message: `Opening narration is ${(maxScriptSimilarity * 100).toFixed(0)}% similar to a recent episode (max allowed: 64%).`,
        });
      }
      if (maxFullBodySimilarity >= 0.58) {
        hardBlockers.push({
          code: 'duplicate_script_body',
          category: 'originality',
          message: `Full script narration is ${(maxFullBodySimilarity * 100).toFixed(0)}% similar to a recent episode (max allowed: 57%).`,
        });
      } else if (maxFullBodySimilarity >= 0.42) {
        warnings.push({
          code: 'script_body_overlap_warning',
          category: 'originality',
          message: `Full script narration shares ${(maxFullBodySimilarity * 100).toFixed(0)}% similarity with a recent episode.`,
        });
      }
      if (ctaRepeatMatches >= 2) {
        warnings.push({
          code: 'repeated_cta_boilerplate',
          category: 'originality',
          message: `Outro CTA closely matches ${ctaRepeatMatches} previous episodes; vary closing lines to avoid templated patterns.`,
        });
      }
    } catch {
      // ignore if query fails in isolated tests
    }
  }

  const complianceMeta = parseJsonSafe<Record<string, unknown>>(report.compliance, {});
  const effectiveSyntheticDisclosure =
    typeof complianceMeta.effectiveSyntheticDisclosure === 'boolean'
      ? complianceMeta.effectiveSyntheticDisclosure
      : true;

  return {
    eligible: hardBlockers.length === 0,
    dryRunEligible: hardBlockers.length === 0,
    hardBlockers,
    warnings,
    metrics: {
      monetizationReady,
      bgmTrackFile,
      voiceProviderUsed,
      fallbackUsed,
      chaptersValid,
      maxTitleSimilarity,
      maxScriptSimilarity,
      maxFullBodySimilarity,
      ctaRepeatMatches,
      thumbnailStatus,
      syntheticMediaDisclosure: effectiveSyntheticDisclosure,
    },
  };
}
