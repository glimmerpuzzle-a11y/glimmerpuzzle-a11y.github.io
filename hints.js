'use strict';
// Glimmer hint economy and "stuck" detection (no DOM, no ads SDK).
// - Every puzzle has FREE_PER_PUZZLE free hints. After that a hint comes from the bank
//   (store.hintBank, kept across puzzles); when the bank is empty the player may choose to
//   watch a rewarded ad, which adds AD_REWARD hints to the bank. Without ads (web build)
//   hints are always free.
// - The stuck detector decides when to offer help gently: no new correct mark for IDLE
//   seconds of play, or MISTAKES new rule errors since the last progress. It never fires in
//   the first MIN_PLAY seconds, waits COOLDOWN seconds between offers, offers at most
//   MAX_OFFERS times per puzzle and goes quiet for the puzzle once the player says "Not now".

(function (root) {
  const FREE_PER_PUZZLE = 1;
  const AD_REWARD = 2;
  const STUCK = { idle: 90, mistakes: 3, minPlay: 30, cooldown: 180, maxOffers: 2 };

  const num = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? Math.floor(v) : 0);

  // What the next hint press costs: 'free', 'bank' (one banked hint) or 'ad' (offer a rewarded ad).
  function nextHintCost({ used, bank, ads, tutorial }) {
    if (tutorial || !ads) return 'free';
    if (num(used) < FREE_PER_PUZZLE) return 'free';
    if (num(bank) > 0) return 'bank';
    return 'ad';
  }

  // seconds: the puzzle clock (it only runs while the board is on screen).
  function createStuck(startSeconds = 0, cfg = STUCK) {
    let best = -1, lastProgress = num(startSeconds), mistakes = 0, offers = 0, lastOffer = -Infinity, dismissed = false;
    return {
      // correct: how many cells the player has marked in agreement with the solution.
      progress(correct, seconds) {
        if (best < 0) { best = correct; return; } // the first render is the starting point, not progress
        if (correct > best) { best = correct; lastProgress = seconds; mistakes = 0; }
      },
      mistake() { mistakes++; },
      isStuck(seconds) {
        if (dismissed || offers >= cfg.maxOffers) return false;
        if (seconds < cfg.minPlay || seconds - lastOffer < cfg.cooldown) return false;
        return mistakes >= cfg.mistakes || seconds - lastProgress >= cfg.idle;
      },
      offered(seconds) { offers++; lastOffer = seconds; lastProgress = seconds; mistakes = 0; },
      dismiss() { dismissed = true; },
      get offers() { return offers; },
    };
  }

  const api = { FREE_PER_PUZZLE, AD_REWARD, STUCK, nextHintCost, createStuck };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GlimmerHints = api;
})(this);
