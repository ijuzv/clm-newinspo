import type {
  WireProposal,
  WireProposalDetail,
  WireRfp,
  WireState,
} from './types.js';

export const MOCK_RFP: WireRfp = {
  reference: 'RFP-ACNE-0001',
  requestorName: 'admin sst',
  requestorEmail: 'admin@sstcloud.com.au',
  department: 'Technology',
  name: 'Website Redesign and E-Commerce Migration',
  category: 'it hardware',
  type: 'product',
  priority: 'medium',
  description:
    'Replace the legacy storefront with a modern e-commerce experience for Acme Manufacturing Australia. The programme covers redesign, catalogue and customer migration, payment/shipping integrations, and a controlled go-live with staff enablement.',
  scopeOfWork:
    'Design a modern, responsive layout matching brand identity. Migrate 500+ product pages and customer records from legacy systems. Integrate payment gateways and local shipping calculators. Deliver staff training and 30 days of post-launch technical support.',
  businessRequirements:
    'Support B2B and B2C checkout flows, role-based pricing for trade accounts, GST-inclusive and exclusive display, and order visibility for customer service. Solution must reduce cart abandonment and cut average order processing time by at least 20%.',
  technicalRequirements:
    'Cloud-hosted, responsive storefront with CDN; REST/GraphQL APIs for catalogue and orders; SSO-ready admin; PCI-aware payment integration; encrypted data in transit and at rest; environments for DEV, UAT, and PROD with automated deploy pipelines.',
  expectedDeliverables:
    'Brand UI kit and approved wireframes; configured storefront tenant; migrated catalogue and customer data pack; integrated payment and shipping modules; UAT evidence pack; go-live runbook; training materials; 30-day hypercare report.',
  requiredServices:
    'Discovery workshops; UX/UI design; platform configuration and customisation; data migration; payment and shipping integration; QA/UAT support; cutover execution; end-user training; post-go-live hypercare.',
  expectedOutcomes:
    'Live responsive storefront aligned to brand; ≥95% catalogue and customer data accuracy post-migration; successful first payment and shipping calculator transactions in PROD; trained internal admins and CS team; stable operations through 30-day hypercare.',
  implementationRequirements:
    'Phased delivery (foundation → migration & commerce → launch). Dual-run cutover on an agreed weekend window. Client to supply API docs, migration extracts, and UAT resources within agreed SLAs. Change freezes apply 5 business days before go-live.',
  supportRequirements:
    'Business-hours L2/L3 support during implementation; 30 days post-launch hypercare with same-day severity-1 response; knowledge transfer and runbooks for internal IT; optional annual support quoted separately after hypercare.',
  vendorQualifications:
    'Minimum 3 comparable e-commerce migrations in the last 5 years; named solution architect and delivery lead; demonstrated payment-gateway and shipping-calculator integrations; ability to staff UAT and cutover on Australian business hours.',
  complianceRequirements:
    'Align with Australian Privacy Principles for customer PII; PCI-DSS scope limited to certified payment providers; audit logging for admin actions; retention and deletion controls for customer and order data; no offshore production access without prior written approval.',
  submissionStart: '20 Aug 2026, 12:00',
  submissionDeadline: '25 Aug 2026, 12:00',
  vendorQuestionDeadline: '24 Aug 2026, 12:00',
  evaluationStartDate: '31 Aug 2026',
  expectedAwardDate: '30 Sept 2026',
  budgetType: 'fixed',
  minimumBudget: 2500,
  maximumBudget: 3500,
  currency: 'USD',
  includesTax: true,
  paymentTerms: 'net 15',
  paymentSchedule:
    '30% on contract signature; 40% on UAT sign-off; 20% on production go-live; 10% on completion of 30-day hypercare. Invoices due net 15 from acceptance of each milestone.',
  includeEvaluationCriteria: true,
  evaluationCriteria:
    'Technical capability 50% (architecture, migration approach, integrations). Commercial 30% (year-1 total, payment schedule fit). Delivery capability 20% (team, timeline certainty, hypercare plan). Minimum overall weighted score of 75/100 to be award-eligible.',
  documents: [
    { label: 'RFP Document', file: 'sample.pdf' },
    { label: 'Scope of Work Document', file: 'sample.pdf' },
    { label: 'Technical Specification', file: 'sample.pdf' },
    { label: 'Terms & Conditions', file: '—' },
    { label: 'Pricing Template', file: '—' },
    { label: 'Supporting Documents', file: '—' },
  ],
  vendors: [
    { name: 'BOC', inviteNo: 'CI-847291' },
    { name: 'SSTTEST', inviteNo: 'CI-193847' },
    { name: 'SST', inviteNo: 'CI-562018' },
    { name: 'DigitalEdge Consulting', inviteNo: 'CI-704339' },
    { name: 'Northwind Digital', inviteNo: 'CI-281556' },
    { name: 'Apex Labs', inviteNo: 'CI-915672' },
    { name: 'InfraSphere', inviteNo: 'CI-438120' },
  ],
  allowProposalRevision: true,
};

