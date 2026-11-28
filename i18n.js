'use strict';
/* Glimmer: tiny i18n layer (English + Hungarian). Loaded before app.js.
   t(key, params): a string value may hold {name} placeholders; a function value gets the
   params object (used for plurals and grammar). Missing keys fall back to English, then to the key. */
(function (root) {
  const LANG_KEY = 'glimmer-lang';
  const LANGS = ['hu', 'en'];
  const LANG_NAMES = { hu: 'Magyar', en: 'English' };

  // Hungarian: the suffix and the article of a number depend on how it is pronounced.
  const HU_SUFFIX = { 0: 's', 1: 'es', 2: 'es', 3: 'as', 4: 'es', 5: 'ös', 6: 'os', 7: 'es', 8: 'as' };
  const huNum = (v) => `${v}-${HU_SUFFIX[v] || 'es'}`; // 3 -> "3-as"
  const huArt = (v) => (v === 1 || v === 5 ? 'az' : 'a'); // az 1-es, az 5-ös, a 3-as
  const huTheNum = (v) => `${huArt(v)} ${huNum(v)}`;
  const enS = (k) => (k === 1 ? '' : 's');

  const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const HU_MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
  const HU_DAYS = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];

  const STRINGS = {
    en: {
      htmlTitle: 'Glimmer: daily logic puzzle',
      metaDesc: 'Glimmer: a daily logic puzzle. Place one lantern in every row and column; numbers count the lanterns around them.',
      back: 'Back',
      howToPlay: 'How to play',
      tagline: 'Light one lantern in every row and column.',
      dailyPuzzle: 'Daily puzzle',
      dailyStreak: 'Daily streak',
      dailyDone: ({ time, hints }) => `Solved in ${time}${hints ? `, ${hints} hint${enS(hints)}` : ', no hints'}. New puzzle at midnight.`,
      dailyIntro: 'A new puzzle every day. Same one for everyone.',
      shareToday: 'Share today\'s result',
      playToday: 'Play today\'s puzzle',
      journey: 'Journey',
      journeyAll: 'All 100 lanterns lit',
      journeyProgress: 'Level {k} of {total}',
      practice: 'Practice',
      pastDailies: 'Past dailies',
      stats: 'Stats',
      settings: 'Settings',
      journeyLit: '{done} / {total} lit',
      journeyIntro: 'Puzzles grow from 5×5 to 8×8 and from easy to hard. Light them in order.',
      level: 'Level {k}',
      levelSolved: 'Level {k}, solved',
      levelLocked: 'Level {k}, locked',
      archiveEmpty: 'Past dailies appear here from tomorrow on.',
      archiveIntro: 'Missed a day? Play it here. Past dailies do not change your streak.',
      play: 'Play',
      noVideo: 'No video right now. Try again in a moment.',
      dailyNum: 'Daily #{num}',
      size: 'Size',
      difficulty: 'Difficulty',
      levels: ['Easy', 'Medium', 'Hard'],
      bestTime: 'Best time without hints: {time}.',
      noBest: 'No best time yet.',
      levelInfo: ['Easy needs only the basic rules.', 'Medium needs one clever trick.', 'Hard needs a short "what if" chain.'],
      newPuzzle: 'New puzzle',
      threeRules: 'Three rules',
      rule1: '<b>One lantern in every row and every column.</b>',
      rule2: '<b>Numbers count the lanterns touching them</b>, diagonals included.',
      rule3: 'A numbered cell never holds a lantern.',
      rulesHow: 'Tap a cell for a lantern, tap again to mark it dark, a third time to clear it. Press and hold to mark a cell dark straight away. Every puzzle can be solved by logic alone: you never need to guess.',
      tryGuided: 'Try a guided puzzle',
      skipRules: 'Skip, I will figure it out',
      guidedPuzzle: 'Guided puzzle',
      stDailies: 'dailies',
      stStreak: 'streak',
      stBestStreak: 'best streak',
      stSolved: 'solved',
      stAvg: 'avg daily',
      stNoHint: 'no-hint days',
      bestPractice: 'Best practice times',
      sound: 'Sound',
      soundHint: 'Soft chimes when you place lanterns.',
      vibration: 'Vibration',
      vibrationHint: 'A tiny tap on supported phones.',
      dots: 'Helper dots',
      dotsHint: 'Show faint dots where a finished row or column rules cells out.',
      language: 'Language',
      replayGuided: 'Replay the guided puzzle',
      footer: 'Glimmer: an original puzzle. Progress is stored only on this device.',
      privacy: 'Privacy policy',
      privacyTitle: 'Privacy',
      privacyOffline: 'The privacy policy could not be loaded. Check your connection and try again.',
      loading: 'Lighting the lanterns…',
      hudDaily: 'Daily',
      hudGuided: 'Guided',
      hudLevel: 'Level {k} · {lvl}',
      boardLabel: 'Puzzle board',
      cellNumber: 'Row {r}, column {c}: number {v}',
      cellState: 'Row {r}, column {c}: {state}',
      stLantern: 'lantern',
      stDark: 'marked dark',
      stEmpty: 'empty',
      undo: 'Undo',
      hint: 'Hint',
      restart: 'Restart',
      confirmClear: 'Clear the board?',
      confirmVideo: 'Watch a short video for another hint?',
      wrongMarks: ({ k }) => (k === 1 ? 'This mark is not right. Tap Undo or change it.' : 'These marks are not right. Tap Undo or change them.'),
      onTrack: 'You are on track. Look at the numbers with the fewest open cells around them.',
      hintLight: ' Tap the glowing cell to light it.',
      hintDark: ' The glowing cells stay dark: press and hold to mark them.',
      hintDarkOne: ' The glowing cell stays dark: press and hold to mark it.',
      tutLight: ' Tap the glowing cell to place a lantern.',
      tutDarkMany: ' Tap a glowing cell to mark them all dark.',
      tutDarkOne: ' Tap the glowing cell to mark it dark.',
      tutIntro: 'One lantern in every row and column. Numbers count the lanterns touching them. Follow the glow.',
      // Explained deductions (rule names come from puzzle.js nextDeduction)
      'rule.line-done': ({ kind }) => `This ${kind === 'row' ? 'row' : 'column'} already has its lantern, so every other cell in it stays dark.`,
      'rule.number-full': ({ v }) => (v === 0 ? 'A 0 means no lantern may touch it, so every cell around it stays dark.'
        : `This ${v} already touches ${v} lantern${enS(v)}, so the other cells around it stay dark.`),
      'rule.number-needs': ({ v }) => `This ${v} needs every open cell around it to hold a lantern.`,
      'rule.single': ({ kind }) => `Only one cell is left in this ${kind === 'row' ? 'row' : 'column'}, so its lantern goes there.`,
      'rule.squeeze': ({ v, need, kind }) => `This ${v} still needs ${need} lantern${enS(need)}, and each ${kind === 'row' ? 'row' : 'column'} beside it can give at most one. So those ${kind === 'row' ? 'rows' : 'columns'} must place their lantern next to the ${v}, never further away.`,
      'rule.what-if': 'Imagine a lantern here: following the rules quickly leads to a broken row, column or number. So this cell stays dark.',
      youGotIt: 'You got it',
      solved: 'Solved',
      wellDone: 'Well done!',
      tutDone: 'That is everything you need. Every puzzle works the same way.',
      hintsN: ({ k }) => `${k} hint${enS(k)}`,
      noHints: 'No hints',
      streakN: 'streak {k}',
      shareResult: 'Share result',
      nextPuzzle: 'Next puzzle',
      home: 'Home',
      shareNoHints: 'no hints',
      copied: 'Copied to clipboard',
      date: ({ d }) => `${EN_DAYS[d.getDay()]}, ${EN_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`,
    },
    hu: {
      htmlTitle: 'Glimmer: napi logikai fejtörő',
      metaDesc: 'Glimmer: napi logikai fejtörő. Tegyél egy lámpást minden sorba és oszlopba; a számok megmutatják, hány lámpás van körülöttük.',
      back: 'Vissza',
      howToPlay: 'Játékszabály',
      tagline: 'Gyújts meg egy lámpást minden sorban és oszlopban.',
      dailyPuzzle: 'Napi fejtörő',
      dailyStreak: 'Napi sorozat',
      dailyDone: ({ time, hints }) => `Megoldva ${time} alatt, ${hints ? `${hints} tipp segítségével` : 'tipp nélkül'}. Éjfélkor jön az új fejtörő.`,
      dailyIntro: 'Minden nap új fejtörő, mindenkinek ugyanaz.',
      shareToday: 'Mai eredmény megosztása',
      playToday: 'Mai fejtörő indítása',
      journey: 'Kaland',
      journeyAll: 'Mind a 100 lámpás ég',
      journeyProgress: '{k}. szint a {total}-ból',
      practice: 'Gyakorlás',
      pastDailies: 'Korábbi napok',
      stats: 'Statisztika',
      settings: 'Beállítások',
      journeyLit: '{done} / {total} meggyújtva',
      journeyIntro: 'A fejtörők 5×5-östől 8×8-asig nőnek, és könnyűtől nehézig haladnak. Sorban gyújtsd meg őket.',
      level: '{k}. szint',
      levelSolved: '{k}. szint, megoldva',
      levelLocked: '{k}. szint, zárolva',
      archiveEmpty: 'A korábbi napi fejtörők holnaptól jelennek meg itt.',
      archiveIntro: 'Kihagytál egy napot? Itt bepótolhatod. A korábbi fejtörők nem számítanak bele a sorozatodba.',
      play: 'Játék',
      noVideo: 'Most nincs elérhető videó. Próbáld újra kicsit később.',
      dailyNum: 'Napi #{num}',
      size: 'Méret',
      difficulty: 'Nehézség',
      levels: ['Könnyű', 'Közepes', 'Nehéz'],
      bestTime: 'Legjobb idő tipp nélkül: {time}.',
      noBest: 'Még nincs legjobb idő.',
      levelInfo: ['A könnyűhöz elég az alapszabályok ismerete.', 'A közepeshez kell egy ügyes trükk.', 'A nehézhez egy rövid „mi lenne, ha” gondolatmenet kell.'],
      newPuzzle: 'Új fejtörő',
      threeRules: 'Három szabály',
      rule1: '<b>Minden sorban és minden oszlopban egy lámpás van.</b>',
      rule2: '<b>A számok megmutatják, hány lámpás érinti őket</b>, átlósan is.',
      rule3: 'Számot tartalmazó mezőben soha nincs lámpás.',
      rulesHow: 'Koppints egy mezőre, és lámpás kerül bele; koppints újra, és sötétnek jelölöd; harmadszorra törlöd. Ha hosszan nyomod, rögtön sötétnek jelölöd. Minden fejtörő megoldható tisztán logikával: sosem kell találgatnod.',
      tryGuided: 'Vezetett fejtörő indítása',
      skipRules: 'Kihagyom, rájövök magam',
      guidedPuzzle: 'Vezetett fejtörő',
      stDailies: 'napi fejtörő',
      stStreak: 'sorozat',
      stBestStreak: 'legjobb sorozat',
      stSolved: 'megoldva',
      stAvg: 'napi átlag',
      stNoHint: 'tipp nélküli nap',
      bestPractice: 'Legjobb gyakorlóidők',
      sound: 'Hang',
      soundHint: 'Halk csilingelés, amikor lámpást teszel le.',
      vibration: 'Rezgés',
      vibrationHint: 'Apró rezdülés a támogatott telefonokon.',
      dots: 'Segédpöttyök',
      dotsHint: 'Halvány pöttyök ott, ahol egy kész sor vagy oszlop kizár mezőket.',
      language: 'Nyelv',
      replayGuided: 'Vezetett fejtörő újra',
      footer: 'Glimmer: eredeti fejtörő. A haladásod csak ezen az eszközön tárolódik.',
      privacy: 'Adatvédelmi tájékoztató (angolul)',
      privacyTitle: 'Adatvédelem',
      privacyOffline: 'Az adatvédelmi tájékoztatót most nem sikerült betölteni. Ellenőrizd a kapcsolatot, és próbáld újra.',
      loading: 'Gyújtom a lámpásokat…',
      hudDaily: 'Napi',
      hudGuided: 'Vezetett',
      hudLevel: '{k}. szint · {lvl}',
      boardLabel: 'Játéktábla',
      cellNumber: '{r}. sor, {c}. oszlop: szám, {v}',
      cellState: '{r}. sor, {c}. oszlop: {state}',
      stLantern: 'lámpás',
      stDark: 'sötétnek jelölve',
      stEmpty: 'üres',
      undo: 'Vissza',
      hint: 'Tipp',
      restart: 'Újra',
      confirmClear: 'Törlöd a táblát?',
      confirmVideo: 'Megnézel egy rövid videót egy újabb tippért?',
      wrongMarks: ({ k }) => (k === 1 ? 'Ez a jelölés nem jó. Koppints a Vissza gombra, vagy javítsd ki.' : 'Ezek a jelölések nem jók. Koppints a Vissza gombra, vagy javítsd ki őket.'),
      onTrack: 'Jó úton jársz. Nézd azokat a számokat, amelyek körül a legkevesebb szabad mező van.',
      hintLight: ' Koppints a világító mezőre, és gyújtsd meg.',
      hintDark: ' A világító mezők sötétek: jelöld őket hosszú nyomással.',
      hintDarkOne: ' A világító mező sötét: jelöld hosszú nyomással.',
      tutLight: ' Koppints a világító mezőre, és tegyél bele lámpást.',
      tutDarkMany: ' Koppints az egyik világító mezőre, és mindet sötétnek jelölöd.',
      tutDarkOne: ' Koppints a világító mezőre, és sötétnek jelölöd.',
      tutIntro: 'Minden sorban és oszlopban egy lámpás. A számok megmutatják, hány lámpás érinti őket. Kövesd a fényt.',
      'rule.line-done': ({ kind }) => `Ebben ${kind === 'row' ? 'a sorban' : 'az oszlopban'} már van lámpás, ezért a többi mezője sötét marad.`,
      'rule.number-full': ({ v }) => (v === 0 ? 'A 0 azt jelenti, hogy egy lámpás sem érintheti, ezért körülötte minden mező sötét marad.'
        : `Ez ${huTheNum(v)} már ${v} lámpást érint, ezért a körülötte lévő többi mező sötét marad.`),
      'rule.number-needs': ({ v }) => `Ez ${huTheNum(v)} csak úgy teljesülhet, ha minden szabad szomszédjában lámpás van.`,
      'rule.single': ({ kind }) => `Ebben ${kind === 'row' ? 'a sorban' : 'az oszlopban'} már csak egy szabad mező maradt, ezért oda kerül a lámpás.`,
      'rule.squeeze': ({ v, need, kind }) => `Ez ${huTheNum(v)} még ${need} lámpást kér, és a mellette lévő ${kind === 'row' ? 'sorok' : 'oszlopok'} mindegyike legfeljebb egyet adhat. Így ezekben ${kind === 'row' ? 'a sorokban' : 'az oszlopokban'} a lámpás csak ${huTheNum(v)} mellé kerülhet.`,
      'rule.what-if': 'Képzelj ide egy lámpást: a szabályokat követve hamar elromlik egy sor, egy oszlop vagy egy szám. Ezért ez a mező sötét marad.',
      youGotIt: 'Sikerült',
      solved: 'Megoldva',
      wellDone: 'Szép munka!',
      tutDone: 'Ennyi az egész. Minden fejtörő ugyanígy működik.',
      hintsN: ({ k }) => `${k} tipp`,
      noHints: 'Tipp nélkül',
      streakN: 'sorozat: {k}',
      shareResult: 'Eredmény megosztása',
      nextPuzzle: 'Következő fejtörő',
      home: 'Főmenü',
      shareNoHints: 'tipp nélkül',
      copied: 'Vágólapra másolva',
      date: ({ d }) => `${d.getFullYear()}. ${HU_MONTHS[d.getMonth()]} ${d.getDate()}., ${HU_DAYS[d.getDay()]}`,
    },
  };

  function detect() {
    try { const s = localStorage.getItem(LANG_KEY); if (LANGS.includes(s)) return s; } catch { /* storage blocked */ }
    const navs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']);
    return /^hu\b/i.test(String(navs[0] || '')) ? 'hu' : 'en';
  }
  let lang = detect();

  function t(key, params = {}) {
    let v = STRINGS[lang][key];
    if (v === undefined) v = STRINGS.en[key];
    if (v === undefined) return key;
    if (typeof v === 'function') return v(params);
    if (typeof v !== 'string') return v;
    return v.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  }
  function setLang(l) {
    if (!LANGS.includes(l)) return;
    lang = l;
    try { localStorage.setItem(LANG_KEY, l); } catch { /* storage blocked: keep it for this session */ }
  }

  root.I18N = { t, setLang, getLang: () => lang, LANGS, LANG_NAMES, STRINGS };
})(typeof window !== 'undefined' ? window : globalThis);
