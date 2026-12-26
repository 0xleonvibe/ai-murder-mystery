// Writes .asset-runs/audio.jobs.json: every sound that does not depend on a script (UI effects, ambience, and
// music per visual theme). Spoiler-free by construction, so it can run before the cases are written.
//   node scripts/assets/audio-jobs.mjs && node scripts/assets/run-jobs.mjs .asset-runs/audio.jobs.json
import fs from 'node:fs';

const DRY = 'Dry, close, clean studio recording of a single event. Starts immediately, no music, no background noise, natural short decay.';
const SFX = {
  tap: [0.6, 'A fingertip lightly tapping thick cotton paper once. Very soft and short.'],
  confirm: [0.8, 'A small brass latch clicking shut once, precise and satisfying, with a faint wooden body.'],
  back: [0.7, 'A sheet of heavy paper sliding back a few centimetres on a wooden desk, once.'],
  page: [0.6, 'One sheet of soft paper turned quickly and lightly: a single short brush of paper. Light, not crisp.'],
  open: [1.1, 'Opening a cloth-bound dossier folder on a wooden desk, soft cloth and paper movement.'],
  close: [0.9, 'Closing a cloth-bound dossier folder on a wooden desk with a soft padded thump.'],
  type: [0.5, 'One single mechanical typewriter key strike, muted, distant, very short.'],
  discover: [1.8, 'One single soft note in the upper middle register of a felt piano, touched gently, with the faintest warm cello harmonic behind it, fading naturally into silence. Quiet curiosity, like noticing a small thing in lamplight. One note only: no chord, no melody, no chimes, no sweep.'],
  evidence: [2.2, 'A small solid object lifted from a wooden desk and set down softly on felt, then one single warm low piano note with a quiet cello harmonic beneath it, fading naturally. Quiet significance. No guitar, no chord, no melody.'],
  examine: [1.0, 'A glass magnifying lens set gently on paper, small glass and brass contact, once.'],
  locked: [1.0, 'An old iron door handle turned once and refusing, dull metal rattle.'],
  unlock: [1.6, 'An old key turning in a heavy lock, two-stage clunk, then the door easing open a crack.'],
  record: [0.9, 'A fountain pen drawing one confident underline on smooth paper in a single continuous stroke, soft and close. One stroke only.'],
  present: [1.0, 'A thick card slapped flat onto a hardwood table, firm, close.'],
  break: [3.0, 'Dramatic breakthrough hit: a sharp crack of splitting ice, a deep cinematic drum impact, then a ringing low piano cluster decaying into silence. Powerful, tasteful.'],
  miss: [1.4, 'A dull muffled thud on a covered drum and, together with it and just as loud, a short sour low cello note that dies away. Understated failure, not comic.'],
  lamp: [1.3, 'Someone gently blows out an oil lamp: one soft, clearly audible breath of air, then the faint hiss and crackle of the glowing wick dying away. No metal click, no voice.'],
  link: [1.2, 'A cotton thread pulled taut between two pins, one soft plucked low string with quick decay.'],
  solve: [2.8, 'Realisation: three soft piano notes resolving upward over a warm bowed string swell, elegant and restrained.'],
  stamp: [1.3, 'A heavy wooden seal pressed into ink paste and stamped firmly on paper on a wooden desk.'],
  round: [1.8, 'Exactly one deep stroke on a large taut drum with a padded mallet in a dark hall, rich low body, short natural tail. One hit only: no flam, no rim click, no second hit.'],
  stage: [3.6, 'Cinematic chapter transition: a low string riser into one deep soft drum hit and a long airy decay.'],
  win: [4.5, 'Case solved: one full, warm, low major chord on a grand piano, played softly and held with the pedal, a solo cello holding the root note underneath, ringing out slowly into complete silence. Dignified, at peace. One chord only: no melody, no brass, no bells, no drums, no sudden ending.'],
  fail: [4.0, 'A case gone cold: a solo cello plays three slow, sustained, descending bowed notes, mournful and restrained, fading into a soft cold draft of wind and silence. No slide, no staccato, nothing comic.'],
};

