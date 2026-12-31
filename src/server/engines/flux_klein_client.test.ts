import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FLUX_QUALITY_SETTINGS,
  applyPromptStyleSuffix,
  normalizeFluxQualityDefaults,
  resolveStylePromptSuffix,
} from './flux_klein_client';

test('normalizeFluxQualityDefaults provides 1344x768 HD 14-step defaults and clamps invalid values', () => {
  const defaults = normalizeFluxQualityDefaults();
  assert.equal(defaults.defaultWidthLandscape, 1344);
  assert.equal(defaults.defaultHeightLandscape, 768);
  assert.equal(defaults.defaultWidthPortrait, 768);
  assert.equal(defaults.defaultHeightPortrait, 1344);
  assert.equal(defaults.defaultSteps, 14);
  assert.equal(defaults.defaultCfg, 1.0);
  assert.equal(defaults.defaultSampler, 'euler');
  assert.equal(defaults.defaultScheduler, 'simple');
  assert.equal(defaults.defaultStylePreset, 'Cinematic 35mm film');

  const clamped = normalizeFluxQualityDefaults({
    defaultWidthLandscape: 1347,
    defaultSteps: 99,
    defaultCfg: 0.1,
    defaultSampler: 'invalid_sampler',
  });
  assert.equal(clamped.defaultWidthLandscape, 1344);
  assert.equal(clamped.defaultSteps, 50);
  assert.equal(clamped.defaultCfg, 0.5);
  assert.equal(clamped.defaultSampler, DEFAULT_FLUX_QUALITY_SETTINGS.defaultSampler);
});

test('resolveStylePromptSuffix honors explicit stylePreset instead of letting override hide it', () => {
  const out = resolveStylePromptSuffix({
    stylePreset: 'Cinematic 35mm film',
    stylePromptOverride: 'archival monochrome wall street trading floor',
    musicEra: '2008_crisis_cold',
  });
  assert.ok(out.includes('cinematic 35mm film photography'));
  assert.ok(out.includes('archival monochrome wall street trading floor'));

  const raw = resolveStylePromptSuffix({
    stylePreset: 'None (raw prompt)',
    stylePromptOverride: 'archival monochrome',
  });
  assert.equal(raw, 'archival monochrome');
});

test('applyPromptStyleSuffix places style before trailing no-text guardrails and avoids double-appending art direction', () => {
  const suffix = 'cinematic 35mm film photography, anamorphic lens';
  const rawWithGuard =
    'Dark marble central bank vault at night, brass teller cages, strictly zero text, no logos, no watermarks';
  const styled = applyPromptStyleSuffix(rawWithGuard, suffix);
  assert.ok(styled.includes(`${suffix}, strictly zero text`), `Expected style before trailing guard, got: ${styled}`);

  const alreadyArtDirected =
    'Wide shot of Mumbai trading floor, Camera & finish: 35mm film documentary photography, strictly zero text';
  assert.equal(applyPromptStyleSuffix(alreadyArtDirected, suffix), alreadyArtDirected);

  const alreadyMatchingSuffix = 'Rain-slicked street, cinematic 35mm film photography, sharp shadows';
  assert.equal(applyPromptStyleSuffix(alreadyMatchingSuffix, suffix), alreadyMatchingSuffix);
});

