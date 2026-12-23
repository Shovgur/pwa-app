import { describe, expect, it } from 'vitest';
import {
  hourlySliceKopecks,
  kopecksToYooAmount,
  rublesIntFromKopecks,
  toKopecks,
} from '../src/money.js';

describe('money kopecks', () => {
  it('parses rubles and kopecks without float drift', () => {
    expect(toKopecks(650)).toBe(65000);
    expect(toKopecks('650.50')).toBe(65050);
    expect(toKopecks('0.10')).toBe(10);
    expect(kopecksToYooAmount(65050)).toBe('650.50');
    expect(rublesIntFromKopecks(120000)).toBe(1200);
  });

  it('prices a 45-minute pool-length slice from an hourly tariff exactly', () => {
    expect(hourlySliceKopecks(1000, 60)).toBe(100000);
    expect(hourlySliceKopecks(1200, 45)).toBe(90000);
  });
});
