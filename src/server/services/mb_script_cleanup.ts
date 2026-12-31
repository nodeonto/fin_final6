import fs from 'fs';
import path from 'path';
import type { AppDb } from '../db/app_db';
import { config } from '../config';

export interface ScriptDeleteCleanupResult {
  deletedAssets: number;
  deletedFiles: number;
  deletedFluxFiles: number;
  deletedRenderFiles: number;
}

export interface StoryDeleteCleanupResult extends ScriptDeleteCleanupResult {
  deletedStories: number;
  deletedScripts: number;
}

function collectReferencedAssetsFromBlueprint(rawScriptJson: unknown): {
  assetIds: number[];
  assetKeys: string[];
} {
  let bp: Record<string, unknown> | null = null;
  try {
    bp =
      rawScriptJson && typeof rawScriptJson === 'object'
        ? (rawScriptJson as Record<string, unknown>)
        : JSON.parse(String(rawScriptJson || '{}'));
  } catch {
    bp = null;
  }
  if (!bp || typeof bp !== 'object') return { assetIds: [], assetKeys: [] };

  const idSet = new Set<number>();
  const keySet = new Set<string>();
  const recordRef = (idVal: unknown, keyVal: unknown) => {
    const idNum = Number(idVal);
    if (Number.isInteger(idNum) && idNum > 0) idSet.add(idNum);
    const keyStr = typeof keyVal === 'string' ? keyVal.trim() : '';
    if (keyStr) keySet.add(keyStr);
  };

  if (bp.thumbnailConcept && typeof bp.thumbnailConcept === 'object') {
    const tc = bp.thumbnailConcept as Record<string, unknown>;
    recordRef(tc.imageAssetId, tc.imageAssetKey);
  }
  if (Array.isArray(bp.scenes)) {
    for (const rawSc of bp.scenes) {
      if (!rawSc || typeof rawSc !== 'object') continue;
      const sc = rawSc as Record<string, unknown>;
      recordRef(sc.imageAssetId, sc.imageAssetKey);
      recordRef(sc.secondaryImageAssetId, sc.secondaryImageAssetKey);
      if (Array.isArray(sc.shots)) {
        for (const rawSh of sc.shots) {
          if (!rawSh || typeof rawSh !== 'object') continue;
          const sh = rawSh as Record<string, unknown>;
          recordRef(sh.imageAssetId, sh.imageAssetKey);
        }
      }
    }
  }
  return { assetIds: Array.from(idSet), assetKeys: Array.from(keySet) };
}