function steps(
  prefix: string,
  rows: {
    role: string;
    status: WireProposal['approvalSteps'][number]['status'];
    recommendation: WireProposal['approvalSteps'][number]['recommendation'];
    comment?: string;
  }[],
): WireProposal['approvalSteps'] {
  return rows.map((r, i) => ({
    id: `${prefix}-${i + 1}`,
    level: i + 1,
    role: r.role,
    status: r.status,
    recommendation: r.recommendation,
    comment: r.comment,
  }));
}

function proposalDetail(opts: {
  code: string;
  vendor: string;
  title: string;
  owner: string;
  sales: string;
  techLead: string;
  year1Total: number;
  lines: { component: string; amount: number }[];
  implTotal: number;
  annual: number;
  techScore: string;
  commercialScore: string;
  deliveryScore: string;
  overall: string;
  summaryExtra?: string;
}): WireProposalDetail {
  return {
    proposalCode: opts.code,
    proposalTitle: opts.title,
    client: 'SST Cloud / Acme Manufacturing Australia Pty Ltd',
    clientIndustry: 'Manufacturing / E-Commerce',
    proposalType: 'Technology Solution',
    contractDuration: '1 Year (+ optional support)',
    proposalOwner: opts.owner,
    salesAccountManager: opts.sales,
    technicalLead: opts.techLead,
    submissionDate: '22 Aug 2026',
    evaluationMethod: 'Weighted Score',
    commercialWeight: '30%',
    technicalWeight: '50%',
    deliveryWeight: '20%',
    executiveSummary: `Solution: ${opts.title}

Website redesign and e-commerce migration for a modern, responsive storefront aligned to brand identity, with secure migration of 500+ product pages and customer data, payment gateway and shipping calculator integration, staff training, and 30 days post-launch support.

Our proposed solution will provide:
• Configurable request and approval workflows
• Product catalogue and content migration
• Secure payment gateway integration
• Local shipping calculators
• Digital document management
• Role-based access control
• Complete audit history
• Staff training and hypercare support
${opts.summaryExtra ?? ''}`,
    proposedSolution: `Phase 1 – Foundation
• Discovery, brand UI kit, and responsive layout
• CMS / storefront tenant configuration
• User and role management
• Content model and form patterns

Phase 2 – Migration & Commerce
• Migrate 500+ product pages and customer data
• Payment gateway integration
• Local shipping calculators
• QA / UAT support

Phase 3 – Launch & Support
• Go-live cutover
• Basic staff training
• 30 days post-launch technical support
• Handover documentation`,
    commercialLines: opts.lines,
    implementationTotal: opts.implTotal,
    annualSubscription: opts.annual,
    year1Total: opts.year1Total,
    evaluationRows: [
      {
        area: 'Technical Capability',
        weight: '50%',
        score: opts.techScore,
      },
      { area: 'Commercial', weight: '30%', score: opts.commercialScore },
      {
        area: 'Delivery Capability',
        weight: '20%',
        score: opts.deliveryScore,
      },
    ],
    overallWeightedScore: opts.overall,
    team: [
      { role: 'Proposal Owner', name: opts.owner },
      { role: 'Solution Architect', name: opts.techLead },
      { role: 'Project Manager', name: 'Emily Brown' },
      { role: 'Technical Lead', name: opts.techLead },
      { role: 'Commercial Manager', name: opts.sales },
    ],
    risks: [
      'Client will provide required API and integration documentation.',
      'Existing catalogue/customer data will be supplied in an agreed migration format.',
      'Client stakeholders will be available for workshops and UAT.',
      'Third-party licensing costs are excluded unless explicitly stated.',
      'Implementation timeline assumes timely client approvals.',
    ],
  };
}

