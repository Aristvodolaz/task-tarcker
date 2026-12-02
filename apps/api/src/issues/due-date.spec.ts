import { describe, expect, it } from 'vitest';
import { dayOf, isOverdue, isValidDay, zonedToday } from './due-date';

describe('срок задачи', () => {
  it('принимает только существующие даты YYYY-MM-DD', () => {
    expect(isValidDay('2026-12-02')).toBe(true);
    expect(isValidDay('2026-02-30')).toBe(false);
    expect(isValidDay('2026-1-2')).toBe(false);
    expect(isValidDay('02.12.2026')).toBe(false);
    expect(isValidDay('2024-02-29')).toBe(true);
    expect(isValidDay('2026-02-29')).toBe(false);
    expect(isValidDay('')).toBe(false);
  });

  it('не бросает исключение на несуществующих месяцах и днях', () => {
    expect(() => isValidDay('2026-13-01')).not.toThrow();
    expect(isValidDay('2026-13-01')).toBe(false);
    expect(isValidDay('2026-00-10')).toBe(false);
    expect(isValidDay('2026-12-32')).toBe(false);
  });

  it('меняет «сегодня» на границе дня по Москве (UTC+3), а не по UTC', () => {
    // 20:30 UTC = 23:30 в Москве, ещё 1 декабря.
    expect(dayOf(zonedToday(new Date('2026-12-01T20:30:00Z')))).toBe('2026-12-01');
    // 21:00 UTC = 00:00 в Москве, уже 2 декабря.
    expect(dayOf(zonedToday(new Date('2026-12-01T21:00:00Z')))).toBe('2026-12-02');
  });

  it('просрочка начинается на следующий день; срок сегодня не просрочен', () => {
    const today = zonedToday(new Date('2026-12-02T09:00:00Z'));
    const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
    expect(isOverdue(day('2026-12-01'), 'TODO', today)).toBe(true);
    expect(isOverdue(day('2026-12-02'), 'TODO', today)).toBe(false);
    expect(isOverdue(day('2026-12-03'), 'TODO', today)).toBe(false);
  });

  it('закрытая задача не просрочена и задача без срока тоже', () => {
    const today = zonedToday(new Date('2026-12-02T09:00:00Z'));
    expect(isOverdue(new Date('2026-12-01T00:00:00.000Z'), 'DONE', today)).toBe(false);
    expect(isOverdue(null, 'TODO', today)).toBe(false);
  });
});