async function unlinkAssetRowsAndFlux(
  db: AppDb,
  assetRows: Array<{ id: number; file_path?: string | null }>,
  extraDirPaths: string[] = []
): Promise<{ deletedFiles: number; deletedFluxFiles: number; deletedInodes: Set<number> }> {
  let deletedFiles = 0;
  let deletedFluxFiles = 0;
  const deletedInodes = new Set<number>();
  const deletedPaths = new Set<string>();
  const storageRoot = path.resolve(config.storageDir);
  const baseMbDir = path.resolve(config.mbAssetsDir);

  for (const a of assetRows) {
    const fp = a.file_path ? String(a.file_path).trim() : '';
    if (!fp) continue;
    const abs = path.isAbsolute(fp) ? path.resolve(fp) : path.resolve(process.cwd(), fp);
    deletedPaths.add(fp);
    deletedPaths.add(abs);
    if (abs.startsWith(storageRoot + path.sep) && fs.existsSync(abs)) {
      try {
        const st = fs.statSync(abs);
        if (st.isFile()) {
          deletedInodes.add(st.ino);
          fs.unlinkSync(abs);
          deletedFiles += 1;
        }
      } catch {
        // non-fatal
      }
    }
  }

  for (const dirPath of extraDirPaths) {
    const absDir = path.resolve(dirPath);
    if (absDir.startsWith(baseMbDir + path.sep) && fs.existsSync(absDir)) {
      try {
        const entries = fs.readdirSync(absDir);
        for (const name of entries) {
          const entryPath = path.join(absDir, name);
          deletedPaths.add(entryPath);
          deletedPaths.add(path.relative(process.cwd(), entryPath).replace(/\\/g, '/'));
          try {
            const st = fs.statSync(entryPath);
            if (st.isFile()) {
              deletedInodes.add(st.ino);
              fs.unlinkSync(entryPath);
              deletedFiles += 1;
            }
          } catch {
            // ignore
          }
        }
        fs.rmdirSync(absDir);
      } catch {
        // non-fatal
      }
    }
  }

  const fluxDir = path.resolve(config.storageDir, 'flux_generated');
  if (deletedInodes.size > 0 && fs.existsSync(fluxDir)) {
    try {
      const fluxEntries = fs.readdirSync(fluxDir, { withFileTypes: true });
      for (const entry of fluxEntries) {
        if (!entry.isFile()) continue;
        const full = path.join(fluxDir, entry.name);
        try {
          const st = fs.statSync(full);
          if (deletedInodes.has(st.ino) && st.nlink === 1) {
            fs.unlinkSync(full);
            deletedFluxFiles += 1;
            deletedPaths.add(full);
            deletedPaths.add(path.relative(process.cwd(), full).replace(/\\/g, '/'));
          }
        } catch {
          // ignore
        }
      }
    } catch {
      // non-fatal
    }
  }

  if (deletedPaths.size > 0) {
    const fluxRows = await db
      .all<{ id: number; file_path: string | null }>(`SELECT id, file_path FROM flux_generated_images`)
      .catch(() => []);
    for (const fr of fluxRows) {
      if (!fr.file_path) continue;
      const absFr = path.isAbsolute(fr.file_path) ? path.resolve(fr.file_path) : path.resolve(process.cwd(), fr.file_path);
      if (deletedPaths.has(fr.file_path) || deletedPaths.has(absFr)) {
        await db.run(`DELETE FROM flux_generated_images WHERE id = ?`, fr.id).catch(() => undefined);
      }
    }
  }

  return { deletedFiles, deletedFluxFiles, deletedInodes };
}

/**
 * Safely deletes a script and cascades cleanup of its DB asset records,
 * story asset directory, unreferenced flux_generated originals (only when nlink === 1),
 * image generation jobs, thumbnail history, and custom voiceover audio.
 */
export async function deleteScriptWithAssets(
  db: AppDb,
  scriptId: number
): Promise<ScriptDeleteCleanupResult> {
  const result: ScriptDeleteCleanupResult = {
    deletedAssets: 0,
    deletedFiles: 0,
    deletedFluxFiles: 0,
    deletedRenderFiles: 0,
  };

  if (!Number.isInteger(scriptId) || scriptId <= 0) return result;

  // 1. Collect script row (custom voiceover + script_json references)
  const scriptRow = await db
    .get<{ custom_voice_path?: string | null; script_json?: unknown; story_id?: number | null }>(
      `SELECT custom_voice_path, script_json, story_id FROM mb_scripts WHERE id = ? LIMIT 1`,
      scriptId
    )
    .catch(() => null);

  try {
    const voicePath = scriptRow?.custom_voice_path ? String(scriptRow.custom_voice_path) : '';
    if (voicePath && fs.existsSync(voicePath)) {
      const baseStorage = path.resolve(config.storageDir);
      const absVoice = path.resolve(voicePath);
      if (absVoice.startsWith(baseStorage + path.sep)) {
        fs.unlinkSync(absVoice);
        result.deletedFiles += 1;
      }
    }
  } catch {
    // non-fatal
  }

  // Remove script-specific cover files inside storage/generated (e.g. script_34_*.jpg)
  try {
    const baseGenDir = path.resolve(config.generatedDir);
    if (fs.existsSync(baseGenDir)) {
      for (const entry of fs.readdirSync(baseGenDir, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.startsWith(`script_${scriptId}_`)) {
          fs.unlinkSync(path.join(baseGenDir, entry.name));
          result.deletedFiles += 1;
        }
      }
    }
  } catch {
    // non-fatal
  }

  // 2. Collect all mb_visual_assets owned by this script (or matched in story_<scriptId> / prefix)
  const assetRows = await db
    .all<{ id: number; file_path?: string | null }>(
      `SELECT id, file_path FROM mb_visual_assets
       WHERE script_id = ?
          OR asset_key LIKE ?
          OR file_path LIKE ?`,
      scriptId,
      `mb_img_${scriptId}_%`,
      `%story_${scriptId}/%`
    )
    .catch(() => []);

  const storyDir = path.resolve(config.mbAssetsDir, `story_${scriptId}`);
  const unlinkStats = await unlinkAssetRowsAndFlux(db, assetRows, [storyDir]);
  result.deletedFiles += unlinkStats.deletedFiles;
  result.deletedFluxFiles += unlinkStats.deletedFluxFiles;

  // 3. Delete DB records for image gen jobs, thumbnail history, visual assets, and script
  await db.run(`DELETE FROM mb_image_gen_jobs WHERE script_id = ?`, scriptId).catch(() => undefined);
  await db.run(`DELETE FROM thumbnail_history WHERE script_id = ?`, scriptId).catch(() => undefined);
  if (assetRows.length > 0) {
    const ph = assetRows.map(() => '?').join(', ');
    const delAssets = await db
      .run(`DELETE FROM mb_visual_assets WHERE id IN (${ph})`, ...assetRows.map((a) => a.id))
      .catch(() => ({ changes: 0 }));
    result.deletedAssets = Number(delAssets.changes || 0);
  }
  await db.run(`DELETE FROM mb_scripts WHERE id = ?`, scriptId);

  return result;
}

