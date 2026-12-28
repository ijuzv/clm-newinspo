import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  DocumentDirection,
  I18nextProvider,
  i18n,
  LanguageProvider,
} from '@clm/language';
import { getSession } from './lib/auth-session.js';
import { queryClient } from './lib/query.js';
import { AppShell } from './components/app-shell.js';
import { BrandApplier } from './components/brand-applier.js';
import { ThemeApplier } from './components/theme-applier.js';
import { FormBuilderListRoutePage } from './features/form-builder/pages/form-builder-list.js';
import { FormBuilderNewRoutePage } from './features/form-builder/pages/form-builder-new.js';
import { FormBuilderPreviewRoutePage } from './features/form-builder/pages/form-builder-preview.js';
import { FormBuilderEditRoutePage } from './features/form-builder/pages/form-builder-edit.js';
import { WorkflowsPage } from './pages/workflows.js';
import { WorkflowsNewPage } from './pages/workflows-new.js';
import { WorkflowsEditPage } from './pages/workflows-edit.js';
import { WorkflowsViewPage } from './pages/workflows-view.js';
import { ContractManagementPage as ContractsRepositoryManagementPage } from './features/contracts-repository/contract-management-page.js';
import { ContractDetailPage as ContractsRepositoryDetailPage } from './features/contracts-repository/contract-detail-page.js';
import { LinkedContractDetailPage } from './features/contracts-repository/linked-contract-detail-page.js';
import { ContractManagementPage } from './features/contract-management/pages/contract-management-page.js';
import { ImportContractsPage } from './features/contract-management/pages/import-contracts-page.js';
import { ContractFormPage } from './features/contract-management/pages/contract-form-page.js';
import { ContractDetailPage } from './features/contract-management/pages/contract-detail-page.js';
import { ForgotPasswordPage } from './pages/forgot-password.js';
import { ResetPasswordPage } from './pages/reset-password.js';
import { SignInPage } from './pages/sign-in.js';
import { VerifyEmailPage } from './pages/verify-email.js';
import { EsignPage } from './pages/esign.js';
import { OrganizationRegistrationPage } from './features/organization-registration/pages/registration-page.js';
import { UserManagementPage } from './features/user-management/pages/user-management-page.js';
import { UserDetailPage } from './features/user-management/pages/user-detail-page.js';
import { UserFormPage } from './features/user-management/pages/user-form-page.js';
import { RoleDetailPage } from './features/user-management/pages/role-detail-page.js';
import { ImportDepartmentsPage } from './features/user-management/pages/import-departments-page.js';
import { ImportRolesPage } from './features/user-management/pages/import-roles-page.js';
import { ImportUsersPage } from './features/user-management/pages/import-users-page.js';
import { DashboardPage } from './features/dashboard/pages/dashboard-page.js';
import { AskAiPage } from './features/ai-agents/page.js';
import { ProfileSettingsPage } from './features/profile-settings/pages/profile-settings-page.js';
import { GuidesPage } from './features/guides/pages/guides-page.js';
import { GuideCollectionPage } from './features/guides/pages/guide-collection-page.js';
import { GuideArticlePage } from './features/guides/pages/guide-article-page.js';
import { IndexLandingPage } from './pages/index-landing.js';
import { UnderDevelopmentPage } from './pages/under-development.js';
import { NotificationTemplatesPage } from './features/notification-templates/pages/notification-templates-page.js';
import { NotificationTemplateFormPage } from './features/notification-templates/pages/notification-template-form-page.js';
import { builderDetailReturnSearch } from './lib/builder-list-tabs.js';
import { NotificationTemplatePreviewPage } from './features/notification-templates/pages/notification-template-preview-page.js';
import { ConnectorsPage } from './features/connectors/pages/connectors-page.js';
import { ConfigurationsPage } from './features/configurations/pages/configurations-page.js';
import { VendorsListPage } from './features/vendor-management/pages/vendors-list-page.js';
import { VendorDetailPage } from './features/vendor-management/pages/vendor-detail-page.js';
import { VendorFormPage } from './features/vendor-management/pages/vendor-form-page.js';

