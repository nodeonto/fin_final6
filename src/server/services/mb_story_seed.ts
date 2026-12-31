import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { AppDb } from '../db/app_db';
import { config } from '../config';
import {
  estimateHindiSpeechDurationSec,
  MB_BRAND_DEFAULTS,
  roundDurationBucket,
  type MBEpic,
  type MBHookMood,
  type MBMoodThemeId,
  type MBPillar,
  type MBScriptBlueprint,
  type MBSourceType,
} from '../../shared/mbRahasyaTypes';
import { sanitizeImagePromptNoText } from '../../shared/docClassification';
import { parseDocumentaryImportInput } from '../../shared/documentaryImportExport';
import { MB_DESIGN_CATALOG, MB_HOOK_CATALOG } from '../../shared/mbDesignsCatalog';
import { listMbVisualAssets, seedMbBuiltinVisualAssets } from './mb_visual_service';
import { type CuratedStorySeed } from './seeds/fin_pack_helper';
import { CURATED_2_FINANCIAL_STORIES } from './seeds/fin_curated_2';

export type { CuratedStorySeed };

export const SELECTED_FINANCIAL_STORY_KEYS = [
  'fin_india_satyam_2009_audit',
  'fin_global_barings_1995_leeson',
] as const;

export const ALL_FINANCIAL_STORIES: CuratedStorySeed[] = CURATED_2_FINANCIAL_STORIES;

const OLD_EPICS = ['mahabharata', 'ramayana', 'connection'];
const OLD_STORY_KEY_PATTERNS = ['krishna', 'arjun', 'ram_', 'hanuman', 'karna', 'ravana', 'bhishma', 'draupadi', 'abhimanyu', 'shiva', 'sita', 'barbarika', 'ashwatthama', 'duryodhana', 'mb_'];

