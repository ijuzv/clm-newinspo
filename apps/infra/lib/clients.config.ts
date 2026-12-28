export const clients = [
  { slug: 'acme', region: 'ap-southeast-2' },
  { slug: 'dhofar', region: 'ap-southeast-2' },
  { slug: 'globex', region: 'eu-west-1' },
] as const;

export type ClientSlug = (typeof clients)[number]['slug'];

export const getClient = (slug: string) => clients.find((c) => c.slug === slug);

export const activeRegions = () => [...new Set(clients.map((c) => c.region))];
