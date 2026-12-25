// The numbers of /api/stats, as somebody at a certain address may see them.
//
// Whoever holds a share link sees how many wishes that visitor has made. If the count of a topic rose at the same moment, the
// link would tell what the new wish is about. So strangers hear of the topics only when wishes from five different hands have
// come or gone. Whoever has hung a wish or taken it down sees it counted at once: that is nothing new to them.
const TOGETHER = 5;

export function createNumbers() {
  let told = null; //          wish id -> its topics, as strangers have heard of them
  const hands = new Map(); //  wish id -> the address that hung it or took it down since then
  return {
    /** These wishes came or went by this hand. */
    touched(ids, hand) {
      for (const id of ids) hands.set(id, hand);
    },
    read(ledger, hand) {
      const out = ledger.stats(),
        here = ledger.topics();
      told ??= here;
      const news = [...new Set([...told.keys(), ...here.keys()])].filter((id) => `${told.get(id)}` !== `${here.get(id)}`);
      if (new Set(news.map((id) => hands.get(id) ?? id)).size >= TOGETHER) {
        told = here;
        hands.clear();
        return out;
      }
      for (const id of news)
        if (hands.get(id) !== hand) {
          for (const t of here.get(id) ?? []) out.topicCounts[t]--;
          for (const t of told.get(id) ?? []) out.topicCounts[t]++;
        }
      return out;
    },
  };
}