const LOOP = 'Continuous, even, steady level from first to last second so it can loop. No music, no speech, no sudden loud events.';
const AMBIENCE = {
  blizzard: 'Inside an old mountain mansion at night while a heavy snowstorm rages outside: a deep, broad, airy rush of wind behind thick stone walls, dense and even like distant surf, fine snow hissing against the window panes.',
  fireplace: 'A large stone fireplace burning steadily in a quiet high-ceilinged room, heard from a comfortable distance: warm soft flame purr, gentle subdued ember crackle with natural room acoustics, barely audible wind outside. No loud pops, no twigs snapping close by, no wood knocks.',
  wind_attic: 'A cold dusty attic: a thin steady wind whistling softly through narrow gaps in the roof boards, hollow room air, now and then a very faint wooden creak. No banging shutters, no groans or growls, no silent gaps.',
  machine_room: 'A small deserted basement plant room: low steady hum of an old generator, water ticking in pipes, slight metallic resonance. Nobody is there: no breathing, no sighs, no murmuring, no footsteps.',
  rain_street: 'Steady gentle night rain on a quiet 1930s cobblestone lane: soft even patter, water flowing in stone gutters, a very faint steel-wheeled tram far away. No cars, no tyres on wet asphalt, no knocks or clanks close by, no thunder.',
  city_night: 'A 1930s city late at night, heard from a high upper-floor window: quiet night air, soft wind, a steel-wheeled tram rumbling slowly very far away, rarely a faint muffled bell. No modern traffic, no passing engines, no car horns, no shouting.',
  dance_hall: 'An empty 1930s ballroom in the early hours: the spacious room tone of a large wooden hall, still dusty air, rarely a floorboard settling softly far away. No crowd, no footsteps, no slamming doors, no impacts.',
  quiet_room: 'A quiet old furnished room at night: soft warm room tone and still air, and far across the room a slow antique wall clock ticking very gently, muffled. No loud close ticking, no metallic knocking, no breathing or sighing.',
  night_insects: 'A quiet courtyard on a warm night in old China: a few field crickets chirping softly in a gentle rhythm, a light breeze in bamboo leaves, water trickling very faintly far away. No shrieks, no screams, no bird calls, no dense cicada hiss.',
  temple: 'The courtyard of an old Chinese mountain temple at dusk: a light mountain breeze through pine needles, a few distant birds, tiny bronze eave bells chiming rarely and very softly. No gongs, no heavy bell strikes, no rain, no chanting, no swell towards the end.',
  river: 'A river ferry landing at night: slow water lapping on wooden hulls, ropes creaking, light wind.',
  train: 'Inside a wooden passenger train carriage travelling steadily: rhythmic rail clatter, soft carriage creaks.',
};

// Beyond about 55 seconds the generator falls silent and goes on with a different piece. Loops are therefore made of
// two short takes that build-audio.mjs joins; title and truth have to end in time. One key per case, because takes in
// distant keys do not follow one another well.
const THEMES = {
  tutorial: ['C minor', 'Restrained cinematic cosy-mystery chamber score: warm pizzicato strings and double bass, soft upright piano, a quiet clarinet in its low register, barely brushed snare, small natural room.',
    'No cartoon effects, no slide whistles, no shrill woodwinds, no cocktail jazz.'],
  storm: ['A minor', 'Cold Nordic-noir chamber score: felt piano, softly struck and bowed vibraphone, muted low cello and plucked double bass, distant sub pulse, glassy harmonics, spacious cold room.',
    'No high violins, no piercing harmonics, no trailer drums, no brass.'],
  tang: ['D minor', 'Restrained dark cinematic score of ancient China: resonant guqin, sparse pipa harmonics, low breathy xiao flute, low skin drum, distant bronze bell, wide dark hall.',
    'No high flute, no whistling, no bird sounds, no festival percussion, no organ, no trailer drums, no crowd.'],
  shanghai: ['G minor', 'Smoky 1930s Shanghai jazz noir trio: upright piano, plucked double bass, whisper-soft brushed drums, late-night melancholy, small club after closing time.',
    'No harmonica, no accordion, no saxophone, no erhu, no smooth jazz, no synthetic strings.'],
};
const LOOPED = 'One continuous piece: the same instruments, tempo and loudness from the first second to the last, no pauses, no climax, no change of style.';
const ENDED = 'One continuous piece that comes to a complete, quiet end within the given time: no silence in the middle, nothing after the last chord has faded.';
const CUES = {
  // Two whole rounds of eight bars at this tempo last 58 seconds: too long for one take.
  title: [55, `Main theme, about 66 BPM, starting on the first beat. A simple, memorable, elegant eight-bar melody, stated clearly once. Then its last four bars return with fuller accompaniment and slow down into one quiet final chord at about 0:45, which rings out alone and has faded completely by 0:53. ${ENDED}`],
  explore: [50, `Underscore for quietly searching rooms, about 72 BPM. Sparse, curious, unobtrusive, lots of air, gentle forward motion, no strong melody. ${LOOPED}`],
  interview: [50, `Underscore for a tense conversation while the player reads, about 60 BPM. A very sparse low pulse and quiet held chords, watchful, the middle register left open. ${LOOPED}`],
  tension: [50, `Pressure rising, about 92 BPM. An insistent low ostinato, tightening harmony, controlled dread. ${LOOPED}`],
  deduce: [50, `Thinking music, about 84 BPM. Light interlocking repeating patterns, focused, clever, calm clarity. ${LOOPED}`],
  showdown: [50, `Final confrontation, about 108 BPM. A steady driving pulse from the first bar on, bold low register, decisive, taut, controlled. ${LOOPED}`],
  truth: [55, `The truth is told, about 58 BPM. One solo instrument carries a tender, sorrowful, simple melody over very sparse accompaniment, slowing down towards a soft final chord. ${ENDED}`],
};

