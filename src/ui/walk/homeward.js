// How every walk ends: the music box plays, and there is a reason to come back.

/** The last stop. It is no secret and has no brand, so its words stand here. Its id is that of walk.stop, and never one of the catalogue. */
export const KEY = { id: 'music-box', title: 'The music box' };

const NUMBERS = ['', 'One more brand is', 'Two more brands are', 'Three more brands are'];
/** turned: the year has. later: brands that wait for the New Year. */
export function comeBack({ turned = false, later = 0 } = {}) {
  const song = 'It knows one song, “Red River Valley”.';
  if (turned) return `${song} Come back tomorrow. The weather here changes its mind, and somebody else will be out.`;
  const more = later ? ` ${NUMBERS[later] ?? `${later} more brands are`} waiting for you there.` : '';
  return `${song} Come back at New Year, when the hat goes round.${more}`;
}

/** Why there is no hat check to show. code: the three words, if this browser still holds them. guest: somebody who leaves nothing behind. */
export function noWords({ code, guest = false } = {}) {
  if (guest) return 'You are here as a guest, so there is no hat check to keep. This globe is gone once the tab is closed.';
  if (code) return '';
  return 'This browser does not hold the three words of your hat check. Look on the device where you first gave your name. They are there under More, Settings.';
}
