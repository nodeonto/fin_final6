import type { MBCameraMotion, MBRenderMode, MBTransition, MBVideoAspectRatio } from '../../shared/mbRahasyaTypes';

export interface RenderDimensions {
  width: number;
  height: number;
}

export function resolveRenderDimensions(
  renderMode: MBRenderMode,
  aspectRatio: MBVideoAspectRatio,
  pipeResolution?: { width?: number; height?: number } | null
): RenderDimensions {
  const isLandscape = aspectRatio !== '9:16';
  const minW = isLandscape ? (renderMode === 'cinema' ? 1920 : 1280) : renderMode === 'cinema' ? 1080 : 720;
  const minH = isLandscape ? (renderMode === 'cinema' ? 1080 : 720) : renderMode === 'cinema' ? 1920 : 1280;

  const pipeW = typeof pipeResolution?.width === 'number' ? Math.round(pipeResolution.width) : 0;
  const pipeH = typeof pipeResolution?.height === 'number' ? Math.round(pipeResolution.height) : 0;
  const orientationOk = isLandscape ? pipeW > pipeH : pipeH > pipeW;

  // In cinema 1080p mode, never allow an imported JSON resolution (e.g. 1280x720) to downgrade output below 1080p
  if (renderMode === 'cinema' && orientationOk && pipeW >= minW && pipeH >= minH) {
    return { width: pipeW, height: pipeH };
  }
  return { width: minW, height: minH };
}

/**
 * Cosine-eased (easeInOutSine) 2.5D Ken Burns camera filter.
 * Appends `trim=end_frame=${frames},setpts=PTS-STARTPTS` and is designed to pair
 * with a SINGLE-FRAME PNG input (NO `-loop 1`), preventing FFmpeg's `zoompan`
 * frame multiplication hang (d output frames per input frame).
 */
export function buildEasedKenBurnsFilter(
  motion: MBCameraMotion,
  durationSec: number,
  fps: number,
  depthFactor = 1.0,
  outputSize: RenderDimensions = { width: 1080, height: 1920 }
): string {
  const frames = Math.max(fps * 2, Math.round(durationSec * fps));
  const e = `(0.5-0.5*cos(PI*min(1,on/${frames})))`;
  const zAmp = (v: number) => (v * depthFactor).toFixed(4);
  const sizeStr = `${Math.round(outputSize.width)}x${Math.round(outputSize.height)}`;
  const tail = `d=${frames}:s=${sizeStr}:fps=${fps},trim=end_frame=${frames},setpts=PTS-STARTPTS`;

  switch (motion) {
    case 'zoom_in_punch':
      return `zoompan=z='1.0+${zAmp(0.12)}*${e}':x='iw/2-(iw/zoom/2)':y='ih*0.44-(ih/zoom*0.44)':${tail}`;
    case 'pull_out_reveal':
      return `zoompan=z='${(1.0 + 0.12 * depthFactor).toFixed(4)}-${zAmp(0.11)}*${e}':x='iw/2-(iw/zoom/2)':y='ih*0.44-(ih/zoom*0.44)':${tail}`;
    case 'pan_left':
      return `zoompan=z='${(1.0 + 0.095 * depthFactor).toFixed(4)}':x='max(0,(iw-iw/zoom)*(1-${e}))':y='ih*0.45-(ih/zoom*0.45)':${tail}`;
    case 'pan_right':
      return `zoompan=z='${(1.0 + 0.095 * depthFactor).toFixed(4)}':x='min(iw-iw/zoom,(iw-iw/zoom)*${e})':y='ih*0.45-(ih/zoom*0.45)':${tail}`;
    case 'drift_up':
      return `zoompan=z='${(1.0 + 0.09 * depthFactor).toFixed(4)}':x='iw/2-(iw/zoom/2)':y='max(0,(ih-ih/zoom)*(1-${e}))':${tail}`;
    case 'slow_push':
    default:
      return `zoompan=z='1.0+${zAmp(0.085)}*${e}':x='iw/2-(iw/zoom/2)':y='ih*0.44-(ih/zoom*0.44)':${tail}`;
  }
}

/**
 * Broadcast-grade jitter-free Ken Burns motion using FFmpeg's `perspective` filter
 * (`sense=source:interpolation=cubic:eval=frame` with frame counter `in`).
 * Unlike `zoompan` (which truncates coordinates to whole integers and visibly shakes),
 * `perspective` performs TRUE floating-point sub-pixel cubic interpolation on every frame.
 * Pairs with a single-frame PNG input looped via `buildStaticLoopFilter(frames, fps)`.
 */
export type KenBurnsEasingPreset =
  | 'sine_glide'
  | 'cubic_ease'
  | 'quad_in_out'
  | 'linear_drift'
  | 'expo_settle'
  | 'momentum_ramp'
  | 'whip_snap'
  | 'bounce_settle';

export interface KenBurnsShotOptions {
  shotIndex?: number;
  seed?: number;
  easingPreset?: KenBurnsEasingPreset;
  amplitudeScale?: number;
  zoomTarget?: number;
  tiltEnabled?: boolean;
  shakeEnabled?: boolean;
  blurEntryEnabled?: boolean;
  flashCutEnabled?: boolean;
  profileId?: string;
}

const EASING_PRESET_CYCLE: KenBurnsEasingPreset[] = [
  'sine_glide',
  'cubic_ease',
  'quad_in_out',
  'expo_settle',
  'linear_drift',
  'momentum_ramp',
  'whip_snap',
  'bounce_settle',
];

