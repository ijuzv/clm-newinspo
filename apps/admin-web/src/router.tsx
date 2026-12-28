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
import { ClientsPage } from './pages/clients.js';
import {
  TenantCreatePage,
  TenantDetailPage,
  TenantEditPage,
  TenantListPage,
} from './features/tenant-management/index.js';
import {
  ActivationPage,
  ProvisioningDashboardPage,
  RegistrationReviewDetailPage,
  RegistrationReviewPage,
} from './features/organization-onboarding/pages/index.js';
import { ProvisioningDetailPage } from './features/organization-onboarding/pages/provisioning-detail-page.js';
import { AppShell } from './components/app-shell.js';
import { SignInPage } from './pages/sign-in.js';
import { ForgotPasswordPage } from './pages/forgot-password.js';
import { ResetPasswordPage } from './pages/reset-password.js';
import { VerifyEmailPage } from './pages/verify-email.js';
import { WelcomePage } from './pages/welcome.js';
import { UserManagementPage } from './features/user-management/pages/user-management-page.js';
import {
  UserCreatePage,
  UserDetailPage,
  UserEditPage,
} from './features/user-management/pages/user-form-pages.js';
import { ProfileSettingsPage } from './features/profile/pages/profile-settings-page.js';
import { OnboardingWorkspacePage } from './features/tenant-workspace/pages/onboarding-workspace-page.js';
import {
  PrivacyPage,
  TermsPage,
} from './features/legal/pages/legal-page.js';
import { SupportWorkspacePage } from './features/tenant-workspace/pages/support-workspace-page.js';
import { SupportTicketCreatePage } from './features/tenant-workspace/pages/support-ticket-create-page.js';
import { SupportTicketDetailPage } from './features/tenant-workspace/pages/support-ticket-detail-page.js';
import { TenantTicketDetailPage } from './features/tenant-management/pages/tenant-ticket-detail-page.js';
import {
  createPermissionBeforeLoad,
  createAdminOnlyBeforeLoad,
  createGuestOnlyBeforeLoad,
  redirectGuestToWorkspace,
} from './lib/permissions/route-guard.js';
import { PERMISSIONS } from './lib/permissions/constants.js';
import { GuidesListPage } from './features/guides/pages/guides-list-page.js';
import { GuideBuilderPage } from './features/guides/pages/guide-builder-page.js';
import { ConnectorsListPage } from './features/connectors/pages/connectors-list-page.js';
import { getProfileState, loadProfile } from './lib/profile/store.js';

const authSearch = (search: Record<string, unknown>) => ({
  redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
});

const resetSearch = (search: Record<string, unknown>) => ({
  token: typeof search.token === 'string' ? search.token : undefined,
  error: typeof search.error === 'string' ? search.error : undefined,
});

const verifySearch = (search: Record<string, unknown>) => ({
  token: typeof search.token === 'string' ? search.token : undefined,
  error: typeof search.error === 'string' ? search.error : undefined,
});

const tenantSearch = (search: Record<string, unknown>) => ({
  tab: typeof search.tab === 'string' ? search.tab : undefined,
  sub: typeof search.sub === 'string' ? search.sub : undefined,
});

async function redirectIfAuthenticated({
  search,
}: {
  search: { redirect?: string };
}) {
  const session = await getSession();
  if (session?.session && getProfileState().status !== 'error') {
    throw redirect({ to: search.redirect ?? '/' });
  }
}

async function redirectIfAuthenticatedNoSearch() {
  const session = await getSession();
  if (session?.session && getProfileState().status !== 'error') {
    throw redirect({ to: '/' });
  }
}

const rootRoute = createRootRoute({
  component: () => (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LanguageProvider>
          <DocumentDirection />
          <Outlet />
        </LanguageProvider>
      </I18nextProvider>
    </QueryClientProvider>
  ),
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-in',
  validateSearch: authSearch,
  beforeLoad: redirectIfAuthenticated,
  component: SignInPage,
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  validateSearch: authSearch,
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

const protectedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'protected',
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session?.session) {
      throw redirect({
        to: '/sign-in',
        search: { redirect: location.href },
      });
    }
    await loadProfile();
    return { session };
  },
  component: AppShell,
});

const indexRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/',
  beforeLoad: createAdminOnlyBeforeLoad(),
  component: WelcomePage,
});

const tenantsListSearch = (search: Record<string, unknown>) => ({
  status: typeof search.status === 'string' ? search.status : undefined,
});

const tenantsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/tenants',
  validateSearch: tenantsListSearch,
  beforeLoad: async () => {
    redirectGuestToWorkspace();
    createPermissionBeforeLoad(PERMISSIONS.VIEW_TENANTS)();
  },
  component: TenantListPage,
});

const tenantsOverviewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/tenants/overview',
  beforeLoad: () => {
    throw redirect({ to: '/tenants' });
  },
  component: () => null,
});

const registrationsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/organizations/registrations',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_REGISTRATIONS),
  component: RegistrationReviewPage,
});

const registrationDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/organizations/registrations/$registrationId',
  component: RegistrationReviewDetailPage,
});

const provisioningListSearch = (search: Record<string, unknown>) => ({
  status: typeof search.status === 'string' ? search.status : undefined,
  tab:
    search.tab === 'queue' || search.tab === 'mine' || search.tab === 'all'
      ? (search.tab as 'queue' | 'mine' | 'all')
      : undefined,
});

const provisioningRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/organizations/provisioning',
  validateSearch: provisioningListSearch,
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_PROVISIONING),
  component: ProvisioningDashboardPage,
});

const provisioningDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/organizations/provisioning/$jobId',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_PROVISIONING),
  validateSearch: (search: Record<string, unknown>) => ({
    from:
      search.from === 'mine' ||
      search.from === 'queue' ||
      search.from === 'all'
        ? (search.from as 'mine' | 'queue' | 'all')
        : undefined,
  }),
  component: ProvisioningDetailPage,
});

const activationRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/organizations/activation',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_ACTIVATION),
  component: ActivationPage,
});

const tenantsNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/tenants/new',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.CREATE_TENANT),
  component: TenantCreatePage,
});

const tenantsEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/tenants/$slug/edit',
  beforeLoad: async () => {
    redirectGuestToWorkspace();
    createPermissionBeforeLoad(PERMISSIONS.EDIT_TENANT)();
  },
  component: TenantEditPage,
});

const tenantsDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/tenants/$slug',
  validateSearch: tenantSearch,
  beforeLoad: async () => {
    redirectGuestToWorkspace();
    createPermissionBeforeLoad([
      PERMISSIONS.VIEW_TENANTS,
      PERMISSIONS.EDIT_TENANT,
    ])();
  },
  component: TenantDetailPage,
});

const userManagementRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/user-management',
  validateSearch: (search: Record<string, unknown>) => ({
    tab: typeof search.tab === 'string' ? search.tab : undefined,
    status: typeof search.status === 'string' ? search.status : undefined,
  }),
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.VIEW_USER_PAGE),
  component: UserManagementPage,
});

const usersNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/users/new',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.ADD_USER_PAGE),
  component: UserCreatePage,
});

const usersDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/users/$userId',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.DETAILED_USER_PAGE),
  component: UserDetailPage,
});

const usersEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/users/$userId/edit',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.EDIT_USER_PAGE),
  component: UserEditPage,
});

const profileRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/profile',
  component: ProfileSettingsPage,
});

const termsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/legal/terms',
  component: TermsPage,
});

const privacyRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/legal/privacy',
  component: PrivacyPage,
});

const workspaceOnboardingRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/workspace/onboarding',
  beforeLoad: createGuestOnlyBeforeLoad(PERMISSIONS.VIEW_ONBOARDING),
  component: OnboardingWorkspacePage,
});

const workspaceSupportRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/workspace/support',
  beforeLoad: createGuestOnlyBeforeLoad(PERMISSIONS.VIEW_SUPPORT),
  component: SupportWorkspacePage,
});

const workspaceSupportNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/workspace/support/new',
  beforeLoad: createGuestOnlyBeforeLoad(PERMISSIONS.RAISE_TICKET),
  component: SupportTicketCreatePage,
});

const workspaceSupportDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/workspace/support/$ticketId',
  beforeLoad: createGuestOnlyBeforeLoad(PERMISSIONS.VIEW_SUPPORT),
  component: SupportTicketDetailPage,
});

const tenantsTicketsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/tenants/$slug/tickets',
  validateSearch: (search: Record<string, unknown>) => ({
    sub: typeof search.sub === 'string' ? search.sub : undefined,
  }),
  beforeLoad: async ({ params, search }) => {
    redirectGuestToWorkspace();
    createPermissionBeforeLoad([
      PERMISSIONS.VIEW_TENANTS,
      PERMISSIONS.VIEW_SUPPORT,
    ])();
    const { isAdminRole } = await import('./lib/permissions/admin-bypass.js');
    const { getProfileState } = await import('./lib/profile/store.js');
    const { assignments } = getProfileState();
    const sub =
      search.sub === 'all' ||
      search.sub === 'mine' ||
      search.sub === 'escalated'
        ? search.sub
        : isAdminRole(assignments)
          ? 'escalated'
          : 'all';
    throw redirect({
      to: '/tenants/$slug',
      params: { slug: params.slug },
      search: { tab: 'tickets', sub },
    });
  },
  component: () => null,
});

const tenantsTicketDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/tenants/$slug/tickets/$ticketId',
  validateSearch: (search: Record<string, unknown>) => ({
    from: search.from === 'mine' ? ('mine' as const) : undefined,
  }),
  beforeLoad: async () => {
    redirectGuestToWorkspace();
    createPermissionBeforeLoad([
      PERMISSIONS.VIEW_TENANTS,
      PERMISSIONS.VIEW_SUPPORT,
    ])();
  },
  component: TenantTicketDetailPage,
});

const controlPlaneTenantsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/control-plane/tenants',
  beforeLoad: () => {
    throw redirect({ to: '/tenants' });
  },
  component: () => null,
});

const controlPlaneUsageRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/control-plane/usage',
  beforeLoad: () => {
    throw redirect({ to: '/tenants' });
  },
  component: () => null,
});

const controlPlanePaymentsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/control-plane/payments',
  beforeLoad: () => {
    throw redirect({ to: '/tenants' });
  },
  component: () => null,
});

const controlPlaneLicensesRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/control-plane/licenses',
  beforeLoad: () => {
    throw redirect({ to: '/tenants' });
  },
  component: () => null,
});

const guidesRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/guides',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.MANAGE_GUIDES),
  component: GuidesListPage,
});

const connectorsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/connectors',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.MANAGE_CONNECTORS),
  component: ConnectorsListPage,
});

const guidesNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/guides/new',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.MANAGE_GUIDES),
  component: () => <GuideBuilderPage />,
});

const guidesEditRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/guides/$id',
  beforeLoad: createPermissionBeforeLoad(PERMISSIONS.MANAGE_GUIDES),
  component: function GuideEditRoute() {
    const { id } = guidesEditRoute.useParams();
    return <GuideBuilderPage guideId={id} />;
  },
});

/** Legacy clients path — keep list available, prefer /tenants in nav. */
const clientsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/clients',
  beforeLoad: () => {
    throw redirect({ to: '/tenants' });
  },
  component: ClientsPage,
});

const routeTree = rootRoute.addChildren([
  signInRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  verifyEmailRoute,
  protectedRoute.addChildren([
    indexRoute,
    tenantsRoute,
    tenantsOverviewRoute,
    registrationsRoute,
    registrationDetailRoute,
    provisioningRoute,
    provisioningDetailRoute,
    activationRoute,
    tenantsNewRoute,
    tenantsEditRoute,
    tenantsDetailRoute,
    tenantsTicketsRoute,
    tenantsTicketDetailRoute,
    userManagementRoute,
    usersNewRoute,
    usersDetailRoute,
    usersEditRoute,
    profileRoute,
    termsRoute,
    privacyRoute,
    workspaceOnboardingRoute,
    workspaceSupportNewRoute,
    workspaceSupportDetailRoute,
    workspaceSupportRoute,
    controlPlaneTenantsRoute,
    controlPlaneUsageRoute,
    controlPlanePaymentsRoute,
    controlPlaneLicensesRoute,
    clientsRoute,
    guidesRoute,
    guidesNewRoute,
    guidesEditRoute,
    connectorsRoute,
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
