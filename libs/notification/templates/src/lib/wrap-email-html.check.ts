import { normalizeEmailHtml, wrapEmailHtml } from './wrap-email-html.js';

const plain = wrapEmailHtml(
  'Contract "MSA" needs your approval.\n\nhttps://clm.example.com/contracts/1',
  { title: 'Action required' },
);
if (!plain.includes('<!DOCTYPE html>')) {
  throw new Error('wrapEmailHtml should emit a full document');
}
if (!plain.includes('Action required')) {
  throw new Error('wrapEmailHtml should include title');
}
if (!plain.includes('Review contract')) {
  throw new Error('wrapEmailHtml should turn bare URLs into a CTA');
}
if (!plain.includes('Contract &quot;MSA&quot;') && !plain.includes('Contract "MSA"')) {
  if (!plain.includes('MSA')) throw new Error('body missing');
}
if (!plain.includes('#0b0a12') || !plain.includes('#16141f')) {
  throw new Error('dark shell colors should appear');
}
if (!plain.includes('linear-gradient')) {
  throw new Error('shell should include a gradient touch');
}

const htmlFrag = wrapEmailHtml('<p>Hello <strong>Jordan</strong></p>');
if (!htmlFrag.includes('<strong>Jordan</strong>')) {
  throw new Error('HTML fragments should pass through');
}

const full = '<!DOCTYPE html><html><body>x</body></html>';
if (wrapEmailHtml(full) !== full) {
  throw new Error('full documents must not be double-wrapped');
}

const misaligned = normalizeEmailHtml(`
<ol><li>You have been assigned a contract with <strong>SST</strong>.</li></ol>
<ul>
  <li>Please review and select one of the following actions:</li>
  <li><br></li>
</ul>
<div>Approve</div>
<div>Reject</div>
<div>Refer Back</div>
<ul><li></li></ul>
<p>Your timely response is appreciated.</p>
`);

if (misaligned.includes('<ul') || misaligned.includes('<ol') || misaligned.includes('<li')) {
  throw new Error('lists should be flattened for email alignment');
}
if (!misaligned.includes('1. You have been assigned')) {
  throw new Error('ordered item should become numbered paragraph');
}
if (!misaligned.includes('• Please review')) {
  throw new Error('unordered item should become bulleted paragraph');
}
if ((misaligned.match(/•/g) ?? []).length !== 1) {
  throw new Error(`expected one bullet, got: ${misaligned}`);
}
if (!misaligned.includes('Approve') || !misaligned.includes('Refer Back')) {
  throw new Error('action lines should remain');
}
if (!misaligned.includes('#c4c9d4')) {
  throw new Error('dark-theme body text color expected');
}

const wrapped = wrapEmailHtml(misaligned);
if (!wrapped.includes('text-align:left')) {
  throw new Error('body container should force left alignment');
}
if (wrapped.includes('background-color:#0f172a')) {
  throw new Error('legacy dark header bar should not appear');
}
if (
  wrapped.includes('text-transform:uppercase') &&
  wrapped.includes('letter-spacing:0.04em')
) {
  throw new Error('CLM badge pill should not appear');
}

const htmlWithUrl = wrapEmailHtml(
  '<div><p>Please review the contract at your earliest convenience.</p></div><div>https://clm.example.com/contracts/abc?tabType=myApprovals</div><div><p>Your timely response is appreciated.</p></div>',
);
if (!htmlWithUrl.includes('Review contract')) {
  throw new Error('HTML bodies with bare URLs should get a CTA button');
}
if (!htmlWithUrl.includes('href="https://clm.example.com/contracts/abc?tabType=myApprovals"')) {
  throw new Error('CTA href should preserve the contract URL');
}

const loginHtml = wrapEmailHtml(
  '<p>You can sign in using the link below:</p><p><strong>Sign In:</strong> <a href="http://localhost:4200/login">http://localhost:4200/login</a></p>',
);
if (!loginHtml.includes('Sign in')) {
  throw new Error('login URLs should get a Sign in CTA');
}
if (!loginHtml.includes('href="http://localhost:4200/login"')) {
  throw new Error('Sign in CTA should keep the login href');
}
if (loginHtml.includes('Review contract')) {
  throw new Error('login URLs must not use the Review contract label');
}