export function buildSmoothSubpixelKenBurnsFilter(
  motion: MBCameraMotion,
  durationSec: number,
  fps: number,
  outputSize: RenderDimensions = { width: 1080, height: 1920 },
  shotOpts?: KenBurnsShotOptions
): string {
  const safeFps = Math.max(1, Math.round(fps));
  const frames = Math.max(safeFps * 2, Math.round(durationSec * safeFps));
  const denom = Math.max(1, frames - 1);
  const w = Math.round(outputSize.width);
  const h = Math.round(outputSize.height);
  // FFmpeg perspective's `in` counter is 1-indexed (1..frames); subtract 1 so frame 1 = 0.0 and final frame = 1.0
  const u = `min(1,max(0,(in-1)/${denom}))`;
  const shotIdx = Math.abs(Math.round(shotOpts?.shotIndex ?? 0));
  const seed = Math.abs(Math.round(shotOpts?.seed ?? 0));
  const preset: KenBurnsEasingPreset =
    shotOpts?.easingPreset ||
    (shotOpts ? EASING_PRESET_CYCLE[(seed + shotIdx) % EASING_PRESET_CYCLE.length] : 'sine_glide');

  let p: string;
  switch (preset) {
    case 'cubic_ease':
      p = `(3*pow(${u},2)-2*pow(${u},3))`;
      break;
    case 'quad_in_out':
      p = `if(lt(${u},0.5),2*pow(${u},2),1-pow(-2*${u}+2,2)/2)`;
      break;
    case 'expo_settle':
      p = `(1-pow(1-${u},2.4))`;
      break;
    case 'momentum_ramp':
      p = `(1-pow(1-${u},3.2))`;
      break;
    case 'whip_snap':
      p = `if(lt(${u},0.22),pow(${u}/0.22,0.5)*0.78,0.78+0.22*((${u}-0.22)/0.78))`;
      break;
    case 'bounce_settle':
      p = `min(1,max(0,1-pow(1-${u},3)+0.10*sin(PI*${u})*pow(1-${u},1.4)))`;
      break;
    case 'linear_drift':
      p = `${u}`;
      break;
    case 'sine_glide':
    default:
      p = `(0.70*${u}+0.30*(0.5-0.5*cos(PI*${u})))`;
      break;
  }

  // Per-shot subtle amplitude variation (0.82x..1.24x) so consecutive shots never move identically
  const baseAmpScale =
    typeof shotOpts?.amplitudeScale === 'number' && Number.isFinite(shotOpts.amplitudeScale)
      ? Math.max(0.65, Math.min(1.4, shotOpts.amplitudeScale))
      : shotOpts
        ? 0.84 + (((seed * 7 + shotIdx * 13) % 9) * 0.045)
        : 1.0;
  // When a motion profile specifies zoomTarget (e.g. 1.03x for surgical_ledger), scale zoom margin proportionally
  const zoomBoost =
    typeof shotOpts?.zoomTarget === 'number' && Number.isFinite(shotOpts.zoomTarget)
      ? Math.max(0.35, Math.min(1.65, (shotOpts.zoomTarget - 1.0) / 0.08))
      : 1.0;
  const ampScale = Math.max(0.35, Math.min(1.5, baseAmpScale * zoomBoost));
  // Rigid camera roll angle (positive clockwise) — applied to ALL 4 corners symmetrically to prevent trapezoid skew
  const tiltDir = shotIdx % 2 === 0 ? 1 : -1;
  const tiltRad = shotOpts?.tiltEnabled ? (0.008 * tiltDir) : 0;
  const tiltExpr = tiltRad !== 0 ? `(${tiltRad.toFixed(4)}*${p})` : '';

  // Subtle dampened handheld impact tremor for crash_tremor / shock beats (first ~0.45s only)
  const shakeActive = Boolean(shotOpts?.shakeEnabled);
  const tExpr = `((in-1)/${safeFps})`;
  const shakeX = shakeActive ? `+W*(0.006*exp(-${tExpr}*7.5)*sin(${tExpr}*54))` : '';
  const shakeY = shakeActive ? `+H*(0.005*exp(-${tExpr}*7.5)*cos(${tExpr}*47))` : '';
  const safePad = (tiltRad !== 0 ? 0.012 : 0) + (shakeActive ? 0.010 : 0);

  // Returns exact aspect-locked source rectangle [xL, xR, yT, yB] expressions in [0..W, 0..H]
  let xL: string;
  let xR: string;
  let yT: string;
  let yB: string;

  switch (motion) {
    case 'zoom_in_punch': {
      const m = (0.050 * ampScale).toFixed(4);
      const mt = (0.042 * ampScale).toFixed(4);
      const mb = (0.058 * ampScale).toFixed(4);
      const mx = `(${safePad.toFixed(4)}+${m}*${p})`;
      xL = `W*${mx}`;
      xR = `W*(1-${mx})`;
      yT = `H*(${safePad.toFixed(4)}+${mt}*${p})`;
      yB = `H*(1-${safePad.toFixed(4)}-${mb}*${p})`;
      break;
    }
    case 'pull_out_reveal': {
      const m = (0.050 * ampScale).toFixed(4);
      const mt = (0.042 * ampScale).toFixed(4);
      const mb = (0.058 * ampScale).toFixed(4);
      const q = `(1-${p})`;
      const mx = `(${safePad.toFixed(4)}+${m}*${q})`;
      xL = `W*${mx}`;
      xR = `W*(1-${mx})`;
      yT = `H*(${safePad.toFixed(4)}+${mt}*${q})`;
      yB = `H*(1-${safePad.toFixed(4)}-${mb}*${q})`;
      break;
    }
    case 'pan_left': {
      const mp = Math.min(0.115, 0.086 * ampScale).toFixed(4);
      xL = `W*(${safePad.toFixed(4)}+${mp}*(1-${p}))`;
      xR = `W*(1-${safePad.toFixed(4)}-${mp}*${p})`;
      yT = `H*${(0.036 + safePad).toFixed(4)}`;
      yB = `H*${(0.950 - safePad).toFixed(4)}`;
      break;
    }
    case 'pan_right': {
      const mp = Math.min(0.115, 0.086 * ampScale).toFixed(4);
      xL = `W*(${safePad.toFixed(4)}+${mp}*${p})`;
      xR = `W*(1-${safePad.toFixed(4)}-${mp}*(1-${p}))`;
      yT = `H*${(0.036 + safePad).toFixed(4)}`;
      yB = `H*${(0.950 - safePad).toFixed(4)}`;
      break;
    }
    case 'drift_up': {
      const md = Math.min(0.112, 0.084 * ampScale).toFixed(4);
      xL = `W*${(0.042 + safePad).toFixed(4)}`;
      xR = `W*${(0.958 - safePad).toFixed(4)}`;
      yT = `H*(${safePad.toFixed(4)}+${md}*(1-${p}))`;
      yB = `H*(1-${safePad.toFixed(4)}-${md}*${p})`;
      break;
    }
    case 'slow_push':
    default: {
      const m = (0.037 * ampScale).toFixed(4);
      const mt = (0.032 * ampScale).toFixed(4);
      const mb = (0.042 * ampScale).toFixed(4);
      const mx = `(${safePad.toFixed(4)}+${m}*${p})`;
      xL = `W*${mx}`;
      xR = `W*(1-${mx})`;
      yT = `H*(${safePad.toFixed(4)}+${mt}*${p})`;
      yB = `H*(1-${safePad.toFixed(4)}-${mb}*${p})`;
      break;
    }
  }

  // Apply TRUE rigid 2D roll rotation to all 4 corners around center (no trapezoid skew)
  const x0Expr = tiltExpr ? `${xL}+H*0.48*${tiltExpr}${shakeX}` : `${xL}${shakeX}`;
  const y0Expr = tiltExpr ? `${yT}-H*0.52*${tiltExpr}${shakeY}` : `${yT}${shakeY}`;
  const x1Expr = tiltExpr ? `${xR}+H*0.48*${tiltExpr}${shakeX}` : `${xR}${shakeX}`;
  const y1Expr = tiltExpr ? `${yT}+H*0.52*${tiltExpr}${shakeY}` : `${yT}${shakeY}`;
  const x2Expr = tiltExpr ? `${xL}-H*0.48*${tiltExpr}${shakeX}` : `${xL}${shakeX}`;
  const y2Expr = tiltExpr ? `${yB}-H*0.52*${tiltExpr}${shakeY}` : `${yB}${shakeY}`;
  const x3Expr = tiltExpr ? `${xR}-H*0.48*${tiltExpr}${shakeX}` : `${xR}${shakeX}`;
  const y3Expr = tiltExpr ? `${yB}+H*0.52*${tiltExpr}${shakeY}` : `${yB}${shakeY}`;

  // Brief rack-focus blur snap (4–5 frames) and/or warm flash burst on dramatic profiles
  // Scale blur sigma proportionally so 720p and 1080p look equally crisp.
  const blurScale = Math.max(0.65, Math.min(1.0, Math.min(w, h) / 1080));
  const entryFx: string[] = [];
  if (shotOpts?.blurEntryEnabled) {
    const s1 = (7 * blurScale).toFixed(2);
    const s2 = (2.6 * blurScale).toFixed(2);
    entryFx.push(
      `gblur=sigma=${s1}:enable='between(t,0,0.08)'`,
      `gblur=sigma=${s2}:enable='between(t,0.08,0.16)'`
    );
  }
  if (shotOpts?.flashCutEnabled) {
    entryFx.push(
      `eq=brightness=0.18:saturation=1.08:enable='between(t,0,0.07)'`,
      `eq=brightness=0.07:enable='between(t,0.07,0.14)'`
    );
  }
  const fxTail = entryFx.length > 0 ? `,${entryFx.join(',')}` : '';

  return (
    `${buildStaticLoopFilter(frames, safeFps)},` +
    `perspective=x0='${x0Expr}':y0='${y0Expr}':x1='${x1Expr}':y1='${y1Expr}':x2='${x2Expr}':y2='${y2Expr}':x3='${x3Expr}':y3='${y3Expr}':sense=source:interpolation=cubic:eval=frame,` +
    `scale=${w}:${h}:flags=lanczos:out_color_matrix=bt709:out_range=tv,setsar=1,trim=end_frame=${frames},setpts=N/(${safeFps}*TB)${fxTail}`
  );
}

