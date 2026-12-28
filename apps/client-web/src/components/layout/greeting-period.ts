export type GreetingPeriod = 'morning' | 'afternoon' | 'evening';

/** Local-hour bands: morning before 12, afternoon before 17, else evening. */
export function greetingPeriod(date = new Date()): GreetingPeriod {
  const hour = date.getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}