/**
 * Permanently deletes a Vault story, all linked Studio scripts/drafts,
 * all related images (story-scoped, script-scoped, and unshared referenced assets),
 * flux_generated originals, image gen jobs, thumbnail history, and render manifest entries.
 */
export async function deleteStoryWithRelatedAssets(
  db: AppDb,
  storyId: number
): Promise<StoryDeleteCleanupResult> {
  const result: StoryDeleteCleanupResult = {
    deletedStories: 0,
    deletedScripts: 0,
    deletedAssets: 0,
    deletedFiles: 0,
    deletedFluxFiles: 0,
    deletedRenderFiles: 0,
  };
  if (!Number.isInteger(storyId) || storyId <= 0) return result;

  const storyRow = await db
    .get<{ id: number; story_key: string; script_json: unknown }>(
      `SELECT id, story_key, script_json FROM mb_stories WHERE id = ? LIMIT 1`,
      storyId
    )
    .catch(() => null);
  if (!storyRow) return result;

  const linkedScripts = await db
    .all<{ id: number; script_json: unknown }>(
      `SELECT id, script_json FROM mb_scripts WHERE story_id = ?`,
      storyId
    )
    .catch(() => []);

  // Collect asset IDs/keys referenced directly in this story or its linked scripts
  const refIds = new Set<number>();
  const refKeys = new Set<string>();
  const mergeRefs = (raw: unknown) => {
    const refs = collectReferencedAssetsFromBlueprint(raw);
    for (const id of refs.assetIds) refIds.add(id);
    for (const k of refs.assetKeys) refKeys.add(k);
  };
  mergeRefs(storyRow.script_json);
  for (const ls of linkedScripts) mergeRefs(ls.script_json);

  // Delete all linked scripts and their owned assets first
  for (const ls of linkedScripts) {
    const scRes = await deleteScriptWithAssets(db, Number(ls.id));
    result.deletedScripts += 1;
    result.deletedAssets += scRes.deletedAssets;
    result.deletedFiles += scRes.deletedFiles;
    result.deletedFluxFiles += scRes.deletedFluxFiles;
    result.deletedRenderFiles += scRes.deletedRenderFiles;
  }

  // Find remaining other stories/scripts so we never delete an uploaded image still shared elsewhere
  const [otherStories, otherScripts] = await Promise.all([
    db.all<{ script_json: unknown }>(`SELECT script_json FROM mb_stories WHERE id != ?`, storyId).catch(() => []),
    db.all<{ script_json: unknown }>(`SELECT script_json FROM mb_scripts`).catch(() => []),
  ]);
  const sharedIds = new Set<number>();
  const sharedKeys = new Set<string>();
  for (const os of [...otherStories, ...otherScripts]) {
    const refs = collectReferencedAssetsFromBlueprint(os.script_json);
    for (const id of refs.assetIds) sharedIds.add(id);
    for (const k of refs.assetKeys) sharedKeys.add(k);
  }

  const exclusiveIds = Array.from(refIds).filter((id) => !sharedIds.has(id));
  const exclusiveKeys = Array.from(refKeys).filter((k) => !sharedKeys.has(k));

  const extraAssetRowsMap = new Map<number, { id: number; file_path?: string | null }>();
  const byStory = await db
    .all<{ id: number; file_path?: string | null }>(
      `SELECT id, file_path FROM mb_visual_assets WHERE story_id = ? OR file_path LIKE ?`,
      storyId,
      `%story_${storyId}/%`
    )
    .catch(() => []);
  for (const r of byStory) extraAssetRowsMap.set(Number(r.id), r);

  if (exclusiveIds.length > 0) {
    const ph = exclusiveIds.map(() => '?').join(', ');
    const rows = await db
      .all<{ id: number; file_path?: string | null }>(
        `SELECT id, file_path FROM mb_visual_assets WHERE id IN (${ph})`,
        ...exclusiveIds
      )
      .catch(() => []);
    for (const r of rows) extraAssetRowsMap.set(Number(r.id), r);
  }
  if (exclusiveKeys.length > 0) {
    const ph = exclusiveKeys.map(() => '?').join(', ');
    const rows = await db
      .all<{ id: number; file_path?: string | null }>(
        `SELECT id, file_path FROM mb_visual_assets WHERE asset_key IN (${ph})`,
        ...exclusiveKeys
      )
      .catch(() => []);
    for (const r of rows) extraAssetRowsMap.set(Number(r.id), r);
  }

  const extraAssets = Array.from(extraAssetRowsMap.values());
  const storyDir = path.resolve(config.mbAssetsDir, `story_${storyId}`);
  const unlinkStats = await unlinkAssetRowsAndFlux(db, extraAssets, [storyDir]);
  result.deletedFiles += unlinkStats.deletedFiles;
  result.deletedFluxFiles += unlinkStats.deletedFluxFiles;

  if (extraAssets.length > 0) {
    const ph = extraAssets.map(() => '?').join(', ');
    const delExtra = await db
      .run(`DELETE FROM mb_visual_assets WHERE id IN (${ph})`, ...extraAssets.map((a) => a.id))
      .catch(() => ({ changes: 0 }));
    result.deletedAssets += Number(delExtra.changes || 0);
  }

  await db
    .run(`DELETE FROM mb_render_manifest WHERE story_id = ? OR story_id = ?`, String(storyId), storyRow.story_key)
    .catch(() => undefined);
  const delStory = await db.run(`DELETE FROM mb_stories WHERE id = ?`, storyId).catch(() => ({ changes: 0 }));
  result.deletedStories = Number(delStory.changes || 1);

  return result;
}

