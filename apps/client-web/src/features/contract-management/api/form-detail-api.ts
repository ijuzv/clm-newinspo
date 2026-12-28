import { clientFetch } from '../../../lib/query.js';
import {
  CONTRACT_DETAIL_TAB_TYPES,
  type ContractDetailTabType,
} from '../../../lib/common/constants.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import type { GetFormSubmissionResult } from '../types.js';

/**
 * Map UI search `tabType` → API component codes expected by `/form-detail`.
 */
const TAB_TYPE_TO_API: Record<ContractDetailTabType, string> = {
  [CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST]:
    PERMISSIONS.VIEW_CONTRACT_MY_REQUEST_TAB,
  [CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS]:
    PERMISSIONS.VIEW_CONTRACT_APPROVE_LIST_TAB,
  [CONTRACT_DETAIL_TAB_TYPES.APPROVALS]:
    PERMISSIONS.VIEW_CONTRACT_APPROVE_LIST_TAB,
  [CONTRACT_DETAIL_TAB_TYPES.TEAM_APPROVALS]:
    PERMISSIONS.VIEW_CONTRACT_TEAM_REQUEST_TAB,
  [CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS]:
    PERMISSIONS.VIEW_CONTRACT_ESIGN_INITIATED_TAB,
  [CONTRACT_DETAIL_TAB_TYPES.MY_APPROVED_LIST]:
    PERMISSIONS.VIEW_CONTRACT_APPROVED_LIST_TAB,
  [CONTRACT_DETAIL_TAB_TYPES.REPOSITORY]:
    PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE,
};

export function toFormDetailApiTabType(
  tabType: ContractDetailTabType | undefined,
): string {
  if (tabType && TAB_TYPE_TO_API[tabType]) {
    return TAB_TYPE_TO_API[tabType];
  }
  return PERMISSIONS.VIEW_CONTRACT_MY_REQUEST_TAB;
}

export type ConfirmSignedDocumentRequest = {
  fileKey: string;
  originalFileName?: string;
  contentType?: string;
  sizeBytes?: number;
};

export type ConfirmSignedDocumentResult = {
  ok: true;
  signedAttachmentId: string;
  status: string;
};

export const formDetailApi = {
  getById: (id: string, tabType?: ContractDetailTabType) => {
    const apiTab = toFormDetailApiTabType(tabType);
    const qs = new URLSearchParams({ tabType: apiTab });
    return clientFetch<GetFormSubmissionResult>(
      `/form-detail/${id}?${qs.toString()}`,
    );
  },

  confirmSignedDocument: (id: string, body: ConfirmSignedDocumentRequest) =>
    clientFetch<ConfirmSignedDocumentResult>(
      `/form-detail/${id}/confirm-signed-document`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),
};
