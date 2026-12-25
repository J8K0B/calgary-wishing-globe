// What is in the coyote's bag, and what lies in the mailbox. No DOM and no globe in here, so it can be tested (bag.test.js).
//
//   put(item)    { id, kind: 'letter' | 'postcard', title, open, read }. The same id again replaces what is known of it: nothing comes twice.
//                read: true has been read before, on whatever device, and goes straight into the mailbox
//   shift()      the next one, letters before postcards. It is out of the bag then, until keep() or put() says otherwise
//   keep(item)   it has been read and lies in the mailbox, the newest on top
export class Bag {
  constructor() {
    this.waiting = [];
    this.kept = [];
  }
  /** Returns true if there is now something to bring that was not there before. */
  put(item) {
    if (!item?.id) return false;
    const { read = false, ...o } = item,
      had = this.waiting.find((q) => q.id === o.id),
      lay = this.kept.find((q) => q.id === o.id);
    if (read) {
      this.waiting = this.waiting.filter((q) => q !== had);
      this.keep({ ...had, ...lay, ...o });
      return false;
    }
    if (had) {
      Object.assign(had, o);
      return false;
    }
    if (lay) this.kept = this.kept.filter((q) => q !== lay); // something new about it: it is brought once more
    this.waiting.push({ ...lay, ...o });
    this.waiting.sort((a, b) => (a.kind !== 'letter') - (b.kind !== 'letter')); // a stable sort: otherwise in the order in which they came
    return true;
  }
  shift() {
    return this.waiting.shift() ?? null;
  }
  keep(item) {
    const had = this.kept.find((q) => q.id === item.id);
    if (had) return Object.assign(had, item);
    this.kept.unshift(item);
    return item;
  }
  drop(id) {
    this.waiting = this.waiting.filter((q) => q.id !== id);
    this.kept = this.kept.filter((q) => q.id !== id);
  }
}