export async function bulkDeleteStoriesWithRelatedAssets(
  db: AppDb,
  storyIds: number[]
): Promise<StoryDeleteCleanupResult> {
  const uniqueIds = Array.from(new Set(storyIds.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0)));
  const agg: StoryDeleteCleanupResult = {
    deletedStories: 0,
    deletedScripts: 0,
    deletedAssets: 0,
    deletedFiles: 0,
    deletedFluxFiles: 0,
    deletedRenderFiles: 0,
  };
  for (const id of uniqueIds) {
    const r = await deleteStoryWithRelatedAssets(db, id);
    agg.deletedStories += r.deletedStories;
    agg.deletedScripts += r.deletedScripts;
    agg.deletedAssets += r.deletedAssets;
    agg.deletedFiles += r.deletedFiles;
    agg.deletedFluxFiles += r.deletedFluxFiles;
    agg.deletedRenderFiles += r.deletedRenderFiles;
  }
  return agg;
}

export async function bulkDeleteScriptsWithRelatedAssets(
  db: AppDb,
  scriptIds: number[],
  options?: { deleteLinkedStories?: boolean }
): Promise<StoryDeleteCleanupResult> {
  const uniqueIds = Array.from(new Set(scriptIds.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0)));
  const agg: StoryDeleteCleanupResult = {
    deletedStories: 0,
    deletedScripts: 0,
    deletedAssets: 0,
    deletedFiles: 0,
    deletedFluxFiles: 0,
    deletedRenderFiles: 0,
  };
  const linkedStoryIds = new Set<number>();
  if (options?.deleteLinkedStories && uniqueIds.length > 0) {
    const ph = uniqueIds.map(() => '?').join(', ');
    const rows = await db
      .all<{ story_id: number | null }>(`SELECT story_id FROM mb_scripts WHERE id IN (${ph}) AND story_id IS NOT NULL`, ...uniqueIds)
      .catch(() => []);
    for (const r of rows) {
      if (r.story_id && Number(r.story_id) > 0) linkedStoryIds.add(Number(r.story_id));
    }
  }

  for (const sid of uniqueIds) {
    const res = await deleteScriptWithAssets(db, sid);
    agg.deletedScripts += 1;
    agg.deletedAssets += res.deletedAssets;
    agg.deletedFiles += res.deletedFiles;
    agg.deletedFluxFiles += res.deletedFluxFiles;
    agg.deletedRenderFiles += res.deletedRenderFiles;
  }

  if (options?.deleteLinkedStories && linkedStoryIds.size > 0) {
    const stRes = await bulkDeleteStoriesWithRelatedAssets(db, Array.from(linkedStoryIds));
    agg.deletedStories += stRes.deletedStories;
    agg.deletedScripts += stRes.deletedScripts;
    agg.deletedAssets += stRes.deletedAssets;
    agg.deletedFiles += stRes.deletedFiles;
    agg.deletedFluxFiles += stRes.deletedFluxFiles;
    agg.deletedRenderFiles += stRes.deletedRenderFiles;
  }

  return agg;
}

