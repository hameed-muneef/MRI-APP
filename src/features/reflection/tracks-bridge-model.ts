import type {MuhasabahTrack} from './muhasabah-store';

export type TracksBridgeVariant = 'home' | 'agenda';

export type TracksBridgePartition = {
  pendingTracks: MuhasabahTrack[];
  loggedTracks: MuhasabahTrack[];
  visiblePendingTracks: MuhasabahTrack[];
  remainingPendingCount: number;
  allLogged: boolean;
  allDone: boolean;
  doneTodayCount: number;
  repentedTodayCount: number;
};

/**
 * Splits active tracks for `todayKey` into unlogged (pending) tracks shown for action
 * and already-logged tracks moved into the collapsible "Logged today" drawer.
 *
 * When a track is marked on `todayKey`, it leaves `pendingTracks` immediately and
 * stays recorded in `track.marks[todayKey]` (visible in the track's days map and
 * reflection mirror). On the next day (`todayKey` changes), unmarked tracks return
 * to `pendingTracks` automatically.
 */
export function partitionBridgeTracks(
  activeTracks: MuhasabahTrack[],
  todayKey: string,
  variant: TracksBridgeVariant,
): TracksBridgePartition {
  const pendingTracks: MuhasabahTrack[] = [];
  const loggedTracks: MuhasabahTrack[] = [];
  let doneTodayCount = 0;
  let repentedTodayCount = 0;

  for (const track of activeTracks) {
    const mark = track.marks[todayKey];
    if (mark === 'done') {
      loggedTracks.push(track);
      doneTodayCount += 1;
    } else if (mark === 'repented') {
      loggedTracks.push(track);
      repentedTodayCount += 1;
    } else {
      pendingTracks.push(track);
    }
  }

  const visiblePendingTracks =
    variant === 'home' ? pendingTracks.slice(0, 2) : pendingTracks;
  const remainingPendingCount = Math.max(
    0,
    pendingTracks.length - visiblePendingTracks.length,
  );
  const allLogged = activeTracks.length > 0 && pendingTracks.length === 0;
  const allDone = loggedTracks.length > 0 && repentedTodayCount === 0;

  return {
    pendingTracks,
    loggedTracks,
    visiblePendingTracks,
    remainingPendingCount,
    allLogged,
    allDone,
    doneTodayCount,
    repentedTodayCount,
  };
}
