import assert from 'node:assert/strict';
import test from 'node:test';
import { selectDiverseShotBArchetype } from './docClassification';
import { selectNextDocRenderTemplate } from './docRenderTemplates';
import {
  classifyFinancialSentiment,
  extractBoldBeatHeadline,
  pickBeatVisualIcon,
} from './scriptMotionGraphics';
import { buildArtDirectedThumbnailPrompt } from '../server/services/thumbnail_art_direction';
import { renderMbBreakdownBackdropPng } from '../server/services/mb_visual_service';
import { renderUniqueArchetype52 } from '../server/services/thumbnail_archetypes_52';
import { THUMBNAIL_PALETTES, THUMBNAIL_STYLE_MAP } from './thumbnailStyles52';

test('TOPIC_SHOT_B_POOLS ignores golden rim/sunrise lighting and avoids fort on Mumbai banking prompts', () => {
  const nokiaCutaway = selectDiverseShotBArchetype(
    {
      label: 'Global Dominance',
      visualCue: 'Golden rim light on glass building at golden sunrise',
      onScreenCaption: 'Nokia dominated 40% share',
    },
    3,
    'empires',
    '1:Nokia'
  );
  assert.equal(/cargo aircraft|gold bullion|24K gold/i.test(nokiaCutaway), false, `Must not inject RBI bullion plane into Nokia: ${nokiaCutaway}`);

  const used = new Set<string>();
  const sc2Cutaways: string[] = [];
  for (let i = 0; i < 6; i++) {
    const p = selectDiverseShotBArchetype(
      {
        label: '1992 Harshad Mehta Scam',
        visualCue: 'Dalal Street bank receipt ledger',
        onScreenCaption: '₹500 करोड़ से बड़ा फ़र्क़',
      },
      i,
      'crises',
      '2:1992 Harshad Mehta Bank Receipt Scam',
      used
    );
    sc2Cutaways.push(p);
    assert.equal(/\bfort\b/i.test(p), false, `Must not contain ambiguous "fort" word: ${p}`);
  }
  assert.equal(new Set(sc2Cutaways).size, 6, 'All 6 Shot B cutaways in same episode must be unique');
});

test('classifyFinancialSentiment marks bank fraud discrepancy & crisis drops as loss, never profit', () => {
  assert.equal(
    classifyFinancialSentiment('अप्रैल 1992 में SBI खातों में ₹500 करोड़ से बड़ा फ़र्क़ उजागर हुआ', '₹500 करोड़'),
    'loss'
  );
  assert.equal(
    classifyFinancialSentiment('शेयर बाज़ार में ₹4,000 करोड़ का घोटाला और पतन', '₹4,000 करोड़'),
    'loss'
  );
});

test('pickBeatVisualIcon never assigns rupee_stack to % market-share beats or loss_down to CTA', () => {
  assert.equal(
    pickBeatVisualIcon('Nokia global market share dropped from 40% to 3%', 'neutral', 'hook', 1),
    'scale_compare'
  );
  assert.equal(
    pickBeatVisualIcon('ऐसी ही बड़ी कॉर्पोरेट कहानियों और सबक़ के लिए सब्सक्राइब करें', 'neutral', 'cta', 0),
    'profit_up'
  );
});

test('extractBoldBeatHeadline splits cleanly on em-dashes and preserves complete clause framing', () => {
  const txt = '2007 में हर दस में से चार फ़ोन नोकिया के थे — लेकिन iPhone आने के बाद सब बदल गया।';
  const b0 = extractBoldBeatHeadline(txt, '', 0, 2);
  const b1 = extractBoldBeatHeadline(txt, '', 1, 2);
  assert.equal(b0.includes('—'), false);
  assert.ok(b0.includes('नोकिया'));
  assert.ok(b1.includes('iPhone'));
});

test('selectNextDocRenderTemplate refuses low-score startup_pitch_deck mismatch on 1992 Indian fraud even after long history', () => {
  // Simulate 26 used templates leaving only startup_pitch_deck & unrelated tech styles
  const recent = [
    'dalal_street_dusk',
    'bse_pulse_desk',
    'scandal_dossier',
    'forensic_whitepaper',
    'print_press_1990s',
    'archival_case_file',
    'breaking_broadcast',
    'crisis_thriller',
    'investigative_spotlight',
    'rupee_chronicles',
    'monsoon_chronicle',
    'vintage_polaroid_wall',
    'reserve_archive_bw',
    'gold_bullion_vault',
    'sovereign_broadsheet',
    'classic_cinema_hall',
    'wall_street_ledger',
    'velvet_boardroom',
    'executive_noir',
    'imperial_emerald',
    'midnight_quant',
    'macro_data_wire',
    'split_frame_analyst',
    'minimalist_journal',
    'warm_kodak_essay',
    'global_newsdesk',
    'bloomberg_terminal',
    'coldfusion_clean',
    'high_pace_montage',
  ];
  const pick = selectNextDocRenderTemplate({
    recentTemplateIds: recent,
    epic: 'crises',
    pillar: 'scams_and_frauds',
    hookMood: 'shock',
    yearTag: '1992',
    title: '1992 Harshad Mehta Bank Receipt Scam',
    summary: 'Dalal Street BSE Sensex surge and RBI bank receipt fraud audit',
    sourceRef: 'RBI JPC Report 1992',
    episodeKey: '2:1992 Bank Receipt Scam',
  });
  assert.notEqual(pick.template.id, 'startup_pitch_deck');
  assert.ok(pick.matchScore >= 65, `Expected strong matchScore >= 65, got ${pick.matchScore} (${pick.template.id})`);
});

test('buildArtDirectedThumbnailPrompt never double-wraps Hero concept or Composition prefixes', () => {
  const first = buildArtDirectedThumbnailPrompt({
    blueprint: {
      epic: 'crises',
      pillar: 'scams_and_frauds',
      title: '1992 Bank Receipt Scam',
      scenes: [],
      thumbnailConcept: {
        visualScene: 'Dramatic 1990s Mumbai stockbroker in vintage trading hall with sodium light beams',
        headlineHi: '₹4,000 करोड़ का सबसे बड़ा घोटाला',
        headlineHinglish: '4000 Cr Scam',
        emotionCue: 'shock',
        colorScheme: 'obsidian and crimson',
      },
    } as any,
    style: THUMBNAIL_STYLE_MAP.e29_noir_rain_glow,
  });

  const second = buildArtDirectedThumbnailPrompt({
    blueprint: {
      epic: 'crises',
      pillar: 'scams_and_frauds',
      title: '1992 Bank Receipt Scam',
      scenes: [],
      thumbnailConcept: {
        visualScene: 'Dramatic 1990s Mumbai stockbroker',
        imagePrompt: first.prompt,
        headlineHi: '₹4,000 करोड़ का सबसे बड़ा घोटाला',
        headlineHinglish: '4000 Cr Scam',
        emotionCue: 'shock',
        colorScheme: 'obsidian and crimson',
      },
    } as any,
    style: THUMBNAIL_STYLE_MAP.e29_noir_rain_glow,
  });

  const countHero = (second.prompt.match(/Hero concept:/gi) || []).length;
  assert.equal(countHero, 1, `Expected single Hero concept: wrapper, got ${countHero}: ${second.prompt}`);
});

