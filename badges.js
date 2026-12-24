'use strict';
// Glimmer badges (no DOM). Every badge is worked out from the progress the game already
// stores, so a player who updates gets the badges they have already earned at once.
// The day a badge was first earned is kept in store.badges = { id: 'YYYY-MM-DD' }.
// ctx: { streak } = the current daily streak (the app knows the calendar, this file does not).

(function (root) {
  const count = (o) => (o && typeof o === 'object' ? Object.keys(o).length : 0);
  const dailies = (s) => (s.daily && typeof s.daily === 'object' ? Object.values(s.daily).filter((x) => x && typeof x === 'object') : []);
  const bestStreak = (s, ctx) => Math.max(Number(s.maxStreak) || 0, Number(ctx && ctx.streak) || 0);
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);

  // value(store, ctx) -> progress number; earned when value >= need.
  const LIST = [
    { id: 'first-light', need: 1, value: (s) => num(s.solved) },
    { id: 'daily-first', need: 1, value: (s) => dailies(s).length },
    { id: 'streak-3', need: 3, value: bestStreak },
    { id: 'streak-7', need: 7, value: bestStreak },
    { id: 'streak-30', need: 30, value: bestStreak },
    { id: 'clean-7', need: 7, value: (s) => dailies(s).filter((x) => !x.hints).length },
    { id: 'quick-daily', need: 1, value: (s) => dailies(s).filter((x) => num(x.time) > 0 && x.time < 120).length },
    { id: 'archive-5', need: 5, value: (s) => count(s.archive) },
    { id: 'journey-10', need: 10, value: (s) => num(s.journey) },
    { id: 'journey-50', need: 50, value: (s) => num(s.journey) },
    { id: 'journey-100', need: 100, value: (s) => num(s.journey) },
    { id: 'lone-1', need: 1, value: (s) => num(s.lone) },
    { id: 'lone-20', need: 20, value: (s) => num(s.lone) },
    { id: 'lone-40', need: 40, value: (s) => num(s.lone) },
    { id: 'hard-clean', need: 1, value: (s) => Object.keys(s.best && typeof s.best === 'object' ? s.best : {}).filter((k) => /-2$/.test(k)).length },
    { id: 'solved-50', need: 50, value: (s) => num(s.solved) },
    { id: 'solved-250', need: 250, value: (s) => num(s.solved) },
  ];

  // Full status for the badge screen, in list order.
  function evaluate(store, ctx = {}) {
    const got = store.badges && typeof store.badges === 'object' ? store.badges : {};
    return LIST.map((b) => {
      const have = Math.max(0, Math.floor(b.value(store, ctx)));
      const earned = !!got[b.id] || have >= b.need;
      return { id: b.id, need: b.need, have: Math.min(have, b.need), earned, date: got[b.id] || null };
    });
  }
  // Record newly earned badges (with today's date) and return their ids. Earned badges are never taken away.
  function update(store, ctx, dateKey) {
    if (!store.badges || typeof store.badges !== 'object' || Array.isArray(store.badges)) store.badges = {};
    const fresh = [];
    for (const b of LIST) {
      if (store.badges[b.id]) continue;
      if (b.value(store, ctx) >= b.need) { store.badges[b.id] = dateKey; fresh.push(b.id); }
    }
    return fresh;
  }

  const api = { LIST, evaluate, update };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GlimmerBadges = api;
})(this);
