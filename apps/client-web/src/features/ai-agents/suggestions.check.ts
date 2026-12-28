import { readFileSync } from 'node:fs';
import {
  AI_AGENTS_DEFAULT_WIDTH,
  AI_AGENTS_MAX_WIDTH,
  AI_AGENTS_MIN_WIDTH,
  AI_AGENT_QUESTIONS,
  clampAiAgentsWidth,
  filterAiAgentQuestions,
  parseAiAgentsPlacement,
} from './suggestions.js';
import { PERMISSIONS } from '../../lib/permissions/constants.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

assert(clampAiAgentsWidth(100) === AI_AGENTS_MIN_WIDTH, 'clamps min');
assert(clampAiAgentsWidth(900) === AI_AGENTS_MAX_WIDTH, 'clamps max');
assert(
  clampAiAgentsWidth(AI_AGENTS_DEFAULT_WIDTH) === AI_AGENTS_DEFAULT_WIDTH,
  'keeps default',
);
assert(parseAiAgentsPlacement(null) === 'float', 'default float');
assert(parseAiAgentsPlacement('dock') === 'dock', 'dock');
assert(parseAiAgentsPlacement('float') === 'float', 'float');
assert(parseAiAgentsPlacement('nope') === 'float', 'invalid → float');

const ids = (granted: readonly string[]) =>
  filterAiAgentQuestions({
    canAny: (codes) => codes.some((c) => granted.includes(c)),
  }).map((q) => q.id);

assert(AI_AGENT_QUESTIONS.length <= 6, 'at most 6 cards');
assert(ids([]).join() === 'rfps-awaiting-me', 'no module grant still shows RFPs awaiting me');
assert(
  ids(Object.values(PERMISSIONS)).join() ===
    'proposals-awaiting-me,proposals-awarded,rfps-awaiting-me,contracts-awaiting-me,renewal-risk,vendor-summary',
  'all permissions → proposal, rfp, lifecycle, repository, vendor',
);
assert(
  ids([PERMISSIONS.VIEW_CONTRACT_REPOSITORY_PAGE]).join() ===
    'rfps-awaiting-me,renewal-risk',
  'repository page → renewal risk plus always-on RFP card',
);
assert(
  ids([PERMISSIONS.VIEW_CONTRACT_APPROVE_LIST_TAB]).join() ===
    'rfps-awaiting-me,contracts-awaiting-me',
  'approve tab → contracts awaiting me plus always-on RFP card',
);
assert(
  ids([PERMISSIONS.VIEW_CONTRACT_MY_REQUEST_TAB, PERMISSIONS.VIEW_CONTRACT_TEAM_REQUEST_TAB])
    .join() === 'rfps-awaiting-me',
  'other contract tabs do not unlock the contract approval card',
);
assert(
  ids([PERMISSIONS.VIEW_VENDOR_PAGE]).join() === 'rfps-awaiting-me,vendor-summary',
  'vendor page',
);
assert(
  ids([PERMISSIONS.VIEW_PROPOSALS_PAGE]).join() ===
    'proposals-awaiting-me,proposals-awarded,rfps-awaiting-me',
  'proposals page → both proposal cards plus always-on RFP card',
);

const keyOf = (path: string) => path.split('.')[1];
for (const lang of ['en', 'ar']) {
  const url = new URL(
    `../../../../../libs/language/src/locales/${lang}/aiAgents.json`,
    import.meta.url,
  );
  const agents: Record<string, Record<string, string> | undefined> = JSON.parse(
    readFileSync(url, 'utf8'),
  ).agents;
  for (const q of AI_AGENT_QUESTIONS) {
    const entry = agents[keyOf(q.promptKey)];
    assert(
      entry?.name && entry.description && entry.prompt,
      `${lang} copy for ${q.id}`,
    );
  }
}

console.log('ai-agents-data.check: ok');