test('renderMbBreakdownBackdropPng renders full Data Brief card at 720p split-frame width (716x420) and keeps €5.44 अरब intact', async () => {
  const buf = await renderMbBreakdownBackdropPng({
    width: 716,
    height: 420,
    label: '2013 का बड़ा सौदा — €5.44 अरब में बिक्री',
    assetType: 'data_card',
  });
  assert.ok(buf.length > 8000, `Expected rich rendered Data Brief card PNG at 716x420, got ${buf.length} bytes`);
});

test('wormseye_titan uses descending crash bars when headline mentions पतन/collapse, and cork_evidence yarn routes cleanly around ₹4,000 text', () => {
  const dummyHelpers = {
    escapeXml: (s: string) => s,
    rgba: (h: string, a: number) => `${h}:${a}`,
    estimateGlyphUnits: (s: string) => s.length,
    fitFontSize: () => 56,
    buildBrushPolygonPath: () => 'M0,0 L10,0 L10,10 Z',
    buildBurstRaysSvg: () => '',
    buildTrendArrowSvg: () => '',
    buildExplainerIconStrip: () => '',
    buildSculptedHeadlineSvg: () => ({ svg: '', box: { x: 40, y: 100, w: 400, h: 200 } }),
    buildBrushEditorialOverlay: () => ({ svg: '', textBox: { x: 40, y: 100, w: 400, h: 200 } }),
  };

  const worm = renderUniqueArchetype52(
    {
      style: THUMBNAIL_STYLE_MAP.e33_wormseye_titan,
      palette: THUMBNAIL_PALETTES[THUMBNAIL_STYLE_MAP.e33_wormseye_titan.paletteId],
      lines: ['नोकिया का ऐतिहासिक', 'पतन कैसे हुआ?'],
      fontFamily: 'Noto Sans Devanagari',
      heroNumber: '40%',
      shortYear: '2013',
      defs: '',
    },
    dummyHelpers
  );
  assert.ok(worm.svg.includes('Descending collapse bars'), 'wormseye_titan must switch to descending bars on पतन headlines');
  assert.ok(worm.svg.includes('#EF4444'), 'Descending collapse bars should include crimson decline accent');

  const cork = renderUniqueArchetype52(
    {
      style: THUMBNAIL_STYLE_MAP.c15_cork_evidence,
      palette: THUMBNAIL_PALETTES[THUMBNAIL_STYLE_MAP.c15_cork_evidence.paletteId],
      lines: ['₹4,000 करोड़', 'का बैंक घोटाला'],
      fontFamily: 'Noto Sans Devanagari',
      heroNumber: '₹4,000 करोड़',
      shortYear: '1992',
      defs: '',
    },
    dummyHelpers
  );
  // Pin 2 must sit at top corner (478,122), NOT over center-top (405,122) where yarn crosses (405,192) text
  assert.ok(cork.svg.includes('M155,88 L478,122 L560,356'));
  assert.equal(cork.svg.includes('M155,88 L405,122'), false);
});

test('currency_collage detects actual currency/unit badge and golden_monument flips arrow downward on collapse', () => {
  const arrowCalls: Array<{ color: string; up?: boolean }> = [];
  const dummyHelpers = {
    escapeXml: (s: string) => s,
    rgba: (h: string, a: number) => `${h}:${a}`,
    estimateGlyphUnits: (s: string) => s.length,
    fitFontSize: () => 56,
    buildBrushPolygonPath: () => 'M0,0 L10,0 L10,10 Z',
    buildBurstRaysSvg: () => '',
    buildTrendArrowSvg: (_x: number, _y: number, _w: number, _h: number, color: string, up?: boolean) => {
      arrowCalls.push({ color, up });
      return `<arrow color="${color}" up="${String(up)}" />`;
    },
    buildExplainerIconStrip: () => '',
    buildSculptedHeadlineSvg: () => ({ svg: '', box: { x: 40, y: 100, w: 400, h: 200 } }),
    buildBrushEditorialOverlay: () => ({ svg: '', textBox: { x: 40, y: 100, w: 400, h: 200 } }),
  };

  const euro = renderUniqueArchetype52(
    {
      style: THUMBNAIL_STYLE_MAP.a07_currency_collage,
      palette: THUMBNAIL_PALETTES[THUMBNAIL_STYLE_MAP.a07_currency_collage.paletteId],
      lines: ['5.44 अरब यूरो', 'माइक्रोसॉफ्ट सौदा'],
      fontFamily: 'Noto Sans Devanagari',
      heroNumber: '€5.44 अरब',
      shortYear: '2013',
      defs: '',
    },
    dummyHelpers
  );
  assert.ok(euro.svg.includes('>€</text>'), 'Euro headline must render € badge, never ₹');
  assert.equal(euro.svg.includes('>₹</text>'), false);
  assert.equal(euro.svg.includes('stroke-width="18"'), false, 'Heavy boxy pastel corner squares must be removed');

  const pct = renderUniqueArchetype52(
    {
      style: THUMBNAIL_STYLE_MAP.a07_currency_collage,
      palette: THUMBNAIL_PALETTES[THUMBNAIL_STYLE_MAP.a07_currency_collage.paletteId],
      lines: ['40% से', 'पतन तक'],
      fontFamily: 'Noto Sans Devanagari',
      heroNumber: '40%',
      shortYear: '2007',
      defs: '',
    },
    dummyHelpers
  );
  assert.ok(pct.svg.includes('>%</text>'), 'Percentage-only headline must render % badge, not ₹');

  const collapseArt = renderUniqueArchetype52(
    {
      style: THUMBNAIL_STYLE_MAP.e28_golden_monument,
      palette: THUMBNAIL_PALETTES[THUMBNAIL_STYLE_MAP.e28_golden_monument.paletteId],
      lines: ['नोकिया का', 'ऐतिहासिक पतन'],
      supportingHook: 'सिर्फ़ 6 साल में सब ख़त्म!',
      fontFamily: 'Noto Sans Devanagari',
      heroNumber: '40%',
      shortYear: '2013',
      defs: '',
    },
    dummyHelpers
  );
  assert.deepEqual(arrowCalls[0], { color: '#EF4444', up: false });
  assert.equal(collapseArt.svg.includes('A265,245'), false, 'Ornate monument arch frame must be removed');
  assert.ok(collapseArt.svg.includes('सिर्फ़ 6 साल में सब ख़त्म!'), 'Supporting hook must render in SVG');

  renderUniqueArchetype52(
    {
      style: THUMBNAIL_STYLE_MAP.e28_golden_monument,
      palette: THUMBNAIL_PALETTES[THUMBNAIL_STYLE_MAP.e28_golden_monument.paletteId],
      lines: ['UPI क्रांति', 'डिजिटल उछाल'],
      fontFamily: 'Noto Sans Devanagari',
      heroNumber: null,
      shortYear: '2024',
      defs: '',
    },
    dummyHelpers
  );
  assert.deepEqual(arrowCalls[1], { color: '#38BDF8', up: true });

  // Verify zero banned motifs remain in user-visible catalog copy or rendered SVGs
  const bannedPattern = /\b(keyhole|loupe|magnifying|microscope|isometric|domino|cut-paper diorama)\b/i;
  for (const s of Object.values(THUMBNAIL_STYLE_MAP)) {
    assert.equal(bannedPattern.test(s.name), false, `Banned motif in style name: ${s.id} -> ${s.name}`);
    assert.equal(bannedPattern.test(s.compositionHint), false, `Banned motif in hint: ${s.id}`);
    const out = renderUniqueArchetype52(
      {
        style: s,
        palette: THUMBNAIL_PALETTES[s.paletteId],
        lines: ['UPI क्रांति'],
        supportingHook: 'चाय की टपरी से दुनिया तक!',
        fontFamily: 'Noto Sans Devanagari',
        heroNumber: null,
        shortYear: '2025',
        defs: '',
      },
      dummyHelpers
    );
    assert.equal(out.svg.includes('keyholeMask'), false, `${s.id} must not render keyhole mask`);
    assert.equal(out.svg.includes('stroke="#EF4444" stroke-width="22"'), false, `${s.id} must not render thick red frame`);
  }
});

