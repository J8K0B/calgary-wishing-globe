import { KEPT } from './calendar.js';

// See core/works/bench.js: the workshop makes the finest detail of what a season brings.
export default () => ({ season: async ([id, given]) => (await KEPT.find((s) => s.id === id).load()).piece(given) });
