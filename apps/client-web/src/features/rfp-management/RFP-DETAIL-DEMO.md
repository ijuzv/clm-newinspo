# RFP & Proposal Detail — Demo Guide

Buttons and tabs are **role- and status-gated**. They do not all appear at once. What you see depends on:

- **Who you are:** requestor, approver, evaluator, final awarder, or vendor
- **RFP / proposal status** (draft, published, open, under evaluation, awarded, …)
- **Which list tab opened the page:** `My Request` vs `My Approvals` vs `Team Approvals` vs `My Approved`

---

## RFP detail page

Buyer / internal view of one RFP: overview, invited vendors, submitted proposals, evaluation, award, and (after award) the linked contract.

**Location:** RFP Management → open an RFP  
**Back:** returns to the RFP list (same list tab).

### Content tabs

| Tab | What it shows |
|---|---|
| **Details** | RFP overview (form fields), evaluation criteria, leftover fields, and vendor tables (invitations and/or proposals depending on status) |
| **Attachments** | RFP documents plus proposal / clarification files. **Download all** zips downloadable files |
| **Clarifications** | Vendor Q&A thread. Requestor can respond when `canRespondClarification` is true |

A **workflow stepper** sits above the tabs and shows the current RFP approval / evaluation stage.

### Header buttons (top right)

| Button | When it shows | Action |
|---|---|---|
| **Approve** | Approver on `My Approvals` | Approves this RFP workflow step (may ask for comments) |
| **Reject** | Approver + reject allowed | Rejects the RFP (comments required) |
| **Refer Back** | Approver + refer-back allowed | Sends the RFP back to the requestor |
| **Complete Step** | Workflow marks the step complete-able | Completes the current workflow step |
| **Complete Evaluation** | Evaluator, status **Under Evaluation** | Marks this evaluation level done for all proposals |
| **Skip** | Evaluator, **Under Evaluation** | Skips this evaluation level for all proposals |
| **Escalate final award** | User can escalate | Sends the final award decision to a higher approver |
| **Edit** | Requestor, RFP still editable (`My Request`) | Opens the RFP edit form |
| **Invite Vendors** | Requestor, status **Published** | Invites more vendors (optional new deadline) |
| **Start Evaluation** | Requestor, status **Open** | Starts evaluation (before or after the deadline) |
| **Extend Submission Date** | Requestor, extend allowed | Picks a later submission deadline |
| **Create Contract** | Requestor, status **Awarded**, no contract yet | Starts a contract from the awarded RFP |
| **Cancel** | Requestor, or final awarder at award time | Cancels the RFP (reason required) |
| **Award** | Final awarder on `My Approvals` | Opens vendor comparison, then pick a winner |

### In-page actions

**Vendor invitations** (before evaluation, on Details):

| Control | Action |
|---|---|
| Clarification count (link) | Opens Q&A with that vendor |
| **View clarification** | Same drawer: read / respond to vendor questions |

**Proposals table** (under evaluation, or awarded view-only):

| Button | Action |
|---|---|
| **View** | Read-only proposal drawer |
| **Evaluate** | Score, recommend, or ask clarification |
| **Select** | Choose that vendor to award |

**Evaluate drawer:**

| Button | Action |
|---|---|
| **Recommend** | Record a positive recommendation (comment if required) |
| **Do Not Recommend** | Record a negative recommendation |
| **Ask Clarification** | Question back to the vendor |
| **Award** | Final awarder: award this proposal |
| **History** | Workflow / evaluation history |

**Comparison table** (final awarder): **View** opens the proposal drawer; header **Award** still opens the comparison modal to pick a winner.

### Status banners

- **Under evaluation (approvals):** tells evaluators to score each proposal, or tells the final awarder to compare and award
- **No proposals received:** suggests extending the deadline and re-inviting vendors

---

## Typical demo path (RFP)

1. **Requestor** — Details tab → **Edit** / **Invite Vendors** / **Extend Submission Date**
2. After vendors submit, requestor → **Start Evaluation**
3. **Evaluator** (`My Approvals`) → **Evaluate** → Recommend / Ask Clarification → **Complete Evaluation**
4. **Final awarder** → **Award** → pick a vendor
5. Requestor → **Create Contract**

If a button is missing, check the list tab (`My Request` vs `My Approvals`) and the current RFP status.

---

## Proposal detail page (vendor)

Vendor’s response to one RFP. Lives under Proposals, but the **RFP** tab reuses the same overview / criteria cards.

**Back:** returns to the proposals list.

### Content tabs

| Tab | When it shows | What it shows |
|---|---|---|
| **Proposal** | Hidden when status is **Open** or **Declined** | Proposal code, amounts, dates, form answers, vendor block (internal users only) |
| **RFP** | Always | Buyer’s RFP overview and evaluation criteria |
| **Attachments** | Always | RFP docs, proposal docs, clarification files. **Download all** when files exist |

Default tab: **Proposal** if submitted; otherwise **RFP**.

### Header buttons

| Button | When it shows | Action |
|---|---|---|
| **Clarifications (n)** | There are questions, or the vendor may still ask | Opens the Q&A drawer |
| **Submit Profile** | Status **Open** and editable | Goes to the proposal form to submit |
| **Edit** | Draft / submitted and still editable | Goes back to the form to update |
| **Decline** | Invitation can still be declined | Vendor declines the RFP (reason required) |
| **Withdraw** | Proposal can still be withdrawn | Vendor pulls the proposal (reason required) |

**Clarifications drawer:** vendor **Send** a new question (subject, message, optional files) while the window is open. Requestors mainly read the thread.

### Banners

| Banner | Action |
|---|---|
| Pending clarifications (vendor, **Need Clarification**) | **Edit Proposal** → answer questions under review |
| Submission reminder (Open/Draft, window still open) | Informational; close dismisses it |

Decline / withdraw reasons also appear as cards when present.
