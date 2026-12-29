/* The one definition of start and due values (dates.js): the two stored shapes, reading them in a
   time zone, and reading what people type. India (UTC+05:30) is the usual reader here; New York
   checks the daylight-saving change. */
import { describe, expect, it } from 'vitest';
import * as D from '../dates.js';

const IN = 'Asia/Kolkata';
const NY = 'America/New_York';
// Monday Nov 9 2026, 3:30 PM in India.
const NOW = Date.parse('2026-11-09T10:00:00Z');

describe('the two stored shapes', () => {
  it('knows them, and nothing else is canonical', () => {
    expect(D.isCanonical('2026-11-09')).toBe(true);
    expect(D.isCanonical('2026-11-09T18:29:00.000Z')).toBe(true);
    for (const v of [
      '2026-02-31',
      '2026-11-09T18:29Z',
      '2026-11-09T23:59',
      '2026-11-09T23:59:00+05:30',
      '2026-11-09T25:00:00.000Z',
      '2026-11-09T10:60:00.000Z',
      '9 Nov',
      '',
      null,
    ])
      expect(D.isCanonical(v)).toBe(false);
  });

  it('checks API input: keeps a day, turns a zoned date-time into UTC, refuses one without a zone', () => {
    expect(D.checkWhen('2026-11-09')).toEqual({ ok: true, value: '2026-11-09' });
    expect(D.checkWhen('2026-11-09T23:59+05:30')).toEqual({ ok: true, value: '2026-11-09T18:29:00.000Z' });
    expect(D.checkWhen('2026-11-09T18:29:00Z')).toEqual({ ok: true, value: '2026-11-09T18:29:00.000Z' });
    expect(D.checkWhen('2026-11-09T23:59')).toMatchObject({ ok: false, error: expect.stringMatching(/time zone/) });
    expect(D.checkWhen('2026-02-31')).toMatchObject({ ok: false, error: 'That date doesn’t exist' });
    expect(D.checkWhen('2026-11-09T24:00Z')).toMatchObject({ ok: false });
    expect(D.checkWhen('tomorrow')).toMatchObject({ ok: false });
    for (const o of ['+99:99', '+24:00', '-05:60'])
      expect(D.checkWhen(`2026-11-09T10:00:00${o}`)).toEqual({ ok: false, error: 'That time zone offset doesn’t exist' });
  });
});