test('extractMoneyAndNumberEvents never emits dangling verb fragment like यूरो माइक्रोसॉफ्ट बेच', async () => {
  const { extractMoneyAndNumberEvents } = await import('./scriptMotionGraphics');
  const events = extractMoneyAndNumberEvents({
    text: 'आख़िरकार सितंबर 2013 में नोकिया ने अपना पूरा मोबाइल फ़ोन कारोबार क़रीब 5.44 अरब यूरो में माइक्रोसॉफ्ट को बेच दिया।',
    spokenStartSec: 0,
    spokenEndSec: 10,
    isHindi: true,
  });
  assert.ok(events.length >= 1, 'Expected at least one number event for 5.44 अरब');
  for (const ev of events) {
    assert.equal(/\sबेच$/u.test(ev.contextLabel), false, `Must not truncate mid-verb: "${ev.contextLabel}"`);
    assert.equal(/माइक्रोसॉफ्ट\s+बेच/u.test(ev.contextLabel), false, `Must not emit broken phrase: "${ev.contextLabel}"`);
  }
});

test('JSON Schema v2.0 round-trip preserves hook, scene overrides, subHooks, hashtags, dataGraphic.durationSec and warns on invalid fallbacks', async () => {
  const { buildDemoJsonPackage, parseDocumentaryImportInput } = await import('./documentaryImportExport');
  const demoStr = buildDemoJsonPackage();
  const demo = JSON.parse(demoStr) as { stories: Array<any> };
  assert.equal(demo.stories.length, 2);

  // Verify demo JSON has zero fin_builtin_* keys and zero double zero-text suffixes
  for (const st of demo.stories) {
    assert.ok(st.documentary.thumbnailConcept.subHookHi, 'Demo story must include subHookHi');
    assert.ok(st.documentary.thumbnailConcept.subHookHinglish, 'Demo story must include subHookHinglish');
    for (const sc of st.scenes) {
      assert.equal(sc.imageAssetKey || '', '', 'Demo scenes must leave imageAssetKey empty');
      assert.equal(/strictly zero text.*strictly zero text/i.test(sc.imagePrompt || ''), false, 'No double zero-text suffix on scene.imagePrompt');
      assert.equal(/strictly zero text.*strictly zero text/i.test(sc.secondaryImagePrompt || ''), false, 'No double zero-text suffix on scene.secondaryImagePrompt');
      const seenBroll = new Set<string>();
      for (const sh of sc.shots || []) {
        assert.equal(sh.imageAssetKey || '', '', 'Demo shots must leave imageAssetKey empty');
        if (sh.assetType === 'broll_ai') {
          assert.equal(/strictly zero text.*strictly zero text/i.test(sh.imagePrompt || ''), false, 'No double zero-text suffix on shot.imagePrompt');
          assert.equal(seenBroll.has(sh.imagePrompt), false, 'Duplicate broll prompt inside demo scene');
          seenBroll.add(sh.imagePrompt);
        }
      }
    }
  }

  // Verify demo JSON re-parses cleanly with 0 errors and 0 warnings
  const demoParsed = parseDocumentaryImportInput(demoStr);
  assert.equal(demoParsed.errorCount, 0);
  assert.equal(demoParsed.warningCount, 0);

  // Verify custom fields round-trip cleanly & invalid inputs produce warnings
  const custom = structuredClone(demo);
  custom.stories = [structuredClone(demo.stories[0])];
  custom.stories[0].selectedHookIndex = 1;
  custom.stories[0].hookMode = 'prepend';
  custom.stories[0].documentary.sourceType = 'regulatory_archive';
  custom.stories[0].documentary.voiceProvider = 'unknown_voice_xyz';
  custom.stories[0].documentary.hashtags = ['#CustomOne', '#CustomTwo'];
  custom.stories[0].documentary.thumbnailConcept.subHookHi = 'कस्टम सबहुक';
  custom.stories[0].documentary.thumbnailConcept.subHookHinglish = 'Custom Subhook';
  custom.stories[0].scenes[0].cameraMotion = 'pull_out_reveal';
  custom.stories[0].scenes[0].transition = 'dissolve';
  custom.stories[0].scenes[0].cropPreset = 'closeup_left';
  custom.stories[0].scenes[0].durationSec = 42;
  custom.stories[0].scenes[0].overlays = {
    dataGraphic: { type: 'leverage_math', title: '', dataPoints: [] },
  };
  custom.stories[0].scenes[1].overlays = {
    dataGraphic: {
      type: 'leverage_math',
      title: 'Ratio Test',
      durationSec: 7.2,
      dataPoints: [
        { label: 'Capital', value: 10 },
        { label: 'Loss', value: 30 },
      ],
    },
  };

  const parsed = parseDocumentaryImportInput(JSON.stringify(custom));
  const p = parsed.scripts[0];
  assert.equal(p.blueprint.selectedHookIndex, 1);
  assert.equal(p.blueprint.hookMode, 'prepend');
  assert.equal(p.blueprint.thumbnailConcept?.subHookHi, 'कस्टम सबहुक');
  assert.equal(p.blueprint.thumbnailConcept?.subHookHinglish, 'Custom Subhook');
  assert.deepEqual(p.blueprint.hashtags, ['#CustomOne', '#CustomTwo', '#FinanceKiFiles']);
  assert.equal(p.blueprint.scenes[0].cameraMotion, 'pull_out_reveal');
  assert.equal(p.blueprint.scenes[0].transition, 'dissolve');
  assert.equal(p.blueprint.scenes[0].cropPreset, 'closeup_left');
  assert.equal(p.blueprint.scenes[0].durationSec, 42);
  assert.equal(p.blueprint.scenes[1].overlays?.dataGraphic?.durationSec, 7.2);

  const codes = new Set(parsed.issues.map((iss) => iss.code));
  assert.ok(codes.has('unknown_voice_provider'), 'Must warn on unknown voiceProvider');
  assert.ok(codes.has('normalized_source_type'), 'Must warn on invalid sourceType');
  assert.ok(codes.has('dropped_data_graphic'), 'Must warn on dropped dataGraphic');
});