const loginPlain = wrapEmailHtml('Welcome.\n\nhttp://localhost:4200/login');
if (!loginPlain.includes('Sign in')) {
  throw new Error('plain login URLs should get a Sign in CTA');
}

const registration = wrapEmailHtml(
  'You have been invited to complete onboarding.',
  {
    title: 'Tenant invitation',
    actionUrl: 'https://admin-clm-apsoutheast2.dev.sstcloud.app/tenants/acme/edit',
  },
);
if (!registration.includes('Complete registration')) {
  throw new Error('tenant edit URLs should get a Complete registration CTA');
}
if (/sign-in\?redirect=/i.test(registration)) {
  throw new Error('admin invite CTA must not be a login-redirect');
}

const localRegistration = wrapEmailHtml(
  'Sign in with email and temporary password tenant123.',
  {
    title: 'Tenant invitation',
    actionUrl: 'http://localhost:4201/tenants/dfdf/edit',
  },
);
if (!localRegistration.includes('Complete registration')) {
  throw new Error('local tenant edit URLs should get a Complete registration CTA');
}
if (!localRegistration.includes('http://localhost:4201/tenants/dfdf/edit')) {
  throw new Error('local invite CTA href should be the edit page');
}

const duplicateInviteUrl =
  'https://admin-clm-apsoutheast2.dev.sstcloud.app/tenants/acme/edit';
const duplicateRegistration = wrapEmailHtml(
  `Open your registration form:\n${duplicateInviteUrl}`,
  {
    title: 'Tenant invitation',
    actionUrl: duplicateInviteUrl,
    actionLabel: 'Complete registration',
  },
);
const ctaCount = (
  duplicateRegistration.match(/Complete registration/g) ?? []
).length;
if (ctaCount !== 1) {
  throw new Error(
    `invite mail must have one Complete registration CTA, got ${ctaCount}`,
  );
}

const labeled = wrapEmailHtml(
  'Open the request.\n\nhttps://clm.example.com/requests/1',
  { title: 'Approved', actionLabel: 'View Request' },
);
if (!labeled.includes('View Request') || labeled.includes('Review contract')) {
  throw new Error('explicit actionLabel should replace Review contract');
}

const hidden = wrapEmailHtml(
  'The window is closed.\n\nhttps://clm.example.com/rfp/1',
  { title: 'Closed', hideActionButton: true },
);
if (hidden.includes('Review contract') || hidden.includes('emailCta') ) {
  throw new Error('hideActionButton should not add a CTA');
}
if (hidden.includes('border-radius:6px;background-color:#6366f1')) {
  throw new Error('hideActionButton should not render a button');
}

const beforeSignoff = wrapEmailHtml(
  '<div><span>Please review the contract.</span></div><div><span>Regards,</span></div><div><span>CLM</span></div>',
  {
    actionUrl: 'https://clm.example.com/requests/1',
    actionLabel: 'View Request',
    ctaBeforeSignoff: true,
  },
);
const regardsAt = beforeSignoff.indexOf('Regards');
const buttonAt = beforeSignoff.indexOf('View Request');
if (buttonAt < 0 || regardsAt < 0 || buttonAt > regardsAt) {
  throw new Error('shell button should sit above Regards');
}
const afterSignoff = beforeSignoff.slice(regardsAt);
if (afterSignoff.includes('View Request')) {
  throw new Error('shell button should not also appear under Regards');
}

const inBodyOnly = wrapEmailHtml(
  '<p><a href="https://clm.example.com/login">Sign in</a></p><p>Regards,</p>',
  {
    actionUrl: 'https://clm.example.com/requests/1',
    actionLabel: 'Sign In',
    skipShellCta: true,
  },
);
if (inBodyOnly.includes('clm.example.com/requests/1')) {
  throw new Error('skipShellCta should not add the shell link');
}
if (!inBodyOnly.includes('clm.example.com/login')) {
  throw new Error('in-body link should stay the button');
}

console.log('wrap-email-html.check: ok');
