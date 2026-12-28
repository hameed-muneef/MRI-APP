import {describe, expect, it} from 'vitest';
import type {MuhasabahTrack} from './muhasabah-store';
import {partitionBridgeTracks} from './tracks-bridge-model';

function makeTrack(
  id: string,
  marks: MuhasabahTrack['marks'] = {},
  kind: MuhasabahTrack['kind'] = 'qurbah',
): MuhasabahTrack {
  return {
    id,
    kind,
    title: `مسار ${id}`,
    targetDays: 21,
    startDate: '2026-12-01',
    marks,
    archived: false,
  };
}

describe('partitionBridgeTracks', () => {
  it('keeps unmarked tracks pending and limits home variant to 2 visible pending tracks', () => {
    const tracks = [makeTrack('t1'), makeTrack('t2'), makeTrack('t3')];
    const result = partitionBridgeTracks(tracks, '2026-12-27', 'home');

    expect(result.pendingTracks.map(t => t.id)).toEqual(['t1', 't2', 't3']);
    expect(result.loggedTracks).toEqual([]);
    expect(result.visiblePendingTracks.map(t => t.id)).toEqual(['t1', 't2']);
    expect(result.remainingPendingCount).toBe(1);
    expect(result.allLogged).toBe(false);
    expect(result.allDone).toBe(false);
  });

  it('removes a track from pending once marked done today and promotes the next pending track on home', () => {
    const tracks = [
      makeTrack('t1', {'2026-12-27': 'done'}),
      makeTrack('t2'),
      makeTrack('t3'),
    ];
    const result = partitionBridgeTracks(tracks, '2026-12-27', 'home');

    expect(result.pendingTracks.map(t => t.id)).toEqual(['t2', 't3']);
    expect(result.loggedTracks.map(t => t.id)).toEqual(['t1']);
    expect(result.visiblePendingTracks.map(t => t.id)).toEqual(['t2', 't3']);
    expect(result.remainingPendingCount).toBe(0);
    expect(result.doneTodayCount).toBe(1);
    expect(result.repentedTodayCount).toBe(0);
    expect(result.allLogged).toBe(false);
    expect(result.allDone).toBe(true);
  });

  it('collapses into allLogged + allDone when every active track is marked done today', () => {
    const tracks = [
      makeTrack('t1', {'2026-12-27': 'done'}),
      makeTrack('t2', {'2026-12-27': 'done'}, 'takhliyah'),
    ];
    const result = partitionBridgeTracks(tracks, '2026-12-27', 'agenda');

    expect(result.pendingTracks).toEqual([]);
    expect(result.visiblePendingTracks).toEqual([]);
    expect(result.loggedTracks.map(t => t.id)).toEqual(['t1', 't2']);
    expect(result.allLogged).toBe(true);
    expect(result.allDone).toBe(true);
    expect(result.doneTodayCount).toBe(2);
  });

  it('distinguishes repented marks so allLogged is true while allDone is false', () => {
    const tracks = [
      makeTrack('t1', {'2026-12-27': 'done'}),
      makeTrack('t2', {'2026-12-27': 'repented'}, 'takhliyah'),
    ];
    const result = partitionBridgeTracks(tracks, '2026-12-27', 'agenda');

    expect(result.allLogged).toBe(true);
    expect(result.allDone).toBe(false);
    expect(result.doneTodayCount).toBe(1);
    expect(result.repentedTodayCount).toBe(1);
  });

  it('automatically returns tracks to pending on the next day while keeping previous days marks intact', () => {
    const tracks = [
      makeTrack('t1', {'2026-12-27': 'done'}),
      makeTrack('t2', {'2026-12-27': 'done'}),
    ];
    const tomorrow = partitionBridgeTracks(tracks, '2026-12-28', 'home');

    expect(tomorrow.allLogged).toBe(false);
    expect(tomorrow.loggedTracks).toEqual([]);
    expect(tomorrow.pendingTracks.map(t => t.id)).toEqual(['t1', 't2']);
    expect(tracks[0].marks['2026-12-27']).toBe('done');
  });

  it('shows all pending tracks without slicing in agenda variant', () => {
    const tracks = [makeTrack('t1'), makeTrack('t2'), makeTrack('t3'), makeTrack('t4')];
    const result = partitionBridgeTracks(tracks, '2026-12-27', 'agenda');

    expect(result.visiblePendingTracks.map(t => t.id)).toEqual(['t1', 't2', 't3', 't4']);
    expect(result.remainingPendingCount).toBe(0);
  });
});