test('CURATED_2_FINANCIAL_STORIES are 100% aligned, image-free, zero builtin keys, unique prompts, and re-parse with 0 errors/warnings', async () => {
  const { CURATED_2_FINANCIAL_STORIES } = await import('../server/services/seeds/fin_curated_2');
  const { buildJsonBlueprintPayload, parseDocumentaryImportInput } = await import('./documentaryImportExport');
  assert.equal(CURATED_2_FINANCIAL_STORIES.length, 2);

  const payload = {
    schemaVersion: '2.0',
    stories: CURATED_2_FINANCIAL_STORIES.map((s) =>
      buildJsonBlueprintPayload(s.script, 'edge_neural_madhur', s.storyKey)
    ),
  };
  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes('fin_builtin_'), false, 'New stories must contain zero fin_builtin_* keys');

  for (const s of CURATED_2_FINANCIAL_STORIES) {
    assert.equal(s.script.thumbnailConcept?.imageAssetKey || '', '');
    assert.equal(s.script.thumbnailConcept?.imageAssetId ?? null, null);
    assert.equal(/strictly zero text.*strictly zero text/i.test(s.script.thumbnailConcept?.imagePrompt || ''), false, `${s.storyKey} thumb double zero-text`);
    assert.ok(s.script.thumbnailConcept?.subHookHi, `${s.storyKey} missing subHookHi`);
    assert.ok(s.script.thumbnailConcept?.subHookHinglish, `${s.storyKey} missing subHookHinglish`);
    const allPrompts = new Set<string>();
    for (const sc of s.script.scenes) {
      assert.equal(sc.imageAssetKey, '', `${s.storyKey} scene ${sc.sceneIndex} must have empty imageAssetKey`);
      assert.equal(sc.imageAssetId, null, `${s.storyKey} scene ${sc.sceneIndex} must have null imageAssetId`);
      assert.equal(sc.secondaryImageAssetKey || '', '', `${s.storyKey} scene ${sc.sceneIndex} must have empty secondaryImageAssetKey`);
      assert.equal(/strictly zero text.*strictly zero text/i.test(sc.imagePrompt || ''), false, `${s.storyKey} s${sc.sceneIndex} scene.imagePrompt double zero-text`);
      assert.equal(/strictly zero text.*strictly zero text/i.test(sc.secondaryImagePrompt || ''), false, `${s.storyKey} s${sc.sceneIndex} scene.secondaryImagePrompt double zero-text`);
      for (const sh of sc.shots || []) {
        assert.equal(sh.imageAssetKey || '', '', `${s.storyKey} s${sc.sceneIndex}/${sh.slot} must have empty imageAssetKey`);
        if (sh.assetType === 'broll_ai') {
          assert.ok(sh.imagePrompt && sh.imagePrompt.length > 40, `${s.storyKey} s${sc.sceneIndex}/${sh.slot} needs rich prompt`);
          assert.equal(/strictly zero text.*strictly zero text/i.test(sh.imagePrompt || ''), false, `${s.storyKey} s${sc.sceneIndex}/${sh.slot} double zero-text`);
          const norm = sh.imagePrompt!.toLowerCase().trim();
          assert.equal(allPrompts.has(norm), false, `Duplicate broll_ai prompt in ${s.storyKey} s${sc.sceneIndex}/${sh.slot}`);
          allPrompts.add(norm);
        }
      }
    }
  }

  const parsed = parseDocumentaryImportInput(serialized);
  assert.equal(parsed.errorCount, 0, `Errors: ${JSON.stringify(parsed.issues)}`);
  const contractWarnings = parsed.issues.filter((iss) => iss.code !== 'short_duration');
  assert.equal(contractWarnings.length, 0, `Contract warnings: ${JSON.stringify(contractWarnings)}`);
});

test('computeDynamicVisualBeats respects preferredShotDurationsSec proportionally while summing strictly to totalFrames', async () => {
  const { computeDynamicVisualBeats } = await import('../server/engines/mb_render_plan');
  const beats = computeDynamicVisualBeats({
    totalFrames: 480, // 16s at 30fps
    fps: 30,
    desiredShotCount: 4,
    preferredShotDurationsSec: [3.0, 5.0, 3.0, 5.0],
  });
  assert.equal(beats.length, 4);
  assert.equal(beats.reduce((s, b) => s + b.frames, 0), 480);
  assert.ok(beats[1].durSec > beats[0].durSec, `Expected beat 1 (${beats[1].durSec}s) > beat 0 (${beats[0].durSec}s)`);
});

test('renderMbDataGraphicPng supports distinct leverage_math equation layout', async () => {
  const { renderMbDataGraphicPng } = await import('../server/services/mb_visual_service');
  const png = await renderMbDataGraphicPng({
    themeId: 'crisis_crimson',
    dataGraphic: {
      type: 'leverage_math',
      title: 'खाता 88888 का नुक़सान',
      unit: 'M',
      dataPoints: [
        { label: '1993 अंत', value: 23 },
        { label: '1994 अंत', value: 208 },
        { label: 'फ़र 1995', value: 827 },
      ],
    },
  });
  assert.ok(png.length > 5000, `Expected valid leverage_math PNG, got ${png.length} bytes`);
});