const DEFAULT_KEEP_RENDERS_PER_SCRIPT = (() => {
  const n = Number(process.env.MAX_RENDERS_PER_SCRIPT);
  if (Number.isInteger(n) && n >= 1 && n <= 20) return n;
  return 3;
})();

/**
 * Keeps only the latest N completed rendered MP4 + cover files per script on local disk,
 * preventing unbounded growth across hundreds/thousands of rendered videos.
 */
export async function pruneSupersededRendersForScript(
  db: AppDb,
  scriptId: number | null | undefined,
  keepLatest = DEFAULT_KEEP_RENDERS_PER_SCRIPT
): Promise<{ prunedJobs: number; freedBytes: number }> {
  if (!scriptId || scriptId <= 0 || keepLatest < 1) {
    return { prunedJobs: 0, freedBytes: 0 };
  }

  const scriptIdStr = String(scriptId);
  // Filter directly by scriptId inside JSONB so old scripts never fall past a global LIMIT window at 100+ stories
  const rows = await db
    .all<{ job_id: string; validation_report?: unknown; output_path?: string | null }>(
      `SELECT job_id, validation_report, output_path
       FROM render_jobs
       WHERE job_type = 'mb_rahasya_video'
         AND status = 'COMPLETED'
         AND (
           validation_report->>'scriptId' = ?
           OR input_manifest->>'scriptId' = ?
           OR job_id IN (
             SELECT COALESCE(metadata->>'jobId', '')
             FROM media_assets
             WHERE asset_type = 'video_mp4' AND metadata->>'scriptId' = ?
           )
         )
       ORDER BY id DESC
       LIMIT 250`,
      scriptIdStr,
      scriptIdStr,
      scriptIdStr
    )
    .catch(() => []);

  const mediaRows = await db
    .all<{ metadata?: unknown }>(
      `SELECT metadata FROM media_assets WHERE asset_type = 'video_mp4' AND metadata->>'scriptId' = ? ORDER BY id DESC LIMIT 250`,
      scriptIdStr
    )
    .catch(() => []);
  const jobToScript = new Map<string, number>();
  for (const mr of mediaRows) {
    try {
      const m = mr.metadata ? (typeof mr.metadata === 'string' ? JSON.parse(mr.metadata) : mr.metadata) : {};
      if (m?.jobId && Number(m?.scriptId) > 0) {
        jobToScript.set(String(m.jobId), Number(m.scriptId));
      }
    } catch {
      // ignore
    }
  }

  const matching: Array<{
    jobId: string;
    coverFileName?: string | null;
    srtFileName?: string | null;
    contactSheetFileName?: string | null;
    outputPath?: string | null;
  }> = [];
  for (const r of rows) {
    try {
      const repObj = r.validation_report
        ? (typeof r.validation_report === 'string' ? JSON.parse(r.validation_report) : r.validation_report)
        : {};
      const rowScriptId = Number(repObj?.scriptId ?? jobToScript.get(r.job_id) ?? 0);
      if (rowScriptId === scriptId) {
        matching.push({
          jobId: r.job_id,
          coverFileName: repObj?.coverFileName ?? null,
          srtFileName: repObj?.srtFileName ?? null,
          contactSheetFileName: repObj?.contactSheetFileName ?? null,
          outputPath: r.output_path ?? null,
        });
      }
    } catch {
      // ignore malformed row
    }
  }

  if (matching.length <= keepLatest) {
    return { prunedJobs: 0, freedBytes: 0 };
  }

  const baseGenDir = path.resolve(config.generatedDir);
  let prunedJobs = 0;
  let freedBytes = 0;

  for (const old of matching.slice(keepLatest)) {
    const candidates = [
      path.join(baseGenDir, `${old.jobId}.mp4`),
      path.join(baseGenDir, old.coverFileName || `${old.jobId}_cover.jpg`),
      path.join(baseGenDir, old.srtFileName || `${old.jobId}.srt`),
      path.join(baseGenDir, old.contactSheetFileName || `${old.jobId}_contact.jpg`),
    ];
    let removedAny = false;
    for (const cand of candidates) {
      const abs = path.resolve(cand);
      if (!abs.startsWith(baseGenDir + path.sep)) continue;
      if (fs.existsSync(abs)) {
        try {
          const st = fs.statSync(abs);
          fs.unlinkSync(abs);
          freedBytes += st.size;
          removedAny = true;
        } catch {
          // non-fatal
        }
      }
    }
    if (removedAny) prunedJobs += 1;
  }

  return { prunedJobs, freedBytes };
}

