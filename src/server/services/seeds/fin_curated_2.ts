import {
  buildMultiPlatformSeoPack,
  type MBHookOption,
  type MBSceneBeat,
  type MBSceneShotSpec,
  type MBScriptBlueprint,
} from '../../../shared/mbRahasyaTypes';
import type { CuratedStorySeed } from './fin_pack_helper';

const CTA_HI =
  'ऐसे ही गहरे और तथ्यात्मक वित्तीय मामलों के लिए Finance ki files को सब्सक्राइब करें।';
const CTA_HG =
  'Aise hi gehre aur tathyatmak financial case studies ke liye Finance ki files ko subscribe karein.';

const NO_TEXT_SUFFIX = 'strictly zero text, no words, no letters, no logos.';

function broll(slot: string, dur: number, prompt: string, subjectTag: string): MBSceneShotSpec {
  const clean = prompt
    .replace(/,?\s*strictly\s+zero\s+text[^.]*\.?/gi, '')
    .trim()
    .replace(/[.,\s]+$/, '');
  return {
    slot,
    assetType: 'broll_ai',
    targetDurationSec: dur,
    imagePrompt: `${clean}, ${NO_TEXT_SUFFIX}`,
    imageAssetKey: '',
    imageAssetId: null,
    reusePolicy: 'once',
    subjectTag,
  };
}

function svgShot(
  slot: string,
  assetType: 'ledger_canvas' | 'data_card' | 'comparison_card',
  dur: number,
  reuseGroupId: string,
  onScreenDelta: string,
  subjectTag: string
): MBSceneShotSpec {
  return {
    slot,
    assetType,
    targetDurationSec: dur,
    reuseGroupId,
    onScreenDelta,
    reusePolicy: assetType === 'ledger_canvas' ? 'cap_3_with_delta' : 'cap_2_with_delta',
    subjectTag,
  };
}

function anchorShot(slot: string, dur: number, assetRef: string, onScreenDelta: string, subjectTag: string): MBSceneShotSpec {
  return {
    slot,
    assetType: 'signature_anchor',
    targetDurationSec: dur,
    assetRef,
    onScreenDelta,
    reusePolicy: 'once_callback',
    subjectTag,
  };
}

function makeScene(params: {
  sceneIndex: number;
  actId: string;
  beatIntent: NonNullable<MBSceneBeat['beatIntent']>;
  label: string;
  role: MBSceneBeat['role'];
  hookShift?: boolean;
  durationSec: number;
  hi: string;
  hg: string;
  capHi: string;
  capHg: string;
  highlights: string[];
  visualCue: string;
  characters: string[];
  shotType: MBSceneBeat['shotType'];
  cameraMotion: MBSceneBeat['cameraMotion'];
  transition: MBSceneBeat['transition'];
  moodTheme: MBSceneBeat['moodTheme'];
  cropPreset: MBSceneBeat['cropPreset'];
  shots: MBSceneShotSpec[];
  bgmMood: string;
  sfx: NonNullable<MBSceneBeat['audioCues']>['sfxTriggers'];
  overlays?: MBSceneBeat['overlays'];
}): MBSceneBeat {
  const aiPrompts = params.shots
    .filter((s) => s.assetType === 'broll_ai' && Boolean(s.imagePrompt))
    .map((s) => s.imagePrompt!);
  return {
    sceneIndex: params.sceneIndex,
    actId: params.actId,
    beatIntent: params.beatIntent,
    label: params.label,
    role: params.role,
    hookShift: Boolean(params.hookShift),
    durationSec: params.durationSec,
    narrationLine: params.hi,
    narrationDevanagari: params.hi,
    narrationHinglish: params.hg,
    onScreenCaption: params.capHi,
    onScreenCaptionHinglish: params.capHg,
    captionHighlightWords: params.highlights.slice(0, 3),
    visualCue: params.visualCue,
    characters: params.characters,
    shotType: params.shotType,
    cameraMotion: params.cameraMotion,
    transition: params.transition,
    moodTheme: params.moodTheme,
    cropPreset: params.cropPreset,
    imageAssetKey: '',
    imageAssetId: null,
    secondaryImageAssetKey: '',
    secondaryImageAssetId: null,
    imagePrompt: aiPrompts[0] || `${params.visualCue}, ${NO_TEXT_SUFFIX}`,
    secondaryImagePrompt: aiPrompts[1] || aiPrompts[0] || undefined,
    shots: params.shots,
    audioCues: {
      bgmMood: params.bgmMood,
      sfxTriggers: params.sfx || [{ type: 'whoosh', offsetSec: 0.8, gainDb: -15 }],
      emphasisWords: params.highlights.slice(0, 3),
    },
    ...(params.overlays ? { overlays: params.overlays } : {}),
  };
}

function buildChapters(scenes: MBSceneBeat[]): string[] {
  let cursor = 0;
  return scenes.map((s) => {
    const mins = Math.floor(cursor / 60);
    const secs = cursor % 60;
    const ts = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    cursor += Math.max(1, Math.round(s.durationSec));
    return `${ts} ${s.label}`;
  });
}

// ---------------------------------------------------------------------------
// STORY 1: Satyam Computer Services 2009 (India · Scams & Frauds)
// Source: SEBI Investigation Order (2009) & Ramalinga Raju's Jan 7, 2009 Letter
// ---------------------------------------------------------------------------
const SATYAM_STYLE =
  'Photorealistic 35mm editorial financial documentary photography, deep midnight indigo shadows, warm tungsten desk lamp rim light, crisp Leica lens texture, authentic late-2000s Hyderabad corporate atmosphere';

const SATYAM_HOOKS: MBHookOption[] = [
  {
    index: 0,
    label: 'Confession Letter Hook',
    mood: 'twist',
    spokenLine:
      'सात जनवरी 2009 की सुबह एक पाँच पन्नों के पत्र ने भारत की चौथी सबसे बड़ी आईटी कंपनी को कुछ ही घंटों में मलबे में बदल दिया — क्योंकि खातों में दर्ज पाँच हज़ार करोड़ रुपये से ज़्यादा नक़दी कभी थी ही नहीं।',
    spokenDevanagari:
      'सात जनवरी 2009 की सुबह एक पाँच पन्नों के पत्र ने भारत की चौथी सबसे बड़ी आईटी कंपनी को कुछ ही घंटों में मलबे में बदल दिया — क्योंकि खातों में दर्ज पाँच हज़ार करोड़ रुपये से ज़्यादा नक़दी कभी थी ही नहीं।',
    spokenHinglish:
      'Saat January 2009 ki subah ek paanch pannon ke letter ne Bharat ki chauthi sabse badi IT company ko kuch hi ghanton mein malbe mein badal diya — kyunki khaaton mein darj paanch hazaar crore rupaye se zyada cash kabhi tha hi nahi.',
    onScreenText: '₹5,040 करोड़ नक़दी सिर्फ़ काग़ज़ पर',
    onScreenTextHinglish: '₹5,040 CR CASH SIRF KAAGAZ PAR',
    highlightWords: ['₹5,040', 'नक़दी', '2009'],
  },
  {
    index: 1,
    label: 'Tiger Metaphor Hook',
    mood: 'strange',
    spokenLine:
      'उस पत्र में कंपनी के चेयरमैन ने एक अजीब बात लिखी थी — कि वह बाघ की सवारी कर रहे थे और नीचे उतरने का मतलब था खाया जाना। आख़िर एक प्रतिष्ठित कंपनी के अंदर इतना बड़ा फ़रेब सात साल तक कैसे छुपा रहा?',
    spokenDevanagari:
      'उस पत्र में कंपनी के चेयरमैन ने एक अजीब बात लिखी थी — कि वह बाघ की सवारी कर रहे थे और नीचे उतरने का मतलब था खाया जाना। आख़िर एक प्रतिष्ठित कंपनी के अंदर इतना बड़ा फ़रेब सात साल तक कैसे छुपा रहा?',
    spokenHinglish:
      'Us letter mein company ke chairman ne ek ajeeb baat likhi thi — ki woh baagh ki savaari kar rahe thay aur neeche utarne ka matlab tha khaaya jaana. Aakhir itna bada fareb saat saal tak kaise chhupa raha?',
    onScreenText: 'बाघ की सवारी बना सबसे बड़ा घोटाला',
    onScreenTextHinglish: 'BAAGH KI SAVAARI: SATYAM 2009',
    highlightWords: ['बाघ', 'सात', 'फ़रेब'],
  },
  {
    index: 2,
    label: 'Shareholder Shock Hook',
    mood: 'question',
    spokenLine:
      'जब बड़े-बड़े ऑडिटर, बोर्ड सदस्य और विदेशी निवेशक हर तिमाही मुनाफ़े पर ताली बजा रहे थे — तब वास्तव में कंपनी के बैंक खातों के 94 प्रतिशत पैसे ग़ायब हो चुके थे। कैसे?',
    spokenDevanagari:
      'जब बड़े-बड़े ऑडिटर, बोर्ड सदस्य और विदेशी निवेशक हर तिमाही मुनाफ़े पर ताली बजा रहे थे — तब वास्तव में कंपनी के बैंक खातों के 94 प्रतिशत पैसे ग़ायब हो चुके थे। कैसे?',
    spokenHinglish:
      'Jab bade auditors, board members aur global investors har quarter munafe par taali baja rahe thay — tab company ke bank accounts ka 94% paisa gaayab ho chuka tha. Kaise?',
    onScreenText: 'ऑडिट के बावजूद 94% नक़दी ग़ायब',
    onScreenTextHinglish: 'AUDIT KE BAAVAJOOD 94% CASH MISSING',
    highlightWords: ['ऑडिटर', '94%', 'नक़दी'],
  },
];