/**
 * Lightweight documentary depth pass: optional subtle film grain (3–5% opacity)
 * plus a soft radial vignette that preserves center brightness and brand legibility.
 */
export function buildDocumentFilmGrainVignetteFilter(params?: {
  grainOpacityPct?: number;
  vignetteEnabled?: boolean;
  vignetteAngleRad?: number;
}): string {
  const filters: string[] = [];
  const pct = typeof params?.grainOpacityPct === 'number' && Number.isFinite(params.grainOpacityPct)
    ? params.grainOpacityPct
    : 3.5;
  if (pct > 0) {
    // Clamp strictly inside 3..5% equivalent FFmpeg noise strength (3..5 on 0..100 scale)
    const strength = Math.max(3, Math.min(5, Math.round(pct)));
    filters.push(`noise=alls=${strength}:allf=t+u`);
  }
  if (params?.vignetteEnabled !== false) {
    const angle = typeof params?.vignetteAngleRad === 'number' && Number.isFinite(params.vignetteAngleRad)
      ? Math.max(0.45, Math.min(0.85, params.vignetteAngleRad))
      : 0.56;
    filters.push(`vignette=angle=${angle.toFixed(3)}:eval=init`);
  }
  return filters.length > 0 ? filters.join(',') : 'null';
}

/**
 * Fast Render Mode with lightweight smooth drift & soft fade-in (replaces frozen static frames
 * while staying dramatically faster than full 1080p cubic perspective math).
 */
export function buildFastStaticFrameFilter(
  durationSec: number,
  fps: number,
  outputSize: RenderDimensions = { width: 1280, height: 720 },
  shotIndex = 0
): string {
  const safeFps = Math.max(1, Math.round(fps));
  const frames = Math.max(safeFps * 2, Math.round(durationSec * safeFps));
  const denom = Math.max(1, frames - 1);
  const w = Math.round(outputSize.width);
  const h = Math.round(outputSize.height);
  const overW = Math.round(w * 1.045 / 2) * 2;
  const overH = Math.round(h * 1.045 / 2) * 2;
  const panLeft = Math.abs(shotIndex) % 2 === 0;
  const xExpr = panLeft
    ? `(iw-ow)*(0.5-0.5*cos(PI*min(1,n/${denom})))`
    : `(iw-ow)*(1-(0.5-0.5*cos(PI*min(1,n/${denom}))))`;
  const yExpr = `(ih-oh)*(0.5-0.3*cos(PI*min(1,n/${denom})))`;
  return (
    `scale=${overW}:${overH}:flags=fast_bilinear:out_color_matrix=bt709:out_range=tv,` +
    `setsar=1,${buildStaticLoopFilter(frames, safeFps)},` +
    `crop=${w}:${h}:x='${xExpr}':y='${yExpr}',` +
    `fade=t=in:st=0:d=0.14,trim=end_frame=${frames},setpts=N/(${safeFps}*TB)`
  );
}

/**
 * Strictly stationary frame filter for locked editorial borders behind an animated photo window
 * so the outer frame/margins stay rock-solid while the inner window runs full motion.
 */
export function buildStaticLockedFrameFilter(
  durationSec: number,
  fps: number,
  outputSize: RenderDimensions = { width: 1280, height: 720 }
): string {
  const safeFps = Math.max(1, Math.round(fps));
  const frames = Math.max(safeFps * 2, Math.round(durationSec * safeFps));
  const w = Math.round(outputSize.width);
  const h = Math.round(outputSize.height);
  return (
    `scale=${w}:${h}:flags=fast_bilinear:out_color_matrix=bt709:out_range=tv,` +
    `setsar=1,${buildStaticLoopFilter(frames, safeFps)},` +
    `trim=end_frame=${frames},setpts=N/(${safeFps}*TB)`
  );
}

export function buildStaticLoopFilter(frameCount: number, fps: number): string {
  const safeFrames = Math.max(1, Math.round(frameCount));
  const safeFps = Math.max(1, Math.round(fps));
  return `loop=loop=${safeFrames - 1}:size=1:start=0,setpts=N/(${safeFps}*TB)`;
}

export type DynamicVisualLayerKind =
  | 'broll_primary'
  | 'broll_zoom'
  | 'bold_text_card'
  | 'icon_chart_beat';

export interface DynamicVisualBeat {
  beatIndex: number;
  startFrame: number;
  endFrame: number;
  frames: number;
  durSec: number;
  layerKind: DynamicVisualLayerKind;
}

export type CardEntryPreset =
  | 'from_left'
  | 'from_right'
  | 'from_bottom'
  | 'scale_pop'
  | 'stamp_slam'
  | 'mask_wipe'
  | 'dual_slide'
  | 'elastic_pop';

export const CARD_ENTRY_PRESETS: readonly CardEntryPreset[] = [
  'from_bottom',
  'from_right',
  'from_left',
  'scale_pop',
];

export const ALL_CARD_ENTRY_PRESETS: readonly CardEntryPreset[] = [
  'from_bottom',
  'from_right',
  'from_left',
  'scale_pop',
  'stamp_slam',
  'mask_wipe',
  'dual_slide',
  'elastic_pop',
];

