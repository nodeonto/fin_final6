import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppDb } from '../src/server/db/app_db';
import {
  DEFAULT_FLUX_QUALITY_SETTINGS,
  FLUX_SSE_TIMEOUT_MS,
  FluxRequestCancelledError,
} from '../src/server/engines/flux_klein_client';
import {
  RenderCancelledError,
  cancelActiveRenderJob,
  cancelAllActiveRenderJobs,
  isRenderJobCancelled,
} from '../src/server/engines/mb_video_renderer';
import {
  cancelAllActiveImageGenJobs,
  cancelImageGenJob,
} from '../src/server/services/mb_image_batch_service';

function createFakeDb() {
  const renderJobs = new Map<
    string,
    { job_id: string; job_type: string; status: string; progress: number; error_message: string | null }
  >();
  const imageJobs = new Map<
    string,
    {
      job_id: string;
      script_id: number;
      story_id: number | null;
      title: string;
      status: string;
      total_images: number;
      completed_images: number;
      failed_images: number;
      skipped_images: number;
      current_scene: number | null;
      current_slot: string | null;
      folder_path: string;
      options_json: string;
      errors_json: string;
      created_at: string;
      started_at: string | null;
      completed_at: string | null;
      updated_at: string;
    }
  >();

  const db = {
    async exec() {
      // schema creation no-op
    },
    async get<T>(sql: string, ...params: unknown[]): Promise<T | undefined> {
      if (sql.includes('FROM render_jobs') && sql.includes('WHERE job_id = ?')) {
        const row = renderJobs.get(String(params[0]));
        return row as unknown as T;
      }
      if (sql.includes('FROM mb_image_gen_jobs') && sql.includes('WHERE job_id = ?')) {
        const row = imageJobs.get(String(params[0]));
        return row as unknown as T;
      }
      return undefined;
    },
    async all<T>(sql: string): Promise<T[]> {
      if (sql.includes('FROM render_jobs')) {
        return Array.from(renderJobs.values()).filter((r) =>
          ['PENDING', 'QUEUED', 'RUNNING', 'RETRYING'].includes(r.status)
        ) as unknown as T[];
      }
      if (sql.includes('FROM mb_image_gen_jobs')) {
        return Array.from(imageJobs.values()).filter((r) =>
          ['QUEUED', 'RUNNING'].includes(r.status)
        ) as unknown as T[];
      }
      return [];
    },
    async run(sql: string, ...params: unknown[]) {
      if (sql.startsWith('UPDATE render_jobs')) {
        const jobId = String(params[0]);
        const row = renderJobs.get(jobId);
        if (row && ['PENDING', 'QUEUED', 'RUNNING', 'RETRYING'].includes(row.status)) {
          row.status = 'CANCELLED';
          row.error_message = 'Render stopped by user.';
        }
      } else if (sql.startsWith('UPDATE mb_render_manifest')) {
        // manifest update no-op in unit test
      } else if (sql.startsWith('UPDATE mb_image_gen_jobs')) {
        const status = String(params[0]);
        const currentScene = params[5] as number | null;
        const currentSlot = params[6] as string | null;
        const jobId = String(params[11]);
        const guardStatus = String(params[12]);
        const row = imageJobs.get(jobId);
        if (row && (row.status !== 'CANCELLED' || guardStatus === 'CANCELLED')) {
          row.status = status;
          row.current_scene = currentScene;
          row.current_slot = currentSlot;
        }
      }
      return { changes: 1 };
    },
  };

  return {
    db: db as unknown as AppDb,
    renderJobs,
    imageJobs,
  };
}

test('Flux 14-step default and SSE timeout constants are aligned', () => {
  assert.equal(DEFAULT_FLUX_QUALITY_SETTINGS.defaultSteps, 14);
  assert.equal(FLUX_SSE_TIMEOUT_MS, 240_000);
  const err = new FluxRequestCancelledError();
  assert.equal(err.name, 'FluxRequestCancelledError');
  const renderErr = new RenderCancelledError();
  assert.equal(renderErr.name, 'RenderCancelledError');
});

test('cancelActiveRenderJob and cancelAllActiveRenderJobs transition active jobs to CANCELLED', async () => {
  const { db, renderJobs } = createFakeDb();
  renderJobs.set('job_r_1', {
    job_id: 'job_r_1',
    job_type: 'mb_rahasya_video',
    status: 'RUNNING',
    progress: 42,
    error_message: null,
  });
  renderJobs.set('job_r_2', {
    job_id: 'job_r_2',
    job_type: 'mb_rahasya_video',
    status: 'QUEUED',
    progress: 2,
    error_message: null,
  });
  renderJobs.set('job_r_done', {
    job_id: 'job_r_done',
    job_type: 'mb_rahasya_video',
    status: 'COMPLETED',
    progress: 100,
    error_message: null,
  });

  const missing = await cancelActiveRenderJob(db, 'job_missing');
  assert.equal(missing, null);

  const cancelledOne = await cancelActiveRenderJob(db, 'job_r_1');
  assert.ok(cancelledOne);
  assert.equal(cancelledOne.status, 'CANCELLED');
  assert.equal(await isRenderJobCancelled(db, 'job_r_1'), true);

  const doneAfter = await cancelActiveRenderJob(db, 'job_r_done');
  assert.equal(doneAfter?.status, 'COMPLETED');

  const bulkCount = await cancelAllActiveRenderJobs(db);
  assert.equal(bulkCount, 1);
  assert.equal(renderJobs.get('job_r_2')?.status, 'CANCELLED');
});

test('cancelImageGenJob and cancelAllActiveImageGenJobs stop RUNNING/QUEUED image batches immediately', async () => {
  const { db, imageJobs } = createFakeDb();
  imageJobs.set('img_job_1', {
    job_id: 'img_job_1',
    script_id: 10,
    story_id: 5,
    title: 'Test Episode',
    status: 'RUNNING',
    total_images: 16,
    completed_images: 4,
    failed_images: 0,
    skipped_images: 0,
    current_scene: 2,
    current_slot: 'B',
    folder_path: 'uploads/mb_assets/story_10',
    options_json: '{}',
    errors_json: '[]',
    created_at: new Date().toISOString(),
    started_at: new Date().toISOString(),
    completed_at: null,
    updated_at: new Date().toISOString(),
  });
  imageJobs.set('img_job_2', {
    job_id: 'img_job_2',
    script_id: 11,
    story_id: 6,
    title: 'Second Episode',
    status: 'QUEUED',
    total_images: 12,
    completed_images: 0,
    failed_images: 0,
    skipped_images: 0,
    current_scene: null,
    current_slot: null,
    folder_path: 'uploads/mb_assets/story_11',
    options_json: '{}',
    errors_json: '[]',
    created_at: new Date().toISOString(),
    started_at: null,
    completed_at: null,
    updated_at: new Date().toISOString(),
  });

  const stopped = await cancelImageGenJob(db, 'img_job_1');
  assert.ok(stopped);
  assert.equal(stopped.status, 'CANCELLED');
  assert.equal(stopped.currentScene, null);
  assert.equal(stopped.currentSlot, null);
  assert.equal(imageJobs.get('img_job_1')?.status, 'CANCELLED');

  const bulkCount = await cancelAllActiveImageGenJobs(db);
  assert.equal(bulkCount, 1);
  assert.equal(imageJobs.get('img_job_2')?.status, 'CANCELLED');
});
