import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaService } from '@clm/client-database';
import { GeminiService } from '../gemini/gemini.service.js';
import { applyGeminiEnrichment } from './apply-gemini-enrichment.js';
import { computeAnalysis, deterministicMeta } from './compute-analysis.js';
import { ENRICH_ORGANIZATION_SYSTEM } from './prompts/analyze-organization.js';
import { redactBundleForLlm } from './redact-bundle.js';
import type {
  OrganizationAnalysis,
  OrganizationFeedbackBundle,
  VendorFeedbackBundle,
} from './vendor-sentiment.types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function resolveFixturesDir(): string {
  for (const dir of [
    join(process.cwd(), 'app/vendor-sentiment/fixtures'),
    join(process.cwd(), 'apps/client-api/src/app/vendor-sentiment/fixtures'),
    join(process.cwd(), 'apps/client-api/dist/app/vendor-sentiment/fixtures'),
    join(__dirname, 'fixtures'),
    join(__dirname, 'app/vendor-sentiment/fixtures'),
  ]) {
    if (existsSync(join(dir, 'organization-feedback.bundle.json'))) return dir;
  }
  return join(process.cwd(), 'app/vendor-sentiment/fixtures');
}

const BUNDLE_FILE = join(
  resolveFixturesDir(),
  'organization-feedback.bundle.json',
);

type BundleSource = 'fixture' | 'hybrid';

type VendorDbOrg = {
  vendorId: string;
  organisationName: string;
  organisationCode: string;
};

function normKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function vendorMatchKeys(name: string, code: string): string[] {
  const keys = new Set([normKey(name), normKey(code)]);
  const first = name.split(/\s+/)[0];
  if (first) keys.add(normKey(first));
  return [...keys];
}

/** Active organisations from DB — names only; mock feedback comes from fixture. */
async function loadVendorsFromDb(db: PrismaService): Promise<VendorDbOrg[]> {
  const rows = await db.organisations.findMany({
    where: { isActive: true },
    select: {
      id: true,
      organisationName: true,
      organisationCode: true,
    },
    orderBy: { organisationName: 'asc' },
  });
  return rows.map((row) => ({
    vendorId: row.id,
    organisationName: row.organisationName,
    organisationCode: row.organisationCode,
  }));
}

/**
 * DB orgs drive the list. Overlay DB id/name onto matching fixture mock packs.
 */
function mergeFixtureWithDb(
  fixture: OrganizationFeedbackBundle,
  orgs: VendorDbOrg[],
): OrganizationFeedbackBundle {
  const usedFixtureIds = new Set<string>();
  const vendors: VendorFeedbackBundle[] = [];

  for (const org of orgs) {
    const match = fixture.vendors.find((vendor) => {
      if (usedFixtureIds.has(vendor.vendorContext.vendorId)) return false;
      const keys = new Set(
        vendorMatchKeys(
          vendor.vendorContext.vendorName,
          vendor.vendorContext.vendorName.split(/\s+/)[0] ?? '',
        ),
      );
      return vendorMatchKeys(org.organisationName, org.organisationCode).some(
        (k) => keys.has(k),
      );
    });

    if (!match) continue;

    usedFixtureIds.add(match.vendorContext.vendorId);
    vendors.push({
      ...match,
      vendorContext: {
        ...match.vendorContext,
        vendorId: org.vendorId,
        vendorName: org.organisationName,
      },
      submissions: match.submissions.map((sub) => ({
        ...sub,
        vendorId: org.vendorId,
      })),
    });
  }

  return {
    ...fixture,
    meta: {
      ...fixture.meta,
      bundleVersion: 'hybrid-v1',
      generatedAt: new Date().toISOString(),
    },
    vendors,
  };
}

