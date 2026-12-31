import path from 'path';
import type { AppDb } from '../db/app_db';
import {
  DOC_RENDER_TEMPLATES,
  OPENING_TYPES,
  selectNextDocRenderTemplate,
  selectNextOpeningType,
  type DocRenderTemplate,
  type DocOpeningTypeId,
} from '../../shared/docRenderTemplates';
import {
  selectNextAccentTrim,
  type AccentTrimId,
} from '../../shared/brandThemeConfig';
import {
  ALL_EASING_PRESETS,
  CAPTION_HIGHLIGHT_STYLES,
  CHART_ANIM_STYLES,
  HOOK_PUNCH_STYLES,
  LIGHT_LEAK_STYLES,
  MOTION_PROFILE_IDS,
  OUTRO_ANIM_STYLES,
  deterministicShuffle,
  resolveProfileXfadeTransition,
  selectNextFromPool,
  selectNextMotionProfile,
  selectNextSfxPackId,
  type CaptionHighlightStyle,
  type ChartAnimStyle,
  type HookPunchStyle,
  type LightLeakStyle,
  type MotionCardPreset,
  type MotionKenBurnsEasing,
  type MotionProfileId,
  type MotionProfileSpec,
  type NarrativeBeatTag,
  type OutroAnimStyle,
  type SfxPackId,
} from '../../shared/motionProfiles';
import type { MBCameraMotion } from '../../shared/mbRahasyaTypes';

export type ManifestJobStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface RenderManifestRecord {
  jobId: string;
  storyId: string;
  status: ManifestJobStatus;
  motionProfile: MotionProfileId;
  templateId: string;
  openingType: DocOpeningTypeId;
  bgmTrackId: string;
  sfxPackId: SfxPackId;
  accentTrim: AccentTrimId;
  brollAssetKeys: string[];
  captionHighlightStyle?: CaptionHighlightStyle;
  lightLeakStyle?: LightLeakStyle;
  hookPunchStyle?: HookPunchStyle;
  chartAnimStyle?: ChartAnimStyle;
  outroAnimStyle?: OutroAnimStyle;
  createdAt?: string;
}

export interface CooldownWindowConfig {
  motionProfile: number;
  templateId: number;
  openingType: number;
  bgmTrackId: number;
  sfxPackId: number;
  accentTrim: number;
  brollWindow: number;
}