export function buildCardEntryOverlayExpr(params: {
  preset: CardEntryPreset;
  startSec: number;
  endSec: number;
  width: number;
  height: number;
  entryDurSec?: number;
  exitDurSec?: number;
}): { xExpr: string; yExpr: string; alphaFadeInSec: number; alphaFadeOutSec: number } {
  const s = params.startSec.toFixed(3);
  const e = params.endSec.toFixed(3);
  const inD = Math.max(0.12, Math.min(0.36, params.entryDurSec ?? 0.22)).toFixed(3);
  const outD = Math.max(0.10, Math.min(0.30, params.exitDurSec ?? 0.18)).toFixed(3);
  const slideX = Math.max(24, Math.round(params.width * 0.048));
  const liftY = Math.max(18, Math.round(params.height * 0.030));
  const popY = Math.max(10, Math.round(params.height * 0.014));
  // Smooth cubic ease-out: (1 - (1 - u)^3)
  const progIn = `min(1,max(0,(t-${s})/${inD}))`;
  const remIn = `pow(1-${progIn},3)`;
  const progOut = `min(1,max(0,(t-(${e}-${outD}))/${outD}))`;
  const easeOut = `pow(${progOut},2)`;

  switch (params.preset) {
    case 'from_left':
      return {
        xExpr: `if(lt(t-${s},${inD}),-${slideX}*${remIn},if(gt(t,${e}-${outD}),-${Math.round(slideX * 0.6)}*${easeOut},0))`,
        yExpr: '0',
        alphaFadeInSec: 0.10,
        alphaFadeOutSec: 0.14,
      };
    case 'from_right':
      return {
        xExpr: `if(lt(t-${s},${inD}),${slideX}*${remIn},if(gt(t,${e}-${outD}),${Math.round(slideX * 0.6)}*${easeOut},0))`,
        yExpr: '0',
        alphaFadeInSec: 0.10,
        alphaFadeOutSec: 0.14,
      };
    case 'scale_pop':
      // Subtle vertical pop + crisp slight overshoot settle
      return {
        xExpr: '0',
        yExpr: `if(lt(t-${s},${inD}),${popY}*${remIn}-4*sin(PI*${progIn})*(1-${progIn}),0)`,
        alphaFadeInSec: 0.08,
        alphaFadeOutSec: 0.14,
      };
    case 'stamp_slam':
      // Crisp hard-landing stamp drop simulating 1.15x -> 1.0x slam settle
      return {
        xExpr: '0',
        yExpr: `if(lt(t-${s},${inD}),-${Math.round(liftY * 1.4)}*pow(1-${progIn},4),0)`,
        alphaFadeInSec: 0.05,
        alphaFadeOutSec: 0.12,
      };
    case 'mask_wipe':
      // Clean horizontal mask-style glide + soft fade
      return {
        xExpr: `if(lt(t-${s},${inD}),-${Math.round(slideX * 0.45)}*(1-${progIn}),0)`,
        yExpr: '0',
        alphaFadeInSec: 0.22,
        alphaFadeOutSec: 0.20,
      };
    case 'dual_slide':
      // Opposing editorial slide settle
      return {
        xExpr: `if(lt(t-${s},${inD}),${Math.round(slideX * 1.15)}*${remIn},if(gt(t,${e}-${outD}),-${Math.round(slideX * 0.75)}*${easeOut},0))`,
        yExpr: '0',
        alphaFadeInSec: 0.11,
        alphaFadeOutSec: 0.15,
      };
    case 'elastic_pop':
      // Elastic micro-pop overshoot settle for profit vs. trap reveals
      return {
        xExpr: '0',
        yExpr: `if(lt(t-${s},${inD}),${Math.round(popY * 1.6)}*pow(1-${progIn},3)-7*sin(2*PI*${progIn})*(1-${progIn}),0)`,
        alphaFadeInSec: 0.07,
        alphaFadeOutSec: 0.13,
      };
    case 'from_bottom':
    default:
      return {
        xExpr: '0',
        yExpr: `if(lt(t-${s},${inD}),${liftY}*${remIn},if(gt(t,${e}-${outD}),${Math.round(liftY * 0.5)}*${easeOut},0))`,
        alphaFadeInSec: 0.11,
        alphaFadeOutSec: 0.15,
      };
  }
}

/**
 * True FFmpeg card overlay filter builder fixing flat fake animations:
 * - stamp_slam: real scale slam (1.16x -> 1.0x) centered on frame
 * - scale_pop: real zoom pop (0.86x -> 1.03x -> 1.0x) centered on frame
 * - elastic_pop: real damped spring scale overshoot (0.82x -> 1.05x -> 1.0x)
 * - mask_wipe: real progressive left-to-right alpha clip wipe (geq alpha mask)
 * - dual_slide: real opposing two-panel split (left half slides in from left, right half from right)
 * - from_left/from_right/from_bottom: crisp cubic ease-out directional slide
 */
