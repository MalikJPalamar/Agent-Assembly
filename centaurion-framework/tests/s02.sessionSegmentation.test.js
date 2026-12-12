'use strict';

const {
  DEFAULT_GAP_MS,
  toTimestamp,
  segmentSessions,
  mergeOverlappingSessions,
  summarizeSessions,
} = require('../src/s02/sessionSegmentation');

describe('s02 sessionSegmentation - toTimestamp', () => {
  test('accepts numeric timestamps', () => {
    expect(toTimestamp({ timestamp: 1000 })).toBe(1000);
  });

  test('accepts Date objects', () => {
    const d = new Date('2024-01-01T00:00:00.000Z');
    expect(toTimestamp({ timestamp: d })).toBe(d.getTime());
  });

  test('accepts ISO strings', () => {
    expect(toTimestamp({ timestamp: '2024-01-01T00:00:00.000Z' })).toBe(
      Date.parse('2024-01-01T00:00:00.000Z')
    );
  });

  test('throws on missing/invalid timestamp', () => {
    expect(() => toTimestamp({})).toThrow(TypeError);
    expect(() => toTimestamp({ timestamp: 'not-a-date' })).toThrow(TypeError);
    expect(() => toTimestamp(null)).toThrow(TypeError);
    expect(() => toTimestamp({ timestamp: {} })).toThrow(TypeError);
  });
});

describe('s02 sessionSegmentation - segmentSessions', () => {
  test('returns empty array for empty input', () => {
    expect(segmentSessions([])).toEqual([]);
  });

  test('throws for non-array input', () => {
    expect(() => segmentSessions('nope')).toThrow(TypeError);
  });

  test('throws for invalid gapMs', () => {
    expect(() => segmentSessions([{ timestamp: 0 }], 'bad')).toThrow(TypeError);
  });

  test('single reading produces one zero-duration session', () => {
    const sessions = segmentSessions([{ timestamp: 1000, hr: 70 }]);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      start: 1000,
      end: 1000,
      durationMs: 0,
      count: 1,
    });
    expect(sessions[0].readings).toHaveLength(1);
  });

  test('consecutive readings within gap form a single session', () => {
    const readings = [
      { timestamp: 0 },
      { timestamp: 60000 },
      { timestamp: 120000 },
    ];
    const sessions = segmentSessions(readings, DEFAULT_GAP_MS);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].start).toBe(0);
    expect(sessions[0].end).toBe(120000);
    expect(sessions[0].count).toBe(3);
  });

  test('readings separated beyond gap split into multiple sessions', () => {
    const readings = [
      { timestamp: 0 },
      { timestamp: 60000 },
      { timestamp: 20 * 60 * 1000 }, // 20 min later, beyond default 5 min gap
      { timestamp: 20 * 60 * 1000 + 30000 },
    ];
    const sessions = segmentSessions(readings);
    expect(sessions).toHaveLength(2);
    expect(sessions[0].count).toBe(2);
    expect(sessions[1].count).toBe(2);
  });

  test('sorts unsorted input by timestamp before segmenting', () => {
    const readings = [
      { timestamp: 300000, tag: 'c' },
      { timestamp: 0, tag: 'a' },
      { timestamp: 60000, tag: 'b' },
    ];
    const sessions = segmentSessions(readings, 10 * 60 * 1000);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].readings.map((r) => r.tag)).toEqual(['a', 'b', 'c']);
  });

  test('custom gapMs controls split granularity', () => {
    const readings = [
      { timestamp: 0 },
      { timestamp: 1000 },
      { timestamp: 2500 },
    ];
    const tight = segmentSessions(readings, 500);
    expect(tight).toHaveLength(3);

    const loose = segmentSessions(readings, 5000);
    expect(loose).toHaveLength(1);
  });

  test('negative gapMs forces every reading into its own session', () => {
    const readings = [{ timestamp: 0 }, { timestamp: 1 }, { timestamp: 2 }];
    const sessions = segmentSessions(readings, -1);
    expect(sessions).toHaveLength(3);
    sessions.forEach((s) => expect(s.count).toBe(1));
  });

  test('does not mutate the original readings array', () => {
    const readings = [{ timestamp: 300000 }, { timestamp: 0 }];
    const copy = readings.slice();
    segmentSessions(readings);
    expect(readings).toEqual(copy);
  });
});