const SATYAM_SCENES: MBSceneBeat[] = [
  makeScene({
    sceneIndex: 1,
    actId: 'act_1_hook',
    beatIntent: 'SHOCK',
    label: 'सात जनवरी 2009 — ख़ामोश सुबह',
    role: 'hook',
    durationSec: 20,
    hi: SATYAM_HOOKS[0].spokenDevanagari!,
    hg: SATYAM_HOOKS[0].spokenHinglish!,
    capHi: '₹5,040 करोड़ नक़दी सिर्फ़ काग़ज़ पर',
    capHg: '₹5,040 CR CASH SIRF KAAGAZ PAR',
    highlights: ['₹5,040', 'नक़दी', '2009'],
    visualCue: 'Quiet Hyderabad glass IT tower at misty blue dawn with a solitary sealed envelope on a mahogany executive desk',
    characters: ['indian_market', 'corporate_fraud', 'audit'],
    shotType: 'establishing_wide',
    cameraMotion: 'slow_push',
    transition: 'fade',
    moodTheme: 'dalal_indigo',
    cropPreset: 'full',
    bgmMood: 'investigation_fraud_dossier',
    sfx: [
      { type: 'bass_drop', offsetSec: 0, gainDb: -11 },
      { type: 'paper_rustle', offsetSec: 3.5, gainDb: -18 },
    ],
    shots: [
      broll('A', 4.5, `Wide establishing shot of a sleek glass IT campus in Hyderabad at misty indigo dawn, empty courtyard reflecting pale sky lights, ${SATYAM_STYLE}`, 'satyam_s1_a'),
      broll('B', 4.2, `Macro close-up of a thick cream folded letter resting on a dark polished mahogany boardroom desk beside a brass fountain pen and reading lamp, ${SATYAM_STYLE}`, 'satyam_s1_b'),
      broll('C', 4.3, `Medium side silhouette of a senior corporate chairman standing motionless by a floor-to-ceiling office window overlooking foggy city rooftops, ${SATYAM_STYLE}`, 'satyam_s1_c'),
      broll('D', 4.0, `Overhead shot of empty leather chairs around a long silent glass conference table bathed in cool steel dawn light, ${SATYAM_STYLE}`, 'satyam_s1_d'),
    ],
  }),
  makeScene({
    sceneIndex: 2,
    actId: 'act_2_setup',
    beatIntent: 'STORY',
    label: 'हैदराबाद का आईटी ताज',
    role: 'setup',
    hookShift: true,
    durationSec: 22,
    hi: '1987 में हैदराबाद से शुरू हुई सत्यम कंप्यूटर सर्विसेज़ कुछ ही दशकों में ग्लोबल आईटी सेक्टर का चमकता नाम बन चुकी थी। न्यूयॉर्क स्टॉक एक्सचेंज पर लिस्टिंग, पचास हज़ार से अधिक कर्मचारी और फॉर्च्यून 500 कंपनियों का भरोसा इसे भारत के कॉरपोरेट गौरव का प्रतीक बनाता था।',
    hg: '1987 mein Hyderabad se shuru hui Satyam Computer Services kuch hi dashakon mein global IT sector ka chamakta naam ban chuki thi. NYSE listing, 50,000 se zyada employees aur Fortune 500 clients ka bharosa ise India ke corporate pride ka prateek banata tha.',
    capHi: '50,000 कर्मचारी और ग्लोबल प्रतिष्ठा',
    capHg: '50,000 EMPLOYEES AUR GLOBAL REPUTATION',
    highlights: ['1987', '50,000', 'भरोसा'],
    visualCue: 'Bustling late-2000s Indian software campus glass atrium glowing warmly with engineers walking across steel walkways',
    characters: ['indian_market', 'corporate_fraud'],
    shotType: 'hero_portrait',
    cameraMotion: 'pan_right',
    transition: 'dissolve',
    moodTheme: 'dalal_indigo',
    cropPreset: 'closeup_center',
    bgmMood: 'corporate_boardroom',
    sfx: [{ type: 'whoosh', offsetSec: 0.6, gainDb: -16 }],
    overlays: {
      lowerThirds: {
        title: 'सत्यम कंप्यूटर सर्विसेज़',
        subtitle: '1987 · हैदराबाद · NYSE लिस्टेड',
        sourceTag: 'SEBI Order 2009',
        startSec: 1.5,
        durationSec: 5.5,
      },
    },
    shots: [
      broll('A', 4.6, `Warm golden evening exterior of a bustling modern software campus in Hyderabad with glowing amber window rows and reflective glass facades, ${SATYAM_STYLE}`, 'satyam_s2_a'),
      broll('B', 4.4, `Candid mid-shot of software engineers in smart business attire walking across a sunlit glass atrium bridge carrying dark briefcases, ${SATYAM_STYLE}`, 'satyam_s2_b'),
      broll('C', 4.5, `Close-up of gleaming silver server racks inside a dimly lit enterprise data center blinking softly with cool cyan and amber status reflections, ${SATYAM_STYLE}`, 'satyam_s2_c'),
      broll('D', 4.5, `Symbolic trophy shelf inside an executive reception lobby illuminated by warm spotlights, polished marble floors and deep glass reflections, ${SATYAM_STYLE}`, 'satyam_s2_d'),
    ],
  }),
  makeScene({
    sceneIndex: 3,
    actId: 'act_2_setup',
    beatIntent: 'COMPARE',
    label: 'दिखती चमक बनाम असली बैलेंस शीट',
    role: 'setup',
    durationSec: 22,
    hi: 'साल दर साल कंपनी ने लगातार बढ़ता मुनाफ़ा और मज़बूत नक़द भंडार दिखाया। लेकिन सितंबर 2008 के आख़िर में घोषित 5,361 करोड़ रुपये के बैंक बैलेंस में से 5,040 करोड़ रुपये पूरी तरह फ़र्ज़ी थे — वास्तविक नक़दी सिर्फ़ 321 करोड़ थी।',
    hg: 'Saal dar saal company ne lagataar badhta munafa aur mazboot cash reserve dikhaya. Lekin September 2008 ke aakhir mein ghoshit ₹5,361 crore ke bank balance mein se ₹5,040 crore poori tarah farzi thay — asli cash sirf ₹321 crore tha.',
    capHi: '₹5,361 करोड़ में से ₹5,040 करोड़ फ़र्ज़ी',
    capHg: '₹5,361 CR MEIN SE ₹5,040 CR FARZI',
    highlights: ['₹5,361', '₹5,040', '₹321'],
    visualCue: 'Stark contrast between glowing marble corporate vault lobby and an almost empty brushed-steel drawer',
    characters: ['corporate_fraud', 'audit'],
    shotType: 'dramatic_closeup',
    cameraMotion: 'zoom_in_punch',
    transition: 'fade',
    moodTheme: 'dalal_indigo',
    cropPreset: 'detail_zoom',
    bgmMood: 'investigation_fraud_dossier',
    sfx: [
      { type: 'ticker_tick', offsetSec: 1.0, gainDb: -16 },
      { type: 'loss_thud', offsetSec: 6.0, gainDb: -13 },
    ],
    overlays: {
      dataGraphic: {
        type: 'bar_compare',
        title: 'बैंक बैलेंस: घोषित बनाम असली',
        unit: ' Cr',
        highlightNote: '94% नक़दी खातों में मौजूद ही नहीं थी',
        durationSec: 6.8,
        dataPoints: [
          { label: 'घोषित नक़दी', value: 5361 },
          { label: 'फ़र्ज़ी प्रविष्टि', value: 5040 },
          { label: 'वास्तविक नक़दी', value: 321 },
        ],
      },
    },
    shots: [
      broll('A', 4.5, `Moody architectural shot of an imposing bank vault vestibule with heavy brushed steel door slightly ajar revealing deep dark emptiness inside, ${SATYAM_STYLE}`, 'satyam_s3_a'),
      svgShot('B', 'comparison_card', 4.5, 'satyam_cash_gap_cmp', '₹5,361 Cr reported vs ₹321 Cr actual bank cash (₹5,040 Cr fictitious)', 'satyam_s3_cmp'),
      broll('C', 4.5, `Close-up of crisp bound financial ledger folders stacked under harsh overhead tungsten beam on a cold slate audit table, ${SATYAM_STYLE}`, 'satyam_s3_c'),
      broll('D', 4.5, `Low-angle view of rain-darkened glass reflections across a corporate tower lobby casting long stark shadows across polished granite, ${SATYAM_STYLE}`, 'satyam_s3_d'),
    ],
  }),
  makeScene({
    sceneIndex: 4,
    actId: 'act_3_mechanics',
    beatIntent: 'MATH',
    label: 'फ़र्ज़ी बिलिंग का चक्रव्यूह',
    role: 'mystery',
    durationSec: 24,
    hi: 'आख़िर इतनी बड़ी खाई बनी कैसे? जाँच में सामने आया कि कंपनी के अंदर एक समानांतर बिलिंग मशीन चल रही थी। हज़ारों फ़र्ज़ी इनवॉइस बनाए गए, जो असली मुनाफ़े से कहीं ज़्यादा रेवेन्यू दिखाते थे — और उसी काल्पनिक कमाई को बैंक की झूठी एफ़डी रसीदों से बैलेंस किया गया।',
    hg: 'Aakhir itni badi khaai bani kaise? Jaanch mein saamne aaya ki company ke andar ek parallel billing machine chal rahi thi. Hazaaron farzi invoices banaye gaye, jo asli munafe se kahin zyada revenue dikhate thay — aur usi imaginary kamai ko jhoothi FD receipts se balance kiya gaya.',
    capHi: 'हज़ारों फ़र्ज़ी इनवॉइस और झूठी एफ़डी',
    capHg: 'HAZAARON FARZI INVOICES AUR JHOOTHI FD',
    highlights: ['फ़र्ज़ी', 'इनवॉइस', 'एफ़डी'],
    visualCue: 'Dim midnight accounting room filled with glowing CRT monitors, rubber stamps, and endless unprinted paper trays',
    characters: ['corporate_fraud', 'audit'],
    shotType: 'dramatic_closeup',
    cameraMotion: 'pan_left',
    transition: 'fadeblack',
    moodTheme: 'dalal_indigo',
    cropPreset: 'closeup_left',
    bgmMood: 'investigation_fraud_dossier',
    sfx: [
      { type: 'paper_rustle', offsetSec: 1.4, gainDb: -16 },
      { type: 'ticker_tick', offsetSec: 5.0, gainDb: -17 },
    ],
    overlays: {
      dataGraphic: {
        type: 'leverage_math',
        title: 'खातों का फ़र्ज़ी गणित (Q2 FY09)',
        unit: ' Cr',
        highlightNote: 'फ़र्ज़ी रेवेन्यू छिपाने के लिए हर तिमाही नई खाई बढ़ी',
        durationSec: 6.5,
        dataPoints: [
          { label: 'घोषित रेवेन्यू', value: 2700 },
          { label: 'असली रेवेन्यू', value: 2112 },
          { label: 'फ़र्ज़ी अंतर', value: 588 },
        ],
      },
    },
    shots: [
      broll('A', 4.6, `Late-night back-office accounting bay illuminated solely by green-tinted monitor glow reflecting off stacks of blank archival paper trays, ${SATYAM_STYLE}`, 'satyam_s4_a'),
      svgShot('B', 'ledger_canvas', 4.8, 'satyam_core_ledger', 'Parallel billing engine: ₹2,700 Cr reported vs ₹2,112 Cr actual quarterly revenue', 'satyam_s4_ledger'),
      broll('C', 4.6, `Extreme close-up of a brass ink stamp pad and vintage mechanical stamp resting beside tied bundles of manila accounting folders, ${SATYAM_STYLE}`, 'satyam_s4_c'),
      broll('D', 4.8, `Dimly lit glass-walled server corridor inside an executive floor with cold blue fluorescent strip lighting receding into darkness, ${SATYAM_STYLE}`, 'satyam_s4_d'),
    ],
  }),
  makeScene({
    sceneIndex: 5,
    actId: 'act_4_turning_point',
    beatIntent: 'MISTAKE',
    label: 'मेटास डील — वह एक ग़लती जिसने पर्दा गिराया',
    role: 'twist',
    hookShift: true,
    durationSec: 23,
    hi: '16 दिसंबर 2008 को इस खेल में आख़िरी मोड़ आया। कंपनी ने अपने ही प्रमोटर परिवार की दो रियल एस्टेट कंपनियों — मेटास प्रॉपर्टीज़ और मेटास इन्फ्रा — को 1.6 अरब डॉलर में ख़रीदने का फ़ैसला लिया। मक़सद था फ़र्ज़ी नक़दी की जगह असली ज़मीन दिखाना, लेकिन शेयरधारकों ने बारह घंटे में बग़ावत कर दी।',
    hg: '16 December 2008 ko is khel mein aakhiri mod aaya. Company ne apne hi promoter parivaar ki do real estate companies — Maytas Properties aur Maytas Infra — ko $1.6 billion mein kharidne ka faisla liya. Maqsad tha farzi cash ki jagah asli zameen dikhana, lekin shareholders ne 12 ghante mein bagawat kar di.',
    capHi: '$1.6 बिलियन की डील पर निवेशकों की बग़ावत',
    capHg: '$1.6B DEAL PAR SHAREHOLDERS KI BAGAWAT',
    highlights: ['मेटास', '$1.6', 'बग़ावत'],
    visualCue: 'Unfinished concrete flyover and empty twilight construction land symbolizing the rejected real estate swap',
    characters: ['indian_market', 'corporate_fraud'],
    shotType: 'establishing_wide',
    cameraMotion: 'pull_out_reveal',
    transition: 'wipeleft',
    moodTheme: 'dalal_indigo',
    cropPreset: 'closeup_right',
    bgmMood: 'crisis_crash_tension',
    sfx: [
      { type: 'bass_drop', offsetSec: 0.4, gainDb: -11 },
      { type: 'gavel', offsetSec: 7.2, gainDb: -14 },
    ],
    overlays: {
      dataGraphic: {
        type: 'timeline_callout',
        title: 'मेटास अधिग्रहण प्रस्ताव',
        unit: 'B',
        highlightNote: 'दिसंबर 2008: निवेशक विरोध से 12 घंटे में रद्द',
        durationSec: 6.0,
        dataPoints: [{ label: 'प्रस्तावित मूल्य (USD)', value: 1.6 }],
      },
    },
    shots: [
      broll('A', 4.5, `Moody dusk wide shot of an unfinished concrete highway flyover and quiet dusty real-estate plot on the outskirts of Hyderabad under storm clouds, ${SATYAM_STYLE}`, 'satyam_s5_a'),
      svgShot('B', 'data_card', 4.5, 'satyam_maytas_card', 'Maytas deal $1.6B rejected within 12 hours by institutional investors', 'satyam_s5_card'),
      broll('C', 4.5, `Tense dimly lit boardroom table viewed from low angle, empty water glasses and crumpled blank notepads scattered after an abrupt midnight meeting, ${SATYAM_STYLE}`, 'satyam_s5_c'),
      broll('D', 4.5, `Dramatic close-up of a dark rain-streaked car window moving past blurred amber streetlights toward a financial district tower, ${SATYAM_STYLE}`, 'satyam_s5_d'),
    ],
  }),
  makeScene({
    sceneIndex: 6,
    actId: 'act_5_impact',
    beatIntent: 'SHOCK',
    label: 'बाज़ार में भूकंप और शेयर का पतन',
    role: 'reveal',
    durationSec: 23,
    hi: 'जब मेटास डील टूट गई, तब सच छिपाने का आख़िरी रास्ता बंद हो गया। 7 जनवरी 2009 को क़बूलनामा आते ही सत्यम का शेयर एक ही सत्र में 78 प्रतिशत तक टूटकर 40 रुपये के आसपास आ गया और निवेशकों के हज़ारों करोड़ रुपये कुछ घंटों में साफ़ हो गए।',
    hg: 'Jab Maytas deal toot gayi, tab sach chhupane ka aakhiri raasta band ho gaya. 7 January 2009 ko confession aate hi Satyam ka share ek hi session mein 78% tootkar ₹40 ke aaspaas aa gaya aur investors ke hazaaron crore kuch ghanton mein saaf ho gaye.',
    capHi: 'एक ही दिन में शेयर 78% धराशायी',
    capHg: 'EK HI DIN MEIN SHARE 78% CRASHED',
    highlights: ['78%', '40', '2009'],
    visualCue: 'Stark trading room bathed in deep crimson reflections as stunned silhouettes stare at silent glass screens',
    characters: ['indian_market', 'market_crash'],
    shotType: 'dramatic_closeup',
    cameraMotion: 'zoom_in_punch',
    transition: 'fadeblack',
    moodTheme: 'dalal_indigo',
    cropPreset: 'full',
    bgmMood: 'crisis_crash_tension',
    sfx: [
      { type: 'loss_thud', offsetSec: 0.6, gainDb: -11 },
      { type: 'gavel', offsetSec: 5.5, gainDb: -13 },
    ],
    overlays: {
      dataGraphic: {
        type: 'line_chart',
        title: 'सत्यम शेयर कीमत में ऐतिहासिक गिरावट',
        unit: ' Rs',
        highlightNote: 'जनवरी 2009 के क़बूलनामे से पहले और बाद का झटका',
        durationSec: 6.8,
        dataPoints: [
          { label: 'मई 2008', value: 544 },
          { label: 'दिसं 2008', value: 179 },
          { label: '7 जन 2009', value: 40 },
        ],
      },
    },
    shots: [
      broll('A', 4.6, `Dramatic crimson-lit stock brokerage floor in Mumbai seen from behind stunned broker silhouettes looking toward glowing blank monitors, ${SATYAM_STYLE}`, 'satyam_s6_a'),
      svgShot('B', 'data_card', 4.5, 'satyam_price_crash', 'Satyam share plunged from ₹544 (May 2008) to ₹40 (Jan 7, 2009)', 'satyam_s6_chart'),
      broll('C', 4.6, `Close-up of a lone commuter standing still outside a glass metro station checking a dark phone screen in heavy morning overcast light, ${SATYAM_STYLE}`, 'satyam_s6_c'),
      broll('D', 4.5, `Stark architectural shot of the Mumbai financial district street receding into heavy mist with muted red tail lights glowing faintly, ${SATYAM_STYLE}`, 'satyam_s6_d'),
    ],
  }),
  makeScene({
    sceneIndex: 7,
    actId: 'act_5_impact',
    beatIntent: 'STORY',
    label: 'सेबी जाँच और सिस्टम का पुनर्निर्माण',
    role: 'reveal',
    durationSec: 21,
    hi: 'संकट के बाद भारत सरकार और सेबी ने तुरंत कमान संभाली। स्वतंत्र बोर्ड नियुक्त किया गया, कंपनी के 50 हज़ार से ज़्यादा कर्मचारियों की नौकरियाँ बचाई गईं, और अप्रैल 2009 में पारदर्शी नीलामी के ज़रिए टेक महिंद्रा ने सत्यम का अधिग्रहण किया।',
    hg: 'Sankat ke baad Bharat sarkar aur SEBI ne turant kamaan sambhali. Independent board banaya gaya, 50,000+ employees ki jobs bachayi gayi, aur April 2009 mein transparent auction ke zariye Tech Mahindra ne Satyam ko acquire kiya.',
    capHi: 'सेबी सुधार और कॉरपोरेट गवर्नेंस की नई नींव',
    capHg: 'SEBI REFORMS AUR CORPORATE GOVERNANCE',
    highlights: ['सेबी', 'नीलामी', 'महिंद्रा'],
    visualCue: 'Quiet courtroom marble hallway and sunlight breaking across a clean restored regulatory archive desk',
    characters: ['central_bank', 'audit', 'indian_market'],
    shotType: 'hero_portrait',
    cameraMotion: 'drift_up',
    transition: 'fade',
    moodTheme: 'dalal_indigo',
    cropPreset: 'closeup_top',
    bgmMood: 'regulator_courtroom_verdict',
    sfx: [{ type: 'gavel', offsetSec: 1.0, gainDb: -13 }],
    shots: [
      anchorShot('A', 4.4, 'satyam_s1_b', 'Callback to opening confession letter framed against restored regulatory gavel', 'satyam_s7_cb'),
      broll('B', 4.4, `Warm morning light slicing diagonally across a sandstone judicial corridor with tall carved columns and quiet polished stone floor, ${SATYAM_STYLE}`, 'satyam_s7_b'),
      broll('C', 4.3, `Close-up of a wooden judicial gavel resting neatly on folded dark legal cloth beside clean bound inquiry dossiers, ${SATYAM_STYLE}`, 'satyam_s7_c'),
      broll('D', 4.3, `Bright clean glass corporate atrium in daylight symbolizing restored governance, uncluttered minimalist architecture with warm brass rails, ${SATYAM_STYLE}`, 'satyam_s7_d'),
    ],
  }),
  makeScene({
    sceneIndex: 8,
    actId: 'act_6_lesson',
    beatIntent: 'CTA',
    label: 'निवेशकों के लिए असली सबक़',
    role: 'cta',
    durationSec: 18,
    hi: `सत्यम का सबसे बड़ा सबक़ यही है — चमकती ग्रोथ और बड़े ब्रांड पर आँख मूँदकर भरोसा मत कीजिए; हमेशा कैश फ़्लो, ऑडिटर टिप्पणियों और प्रमोटर ट्रांज़ैक्शन की जाँच कीजिए। ${CTA_HI}`,
    hg: `Satyam ka sabse bada sabak yahi hai — chamakti growth aur bade brand par aankh moondkar bharosa mat kijiye; hamesha cash flow, auditor notes aur related-party deals check kijiye. ${CTA_HG}`,
    capHi: 'हमेशा कैश फ़्लो और ऑडिटर नोट्स पढ़ें',
    capHg: 'CASH FLOW AUR AUDITOR NOTES CHECK KAREIN',
    highlights: ['कैश', 'ऑडिटर', 'सबक़'],
    visualCue: 'Calm evening dusk over modern Mumbai skyline with crisp warm gold horizon light',
    characters: ['indian_market', 'audit'],
    shotType: 'establishing_wide',
    cameraMotion: 'slow_push',
    transition: 'fade',
    moodTheme: 'dalal_indigo',
    cropPreset: 'full',
    bgmMood: 'outro_cta_resolution',
    sfx: [{ type: 'profit_chime', offsetSec: 0.8, gainDb: -16 }],
    shots: [
      broll('A', 4.4, `Serene dusk wide panorama of Mumbai financial skyline glowing gently in amber and deep indigo across calm reflective harbor water, ${SATYAM_STYLE}`, 'satyam_s8_a'),
      broll('B', 4.3, `Clean overhead desk scene of brass reading spectacles resting beside a neatly closed dark leather notebook under soft lamp glow, ${SATYAM_STYLE}`, 'satyam_s8_b'),
      broll('C', 4.3, `Architectural silhouette of a solitary analyst pausing at an illuminated glass railing overlooking quiet city lights, ${SATYAM_STYLE}`, 'satyam_s8_c'),
      broll('D', 4.2, `Deep minimalist obsidian backdrop brushed with subtle warm bullion light rays emerging diagonally from the upper corner, ${SATYAM_STYLE}`, 'satyam_s8_d'),
    ],
  }),
];

