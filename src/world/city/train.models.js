// See core/works/models.js.
export default (at) => ({
  ctrain: at(
    () => import('./train/car.js'),
    (m, k, B, t) => m.build(k, B, t),
    { of: 'train' },
  ),
});