describe('s02 sessionSegmentation - mergeOverlappingSessions', () => {
  test('returns empty array for empty input', () => {
    expect(mergeOverlappingSessions([])).toEqual([]);
  });

  test('throws for non-array input', () => {
    expect(() => mergeOverlappingSessions(null)).toThrow(TypeError);
  });

  test('leaves non-overlapping sessions untouched (but sorted)', () => {
    const sessions = [
      { start: 1000, end: 2000, count: 2, readings: [{ timestamp: 1000 }, { timestamp: 2000 }] },
      { start: 0, end: 500, count: 1, readings: [{ timestamp: 0 }] },
    ];
    const merged = mergeOverlappingSessions(sessions);
    expect(merged).toHaveLength(2);
    expect(merged[0].start).toBe(0);
    expect(merged[1].start).toBe(1000);
  });

  test('merges sessions whose windows overlap', () => {
    const sessions = [
      { start: 0, end: 1000, count: 2, readings: [{ timestamp: 0 }, { timestamp: 1000 }] },
      { start: 500, end: 1500, count: 2, readings: [{ timestamp: 500 }, { timestamp: 1500 }] },
    ];
    const merged = mergeOverlappingSessions(sessions);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ start: 0, end: 1500, durationMs: 1500, count: 4 });
    expect(merged[0].readings).toHaveLength(4);
  });

  test('merges sessions that exactly touch at boundaries', () => {
    const sessions = [
      { start: 0, end: 1000, count: 1, readings: [{ timestamp: 0 }] },
      { start: 1000, end: 2000, count: 1, readings: [{ timestamp: 2000 }] },
    ];
    const merged = mergeOverlappingSessions(sessions);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ start: 0, end: 2000, count: 2 });
  });

  test('merging a chain of overlapping sessions collapses into one', () => {
    const sessions = [
      { start: 0, end: 100, count: 1, readings: [] },
      { start: 50, end: 150, count: 1, readings: [] },
      { start: 140, end: 300, count: 1, readings: [] },
    ];
    const merged = mergeOverlappingSessions(sessions);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ start: 0, end: 300, count: 3 });
  });
});

describe('s02 sessionSegmentation - summarizeSessions', () => {
  test('throws for non-array input', () => {
    expect(() => summarizeSessions('nope')).toThrow(TypeError);
  });

  test('returns zeroed summary for empty sessions', () => {
    expect(summarizeSessions([])).toEqual({
      totalSessions: 0,
      totalDurationMs: 0,
      avgDurationMs: 0,
      longestSessionMs: 0,
      totalReadings: 0,
    });
  });

  test('computes aggregate stats across sessions', () => {
    const sessions = [
      { start: 0, end: 1000, durationMs: 1000, count: 2, readings: [] },
      { start: 5000, end: 9000, durationMs: 4000, count: 5, readings: [] },
    ];
    const summary = summarizeSessions(sessions);
    expect(summary.totalSessions).toBe(2);
    expect(summary.totalDurationMs).toBe(5000);
    expect(summary.avgDurationMs).toBe(2500);
    expect(summary.longestSessionMs).toBe(4000);
    expect(summary.totalReadings).toBe(7);
  });
});

describe('s02 sessionSegmentation - end to end', () => {
  test('segment -> merge -> summarize pipeline behaves consistently', () => {
    const readings = [
      { timestamp: 0 },
      { timestamp: 60000 },
      { timestamp: 10 * 60 * 1000 },
      { timestamp: 10 * 60 * 1000 + 30000 },
      { timestamp: 40 * 60 * 1000 },
    ];
    const sessions = segmentSessions(readings, 5 * 60 * 1000);
    expect(sessions).toHaveLength(3);

    const merged = mergeOverlappingSessions(sessions);
    expect(merged).toHaveLength(3); // no overlaps given the gaps chosen

    const summary = summarizeSessions(merged);
    expect(summary.totalSessions).toBe(3);
    expect(summary.totalReadings).toBe(5);
    expect(summary.longestSessionMs).toBeGreaterThanOrEqual(0);
  });
});

