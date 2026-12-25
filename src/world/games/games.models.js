// See core/works/models.js.
const bear = (at, who) => at(() => import('./bears/model.js'), (m, k, B, t) => m.make(t, k, who), { of: 'bears' }); // prettier-ignore
export default (at) => ({ hidy: bear(at, 'hidy'), howdy: bear(at, 'howdy') });
