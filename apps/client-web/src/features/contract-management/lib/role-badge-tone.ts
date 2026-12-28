/** Solid role chips on list cards — color by role name (not workflow status). */

const ROLE_SOLID: Record<string, string> = {
  finance:
    'border-amber-600 bg-amber-500 text-white dark:border-amber-400 dark:bg-amber-600',
  legal:
    'border-indigo-600 bg-indigo-500 text-white dark:border-indigo-400 dark:bg-indigo-600',
  hr: 'border-rose-600 bg-rose-500 text-white dark:border-rose-400 dark:bg-rose-600',
  operations:
    'border-orange-600 bg-orange-500 text-white dark:border-orange-400 dark:bg-orange-600',
  it: 'border-cyan-600 bg-cyan-500 text-white dark:border-cyan-400 dark:bg-cyan-600',
  sales:
    'border-sky-600 bg-sky-500 text-white dark:border-sky-400 dark:bg-sky-600',
  procurement:
    'border-violet-600 bg-violet-500 text-white dark:border-violet-400 dark:bg-violet-600',
  management:
    'border-teal-600 bg-teal-500 text-white dark:border-teal-400 dark:bg-teal-600',
  admin:
    'border-brand bg-brand text-white dark:border-brand dark:bg-brand',
};

const FALLBACK =
  'border-brand bg-brand text-white dark:border-brand dark:bg-brand';

export function roleBadgeSolid(roleName: string): string {
  const key = roleName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (ROLE_SOLID[key]) return ROLE_SOLID[key]!;
  // Partial match (e.g. "Finance Manager")
  for (const [name, cls] of Object.entries(ROLE_SOLID)) {
    if (key.includes(name)) return cls;
  }
  return FALLBACK;
}
