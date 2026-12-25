// The animals that the workshop builds beside the page (core/works/models.js), in the order in which one is likely to come near them.
export default (at) => ({
  coyote: at(
    () => import('./beasts/coyote.js'),
    (m, k) => m.buildCoyote(k),
    { of: 'coyote' },
  ),
  hare: at(
    () => import('./beasts/hare.js'),
    (m, k) => m.buildHare(k),
    { of: 'rabbits' },
  ),
  magpie: at(
    () => import('./beasts/magpie.js'),
    (m, k) => m.buildMagpie(k),
    { of: 'magpie' },
  ),
  hound: at(
    () => import('./beasts/hound.js'),
    (m, k) => m.buildHound(k),
    { of: 'hound' },
  ),
  // it waits in the mirror, and is needed in one size only until the workshop has time for the finer one
  duckbill: at(
    () => import('./beasts/duckbill.js'),
    (m, k) => m.buildDuckbill(k),
    { of: 'coast-line', details: [1] },
  ),
});