export function buildTrueCardOverlayFilterChain(params: {
  inputIdx: number;
  baseLabel: string;
  outLabel: string;
  tag: string;
  preset: CardEntryPreset;
  startSec: number;
  endSec: number;
  width: number;
  height: number;
  fps: number;
  entryDurSec?: number;
  exitDurSec?: number;
}): string[] {
  const { inputIdx, baseLabel, outLabel, tag, preset, startSec, endSec, width, height, fps } = params;
  const dur = Math.max(0.4, endSec - startSec);
  const frames = Math.max(2, Math.round(dur * fps) + 2);
  const s = startSec.toFixed(3);
  const e = endSec.toFixed(3);
  const inDNum = Math.max(0.14, Math.min(0.40, params.entryDurSec ?? 0.24));
  const outDNum = Math.max(0.12, Math.min(0.28, params.exitDurSec ?? 0.18));
  const inD = inDNum.toFixed(3);
  const fadeOutSt = Math.max(0.12, dur - outDNum).toFixed(3);
  const outD = outDNum.toFixed(3);

  // Dual opposing panel split: left half from left edge, right half from right edge
  if (preset === 'dual_slide') {
    const halfW = Math.floor(width / 2);
    const slideDist = Math.max(48, Math.round(width * 0.08));
    const localU = `min(1,max(0,(t-${s})/${inD}))`;
    const rem = `pow(1-${localU},3)`;
    const enable = `between(t,${s},${e})`;
    return [
      `[${inputIdx}:v]format=yuva420p,${buildStaticLoopFilter(frames, fps)},fade=t=in:st=0:d=0.09:alpha=1,fade=t=out:st=${fadeOutSt}:d=${outD}:alpha=1,setpts=PTS+${s}/TB,split=2[${tag}_lraw][${tag}_rraw]`,
      `[${tag}_lraw]crop=${halfW}:${height}:0:0[${tag}_l]`,
      `[${tag}_rraw]crop=${width - halfW}:${height}:${halfW}:0[${tag}_r]`,
      `${baseLabel}[${tag}_l]overlay=x='-${slideDist}*${rem}':y=0:eval=frame:enable='${enable}':eof_action=pass[${tag}_mid]`,
      `[${tag}_mid][${tag}_r]overlay=x='${halfW}+${slideDist}*${rem}':y=0:eval=frame:enable='${enable}':eof_action=pass${outLabel}`,
    ];
  }

  // True progressive left-to-right mask reveal using per-pixel alpha wipe (zero dynamic frame sizing)
  if (preset === 'mask_wipe') {
    const wipeDur = Math.max(0.22, Math.min(0.45, inDNum * 1.45)).toFixed(3);
    const enable = `between(t,${s},${e})`;
    const feather = Math.max(32, Math.round(width * 0.032));
    const overhang = Math.max(48, Math.round(width * 0.042));
    // geq operates on normalized local timestamp T in [0..dur]; scale feather proportionally for 720p/1080p parity
    return [
      `[${inputIdx}:v]format=yuva420p,${buildStaticLoopFilter(frames, fps)},geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(gte(T,${wipeDur}),alpha(X,Y),alpha(X,Y)*clip(((T/${wipeDur})*(W+${overhang})-X)/${feather},0,1))',fade=t=out:st=${fadeOutSt}:d=${outD}:alpha=1,setpts=PTS+${s}/TB[${tag}_ov]`,
      `${baseLabel}[${tag}_ov]overlay=x=0:y=0:eval=frame:enable='${enable}':eof_action=pass${outLabel}`,
    ];
  }

  // True centered scale animations (stamp_slam, scale_pop, elastic_pop)
  if (preset === 'stamp_slam' || preset === 'scale_pop' || preset === 'elastic_pop') {
    const enable = `between(t,${s},${e})`;
    const uLocal = `min(1,max(0,t/${inD}))`;
    let scaleExpr: string;
    let fadeInDur: string;
    if (preset === 'stamp_slam') {
      // Slam 1.16x -> 1.0x with crisp exponential landing
      scaleExpr = `1+0.16*pow(1-${uLocal},3)`;
      fadeInDur = '0.06';
    } else if (preset === 'elastic_pop') {
      // Damped spring overshoot 0.82x -> 1.05x -> 1.0x
      scaleExpr = `1-0.18*pow(1-${uLocal},3)+0.06*sin(2*PI*${uLocal})*(1-${uLocal})`;
      fadeInDur = '0.08';
    } else {
      // Clean pop 0.86x -> 1.03x -> 1.0x
      scaleExpr = `1-0.14*pow(1-${uLocal},3)+0.04*sin(PI*${uLocal})*(1-${uLocal})`;
      fadeInDur = '0.09';
    }
    return [
      `[${inputIdx}:v]format=yuva420p,${buildStaticLoopFilter(frames, fps)},scale=w='max(4,trunc(iw*(${scaleExpr})/2)*2)':h='max(4,trunc(ih*(${scaleExpr})/2)*2)':eval=frame:flags=fast_bilinear,fade=t=in:st=0:d=${fadeInDur}:alpha=1,fade=t=out:st=${fadeOutSt}:d=${outD}:alpha=1,setpts=PTS+${s}/TB[${tag}_ov]`,
      `${baseLabel}[${tag}_ov]overlay=x='(W-w)/2':y='(H-h)/2':eval=frame:enable='${enable}':eof_action=pass${outLabel}`,
    ];
  }

  // Standard crisp directional slide (from_left / from_right / from_bottom)
  const expr = buildCardEntryOverlayExpr({
    preset,
    startSec,
    endSec,
    width,
    height,
    entryDurSec: inDNum,
    exitDurSec: outDNum,
  });
  return [
    `[${inputIdx}:v]format=yuva420p,${buildStaticLoopFilter(frames, fps)},fade=t=in:st=0:d=${expr.alphaFadeInSec.toFixed(2)}:alpha=1,fade=t=out:st=${fadeOutSt}:d=${expr.alphaFadeOutSec.toFixed(2)}:alpha=1,setpts=PTS+${s}/TB[${tag}_ov]`,
    `${baseLabel}[${tag}_ov]overlay=x='${expr.xExpr}':y='${expr.yExpr}':eval=frame:enable='between(t,${s},${e})':eof_action=pass${outLabel}`,
  ];
}

/**
 * Animated chart / data-graphic reveal filter chain so bar charts, callouts, and timelines
 * draw themselves on screen rather than popping in as static PNGs.
 */
export function buildAnimatedChartOverlayFilterChain(params: {
  inputIdx: number;
  baseLabel: string;
  outLabel: string;
  tag: string;
  style: 'bar_grow_right' | 'wipe_up' | 'spotlight_sweep' | 'stamp_reveal';
  startSec: number;
  endSec: number;
  width: number;
  height: number;
  fps: number;
  position?: 'top_right' | 'top_left' | 'bottom_right';
}): string[] {
  const { inputIdx, baseLabel, outLabel, tag, style, startSec, endSec, width, height, fps } = params;
  const dur = Math.max(0.6, endSec - startSec);
  const frames = Math.max(2, Math.round(dur * fps) + 2);
  const s = startSec.toFixed(3);
  const e = endSec.toFixed(3);
  const fadeOutSt = Math.max(0.2, dur - 0.22).toFixed(3);
  const enable = `between(t,${s},${e})`;
  const revealDur = Math.max(0.32, Math.min(0.65, dur * 0.24)).toFixed(3);

  if (style === 'stamp_reveal') {
    return buildTrueCardOverlayFilterChain({
      inputIdx,
      baseLabel,
      outLabel,
      tag,
      preset: 'scale_pop',
      startSec,
      endSec,
      width,
      height,
      fps,
      entryDurSec: 0.26,
      exitDurSec: 0.20,
    });
  }

  const wipeScale = Math.max(0.6, Math.min(1.0, Math.min(width, height) / 1080));
  const fUp = Math.max(40, Math.round(80 * wipeScale));
  const oUp = Math.max(56, Math.round(100 * wipeScale));
  const fDiag = Math.max(56, Math.round(110 * wipeScale));
  const oDiag = Math.max(68, Math.round(120 * wipeScale));
  const fRight = Math.max(36, Math.round(70 * wipeScale));
  const oRight = Math.max(56, Math.round(100 * wipeScale));

  let alphaExpr: string;
  if (style === 'wipe_up') {
    // Rising bottom-to-top alpha draw reveal
    alphaExpr = `if(gte(T,${revealDur}),alpha(X,Y),alpha(X,Y)*clip(((T/${revealDur})*(H+${oUp})-(H-Y))/${fUp},0,1))`;
  } else if (style === 'spotlight_sweep') {
    // Soft diagonal sweep reveal
    alphaExpr = `if(gte(T,${revealDur}),alpha(X,Y),alpha(X,Y)*clip(((T/${revealDur})*(W+H+${oDiag})-(X+Y*0.65))/${fDiag},0,1))`;
  } else {
    // bar_grow_right: bars draw cleanly left-to-right
    alphaExpr = `if(gte(T,${revealDur}),alpha(X,Y),alpha(X,Y)*clip(((T/${revealDur})*(W+${oRight})-X)/${fRight},0,1))`;
  }

  const slideDist = Math.max(16, Math.round(width * 0.014));
  const slideX = params.position === 'top_left' ? -slideDist : slideDist;
  const xExpr = `if(lt(t-${s},0.28),${slideX}*pow(1-min(1,max(0,(t-${s})/0.28)),3),0)`;
  return [
    `[${inputIdx}:v]format=yuva420p,${buildStaticLoopFilter(frames, fps)},geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='${alphaExpr}',fade=t=out:st=${fadeOutSt}:d=0.20:alpha=1,setpts=PTS+${s}/TB[${tag}_ov]`,
    `${baseLabel}[${tag}_ov]overlay=x='${xExpr}':y=0:eval=frame:enable='${enable}':eof_action=pass${outLabel}`,
  ];
}