function measureDirSizeBytes(dirPath: string): number {
  let total = 0;
  try {
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        total += measureDirSizeBytes(full);
      } else if (entry.isFile()) {
        try {
          total += fs.statSync(full).size;
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
  return total;
}

/**
 * Safely deletes stale orphaned render temp work directories (e.g. from crashes or restarts)
 * so rendering 100+ videos never accumulates gigabytes of leftover temporary clips/WAVs.
 */
export function pruneOrphanedTempWorkDirs(
  temporaryDir = config.temporaryDir,
  options?: { maxAgeMs?: number; activeJobIds?: ReadonlySet<string> }
): { removedDirs: number; freedBytes: number } {
  const baseTemp = path.resolve(temporaryDir);
  if (!fs.existsSync(baseTemp)) {
    return { removedDirs: 0, freedBytes: 0 };
  }
  const maxAgeMs = Math.max(0, options?.maxAgeMs ?? 2 * 3600_000);
  const now = Date.now();
  let removedDirs = 0;
  let freedBytes = 0;

  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(baseTemp, { withFileTypes: true });
  } catch {
    return { removedDirs: 0, freedBytes: 0 };
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (options?.activeJobIds?.has(entry.name)) continue;
    const full = path.resolve(baseTemp, entry.name);
    if (!full.startsWith(baseTemp + path.sep)) continue;
    try {
      const st = fs.statSync(full);
      if (now - st.mtimeMs < maxAgeMs) continue;
      const bytes = measureDirSizeBytes(full);
      fs.rmSync(full, { recursive: true, force: true });
      removedDirs += 1;
      freedBytes += bytes;
    } catch {
      // non-fatal
    }
  }

  return { removedDirs, freedBytes };
}
