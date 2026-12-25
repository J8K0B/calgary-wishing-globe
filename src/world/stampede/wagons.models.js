// The horses of the chuckwagons, made beside the page (core/works/models.js).
const team = (at, id) => at(() => import('./wagons-horse.js'), (m, k) => m.stabled(k, id), { of: 'wagons', details: [1, 0, 2] }); // prettier-ignore
export default (at) => ({
  'wagons:chinook': team(at, 'wagons:chinook'),
  'wagons:flapjack': team(at, 'wagons:flapjack'),
  'wagons:supper': team(at, 'wagons:supper'),
  'wagons:chinook-rider': team(at, 'wagons:chinook-rider'),
  'wagons:flapjack-rider': team(at, 'wagons:flapjack-rider'),
  'wagons:supper-rider': team(at, 'wagons:supper-rider'),
});