// ---------------------------------------------------------------------------
// STORY 2: Barings Bank 1995 (Global Crises · Market Crashes)
// Source: Bank of England — Board of Banking Supervision Report (July 1995)
// ---------------------------------------------------------------------------
const BARINGS_STYLE =
  'Photorealistic 35mm historical financial documentary photography, deep obsidian charcoal shadows, sharp crimson and warm amber practical rim lighting, Leica film grain, authentic mid-1990s London and Singapore trading atmosphere';

const BARINGS_HOOKS: MBHookOption[] = [
  {
    index: 0,
    label: 'One-Pound Sale Hook',
    mood: 'twist',
    spokenLine:
      'जिस शाही बैंक ने नेपोलियन युद्धों का ख़र्च उठाया था और 233 सालों तक दुनिया की महाशक्तियों को क़र्ज़ दिया था — उसे फ़रवरी 1995 में सिर्फ़ एक पाउंड में बेच दिया गया। वजह थी सिंगापुर में बैठा एक अकेला 28 साल का ट्रेडर।',
    spokenDevanagari:
      'जिस शाही बैंक ने नेपोलियन युद्धों का ख़र्च उठाया था और 233 सालों तक दुनिया की महाशक्तियों को क़र्ज़ दिया था — उसे फ़रवरी 1995 में सिर्फ़ एक पाउंड में बेच दिया गया। वजह थी सिंगापुर में बैठा एक अकेला 28 साल का ट्रेडर।',
    spokenHinglish:
      'Jis shahi bank ne Napoleonic Wars ko finance kiya tha aur 233 saalon tak duniya ko karz diya tha — use February 1995 mein sirf 1 pound mein bech diya gaya. Wajah thi Singapore mein baitha ek akela 28 saal ka trader.',
    onScreenText: '233 साल पुराना बैंक £1 में बिका',
    onScreenTextHinglish: '233-YEAR BANK SOLD FOR £1',
    highlightWords: ['233', '1995', '£1'],
  },
  {
    index: 1,
    label: 'Hidden Account Hook',
    mood: 'strange',
    spokenLine:
      'अकाउंट नंबर 88888 — एक ऐसा गुप्त ख़ाता, जिसके बारे में लंदन के टॉप बॉस को महीनों तक भनक नहीं लगी, और जिसमें कुछ ही हफ़्तों में £827 मिलियन का विशाल नुक़सान समा गया।',
    spokenDevanagari:
      'अकाउंट नंबर 88888 — एक ऐसा गुप्त ख़ाता, जिसके बारे में लंदन के टॉप बॉस को महीनों तक भनक नहीं लगी, और जिसमें कुछ ही हफ़्तों में £827 मिलियन का विशाल नुक़सान समा गया।',
    spokenHinglish:
      'Account number 88888 — ek aisa secret khaata, jiske baare mein London ke top bosses ko mahinon tak bhanak nahi lagi, aur jisme £827 million ka nuksaan chhup gaya.',
    onScreenText: 'गुप्त खाता 88888 और £827M का गड्ढा',
    onScreenTextHinglish: 'SECRET ACCOUNT 88888: £827M LOSS',
    highlightWords: ['88888', '£827', 'गुप्त'],
  },
  {
    index: 2,
    label: 'Kobe Earthquake Hook',
    mood: 'question',
    spokenLine:
      'आख़िर जापान के कोबे शहर में आए एक भूकंप ने लंदन की सबसे पुरानी बैंकिंग हवेली को कैसे गिरा दिया? कहानी शुरू होती है एक ही इंसान को ट्रेडिंग और अकाउंटिंग दोनों की चाबी सौंप देने से।',
    spokenDevanagari:
      'आख़िर जापान के कोबे शहर में आए एक भूकंप ने लंदन की सबसे पुरानी बैंकिंग हवेली को कैसे गिरा दिया? कहानी शुरू होती है एक ही इंसान को ट्रेडिंग और अकाउंटिंग दोनों की चाबी सौंप देने से।',
    spokenHinglish:
      'Aakhir Japan ke Kobe shehar mein aaye ek bhukamp ne London ki sabse purani banking haveli ko kaise gira diya? Kahani shuru hoti hai ek hi insaan ko trading aur accounting dono ki chaabi dene se.',
    onScreenText: 'कोबे भूकंप ने कैसे डुबोया बैरिंग्स?',
    onScreenTextHinglish: 'KOBE QUAKE NE BARINGS KAISE DUBOYA?',
    highlightWords: ['कोबे', 'भूकंप', 'बैरिंग्स'],
  },
];

