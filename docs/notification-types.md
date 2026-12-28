# Notification types

Button Label is the text on the button sent in the email.

## Client

| Type | Name | Description | Needs button | Button Label | Reason |
| --- | --- | --- | --- | --- | --- |
| approved | Approved | Sent when an approval level is approved. | Yes | View Request | The requester opens the approved request. |
| auto_approved | Auto Approved | Notification when a request is automatically approved (e.g. SLA auto-approve). | Yes | View Request | The requester opens the request the SLA approved. |
| clarification_raised | Clarification Raised | Sent when a clarification is raised. | Yes | View Clarification | The recipient opens the clarification that was raised. |
| clarification_responded | Clarification Responded | Sent when a clarification is responded to. | Yes | View Clarification | The recipient opens the clarification thread and the answer. |
| completed | Completed | Sent when a process or workflow is completed. | Yes | Upload contract or View Details | The requester uploads the final file, or opens the completed request. |
| contract_creation_required | Contract Creation Required | Sent when a contract must be created after award. | Yes | Create Contract | The requestor creates the contract for the awarded vendor. |
| delegate_user_disabled | Delegate Disabled | Sent when a delegate user is disabled for a user. | No | - | Access was removed. There is no page to open. |
| delegate_user_enabled_always | Delegate Enabled (Always) | Sent when a permanent (always) delegate user is enabled. | Yes | Open approvals | The delegate can start acting for the owner, with no end date. |
| delegate_user_enabled_until | Delegate Enabled (Until) | Sent when a time-bound (until) delegate user is enabled. | Yes | Open approvals | The delegate can act for the owner until the end date. |
| escalated | Escalated | Notification when an approval is escalated (e.g. to reporting manager). | Yes | Review Request | The manager acts on the overdue request. |
| esign_declined | E-sign Declined | Sent when a signer declines an e-sign request. | Yes | View Request | The requester opens the request after a signer declines. Label is still in doubt. |
| esign_expired | E-sign Expired | Sent when an e-sign link expires. | Yes | Resend signature | The requester sends a new signature link. Label is still in doubt. |
| esign_invite | E-sign Invite | Sent when a signer is invited to sign via DocuSeal. | Yes | Sign document | The signer opens the document and signs. |
| esign_trigger | E-sign Trigger | Sent when an e-sign action is triggered or retriggered. | Yes | Sign document | The signer opens the re-sent signature request. |
| evaluation_final_award_escalation | Evaluation Final Award Escalation | Sent to final eval approvers when a tenant admin manually escalates award selection. | Yes | Review Award | The final approver decides the award. |
| evaluation_pending | Evaluation Pending | Sent to pending evaluators when proposal evaluation starts or advances to the next level. | Yes | Start Evaluation / Review Proposals | The evaluator starts scoring or opens the proposals at their level. |
| evaluator_clarification_requested | Evaluator Requested Clarification | Sent when an evaluator requests clarification from a vendor. | Yes | View Clarification | The vendor opens the clarification the evaluator requested. |
| evaluator_clarification_responded | Vendor Responded to Clarification | Sent when a vendor responds to an evaluator clarification. | Yes | View Response | The evaluator reads the vendor's answer. |
| executed | Executed | Sent when a process or workflow is fulfilled. | Yes | View contract | The requester opens the executed contract. |
| pending | Pending | Notification when an item is awaiting approval or action. | Yes | Review Request | The approver must approve, reject, or refer the request back. |
| proposal_awarded | Proposal Awarded | Sent when a proposal is awarded. | Yes | View award | The winning vendor opens the award notice. |
| proposal_declined | Proposal Declined | Sent to the RFP requestor when a vendor declines an invitation. | Yes | View RFP | The requestor sees which vendor declined. |
| proposal_not_selected | Proposal Not Selected | Sent when a proposal is not selected. | Yes | View Proposal | The vendor opens the proposal that was not selected. |
| proposal_submission_closed | Proposal Submission Closed | Sent when proposal submission is closed for an RFP. | Yes | View RFP | The requestor opens the RFP now that submission is closed. |
| referback | Refer Back | Sent when a process or workflow is referred back. | Yes | Review Request | The requester opens the request that was sent back. |
| rejected | Rejected | Sent when a request or submission is rejected. | Yes | View Request | The requester reads the rejection on the request. |
| rfp_auto_approved | RFP Auto Approved | Sent when an RFP publish-approval level is automatically approved because the SLA expired. | Yes | View RFP | The recipient opens the RFP the SLA approved. |
| rfp_cancelled | RFP Cancelled | Sent when RFP cancelled by final evaluator. | Yes | View RFP | The requestor opens the cancelled RFP and the reason. |
| rfp_deadline_extended | RFP Deadline Extended | Sent when the RFP requestor extends the submission deadline after no proposals. | Yes | View RFP | The recipient checks the new submission deadline. |
| rfp_escalated | RFP Escalated | Sent to the reporting manager when an RFP publish-approval level is escalated because the SLA expired. | Yes | Review RFP | The manager opens the overdue RFP. |
| rfp_manual_invite_deadline_passed | RFP Manual Invite Deadline Passed | Sent to the requestor when an RFP is published after the submission start date, vendor invitations are still pending, and the submission deadline has already passed. | Yes | View RFP | The requestor opens the RFP after the deadline has passed. Label is still in doubt. |
| rfp_manual_invite_reminder | RFP Manual Invite Reminder | Sent to the requestor when an RFP is published after the submission start date and vendor invitations are still pending, while the submission deadline is still open. | Yes | Invite Vendors | The requestor still has to send vendor invitations from the RFP. |
| rfp_no_proposals | RFP No Proposals | Sent when the RFP submission deadline is reached and no proposals were submitted. | Yes | View RFP | The requestor opens the RFP after no proposals were received. |
| rfp_pending | RFP Pending Approval | Sent to pending approvers when an RFP enters or advances in the publish-approval workflow. | Yes | Review RFP | The approver must act on the publish-approval step. |
| rfp_published | RFP Published | Sent when an RFP is published. | Yes | View RFP | The requestor confirms the published RFP. |
| rfp_refer_back | RFP Referred Back | Sent when an RFP is referred back for revision. | Yes | Review RFP | The requestor opens the RFP that was sent back. |
| rfp_rejected | RFP Rejected | Sent when an RFP is rejected. | Yes | View RFP | The requestor reads why the RFP was rejected. |
| vendor_evaluation_window_closed | Vendor Evaluation Window Closed | Sent to vendors still invited or viewed when the requestor starts evaluation before they submit. | No | - | The vendor can no longer submit. The email only tells them to contact the requestor. |
| vendor_invite | Vendor Invite | Future: invite vendor to an RFP. | Yes | View RFP / Respond to RFP | The vendor opens the RFP and can respond. |
| vendor_onboard | Vendor Onboard | Sent when a vendor organisation is created with login credentials. | Yes | Sign In | The new vendor signs in with the credentials in the email. |
| vendor_reminder | Vendor Reminder | Sent as a reminder for a vendor to respond to an RFP. | Yes | Submit proposal | The vendor still needs to submit before the deadline. |
| vendor_submission_closed | Vendor Submission Closed | Sent to vendors who did not submit before the deadline. | No | - | The deadline has passed and the vendor cannot submit. |
| welcome | Welcome | Sent when a new user is welcomed to the system. | Yes | Sign In | The new user signs in to accept the account. |