export async function syncFinanceKiFilesBrand(db: AppDb): Promise<number | null> {
  const brandId = await ensureFinancialDocumentaryBrand(db);
  try {
    await db.run(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ('brand', ?::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      JSON.stringify({
        name: MB_BRAND_DEFAULTS.name,
        wordmark: MB_BRAND_DEFAULTS.wordmark,
        handle: MB_BRAND_DEFAULTS.handle,
        website: MB_BRAND_DEFAULTS.website,
        tagline: MB_BRAND_DEFAULTS.tagline,
        onlyBrand: 'arth_rahasya',
      })
    );
  } catch {
    // ignore if app_settings schema differs
  }
  return brandId;
}

async function ensureFinancialDocumentaryBrand(db: AppDb): Promise<number | null> {
  const existing = await db.get<{ id: number }>(
    `SELECT id FROM brand_groups ORDER BY id ASC LIMIT 1`
  );
  if (existing) {
    await db.run(
      `UPDATE brand_groups
       SET group_key = 'arth_rahasya',
           name = ?,
           brand_wordmark = ?,
           handle_label = ?,
           website_label = ?,
           cta_tagline = ?,
           cta_subscribe_label = ?,
           cta_subscribe_sub = ?,
           hashtag_base = ?,
           language_scope = 'hi',
           is_enabled = TRUE,
           updated_at = NOW()
       WHERE id = ?`,
      MB_BRAND_DEFAULTS.name,
      MB_BRAND_DEFAULTS.wordmark,
      MB_BRAND_DEFAULTS.handle,
      MB_BRAND_DEFAULTS.website,
      MB_BRAND_DEFAULTS.tagline,
      MB_BRAND_DEFAULTS.ctaSubscribeLabel,
      MB_BRAND_DEFAULTS.ctaSubscribeSub,
      MB_BRAND_DEFAULTS.hashtags.join(' '),
      existing.id
    );
    return Number(existing.id);
  }
  const inserted = await db.get<{ id: number }>(
    `INSERT INTO brand_groups (
       group_key, name, brand_wordmark, handle_label, website_label, cta_tagline,
       cta_subscribe_label, cta_subscribe_sub, hashtag_base, language_scope, is_enabled
     ) VALUES ('arth_rahasya', ?, ?, ?, ?, ?, ?, ?, ?, 'hi', TRUE)
     ON CONFLICT (group_key) DO UPDATE SET
       name = EXCLUDED.name,
       brand_wordmark = EXCLUDED.brand_wordmark,
       handle_label = EXCLUDED.handle_label,
       website_label = EXCLUDED.website_label,
       cta_tagline = EXCLUDED.cta_tagline,
       updated_at = NOW()
     RETURNING id`,
    MB_BRAND_DEFAULTS.name,
    MB_BRAND_DEFAULTS.wordmark,
    MB_BRAND_DEFAULTS.handle,
    MB_BRAND_DEFAULTS.website,
    MB_BRAND_DEFAULTS.tagline,
    MB_BRAND_DEFAULTS.ctaSubscribeLabel,
    MB_BRAND_DEFAULTS.ctaSubscribeSub,
    MB_BRAND_DEFAULTS.hashtags.join(' ')
  );
  return inserted ? Number(inserted.id) : null;
}

async function purgeLegacyMythologyRows(db: AppDb): Promise<number> {
  let removed = 0;

  // Delete old mythology visual assets
  const resAssets = await db.run(
    `DELETE FROM mb_visual_assets WHERE asset_key LIKE 'mb_builtin_%' OR epic IN ('mahabharata', 'ramayana', 'connection')`
  );
  removed += Number((resAssets as { changes?: number } | undefined)?.changes || 0);

  // Delete old mythology scripts
  const resScripts = await db.run(
    `DELETE FROM mb_scripts WHERE epic IN ('mahabharata', 'ramayana', 'connection')`
  );
  removed += Number((resScripts as { changes?: number } | undefined)?.changes || 0);

  // Delete old mythology stories
  const resStories = await db.run(
    `DELETE FROM mb_stories
     WHERE epic IN ('mahabharata', 'ramayana', 'connection')
        OR story_key NOT LIKE 'fin_%'`
  );
  removed += Number((resStories as { changes?: number } | undefined)?.changes || 0);

  // Delete old designs, hooks, and carousels
  await db.run(`DELETE FROM brand_designs WHERE template_id LIKE 'mb_%' OR deity_key IN ('mahabharata', 'ramayana', 'connection', 'krishna', 'hanuman', 'ram', 'shiva')`);
  await db.run(`DELETE FROM phrases WHERE phrase_key LIKE 'MB_%' OR category LIKE 'mb_hook_%'`);
  await db.run(`DELETE FROM image_carousels WHERE deck_key LIKE 'mb_%' OR sign_or_number IN ('mahabharata', 'ramayana', 'connection')`);

  // Delete any stray custom stories that still contain old prefixes
  for (const pat of OLD_STORY_KEY_PATTERNS) {
    await db.run(`DELETE FROM mb_stories WHERE LOWER(story_key) LIKE ?`, `%${pat}%`);
  }
  for (const oldEpic of OLD_EPICS) {
    await db.run(`DELETE FROM mb_stories WHERE epic = ?`, oldEpic);
  }

  // Prune stale curated seeds while preserving user-imported (fin_imp_*) and custom (fin_custom_*) stories
  const keepKeys = [...SELECTED_FINANCIAL_STORY_KEYS];
  const placeholders = keepKeys.map(() => '?').join(', ');
  const resPruned = await db.run(
    `DELETE FROM mb_stories
     WHERE story_key NOT IN (${placeholders})
       AND story_key NOT LIKE 'fin_imp_%'
       AND story_key NOT LIKE 'fin_custom_%'`,
    ...keepKeys
  );
  removed += Number((resPruned as { changes?: number } | undefined)?.changes || 0);

  return removed;
}

export async function syncOrphanScriptsToVault(db: AppDb): Promise<number> {
  const orphanRows = await db.all<Record<string, unknown>>(
    `SELECT s.* FROM mb_scripts s
     LEFT JOIN mb_stories st ON st.id = s.story_id
     WHERE s.story_id IS NULL OR st.id IS NULL
     ORDER BY s.id ASC`
  );
  if (orphanRows.length === 0) return 0;

  const existingStories = await db.all<{ id: number; title: string; story_key: string }>(
    `SELECT id, title, story_key FROM mb_stories`
  );
  const byNormTitle = new Map<string, number>();
  for (const st of existingStories) {
    const key = String(st.title || '').trim().toLowerCase();
    if (key && !byNormTitle.has(key)) byNormTitle.set(key, Number(st.id));
  }

  let synced = 0;
  for (const row of orphanRows) {
    const scriptId = Number(row.id);
    const title = String(row.title || `Story #${scriptId}`).trim();
    const normTitle = title.toLowerCase();
    let storyId = byNormTitle.get(normTitle);

    if (!storyId) {
      let bp: Record<string, unknown> = {};
      try {
        bp =
          row.script_json && typeof row.script_json === 'object'
            ? (row.script_json as Record<string, unknown>)
            : JSON.parse(String(row.script_json || '{}'));
      } catch {
        bp = {};
      }
      const scenes = Array.isArray(bp.scenes) ? (bp.scenes as Array<Record<string, unknown>>) : [];
      const summary =
        (typeof bp.seoDescription === 'string' && bp.seoDescription.trim()) ||
        (typeof scenes[0]?.narrationLine === 'string' && scenes[0].narrationLine.trim()) ||
        title;
      const characters = Array.isArray(bp.characters) ? bp.characters : ['wall_street'];
      const storyKey = `fin_imp_script_${scriptId}`;

      const inserted = await db.get<{ id: number }>(
        `INSERT INTO mb_stories (
           story_key, epic, pillar, source_type, source_ref, title, summary,
           characters_json, default_hook_mood, default_theme, script_json, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?::jsonb, 'ready')
         ON CONFLICT (story_key) DO UPDATE SET updated_at = NOW()
         RETURNING id`,
        storyKey,
        String(row.epic || bp.epic || 'empires'),
        String(row.pillar || bp.pillar || 'corporate_empires'),
        String(bp.sourceType || 'historical_archive'),
        String(bp.sourceRef || 'Imported Script'),
        title,
        String(summary).slice(0, 600),
        JSON.stringify(characters),
        String(row.hook_mood || bp.hookMood || 'question'),
        String(row.theme_id || bp.themeId || 'wallstreet_obsidian'),
        JSON.stringify(bp)
      );
      if (inserted?.id) {
        storyId = Number(inserted.id);
        byNormTitle.set(normTitle, storyId);
      }
    }

    if (storyId) {
      await db.run(`UPDATE mb_scripts SET story_id = ? WHERE id = ?`, storyId, scriptId);
      synced += 1;
    }
  }

  return synced;
}

export async function seedMbRahasyaStories(db: AppDb): Promise<{ inserted: number; updated: number; total: number }> {
  await seedMbBuiltinVisualAssets(db);
  const assets = await listMbVisualAssets(db);
  const assetByKey = new Map(assets.map((a) => [a.assetKey, a]));

  let inserted = 0;
  let updated = 0;

  for (const s of ALL_FINANCIAL_STORIES) {
    const usedKeys = new Set<string>();
    const nonIndiaPool = assets.filter((a) => a.assetKey !== 'fin_builtin_mumbai_skyline');
    const resolvedScenes = (s.script.scenes || []).map((scene) => {
      // Preserve prompt-only scenes (empty imageAssetKey) so users generate fresh AI images instead of attaching builtin stock photos
      const explicitKey = String(scene.imageAssetKey || '').trim();
      if (!explicitKey) {
        return {
          ...scene,
          imageAssetKey: '',
          imageAssetId: null,
          secondaryImageAssetKey: String(scene.secondaryImageAssetKey || '').trim(),
          secondaryImageAssetId: String(scene.secondaryImageAssetKey || '').trim() ? scene.secondaryImageAssetId ?? null : null,
        };
      }
      const candidatePool = s.epic === 'india' ? assets : nonIndiaPool;
      let matched = assetByKey.get(explicitKey);
      if (
        !matched ||
        usedKeys.has(matched.assetKey) ||
        (s.epic !== 'india' && matched.assetKey === 'fin_builtin_mumbai_skyline')
      ) {
        matched =
          candidatePool.find((a) => !usedKeys.has(a.assetKey)) ||
          matched ||
          candidatePool[0] ||
          assets[0];
      }
      if (matched) usedKeys.add(matched.assetKey);
      return {
        ...scene,
        imageAssetKey: matched?.assetKey || explicitKey,
        imageAssetId: matched?.id ?? scene.imageAssetId,
        imageTitle: matched?.title || scene.imageTitle,
      };
    });
    const scriptPayload = {
      ...s.script,
      scenes: resolvedScenes,
    };

    const existing = await db.get<{ id: number }>(
      `SELECT id FROM mb_stories WHERE story_key = ? LIMIT 1`,
      s.storyKey
    );

    if (existing) {
      await db.run(
        `UPDATE mb_stories
         SET epic = ?, pillar = ?, source_type = ?, source_ref = ?,
             title = ?, summary = ?, characters_json = ?::jsonb,
             default_hook_mood = ?, default_theme = ?, script_json = ?::jsonb,
             updated_at = NOW()
         WHERE id = ?`,
        s.epic as MBEpic,
        s.pillar as MBPillar,
        s.sourceType as MBSourceType,
        s.sourceRef,
        s.title,
        s.summary,
        JSON.stringify(s.characters),
        s.defaultHookMood as MBHookMood,
        s.defaultTheme as MBMoodThemeId,
        JSON.stringify(scriptPayload),
        existing.id
      );
      updated += 1;
    } else {
      await db.run(
        `INSERT INTO mb_stories (
           story_key, epic, pillar, source_type, source_ref, title, summary,
           characters_json, default_hook_mood, default_theme, script_json, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?::jsonb, 'ready')
         ON CONFLICT (story_key) DO NOTHING`,
        s.storyKey,
        s.epic as MBEpic,
        s.pillar as MBPillar,
        s.sourceType as MBSourceType,
        s.sourceRef,
        s.title,
        s.summary,
        JSON.stringify(s.characters),
        s.defaultHookMood as MBHookMood,
        s.defaultTheme as MBMoodThemeId,
        JSON.stringify(scriptPayload)
      );
      inserted += 1;
    }
  }

  return { inserted, updated, total: ALL_FINANCIAL_STORIES.length };
}

export async function purgeAstrologyAndSeedMbRahasya(db: AppDb): Promise<{
  purgedRows: number;
  storiesTotal: number;
  designsSeeded: number;
  hooksSeeded: number;
}> {
  const brandId = await ensureFinancialDocumentaryBrand(db);
  const purgedRows = await purgeLegacyMythologyRows(db);
  await seedMbBuiltinVisualAssets(db);

  // One-time clean reset requested by user: delete all old stories/scripts and load the 2 new image-free aligned stories into Vault + Studio
  const resetMarkerKey = 'reset_stories_2_aligned_no_images_v1';
  const alreadyReset = await db
    .get<{ key: string }>(`SELECT key FROM app_settings WHERE key = ? LIMIT 1`, resetMarkerKey)
    .catch(() => null);
  if (!alreadyReset) {
    await db.run(`DELETE FROM mb_scripts`).catch(() => undefined);
    await db.run(`DELETE FROM mb_stories`).catch(() => undefined);
    await db.run(`DELETE FROM mb_render_manifest`).catch(() => undefined);
  }

  const storyResult = await seedMbRahasyaStories(db);

  if (!alreadyReset) {
    for (const s of ALL_FINANCIAL_STORIES) {
      const storyRow = await db.get<{ id: number }>(
        `SELECT id FROM mb_stories WHERE story_key = ? LIMIT 1`,
        s.storyKey
      );
      const bp = s.script;
      const safeHookIdx =
        Array.isArray(bp.hooks) && bp.hooks.length > 0
          ? Math.max(0, Math.min(bp.hooks.length - 1, Math.round(bp.selectedHookIndex ?? 0)))
          : 0;
      await db.run(
        `INSERT INTO mb_scripts (
           story_id, title, epic, pillar, hook_mood, selected_hook_index,
           duration_sec, theme_id, voice_provider, script_json, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'edge_neural_madhur', ?::jsonb, 'draft')`,
        storyRow?.id ?? null,
        bp.title,
        bp.epic,
        bp.pillar,
        bp.hookMood,
        safeHookIdx,
        bp.durationSec,
        bp.themeId,
        JSON.stringify({ ...bp, selectedHookIndex: safeHookIdx })
      );
    }
    await db
      .run(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        resetMarkerKey,
        JSON.stringify({ resetAt: new Date().toISOString(), stories: [...SELECTED_FINANCIAL_STORY_KEYS] })
      )
      .catch(() => undefined);
  }

  await syncOrphanScriptsToVault(db);

  // Seed 36 Finance ki files designs
  let designsSeeded = 0;
  for (const d of MB_DESIGN_CATALOG) {
    await db.run(
      `INSERT INTO brand_designs (
         design_key, template_id, display_name, deity_key, is_light_theme, is_active, brand_group_id
       ) VALUES (?, ?, ?, ?, ?, TRUE, ?)
       ON CONFLICT (design_key) DO UPDATE SET
         template_id = EXCLUDED.template_id,
         display_name = EXCLUDED.display_name,
         deity_key = EXCLUDED.deity_key,
         is_light_theme = EXCLUDED.is_light_theme,
         is_active = TRUE,
         updated_at = NOW()`,
      d.designKey,
      d.templateId,
      d.displayName,
      d.epic,
      Boolean(d.isLightTheme),
      brandId
    );
    designsSeeded += 1;
  }

  // Seed 50 Hindi/Hinglish financial documentary opening hooks
  let hooksSeeded = 0;
  for (const h of MB_HOOK_CATALOG) {
    const sentiment =
      h.mood === 'strange'
        ? 'cautious'
        : h.mood === 'question' || h.mood === 'twist'
          ? 'neutral'
          : 'positive';
    await db.run(
      `INSERT INTO phrases (
         phrase_key, language, category, sentiment, text, tags, cooldown_days, is_active, brand_group_id
       ) VALUES (?, 'hi', ?, ?, ?, ?::jsonb, 14, TRUE, ?)
       ON CONFLICT (phrase_key) DO UPDATE SET
         text = EXCLUDED.text,
         category = EXCLUDED.category,
         tags = EXCLUDED.tags,
         is_active = TRUE`,
      h.phraseKey,
      `fin_hook_${h.mood}`,
      sentiment,
      h.text,
      JSON.stringify([h.epic, h.mood, 'arth_rahasya', 'hindi', h.textHinglish || '']),
      brandId
    );
    hooksSeeded += 1;
  }

  // Update app_settings brand record to Finance ki files
  try {
    await db.run(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ('brand', ?::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      JSON.stringify({
        name: MB_BRAND_DEFAULTS.name,
        wordmark: MB_BRAND_DEFAULTS.wordmark,
        handle: MB_BRAND_DEFAULTS.handle,
        website: MB_BRAND_DEFAULTS.website,
        tagline: MB_BRAND_DEFAULTS.tagline,
        onlyBrand: 'arth_rahasya',
      })
    );
  } catch {
    // ignore if app_settings schema differs
  }

  return {
    purgedRows,
    storiesTotal: storyResult.total,
    designsSeeded,
    hooksSeeded,
  };
}

export async function purgeAllStoriesAndImagesPermanently(db: AppDb): Promise<{
  ran: boolean;
  deletedStories: number;
  deletedScripts: number;
  deletedAssets: number;
  deletedFluxRecords: number;
  deletedFiles: number;
}> {
  const markerKey = 'purge_all_stories_and_images_20261230_v2';
  const alreadyDone = await db
    .get<{ key: string }>(`SELECT key FROM app_settings WHERE key = ? LIMIT 1`, markerKey)
    .catch(() => null);
  if (alreadyDone) {
    return {
      ran: false,
      deletedStories: 0,
      deletedScripts: 0,
      deletedAssets: 0,
      deletedFluxRecords: 0,
      deletedFiles: 0,
    };
  }

  let deletedFiles = 0;
  const storageRoot = path.resolve(config.storageDir);
  const safeUnlink = (candidate: string | null | undefined) => {
    if (!candidate) return;
    const raw = String(candidate).trim();
    if (!raw) return;
    const abs = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(process.cwd(), raw);
    if (!abs.startsWith(storageRoot + path.sep)) return;
    try {
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        fs.unlinkSync(abs);
        deletedFiles += 1;
      }
    } catch {
      // non-fatal
    }
  };

  // 1. Remove any referenced storage files recorded in DB before dropping rows
  const customVoiceRows = await db
    .all<{ custom_voice_path?: string | null }>(`SELECT custom_voice_path FROM mb_scripts WHERE custom_voice_path IS NOT NULL`)
    .catch(() => []);
  for (const r of customVoiceRows) safeUnlink(r.custom_voice_path);

  const allAssetRows = await db
    .all<{ id: number; file_path?: string | null }>(`SELECT id, file_path FROM mb_visual_assets`)
    .catch(() => []);
  for (const a of allAssetRows) safeUnlink(a.file_path);

  const fluxRows = await db
    .all<{ id: number; file_path?: string | null }>(`SELECT id, file_path FROM flux_generated_images`)
    .catch(() => []);
  for (const f of fluxRows) safeUnlink(f.file_path);

  // 2. Wipe all files/subfolders inside storage/mb_assets and storage/flux_generated
  const clearDirectoryContents = (dirPath: string) => {
    const absDir = path.resolve(dirPath);
    if (!absDir.startsWith(storageRoot + path.sep) || !fs.existsSync(absDir)) return;
    const walk = (current: string) => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        try {
          if (entry.isDirectory()) {
            walk(full);
            fs.rmdirSync(full);
          } else {
            fs.unlinkSync(full);
            deletedFiles += 1;
          }
        } catch {
          // non-fatal
        }
      }
    };
    walk(absDir);
  };
  clearDirectoryContents(config.mbAssetsDir);
  clearDirectoryContents(config.fluxGeneratedDir);

  // 3. Remove legacy script-specific cover files inside storage/generated
  const genDir = path.resolve(config.generatedDir);
  if (genDir.startsWith(storageRoot + path.sep) && fs.existsSync(genDir)) {
    for (const entry of fs.readdirSync(genDir, { withFileTypes: true })) {
      if (entry.isFile() && /^script_\d+_/i.test(entry.name)) {
        safeUnlink(path.join(genDir, entry.name));
      }
    }
  }

  // 4. Permanently delete ALL story/script/image DB records (including builtin visual assets)
  await db.run(`DELETE FROM mb_image_gen_jobs`).catch(() => undefined);
  const delFlux = await db.run(`DELETE FROM flux_generated_images`).catch(() => ({ changes: 0 }));
  const delAssets = await db.run(`DELETE FROM mb_visual_assets`).catch(() => ({ changes: 0 }));
  await db.run(`DELETE FROM thumbnail_history WHERE script_id IS NOT NULL`).catch(() => undefined);
  await db.run(`DELETE FROM mb_render_manifest`).catch(() => undefined);
  const delScripts = await db.run(`DELETE FROM mb_scripts`).catch(() => ({ changes: 0 }));
  const delStories = await db.run(`DELETE FROM mb_stories`).catch(() => ({ changes: 0 }));

  const deletedStories = Number((delStories as { changes?: number } | undefined)?.changes || 0);
  const deletedScripts = Number((delScripts as { changes?: number } | undefined)?.changes || 0);
  const deletedAssets = Number((delAssets as { changes?: number } | undefined)?.changes || 0);
  const deletedFluxRecords = Number((delFlux as { changes?: number } | undefined)?.changes || 0);

  // 5. Persist markers so stories and builtin images are never re-seeded on restart
  const stamp = JSON.stringify({
    purgedAt: new Date().toISOString(),
    deletedStories,
    deletedScripts,
    deletedAssets,
    deletedFluxRecords,
    deletedFiles,
  });
  await db
    .run(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      markerKey,
      stamp
    )
    .catch(() => undefined);
  await db
    .run(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ('reset_stories_2_aligned_no_images_v1', ?::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      JSON.stringify({ supersededBy: markerKey, at: new Date().toISOString() })
    )
    .catch(() => undefined);

  console.log(
    `[purge-v2] Permanently removed stories=${deletedStories}, scripts=${deletedScripts}, visualAssets=${deletedAssets}, fluxRecords=${deletedFluxRecords}, files=${deletedFiles}`
  );

  return {
    ran: true,
    deletedStories,
    deletedScripts,
    deletedAssets,
    deletedFluxRecords,
    deletedFiles,
  };
}