/**
 * Animated 0:00-0:03 Hook Opener filter tailored per video so frame 1 grabs attention instantly.
 * Blur sigma scales proportionally for crisp parity across 720p and 1080p.
 */
export function buildHookPunchFilter(
  style: 'impact_zoom' | 'flash_slam' | 'whip_open' | 'rack_focus_open' | 'split_curtain',
  width: number,
  height: number
): string {
  const w = Math.round(width);
  const h = Math.round(height);
  const bScale = Math.max(0.65, Math.min(1.0, Math.min(w, h) / 1080));
  switch (style) {
    case 'flash_slam':
      return `eq=brightness=0.28:contrast=1.08:enable='between(t,0,0.08)',eq=brightness=0.11:enable='between(t,0.08,0.18)',unsharp=5:5:0.5:enable='between(t,0,0.45)'`;
    case 'whip_open':
      return `gblur=sigma=${(12 * bScale).toFixed(2)}:enable='between(t,0,0.08)',gblur=sigma=${(4 * bScale).toFixed(2)}:enable='between(t,0.08,0.16)',eq=contrast=1.06:enable='between(t,0,0.22)'`;
    case 'rack_focus_open':
      return `gblur=sigma=${(14 * bScale).toFixed(2)}:enable='between(t,0,0.12)',gblur=sigma=${(5 * bScale).toFixed(2)}:enable='between(t,0.12,0.24)',gblur=sigma=${(1.8 * bScale).toFixed(2)}:enable='between(t,0.24,0.34)'`;
    case 'split_curtain':
      return `drawbox=x=0:y=0:w=${w}:h='max(0,trunc(${Math.round(h / 2)}*pow(1-min(1,t/0.22),3)))':color=black@1:t=fill:enable='between(t,0,0.24)',drawbox=x=0:y='ih-max(0,trunc(${Math.round(h / 2)}*pow(1-min(1,t/0.22),3)))':w=${w}:h=${Math.round(h / 2)}:color=black@1:t=fill:enable='between(t,0,0.24)'`;
    case 'impact_zoom':
    default:
      return `eq=brightness=0.16:contrast=1.08:enable='between(t,0,0.10)',unsharp=5:5:0.45:enable='between(t,0,0.35)'`;
  }
}

/**
 * Subtle living atmospheric layer (light-leak tint drift + gentle breathing vignette)
 * so both B-roll scenes and clean editorial cards always feel alive.
 */
export function buildAtmosphericLightSweepFilter(
  style: 'warm_amber' | 'cool_cyan' | 'cinema_prism' | 'noir_vignette' | 'gold_sweep' | 'none_clean',
  sceneIndex: number
): string {
  const dir = sceneIndex % 2 === 0 ? 1 : -1;
  switch (style) {
    case 'warm_amber':
      return `colorbalance=rs=0.04:gs=0.01:bs=-0.03:rm=0.02,vignette=angle='0.58+0.06*sin(t*0.75)':eval=frame`;
    case 'cool_cyan':
      return `colorbalance=rs=-0.02:gs=0.01:bs=0.04:bm=0.02,vignette=angle='0.56+0.05*cos(t*0.70)':eval=frame`;
    case 'cinema_prism':
      return `colorbalance=rs=${(0.03 * dir).toFixed(3)}:bs=${(-0.025 * dir).toFixed(3)},eq=brightness='0.015*sin(t*0.9)':eval=frame`;
    case 'noir_vignette':
      return `eq=contrast=1.05:saturation=0.90,vignette=angle='0.50+0.07*sin(t*0.65)':eval=frame`;
    case 'gold_sweep':
      return `colorbalance=rs=0.045:gs=0.025:bs=-0.03,eq=brightness='0.018*(0.5+0.5*sin(t*0.85))':eval=frame`;
    case 'none_clean':
    default:
      return `vignette=angle='0.64+0.03*sin(t*0.55)':eval=frame`;
  }
}

/**
 * Enforces the 3–5 second visual pacing rule with NON-METRONOMIC varied cut lengths:
 * - Never holds any single visual layer static for > 5.5s (strictly < 6s).
 * - When anchorSecHints (punctuation/word-boundary offsets) are provided, snaps cuts near natural speech pauses.
 * - Otherwise applies deterministic organic rhythm jitter within [minBeatSec, maxHoldSec] instead of equal divisions.
 * - Guarantees beat frames sum strictly to totalFrames.
 */
