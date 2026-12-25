// The animals that the workshop builds beside the page (core/works/models.js), in the order in which one is likely to come near them.
export default (at) => ({
  coyote: at(
    () => import('./beasts/coyote.js'),
    (m, k) => m.buildCoyote(k),
    { of: 'coyote' },
  ),
});
