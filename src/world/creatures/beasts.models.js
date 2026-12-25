// See core/works/models.js.
export default (at) => ({
  horse: at(
    () => import('./beasts/horse.js'),
    (m, k) => m.buildHorse(k),
    { of: 'horse' },
  ),
  hawk: at(
    () => import('./beasts/hawk.js'),
    (m, k) => m.buildHawk(k),
    { of: 'hawk' },
  ),
});