const BARINGS_SCENES: MBSceneBeat[] = [
  makeScene({
    sceneIndex: 1,
    actId: 'act_1_hook',
    beatIntent: 'SHOCK',
    label: 'एक पाउंड की ऐतिहासिक नीलामी',
    role: 'hook',
    durationSec: 21,
    hi: BARINGS_HOOKS[0].spokenDevanagari!,
    hg: BARINGS_HOOKS[0].spokenHinglish!,
    capHi: '233 साल पुराना बैंक £1 में बिका',
    capHg: '233-YEAR BANK SOLD FOR £1',
    highlights: ['233', '1995', '£1'],
    visualCue: 'Rain-soaked historic London stone merchant bank facade at night with a solitary tarnished brass coin on dark slate',
    characters: ['wall_street', 'market_crash', 'central_bank'],
    shotType: 'establishing_wide',
    cameraMotion: 'slow_push',
    transition: 'fade',
    moodTheme: 'crisis_crimson',
    cropPreset: 'full',
    bgmMood: 'crisis_crash_tension',
    sfx: [
      { type: 'bass_drop', offsetSec: 0, gainDb: -11 },
      { type: 'loss_thud', offsetSec: 5.5, gainDb: -14 },
    ],
    shots: [
      broll('A', 4.6, `Moody rainy night exterior of a grand 18th-century stone merchant bank facade in the City of London with warm amber interior chandeliers visible behind tall arched windows, ${BARINGS_STYLE}`, 'barings_s1_a'),
      broll('B', 4.4, `Extreme macro close-up of a single worn circular gold-toned metal coin resting alone on cold wet black slate stone, dramatic rim light, ${BARINGS_STYLE}`, 'barings_s1_b'),
      broll('C', 4.4, `Atmospheric side view of a misty empty Bishopsgate banking street at midnight with wet cobblestones reflecting faint crimson brake lights, ${BARINGS_STYLE}`, 'barings_s1_c'),
      broll('D', 4.2, `Low-angle view inside a silent wood-paneled London banking hall looking up at empty balconies and a hanging crystal chandelier, ${BARINGS_STYLE}`, 'barings_s1_d'),
    ],
  }),
  makeScene({
    sceneIndex: 2,
    actId: 'act_2_setup',
    beatIntent: 'STORY',
    label: 'दोनों चाबियाँ एक ही हाथ में',
    role: 'setup',
    hookShift: true,
    durationSec: 22,
    hi: '1992 में बैरिंग्स ने निक लीसन को सिंगापुर डेरिवेटिव्स डेस्क का प्रमुख बनाकर भेजा। सबसे बड़ी संस्थागत चूक यह थी कि वह ख़ुद सौदे भी करता था और उन्हीं सौदों का हिसाब भी ख़ुद बनाता था — यानी जाँच करने वाला कोई नहीं बचा।',
    hg: '1992 mein Barings ne Nick Leeson ko Singapore derivatives desk ka head banakar bheja. Sabse badi galti yeh thi ki woh khud trades bhi karta tha aur unhi trades ki accounting bhi khud settle karta tha — yaani check karne wala koi nahi tha.',
    capHi: 'ट्रेडिंग और ऑडिट दोनों एक ही व्यक्ति के पास',
    capHg: 'TRADING AUR SETTLEMENT EK HI HAATH MEIN',
    highlights: ['सिंगापुर', 'सौदे', 'हिसाब'],
    visualCue: 'Mid-1990s Singapore trading desk split between a noisy open-outcry phone pit and a quiet dimly lit back-office desk',
    characters: ['central_bank', 'market_crash'],
    shotType: 'hero_portrait',
    cameraMotion: 'pan_right',
    transition: 'dissolve',
    moodTheme: 'crisis_crimson',
    cropPreset: 'closeup_center',
    bgmMood: 'corporate_boardroom',
    sfx: [{ type: 'whoosh', offsetSec: 0.7, gainDb: -16 }],
    overlays: {
      lowerThirds: {
        title: 'बैरिंग्स फ़्यूचर्स सिंगापुर',
        subtitle: 'फ़्रंट ऑफ़िस + बैक ऑफ़िस नियंत्रण',
        sourceTag: 'Bank of England 1995',
        startSec: 1.5,
        durationSec: 5.5,
      },
    },
    shots: [
      broll('A', 4.6, `Vibrant yet tense mid-1990s Singapore financial skyline at humid blue twilight reflecting glowing amber office strips onto calm bay water, ${BARINGS_STYLE}`, 'barings_s2_a'),
      broll('B', 4.4, `Tight mid-shot of two vintage corded desk telephones and scattered yellow order slips on a cramped trading desk bathed in harsh fluorescent glow, ${BARINGS_STYLE}`, 'barings_s2_b'),
      broll('C', 4.5, `Silhouette of a lone young trader seated between two glowing computer terminals inside an otherwise empty glass back-office cubicle at night, ${BARINGS_STYLE}`, 'barings_s2_c'),
      broll('D', 4.5, `Macro shot of two brass cabinet keys lying side by side on a dark green leather desk blotter under sharp warm spotlight, ${BARINGS_STYLE}`, 'barings_s2_d'),
    ],
  }),
  makeScene({
    sceneIndex: 3,
    actId: 'act_3_mechanics',
    beatIntent: 'MATH',
    label: 'गुप्त खाता 88888 का जन्म',
    role: 'mystery',
    durationSec: 23,
    hi: 'जब एक छोटी ग़लती का नुक़सान छिपाने के लिए एक गुप्त एरर अकाउंट खोला गया, तब असली खेल बिगड़ गया। जब भी बाज़ार ख़िलाफ़ जाता, लीसन नुक़सान इस गुप्त ख़ाते में डालता और लंदन को सिर्फ़ नक़ली मुनाफ़े की रिपोर्ट भेजता — जिससे बोनस बढ़ता रहा।',
    hg: 'Jab ek chhoti galti ka nuksaan chhupane ke liye secret error account khola gaya, tab khel bigad gaya. Jab bhi market against jaata, Leeson loss is secret account mein daalta aur London ko sirf fake profit dikhata — jisse bonus badhta raha.',
    capHi: 'नुक़सान गुप्त ख़ाते में, मुनाफ़ा लंदन रिपोर्ट में',
    capHg: 'LOSS SECRET ACCOUNT MEIN, PROFIT REPORT MEIN',
    highlights: ['एरर', 'नुक़सान', 'लंदन'],
    visualCue: 'Dim archival computer desk showing stark ledger contrast between overflowing red warning trays and neat locked folders',
    characters: ['market_crash', 'central_bank'],
    shotType: 'dramatic_closeup',
    cameraMotion: 'zoom_in_punch',
    transition: 'fadeblack',
    moodTheme: 'crisis_crimson',
    cropPreset: 'detail_zoom',
    bgmMood: 'investigation_fraud_dossier',
    sfx: [
      { type: 'ticker_tick', offsetSec: 1.0, gainDb: -16 },
      { type: 'paper_rustle', offsetSec: 4.5, gainDb: -17 },
    ],
    overlays: {
      dataGraphic: {
        type: 'leverage_math',
        title: 'खाता 88888: नुक़सान का बढ़ता बोझ',
        unit: 'M',
        highlightNote: '1992 से 1995 के बीच हर रिस्क छिपाकर दांव दोगुना किया गया',
        durationSec: 6.5,
        dataPoints: [
          { label: '1993 अंत (GBP)', value: 23 },
          { label: '1994 अंत (GBP)', value: 208 },
          { label: 'फ़र 1995 (GBP)', value: 827 },
        ],
      },
    },
    shots: [
      broll('A', 4.6, `Close-up of thick antique dot-matrix computer printout fan-fold paper cascading silently from an old office printer into shadow, ${BARINGS_STYLE}`, 'barings_s3_a'),
      svgShot('B', 'ledger_canvas', 4.6, 'barings_88888_ledger', 'Secret error account 88888 snowball: £23M (1993) → £208M (1994) → £827M (1995)', 'barings_s3_ledger'),
      broll('C', 4.5, `Side-lit close-up of a dark steel filing cabinet drawer slightly open revealing crimson tabbed confidential folders tucked in back, ${BARINGS_STYLE}`, 'barings_s3_c'),
      broll('D', 4.5, `Overhead view of neat neatly sealed executive briefing binders stacked across a polished dark oak boardroom table in London fog light, ${BARINGS_STYLE}`, 'barings_s3_d'),
    ],
  }),
  makeScene({
    sceneIndex: 4,
    actId: 'act_4_turning_point',
    beatIntent: 'SHOCK',
    label: '17 जनवरी 1995 — कोबे भूकंप का झटका',
    role: 'twist',
    hookShift: true,
    durationSec: 23,
    hi: 'सालों से जमा बारूद को 17 जनवरी 1995 की सुबह जापान के कोबे भूकंप ने चिंगारी दिखा दी। निक्केई इंडेक्स तेज़ी से गिरा — और लीसन ने नुक़सान काटने के बजाय एक ही दिशा में और बड़े कॉन्ट्रैक्ट ख़रीद लिए, यह सोचकर कि बाज़ार पलटेगा।',
    hg: 'Saalon se jama barood ko 17 January 1995 ki subah Japan ke Kobe earthquake ne chingari dikha di. Nikkei index tezi se gira — aur Leeson ne loss cut karne ke bajay aur bade contracts kharid liye, yeh sochkar ki market paltega.',
    capHi: 'कोबे भूकंप के बाद दोगुने होते रहे दांव',
    capHg: 'KOBE QUAKE KE BAAD DOUGNE HOTE RAHE DAANV',
    highlights: ['कोबे', 'निक्केई', '1995'],
    visualCue: 'Stark dawn silhouette of damaged urban highway pillars in Japan transitioning to tense flickering trading desk shadows',
    characters: ['market_crash', 'wall_street'],
    shotType: 'dramatic_closeup',
    cameraMotion: 'pull_out_reveal',
    transition: 'wipeleft',
    moodTheme: 'crisis_crimson',
    cropPreset: 'closeup_left',
    bgmMood: 'crisis_crash_tension',
    sfx: [
      { type: 'bass_drop', offsetSec: 0.4, gainDb: -10 },
      { type: 'loss_thud', offsetSec: 6.2, gainDb: -12 },
    ],
    overlays: {
      dataGraphic: {
        type: 'line_chart',
        title: 'निक्केई गिरने के साथ नुक़सान का विस्फोट',
        unit: 'M',
        highlightNote: 'फ़रवरी 1995 में खुला नुक़सान बैंक की कुल पूँजी से दोगुना हो गया',
        durationSec: 6.8,
        dataPoints: [
          { label: 'जन 1995', value: 210 },
          { label: 'मध्य फ़र', value: 515 },
          { label: '24 फ़र', value: 827 },
        ],
      },
    },
    shots: [
      broll('A', 4.6, `Dramatic misty dawn wide shot of cracked elevated highway concrete and stark winter clouds in an industrial Japanese port city, somber respectful tone, ${BARINGS_STYLE}`, 'barings_s4_a'),
      svgShot('B', 'data_card', 4.6, 'barings_loss_spike', 'Unhedged Nikkei futures escalated loss from £210M to £827M in weeks', 'barings_s4_chart'),
      broll('C', 4.5, `Tense close-up of a trader hand gripping the edge of a worn wooden desk illuminated by pulsing deep crimson reflections, ${BARINGS_STYLE}`, 'barings_s4_c'),
      broll('D', 4.5, `Wide interior of an empty cavernous exchange floor littered with torn blank trading tickets swept beneath dark iron railings, ${BARINGS_STYLE}`, 'barings_s4_d'),
    ],
  }),
  makeScene({
    sceneIndex: 5,
    actId: 'act_5_impact',
    beatIntent: 'COMPARE',
    label: 'पूँजी से दोगुना नुक़सान और बैंक का अंत',
    role: 'reveal',
    durationSec: 22,
    hi: 'बैरिंग्स के पास कुल इक्विटी पूँजी लगभग £440 मिलियन थी — लेकिन 24 फ़रवरी 1995 तक अकेले एक डेस्क पर नुक़सान £827 मिलियन पार कर चुका था। बैंक ऑफ़ इंग्लैंड भी इसे बचाने नहीं आया, और डच समूह आईएनजी ने इसे मात्र एक पाउंड में ख़रीद लिया।',
    hg: 'Barings ke paas kul equity capital lagbhag £440 million tha — lekin 24 February 1995 tak akele ek desk par nuksaan £827 million paar kar chuka tha. Bank of England ne bhi bailout nahi kiya, aur Dutch group ING ne ise sirf £1 mein kharid liya.',
    capHi: '£440M की पूँजी, £827M का नुक़सान',
    capHg: '£440M EQUITY VS £827M LOSS',
    highlights: ['£440M', '£827M', '£1'],
    visualCue: 'Stark side-by-side imagery of Bank of England neoclassical portico in cold fog and dark locked brass vault doors',
    characters: ['central_bank', 'market_crash'],
    shotType: 'establishing_wide',
    cameraMotion: 'zoom_in_punch',
    transition: 'fadeblack',
    moodTheme: 'crisis_crimson',
    cropPreset: 'closeup_right',
    bgmMood: 'regulator_courtroom_verdict',
    sfx: [
      { type: 'gavel', offsetSec: 0.8, gainDb: -12 },
      { type: 'loss_thud', offsetSec: 5.8, gainDb: -13 },
    ],
    overlays: {
      dataGraphic: {
        type: 'bar_compare',
        title: 'बैरिंग्स पूँजी बनाम अंतिम नुक़सान',
        unit: 'M',
        highlightNote: 'कुल नुक़सान बैंक की पूरी इक्विटी से लगभग दोगुना था',
        durationSec: 6.6,
        dataPoints: [
          { label: 'कुल इक्विटी (GBP)', value: 440 },
          { label: 'अंतिम नुक़सान (GBP)', value: 827 },
        ],
      },
    },
    shots: [
      anchorShot('A', 4.5, 'barings_s1_b', 'Callback to the lone £1 coin beside the final equity deficit breakdown', 'barings_s5_cb'),
      svgShot('B', 'comparison_card', 4.6, 'barings_equity_cmp', '£440M total equity wiped out by £827M derivative loss', 'barings_s5_cmp'),
      broll('C', 4.5, `Imposing fog-wrapped neoclassical stone portico of a grand central bank building in London at bleak winter twilight, ${BARINGS_STYLE}`, 'barings_s5_c'),
      broll('D', 4.4, `Close-up of heavy dark oak double banking doors secured firmly with brass chain and dark iron padlock in soft shadow, ${BARINGS_STYLE}`, 'barings_s5_d'),
    ],
  }),
  makeScene({
    sceneIndex: 6,
    actId: 'act_6_lesson',
    beatIntent: 'CTA',
    label: 'दुनिया के बैंकों के लिए अमर सबक़',
    role: 'cta',
    durationSec: 19,
    hi: `बैरिंग्स के पतन ने दुनिया के हर बैंक को एक कठोर नियम सिखाया — जहाँ सौदा होता है, वहाँ हिसाब रखने वाला हमेशा अलग होना चाहिए। बिना नियंत्रण के बड़ा मुनाफ़ा अक्सर आने वाले तूफ़ान का पहला संकेत होता है। ${CTA_HI}`,
    hg: `Barings ke patan ne duniya ke har bank ko ek kathor niyam sikhaya — jahan sauda hota hai, wahan hisaab rakhne wala hamesha alag hona chahiye. Bina control ke bada munafa aksar toofan ka pehla sanket hota hai. ${CTA_HG}`,
    capHi: 'ट्रेडिंग और ऑडिट हमेशा अलग रखें',
    capHg: 'TRADING AUR AUDIT HAMESHA ALAG RAKHEIN',
    highlights: ['नियंत्रण', 'मुनाफ़ा', 'तूफ़ान'],
    visualCue: 'Calm amber dawn illuminating London Thames bridges and modern risk-control glass towers',
    characters: ['central_bank', 'wall_street'],
    shotType: 'establishing_wide',
    cameraMotion: 'slow_push',
    transition: 'fade',
    moodTheme: 'crisis_crimson',
    cropPreset: 'full',
    bgmMood: 'outro_cta_resolution',
    sfx: [{ type: 'profit_chime', offsetSec: 0.9, gainDb: -16 }],
    shots: [
      broll('A', 4.5, `Calm crisp dawn panorama over the River Thames and London financial skyline with warm amber sunlight slicing across glass towers, ${BARINGS_STYLE}`, 'barings_s6_a'),
      broll('B', 4.4, `Minimalist dark glass risk-committee desk with neatly aligned clean leather notebooks and warm directional architect lamp, ${BARINGS_STYLE}`, 'barings_s6_b'),
      broll('C', 4.4, `Macro shot of a vintage brass pocket balance scale sitting level and steady against deep obsidian charcoal background, ${BARINGS_STYLE}`, 'barings_s6_c'),
      broll('D', 4.3, `Subtle dark slate studio backdrop washed with restrained warm bullion rim glow fading softly toward the edges, ${BARINGS_STYLE}`, 'barings_s6_d'),
    ],
  }),
];

