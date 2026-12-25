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
});