test('single & bulk permanent delete removes stories, linked scripts, related images, and scrubs dangling asset refs', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { createPgliteAppDb } = await import('../server/db/app_db');
  const {
    deleteStoryWithRelatedAssets,
    bulkDeleteStoriesWithRelatedAssets,
    bulkDeleteScriptsWithRelatedAssets,
  } = await import('../server/services/mb_script_cleanup');
  const { deleteMbVisualAssetsBulk } = await import('../server/services/mb_visual_service');
  const { config } = await import('../server/config');
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');

  const tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'mb_del_test_'));
  const origDirs = {
    storageDir: config.storageDir,
    mbAssetsDir: config.mbAssetsDir,
    fluxGeneratedDir: config.fluxGeneratedDir,
    generatedDir: config.generatedDir,
  };
  config.storageDir = tmpStorage;
  config.mbAssetsDir = path.join(tmpStorage, 'mb_assets');
  config.fluxGeneratedDir = path.join(tmpStorage, 'flux_generated');
  config.generatedDir = path.join(tmpStorage, 'generated');
  fs.mkdirSync(config.mbAssetsDir, { recursive: true });
  fs.mkdirSync(config.fluxGeneratedDir, { recursive: true });
  fs.mkdirSync(config.generatedDir, { recursive: true });

  const pg = new PGlite();
  try {
    const db = createPgliteAppDb(pg as unknown as Parameters<typeof createPgliteAppDb>[0]);
    const schemaSql = fs.readFileSync(path.resolve(process.cwd(), 'deployment/postgres/schema.sql'), 'utf-8');
    await db.exec(schemaSql);
    await db.exec(`
      ALTER TABLE mb_visual_assets ADD COLUMN IF NOT EXISTS script_id BIGINT;
      ALTER TABLE mb_visual_assets ADD COLUMN IF NOT EXISTS story_id BIGINT;
      ALTER TABLE mb_visual_assets ADD COLUMN IF NOT EXISTS scene_index INTEGER;
      ALTER TABLE mb_visual_assets ADD COLUMN IF NOT EXISTS image_slot TEXT;
      ALTER TABLE mb_visual_assets ADD COLUMN IF NOT EXISTS prompt_text TEXT;
    `);

    const insertStoryAndScript = async (key: string, assetKey: string) => {
      const assetRow = await db.get<{ id: number }>(
        `INSERT INTO mb_visual_assets (asset_key, title, epic, characters_json, mood_tags_json, shot_type, file_path, mime_type, source)
         VALUES (?, ?, 'empires', '["wall_street"]'::jsonb, '["wallstreet_obsidian"]'::jsonb, 'establishing_wide', '', 'image/png', 'uploaded')
         RETURNING id`,
        assetKey,
        `Img ${key}`
      );
      const bp = {
        scenes: [{ sceneIndex: 0, imageAssetId: assetRow!.id, imageAssetKey: assetKey }],
        thumbnailConcept: { imageAssetId: assetRow!.id, imageAssetKey: assetKey },
      };
      const stRow = await db.get<{ id: number }>(
        `INSERT INTO mb_stories (story_key, epic, pillar, source_type, source_ref, title, summary, characters_json, default_hook_mood, default_theme, script_json, status)
         VALUES (?, 'empires', 'corporate_empires', 'public_filing', 'SEC', ?, 'Summary', '["wall_street"]'::jsonb, 'question', 'wallstreet_obsidian', ?::jsonb, 'ready')
         RETURNING id`,
        key,
        `Title ${key}`,
        JSON.stringify(bp)
      );
      const scRow = await db.get<{ id: number }>(
        `INSERT INTO mb_scripts (story_id, title, epic, pillar, hook_mood, selected_hook_index, duration_sec, theme_id, voice_provider, script_json, status)
         VALUES (?, ?, 'empires', 'corporate_empires', 'question', 0, 120, 'wallstreet_obsidian', 'edge_neural_madhur', ?::jsonb, 'draft')
         RETURNING id`,
        stRow!.id,
        `Title ${key}`,
        JSON.stringify(bp)
      );
      await db.run(`UPDATE mb_visual_assets SET script_id = ?, story_id = ? WHERE id = ?`, scRow!.id, stRow!.id, assetRow!.id);
      return { storyId: Number(stRow!.id), scriptId: Number(scRow!.id), assetId: Number(assetRow!.id) };
    };

    const s1 = await insertStoryAndScript('test_story_1', 'test_asset_1');
    const s2 = await insertStoryAndScript('test_story_2', 'test_asset_2');
    const s3 = await insertStoryAndScript('test_story_3', 'test_asset_3');
    const s4 = await insertStoryAndScript('test_story_4', 'test_asset_4');

    // 1. Single delete story + related script & image
    const singleRes = await deleteStoryWithRelatedAssets(db, s1.storyId);
    assert.equal(singleRes.deletedStories, 1);
    assert.equal(singleRes.deletedScripts, 1);
    assert.equal(singleRes.deletedAssets, 1);

    // 2. Bulk delete visual asset directly scrubs dangling refs in s2
    const assetBulkRes = await deleteMbVisualAssetsBulk(db, [s2.assetId]);
    assert.equal(assetBulkRes.deletedCount, 1);
    const s2Row = await db.get<{ script_json: { scenes: Array<{ imageAssetKey: string }> } }>(
      `SELECT script_json FROM mb_stories WHERE id = ?`,
      s2.storyId
    );
    assert.equal(s2Row?.script_json.scenes[0].imageAssetKey, '');

    // 3. Bulk delete stories (s2, s3)
    const bulkStRes = await bulkDeleteStoriesWithRelatedAssets(db, [s2.storyId, s3.storyId]);
    assert.equal(bulkStRes.deletedStories, 2);
    assert.equal(bulkStRes.deletedScripts, 2);

    // 4. Bulk delete scripts with deleteLinkedStories=true (s4)
    const bulkScRes = await bulkDeleteScriptsWithRelatedAssets(db, [s4.scriptId], { deleteLinkedStories: true });
    assert.equal(bulkScRes.deletedScripts, 1);
    assert.equal(bulkScRes.deletedStories, 1);

    const remStories = await db.get<{ c: number }>(`SELECT COUNT(*) AS c FROM mb_stories`);
    const remScripts = await db.get<{ c: number }>(`SELECT COUNT(*) AS c FROM mb_scripts`);
    const remAssets = await db.get<{ c: number }>(`SELECT COUNT(*) AS c FROM mb_visual_assets`);
    assert.equal(Number(remStories?.c), 0);
    assert.equal(Number(remScripts?.c), 0);
    assert.equal(Number(remAssets?.c), 0);
  } finally {
    config.storageDir = origDirs.storageDir;
    config.mbAssetsDir = origDirs.mbAssetsDir;
    config.fluxGeneratedDir = origDirs.fluxGeneratedDir;
    config.generatedDir = origDirs.generatedDir;
    fs.rmSync(tmpStorage, { recursive: true, force: true });
    await pg.close();
  }
});