function normalizeEnrichment(raw: Record<string, unknown>) {
  return {
    submissionOverrides: Array.isArray(raw.submissionOverrides)
      ? raw.submissionOverrides
      : [],
    vendorOverrides: Array.isArray(raw.vendorOverrides)
      ? raw.vendorOverrides
      : [],
    backlog: Array.isArray(raw.backlog) ? raw.backlog : [],
  };
}

@Injectable()
export class VendorSentimentService {
  private readonly logger = new Logger(VendorSentimentService.name);
  private cachedDashboard: OrganizationAnalysis | null = null;
  private cachedSource: BundleSource | null = null;

  getCachedSource(): BundleSource | null {
    return this.cachedSource;
  }

  constructor(
    private readonly gemini: GeminiService,
    private readonly db: PrismaService,
  ) {}

  loadFixtureBundle(): OrganizationFeedbackBundle {
    return JSON.parse(
      readFileSync(BUNDLE_FILE, 'utf8'),
    ) as OrganizationFeedbackBundle;
  }

  async loadBundle(): Promise<{
    bundle: OrganizationFeedbackBundle;
    source: BundleSource;
  }> {
    const fixture = this.loadFixtureBundle();
    try {
      const orgs = await loadVendorsFromDb(this.db);
      if (orgs.length > 0) {
        const hybrid = mergeFixtureWithDb(fixture, orgs);
        this.logger.log(
          `AI Insights: ${hybrid.vendors.length}/${orgs.length} DB vendor(s) matched to fixture mock data`,
        );
        return { bundle: hybrid, source: 'hybrid' };
      }
    } catch (err) {
      this.logger.warn(
        `DB vendor load failed — fixture only: ${err instanceof Error ? err.message : err}`,
      );
    }
    return { bundle: fixture, source: 'fixture' };
  }

  async getDashboard(): Promise<OrganizationAnalysis> {
    if (this.cachedDashboard) return this.cachedDashboard;
    const { bundle, source } = await this.loadBundle();
    this.cachedDashboard = computeAnalysis(bundle);
    this.cachedDashboard.meta = deterministicMeta(source, true);
    this.cachedSource = source;
    return this.cachedDashboard;
  }

  async regenerateWithGemini(): Promise<OrganizationAnalysis> {
    const { bundle, source } = await this.loadBundle();
    const base = computeAnalysis(bundle);
    base.meta = deterministicMeta(source, false);

    if (!this.gemini.isEnabled()) {
      this.cachedDashboard = base;
      return base;
    }

    try {
      const sanitized = redactBundleForLlm(bundle);
      const enrichment = await this.gemini.analyzeOrganizationFeedback({
        system: ENRICH_ORGANIZATION_SYSTEM,
        bundle: {
          vendors: sanitized.vendors.map((vendor) => ({
            vendorId: vendor.vendorContext.vendorId,
            vendorName: vendor.vendorContext.vendorName,
            contractReference: vendor.vendorContext.contractReference,
            submissions: vendor.submissions.map((sub) => ({
              submissionId: sub.submissionId,
              submitter: sub.submitter,
              responses: sub.responses,
            })),
          })),
          draft: {
            submissions: base.vendors.flatMap((v) =>
              v.submissions.map((s) => ({
                submissionId: s.submissionId,
                vendorId: s.vendorId,
                sentiment: s.sentiment,
                confidence: s.confidence,
                category: s.category,
              })),
            ),
            vendors: base.vendors.map((v) => ({
              vendorId: v.vendorId,
              decision: v.renewalRecommendation.decision,
              confidence: v.renewalRecommendation.confidence,
            })),
          },
        },
      });
      this.cachedDashboard = applyGeminiEnrichment(
        base,
        normalizeEnrichment(enrichment),
        this.gemini.getModelId(),
      );
      this.cachedSource = source;
      return this.cachedDashboard;
    } catch (err) {
      this.logger.warn(
        `Gemini enrichment failed — fallback: ${err instanceof Error ? err.message : err}`,
      );
      this.cachedDashboard = base;
      this.cachedSource = source;
      return base;
    }
  }
}
