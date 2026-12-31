import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { resolveConfinedPath } from '../core/security';

export type AudioLibraryKind = 'bgm' | 'sfx';

export interface AudioLibraryItem {
  id: string;
  kind: AudioLibraryKind;
  filename: string;
  title: string;
  category: string;
  variant: string | null;
  format: string;
  sizeBytes: number;
  durationSec: number | null;
  verified: boolean;
  licenseType: string;
  streamUrl: string;
  modifiedAt: string;
}

export interface AudioGenerationState {
  running: boolean;
  target: 'bgm' | 'sfx' | 'all' | null;
  startedAt: string | null;
  finishedAt: string | null;
  lastError: string | null;
  lastProgress: string | null;
  completedCount: number;
}

interface BgmManifest {
  generatedAt?: string;
  licenseType?: string;
  tracks?: Array<{
    filename: string;
    durationSec?: number;
    licenseType?: string;
    verified?: boolean;
  }>;
}

interface SfxManifest {
  generatedAt?: string;
  licenseType?: string;
  files?: Array<{
    filename: string;
    kind?: string;
    variant?: string;
    durationSec?: number;
    verified?: boolean;
  }>;
}

const AUDIO_EXT_RE = /\.(mp3|wav|ogg|m4a|flac)$/i;
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+\.(mp3|wav|ogg|m4a|flac)$/i;

const BGM_SCRIPT_PATH = path.resolve(process.cwd(), 'scripts', 'generate_copyright_free_bgm.ts');
const SFX_SCRIPT_PATH = path.resolve(process.cwd(), 'scripts', 'generate_copyright_free_sfx.ts');

let activeProcess: ChildProcess | null = null;
const generationState: AudioGenerationState = {
  running: false,
  target: null,
  startedAt: null,
  finishedAt: null,
  lastError: null,
  lastProgress: null,
  completedCount: 0,
};

function humanizeFilename(filename: string, kind: AudioLibraryKind): { title: string; category: string } {
  const stem = filename.replace(AUDIO_EXT_RE, '');
  if (kind === 'bgm') {
    const cleaned = stem.replace(/^bgm_\d+_/i, '').replace(/[_-]+/g, ' ').trim();
    const title = cleaned
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
    let category = 'Documentary';
    if (/(crisis|crash|tension|bank|vault)/i.test(stem)) category = 'Crisis & Tension';
    else if (/(investigation|fraud|dossier|noir|regulator|courtroom|verdict)/i.test(stem)) category = 'Investigation & Noir';
    else if (/(india|dalal|mumbai|bazaar)/i.test(stem)) category = 'Indian Markets';
    else if (/(archive|heritage|piano|tax|ledger)/i.test(stem)) category = 'Archive & Editorial';
    else if (/(outro|cta|resolution|epilogue|cello)/i.test(stem)) category = 'Outro & Reflection';
    else if (/(empires|corporate|boardroom|geopolitics|trade|manufacturing|retail|startup|tech|commodity|real_estate|credit|macro)/i.test(stem)) {
      category = 'Business & Macro';
    }
    return { title: title || stem, category };
  }

  const parts = stem.replace(/^sfx_/i, '').split('_').filter(Boolean);
  const numIdx = parts.findIndex((p) => /^\d+$/.test(p));
  const kindTokens = numIdx > 0 ? parts.slice(0, numIdx) : parts.slice(0, 2);
  const variantTokens = numIdx >= 0 ? parts.slice(numIdx + 1) : [];
  const categoryLabel = kindTokens.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const variantLabel = variantTokens.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  return {
    title: variantLabel ? `${categoryLabel} · ${variantLabel}` : categoryLabel || stem,
    category: kindTokens.join('_') || 'sfx',
  };
}

function readJsonSafe<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

export function resolveAudioLibraryFile(kind: AudioLibraryKind, filename: string): string | null {
  if (kind !== 'bgm' && kind !== 'sfx') return null;
  if (!filename || path.basename(filename) !== filename || !SAFE_FILENAME_RE.test(filename)) {
    return null;
  }
  const baseDir = kind === 'bgm' ? config.audioBgmDir : config.audioSfxDir;
  return resolveConfinedPath(baseDir, path.join(baseDir, filename));
}