export function computeDynamicVisualBeats(params: {
  totalFrames: number;
  fps: number;
  maxHoldSec?: number;
  minBeatSec?: number;
  hasSecondaryAsset?: boolean;
  preferTextCard?: boolean;
  seed?: number;
  anchorSecHints?: number[];
  openingFirstBeatKind?: DynamicVisualLayerKind;
  profileBeatRange?: { minSec: number; maxSec: number };
  chapterMode?: 'hook' | 'story' | 'breakdown';
  desiredShotCount?: number;
  preferredShotDurationsSec?: Array<number | undefined>;
}): DynamicVisualBeat[] {
  const fps = Math.max(1, Math.round(params.fps || 30));
  const totalFrames = Math.max(fps, Math.round(params.totalFrames));
  const totalDur = totalFrames / fps;
  const chapterMax = params.chapterMode === 'hook' ? 3.5 : undefined;
  const chapterMin = params.chapterMode === 'hook' ? 2.5 : undefined;
  const maxHoldSec = Math.max(
    3.2,
    Math.min(5.5, params.maxHoldSec ?? chapterMax ?? params.profileBeatRange?.maxSec ?? 5.0)
  );
  const desiredCount =
    typeof params.desiredShotCount === 'number' && Number.isFinite(params.desiredShotCount)
      ? Math.max(1, Math.round(params.desiredShotCount))
      : 1;
  const baseMinBeat = Math.max(
    2.4,
    Math.min(maxHoldSec - 0.3, params.minBeatSec ?? chapterMin ?? params.profileBeatRange?.minSec ?? 2.8)
  );
  const maxBeatsAt215 = Math.max(1, Math.floor(totalDur / 2.15));
  const effectiveDesiredBeats = Math.min(desiredCount, maxBeatsAt215);
  const minBeatSec =
    effectiveDesiredBeats >= 2
      ? Math.max(2.05, Math.min(baseMinBeat, totalDur / effectiveDesiredBeats - 0.08))
      : baseMinBeat;
  const minFrames = Math.max(fps * 2, Math.round(minBeatSec * fps));
  const maxFrames = Math.max(minFrames, Math.round(maxHoldSec * fps));

  if (totalDur <= maxHoldSec + 0.45 && effectiveDesiredBeats <= 1) {
    return [
      {
        beatIndex: 0,
        startFrame: 0,
        endFrame: totalFrames,
        frames: totalFrames,
        durSec: Number((totalFrames / fps).toFixed(4)),
        layerKind: params.openingFirstBeatKind || 'broll_primary',
      },
    ];
  }

  let beatCount = Math.max(effectiveDesiredBeats, Math.ceil(totalDur / maxHoldSec));
  while (beatCount > 1 && Math.floor(totalFrames / beatCount) < minFrames) {
    beatCount--;
  }
  beatCount = Math.max(2, beatCount);

  const layerCycle: DynamicVisualLayerKind[] = params.hasSecondaryAsset
    ? ['broll_primary', 'broll_zoom', 'bold_text_card', 'icon_chart_beat']
    : params.preferTextCard !== false
      ? ['broll_primary', 'bold_text_card', 'broll_zoom', 'icon_chart_beat']
      : ['broll_primary', 'broll_zoom', 'icon_chart_beat', 'bold_text_card'];

  const seed = Math.abs(Math.round(params.seed || 0));
  const anchors = (params.anchorSecHints || [])
    .filter((t) => Number.isFinite(t) && t > 0.5 && t < totalDur - 0.5)
    .map((t) => Math.round(t * fps))
    .sort((a, b) => a - b);

  // Build non-metronomic cut boundaries while guaranteeing every segment fits [minFrames, maxFrames]
  const beats: DynamicVisualBeat[] = [];
  let cursor = 0;

  for (let i = 0; i < beatCount; i++) {
    const remainingBeats = beatCount - i;
    let targetFrames: number;

    if (i === beatCount - 1) {
      targetFrames = totalFrames - cursor;
    } else {
      const remAfterThis = remainingBeats - 1;
      const feasibleMin = Math.max(minFrames, totalFrames - cursor - remAfterThis * maxFrames);
      const feasibleMax = Math.min(maxFrames, totalFrames - cursor - remAfterThis * minFrames);
      const safeLow = Math.min(feasibleMin, feasibleMax);
      const safeHigh = Math.max(feasibleMin, feasibleMax);
      const ideal = Math.round((totalFrames - cursor) / remainingBeats);

      // Prefer a punctuation/word-boundary anchor inside [cursor+safeLow, cursor+safeHigh]
      const anchorCandidates = anchors.filter((f) => f >= cursor + safeLow && f <= cursor + safeHigh);
      const preferredRaw = params.preferredShotDurationsSec?.[i];
      const hasPreferred =
        Array.isArray(params.preferredShotDurationsSec) &&
        params.preferredShotDurationsSec.length >= beatCount &&
        typeof preferredRaw === 'number' &&
        Number.isFinite(preferredRaw) &&
        preferredRaw > 0;
      if (hasPreferred) {
        const prefSum = params.preferredShotDurationsSec!
          .slice(0, beatCount)
          .reduce<number>((sum, d) => sum + (typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : totalDur / beatCount), 0);
        const scaledFrames = prefSum > 0 ? Math.round((preferredRaw / prefSum) * totalFrames) : ideal;
        targetFrames = Math.max(safeLow, Math.min(safeHigh, scaledFrames));
      } else if (anchorCandidates.length > 0) {
        // Choose anchor that introduces natural variation (not always strictly closest to exact midpoint)
        const pick = anchorCandidates[(seed + i) % anchorCandidates.length];
        targetFrames = Math.max(safeLow, Math.min(safeHigh, pick - cursor));
      } else {
        // Deterministic asymmetric organic rhythm swing (alternating brisk vs slightly held beats)
        const swingSpan = Math.max(0, safeHigh - safeLow);
        const rawWave = (((seed * 17 + i * 31) % 100) / 100) - 0.5; // -0.5..+0.5
        const altBias = i % 2 === 0 ? -0.22 : 0.22;
        const jitterFrames = Math.round(swingSpan * Math.max(-0.48, Math.min(0.48, rawWave * 0.72 + altBias)));
        targetFrames = Math.max(safeLow, Math.min(safeHigh, ideal + jitterFrames));
      }
    }

    const layerKind: DynamicVisualLayerKind =
      i === 0
        ? params.openingFirstBeatKind || 'broll_primary'
        : i === 1 && params.hasSecondaryAsset
          ? 'broll_zoom'
          : layerCycle[(i + seed) % layerCycle.length];

    beats.push({
      beatIndex: i,
      startFrame: cursor,
      endFrame: cursor + targetFrames,
      frames: targetFrames,
      durSec: Number((targetFrames / fps).toFixed(4)),
      layerKind,
    });
    cursor += targetFrames;
  }

  return beats;
}

export function mapToXfadeTransition(t: MBTransition | undefined, hookShift: boolean): string {
  if (t === 'wipeleft' || t === 'smoothleft') return 'smoothleft';
  if (t === 'fadeblack' || hookShift) return 'fadeblack';
  return 'fade';
}

export function mapToCinemaXfadeTransition(
  t: MBTransition | undefined,
  hookShift: boolean,
  _sceneIdx = 0
): string {
  if (t === 'smoothleft') return 'smoothleft';
  if (t === 'wipeleft') return 'wipeleft';
  if (t === 'fadeblack') return 'fadeblack';
  if (t === 'dissolve') return 'fade';
  if (hookShift) return 'smoothright';
  return 'fade';
}

export interface SceneXfadeScheduleItem {
  sceneIndex: number;
  clipDurSec: number;
  xfadeOffsetSec: number;
  voiceStartGlobalSec: number;
  voiceEndGlobalSec: number;
  visibleWindowEndSec: number;
  textStartSec: number;
  textEndSec: number;
}

/**
 * Computes exact, zero-drift FFmpeg xfade clip durations and overlay windows.
 *
 * Audio track timeline (`voice_full.wav`):
 *   vox_0 (D0) + pad_0 (P0) + vox_1 (D1) + pad_1 (P1) + ...
 *   So vox_i starts globally at T_i = sum_{k<i} (D_k + P_k).
 *
 * Video xfade timeline:
 *   - Scene 0 has NO leading xfade: dur_0 = D0 + P0, offset_0 = 0, textStart_0 = 0.
 *   - Scene i > 0 starts fading in xfadeDur seconds BEFORE T_i:
 *       offset_i = T_i - xfadeDur
 *       dur_i    = xfadeDur + D_i + P_i
 *       textStart_i = xfadeDur   (so global T = offset_i + textStart_i === T_i EXACTLY!)
 *
 * Provided non-final P_i >= xfadeDur, the next xfade never begins before vox_i finishes
 * speaking, guaranteeing clean syllable endings and zero caption ghosting.
 */