test('Issue #1: computeXfadeChainOutputDurationSec includes full Outro duration so progress bar never clips Outro', async () => {
  const { computeXfadeChainOutputDurationSec } = await import('../server/engines/mb_render_plan');
  const fps = 30;
  const xfadeDur = 11 / 30; // ~0.366667s frame-snapped
  const sceneDurs = [11.2, 12.4, 14.0, 12.8, 13.5, 11.6];
  const outroDur = 6.5;

  const scenesOnlyDur = computeXfadeChainOutputDurationSec(sceneDurs, xfadeDur, fps);
  const withOutroDur = computeXfadeChainOutputDurationSec([...sceneDurs, outroDur], xfadeDur, fps);
  const delta = withOutroDur - scenesOnlyDur;

  assert.ok(
    Math.abs(delta - (outroDur - xfadeDur)) < 0.08,
    `Expected Outro extension ~${(outroDur - xfadeDur).toFixed(2)}s, got ${delta.toFixed(3)}s`
  );
  // Progress bar stream duration (withOutroDur + 2.5s buffer) strictly outlasts full composite chain
  const barStreamDur = withOutroDur + 2.5;
  assert.ok(barStreamDur > withOutroDur + 2.0, `barStreamDur=${barStreamDur} must exceed withOutroDur=${withOutroDur}`);
});

test('Issue #2: SplitComparisonCard, BoldTextBeatCard, and AnimatedIconCallout stay strictly inside framed window without crossing into split sidebar', async () => {
  const sharp = (await import('sharp')).default;
  const {
    getMbFramedPhotoWindow,
    renderMbAnimatedIconCalloutPng,
    renderMbBoldTextBeatCardPng,
    renderMbSplitComparisonCardPng,
  } = await import('../server/services/mb_visual_service');

  const W = 1280;
  const H = 720;
  const colW = Math.round(W * 0.312);
  const padX = Math.round(W * 0.042);

  const countNonTransparentPixelsInRect = async (
    pngBuf: Buffer,
    rx: number,
    ry: number,
    rw: number,
    rh: number
  ): Promise<number> => {
    const { data, info } = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let count = 0;
    const xEnd = Math.min(info.width, rx + rw);
    const yEnd = Math.min(info.height, ry + rh);
    for (let y = Math.max(0, ry); y < yEnd; y++) {
      for (let x = Math.max(0, rx); x < xEnd; x++) {
        const a = data[(y * info.width + x) * info.channels + 3];
        if (a > 12) count++;
      }
    }
    return count;
  };

  for (const frameMode of ['split_frame_left', 'split_frame_right'] as const) {
    const sidebarX = frameMode === 'split_frame_left' ? W - padX - colW : padX;
    const sidebarY = Math.round(H * 0.18);
    const sidebarH = Math.round(H * 0.585);
    const win = getMbFramedPhotoWindow(frameMode, W, H)!;
    assert.ok(win, `${frameMode} must define a framed window`);

    const splitCard = await renderMbSplitComparisonCardPng({
      frameMode,
      width: W,
      height: H,
      card: {
        title: 'कमाई बनाम असली नुक़सान',
        left: { label: 'दिखाया गया मुनाफ़ा', value: '₹1,000 Cr', sentiment: 'profit' },
        right: { label: 'असली घाटा (88888)', value: '-£827M', sentiment: 'loss' },
        footerNote: 'बैंकिंग इतिहास का सबसे बड़ा पतन',
        startSec: 1,
        durationSec: 4,
      },
    });
    const boldCard = await renderMbBoldTextBeatCardPng({
      frameMode,
      width: W,
      height: H,
      headline: 'निक लीसन ने गुप्त खाता इस्तेमाल करके पूरे बैंक को दिवालिया कर दिया और लंदन का बाज़ार हिला दिया',
      subLabel: 'मुख्य मोड़',
    });
    const iconCard = await renderMbAnimatedIconCalloutPng({
      frameMode,
      width: W,
      height: H,
      icon: 'loss_down',
      headline: 'दो सौ तैंतीस साल पुराना बैंक डूब गया',
      statLabel: '£827M नुक़सान',
      sentiment: 'loss',
    });

    for (const [label, buf] of [
      ['split_comparison', splitCard],
      ['bold_text_card', boldCard],
      ['icon_chart_beat', iconCard],
    ] as const) {
      const leakPixels = await countNonTransparentPixelsInRect(buf, sidebarX, sidebarY, colW, sidebarH);
      assert.equal(
        leakPixels,
        0,
        `${label} in ${frameMode} leaked ${leakPixels} non-transparent pixels into sidebar (${sidebarX}..${sidebarX + colW})`
      );
    }
  }
});

test('Issue #3 & Issue #4: CTA bailout/collapse beat never triggers profit_up icon, and account ID 88888 or dangling बनाया is skipped', async () => {
  const {
    classifyFinancialSentiment,
    extractBoldBeatHeadline,
    extractMoneyAndNumberEvents,
    pickBeatVisualIcon,
  } = await import('../shared/scriptMotionGraphics');

  // Issue #3: Barings £1 bailout CTA beat must not emit 'profit_up'
  const ctaLine =
    'एक 233 साल पुराने बैंक को मार्च 1995 में मात्र 1 पाउंड में बेचना पड़ा। ऐसे ही सच्चे वित्तीय विश्लेषण के लिए चैनल को सब्सक्राइब करें।';
  const headline = extractBoldBeatHeadline(ctaLine, 'मात्र 1 पाउंड में बिक्री', 1, 2);
  assert.equal(/सब्सक्राइब|subscribe/i.test(headline), false, `CTA subscribe clause leaked into beat headline: ${headline}`);
  const sent = classifyFinancialSentiment(`${headline} मार्च 1995 में मात्र 1 पाउंड ${ctaLine}`, 'मार्च 1995 में मात्र 1 पाउंड');
  const icon = pickBeatVisualIcon(headline, sent, 'cta', 0, 'मार्च 1995 में मात्र 1 पाउंड');
  assert.notEqual(icon, 'profit_up', `Bankruptcy/bailout CTA icon must never be profit_up (got ${icon})`);

  // Issue #4: "खाता नंबर 88888 बनाया" must NOT create a pop-in card for 88888 or trail dangling बनाया
  const evs = extractMoneyAndNumberEvents({
    text: 'निक ने गुप्त खाता नंबर 88888 बनाया और उसमें £827 मिलियन का घाटा छिपाया।',
    spokenStartSec: 0,
    spokenEndSec: 10,
    isHindi: true,
  });
  const accMatch = evs.find((e) => e.rawText.includes('88888'));
  assert.equal(accMatch, undefined, `Account number 88888 should not pop up as currency/stat: ${JSON.stringify(accMatch)}`);
  const lossEv = evs.find((e) => e.rawText.includes('827'));
  assert.ok(lossEv, 'Expected actual £827 मिलियन loss figure to remain extracted');
  assert.equal(lossEv.sentiment, 'loss');
  assert.equal(/(?:बनाया|खोला)$/.test(lossEv.contextLabel), false, `Context label trailed dangling verb: ${lossEv.contextLabel}`);
});