export function listAudioLibrary() {
  const bgmDir = config.audioBgmDir;
  const sfxDir = config.audioSfxDir;
  const bgmManifest = readJsonSafe<BgmManifest>(path.join(bgmDir, 'manifest.json'));
  const sfxManifest = readJsonSafe<SfxManifest>(path.join(sfxDir, 'manifest.json'));

  const bgmMetaMap = new Map(
    (bgmManifest?.tracks || []).map((t) => [t.filename, t])
  );
  const sfxMetaMap = new Map(
    (sfxManifest?.files || []).map((f) => [f.filename, f])
  );

  const bgm: AudioLibraryItem[] = [];
  if (fs.existsSync(bgmDir)) {
    const files = fs.readdirSync(bgmDir).filter((f) => AUDIO_EXT_RE.test(f)).sort();
    for (const filename of files) {
      const fullPath = resolveConfinedPath(bgmDir, path.join(bgmDir, filename));
      if (!fullPath) continue;
      let stat: fs.Stats;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;
      const meta = bgmMetaMap.get(filename);
      const { title, category } = humanizeFilename(filename, 'bgm');
      bgm.push({
        id: `bgm:${filename}`,
        kind: 'bgm',
        filename,
        title,
        category,
        variant: null,
        format: path.extname(filename).replace('.', '').toUpperCase(),
        sizeBytes: stat.size,
        durationSec: typeof meta?.durationSec === 'number' ? meta.durationSec : null,
        verified: Boolean(meta?.verified),
        licenseType: meta?.licenseType || bgmManifest?.licenseType || 'Custom / local audio track',
        streamUrl: `/voice/audio-library/bgm/${encodeURIComponent(filename)}`,
        modifiedAt: stat.mtime.toISOString(),
      });
    }
  }

  const sfx: AudioLibraryItem[] = [];
  if (fs.existsSync(sfxDir)) {
    const files = fs.readdirSync(sfxDir).filter((f) => AUDIO_EXT_RE.test(f)).sort();
    for (const filename of files) {
      const fullPath = resolveConfinedPath(sfxDir, path.join(sfxDir, filename));
      if (!fullPath) continue;
      let stat: fs.Stats;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;
      const meta = sfxMetaMap.get(filename);
      const { title, category } = humanizeFilename(filename, 'sfx');
      sfx.push({
        id: `sfx:${filename}`,
        kind: 'sfx',
        filename,
        title,
        category: meta?.kind || category,
        variant: meta?.variant || null,
        format: path.extname(filename).replace('.', '').toUpperCase(),
        sizeBytes: stat.size,
        durationSec: typeof meta?.durationSec === 'number' ? meta.durationSec : null,
        verified: Boolean(meta?.verified),
        licenseType: sfxManifest?.licenseType || 'Custom / local SFX cue',
        streamUrl: `/voice/audio-library/sfx/${encodeURIComponent(filename)}`,
        modifiedAt: stat.mtime.toISOString(),
      });
    }
  }

  const sfxKinds = Array.from(new Set(sfx.map((item) => item.category))).sort();
  const totalBytes = [...bgm, ...sfx].reduce((acc, item) => acc + item.sizeBytes, 0);

  return {
    bgm,
    sfx,
    sfxKinds,
    summary: {
      bgmCount: bgm.length,
      sfxCount: sfx.length,
      sfxKindsCount: sfxKinds.length,
      bgmVerifiedCount: bgm.filter((t) => t.verified).length,
      sfxVerifiedCount: sfx.filter((s) => s.verified).length,
      totalBytes,
      bgmGeneratedAt: bgmManifest?.generatedAt || null,
      sfxGeneratedAt: sfxManifest?.generatedAt || null,
      scriptsAvailable: {
        bgm: fs.existsSync(BGM_SCRIPT_PATH),
        sfx: fs.existsSync(SFX_SCRIPT_PATH),
      },
    },
    generation: { ...generationState },
  };
}

function runScript(scriptPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const localTsx = path.resolve(process.cwd(), 'node_modules', '.bin', 'tsx');
    const cmd = fs.existsSync(localTsx) ? localTsx : 'npx';
    const args = fs.existsSync(localTsx) ? [scriptPath] : ['tsx', scriptPath];
    const child = spawn(cmd, args, {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });
    activeProcess = child;

    let stderrBuf = '';
    const onLine = (chunk: Buffer) => {
      const text = chunk.toString('utf-8');
      for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;
        generationState.lastProgress = line;
        if (line.startsWith('Generated ')) {
          generationState.completedCount += 1;
        }
      }
    };

    child.stdout?.on('data', onLine);
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf-8');
      if (stderrBuf.length > 1500) stderrBuf = stderrBuf.slice(-1500);
    });

    child.on('error', (err) => {
      if (activeProcess === child) activeProcess = null;
      reject(err);
    });

    child.on('close', (code) => {
      if (activeProcess === child) activeProcess = null;
      if (code === 0) resolve();
      else reject(new Error(stderrBuf.trim() || `Audio generator exited with code ${code}`));
    });
  });
}

export function startAudioLibraryGeneration(target: 'bgm' | 'sfx' | 'all'): { started: boolean; generation: AudioGenerationState } {
  if (generationState.running && activeProcess) {
    return { started: false, generation: { ...generationState } };
  }

  const queue: string[] = [];
  if ((target === 'sfx' || target === 'all') && fs.existsSync(SFX_SCRIPT_PATH)) {
    queue.push(SFX_SCRIPT_PATH);
  }
  if ((target === 'bgm' || target === 'all') && fs.existsSync(BGM_SCRIPT_PATH)) {
    queue.push(BGM_SCRIPT_PATH);
  }
  if (queue.length === 0) {
    throw new Error('Requested audio generation script was not found.');
  }

  generationState.running = true;
  generationState.target = target;
  generationState.startedAt = new Date().toISOString();
  generationState.finishedAt = null;
  generationState.lastError = null;
  generationState.lastProgress = 'Starting audio synthesis...';
  generationState.completedCount = 0;

  void (async () => {
    try {
      for (const script of queue) {
        await runScript(script);
      }
      generationState.lastProgress = 'Finished generating copyright-free audio library.';
    } catch (err) {
      generationState.lastError = err instanceof Error ? err.message : 'Audio generation failed.';
    } finally {
      generationState.running = false;
      generationState.finishedAt = new Date().toISOString();
    }
  })();

  return { started: true, generation: { ...generationState } };
}