## Admin

| Type | Name | Description | Needs button | Button Label | Reason |
| --- | --- | --- | --- | --- | --- |
| admin.client.onboarded | Client onboarded | Client {{clientName}} ({{clientSlug}}) has been onboarded. | No | - | The email only records that onboarding finished. |
| admin.license.expiring | License expiring | The license for {{clientName}} expires on {{expiryDate}}. | Yes | Review License | An admin should open the license before it expires. |
| admin.job.failed | Job failed | Job {{jobName}} failed: {{error}} | Yes | View Job | An operator needs the failed job and the error. |
| admin.infra.alert | Infrastructure alert | {{message}} | Yes | View Alert | An operator needs the metric that crossed the threshold. |
| admin.audit.event | Audit event | {{message}} | No | - | This stays in the app as an audit record. There is no follow-up page. |
| admin.tenant.invite | Tenant invitation | You have been invited to complete onboarding for {{displayId}} ({{slug}}). | Yes | Complete Registration | The guest opens the registration form. |
| admin.tenant.pending_review | Registration pending review | Tenant {{name}} ({{displayId}}) was submitted for review. | Yes | Review Registration | A super admin reviews the submitted registration. |
| admin.tenant.approved | Tenant approved | Tenant {{name}} ({{displayId}}) was approved. Provisioning is queued. | Yes | Open Provisioning | DevOps opens the provisioning queue. |
| admin.tenant.rejected | Tenant rejected | Your registration for {{displayId}} was not approved. | No | - | The decision is final and the reason is already in the email. |
| admin.tenant.clarification | Clarification needed | We need clarification on your registration for {{displayId}}. | Yes | Provide Clarification | The guest answers the clarification on the registration. |
| admin.tenant.provisioned | Ready to activate | Tenant {{name}} ({{displayId}}) is provisioned and ready to activate. | Yes | Activate Tenant | A super admin activates the provisioned tenant. |
| admin.tenant.active | Tenant active | Your tenant {{displayId}} ({{slug}}) is now active. | Yes | Sign in | The tenant admin signs in to the live tenant. |
| admin.ticket.raised | Ticket raised | A support ticket was raised for {{tenantName}} ({{displayId}}). | Yes | View Ticket | Monitoring opens the new ticket. |
| admin.ticket.escalated | Ticket escalated | Ticket for {{tenantName}} ({{displayId}}) was escalated. | Yes | Review Escalation | A super admin reviews why the ticket was escalated. |
| admin.ticket.resolved | Ticket resolved | Your support ticket "{{subject}}" has been resolved. | Yes | View Ticket | The tenant reads the resolution. |