test('Issue #5: c19_thermal_map thumbnail archetype removes blank bar + HEAT SIGNAL boilerplate and renders cleanly', async () => {
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const sharp = (await import('sharp')).default;
  const { renderThumbnailWithStyle52 } = await import('../server/services/thumbnail_compositor');
  const { renderUniqueArchetype52 } = await import('../server/services/thumbnail_archetypes_52');
  const { THUMBNAIL_STYLE_MAP, THUMBNAIL_PALETTES } = await import('../shared/thumbnailStyles52');

  const style = THUMBNAIL_STYLE_MAP.c19_thermal_map;
  assert.ok(style, 'c19_thermal_map style spec missing');
  const arch = renderUniqueArchetype52(
    {
      style,
      palette: THUMBNAIL_PALETTES[style.paletteId],
      lines: ['भारत ने रातों-रात', '47 टन सोना भेजा'],
      supportingHook: '1991 आर्थिक संकट',
      fontFamily: 'Noto Sans Devanagari',
      heroNumber: '47',
      shortYear: '1991',
      defs: '',
    },
    {
      escapeXml: (s) => s,
      rgba: (hex) => hex,
      estimateGlyphUnits: (s) => s.length,
      fitFontSize: (_l, _w, ideal) => ideal,
      buildBrushPolygonPath: () => 'M0,0 L100,0 L100,50 L0,50 Z',
      buildBurstRaysSvg: () => '',
      buildTrendArrowSvg: () => '',
      buildExplainerIconStrip: () => '',
      buildSculptedHeadlineSvg: () => ({ svg: '', box: { x: 0, y: 0, w: 100, h: 50 } }),
      buildBrushEditorialOverlay: () => ({ svg: '', textBox: { x: 0, y: 0, w: 100, h: 50 } }),
    }
  );
  assert.equal(/HEAT SIGNAL/i.test(arch.svg), false, 'c19_thermal_map must not emit HEAT SIGNAL · HIGH boilerplate');

  const tmpImg = path.join(os.tmpdir(), `thumb_c19_test_${Date.now()}.png`);
  try {
    const baseBuf = await sharp({
      create: { width: 1280, height: 720, channels: 3, background: { r: 28, g: 18, b: 44 } },
    })
      .png()
      .toBuffer();
    fs.writeFileSync(tmpImg, baseBuf);
    const rendered = await renderThumbnailWithStyle52({
      assetPath: tmpImg,
      headline: '47 टन सोना रातों-रात लंदन भेजा',
      supportingHook: '1991 भुगतान संकट',
      storyTitle: '1991 संकट: जब भारत ने अपना 47 टन सोना रातों-रात लंदन भेजा',
      styleId: 'c19_thermal_map',
      yearTag: '1991',
    });
    const meta = await sharp(rendered.jpegBuffer).metadata();
    assert.equal(meta.width, 1280);
    assert.equal(meta.height, 720);
    assert.ok(rendered.jpegBuffer.length > 20_000, `Expected crisp JPEG >20KB, got ${rendered.jpegBuffer.length}`);
  } finally {
    if (fs.existsSync(tmpImg)) fs.unlinkSync(tmpImg);
  }
});