import {
  parseContractDetailTabType,
  parseContractListTabType,
} from './lib/common/constants.js';
import {
  parseListPaging,
  withListPaging,
  type ListPagingSearch,
} from './lib/list-return-search.js';
import {
  createPermissionBeforeLoad,
  CONTRACT_REPOSITORY_ROUTE_PERMISSIONS,
  DYNAMIC_ROUTE_PERMISSIONS,
  PERMISSIONS,
  ROUTE_PERMISSIONS,
} from './lib/permissions/index.js';
import { SentimentAnalysisPage } from './features/vendor-sentiment/pages/sentiment-analysis-page.js';
import { RfpListPage } from './features/rfp-management/pages/rfp-management-page.js';
import { RfpCreatePage } from './features/rfp-management/pages/rfp-create-page.js';
import { RfpPayloadDetailPage } from './features/rfp-management/pages/rfp-payload-detail-page.js';
import {
  parseRfpListTab,
  type RfpListTab,
} from './features/rfp-management/lib/rfp-list-tabs.js';
import {
  ProposalsListPage,
  RfpProposalsPage,
} from './features/proposals/pages/proposals-page.js';
import { ProposalFormPage } from './features/proposals/pages/proposal-form-page.js';
import { ProposalDetailPage } from './features/proposals/pages/proposal-detail-page.js';
import { ProposalEditUnderReviewPage } from './features/proposals/pages/proposal-edit-under-review-page.js';
import { ProposalEvaluationPage } from './features/proposals/pages/proposal-evaluation-page.js';
import { ContractFinanceListPage } from './features/contract-finance/pages/finance-list-page.js';
import { ContractFinanceDetailPage } from './features/contract-finance/pages/finance-detail-page.js';
import { InvestmentListPage } from './features/investments/pages/investment-list-page.js';
import { InvestmentDetailPage } from './features/investments/pages/investment-detail-page.js';
import { InvestmentFormPage } from './features/investments/pages/investment-form-page.js';
import { ReimbursementListPage } from './features/reimbursement/pages/reimbursement-list-page.js';
import { ReimbursementDetailPage } from './features/reimbursement/pages/reimbursement-detail-page.js';
import { ReimbursementFormPage } from './features/reimbursement/pages/reimbursement-form-page.js';
import { VendorFeedbackPage } from './features/vendor-feedback/pages/vendor-feedback-page.js';

export type AuthSearchParams = {
  redirect?: string;
  error?: string;
  error_description?: string;
};

const authSearch = (search: Record<string, unknown>): AuthSearchParams => {
  const next: AuthSearchParams = {};
  if (typeof search.redirect === 'string') next.redirect = search.redirect;
  if (typeof search.error === 'string') next.error = search.error;
  if (typeof search.error_description === 'string')
    next.error_description = search.error_description;
  return next;
};

const forgotPasswordSearch = (
  search: Record<string, unknown>,
): { redirect?: string } => {
  return typeof search.redirect === 'string' ? { redirect: search.redirect } : {};
};

const umSearch = (search: Record<string, unknown>) => ({
  tab: typeof search.tab === 'string' ? search.tab : undefined,
});

const formBuilderSearch = (search: Record<string, unknown>) => ({
  status: typeof search.status === 'string' ? search.status : undefined,
});

const workflowsSearch = (search: Record<string, unknown>) => ({
  status: typeof search.status === 'string' ? search.status : undefined,
});

const workflowsNewSearch = (search: Record<string, unknown>) => ({
  formId: typeof search.formId === 'string' ? search.formId : undefined,
});

const contractDetailSearch = (
  search: Record<string, unknown>,
): {
  tabType?: ReturnType<typeof parseContractDetailTabType>;
  from?: string;
} & ListPagingSearch => {
  const next: {
    tabType?: ReturnType<typeof parseContractDetailTabType>;
    from?: string;
  } & ListPagingSearch = { ...parseListPaging(search) };
  const tabType = parseContractDetailTabType(search.tabType);
  if (tabType) next.tabType = tabType;
  if (typeof search.from === 'string') next.from = search.from;
  return next;
};

