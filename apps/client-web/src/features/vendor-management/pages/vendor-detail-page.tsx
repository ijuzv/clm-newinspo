import { useState } from 'react';
import {
  InformationCircleIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline';
import { Link, useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import {
  PermissionGate,
  VENDOR_ACTION_PERMISSIONS,
} from '../../../lib/permissions/index.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import { FeatureScrollPageSimple } from '../../rfp-management/components/procurement-ui.js';
import { isNdaApproved } from '../api/types.js';
import {
  useOrganisationNda,
  useVendorDetail,
  useDeactivateVendor,
  useReactivateVendor,
} from '../api/queries.js';
import { VendorDetailHeader } from '../components/vendor-detail-header.js';
import { VendorDetailsCards } from '../components/vendor-details-cards.js';
import { VendorNdaDocument } from '../components/vendor-nda-document.js';
import { VendorNdaReview } from '../components/vendor-nda-review.js';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';

export function VendorDetailPage() {
  const { t } = useTranslation();
  const params = useParams({ strict: false }) as { vendorId?: string };
  const vendorId = params.vendorId ?? '';
  const detailQuery = useVendorDetail(vendorId);
  const vendor = detailQuery.data;
  const isVendorRole = useProfileStore((s) => s.hasRoleCode('vendor'));
  const isAdminRole = useProfileStore((s) => s.hasRoleCode('admin'));
  const orgNdaQuery = useOrganisationNda(isVendorRole);

  const deactivateMutation = useDeactivateVendor();
  const reactivateMutation = useReactivateVendor();

  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [dialogAction, setDialogAction] = useState<'deactivate' | 'activate' | null>(null);

  const handleDeactivateClick = () => {
    setDialogAction('deactivate');
    setConfirmDialogOpen(true);
  };

  const handleActivateClick = () => {
    setDialogAction('activate');
    setConfirmDialogOpen(true);
  };

  const handleConfirm = () => {
    if (!vendor) return;

    if (dialogAction === 'deactivate') {
      deactivateMutation.mutate(vendor.id);
    } else if (dialogAction === 'activate') {
      reactivateMutation.mutate(vendor.id);
    }

    setConfirmDialogOpen(false);
    setDialogAction(null);
  };

  const isPending = dialogAction === 'deactivate'
    ? deactivateMutation.isPending
    : reactivateMutation.isPending;

  if (detailQuery.isLoading) {
    return (
      <FeatureScrollPageSimple>
        <Card className="border-brand-border shadow-md">
          <div className="space-y-3 p-4">
            <div className="h-8 w-2/3 max-w-md animate-pulse rounded-lg bg-brand-hover" />
            <div className="h-32 animate-pulse rounded-xl bg-brand-hover" />
            <div className="h-48 animate-pulse rounded-xl bg-brand-hover" />
          </div>
        </Card>
      </FeatureScrollPageSimple>
    );
  }

  if (!vendor) {
    return (
      <FeatureScrollPageSimple>
        <Card className="border-brand-border p-4 shadow-md">
          <p className="text-sm text-brand-muted">{t('vendors:errors.notFound')}</p>
          {!isVendorRole ? (
            <Link
              to="/vendor-management"
              className="mt-2 inline-block text-sm text-primary underline"
            >
              {t('vendors:title')}
            </Link>
          ) : null}
        </Card>
      </FeatureScrollPageSimple>
    );
  }

  return (
    <FeatureScrollPageSimple>
      <div className="space-y-2">
        <VendorDetailHeader
          title={vendor.organisationName}
          subtitle={vendor.organisationCode}
          status={vendor.status}
          verified={isNdaApproved(vendor.verified)}
          backTo={isVendorRole ? undefined : '/vendor-management'}
          actions={
            <>
              {isAdminRole && (
                <>
                  {vendor.status === 'active' ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      className="w-full sm:w-auto"
                      onClick={handleDeactivateClick}
                      disabled={deactivateMutation.isPending}
                    >
                      {t('vendors:actions.deactivate')}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="default"
                      className="w-full bg-success text-success-foreground hover:bg-success/90 sm:w-auto"
                      onClick={handleActivateClick}
                      disabled={reactivateMutation.isPending}
                    >
                      {t('vendors:actions.activate')}
                    </Button>
                  )}
                </>
              )}
              <PermissionGate permission={VENDOR_ACTION_PERMISSIONS.edit}>
                <Button size="sm" className="w-full sm:w-auto" asChild>
                  <Link
                    to="/vendor-management/$vendorId/edit"
                    params={{ vendorId: vendor.id }}
                  >
                    <PencilSquareIcon className="me-1.5 h-4 w-4" />
                    {t('vendors:actions.edit')}
                  </Link>
                </Button>
              </PermissionGate>
            </>
          }
        />
        {isAdminRole &&
        vendor.fileAttachmentId &&
        !isNdaApproved(vendor.verified) ? (
          <VendorNdaReview vendorId={vendor.id} />
        ) : null}
        {vendor.verified === 'Rejected' && vendor.rejectComments ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-sky-200 border-s-4 border-s-sky-400 bg-sky-50 px-3 py-2 text-sm leading-snug text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100"
            role="status"
          >
            <InformationCircleIcon
              className="mt-0.5 h-4 w-4 shrink-0 text-sky-600"
              aria-hidden
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold">
                {t('vendors:nda.rejectionReason')}
              </p>
              <p>{vendor.rejectComments}</p>
            </div>
          </div>
        ) : null}
        <VendorDetailsCards
          vendor={vendor}
          nda={
            isVendorRole && orgNdaQuery.data ? (
              <VendorNdaDocument vendor={vendor} nda={orgNdaQuery.data} />
            ) : undefined
          }
        />
      </div>

      <ConfirmDialog
        open={confirmDialogOpen}
        onOpenChange={setConfirmDialogOpen}
        title={
          dialogAction === 'deactivate'
            ? t('vendors:confirm.deactivateTitle')
            : t('vendors:confirm.reactivateTitle')
        }
        description={
          dialogAction === 'deactivate'
            ? t('vendors:confirm.deactivateBody')
            : t('vendors:confirm.reactivateBody')
        }
        confirmLabel={
          dialogAction === 'deactivate'
            ? t('vendors:actions.deactivate')
            : t('vendors:actions.activate')
        }
        cancelLabel={t('common:cancel')}
        variant={dialogAction === 'deactivate' ? 'destructive' : 'success'}
        confirmDisabled={isPending}
        onConfirm={handleConfirm}
      />
    </FeatureScrollPageSimple>
  );
}
