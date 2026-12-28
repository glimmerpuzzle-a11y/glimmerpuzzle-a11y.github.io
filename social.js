'use strict';
// Glimmer sharing text and the "may we ask for a Play rating now?" rule (no DOM, no Capacitor).
// - The shared link is the Play listing in the Android app (its own origin is https://localhost/,
//   a dead link for everybody else) and the page itself on the web.
// - Google's in-app review card may be requested only after a solved puzzle, never in the tutorial,
//   once the player has minSolved solved puzzles on minDays different days, not within adGap of
//   an ad, not right before one, and at most once per askGap. No question before it, no button,
//   no reward. Google decides whether the card really appears and does not tell the app.

(function (root) {
  const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.glimmerpuzzle.game';
  const DAY = 24 * 60 * 60 * 1000;
  const REVIEW = { minSolved: 5, minDays: 2, askGap: 60 * DAY, adGap: 5 * 60 * 1000 };

  const shareLink = ({ native, origin, pathname }) => (native ? PLAY_URL : `${origin}${pathname}`);

  // r: a daily result { num, n, time, hints }. time: formatted clock, noHints: translated words.
  function shareText({ r, time, streak, noHints, link }) {
    const glyphs = '🏮'.repeat(Math.min(r.n, 8));
    return `Glimmer #${r.num} ${r.n}×${r.n}\n${glyphs}\n⏱ ${time} · ${r.hints ? `💡 ${r.hints}` : `✨ ${noHints}`} · 🔥 ${streak}\n${link}`;
  }

  // store.review = { days: [last solve days, at most minDays], askedAt: ms }; wrong shapes count as empty.
  function reviewState(store) {
    const v = store.review && typeof store.review === 'object' ? store.review : {};
    return {
      days: Array.isArray(v.days) ? v.days.filter((d) => typeof d === 'string') : [],
      askedAt: typeof v.askedAt === 'number' && isFinite(v.askedAt) ? v.askedAt : 0,
    };
  }
  function noteSolve(store, day) {
    const s = reviewState(store);
    if (!s.days.includes(day)) s.days = [...s.days, day].slice(-REVIEW.minDays);
    store.review = s;
  }
  function noteAsked(store, now) { store.review = { ...reviewState(store), askedAt: now }; }
  // Dailies solved before this version carry their date, so they count as days too.
  function solveDays(store) {
    const days = new Set(reviewState(store).days);
    for (const x of Object.values(store.daily || {})) if (x && typeof x.date === 'string') days.add(x.date);
    return days.size;
  }

  // lastAdAt: when an ad was last requested or on screen in this session (0 = never); adNext: an ad follows this puzzle.
  function reviewDue({ store, now, native, tutorial, lastAdAt, adNext }) {
    if (!native || tutorial || adNext) return false;
    if (!(store.solved >= REVIEW.minSolved) || solveDays(store) < REVIEW.minDays) return false;
    if (lastAdAt && now - lastAdAt < REVIEW.adGap) return false;
    const { askedAt } = reviewState(store);
    return !askedAt || now - askedAt >= REVIEW.askGap;
  }

  const api = { PLAY_URL, REVIEW, shareLink, shareText, noteSolve, noteAsked, solveDays, reviewDue };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GlimmerSocial = api;
})(this);
