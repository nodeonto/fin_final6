import React, { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch, buildMediaUrl, downloadAuthenticatedFile } from '../services/api';

interface AudioLibraryItem {
  id: string;
  kind: 'bgm' | 'sfx';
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

interface AudioGenerationState {
  running: boolean;
  target: 'bgm' | 'sfx' | 'all' | null;
  startedAt: string | null;
  finishedAt: string | null;
  lastError: string | null;
  lastProgress: string | null;
  completedCount: number;
}

interface AudioLibraryResponse {
  bgm: AudioLibraryItem[];
  sfx: AudioLibraryItem[];
  sfxKinds: string[];
  summary: {
    bgmCount: number;
    sfxCount: number;
    sfxKindsCount: number;
    bgmVerifiedCount: number;
    sfxVerifiedCount: number;
    totalBytes: number;
    bgmGeneratedAt: string | null;
    sfxGeneratedAt: string | null;
    scriptsAvailable: {
      bgm: boolean;
      sfx: boolean;
    };
  };
  generation: AudioGenerationState;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatDuration(sec: number | null, kind: 'bgm' | 'sfx'): string {
  if (sec == null || !Number.isFinite(sec)) return '—';
  if (kind === 'sfx') return `${sec.toFixed(2)}s`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function formatCategoryLabel(raw: string): string {
  return raw
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export const AudioLibraryPanel: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const queryClient = useQueryClient();

  const [sectionFilter, setSectionFilter] = useState<'all' | 'bgm' | 'sfx'>('all');
  const [sfxKindFilter, setSfxKindFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [activeTrack, setActiveTrack] = useState<AudioLibraryItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [startingTarget, setStartingTarget] = useState<'bgm' | 'sfx' | 'all' | null>(null);

  const playerRef = useRef<HTMLAudioElement | null>(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['audio-library'],
    queryFn: () => apiFetch<AudioLibraryResponse>('/voice/audio-library'),
    refetchInterval: (query) => (query.state.data?.generation?.running ? 2_500 : false),
  });

  const generation = data?.generation;
  const summary = data?.summary;
  const allBgm = data?.bgm || [];
  const allSfx = data?.sfx || [];
  const sfxKinds = data?.sfxKinds || [];

  const q = search.trim().toLowerCase();

  const filteredBgm = useMemo(() => {
    if (sectionFilter === 'sfx') return [];
    if (!q) return allBgm;
    return allBgm.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.filename.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [allBgm, sectionFilter, q]);

  const filteredSfx = useMemo(() => {
    if (sectionFilter === 'bgm') return [];
    return allSfx.filter((item) => {
      if (sfxKindFilter !== 'all' && item.category !== sfxKindFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.filename.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.variant || '').toLowerCase().includes(q)
      );
    });
  }, [allSfx, sectionFilter, sfxKindFilter, q]);

  const handleTogglePlay = (item: AudioLibraryItem) => {
    const audioEl = playerRef.current;
    if (!audioEl) {
      setActiveTrack(item);
      return;
    }
    if (activeTrack?.id === item.id) {
      if (audioEl.paused) {
        void audioEl.play().catch(() => undefined);
      } else {
        audioEl.pause();
      }
      return;
    }
    setActiveTrack(item);
    audioEl.src = buildMediaUrl(item.streamUrl);
    audioEl.currentTime = 0;
    void audioEl.play().catch(() => undefined);
  };

  const handleDownload = async (item: AudioLibraryItem) => {
    setActionError(null);
    try {
      await downloadAuthenticatedFile(`${item.streamUrl}?download=1`, item.filename);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleGenerate = async (target: 'bgm' | 'sfx' | 'all') => {
    if (!isAdmin || generation?.running || startingTarget) return;
    setActionError(null);
    setActionNotice(null);
    setStartingTarget(target);
    try {
      const res = await apiFetch<{ started: boolean; generation: AudioGenerationState }>(
        '/voice/audio-library/generate',
        {
          method: 'POST',
          body: JSON.stringify({ target }),
        }
      );
      setActionNotice(
        res.started
          ? `Generating copyright-free ${target === 'all' ? 'BGM & SFX' : target.toUpperCase()} library in the background. Tracks will appear automatically.`
          : 'Audio generation is already running.'
      );
      await queryClient.invalidateQueries({ queryKey: ['audio-library'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to start audio generation.');
    } finally {
      setStartingTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1915]">BGM &amp; SFX Audio Library</h1>
          <p className="mt-1 text-xs text-[#6E6557]">
            Preview, filter, download, and regenerate your studio&apos;s copyright-free background music tracks and sound effects.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6A45B]/45 bg-white px-3 py-1.5 text-xs font-medium text-[#1C1915] hover:bg-[#EFE9DC] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#9A7225] ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                disabled={Boolean(generation?.running) || Boolean(startingTarget)}
                onClick={() => void handleGenerate('sfx')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6A45B]/45 bg-[#EFE9DC] px-3 py-1.5 text-xs font-semibold text-[#1C1915] hover:bg-[#E4DAC4] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#9A7225]" />
                <span>{generation?.running && generation.target === 'sfx' ? 'Generating SFX...' : 'Install SFX (24)'}</span>
              </button>
              <button
                type="button"
                disabled={Boolean(generation?.running) || Boolean(startingTarget)}
                onClick={() => void handleGenerate('bgm')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D99B32] px-3 py-1.5 text-xs font-semibold text-[#1C1915] hover:bg-[#C6A45B] disabled:opacity-60"
              >
                {generation?.running && (generation.target === 'bgm' || generation.target === 'all') ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Music className="h-3.5 w-3.5" />
                )}
                <span>
                  {generation?.running && (generation.target === 'bgm' || generation.target === 'all')
                    ? 'Generating BGM...'
                    : 'Install BGM (20)'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#C6A45B]/40 bg-white p-4">
          <div className="text-[11px] uppercase tracking-wide text-[#6E6557]">BGM Tracks</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C1915]">
            {summary?.bgmCount ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-[#6E6557]">
            {summary?.bgmVerifiedCount ?? 0} copyright-free verified
          </div>
        </div>
        <div className="rounded-xl border border-[#C6A45B]/40 bg-white p-4">
          <div className="text-[11px] uppercase tracking-wide text-[#6E6557]">SFX Sounds</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C1915]">
            {summary?.sfxCount ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-[#6E6557]">
            {summary?.sfxVerifiedCount ?? 0} studio WAV cues
          </div>
        </div>
        <div className="rounded-xl border border-[#C6A45B]/40 bg-white p-4">
          <div className="text-[11px] uppercase tracking-wide text-[#6E6557]">SFX Categories</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C1915]">
            {summary?.sfxKindsCount ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-[#6E6557]">Automatic cue matching</div>
        </div>
        <div className="rounded-xl border border-[#C6A45B]/40 bg-white p-4">
          <div className="text-[11px] uppercase tracking-wide text-[#6E6557]">Library Size</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C1915]">
            {formatBytes(summary?.totalBytes ?? 0)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#6E6557]">Stored locally on server</div>
        </div>
      </div>

      {/* Live Generation / Notices */}
      {generation?.running && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-400/70 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-700" />
          <div className="min-w-0">
            <div className="font-semibold">
              Generating {generation.target === 'all' ? 'BGM & SFX' : generation.target?.toUpperCase()} ({generation.completedCount} created so far)
            </div>
            {generation.lastProgress && <div className="truncate text-[11px] text-amber-900">{generation.lastProgress}</div>}
          </div>
        </div>
      )}
      {generation?.lastError && !generation.running && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          Last generation error: {generation.lastError}
        </div>
      )}
      {actionNotice && (
        <div className="rounded-lg border border-emerald-600/25 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
          {actionNotice}
        </div>
      )}
      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {actionError}
        </div>
      )}

      {/* Now Playing Bar */}
      <div className="rounded-xl border border-[#C6A45B]/55 bg-[#F8F5EE] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1C1915] text-[#D99B32]">
              {activeTrack?.kind === 'sfx' ? <Volume2 className="h-5 w-5" /> : <Music className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wide text-[#9A7225]">
                {activeTrack ? `Now Playing · ${activeTrack.kind.toUpperCase()}` : 'Preview Player'}
              </div>
              <div className="truncate text-sm font-semibold text-[#1C1915]">
                {activeTrack ? activeTrack.title : 'Select any BGM track or SFX cue below to listen'}
              </div>
              {activeTrack && (
                <div className="truncate font-mono text-[11px] text-[#6E6557]">
                  {activeTrack.filename} · {formatDuration(activeTrack.durationSec, activeTrack.kind)} · {formatBytes(activeTrack.sizeBytes)}
                </div>
              )}
            </div>
          </div>
          <div className={`w-full items-center gap-2 sm:w-[340px] ${activeTrack ? 'flex' : 'hidden'}`}>
            <audio
              ref={playerRef}
              controls
              preload="metadata"
              className="h-9 w-full"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
            />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'bgm', 'sfx'] as const).map((tab) => {
            const active = sectionFilter === tab;
            const count =
              tab === 'all'
                ? allBgm.length + allSfx.length
                : tab === 'bgm'
                  ? allBgm.length
                  : allSfx.length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setSectionFilter(tab)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#1C1915] text-[#F4EFE4]'
                    : 'border border-[#C6A45B]/35 bg-white text-[#4A4236] hover:bg-[#EFE9DC]'
                }`}
              >
                {tab === 'all' ? 'All Audio' : tab.toUpperCase()} ({count})
              </button>
            );
          })}
          {sectionFilter !== 'bgm' && sfxKinds.length > 0 && (
            <select
              value={sfxKindFilter}
              onChange={(e) => setSfxKindFilter(e.target.value)}
              className="rounded-lg border border-[#C6A45B]/35 bg-white px-2.5 py-1.5 text-xs text-[#1C1915]"
            >
              <option value="all">All SFX Categories</option>
              {sfxKinds.map((k) => (
                <option key={k} value={k}>
                  {formatCategoryLabel(k)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6557]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tracks or SFX..."
            className="w-full rounded-lg border border-[#C6A45B]/40 bg-white py-1.5 pl-8 pr-3 text-xs text-[#1C1915] placeholder:text-[#8A7F6E] focus:border-[#9A7225] focus:outline-none"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[#C6A45B]/30 bg-white py-16 text-xs text-[#6E6557]">
          <Loader2 className="h-4 w-4 animate-spin text-[#9A7225]" />
          <span>Loading BGM &amp; SFX library...</span>
        </div>
      ) : (
        <div className="space-y-6">
          {/* BGM Section */}
          {sectionFilter !== 'sfx' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1915]">
                  <Music className="h-4 w-4 text-[#9A7225]" />
                  <span>Background Music Tracks ({filteredBgm.length})</span>
                </h2>
                <span className="text-[11px] text-[#6E6557]">48 kHz stereo · MP3 · Voice-pocket EQ</span>
              </div>

              {filteredBgm.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#C6A45B]/50 bg-[#F8F5EE] p-6 text-center text-xs text-[#6E6557]">
                  {allBgm.length === 0
                    ? 'No BGM tracks found in storage/audio/bgm/. Click "Install BGM (20)" above to synthesize them.'
                    : 'No BGM tracks match your current filter.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredBgm.map((item) => {
                    const isCurrent = activeTrack?.id === item.id;
                    const playingThis = isCurrent && isPlaying;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                          isCurrent
                            ? 'border-[#C6A45B] bg-[#FBF8F1]'
                            : 'border-[#C6A45B]/35 bg-white hover:bg-[#FCFBF7]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleTogglePlay(item)}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                              playingThis
                                ? 'bg-[#D99B32] text-[#1C1915]'
                                : 'bg-[#1C1915] text-[#F4EFE4] hover:bg-[#3A342B]'
                            }`}
                            aria-label={playingThis ? `Pause ${item.title}` : `Play ${item.title}`}
                          >
                            {playingThis ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
                          </button>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-[#1C1915]">{item.title}</span>
                              {item.verified && (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#6E6557]">
                              <span>{item.category}</span>
                              <span>·</span>
                              <span className="font-mono tabular-nums">{formatDuration(item.durationSec, 'bgm')}</span>
                              <span>·</span>
                              <span className="font-mono tabular-nums">{formatBytes(item.sizeBytes)}</span>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDownload(item)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#C6A45B]/35 bg-[#F4EFE4] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1915] hover:bg-[#EFE9DC]"
                          title={`Download ${item.filename}`}
                        >
                          <Download className="h-3.5 w-3.5 text-[#9A7225]" />
                          <span className="hidden sm:inline">{item.format}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* SFX Section */}
          {sectionFilter !== 'bgm' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1915]">
                  <Volume2 className="h-4 w-4 text-[#9A7225]" />
                  <span>Sound Effects / SFX ({filteredSfx.length})</span>
                </h2>
                <span className="text-[11px] text-[#6E6557]">48 kHz stereo · PCM WAV</span>
              </div>

              {filteredSfx.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#C6A45B]/50 bg-[#F8F5EE] p-6 text-center text-xs text-[#6E6557]">
                  {allSfx.length === 0
                    ? 'No SFX files found in storage/audio/sfx/. Click "Install SFX (24)" above to synthesize them.'
                    : 'No SFX cues match your current filter.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredSfx.map((item) => {
                    const isCurrent = activeTrack?.id === item.id;
                    const playingThis = isCurrent && isPlaying;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border p-3 transition-colors ${
                          isCurrent
                            ? 'border-[#C6A45B] bg-[#FBF8F1]'
                            : 'border-[#C6A45B]/35 bg-white hover:bg-[#FCFBF7]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePlay(item)}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                              playingThis
                                ? 'bg-[#D99B32] text-[#1C1915]'
                                : 'bg-[#EFE9DC] text-[#1C1915] hover:bg-[#E4DAC4]'
                            }`}
                            aria-label={playingThis ? `Pause ${item.title}` : `Play ${item.title}`}
                          >
                            {playingThis ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
                          </button>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[#1C1915]">{item.title}</div>
                            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[#6E6557]">
                              <span>{formatDuration(item.durationSec, 'sfx')}</span>
                              <span>·</span>
                              <span>{formatBytes(item.sizeBytes)}</span>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDownload(item)}
                          className="rounded-lg border border-[#C6A45B]/30 bg-[#F4EFE4] p-1.5 text-[#9A7225] hover:bg-[#EFE9DC]"
                          title={`Download ${item.filename}`}
                          aria-label={`Download ${item.filename}`}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