export const DEFAULT_COOLDOWN_WINDOWS: CooldownWindowConfig = {
  motionProfile: 8,
  templateId: 10,
  openingType: 10,
  bgmTrackId: 15,
  sfxPackId: 3,
  accentTrim: 2,
  brollWindow: 6,
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function selectBgmWithCooldown(params: {
  availableTracks: string[];
  recentBgmTrackIds: string[];
  episodeKey: string;
  cooldownWindow: number;
  moodHint?: string;
}): string {
  const pool = Array.from(
    new Set(params.availableTracks.map((t) => path.basename(String(t || '').trim())).filter(Boolean))
  ).sort();
  if (pool.length === 0) return 'synthetic_ambient';
  if (pool.length === 1) return pool[0];

  const effectiveWindow = Math.max(1, Math.min(pool.length - 1, Math.round(params.cooldownWindow)));
  const expandedRecent = params.recentBgmTrackIds
    .flatMap((entry) => String(entry || '').split('+'))
    .map((t) => path.basename(t.trim()))
    .filter((t) => Boolean(t) && t !== 'synthetic_ambient');
  const blocked = new Set(expandedRecent.slice(0, effectiveWindow));
  let candidates = pool.filter((t) => !blocked.has(t));
  if (candidates.length === 0) {
    const lastSet = new Set(
      String(params.recentBgmTrackIds[0] || '')
        .split('+')
        .map((t) => path.basename(t.trim()))
        .filter(Boolean)
    );
    candidates = pool.filter((t) => !lastSet.has(t));
  }
  const finalPool = candidates.length > 0 ? candidates : pool;
  const hintTokens = String(params.moodHint || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 4);
  if (hintTokens.length > 0) {
    const scored = finalPool.map((track) => {
      const lower = track.toLowerCase();
      let score = 0;
      for (const tok of hintTokens) {
        if (lower.includes(tok)) score++;
      }
      return { track, score };
    });
    const bestScore = Math.max(...scored.map((s) => s.score));
    if (bestScore > 0) {
      const moodMatched = scored.filter((s) => s.score === bestScore).map((s) => s.track);
      return moodMatched[hashSeed(`${params.episodeKey}:bgm_cooldown`) % moodMatched.length];
    }
  }
  return finalPool[hashSeed(`${params.episodeKey}:bgm_cooldown`) % finalPool.length];
}

export function selectBrollKeysWithCooldown(params: {
  availableBrollKeys: string[];
  recentBrollKeySets: string[][];
  neededCount: number;
  episodeKey: string;
  cooldownWindow: number;
}): string[] {
  const pool = Array.from(new Set(params.availableBrollKeys.filter(Boolean))).sort();
  if (pool.length === 0 || params.neededCount <= 0) return [];
  const blocked = new Set<string>();
  for (const list of params.recentBrollKeySets.slice(0, Math.max(0, params.cooldownWindow))) {
    for (const k of list) {
      if (k) blocked.add(k);
    }
  }
  const fresh = pool.filter((k) => !blocked.has(k));
  const orderedFresh = [...fresh].sort(
    (a, b) => hashSeed(`${params.episodeKey}:broll:${a}`) - hashSeed(`${params.episodeKey}:broll:${b}`)
  );
  const picked: string[] = [];
  for (const k of orderedFresh) {
    if (picked.length >= params.neededCount) break;
    picked.push(k);
  }
  if (picked.length < params.neededCount) {
    const fallback = pool
      .filter((k) => !picked.includes(k))
      .sort((a, b) => hashSeed(`${params.episodeKey}:broll_fb:${a}`) - hashSeed(`${params.episodeKey}:broll_fb:${b}`));
    for (const k of fallback) {
      if (picked.length >= params.neededCount) break;
      picked.push(k);
    }
  }
  return picked;
}

export interface ScheduledEpisodeManifest {
  motionProfile: MotionProfileSpec;
  template: DocRenderTemplate;
  openingType: DocOpeningTypeId;
  bgmTrackId: string;
  sfxPackId: SfxPackId;
  accentTrim: AccentTrimId;
  captionHighlightStyle: CaptionHighlightStyle;
  lightLeakStyle: LightLeakStyle;
  hookPunchStyle: HookPunchStyle;
  chartAnimStyle: ChartAnimStyle;
  outroAnimStyle: OutroAnimStyle;
  cardEntryCycle: MotionCardPreset[];
  easingCycle: MotionKenBurnsEasing[];
  cameraMotionCycle: MBCameraMotion[];
  transitionCycle: string[];
  preferredBrollKeys: string[];
  blockedBrollKeys: string[];
  blockedBgmTracks: string[];
  templatePoolReset: boolean;
  motionPoolReset: boolean;
}

const ALL_CARD_PRESET_SHUFFLE_POOL: readonly MotionCardPreset[] = [
  'from_left',
  'from_right',
  'from_bottom',
  'scale_pop',
  'stamp_slam',
  'mask_wipe',
  'dual_slide',
  'elastic_pop',
];

const ALL_CAMERA_MOTION_POOL: readonly MBCameraMotion[] = [
  'slow_push',
  'zoom_in_punch',
  'pull_out_reveal',
  'pan_left',
  'pan_right',
  'drift_up',
];

export function scheduleEpisodeManifest(params: {
  history: RenderManifestRecord[];
  storyId: string;
  episodeKey: string;
  availableBgmTracks?: string[];
  availableBrollKeys?: string[];
  neededBrollCount?: number;
  requestedTemplateId?: string | null;
  requestedMotionProfileId?: string | null;
  scriptTags?: NarrativeBeatTag[];
  moodHint?: string;
  cooldownWindows?: Partial<CooldownWindowConfig>;
  randomIndexFn?: (maxExclusive: number) => number;
}): ScheduledEpisodeManifest {
  const cw: CooldownWindowConfig = {
    ...DEFAULT_COOLDOWN_WINDOWS,
    ...(params.cooldownWindows || {}),
  };

  // Enforce deterministic cooldowns across QUEUED, RUNNING, and COMPLETED renders only.
  const active = params.history.filter(
    (r) => r.status === 'QUEUED' || r.status === 'RUNNING' || r.status === 'COMPLETED'
  );

  const recentMotionProfiles = active.map((r) => r.motionProfile).filter(Boolean);
  const recentTemplateIds = active.map((r) => r.templateId).filter(Boolean);
  const recentOpeningTypes = active.map((r) => r.openingType).filter(Boolean);
  const recentBgmTracks = active
    .map((r) => r.bgmTrackId)
    .filter((b) => Boolean(b) && b !== 'synthetic_ambient');
  const recentSfxPacks = active.map((r) => r.sfxPackId).filter(Boolean);
  const recentAccentTrims = active.map((r) => r.accentTrim).filter(Boolean);
  const recentHighlightStyles = active.map((r) => r.captionHighlightStyle || '').filter(Boolean);
  const recentLightLeaks = active.map((r) => r.lightLeakStyle || '').filter(Boolean);
  const recentHookPunches = active.map((r) => r.hookPunchStyle || '').filter(Boolean);
  const recentChartAnims = active.map((r) => r.chartAnimStyle || '').filter(Boolean);
  const recentOutroAnims = active.map((r) => r.outroAnimStyle || '').filter(Boolean);
  const recentBrollKeySets = active.slice(0, cw.brollWindow).map((r) => r.brollAssetKeys || []);

  const motionPick = selectNextMotionProfile({
    recentMotionProfiles,
    episodeKey: params.episodeKey,
    cooldownWindow: cw.motionProfile,
    scriptTags: params.scriptTags,
    requestedProfileId: params.requestedMotionProfileId,
  });

  // Respect requested template when explicit; otherwise enforce cooldown (strict anti-repeat across 30 templates).
  const reqTid = (params.requestedTemplateId || '').trim();
  let template: DocRenderTemplate;
  let templatePoolReset = false;
  if (reqTid && reqTid !== 'auto') {
    template = DOC_RENDER_TEMPLATES.find((t) => t.id === reqTid) || DOC_RENDER_TEMPLATES[0];
  } else {
    const tp = selectNextDocRenderTemplate({
      recentTemplateIds,
      episodeKey: params.episodeKey,
    });
    template = tp.template;
    templatePoolReset = tp.poolReset;
  }

  const openingPick = selectNextOpeningType({
    recentOpeningTypes,
    episodeKey: params.episodeKey,
    cooldownWindow: Math.max(1, Math.min(OPENING_TYPES.length - 1, cw.openingType)),
  });

  const bgmTrackId = selectBgmWithCooldown({
    availableTracks: params.availableBgmTracks || [],
    recentBgmTrackIds: recentBgmTracks,
    episodeKey: params.episodeKey,
    cooldownWindow: cw.bgmTrackId,
    moodHint: params.moodHint,
  });

  const sfxPackId = selectNextSfxPackId({
    recentSfxPackIds: recentSfxPacks,
    episodeKey: params.episodeKey,
    preferredPackId: motionPick.profile.sfxPackId,
    cooldownWindow: cw.sfxPackId,
  });

  const accentTrim = selectNextAccentTrim({
    recentAccentTrims,
    episodeKey: params.episodeKey,
    cooldownWindow: cw.accentTrim,
  });

  // Full anti-pattern per-episode shuffle across every visible style knob (no repeating combinations)
  const captionHighlightStyle = selectNextFromPool({
    pool: CAPTION_HIGHLIGHT_STYLES,
    recent: recentHighlightStyles,
    episodeKey: params.episodeKey,
    salt: 'cap_hl',
    preferred: motionPick.profile.captionHighlightStyle,
    cooldownWindow: 3,
  });
  const lightLeakStyle = selectNextFromPool({
    pool: LIGHT_LEAK_STYLES,
    recent: recentLightLeaks,
    episodeKey: params.episodeKey,
    salt: 'light_leak',
    preferred: motionPick.profile.lightLeakStyle,
    cooldownWindow: 3,
  });
  const hookPunchStyle = selectNextFromPool({
    pool: HOOK_PUNCH_STYLES,
    recent: recentHookPunches,
    episodeKey: params.episodeKey,
    salt: 'hook_punch',
    preferred: motionPick.profile.hookPunchStyle,
    cooldownWindow: 3,
  });
  const chartAnimStyle = selectNextFromPool({
    pool: CHART_ANIM_STYLES,
    recent: recentChartAnims,
    episodeKey: params.episodeKey,
    salt: 'chart_anim',
    preferred: motionPick.profile.chartAnimStyle,
    cooldownWindow: 2,
  });
  const outroAnimStyle = selectNextFromPool({
    pool: OUTRO_ANIM_STYLES,
    recent: recentOutroAnims,
    episodeKey: params.episodeKey,
    salt: 'outro_anim',
    preferred: motionPick.profile.outroAnimStyle,
    cooldownWindow: 2,
  });

  const cardEntryCycle = [
    motionPick.profile.cardEntryPreset,
    ...deterministicShuffle(
      ALL_CARD_PRESET_SHUFFLE_POOL.filter((p) => p !== motionPick.profile.cardEntryPreset),
      `${params.episodeKey}:cards`
    ),
  ];
  const easingCycle = [
    motionPick.profile.kenBurnsEasing,
    ...deterministicShuffle(
      ALL_EASING_PRESETS.filter((e) => e !== motionPick.profile.kenBurnsEasing),
      `${params.episodeKey}:easing`
    ),
  ];
  const cameraSeededPool = Array.from(
    new Set([...motionPick.profile.preferredCameraMotions, ...ALL_CAMERA_MOTION_POOL])
  );
  const cameraMotionCycle = deterministicShuffle(cameraSeededPool, `${params.episodeKey}:cams`);
  const baseTransitions = Array.from({ length: 6 }, (_, idx) =>
    resolveProfileXfadeTransition(motionPick.profile, idx, hashSeed(params.episodeKey))
  );
  const transitionCycle = deterministicShuffle(
    Array.from(new Set([...baseTransitions, 'fade', 'smoothleft', 'smoothright', 'smoothup', 'hblur', 'wipeleft', 'wiperight'])),
    `${params.episodeKey}:xfade`
  );

  const blockedBrollKeys = Array.from(
    new Set(recentBrollKeySets.flat().filter(Boolean))
  );
  const preferredBrollKeys = selectBrollKeysWithCooldown({
    availableBrollKeys: params.availableBrollKeys || [],
    recentBrollKeySets,
    neededCount: params.neededBrollCount ?? 4,
    episodeKey: params.episodeKey,
    cooldownWindow: cw.brollWindow,
  });

  return {
    motionProfile: motionPick.profile,
    template,
    openingType: openingPick.openingType,
    bgmTrackId,
    sfxPackId,
    accentTrim,
    captionHighlightStyle,
    lightLeakStyle,
    hookPunchStyle,
    chartAnimStyle,
    outroAnimStyle,
    cardEntryCycle,
    easingCycle,
    cameraMotionCycle,
    transitionCycle,
    preferredBrollKeys,
    blockedBrollKeys,
    blockedBgmTracks: recentBgmTracks.slice(0, cw.bgmTrackId),
    templatePoolReset,
    motionPoolReset: motionPick.poolReset,
  };
}

// ---------------------------------------------------------------------------
// PostgreSQL / PGlite Persistence: mb_render_manifest table
// ---------------------------------------------------------------------------

export async function ensureRenderManifestTable(db: AppDb): Promise<void> {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS mb_render_manifest (
      id BIGSERIAL PRIMARY KEY,
      job_id TEXT NOT NULL UNIQUE,
      story_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'QUEUED',
      motion_profile TEXT NOT NULL,
      template_id TEXT NOT NULL,
      opening_type TEXT NOT NULL,
      bgm_track_id TEXT NOT NULL,
      sfx_pack_id TEXT NOT NULL,
      accent_trim TEXT NOT NULL,
      caption_highlight_style TEXT,
      light_leak_style TEXT,
      hook_punch_style TEXT,
      chart_anim_style TEXT,
      outro_anim_style TEXT,
      broll_asset_keys JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `ALTER TABLE mb_render_manifest ADD COLUMN IF NOT EXISTS caption_highlight_style TEXT`,
    `ALTER TABLE mb_render_manifest ADD COLUMN IF NOT EXISTS light_leak_style TEXT`,
    `ALTER TABLE mb_render_manifest ADD COLUMN IF NOT EXISTS hook_punch_style TEXT`,
    `ALTER TABLE mb_render_manifest ADD COLUMN IF NOT EXISTS chart_anim_style TEXT`,
    `ALTER TABLE mb_render_manifest ADD COLUMN IF NOT EXISTS outro_anim_style TEXT`,
    `CREATE INDEX IF NOT EXISTS idx_mb_render_manifest_active ON mb_render_manifest (status, created_at DESC, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_mb_render_manifest_story ON mb_render_manifest (story_id, created_at DESC)`,
  ];
  for (const sql of stmts) {
    try {
      await db.exec(sql);
    } catch {
      // ignore if dialect differs or table creation raced
    }
  }
}

export async function loadActiveManifestHistory(
  db: AppDb,
  excludeJobId?: string,
  limit = 60
): Promise<RenderManifestRecord[]> {
  try {
    const safeLimit = Math.max(10, Math.min(500, Math.round(limit)));
    type ManifestRow = {
      job_id: string;
      story_id: string;
      status: string;
      motion_profile: string;
      template_id: string;
      opening_type: string;
      bgm_track_id: string;
      sfx_pack_id: string;
      accent_trim: string;
      caption_highlight_style?: string | null;
      light_leak_style?: string | null;
      hook_punch_style?: string | null;
      chart_anim_style?: string | null;
      outro_anim_style?: string | null;
      broll_asset_keys: string[] | string | null;
      created_at?: string;
    };
    const rows = excludeJobId
      ? await db.all<ManifestRow>(
          `SELECT job_id, story_id, status, motion_profile, template_id, opening_type,
                  bgm_track_id, sfx_pack_id, accent_trim,
                  caption_highlight_style, light_leak_style, hook_punch_style, chart_anim_style, outro_anim_style,
                  broll_asset_keys, created_at
           FROM mb_render_manifest
           WHERE status IN ('QUEUED', 'RUNNING', 'COMPLETED')
             AND job_id <> ?
           ORDER BY updated_at DESC, id DESC
           LIMIT ?`,
          excludeJobId,
          safeLimit
        )
      : await db.all<ManifestRow>(
          `SELECT job_id, story_id, status, motion_profile, template_id, opening_type,
                  bgm_track_id, sfx_pack_id, accent_trim,
                  caption_highlight_style, light_leak_style, hook_punch_style, chart_anim_style, outro_anim_style,
                  broll_asset_keys, created_at
           FROM mb_render_manifest
           WHERE status IN ('QUEUED', 'RUNNING', 'COMPLETED')
           ORDER BY updated_at DESC, id DESC
           LIMIT ?`,
          safeLimit
        );

    return rows.map((r) => {
      let brollKeys: string[] = [];
      if (Array.isArray(r.broll_asset_keys)) {
        brollKeys = r.broll_asset_keys.map(String).filter(Boolean);
      } else if (typeof r.broll_asset_keys === 'string') {
        try {
          const parsed = JSON.parse(r.broll_asset_keys);
          if (Array.isArray(parsed)) brollKeys = parsed.map(String).filter(Boolean);
        } catch {
          brollKeys = [];
        }
      }
      return {
        jobId: String(r.job_id),
        storyId: String(r.story_id),
        status: (r.status as ManifestJobStatus) || 'COMPLETED',
        motionProfile: (MOTION_PROFILE_IDS.includes(r.motion_profile as MotionProfileId)
          ? r.motion_profile
          : 'documentary_drift') as MotionProfileId,
        templateId: String(r.template_id || ''),
        openingType: (r.opening_type as DocOpeningTypeId) || OPENING_TYPES[0],
        bgmTrackId: String(r.bgm_track_id || 'synthetic_ambient'),
        sfxPackId: (r.sfx_pack_id as SfxPackId) || 'cinema_sub',
        accentTrim: (r.accent_trim as AccentTrimId) || 'emerald_gold',
        captionHighlightStyle: r.caption_highlight_style ? (String(r.caption_highlight_style) as CaptionHighlightStyle) : undefined,
        lightLeakStyle: r.light_leak_style ? (String(r.light_leak_style) as LightLeakStyle) : undefined,
        hookPunchStyle: r.hook_punch_style ? (String(r.hook_punch_style) as HookPunchStyle) : undefined,
        chartAnimStyle: r.chart_anim_style ? (String(r.chart_anim_style) as ChartAnimStyle) : undefined,
        outroAnimStyle: r.outro_anim_style ? (String(r.outro_anim_style) as OutroAnimStyle) : undefined,
        brollAssetKeys: brollKeys,
        createdAt: r.created_at ? String(r.created_at) : undefined,
      };
    });
  } catch {
    return [];
  }
}

export async function getRenderManifestByJobId(
  db: AppDb,
  jobId: string
): Promise<RenderManifestRecord | null> {
  try {
    const r = await db.get<{
      job_id: string;
      story_id: string;
      status: string;
      motion_profile: string;
      template_id: string;
      opening_type: string;
      bgm_track_id: string;
      sfx_pack_id: string;
      accent_trim: string;
      caption_highlight_style?: string | null;
      light_leak_style?: string | null;
      hook_punch_style?: string | null;
      chart_anim_style?: string | null;
      outro_anim_style?: string | null;
      broll_asset_keys: string[] | string | null;
      created_at?: string;
    }>(
      `SELECT job_id, story_id, status, motion_profile, template_id, opening_type,
              bgm_track_id, sfx_pack_id, accent_trim,
              caption_highlight_style, light_leak_style, hook_punch_style, chart_anim_style, outro_anim_style,
              broll_asset_keys, created_at
       FROM mb_render_manifest
       WHERE job_id = ?
       LIMIT 1`,
      jobId
    );
    if (!r) return null;
    let brollKeys: string[] = [];
    if (Array.isArray(r.broll_asset_keys)) {
      brollKeys = r.broll_asset_keys.map(String).filter(Boolean);
    } else if (typeof r.broll_asset_keys === 'string') {
      try {
        const parsed = JSON.parse(r.broll_asset_keys);
        if (Array.isArray(parsed)) brollKeys = parsed.map(String).filter(Boolean);
      } catch {
        brollKeys = [];
      }
    }
    return {
      jobId: String(r.job_id),
      storyId: String(r.story_id),
      status: (r.status as ManifestJobStatus) || 'QUEUED',
      motionProfile: (MOTION_PROFILE_IDS.includes(r.motion_profile as MotionProfileId)
        ? r.motion_profile
        : 'documentary_drift') as MotionProfileId,
      templateId: String(r.template_id || ''),
      openingType: (r.opening_type as DocOpeningTypeId) || OPENING_TYPES[0],
      bgmTrackId: String(r.bgm_track_id || 'synthetic_ambient'),
      sfxPackId: (r.sfx_pack_id as SfxPackId) || 'cinema_sub',
      accentTrim: (r.accent_trim as AccentTrimId) || 'emerald_gold',
      captionHighlightStyle: r.caption_highlight_style ? (String(r.caption_highlight_style) as CaptionHighlightStyle) : undefined,
      lightLeakStyle: r.light_leak_style ? (String(r.light_leak_style) as LightLeakStyle) : undefined,
      hookPunchStyle: r.hook_punch_style ? (String(r.hook_punch_style) as HookPunchStyle) : undefined,
      chartAnimStyle: r.chart_anim_style ? (String(r.chart_anim_style) as ChartAnimStyle) : undefined,
      outroAnimStyle: r.outro_anim_style ? (String(r.outro_anim_style) as OutroAnimStyle) : undefined,
      brollAssetKeys: brollKeys,
      createdAt: r.created_at ? String(r.created_at) : undefined,
    };
  } catch {
    return null;
  }
}

export async function upsertRenderManifest(db: AppDb, rec: RenderManifestRecord): Promise<void> {
  try {
    await db.run(
      `INSERT INTO mb_render_manifest (
         job_id, story_id, status, motion_profile, template_id, opening_type,
         bgm_track_id, sfx_pack_id, accent_trim,
         caption_highlight_style, light_leak_style, hook_punch_style, chart_anim_style, outro_anim_style,
         broll_asset_keys, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, NOW())
       ON CONFLICT (job_id) DO UPDATE SET
         story_id = EXCLUDED.story_id,
         status = EXCLUDED.status,
         motion_profile = EXCLUDED.motion_profile,
         template_id = EXCLUDED.template_id,
         opening_type = EXCLUDED.opening_type,
         bgm_track_id = EXCLUDED.bgm_track_id,
         sfx_pack_id = EXCLUDED.sfx_pack_id,
         accent_trim = EXCLUDED.accent_trim,
         caption_highlight_style = EXCLUDED.caption_highlight_style,
         light_leak_style = EXCLUDED.light_leak_style,
         hook_punch_style = EXCLUDED.hook_punch_style,
         chart_anim_style = EXCLUDED.chart_anim_style,
         outro_anim_style = EXCLUDED.outro_anim_style,
         broll_asset_keys = EXCLUDED.broll_asset_keys,
         updated_at = NOW()`,
      rec.jobId,
      rec.storyId,
      rec.status,
      rec.motionProfile,
      rec.templateId,
      rec.openingType,
      rec.bgmTrackId,
      rec.sfxPackId,
      rec.accentTrim,
      rec.captionHighlightStyle ?? null,
      rec.lightLeakStyle ?? null,
      rec.hookPunchStyle ?? null,
      rec.chartAnimStyle ?? null,
      rec.outroAnimStyle ?? null,
      JSON.stringify(rec.brollAssetKeys || [])
    );
  } catch {
    // non-fatal if manifest table unavailable in legacy schema
  }
}

export async function updateRenderManifestStatus(
  db: AppDb,
  jobId: string,
  status: ManifestJobStatus,
  patch?: { bgmTrackId?: string; brollAssetKeys?: string[] }
): Promise<void> {
  try {
    if (patch?.bgmTrackId && patch?.brollAssetKeys) {
      await db.run(
        `UPDATE mb_render_manifest
         SET status = ?, bgm_track_id = ?, broll_asset_keys = ?::jsonb, updated_at = NOW()
         WHERE job_id = ?`,
        status,
        patch.bgmTrackId,
        JSON.stringify(patch.brollAssetKeys),
        jobId
      );
    } else if (patch?.bgmTrackId) {
      await db.run(
        `UPDATE mb_render_manifest
         SET status = ?, bgm_track_id = ?, updated_at = NOW()
         WHERE job_id = ?`,
        status,
        patch.bgmTrackId,
        jobId
      );
    } else {
      await db.run(
        `UPDATE mb_render_manifest SET status = ?, updated_at = NOW() WHERE job_id = ?`,
        status,
        jobId
      );
    }
  } catch {
    // non-fatal
  }
}

// ---------------------------------------------------------------------------
// Dry-Run Batch Diversity Checker (simulates 10 / 50 / 500+ concurrent queues)
// ---------------------------------------------------------------------------

export interface BatchDiversityDryRunResult {
  count: number;
  cooldownWindows: CooldownWindowConfig;
  selections: RenderManifestRecord[];
  violations: {
    motionProfile: Array<{ index: number; jobId: string; value: string; lastSeenDistance: number }>;
    templateId: Array<{ index: number; jobId: string; value: string; lastSeenDistance: number }>;
    openingType: Array<{ index: number; jobId: string; value: string; lastSeenDistance: number }>;
    bgmTrackId: Array<{ index: number; jobId: string; value: string; lastSeenDistance: number }>;
    brollCollisions: Array<{ index: number; jobId: string; assetKey: string; lastSeenDistance: number }>;
  };
  uniqueCounts: {
    motionProfile: number;
    templateId: number;
    openingType: number;
    bgmTrackId: number;
    sfxPackId: number;
    accentTrim: number;
  };
  passed: boolean;
}

export function runBatchDiversityDryRun(params: {
  count: number;
  availableBgmTracks: string[];
  availableBrollKeys?: string[];
  brollPerVideo?: number;
  seedHistory?: RenderManifestRecord[];
  cooldownWindows?: Partial<CooldownWindowConfig>;
  simulateConcurrentStatuses?: boolean;
}): BatchDiversityDryRunResult {
  const cw: CooldownWindowConfig = {
    ...DEFAULT_COOLDOWN_WINDOWS,
    ...(params.cooldownWindows || {}),
  };
  const history: RenderManifestRecord[] = [...(params.seedHistory || [])];
  const selections: RenderManifestRecord[] = [];
  const violations: BatchDiversityDryRunResult['violations'] = {
    motionProfile: [],
    templateId: [],
    openingType: [],
    bgmTrackId: [],
    brollCollisions: [],
  };

  const brollPerVideo = params.brollPerVideo ?? 3;
  const effectiveBgmWindow =
    params.availableBgmTracks.length > 1
      ? Math.min(cw.bgmTrackId, params.availableBgmTracks.length - 1)
      : 0;
  const effectiveTemplateWindow = Math.min(cw.templateId, DOC_RENDER_TEMPLATES.length - 1);
  const effectiveOpeningWindow = Math.min(cw.openingType, OPENING_TYPES.length - 1);
  const effectiveMotionWindow = Math.min(cw.motionProfile, MOTION_PROFILE_IDS.length - 1);

  for (let i = 0; i < params.count; i++) {
    const jobId = `dryrun_${String(i + 1).padStart(4, '0')}`;
    const storyId = `story_${String(i + 1).padStart(4, '0')}`;
    const status: ManifestJobStatus = params.simulateConcurrentStatuses
      ? i % 3 === 0
        ? 'QUEUED'
        : i % 3 === 1
          ? 'RUNNING'
          : 'COMPLETED'
      : 'QUEUED';

    const picked = scheduleEpisodeManifest({
      history,
      storyId,
      episodeKey: `${storyId}:${jobId}`,
      availableBgmTracks: params.availableBgmTracks,
      availableBrollKeys: params.availableBrollKeys,
      neededBrollCount: brollPerVideo,
      cooldownWindows: cw,
      randomIndexFn: (maxExclusive) => (maxExclusive > 1 ? hashSeed(`${jobId}:tpl`) % maxExclusive : 0),
    });

    const record: RenderManifestRecord = {
      jobId,
      storyId,
      status,
      motionProfile: picked.motionProfile.id,
      templateId: picked.template.id,
      openingType: picked.openingType,
      bgmTrackId: picked.bgmTrackId,
      sfxPackId: picked.sfxPackId,
      accentTrim: picked.accentTrim,
      brollAssetKeys: picked.preferredBrollKeys,
      captionHighlightStyle: picked.captionHighlightStyle,
      lightLeakStyle: picked.lightLeakStyle,
      hookPunchStyle: picked.hookPunchStyle,
      chartAnimStyle: picked.chartAnimStyle,
      outroAnimStyle: picked.outroAnimStyle,
    };

    // Audit against prior active records inside history (index 0 = most recent)
    const activePrior = history.filter(
      (r) => r.status === 'QUEUED' || r.status === 'RUNNING' || r.status === 'COMPLETED'
    );
    const mpIdx = activePrior.slice(0, effectiveMotionWindow).findIndex((r) => r.motionProfile === record.motionProfile);
    if (mpIdx >= 0) {
      violations.motionProfile.push({ index: i, jobId, value: record.motionProfile, lastSeenDistance: mpIdx + 1 });
    }
    const tplIdx = activePrior.slice(0, effectiveTemplateWindow).findIndex((r) => r.templateId === record.templateId);
    if (tplIdx >= 0) {
      violations.templateId.push({ index: i, jobId, value: record.templateId, lastSeenDistance: tplIdx + 1 });
    }
    const opIdx = activePrior.slice(0, effectiveOpeningWindow).findIndex((r) => r.openingType === record.openingType);
    if (opIdx >= 0) {
      violations.openingType.push({ index: i, jobId, value: record.openingType, lastSeenDistance: opIdx + 1 });
    }
    if (effectiveBgmWindow > 0 && record.bgmTrackId !== 'synthetic_ambient') {
      const bgmIdx = activePrior.slice(0, effectiveBgmWindow).findIndex((r) => r.bgmTrackId === record.bgmTrackId);
      if (bgmIdx >= 0) {
        violations.bgmTrackId.push({ index: i, jobId, value: record.bgmTrackId, lastSeenDistance: bgmIdx + 1 });
      }
    }
    if (params.availableBrollKeys && params.availableBrollKeys.length >= (cw.brollWindow + 1) * brollPerVideo) {
      for (const bk of record.brollAssetKeys) {
        const bIdx = activePrior
          .slice(0, cw.brollWindow)
          .findIndex((r) => (r.brollAssetKeys || []).includes(bk));
        if (bIdx >= 0) {
          violations.brollCollisions.push({ index: i, jobId, assetKey: bk, lastSeenDistance: bIdx + 1 });
        }
      }
    }

    selections.push(record);
    history.unshift(record);
  }

  const totalViolations =
    violations.motionProfile.length +
    violations.templateId.length +
    violations.openingType.length +
    violations.bgmTrackId.length +
    violations.brollCollisions.length;

  return {
    count: params.count,
    cooldownWindows: cw,
    selections,
    violations,
    uniqueCounts: {
      motionProfile: new Set(selections.map((s) => s.motionProfile)).size,
      templateId: new Set(selections.map((s) => s.templateId)).size,
      openingType: new Set(selections.map((s) => s.openingType)).size,
      bgmTrackId: new Set(selections.map((s) => s.bgmTrackId)).size,
      sfxPackId: new Set(selections.map((s) => s.sfxPackId)).size,
      accentTrim: new Set(selections.map((s) => s.accentTrim)).size,
    },
    passed: totalViolations === 0,
  };
}