function buildBlueprint(params: {
  title: string;
  titleHinglish: string;
  epic: MBScriptBlueprint['epic'];
  pillar: MBScriptBlueprint['pillar'];
  sourceType: MBScriptBlueprint['sourceType'];
  sourceRef: string;
  yearTag: string;
  themeId: MBScriptBlueprint['themeId'];
  hookMood: MBScriptBlueprint['hookMood'];
  summary: string;
  characters: string[];
  hooks: MBHookOption[];
  scenes: MBSceneBeat[];
  conceptBreakdownHi: string;
  conceptBreakdownHinglish: string;
  realFacts: string[];
  thumbnailConcept: NonNullable<MBScriptBlueprint['thumbnailConcept']>;
  hashtags: string[];
  youtubeTags: string[];
  visualStyleAnchor: string;
  moodArcs: NonNullable<MBScriptBlueprint['audioBed']>['moodArcs'];
}): MBScriptBlueprint {
  const totalDurationSec = params.scenes.reduce((sum, s) => sum + s.durationSec, 0);
  const seo = buildMultiPlatformSeoPack({
    title: params.title,
    titleHinglish: params.titleHinglish,
    summary: params.summary,
    yearTag: params.yearTag,
    epic: params.epic,
    pillar: params.pillar,
    sourceType: params.sourceType,
    sourceRef: params.sourceRef,
    characters: params.characters,
    hookLine: params.hooks[0]?.spokenLine,
    ctaLoopLine: CTA_HI,
    hashtags: params.hashtags,
  });

  return {
    hookMode: 'replace_scene_1',
    selectedHookIndex: 0,
    audioBed: {
      targetLoudnessLufs: -14,
      truePeakMaxDbtp: -1.5,
      bgmDbUnderVoice: -24,
      moodArcs: params.moodArcs,
    },
    assetBudgetPolicy: {
      targetAvgBeatSec: 4.5,
      distinctAssetRatio: 0.6,
      maxBrollReuse: 2,
      maxCanvasReuse: 3,
      minReuseGapRatio: 0.2,
    },
    visualStyleAnchor: params.visualStyleAnchor,
    totalDurationSec,
    chapters: buildChapters(params.scenes),
    compliance: {
      financialDisclaimerHi:
        'यह वीडियो केवल शैक्षिक और ऐतिहासिक जानकारी के लिए है। यह निवेश सलाह नहीं है।',
      financialDisclaimerHinglish:
        'Yeh video sirf educational aur historical jaankari ke liye hai. Yeh investment advice nahi hai.',
      syntheticMediaDisclosure: true,
      alteredOrSyntheticLabel: 'AI-assisted visuals and narration',
    },
    title: params.title,
    titleHinglish: params.titleHinglish,
    epic: params.epic,
    pillar: params.pillar,
    sourceType: params.sourceType,
    sourceRef: params.sourceRef,
    language: 'hi',
    artStyle: 'cinematic_documentary',
    durationSec: 120,
    targetMinutes: 2,
    yearTag: params.yearTag,
    aspectRatio: '16:9',
    hookMood: params.hookMood,
    themeId: params.themeId,
    characters: params.characters,
    hooks: params.hooks,
    ctaLoopLine: CTA_HI,
    ctaLoopLineHinglish: CTA_HG,
    conceptBreakdownHi: params.conceptBreakdownHi,
    conceptBreakdownHinglish: params.conceptBreakdownHinglish,
    realFacts: params.realFacts,
    thumbnailConcept: params.thumbnailConcept,
    seoTitle: seo.seoTitle,
    seoTitleHinglish: `${params.titleHinglish} | Finance ki files`,
    seoDescription: seo.seoDescription,
    seoDescriptionHinglish: `${params.summary}\n\nSource: ${params.sourceRef}\n\n${CTA_HG}`,
    hashtags: seo.hashtags,
    youtubeTags: Array.from(new Set([...params.youtubeTags, ...seo.youtubeTags])).slice(0, 15),
    socialSeo: seo.socialSeo,
    scenes: params.scenes,
    generator: 'curated_vault',
  };
}

