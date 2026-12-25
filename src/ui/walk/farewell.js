// What a walk of any length says once the wish hangs: the music box plays, it asks to come back, and the three words of the charm are to be kept.

/** The last stop. It is no secret and has no stamp, so its words stand here. Its id is that of walk.stop, and never one of the catalogue. */
export const KEY = { id: 'music-box', title: 'The music box', jp: 'オルゴール', reading: 'orugōru' };

/** turned: the year has. january: it is January here already, some hours before it turns for the globe. later: stamps that wait for the New Year. */
export function comeBack({ turned = false, january = false, later = 0 } = {}) {
  const when = turned ? 'tomorrow' : january ? 'when the year has turned' : 'in the New Year',
    stamps =
      turned || !later ? '' : later === 1 ? ', and 1 more stamp is waiting for you' : `, and ${later} more stamps are waiting for you`;
  return `Come back ${when} for more. Then you will learn whether your wish matches with someone else’s${stamps}.`;
}

/** code: the charm, if this browser still holds it; guest: somebody who leaves nothing behind; kind: of the store. Never says what the words are. */
export function keepWords({ code, guest = false, kind = 'api' } = {}) {
  if (guest) return 'You are here as a guest, so there are no three words to keep. This globe is gone once the tab is closed.';
  if (!code)
    return 'This browser does not hold the three words of your charm. Look on the device where you first gave your name: they stand there under More, Settings.';
  return `Write these three words down. They bring this globe back ${kind === 'api' ? 'on another device' : 'in this browser'}, and nobody can look them up for you.`;
}