describe('reading a value in a time zone', () => {
  // 2:00 AM on Nov 10 in India is still Nov 9 in UTC: the day slice(0, 10) would get wrong.
  const early = '2026-11-09T20:30:00.000Z';

  it('gives the reader’s day and time', () => {
    expect(D.dayOf(early, IN)).toBe('2026-11-10');
    expect(D.dayOf(early, 'UTC')).toBe('2026-11-09');
    expect(D.timeOf(early, IN)).toBe('02:00');
    expect(D.dayOf('2026-11-09', NY)).toBe('2026-11-09');
    expect(D.timeOf('2026-11-09', IN)).toBe('');
    expect(D.dayOf(NOW, IN)).toBe('2026-11-09');
  });

  it('labels it for people', () => {
    expect(D.label(early, IN)).toBe('2026-11-10 02:00');
    expect(D.label(early, IN, { time: '12' })).toBe('2026-11-10 2:00 AM');
    expect(D.label(early, IN, { style: 'short', time: '12' })).toBe('Nov 10, 2:00 AM');
    expect(D.label('2026-11-09', IN, { style: 'short' })).toBe('Nov 9');
    expect(D.label(null, IN)).toBe('');
  });

  it('counts an all-day value as its whole day, in the reader’s zone', () => {
    expect(D.instant('2026-11-09', IN)).toBe(Date.parse('2026-11-08T18:30:00Z'));
    expect(D.instant('2026-11-09', IN, true)).toBe(Date.parse('2026-11-09T18:30:00Z') - 1);
    expect(D.isOverdue('2026-11-09', IN, Date.parse('2026-11-09T18:29:59Z'))).toBe(false);
    expect(D.isOverdue('2026-11-09', IN, Date.parse('2026-11-09T18:30:00Z'))).toBe(true);
    expect(D.isOverdue('2026-11-09T12:00:00.000Z', IN, Date.parse('2026-11-09T12:00:01Z'))).toBe(true);
    expect(D.isOverdue(null, IN)).toBe(false);
  });

  it('orders by the moment due: an all-day value after that day’s times, no value last', () => {
    const vals = [null, '2026-11-10', '2026-11-10T20:00:00.000Z', '2026-11-10T03:00:00.000Z'];
    expect([...vals].sort((a, b) => D.compareDue(a, b, IN))).toEqual(['2026-11-10T03:00:00.000Z', '2026-11-10', '2026-11-10T20:00:00.000Z', null]);
    expect([...vals].sort((a, b) => D.compareDue(a, b, 'UTC'))).toEqual(['2026-11-10T03:00:00.000Z', '2026-11-10T20:00:00.000Z', '2026-11-10', null]);
  });

  it('moves a value by days keeping its wall-clock time, across a daylight-saving change', () => {
    expect(D.shiftDays('2026-11-09', 7, IN)).toBe('2026-11-16');
    expect(D.shiftDays('2026-11-09T18:29:00.000Z', 7, IN)).toBe('2026-11-16T18:29:00.000Z');
    // 10:00 AM in New York on Mar 7 (EST) and a week later (EDT) are an hour apart in UTC.
    const next = D.shiftDays('2026-03-07T15:00:00.000Z', 7, NY);
    expect(next).toBe('2026-03-14T14:00:00.000Z');
    expect(D.timeOf(next, NY)).toBe('10:00');
  });

  it('turns a wall-clock day and time into the stored UTC value', () => {
    expect(D.fromWallClock('2026-11-09', '23:59', IN)).toBe('2026-11-09T18:29:00.000Z');
    expect(D.fromWallClock('2026-07-01', '09:00', NY)).toBe('2026-07-01T13:00:00.000Z');
  });

  it('moves a time the clocks skip forward, east and west of UTC, and leaves the times around it', () => {
    const at = (day, hm, tz) => D.label(D.fromWallClock(day, hm, tz), tz);
    expect(at('2026-03-08', '02:30', NY)).toBe('2026-03-08 03:30');
    expect(at('2026-03-29', '02:30', 'Europe/Berlin')).toBe('2026-03-29 03:30');
    expect(at('2026-10-04', '02:15', 'Australia/Lord_Howe')).toBe('2026-10-04 02:45'); // half an hour
    for (const hm of ['01:59', '03:00']) expect(at('2026-03-08', hm, NY)).toBe(`2026-03-08 ${hm}`);
    // 1:30 happens twice when they go back: the first one, as before.
    expect(D.fromWallClock('2026-11-01', '01:30', NY)).toBe('2026-11-01T05:30:00.000Z');
    expect(D.parseWhen('2026-03-08 2:30am', NY, NOW)).toBe('2026-03-08T07:30:00.000Z');
  });

  it('starts a day whose midnight is skipped on that day, so the day before is whole', () => {
    const CL = 'America/Santiago';
    expect(D.label(new Date(D.instant('2026-09-06', CL)).toISOString(), CL)).toBe('2026-09-06 01:00');
    // 23:30 on Sep 5 there.
    expect(D.isOverdue('2026-09-05', CL, Date.parse('2026-09-06T03:30:00Z'))).toBe(false);
    expect(D.isOverdue('2026-09-05', CL, Date.parse('2026-09-06T04:00:00Z'))).toBe(true);
  });
});

describe('reading what people type', () => {
  const read = s => D.parseWhen(s, IN, NOW);

  it('reads days, with or without a time', () => {
    expect(read('today')).toBe('2026-11-09');
    expect(read('today 11:59pm')).toBe('2026-11-09T18:29:00.000Z');
    expect(read('today at 23:59')).toBe('2026-11-09T18:29:00.000Z');
    expect(read('tomorrow 2am')).toBe('2026-11-09T20:30:00.000Z');
    expect(read('fri')).toBe('2026-11-13');
    expect(read('Friday 5pm')).toBe('2026-11-13T11:30:00.000Z');
    expect(read('monday')).toBe('2026-11-09'); // today counts
    expect(read('+3d')).toBe('2026-11-12');
    expect(read('2w')).toBe('2026-11-23');
    expect(read('next week')).toBe('2026-11-16');
    expect(read('2026-11-20')).toBe('2026-11-20');
    expect(read('2026-11-20 09:30')).toBe('2026-11-20T04:00:00.000Z');
    expect(read('2026-11-20T09:30')).toBe('2026-11-20T04:00:00.000Z');
    expect(read('5pm')).toBe('2026-11-09T11:30:00.000Z');
    expect(read('noon')).toBe('2026-11-09T06:30:00.000Z');
  });

  it('takes a date-time with a zone as it is', () => {
    expect(read('2026-11-20T09:30:00+05:30')).toBe('2026-11-20T04:00:00.000Z');
    expect(read('2026-11-20T04:00:00Z')).toBe('2026-11-20T04:00:00.000Z');
  });

  it('gives null for what it can’t read', () => {
    for (const s of ['', 'soon', '2026-02-31', '2026-11-20 25:00', 'fri 13pm', 'today at', '2026-11-20T09:30+99:99']) expect(read(s)).toBe(null);
    expect(D.parseZoned('2026-11-20T09:30+99:99', IN, NOW)).toBe(null);
  });
});