export const CURATED_2_FINANCIAL_STORIES: CuratedStorySeed[] = [
  {
    storyKey: 'fin_india_satyam_2009_audit',
    epic: 'india',
    pillar: 'scams_and_frauds',
    sourceType: 'public_filing',
    sourceRef: 'SEBI Investigation Order (2009) & Ramalinga Raju Letter, Jan 7, 2009',
    title: 'सत्यम कंप्यूटर 2009: ₹7,136 करोड़ की फ़र्ज़ी बैलेंस शीट का पूरा सच',
    summary:
      '7 जनवरी 2009 के एक पाँच पन्नों के पत्र ने भारत की चौथी सबसे बड़ी आईटी कंपनी को कैसे हिलाया — फ़र्ज़ी इनवॉइस, ₹5,040 करोड़ नक़ल नक़दी और मेटास डील के टूटने की पूरी कहानी।',
    characters: ['indian_market', 'corporate_fraud', 'audit'],
    defaultHookMood: 'twist',
    defaultTheme: 'dalal_indigo',
    script: buildBlueprint({
      title: 'सत्यम कंप्यूटर 2009: ₹7,136 करोड़ की फ़र्ज़ी बैलेंस शीट का पूरा सच',
      titleHinglish: 'Satyam Computer 2009: ₹7,136 Crore Ki Farzi Balance Sheet',
      epic: 'india',
      pillar: 'scams_and_frauds',
      sourceType: 'public_filing',
      sourceRef: 'SEBI Investigation Order (2009) & Ramalinga Raju Letter, Jan 7, 2009',
      yearTag: '2009',
      themeId: 'dalal_indigo',
      hookMood: 'twist',
      summary:
        '7 जनवरी 2009 के एक पाँच पन्नों के पत्र ने भारत की चौथी सबसे बड़ी आईटी कंपनी को कैसे हिलाया — फ़र्ज़ी इनवॉइस, ₹5,040 करोड़ नक़ल नक़दी और मेटास डील के टूटने की पूरी कहानी।',
      characters: ['indian_market', 'corporate_fraud', 'audit'],
      hooks: SATYAM_HOOKS,
      scenes: SATYAM_SCENES,
      conceptBreakdownHi:
        'बैलेंस शीट में नक़दी और रेवेन्यू बढ़ाकर दिखाने को अकाउंटिंग फ़्रॉड कहते हैं। फ़र्ज़ी इनवॉइस और झूठी बैंक रसीदों से काग़ज़ पर मुनाफ़ा बढ़ता रहता है, लेकिन असली बैंक खाते ख़ाली रहते हैं।',
      conceptBreakdownHinglish:
        'Balance sheet mein cash aur revenue badhakar dikhane ko accounting fraud kehte hain. Fake invoices aur false bank receipts se kaagaz par profit dikhta hai, par asli bank account khaali rehta hai.',
      realFacts: [
        'रामलिंगा राजू के 7 जनवरी 2009 के पत्र के अनुसार ₹5,361 करोड़ घोषित नक़दी में से ₹5,040 करोड़ काल्पनिक थी।',
        '16 दिसंबर 2008 को घोषित $1.6 बिलियन की मेटास डील निवेशकों के विरोध के कारण 12 घंटे में रद्द हुई।',
        'अप्रैल 2009 में पारदर्शी नीलामी के बाद टेक महिंद्रा ने सत्यम कंप्यूटर का अधिग्रहण किया।',
      ],
      thumbnailConcept: {
        visualScene: 'Dramatic dark Hyderabad glass IT tower corridor with a glowing mahogany executive desk and thick folded letter under warm spotlight',
        imagePrompt:
          'High-contrast YouTube documentary thumbnail background photograph, shadowy executive boardroom in Hyderabad overlooking misty blue glass skyscrapers at dawn, deep obsidian negative space on the left for title, dramatic warm tungsten spotlight illuminating a thick folded white envelope and tarnished brass pen on mahogany wood on the right, subtle crimson ambient reflection, 35mm anamorphic film grain, photorealistic editorial photography, strictly zero text, no words, no letters, no numbers, no logos.',
        imageAssetKey: '',
        imageAssetId: null,
        headlineHi: '₹7,136 करोड़ का फ़रेब',
        headlineHinglish: '₹7,136 CR ACCOUNTING FRAUD',
        subHookHi: 'बैंक खाते ख़ाली थे',
        subHookHinglish: '94% CASH MISSING',
        emotionCue: 'twist',
        colorScheme: 'Midnight indigo obsidian background, stark crimson warning glow, warm tungsten gold highlight',
      },
      hashtags: ['#SatyamScam', '#IndianStockMarket', '#CorporateFraud', '#2009', '#FinanceKiFiles'],
      youtubeTags: ['Satyam scandal 2009', 'Satyam computer fraud hindi', 'SEBI corporate governance'],
      visualStyleAnchor: `${SATYAM_STYLE}, ${NO_TEXT_SUFFIX}`,
      moodArcs: {
        hook: 'investigation_fraud_dossier',
        setup: 'corporate_boardroom',
        mystery: 'investigation_fraud_dossier',
        twist: 'crisis_crash_tension',
        reveal: 'regulator_courtroom_verdict',
        cta: 'outro_cta_resolution',
      },
    }),
  },
  {
    storyKey: 'fin_global_barings_1995_leeson',
    epic: 'crises',
    pillar: 'market_crashes',
    sourceType: 'central_bank_record',
    sourceRef: 'Bank of England — Report of the Board of Banking Supervision Inquiry into the Collapse of Barings (July 1995)',
    title: 'बैरिंग्स बैंक 1995: एक ट्रेडर ने 233 साल पुराना शाही बैंक £1 में कैसे बिकवाया?',
    summary:
      'सिंगापुर डेस्क के गुप्त खाते 88888, बिना कंट्रोल के ट्रेडिंग-सेटलमेंट, और जनवरी 1995 के कोबे भूकंप के बाद £827 मिलियन के नुक़सान से 233 साल पुराने बैंक के पतन की सच्ची कहानी।',
    characters: ['wall_street', 'market_crash', 'central_bank'],
    defaultHookMood: 'twist',
    defaultTheme: 'crisis_crimson',
    script: buildBlueprint({
      title: 'बैरिंग्स बैंक 1995: एक ट्रेडर ने 233 साल पुराना शाही बैंक £1 में कैसे बिकवाया?',
      titleHinglish: 'Barings Bank 1995: Ek Trader Ne 233-Year Bank £1 Mein Kaise Duboya?',
      epic: 'crises',
      pillar: 'market_crashes',
      sourceType: 'central_bank_record',
      sourceRef: 'Bank of England — Report of the Board of Banking Supervision Inquiry into the Collapse of Barings (July 1995)',
      yearTag: '1995',
      themeId: 'crisis_crimson',
      hookMood: 'twist',
      summary:
        'सिंगापुर डेस्क के गुप्त खाते 88888, बिना कंट्रोल के ट्रेडिंग-सेटलमेंट, और जनवरी 1995 के कोबे भूकंप के बाद £827 मिलियन के नुक़सान से 233 साल पुराने बैंक के पतन की सच्ची कहानी।',
      characters: ['wall_street', 'market_crash', 'central_bank'],
      hooks: BARINGS_HOOKS,
      scenes: BARINGS_SCENES,
      conceptBreakdownHi:
        'फ़्रंट ऑफ़िस और बैक ऑफ़िस को अलग रखना बैंकिंग की बुनियादी सुरक्षा है। जब एक ही व्यक्ति सौदे भी करे और उनका हिसाब भी रखे, तो नुक़सान छिपाकर ख़तरा दोगुना किया जा सकता है।',
      conceptBreakdownHinglish:
        'Front office aur back office ko alag rakhna banking ki buniyadi suraksha hai. Jab ek hi insaan trades bhi kare aur settlement bhi dekhe, toh losses chhupakar risk multiply ho jaata hai.',
      realFacts: [
        'बैंक ऑफ़ इंग्लैंड की जुलाई 1995 रिपोर्ट के अनुसार खाता 88888 में अंतिम नुक़सान £827 मिलियन था, जबकि कुल इक्विटी क़रीब £440 मिलियन थी।',
        '17 जनवरी 1995 के कोबे भूकंप के बाद निक्केई फ़्यूचर्स तेज़ी से गिरे और मार्जिन कॉल बेकाबू हो गए।',
        'मार्च 1995 में डच वित्तीय समूह ING ने बैरिंग्स बैंक को प्रतीकात्मक £1 में ख़रीदा।',
      ],
      thumbnailConcept: {
        visualScene: 'Stormy rainy night exterior of historic London stone merchant bank facade with a single tarnished £1 coin lit sharply on black slate',
        imagePrompt:
          'High-contrast YouTube documentary thumbnail background photograph, grand historic stone merchant bank building in London at stormy rainy night, deep uncluttered obsidian charcoal negative space on the left for title, dramatic crimson ambient backlight and sharp warm amber rim light gleaming across a single tarnished gold metal coin resting on wet black slate in the right foreground, 35mm documentary lens, photorealistic editorial photography, strictly zero text, no words, no letters, no numbers, no logos.',
        imageAssetKey: '',
        imageAssetId: null,
        headlineHi: 'एक पाउंड में बिका बैंक',
        headlineHinglish: 'SOLD FOR JUST £1',
        subHookHi: 'गुप्त खाता 88888',
        subHookHinglish: '£827M TRADER LOSS',
        emotionCue: 'twist',
        colorScheme: 'Obsidian slate background, dramatic crimson rim light, tarnished bullion coin gold',
      },
      hashtags: ['#BaringsBank', '#MarketCrash', '#FinancialHistory', '#1995', '#FinanceKiFiles'],
      youtubeTags: ['Barings bank collapse 1995', 'Nick Leeson hindi', 'Bank of England report 1995'],
      visualStyleAnchor: `${BARINGS_STYLE}, ${NO_TEXT_SUFFIX}`,
      moodArcs: {
        hook: 'crisis_crash_tension',
        setup: 'corporate_boardroom',
        mystery: 'investigation_fraud_dossier',
        twist: 'crisis_crash_tension',
        reveal: 'regulator_courtroom_verdict',
        cta: 'outro_cta_resolution',
      },
    }),
  },
];