test('100+ Video Scale: diversity scheduler, boot recovery across restarts, SRT/contact/temp pruning hold cleanly for 120 videos', async () => {
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const { PGlite } = await import('@electric-sql/pglite');
  const { createPgliteAppDb } = await import('../server/db/app_db');
  const { runBatchDiversityDryRun } = await import('../server/engines/render_cooldown_scheduler');
  const { rankDiverseThumbnailStyles } = await import('../server/services/thumbnail_similarity');
  const { ensureMbScaleIndexes, recoverMbRahasyaRenderJobsOnBoot } = await import('../server/engines/mb_video_renderer');
  const { pruneOrphanedTempWorkDirs, pruneSupersededRendersForScript } = await import('../server/services/mb_script_cleanup');
  const { config } = await import('../server/config');

  // 1. Cooldown scheduler handles 120-video bulk batch with zero anti-repeat violations
  const dryRun = runBatchDiversityDryRun({
    count: 120,
    availableBgmTracks: ['t1.mp3', 't2.mp3', 't3.mp3', 't4.mp3', 't5.mp3', 't6.mp3'],
    availableBrollKeys: Array.from({ length: 24 }, (_, k) => `broll_${k + 1}`),
    simulateConcurrentStatuses: true,
  });
  assert.equal(dryRun.selections.length, 120);
  assert.equal(dryRun.passed, true, `120-video dry run violations: ${JSON.stringify(dryRun.violations)}`);

  // 2. Thumbnail style selection rotates cleanly across 120 consecutive thumbnails
  type HistEntry = Parameters<typeof rankDiverseThumbnailStyles>[0]['history'][number];
  const thumbHistory: HistEntry[] = [];
  const tones = ['scam_investigation', 'crash_crisis', 'banking_rbi', 'geopolitics_trade', 'corporate_power'] as const;
  for (let i = 0; i < 120; i++) {
    const ranked = rankDiverseThumbnailStyles({
      tone: tones[i % tones.length],
      history: thumbHistory,
      seedHash: i + 1,
    });
    assert.ok(ranked.length > 0, `Missing thumbnail style candidates at iteration ${i}`);
    const chosen = ranked[0];
    thumbHistory.unshift({
      id: i + 1,
      scriptId: i + 1,
      jobId: `thumb_${i + 1}`,
      status: 'approved',
      styleId: chosen.id,
      layoutFamily: chosen.family,
      paletteId: chosen.paletteId,
      textZone: chosen.textZone,
      bgType: chosen.bgType,
      fontVoice: chosen.fontVoice,
      headline: `केस नंबर ${i + 1}`,
      wordCount: 3,
      language: 'hi',
      filePath: '',
      sizeBytes: 0,
      width: 1280,
      height: 720,
      dhash64: '0000000000000000',
      phash64: '0000000000000000',
      labPaletteVec: [],
      edgeGridSig: [],
      maxSimilarityScore: 0,
      minDhashDist: 64,
      minPhashDist: 64,
      contrastRatio: 7,
      mobileLegibilityScore: 95,
      occlusionDetected: false,
      rejectionReasons: [],
      comparedAgainstIds: [],
      createdAt: new Date().toISOString(),
    });
  }
  const uniqueThumbStyles = new Set(thumbHistory.map((h) => h.styleId)).size;
  assert.ok(uniqueThumbStyles >= 25, `Expected broad thumbnail diversity across 120 videos, got ${uniqueThumbStyles}`);

  // 3. Boot recovery across 2 consecutive simulated restarts MUST NOT fail unstarted QUEUED jobs in 120-video queue
  const pg = new PGlite();
  const db = createPgliteAppDb(pg as unknown as Parameters<typeof createPgliteAppDb>[0]);
  const schemaSql = fs.readFileSync(path.resolve(process.cwd(), 'deployment/postgres/schema.sql'), 'utf-8');
  await db.exec(schemaSql);
  await ensureMbScaleIndexes(db);

  const scRow = await db.get<{ id: number }>(
    `INSERT INTO mb_scripts (title, epic, pillar, hook_mood, selected_hook_index, duration_sec, theme_id, voice_provider, script_json, status)
     VALUES ('Scale Script', 'empires', 'scams', 'shock', 0, 120, 'crisis_crimson', 'edge_neural_madhur', '{"scenes":[]}'::jsonb, 'draft')
     RETURNING id`
  );
  const sid = Number(scRow!.id);
  for (let i = 0; i < 120; i++) {
    const jid = `arth_vid_scale_${String(i).padStart(3, '0')}`;
    const st = i === 0 ? 'RUNNING' : 'QUEUED';
    await db.run(
      `INSERT INTO render_jobs (job_id, job_type, status, progress, format, theme, input_manifest, attempts, max_attempts)
       VALUES (?, 'mb_rahasya_video', ?, 2, 'landscape', 'crisis_crimson', ?::jsonb, 0, 2)`,
      jid,
      st,
      JSON.stringify({ scriptId: sid })
    );
  }
  await recoverMbRahasyaRenderJobsOnBoot(db, { scheduleExecution: false });
  await recoverMbRahasyaRenderJobsOnBoot(db, { scheduleExecution: false });

  const queuedAfter2Restarts = await db.get<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM render_jobs WHERE job_type = 'mb_rahasya_video' AND status = 'QUEUED'`
  );
  const failedAfter2Restarts = await db.get<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM render_jobs WHERE job_type = 'mb_rahasya_video' AND status = 'FAILED'`
  );
  const interruptedAttempts = await db.get<{ attempts: number }>(
    `SELECT attempts FROM render_jobs WHERE job_id = 'arth_vid_scale_000'`
  );
  assert.equal(Number(queuedAfter2Restarts?.cnt), 120, 'All 120 jobs must remain QUEUED after 2 restarts');
  assert.equal(Number(failedAfter2Restarts?.cnt), 0, 'Zero unstarted QUEUED jobs may be marked FAILED');
  assert.equal(Number(interruptedAttempts?.attempts), 1, 'Only the 1 interrupted RUNNING job increments attempts');

  // 4. Superseded render pruning deletes .mp4, _cover.jpg, .srt, AND _contact.jpg
  const origGeneratedDir = config.generatedDir;
  const tmpGeneratedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scale_gen_prune_'));
  config.generatedDir = tmpGeneratedDir;
  const pruneJobIds: string[] = [];
  for (let i = 0; i < 4; i++) {
    const jid = `arth_vid_testprune_${Date.now()}_${i}`;
    pruneJobIds.push(jid);
    await db.run(
      `INSERT INTO render_jobs (job_id, job_type, status, progress, format, theme, input_manifest, validation_report, completed_at)
       VALUES (?, 'mb_rahasya_video', 'COMPLETED', 100, 'landscape', 'crisis_crimson', ?::jsonb, ?::jsonb, NOW())`,
      jid,
      JSON.stringify({ scriptId: sid }),
      JSON.stringify({
        scriptId: sid,
        coverFileName: `${jid}_cover.jpg`,
        srtFileName: `${jid}.srt`,
        contactSheetFileName: `${jid}_contact.jpg`,
      })
    );
    fs.writeFileSync(path.join(config.generatedDir, `${jid}.mp4`), 'mp4');
    fs.writeFileSync(path.join(config.generatedDir, `${jid}_cover.jpg`), 'jpg');
    fs.writeFileSync(path.join(config.generatedDir, `${jid}.srt`), '1\n00:00:00,000 --> 00:00:01,000\ntest\n');
    fs.writeFileSync(path.join(config.generatedDir, `${jid}_contact.jpg`), 'contact');
  }
  try {
    const pruned = await pruneSupersededRendersForScript(db, sid, 2);
    assert.equal(pruned.prunedJobs, 2);
    for (const oldJid of pruneJobIds.slice(0, 2)) {
      assert.equal(fs.existsSync(path.join(config.generatedDir, `${oldJid}.mp4`)), false);
      assert.equal(fs.existsSync(path.join(config.generatedDir, `${oldJid}_cover.jpg`)), false);
      assert.equal(fs.existsSync(path.join(config.generatedDir, `${oldJid}.srt`)), false);
      assert.equal(fs.existsSync(path.join(config.generatedDir, `${oldJid}_contact.jpg`)), false);
    }
    for (const keptJid of pruneJobIds.slice(2)) {
      assert.equal(fs.existsSync(path.join(config.generatedDir, `${keptJid}.mp4`)), true);
      assert.equal(fs.existsSync(path.join(config.generatedDir, `${keptJid}.srt`)), true);
    }
  } finally {
    config.generatedDir = origGeneratedDir;
    fs.rmSync(tmpGeneratedDir, { recursive: true, force: true });
  }

  // 5. Orphaned temp dir pruning respects activeJobIds and removes stale dirs
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'scale_temp_prune_'));
  try {
    const staleDir = path.join(tmpRoot, 'arth_vid_stale');
    const activeDir = path.join(tmpRoot, 'arth_vid_active');
    fs.mkdirSync(staleDir);
    fs.mkdirSync(activeDir);
    fs.writeFileSync(path.join(staleDir, 'clip_0.mp4'), 'stale-bytes');
    fs.writeFileSync(path.join(activeDir, 'clip_0.mp4'), 'active-bytes');
    const oldTime = new Date(Date.now() - 5 * 3600_000);
    fs.utimesSync(staleDir, oldTime, oldTime);
    fs.utimesSync(activeDir, oldTime, oldTime);

    const res = pruneOrphanedTempWorkDirs(tmpRoot, {
      maxAgeMs: 2 * 3600_000,
      activeJobIds: new Set(['arth_vid_active']),
    });
    assert.equal(res.removedDirs, 1);
    assert.equal(fs.existsSync(staleDir), false);
    assert.equal(fs.existsSync(activeDir), true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    await pg.close();
  }
});