describe('time zones', () => {
  it('knows an IANA zone and nothing else', () => {
    for (const tz of ['Asia/Kolkata', 'Asia/Dubai', 'America/New_York', 'UTC', 'Asia/Calcutta']) expect(D.validZone(tz)).toBe(tz);
    // Offsets don't follow daylight saving; the rest isn't a zone at all.
    for (const v of ['+05:30', '-04:00', 'Mars/Olympus', 'IST but longer than any zone name could ever be', '', null, undefined, 5, {}])
      expect(D.validZone(v)).toBe(null);
    expect(D.validZone('x'.repeat(65))).toBe(null);
  });
  it('spells a zone one way, however it was written', () => {
    for (const v of ['aSiA/kOlKaTa', 'asia/kolkata', 'ASIA/KOLKATA']) expect(D.validZone(v)).toBe('Asia/Kolkata');
    expect(D.validZone('america/new_york')).toBe('America/New_York');
    expect(D.validZone('america/port-au-prince')).toBe('America/Port-au-Prince');
    expect(D.validZone('utc')).toBe('UTC');
    expect(D.validZone('etc/gmt+5')).toBe('Etc/GMT+5');
    // An old name stays itself (modernZone renames it), in any case.
    expect(D.validZone('asia/calcutta')).toBe('Asia/Calcutta');
    expect(D.modernZone('ASIA/CALCUTTA')).toBe('Asia/Kolkata');
    expect(D.validZone('aSiA/kOlKaTa ')).toBe(null);
  });
  it('gives today’s name for an old one, and checks it the same way', () => {
    expect(D.modernZone('Asia/Calcutta')).toBe('Asia/Kolkata');
    expect(D.modernZone('Europe/Kiev')).toBe('Europe/Kyiv');
    expect(D.modernZone('Asia/Dubai')).toBe('Asia/Dubai');
    expect(D.modernZone('+05:30')).toBe(null);
    expect(D.modernZone('Nowhere/Special')).toBe(null);
  });
  it('answers the same however many zones it has been asked about', () => {
    for (let i = 0; i < 1100; i++) D.validZone(`Nowhere/Place_${i}`);
    expect(D.validZone('Asia/Kolkata')).toBe('Asia/Kolkata');
    expect(D.validZone('Nowhere/Place_1050')).toBe(null);
    expect(D.validZone('Asia/Singapore')).toBe('Asia/Singapore');
  });
});

describe('words for people on other clocks', () => {
  it('names the zone of a timed value, never of an all-day one', () => {
    expect(D.label('2026-11-10T13:00:00.000Z', 'Asia/Dubai', { zone: true })).toBe('2026-11-10 17:00 GMT+4');
    expect(D.label('2026-11-09T20:30:00.000Z', 'Asia/Kolkata', { zone: true, time: '12' })).toBe('2026-11-10 2:00 AM GMT+5:30');
    expect(D.label('2026-07-10T13:00:00.000Z', 'America/New_York', { zone: true, style: 'short' })).toBe('Jul 10, 09:00 EDT');
    expect(D.label('2026-11-10', 'Asia/Dubai', { zone: true })).toBe('2026-11-10');
    expect(D.label('2026-11-10T13:00:00.000Z', 'Asia/Dubai')).toBe('2026-11-10 17:00');
  });
  it('reads those words back on the same clock, and refuses a time on another', () => {
    expect(D.parseZoned('2026-11-10 17:00 GMT+4', 'Asia/Dubai')).toBe('2026-11-10T13:00:00.000Z');
    expect(D.parseZoned('2026-11-10 5:00 PM GMT+4', 'Asia/Dubai')).toBe('2026-11-10T13:00:00.000Z');
    expect(D.parseZoned('2026-11-10 17:00 GMT+4', 'Asia/Kolkata')).toBe(null);
    expect(D.parseZoned('2026-11-10 5:00 PM', 'Asia/Dubai')).toBe('2026-11-10T13:00:00.000Z');
    expect(D.parseZoned('2026-11-10', 'Asia/Dubai')).toBe('2026-11-10');
  });
});