/** Renewal (and similar) link an existing repository contract via `parentId`. */
const contractFormSearch = (
  search: Record<string, unknown>,
): { parentId?: string; mode?: 'amend' } => {
  const next: { parentId?: string; mode?: 'amend' } = {};
  if (typeof search.parentId === 'string') next.parentId = search.parentId;
  if (search.mode === 'amend') next.mode = 'amend';
  return next;
};

const contractListSearch = (
  search: Record<string, unknown>,
): { tabType?: ReturnType<typeof parseContractListTabType> } & ListPagingSearch => {
  const tabType = parseContractListTabType(search.tabType);
  return withListPaging(tabType ? { tabType } : {}, parseListPaging(search));
};

/** Friendly list tabs on `/contract-repository` (`myContracts` | `teamContracts`). */
const repositoryListSearch = (
  search: Record<string, unknown>,
): { tabType?: 'myContracts' | 'teamContracts' } => {
  const tabType =
    search.tabType === 'myContracts' || search.tabType === 'teamContracts'
      ? search.tabType
      : undefined;
  return tabType ? { tabType } : {};
};

const rfpListSearch = (
  search: Record<string, unknown>,
): { tabType?: RfpListTab } & ListPagingSearch => {
  const tabType = parseRfpListTab(search.tabType);
  return withListPaging(tabType ? { tabType } : {}, parseListPaging(search));
};

/** Same friendly `?tabType=` as list (contracts pattern). */
const rfpDetailSearch = rfpListSearch;

const proposalsListSearch = (
  search: Record<string, unknown>,
): {
  status?: string;
  rfpId?: string;
} & ListPagingSearch => {
  const next: { status?: string; rfpId?: string } & ListPagingSearch = {
    ...parseListPaging(search),
  };
  if (typeof search.status === 'string' && search.status.trim()) {
    next.status = search.status;
  }
  if (typeof search.rfpId === 'string' && search.rfpId.trim()) {
    next.rfpId = search.rfpId;
  }
  return next;
};

const proposalDetailSearch = proposalsListSearch;

const resetSearch = (search: Record<string, unknown>) => ({
  token: typeof search.token === 'string' ? search.token : undefined,
  error: typeof search.error === 'string' ? search.error : undefined,
});

const verifySearch = (search: Record<string, unknown>) => ({
  token: typeof search.token === 'string' ? search.token : undefined,
  error: typeof search.error === 'string' ? search.error : undefined,
});

async function redirectIfAuthenticated({
  search,
}: {
  search: { redirect?: string };
}) {
  const session = await getSession();
  if (session?.session) {
    throw redirect({ to: search.redirect ?? '/' });
  }
}

async function redirectIfAuthenticatedNoSearch() {
  const session = await getSession();
  if (session?.session) {
    throw redirect({ to: '/' });
  }
}

const rootRoute = createRootRoute({
  component: () => (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LanguageProvider>
          <DocumentDirection />
          <ThemeApplier />
          <BrandApplier />
          <Outlet />
        </LanguageProvider>
      </I18nextProvider>
    </QueryClientProvider>
  ),
});

const registerOrganizationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/register-organization',
  component: OrganizationRegistrationPage,
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-in',
  validateSearch: authSearch,
  beforeLoad: redirectIfAuthenticated,
  component: SignInPage,
});

const signUpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-up',
  validateSearch: authSearch,
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/sign-in', search });
  },
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  validateSearch: forgotPasswordSearch,
  beforeLoad: redirectIfAuthenticated,
  component: ForgotPasswordPage,
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  validateSearch: resetSearch,
  beforeLoad: redirectIfAuthenticatedNoSearch,
  component: ResetPasswordPage,
});

const verifyEmailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/verify-email',
  validateSearch: verifySearch,
  component: VerifyEmailPage,
});

const esignRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/esign/$token',
  component: EsignPage,
});

const protectedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'protected',
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session?.session) {
      throw redirect({
        to: '/sign-in',
        search: {
          redirect: location.href,
          error: undefined,
          error_description: undefined,
        },
      });
    }
    const { useProfileStore } = await import('./lib/profile/store.js');
    await useProfileStore.getState().load();
    return { session };
  },
  component: AppShell,
});

const indexRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/',
  component: IndexLandingPage,
});

const vendorManagementRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/vendor-management',
  beforeLoad: async () => {
    createPermissionBeforeLoad(
      ROUTE_PERMISSIONS['/vendor-management'] ?? PERMISSIONS.VIEW_VENDOR_PAGE,
    )();

    const { useProfileStore } = await import('./lib/profile/store.js');
    if (useProfileStore.getState().hasRoleCode('vendor')) {
      const { vendorsApi } = await import('./features/vendor-management/api/vendors-api.js');
      const vendors = await vendorsApi.list({ page: 1, pageSize: 1 });
      if (vendors.items.length > 0) {
        throw redirect({
          to: '/vendor-management/$vendorId',
          params: { vendorId: vendors.items[0].id },
        });
      }
    }
  },
  component: VendorsListPage,
});

const vendorNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/vendor-management/new',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/vendor-management/new'] ?? PERMISSIONS.ADD_VENDOR_PAGE,
  ),
  component: VendorFormPage,
});

const vendorDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/vendor-management/$vendorId',
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.vendorDetail,
  ),
  component: VendorDetailPage,
});

const vendorEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/vendor-management/$vendorId/edit',
  beforeLoad: createPermissionBeforeLoad(DYNAMIC_ROUTE_PERMISSIONS.vendorEdit),
  component: VendorFormPage,
});

const rfpListRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/rfp-management',
  validateSearch: rfpListSearch,
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_RFP_PAGE),
  component: RfpListPage,
});

const rfpCreateRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/rfp-management/new/$templateId',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.ADD_RFP_PAGE),
  component: RfpCreatePage,
});

const rfpDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/rfp-management/$rfpId',
  validateSearch: rfpDetailSearch,
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_RFP_PAGE),
  component: RfpPayloadDetailPage,
});

const rfpEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/rfp-management/$rfpId/edit',
  validateSearch: rfpDetailSearch,
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.ADD_RFP_PAGE),
  component: RfpCreatePage,
});

const proposalsListRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/proposals',
  validateSearch: proposalsListSearch,
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_PROPOSALS_PAGE),
  component: ProposalsListPage,
});

const proposalEvaluationRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/proposals/evaluation/$rfpId',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_PROPOSALS_PAGE),
  component: ProposalEvaluationPage,
});

const proposalNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/proposals/new/$rfpId',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_PROPOSALS_PAGE),
  component: ProposalFormPage,
});

const proposalFormRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/proposals/form/$proposalId',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_PROPOSALS_PAGE),
  component: ProposalFormPage,
});

const proposalEditUnderReviewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/proposals/$proposalId/edit-under-review',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_PROPOSALS_PAGE),
  component: ProposalEditUnderReviewPage,
});

const proposalDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/proposals/view/$proposalId',
  validateSearch: proposalDetailSearch,
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_PROPOSALS_PAGE),
  component: ProposalDetailPage,
});

const rfpProposalsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/proposals/$rfpId',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_PROPOSALS_PAGE),
  component: RfpProposalsPage,
});

const contractManagementRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts',
  validateSearch: contractListSearch,
  beforeLoad: createPermissionBeforeLoad(ROUTE_PERMISSIONS['/contracts']),
  component: ContractManagementPage,
});

const contractsImportRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts/import',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/contracts/import'] ?? PERMISSIONS.ADD_CONTRACT_PAGE,
  ),
  component: ImportContractsPage,
});

const contractRepositoryRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contract-repository',
  validateSearch: repositoryListSearch,
  beforeLoad: createPermissionBeforeLoad(CONTRACT_REPOSITORY_ROUTE_PERMISSIONS),
  component: ContractsRepositoryManagementPage,
});

const contractsRepositoryRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts-repository',
  validateSearch: repositoryListSearch,
  beforeLoad: createPermissionBeforeLoad(CONTRACT_REPOSITORY_ROUTE_PERMISSIONS),
  component: ContractsRepositoryManagementPage,
});

const contractFinanceListRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contract-finance',
  beforeLoad: createPermissionBeforeLoad(
    PERMISSIONS.VIEW_CONTRACT_FINANCE_PAGE,
  ),
  component: ContractFinanceListPage,
});

const contractFinanceDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contract-finance/$contractId',
  beforeLoad: createPermissionBeforeLoad(
    PERMISSIONS.VIEW_CONTRACT_FINANCE_PAGE,
  ),
  component: ContractFinanceDetailPage,
});

/** DB pageUrl is `/investment` (singular) — keep nav links working. */
const investmentLegacyRedirectRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/investment',
  beforeLoad: () => {
    throw redirect({ to: '/investments' });
  },
});

const investmentsListRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/investments',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_INVESTMENT_PAGE),
  component: InvestmentListPage,
});

const investmentsNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/investments/new',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.ADD_INVESTMENT_PAGE),
  component: InvestmentFormPage,
});

const investmentsDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/investments/$investmentId',
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.investmentDetail,
  ),
  component: InvestmentDetailPage,
});

const investmentsEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/investments/$investmentId/edit',
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.investmentEdit,
  ),
  component: InvestmentFormPage,
});

const reimbursementListRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/reimbursement',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_REIMBURSEMENT_PAGE),
  component: ReimbursementListPage,
});

const reimbursementNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/reimbursement/new',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.ADD_REIMBURSEMENT_PAGE),
  component: ReimbursementFormPage,
});

const reimbursementDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/reimbursement/$reimbursementId',
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.reimbursementDetail,
  ),
  component: ReimbursementDetailPage,
});

const reimbursementEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/reimbursement/$reimbursementId/edit',
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.reimbursementEdit,
  ),
  component: ReimbursementFormPage,
});

const vendorFeedbackRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/vendor-feedbacks',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_VENDOR_FEEDBACK_PAGE),
  component: VendorFeedbackPage,
});

const contractRepositoryDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contract-repository/$submissionId',
  validateSearch: contractDetailSearch,
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.contractRepositoryDetail,
  ),
  component: ContractsRepositoryDetailPage,
});

const contractRepositoryLinkedDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contract-repository/$submissionId/linked/$linkedId',
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.contractRepositoryDetail,
  ),
  component: LinkedContractDetailPage,
});

const contractsRepositoryDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts-repository/$submissionId',
  validateSearch: contractDetailSearch,
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.contractRepositoryDetail,
  ),
  component: ContractsRepositoryDetailPage,
});

const contractsRepositoryLinkedDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts-repository/$submissionId/linked/$linkedId',
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.contractRepositoryDetail,
  ),
  component: LinkedContractDetailPage,
});

const contractFormRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts/new/$templateId',
  validateSearch: contractFormSearch,
  beforeLoad: createPermissionBeforeLoad(DYNAMIC_ROUTE_PERMISSIONS.contractAdd),
  component: ContractFormPage,
});

const contractFormFromRfpOnlyRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts/new/rfp/$rfpId',
  validateSearch: contractFormSearch,
  beforeLoad: createPermissionBeforeLoad(DYNAMIC_ROUTE_PERMISSIONS.contractAdd),
  component: ContractFormPage,
});

const contractFormFromRfpRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts/new/$templateId/$rfpId',
  validateSearch: contractFormSearch,
  beforeLoad: createPermissionBeforeLoad(DYNAMIC_ROUTE_PERMISSIONS.contractAdd),
  component: ContractFormPage,
});

const contractDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts/$submissionId',
  validateSearch: contractDetailSearch,
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.contractDetail,
  ),
  component: ContractDetailPage,
});

const contractFormEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/contracts/$submissionId/edit',
  beforeLoad: createPermissionBeforeLoad(DYNAMIC_ROUTE_PERMISSIONS.contractAdd),
  component: ContractFormPage,
});

const formBuilderRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/form-builder',
  validateSearch: formBuilderSearch,
  component: FormBuilderListRoutePage,
});

const formBuilderNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/form-builder/new',
  component: FormBuilderNewRoutePage,
});

const formBuilderPreviewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/form-builder/$formId/preview',
  validateSearch: builderDetailReturnSearch,
  component: FormBuilderPreviewRoutePage,
});

const formBuilderEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/form-builder/$formId/edit',
  component: FormBuilderEditRoutePage,
});

const workflowsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/workflows',
  validateSearch: workflowsSearch,
  component: WorkflowsPage,
});

const workflowsNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/workflows/new',
  validateSearch: workflowsNewSearch,
  component: WorkflowsNewPage,
});

const workflowsEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/workflows/$workflowId/edit',
  component: WorkflowsEditPage,
});

const workflowsViewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/workflows/$workflowId/view',
  validateSearch: builderDetailReturnSearch,
  component: WorkflowsViewPage,
});

const sentimentAnalysisRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/ai-insights',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/ai-insights'] ?? PERMISSIONS.VIEW_AI_INSIGHTS_PAGE,
  ),
  component: SentimentAnalysisPage,
});

const userManagementRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/user-management',
  validateSearch: umSearch,
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/user-management'] ?? PERMISSIONS.VIEW_USER_PAGE,
  ),
  component: UserManagementPage,
});

const userNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/user-management/users/new',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/user-management/users/new'] ??
      PERMISSIONS.ADD_USER_PAGE,
  ),
  component: UserFormPage,
});

const usersImportRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/user-management/users/import',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/user-management/users/import'] ??
      PERMISSIONS.ADD_USER_PAGE,
  ),
  component: ImportUsersPage,
});

const userDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/user-management/users/$userId',
  beforeLoad: createPermissionBeforeLoad(DYNAMIC_ROUTE_PERMISSIONS.userDetail),
  component: UserDetailPage,
});

const userEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/user-management/users/$userId/edit',
  beforeLoad: createPermissionBeforeLoad(DYNAMIC_ROUTE_PERMISSIONS.userEdit),
  component: UserFormPage,
});

const roleDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/user-management/roles/$roleId',
  beforeLoad: createPermissionBeforeLoad(DYNAMIC_ROUTE_PERMISSIONS.roleDetail),
  component: RoleDetailPage,
});

const departmentsImportRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/user-management/departments/import',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/user-management/departments/import'] ??
      PERMISSIONS.ADD_DEPARTMENT_PAGE,
  ),
  component: ImportDepartmentsPage,
});

const rolesImportRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/user-management/roles/import',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/user-management/roles/import'] ??
      PERMISSIONS.ADD_ROLES_PAGE,
  ),
  component: ImportRolesPage,
});

const dashboardRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/dashboard',
  component: DashboardPage,
});

const askAiRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/ask-ai',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_ASK_AI_PAGE),
  component: AskAiPage,
});

const notificationRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/notification-templates',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/notification-templates'] ??
      PERMISSIONS.VIEW_NOTIFICATION_BUILDER_PAGE,
  ),
  component: NotificationTemplatesPage,
});

const connectorsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/connectors',
  validateSearch: (search: Record<string, unknown>) => ({
    category: typeof search.category === 'string' ? search.category : undefined,
  }),
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/connectors'] ?? PERMISSIONS.VIEW_CONNECTORS_PAGE,
  ),
  component: ConnectorsPage,
});

const configurationsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/configurations',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/configurations'] ??
      PERMISSIONS.VIEW_CONFIGURATIONS_PAGE,
  ),
  component: ConfigurationsPage,
});

const legacyNotificationConnectorsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/notification-connectors',
  validateSearch: () => ({ category: 'notification' as const }),
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_CONNECTORS_PAGE),
  component: ConnectorsPage,
});

const notificationTemplateNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/notification-templates/new',
  beforeLoad: createPermissionBeforeLoad(
    ROUTE_PERMISSIONS['/notification-templates/new'] ??
      PERMISSIONS.ADD_NOTIFICATION_BUILDER_PAGE,
  ),
  component: NotificationTemplateFormPage,
});

const notificationTemplatePreviewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/notification-templates/$templateId',
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.notificationPreview,
  ),
  component: NotificationTemplatePreviewPage,
});

const notificationTemplateEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/notification-templates/$templateId/edit',
  beforeLoad: createPermissionBeforeLoad(
    DYNAMIC_ROUTE_PERMISSIONS.notificationEdit,
  ),
  component: NotificationTemplateFormPage,
});

const profileRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/profile',
  component: ProfileSettingsPage,
});

const guidesRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/guides',
  component: GuidesPage,
});

const guidesCollectionRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/guides/$collectionSlug',
  component: function GuidesCollectionRoute() {
    const { collectionSlug } = guidesCollectionRoute.useParams();
    return <GuideCollectionPage collectionSlug={collectionSlug} />;
  },
});

const guidesArticleRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/guides/$collectionSlug/$articleSlug',
  component: function GuidesArticleRoute() {
    const { collectionSlug, articleSlug } = guidesArticleRoute.useParams();
    return (
      <GuideArticlePage collectionSlug={collectionSlug} articleSlug={articleSlug} />
    );
  },
});

const underDevelopmentRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '$',
  component: UnderDevelopmentPage,
});

const routeTree = rootRoute.addChildren([
  registerOrganizationRoute,
  signInRoute,
  signUpRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  verifyEmailRoute,
  esignRoute,
  protectedRoute.addChildren([
    indexRoute,
    dashboardRoute,
    askAiRoute,
    vendorManagementRoute,
    vendorNewRoute,
    vendorDetailRoute,
    vendorEditRoute,
    rfpListRoute,
    rfpCreateRoute,
    rfpEditRoute,
    rfpDetailRoute,
    proposalsListRoute,
    proposalEvaluationRoute,
    proposalNewRoute,
    proposalFormRoute,
    proposalEditUnderReviewRoute,
    proposalDetailRoute,
    rfpProposalsRoute,
    contractManagementRoute,
    contractsImportRoute,
    contractRepositoryRoute,
    contractsRepositoryRoute,
    contractFinanceListRoute,
    contractFinanceDetailRoute,
    investmentLegacyRedirectRoute,
    investmentsListRoute,
    investmentsNewRoute,
    investmentsDetailRoute,
    investmentsEditRoute,
    reimbursementListRoute,
    reimbursementNewRoute,
    reimbursementDetailRoute,
    reimbursementEditRoute,
    vendorFeedbackRoute,
    contractRepositoryDetailRoute,
    contractRepositoryLinkedDetailRoute,
    contractsRepositoryDetailRoute,
    contractsRepositoryLinkedDetailRoute,
    contractFormRoute,
    contractFormFromRfpOnlyRoute,
    contractFormFromRfpRoute,
    contractDetailRoute,
    contractFormEditRoute,
    formBuilderRoute,
    formBuilderNewRoute,
    formBuilderPreviewRoute,
    formBuilderEditRoute,
    workflowsRoute,
    workflowsNewRoute,
    workflowsEditRoute,
    workflowsViewRoute,
    sentimentAnalysisRoute,
    userManagementRoute,
    userNewRoute,
    usersImportRoute,
    userDetailRoute,
    userEditRoute,
    roleDetailRoute,
    departmentsImportRoute,
    rolesImportRoute,
    guidesRoute,
    guidesCollectionRoute,
    guidesArticleRoute,
    underDevelopmentRoute,
    notificationRoute,
    connectorsRoute,
    configurationsRoute,
    legacyNotificationConnectorsRoute,
    notificationTemplateNewRoute,
    notificationTemplateEditRoute,
    notificationTemplatePreviewRoute,
    profileRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
  context: { queryClient },
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
