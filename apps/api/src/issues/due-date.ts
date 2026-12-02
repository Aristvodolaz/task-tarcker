// Срок задачи — календарная дата без времени (ADR-0011). «Сегодня» считается в часовом поясе бизнеса,
// а не в UTC: иначе вечером по Москве задача становилась бы просроченной на день раньше.
export const DUE_DATE_ZONE = 'Europe/Moscow';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// Принимает только существующую дату в формате YYYY-MM-DD (2026-02-30 отклоняется).
export function isValidDay(value: string): boolean {
  if (!DAY.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  // Invalid calendar dates (month 13, day 32) give NaN; toISOString() would throw RangeError on them.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Календарная дата в поясе DUE_DATE_ZONE, представленная как полночь UTC (так Prisma хранит @db.Date).
export function zonedToday(now: Date, zone: string = DUE_DATE_ZONE): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return new Date(`${get('year')}-${get('month')}-${get('day')}T00:00:00.000Z`);
}

// Закрытая задача никогда не просрочена. Срок «сегодня» ещё не просрочен: просрочка начинается на следующий день.
export function isOverdue(dueDate: Date | null, status: string, today: Date): boolean {
  return dueDate !== null && status !== 'DONE' && dueDate.getTime() < today.getTime();
}

export function dayOf(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}