export async function seedTwoShortTestStoriesOnce(db: AppDb): Promise<{
  ran: boolean;
  seededStories: number;
  seededScripts: number;
  seededHooks: number;
}> {
  const markerKey = 'seed_2_short_test_stories_20261230_v1';
  const alreadyDone = await db
    .get<{ key: string }>(`SELECT key FROM app_settings WHERE key = ? LIMIT 1`, markerKey)
    .catch(() => null);
  if (alreadyDone) {
    return { ran: false, seededStories: 0, seededScripts: 0, seededHooks: 0 };
  }

  const seedJsonPath = path.resolve(process.cwd(), 'test_2_short_stories_under_2min.json');
  if (!fs.existsSync(seedJsonPath)) {
    return { ran: false, seededStories: 0, seededScripts: 0, seededHooks: 0 };
  }

  let parsedBatch: ReturnType<typeof parseDocumentaryImportInput>;
  try {
    const raw = fs.readFileSync(seedJsonPath, 'utf-8');
    parsedBatch = parseDocumentaryImportInput(raw);
  } catch (err) {
    console.warn('[seed-2-short] Failed to parse test_2_short_stories_under_2min.json:', err instanceof Error ? err.message : String(err));
    return { ran: false, seededStories: 0, seededScripts: 0, seededHooks: 0 };
  }

  if (parsedBatch.errorCount > 0 || parsedBatch.scripts.length === 0) {
    return { ran: false, seededStories: 0, seededScripts: 0, seededHooks: 0 };
  }

  const brandId = await ensureFinancialDocumentaryBrand(db);
  let seededStories = 0;
  let seededScripts = 0;
  let seededHooks = 0;

  await db.transaction(async (tx) => {
    const existingStories = await tx.all<{ id: number; title: string }>(`SELECT id, title FROM mb_stories`);
    const existingScripts = await tx.all<{ id: number; title: string }>(`SELECT id, title FROM mb_scripts`);
    const storyByNormTitle = new Map<string, number>();
    for (const r of existingStories) {
      storyByNormTitle.set(String(r.title || '').trim().toLowerCase().replace(/\s+/g, ' '), Number(r.id));
    }
    const scriptTitleSet = new Set(
      existingScripts.map((r) => String(r.title || '').trim().toLowerCase().replace(/\s+/g, ' '))
    );

    const existingHookRows = await tx.all<{ text: string }>(
      `SELECT text FROM phrases WHERE category LIKE 'fin_hook_%' OR category LIKE 'mb_hook_%'`
    );
    const seenHooks = new Set(existingHookRows.map((r) => String(r.text || '').trim().toLowerCase()));

    for (const item of parsedBatch.scripts) {
      const normTitle = String(item.blueprint.title || item.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const cleanScenes = item.blueprint.scenes.map((sc) => ({
        ...sc,
        imageAssetKey: '',
        imageAssetId: null,
        secondaryImageAssetKey: '',
        secondaryImageAssetId: null,
        ...(Array.isArray(sc.shots)
          ? {
              shots: sc.shots.map((sh) => ({
                ...sh,
                imageAssetKey: '',
                imageAssetId: null,
              })),
            }
          : {}),
      }));
      const estSec = estimateHindiSpeechDurationSec(cleanScenes);
      const autoBucket = roundDurationBucket(estSec);
      const titlesToStrip = [
        item.blueprint.title,
        item.blueprint.titleHinglish,
        item.blueprint.thumbnailConcept?.headlineHi,
        item.blueprint.thumbnailConcept?.headlineHinglish,
      ].filter((t): t is string => Boolean(t && t.trim()));
      const cleanedThumbPrompt = item.blueprint.thumbnailConcept?.imagePrompt
        ? sanitizeImagePromptNoText(item.blueprint.thumbnailConcept.imagePrompt, titlesToStrip)
        : undefined;
      const ensuredThumbPrompt = cleanedThumbPrompt
        ? /zero text|no text/i.test(cleanedThumbPrompt)
          ? cleanedThumbPrompt
          : `${cleanedThumbPrompt}. Strictly zero text, no words, no letters, no logos.`
        : undefined;
      const sanitizedThumbConcept = item.blueprint.thumbnailConcept
        ? {
            ...item.blueprint.thumbnailConcept,
            imageAssetKey: '',
            imageAssetId: null,
            colorScheme: sanitizeImagePromptNoText(
              item.blueprint.thumbnailConcept.colorScheme || 'Obsidian slate background, warm bullion gold accent',
              titlesToStrip
            ),
            imagePrompt: ensuredThumbPrompt,
          }
        : undefined;

      const blueprint: MBScriptBlueprint = {
        ...item.blueprint,
        durationSec: autoBucket,
        scenes: cleanScenes,
        thumbnailConcept: sanitizedThumbConcept,
      };

      let storyId = storyByNormTitle.get(normTitle) ?? null;
      if (!storyId) {
        const storyKey = `fin_test_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
        const insertedStory = await tx.get<{ id: number }>(
          `INSERT INTO mb_stories (
             story_key, epic, pillar, source_type, source_ref, title, summary,
             characters_json, default_hook_mood, default_theme, script_json, status
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?::jsonb, 'ready')
           RETURNING id`,
          storyKey,
          blueprint.epic,
          blueprint.pillar,
          blueprint.sourceType,
          blueprint.sourceRef,
          item.title,
          item.summary,
          JSON.stringify(blueprint.characters || ['wall_street']),
          blueprint.hookMood,
          blueprint.themeId,
          JSON.stringify(blueprint)
        );
        if (insertedStory) {
          storyId = Number(insertedStory.id);
          storyByNormTitle.set(normTitle, storyId);
          seededStories += 1;
        }
      }

      if (!scriptTitleSet.has(normTitle)) {
        const safeSelectedHookIdx =
          Array.isArray(blueprint.hooks) && blueprint.hooks.length > 0
            ? Math.max(0, Math.min(blueprint.hooks.length - 1, Math.round(blueprint.selectedHookIndex ?? 0)))
            : 0;
        await tx.run(
          `INSERT INTO mb_scripts (
             story_id, title, epic, pillar, hook_mood, selected_hook_index,
             duration_sec, theme_id, voice_provider, script_json, status
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, 'draft')`,
          storyId,
          blueprint.title,
          blueprint.epic,
          blueprint.pillar,
          blueprint.hookMood,
          safeSelectedHookIdx,
          blueprint.durationSec,
          blueprint.themeId,
          item.voiceProvider || 'edge_neural_madhur',
          JSON.stringify({ ...blueprint, selectedHookIndex: safeSelectedHookIdx })
        );
        scriptTitleSet.add(normTitle);
        seededScripts += 1;
      }

      if (brandId) {
        for (const h of blueprint.hooks || []) {
          const primaryText = String(h.spokenDevanagari || h.spokenLine || '').trim();
          if (!primaryText || seenHooks.has(primaryText.toLowerCase())) continue;
          seenHooks.add(primaryText.toLowerCase());
          const sentiment =
            h.mood === 'strange'
              ? 'cautious'
              : h.mood === 'question' || h.mood === 'twist'
                ? 'neutral'
                : 'positive';
          await tx.run(
            `INSERT INTO phrases (
               phrase_key, language, category, sentiment, text, tags, cooldown_days, is_active, brand_group_id
             ) VALUES (?, 'hi', ?, ?, ?, ?::jsonb, 14, TRUE, ?)`,
            `fin_hook_seed_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`,
            `fin_hook_${h.mood}`,
            sentiment,
            primaryText,
            JSON.stringify([blueprint.epic, h.mood, 'financial_documentary', 'test_seed', (h.spokenHinglish || '').trim()]),
            brandId
          );
          seededHooks += 1;
        }
      }
    }

    await tx.run(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      markerKey,
      JSON.stringify({ seededAt: new Date().toISOString(), seededStories, seededScripts, seededHooks })
    );
  });

  console.log(
    `[seed-2-short] Seeded stories=${seededStories}, scripts=${seededScripts}, hooks=${seededHooks}`
  );
  return { ran: true, seededStories, seededScripts, seededHooks };
}

// Legacy migration exports kept as safe no-ops for src/server/db/database.ts compatibility
export async function migrateMbRahasyaToHindi(_db: AppDb): Promise<void> {}
export async function migrateMbRahasyaVisualUpgradeV2(_db: AppDb): Promise<void> {}
export async function migrateMbRahasyaSeoV3(_db: AppDb): Promise<void> {}
export async function migrateMbRahasyaSceneLinkageV4(_db: AppDb): Promise<void> {}
export async function migrateMbRahasyaSemanticLinkageV5(_db: AppDb): Promise<void> {}
export async function migrateMbRahasyaAccuracyV6(_db: AppDb): Promise<void> {}
export async function migrateMbRahasyaAutoQaV7(_db: AppDb): Promise<void> {}