export function createWireSeed(): WireState {
  const rfp = MOCK_RFP;
  return {
    rfp,
    reference: rfp.reference,
    title: rfp.name,
    department: rfp.department,
    requestor: rfp.requestorName,
    budget: rfp.maximumBudget,
    currency: rfp.currency,
    deadlineLabel: rfp.submissionDeadline,
    description: rfp.description,
    stage: 'rfp_approval',
    screen: 'approval',
    selectedProposalId: null,
    awardedProposalId: null,
    forceEvaluationAck: false,
    rfpApprovalSteps: [
      {
        id: 'r1',
        label: 'Requestor',
        role: rfp.requestorName,
        status: 'completed',
      },
      {
        id: 'r2',
        label: 'Department Manager',
        role: rfp.department,
        status: 'pending',
      },
      {
        id: 'r3',
        label: 'Finance',
        role: 'Finance Controller',
        status: 'waiting',
      },
      {
        id: 'r4',
        label: 'Procurement',
        role: 'Procurement Lead',
        status: 'waiting',
      },
    ],
    proposals: [
      {
        id: 'p-boc',
        vendorName: 'BOC',
        received: true,
        value: 3200,
        currency: 'USD',
        workflowStatus: 'recommended',
        comment: 'Strong redesign approach and clear migration plan.',
        attachmentCount: 4,
        scores: {
          technical: 4.5,
          commercial: 4.0,
          delivery: 4.5,
          compliance: 5.0,
        },
        approvalSteps: steps('boc', [
          {
            role: 'Department Manager',
            status: 'completed',
            recommendation: 'recommended',
          },
          {
            role: 'Finance',
            status: 'completed',
            recommendation: 'recommended',
          },
          {
            role: 'Procurement',
            status: 'completed',
            recommendation: 'recommended',
          },
        ]),
        detail: proposalDetail({
          code: 'PROP-2026-0042',
          vendor: 'BOC',
          title: 'Website Redesign & E-Commerce Migration Platform',
          owner: 'Sarah Mitchell',
          sales: 'James Wilson',
          techLead: 'Daniel Kumar',
          year1Total: 3200,
          implTotal: 2800,
          annual: 400,
          lines: [
            { component: 'Platform / Storefront Implementation', amount: 1200 },
            { component: 'Design & Customization', amount: 700 },
            { component: 'Integrations (payments / shipping)', amount: 500 },
            { component: 'Data Migration', amount: 250 },
            { component: 'Training & Go-Live Support', amount: 150 },
          ],
          techScore: '88/100',
          commercialScore: '82/100',
          deliveryScore: '91/100',
          overall: '86.8/100',
        }),
      },
      {
        id: 'p-ssttest',
        vendorName: 'SSTTEST',
        received: true,
        value: 2950,
        currency: 'USD',
        workflowStatus: 'clarification',
        comment: '',
        attachmentCount: 2,
        scores: {
          technical: 4.2,
          commercial: 4.7,
          delivery: 4.0,
          compliance: 4.5,
        },
        approvalSteps: steps('st', [
          {
            role: 'Department Manager',
            status: 'completed',
            recommendation: 'recommended',
          },
          {
            role: 'Finance',
            status: 'waiting_clarification',
            recommendation: null,
            comment: 'Waiting for vendor timeline response',
          },
          {
            role: 'Procurement',
            status: 'waiting',
            recommendation: null,
          },
        ]),
        detail: proposalDetail({
          code: 'PROP-2026-0043',
          vendor: 'SSTTEST',
          title: 'Cost-Optimised Storefront Rebuild',
          owner: 'Priya Nair',
          sales: 'Tom Bradley',
          techLead: 'Alex Rivera',
          year1Total: 2950,
          implTotal: 2550,
          annual: 400,
          lines: [
            { component: 'Storefront Implementation', amount: 1100 },
            { component: 'Design & Theme', amount: 600 },
            { component: 'Integrations', amount: 450 },
            { component: 'Data Migration', amount: 250 },
            { component: 'Training & Support', amount: 150 },
          ],
          techScore: '84/100',
          commercialScore: '90/100',
          deliveryScore: '80/100',
          overall: '84.8/100',
          summaryExtra:
            'Fast-track option under clarification for an 8-week delivery path.',
        }),
      },
      {
        id: 'p-sst',
        vendorName: 'SST',
        received: true,
        value: 3400,
        currency: 'USD',
        workflowStatus: 'not_recommended',
        comment: 'Higher cost relative to scope.',
        attachmentCount: 3,
        scores: {
          technical: 4.0,
          commercial: 4.1,
          delivery: 4.3,
          compliance: 4.8,
        },
        approvalSteps: steps('sst', [
          {
            role: 'Department Manager',
            status: 'completed',
            recommendation: 'not_recommended',
            comment: 'Higher cost relative to scope.',
          },
          {
            role: 'Finance',
            status: 'completed',
            recommendation: 'not_recommended',
          },
        ]),
        detail: proposalDetail({
          code: 'PROP-2026-0044',
          vendor: 'SST',
          title: 'Premium Commerce Transformation Package',
          owner: 'Marco Alvarez',
          sales: 'Lina Berg',
          techLead: 'Helen Cho',
          year1Total: 3400,
          implTotal: 3000,
          annual: 400,
          lines: [
            { component: 'Platform Implementation', amount: 1400 },
            { component: 'Configuration & Customization', amount: 800 },
            { component: 'Integrations', amount: 450 },
            { component: 'Data Migration', amount: 200 },
            { component: 'Training & Go-Live Support', amount: 150 },
          ],
          techScore: '80/100',
          commercialScore: '78/100',
          deliveryScore: '86/100',
          overall: '80.6/100',
        }),
      },
      {
        id: 'p-digitaledge',
        vendorName: 'DigitalEdge Consulting',
        received: true,
        value: 3100,
        currency: 'USD',
        workflowStatus: 'pending',
        comment: '',
        attachmentCount: 3,
        scores: {
          technical: 4.3,
          commercial: 4.2,
          delivery: 4.4,
          compliance: 4.6,
        },
        approvalSteps: steps('de', [
          {
            role: 'Department Manager',
            status: 'completed',
            recommendation: 'recommended',
          },
          {
            role: 'Finance',
            status: 'pending',
            recommendation: null,
          },
          {
            role: 'Procurement',
            status: 'waiting',
            recommendation: null,
          },
        ]),
        detail: proposalDetail({
          code: 'PROP-2026-0045',
          vendor: 'DigitalEdge Consulting',
          title: 'Consulting-Led Commerce Redesign',
          owner: 'Nadia Rahman',
          sales: 'Omar Hassan',
          techLead: 'Rajesh Kumar',
          year1Total: 3100,
          implTotal: 2700,
          annual: 400,
          lines: [
            { component: 'Advisory & Architecture', amount: 500 },
            { component: 'Implementation', amount: 1200 },
            { component: 'Customization', amount: 500 },
            { component: 'Integrations', amount: 350 },
            { component: 'Training & Hypercare', amount: 150 },
          ],
          techScore: '86/100',
          commercialScore: '84/100',
          deliveryScore: '88/100',
          overall: '85.8/100',
        }),
      },
      {
        id: 'p-northwind',
        vendorName: 'Northwind Digital',
        received: true,
        value: 3050,
        currency: 'USD',
        workflowStatus: 'recommended_with_conditions',
        comment: 'Recommended if migration window can be confirmed.',
        attachmentCount: 3,
        scores: {
          technical: 4.4,
          commercial: 4.3,
          delivery: 4.1,
          compliance: 4.7,
        },
        approvalSteps: steps('nw', [
          {
            role: 'Department Manager',
            status: 'completed',
            recommendation: 'recommended_with_conditions',
            comment: 'Confirm data cutover weekend.',
          },
          {
            role: 'Finance',
            status: 'completed',
            recommendation: 'recommended',
          },
          {
            role: 'Procurement',
            status: 'pending',
            recommendation: null,
          },
        ]),
        detail: proposalDetail({
          code: 'PROP-2026-0046',
          vendor: 'Northwind Digital',
          title: 'Phased Commerce Rebuild with Cutover Controls',
          owner: 'Chris Nolan',
          sales: 'Ava Chen',
          techLead: 'Samir Patel',
          year1Total: 3050,
          implTotal: 2650,
          annual: 400,
          lines: [
            { component: 'Discovery & Architecture', amount: 350 },
            { component: 'Storefront Implementation', amount: 1150 },
            { component: 'Integrations', amount: 500 },
            { component: 'Data Migration', amount: 400 },
            { component: 'Training & Hypercare', amount: 250 },
          ],
          techScore: '87/100',
          commercialScore: '85/100',
          deliveryScore: '82/100',
          overall: '85.4/100',
          summaryExtra:
            'Includes a dual-run cutover plan and weekend migration window.',
        }),
      },
      {
        id: 'p-apexlabs',
        vendorName: 'Apex Labs',
        received: true,
        value: 2890,
        currency: 'USD',
        workflowStatus: 'pending',
        comment: '',
        attachmentCount: 2,
        scores: {
          technical: 4.1,
          commercial: 4.6,
          delivery: 4.2,
          compliance: 4.4,
        },
        approvalSteps: steps('ax', [
          {
            role: 'Department Manager',
            status: 'pending',
            recommendation: null,
          },
          {
            role: 'Finance',
            status: 'waiting',
            recommendation: null,
          },
          {
            role: 'Procurement',
            status: 'waiting',
            recommendation: null,
          },
        ]),
        detail: proposalDetail({
          code: 'PROP-2026-0047',
          vendor: 'Apex Labs',
          title: 'Lean Commerce Migration Package',
          owner: 'Jordan Lee',
          sales: 'Mia Torres',
          techLead: 'Kenji Sato',
          year1Total: 2890,
          implTotal: 2490,
          annual: 400,
          lines: [
            { component: 'Platform Build', amount: 1050 },
            { component: 'Theme & UX', amount: 550 },
            { component: 'Integrations', amount: 440 },
            { component: 'Data Migration', amount: 300 },
            { component: 'Training & Support', amount: 150 },
          ],
          techScore: '82/100',
          commercialScore: '92/100',
          deliveryScore: '84/100',
          overall: '85.0/100',
        }),
      },
      {
        id: 'p-infrasphere',
        vendorName: 'InfraSphere',
        received: false,
        value: null,
        currency: 'USD',
        workflowStatus: 'not_submitted',
        comment: '',
        attachmentCount: 0,
        scores: null,
        approvalSteps: [],
        detail: null,
      },
    ],
    clarifications: [
      {
        id: 'c1',
        proposalId: 'p-boc',
        askedBy: 'Finance',
        question: 'Please clarify the implementation timeline.',
        answer: 'Implementation can be completed within 10 weeks.',
        status: 'answered',
      },
      {
        id: 'c2',
        proposalId: 'p-ssttest',
        askedBy: 'Finance',
        question:
          'Can the implementation timeline be reduced from 12 weeks to 8 weeks?',
        status: 'open',
      },
    ],
  };
}