export function computeSceneXfadeSchedule(params: {
  voiceDurationsSec: number[];
  tailPadsSec: number[];
  xfadeDur: number;
  minClipDurSec?: number;
  fps?: number;
}): {
  items: SceneXfadeScheduleItem[];
  totalVisualDurSec: number;
} {
  const count = Math.min(params.voiceDurationsSec.length, params.tailPadsSec.length);
  if (count === 0) {
    return { items: [], totalVisualDurSec: 0 };
  }
  const safeFps = typeof params.fps === 'number' && Number.isFinite(params.fps) && params.fps > 0 ? Math.round(params.fps) : 0;
  const safeXfade = safeFps > 0
    ? Math.max(0, Math.round(params.xfadeDur * safeFps) / safeFps)
    : Math.max(0, Number(params.xfadeDur.toFixed(3)));
  const minClip = Math.max(0.5, params.minClipDurSec ?? 1.5);
  const roundMs = (n: number) => Math.round(n * 1000) / 1000;
  const snapDur = (n: number) => (safeFps > 0 ? Math.round(n * safeFps) / safeFps : roundMs(n));

  const items: SceneXfadeScheduleItem[] = [];
  let globalVoiceCursor = 0;
  let runningXfadeCursor = 0;

  for (let i = 0; i < count; i++) {
    const isFirst = i === 0;
    const isLast = i === count - 1;
    const voiceDur = Math.max(0.1, Number(params.voiceDurationsSec[i]) || 0.1);
    const padDur = Math.max(0, Number(params.tailPadsSec[i]) || 0);
    const leadXfade = isFirst ? 0 : safeXfade;

    const xfadeOffsetSec = isFirst ? 0 : roundMs(snapDur(Math.max(0, runningXfadeCursor - safeXfade)));
    const voiceStartGlobalSec = roundMs(globalVoiceCursor);
    const voiceEndGlobalSec = roundMs(globalVoiceCursor + voiceDur);
    const nextAudioCursor = globalVoiceCursor + voiceDur + padDur;

    let clipDurSec: number;
    if (safeFps > 0 && !isLast) {
      // Snap the cumulative endpoint to the integer frame grid so rounding errors
      // never accumulate across long documentaries or short scenes.
      const targetEndSec = snapDur(nextAudioCursor);
      const exactSpan = targetEndSec - xfadeOffsetSec;
      const minTransitionSafe = Math.max(safeXfade + 0.2, 0.5);
      clipDurSec = roundMs(snapDur(Math.max(minTransitionSafe, exactSpan)));
    } else {
      const rawClipDur = leadXfade + voiceDur + padDur;
      clipDurSec = roundMs(snapDur(Math.max(minClip, rawClipDur)));
    }

    const visibleWindowEndSec = roundMs(
      isLast ? clipDurSec : Math.max(leadXfade + 0.4, clipDurSec - safeXfade)
    );
    const textStartSec = isFirst ? 0 : safeXfade;
    // For continuous custom voiceovers (tailPadSec < xfadeDur), allow the spoken caption
    // to remain until the narration completes instead of disappearing early during xfade.
    const rawTextEnd = isLast
      ? clipDurSec
      : padDur < safeXfade
        ? Math.min(clipDurSec - 0.02, Math.max(visibleWindowEndSec - 0.02, textStartSec + voiceDur))
        : Math.max(textStartSec + 0.4, visibleWindowEndSec - 0.02);
    const textEndSec = roundMs(Math.max(textStartSec + 0.2, rawTextEnd));

    items.push({
      sceneIndex: i,
      clipDurSec,
      xfadeOffsetSec,
      voiceStartGlobalSec,
      voiceEndGlobalSec,
      visibleWindowEndSec,
      textStartSec,
      textEndSec,
    });

    globalVoiceCursor = roundMs(nextAudioCursor);
    runningXfadeCursor = isFirst ? clipDurSec : roundMs(xfadeOffsetSec + clipDurSec);
  }

  const totalVisualDurSec = roundMs(runningXfadeCursor);
  return { items, totalVisualDurSec };
}

/**
 * Mirrors runXfadeChainBatch's exact integer-frame-snapped xfade timeline so upstream filters
 * (like the progress bar track/fill color streams) never guess a shorter duration and clip the Outro.
 */
export function computeXfadeChainOutputDurationSec(
  durationsSec: number[],
  xfadeDur: number,
  fps: number
): number {
  if (!durationsSec.length) return 0;
  const safeFps = Math.max(1, Math.round(fps || 30));
  const snap = (sec: number) => Math.round(Math.max(0, sec) * safeFps) / safeFps;
  let acc = snap(durationsSec[0] || 0);
  for (let i = 1; i < durationsSec.length; i++) {
    const rawOffset = Math.max(0.1, acc - xfadeDur);
    const offset = snap(rawOffset);
    acc = offset + snap(durationsSec[i] || 0);
  }
  return acc;
}

export function computeRenderJobProgress(
  phase: 'queued' | 'voice' | 'scene' | 'mux' | 'done',
  completedCount = 0,
  totalCount = 1
): number {
  const safeTotal = Math.max(1, totalCount);
  const ratio = Math.max(0, Math.min(1, completedCount / safeTotal));
  switch (phase) {
    case 'queued':
      return 2;
    case 'voice':
      return Math.min(35, Math.round(6 + ratio * 29));
    case 'scene':
      return Math.min(84, Math.round(36 + ratio * 48));
    case 'mux':
      return 90;
    case 'done':
      return 100;
  }
}

/**
 * Translates upstream proxy-style codes (502/503/504) into 424 (Failed Dependency)
 * so reverse proxies/Cloud Run never intercept JSON error bodies with HTML 502 pages.
 */
export function sanitizeHttpErrorStatus(rawStatus: number | undefined | null): number {
  if (!rawStatus || !Number.isFinite(rawStatus) || rawStatus < 400 || rawStatus > 599) {
    return 500;
  }
  if (rawStatus === 502 || rawStatus === 503 || rawStatus === 504) {
    return 424;
  }
  return Math.floor(rawStatus);
}

export function isAuthFailureError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = (err as { statusCode?: number; status?: number }).statusCode ?? (err as { status?: number }).status;
  if (status === 401 || status === 403) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /\b(401|403|unauthorized|forbidden|invalid api key)\b/i.test(msg);
}

export function isRetryableTtsError(err: unknown, httpStatus?: number | null): boolean {
  if (isAuthFailureError(err)) return false;
  if (typeof httpStatus === 'number') {
    if (httpStatus === 408 || httpStatus === 429 || httpStatus >= 500) return true;
    if (httpStatus >= 400 && httpStatus < 500) return false;
  }
  const causeCode = (err as { cause?: { code?: string }; code?: string } | null)?.cause?.code
    || (err as { code?: string } | null)?.code
    || '';
  const msg = err instanceof Error ? err.message : String(err);
  if (/^(ENOTFOUND|ERR_INVALID_URL)$/i.test(causeCode) || /ENOTFOUND|getaddrinfo/i.test(msg)) {
    return false;
  }
  if (/timed? out|abort|econnreset|econnrefused|etimedout|socket|fetch failed|network|502|503|504|429/i.test(msg)) {
    return true;
  }
  return false;
}
