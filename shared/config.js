// Facts the page and the server must agree on.
// Everything in shared/ is plain JavaScript without browser or Node APIs, so both sides decide alike.

export const VERSION = '1.0.0';

/** The year that is about to begin. */
export const YEAR = 2027;

/** Hours that clocks in Calgary are ahead of UTC, all year round: Alberta gave up changing its clocks in November 2026. */
export const UTC_OFFSET = -6;

/** Midnight in Calgary as 2027 begins: one instant for every visitor. Ballots close, the names go round in the hat. The server's CHANGEOVER_AT overrides it. */
export const CHANGEOVER_AT = '2027-01-01T00:00:00-06:00';

/** Canada's crisis line (call or text 9-8-8), offered gently when words on a ballot sound like a crisis. The server's HELPLINE_URL overrides it. */
export const HELPLINE_URL = 'https://988.ca/';

export const LIMITS = {
  name: 20, //       characters in a first name, as a reader counts them (grapheme clusters)
  idea: 60, //       characters in an idea of one's own for the Dome, counted the same way
  why: 140, //       characters in the line that says why
  units: 1200, //    and a cap on the raw length of either: one "character" can hide a long tail of joined emoji
  inside: 280, //    what the winner would like to see inside a globe of their own
  plaque: 24, //     and the name that goes on its plaque
  fullName: 80,
  contact: 120, //   an email address or a phone number
  egg: 40, //        letters in the id of a secret
  eggs: 200, //      secrets one visitor can record
  brands: 42, //     and so many there are to find: nobody is ever said to have more (src/eggs/catalog.js)
};

/** Whoever is drawn has so many days to answer. After that the keeper may draw another name (npm run draw). The page /draw says so too. */
export const CLAIM_DAYS = 30;

/** The calendar day in Calgary at an instant, "2026-12-31". */
export const calgaryDay = (ms) => new Date(ms + UTC_OFFSET * 3.6e6).toISOString().slice(0, 10);