const CLUB = 'recorded live by an acoustic trio in a small 1930s Shanghai club after closing time: a warm old upright piano with a soft, felt-like touch, plucked double bass with fingers on gut strings, wire brushes sweeping in one continuous whisper on a snare drum. Close microphones, the intimate wooden room audible, natural human timing. The same three instruments from the first bar to the last.';
/**
 * Instead of the style of the theme, where that one leads a cue astray: plucked strings and a clarinet under pressure sound
 * comic, a flute takes the lead in what has to stay behind a conversation, and a trio that is only named changes its
 * instruments on the way.
 */
const OWN_STYLE = {
  'shanghai/title': `A slow jazz ballad ${CLUB}`,
  'shanghai/interview': `Dark, sparse late-night jazz ${CLUB}`,
  'shanghai/deduce': `Quiet jazz with the regularity of clockwork, ${CLUB}`,
  'shanghai/truth': 'A sorrowful slow ballad for one warm old upright piano with a soft, felt-like touch, recorded at night in a small 1930s Shanghai club after closing time; here and there a single low plucked note of a double bass. Close microphones, the intimate wooden room audible, every note round and dark with a long natural decay.',
  'tang/interview': 'Restrained dark cinematic score of ancient China, all in the low register: a soft skin drum pulsing like a slow heartbeat, deep resonant guqin notes that ring into one another, a sustained low bowed drone underneath, wide dark hall.',
  'tutorial/tension': 'Restrained cinematic mystery chamber score, serious and dark: bowed double bass and cello, low soft piano, a muted pulse, small natural room. No pizzicato, nothing sneaking or playful.',
};

const jobs = [];
for (const [name, [seconds, text]] of Object.entries(SFX)) {
  // The generator is unreliable below ~2 s, so ask for a longer clip and trim the silence afterwards.
  jobs.push({ id: `sfx/${name}`, type: 'audio', seconds: Math.max(2, seconds + 0.8), out: `.asset-runs/raw/sfx/${name}.wav`, prompt: `${text} ${DRY}` });
}
for (const [name, text] of Object.entries(AMBIENCE)) {
  jobs.push({ id: `ambience/${name}`, type: 'audio', seconds: 45, out: `.asset-runs/raw/ambience/${name}.wav`, prompt: `${text} ${LOOP}` });
}
for (const [theme, [key, style, avoid]] of Object.entries(THEMES)) {
  for (const [cue, [seconds, text]] of Object.entries(CUES)) {
    jobs.push({
      id: `music/${theme}/${cue}`, type: 'audio', seconds, out: `.asset-runs/raw/music/${theme}/${cue}.wav`,
      prompt: ['Instrumental game music.', OWN_STYLE[`${theme}/${cue}`] ?? style, text, `In ${key} throughout, no change of key.`,
        'Natural acoustic recording, high-quality mix. No vocals, no humming, no voice-like pads, no shouts.', avoid].join(' '),
    });
  }
}
fs.mkdirSync('.asset-runs', { recursive: true });
fs.writeFileSync('.asset-runs/audio.jobs.json', JSON.stringify(jobs, null, 1));
console.log(`${jobs.length} audio jobs (${Object.keys(SFX).length} sfx, ${Object.keys(AMBIENCE).length} ambience, ${Object.keys(THEMES).length * Object.keys(CUES).length} music)`);
