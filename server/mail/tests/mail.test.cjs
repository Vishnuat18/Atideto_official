const test = require('node:test');
const assert = require('node:assert/strict');

const {
  signAuthToken,
  signTokenPayload,
  verifyTokenPayload,
  authenticateAdmin,
  authenticateWorker,
  isAdminIdentity
} = require('../../authTokens.cjs');
const { renderEmailHtml, renderEmailText } = require('../html.cjs');
const { applyVariables, buildRecipientVariables } = require('../personalize.cjs');
const repo = require('../repository.cjs');
const { isAdministratorUser, resolveRecipients, listRecipients } = require('../recipients.cjs');
const { signUnsubscribeToken, verifyUnsubscribeToken, buildUnsubscribeUrl } = require('../unsubscribe.cjs');
const sender = require('../sender.cjs');
const { buildOfferLetterEmail, decodePdfAttachment } = require('../offerLetter.cjs');
const { handleMailRoutes } = require('../router.cjs');

function mockPool(handler) {
  return {
    query: async (sql, params) => handler(sql, params),
    getConnection: async () => ({
      beginTransaction: async () => {},
      query: async () => [[], []],
      commit: async () => {},
      rollback: async () => {},
      release: () => {}
    })
  };
}

function requestWith(headers = {}) {
  return { headers };
}

test('signed auth tokens verify and keep the admin identity', () => {
  const token = signAuthToken({
    uid: 'usr-admin-01',
    name: 'Administrator',
    email: 'admin@atideto.in',
    role: 'admin'
  });
  const payload = verifyTokenPayload(token);
  assert.equal(payload.typ, 'auth');
  assert.equal(payload.email, 'admin@atideto.in');
  assert.equal(payload.role, 'admin');

  const auth = authenticateAdmin(requestWith({ authorization: `Bearer ${token}` }));
  assert.equal(auth.ok, true);
  assert.equal(auth.user.email, 'admin@atideto.in');
});

test('tampered, expired, missing, and non-admin tokens are rejected', () => {
  const token = signAuthToken({ email: 'admin@atideto.in', role: 'admin' });
  assert.equal(verifyTokenPayload(`${token}tampered`), null);
  assert.equal(verifyTokenPayload(signTokenPayload({ typ: 'auth' }, { ttlSeconds: -5 })), null);
  assert.equal(authenticateAdmin(requestWith({})).ok, false);

  const studentToken = signAuthToken({ email: 'student@example.com', role: 'student' });
  const auth = authenticateAdmin(requestWith({ authorization: `Bearer ${studentToken}` }));
  assert.equal(auth.ok, false);
  assert.equal(auth.status, 403);
});

test('worker secret and admin fallback authenticate the worker endpoint', () => {
  const previous = process.env.MAIL_WORKER_SECRET;
  process.env.MAIL_WORKER_SECRET = 'test-worker-secret';
  try {
    const workerAuth = authenticateWorker(requestWith({ 'x-mail-worker-secret': 'test-worker-secret' }));
    assert.equal(workerAuth.ok, true);
    assert.equal(workerAuth.mode, 'worker-secret');

    const adminToken = signAuthToken({ email: 'admin@atideto.in', role: 'admin' });
    const adminAuth = authenticateWorker(requestWith({ authorization: `Bearer ${adminToken}` }));
    assert.equal(adminAuth.ok, true);
    assert.equal(adminAuth.mode, 'admin');
  } finally {
    if (previous === undefined) delete process.env.MAIL_WORKER_SECRET;
    else process.env.MAIL_WORKER_SECRET = previous;
  }
});

test('admin identity allows admin role, company domain, and configured admin email', () => {
  assert.equal(isAdminIdentity('anyone@example.com', 'admin'), true);
  assert.equal(isAdminIdentity('person@atideto.in', 'student'), true);
  assert.equal(isAdminIdentity('student@example.com', 'student'), false);
});

test('HTML rendering escapes content and rejects unsafe links', () => {
  const html = renderEmailHtml({
    subject: '<script>alert(1)</script>',
    content: {
      blocks: [
        { type: 'text', heading: '<b>Hello</b>', body: 'Line 1\nLine 2 & more' },
        { type: 'button', text: '<Click>', url: 'javascript:alert(1)' },
        { type: 'button', text: 'Safe', url: 'https://www.atideto.in' },
        { type: 'image', url: 'data:image/png;base64,abc', alt: '<alt>' },
        {
          type: 'document',
          title: '<Brochure>',
          fileName: 'brochure.pdf',
          fileSize: 1572864,
          text: 'Download <now>',
          url: 'https://firebasestorage.googleapis.com/brochure.pdf'
        },
        { type: 'document', title: 'Unsafe document', text: 'Do not render', url: 'javascript:alert(2)' },
        { type: 'divider', color: '#123456' }
      ]
    },
    unsubscribeUrl: 'https://www.atideto.in/api/mail/unsubscribe?token=abc'
  });

  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;b&gt;Hello&lt;/b&gt;'));
  assert.ok(html.includes('Line 1<br />Line 2 &amp; more'));
  assert.ok(html.includes('href="https://www.atideto.in/"'));
  assert.ok(!html.includes('javascript:alert'));
  assert.ok(!html.includes('data:image/png'));
  assert.ok(html.includes('&lt;Brochure&gt;'));
  assert.ok(html.includes('Download &lt;now&gt;'));
  assert.ok(html.includes('brochure.pdf - 1.5 MB'));
  assert.ok(!html.includes('Unsafe document'));
  assert.ok(html.includes('Unsubscribe'));

  const text = renderEmailText({
    content: {
      blocks: [
        { type: 'text', heading: 'Hello', body: 'World' },
        { type: 'button', text: 'Open', url: 'https://www.atideto.in' },
        { type: 'document', title: 'Guide', fileName: 'guide.pdf', url: 'https://www.atideto.in/guide.pdf' }
      ]
    },
    unsubscribeUrl: 'https://www.atideto.in/unsubscribe'
  });
  assert.ok(text.includes('Hello'));
  assert.ok(text.includes('Open: https://www.atideto.in'));
  assert.ok(text.includes('[Document] Guide: https://www.atideto.in/guide.pdf'));
  assert.ok(text.includes('Unsubscribe:'));
});

test('recipient variables personalize content safely and ignore unknown tokens', () => {
  const variables = buildRecipientVariables({
    name: '<Asha> Rao',
    email: 'ASHA@example.com',
    department: 'Computer Science',
    role_or_course: 'B.Tech CSE',
    batch: '2026',
    recipient_type: 'students'
  });
  assert.equal(variables.first_name, '<Asha>');
  assert.equal(variables.last_name, 'Rao');
  assert.equal(variables.email, 'asha@example.com');
  assert.equal(variables.course, 'B.Tech CSE');
  assert.equal(variables.recipient_type, 'Student');

  const content = {
    blocks: [{
      type: 'text',
      heading: 'Hello ${first_name}',
      body: 'You are enrolled in ${course} (${batch}). Unknown: ${nope}.'
    }]
  };
  const html = renderEmailHtml({
    subject: 'Welcome ${name}',
    content,
    variables,
    unsubscribeUrl: ''
  });
  assert.ok(html.includes('Hello &lt;Asha&gt;'));
  assert.ok(html.includes('You are enrolled in B.Tech CSE (2026). Unknown: .'));
  assert.ok(html.includes('<title>Welcome &lt;Asha&gt; Rao</title>'));
  assert.ok(!html.includes('${first_name}'));

  const text = renderEmailText({ subject: 'Welcome ${name}', content, variables, unsubscribeUrl: '' });
  assert.ok(text.includes('Hello <Asha>'));
  assert.ok(text.includes('You are enrolled in B.Tech CSE (2026). Unknown: .'));

  const admin = buildRecipientVariables({
    name: 'Admin User',
    email: 'admin@atideto.in',
    department: 'Administration',
    role_or_course: 'Administrator',
    recipient_type: 'administrators'
  });
  assert.equal(admin.role, 'Administrator');
  assert.equal(admin.course, 'Administrator');
  assert.equal(admin.recipient_type, 'Administrator');
  assert.equal(applyVariables('Hi ${name}', admin), 'Hi Admin User');
  assert.equal(applyVariables('Hi ${name}', { name: 'Asha\r\nBcc: test@example.com' }), 'Hi Asha Bcc: test@example.com');
});

test('unsubscribe tokens are signed, verifiable, and reject tampering', () => {
  const token = signUnsubscribeToken('student@example.com', 42);
  const payload = verifyUnsubscribeToken(token);
  assert.equal(payload.email, 'student@example.com');
  assert.equal(Number(payload.campaignId), 42);
  assert.equal(verifyUnsubscribeToken(`${token}x`), null);
  assert.ok(buildUnsubscribeUrl('student@example.com', 42).includes('/api/mail/unsubscribe?token='));
});

test('queue status counts treat retryable failures as remaining work', async () => {
  const pool = mockPool(async () => [
    [
      { status: 'accepted', total: 1, retryable_failed: 0 },
      { status: 'failed', total: 2, retryable_failed: 1 }
    ],
    []
  ]);
  const result = await repo.getCampaignStatusCounts(pool, 7);
  assert.equal(result.counts.accepted, 1);
  assert.equal(result.counts.failed, 2);
  assert.equal(result.counts.retryableFailed, 1);
  assert.equal(result.total, 3);
  assert.equal(result.remaining, 1);
});

test('recipient resolution dedupes by email, applies filters, and honors suppression', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('FROM students')) {
      return [
        [
          {
            recipient_ref: 'STD-1',
            name: 'Alice',
            email: 'Alice@Example.com',
            department: 'CSE',
            role_or_course: 'Full Stack',
            batch: '2026',
            academic_year: '2026',
            status_label: 'Active'
          },
          {
            recipient_ref: 'STD-2',
            name: 'Bad Email',
            email: 'not-an-email',
            department: 'CSE',
            role_or_course: 'Full Stack',
            batch: '2026',
            academic_year: '2026',
            status_label: 'Active'
          }
        ],
        []
      ];
    }
    if (sql.includes('FROM users')) return [[], []];
    if (sql.includes('FROM staff')) {
      return [
        [
          {
            recipient_ref: 'EMP-1',
            name: 'Alice Employee',
            email: 'alice@example.com',
            department: 'Engineering',
            role_or_course: 'Developer',
            status_label: 'Active'
          },
          {
            recipient_ref: 'EMP-2',
            name: 'Bob',
            email: 'bob@example.com',
            department: 'Engineering',
            role_or_course: 'Developer',
            status_label: 'Active'
          }
        ],
        []
      ];
    }
    if (sql.includes('mail_suppressions')) return [[{ email: 'bob@example.com' }], []];
    return [[], []];
  });

  const result = await resolveRecipients(pool, {
    categories: ['students', 'employees'],
    filters: { studentDepartment: 'CSE' },
    selectionMode: 'all'
  });
  assert.equal(result.total, 1);
  assert.equal(result.recipients[0].email, 'alice@example.com');
  assert.ok(result.recipients[0].recipientTypes.includes('students'));
  assert.ok(result.recipients[0].recipientTypes.includes('employees'));
});

test('company-domain users with staff records are employees, not administrators', async () => {
  assert.equal(isAdministratorUser({ email: 'staff@atideto.in', user_role: 'employee', has_staff_account: 1 }, ''), false);
  assert.equal(isAdministratorUser({ email: 'staff-admin@atideto.in', user_role: 'admin', has_staff_account: 1 }, ''), false);
  assert.equal(isAdministratorUser({ email: 'admin@atideto.in', user_role: 'admin', has_staff_account: 0 }, ''), true);
  assert.equal(isAdministratorUser({ email: 'admin@atideto.in', user_role: 'user', has_staff_account: 1 }, 'admin@atideto.in'), true);
  assert.equal(isAdministratorUser({ email: 'founder@atideto.in', user_role: 'user', has_staff_account: 0 }, ''), true);

  const pool = mockPool(async (sql) => {
    if (sql.includes('FROM users')) {
      return [[
        {
          recipient_ref: 'USR-1',
          name: 'Atideto Employee',
          email: 'employee@atideto.in',
          user_role: 'employee',
          has_staff_account: 1,
          department: 'Engineering',
          role_or_course: 'Developer',
          status_label: 'Active'
        },
        {
          recipient_ref: 'USR-2',
          name: 'Atideto Admin',
          email: 'admin@atideto.in',
          user_role: 'admin',
          has_staff_account: 0,
          department: 'Administration',
          role_or_course: 'Administrator',
          status_label: 'Active'
        }
      ], []];
    }
    if (sql.includes('FROM staff')) {
      return [[
        {
          recipient_ref: 'EMP-1',
          name: 'Atideto Employee',
          email: 'employee@atideto.in',
          department: 'Engineering',
          role_or_course: 'Developer',
          status_label: 'Active'
        }
      ], []];
    }
    if (sql.includes('mail_suppressions')) return [[], []];
    return [[], []];
  });

  const result = await resolveRecipients(pool, {
    categories: ['administrators', 'employees'],
    filters: {},
    selectionMode: 'all'
  });
  assert.equal(result.total, 2);
  const employee = result.recipients.find((row) => row.email === 'employee@atideto.in');
  const admin = result.recipients.find((row) => row.email === 'admin@atideto.in');
  assert.deepEqual(employee.recipientTypes, ['employees']);
  assert.deepEqual(admin.recipientTypes, ['administrators']);
});

test('recipient listing applies exclusions, search, and pagination', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('FROM students')) {
      return [[
        { recipient_ref: 'STD-1', name: 'Alice', email: 'alice@example.com', department: 'CSE', role_or_course: 'Full Stack', batch: '2026', academic_year: '2026', status_label: 'Active' },
        { recipient_ref: 'STD-2', name: 'Bob', email: 'bob@example.com', department: 'CSE', role_or_course: 'Full Stack', batch: '2026', academic_year: '2026', status_label: 'Active' },
        { recipient_ref: 'STD-3', name: 'Alicia', email: 'alicia@example.com', department: 'CSE', role_or_course: 'Full Stack', batch: '2026', academic_year: '2026', status_label: 'Active' }
      ], []];
    }
    if (sql.includes('mail_suppressions')) return [[], []];
    return [[], []];
  });

  const result = await listRecipients(pool, {
    categories: ['students'],
    filters: {},
    selectionMode: 'all',
    excludedEmails: ['bob@example.com'],
    search: 'ali',
    page: 1,
    pageSize: 5
  });
  assert.equal(result.total, 2);
  assert.deepEqual(result.recipients.map((row) => row.email), ['alice@example.com', 'alicia@example.com']);
});

test('manual recipient selection returns only requested valid emails', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('FROM students')) {
      return [
        [
          {
            recipient_ref: 'STD-1',
            name: 'Alice',
            email: 'alice@example.com',
            department: 'CSE',
            role_or_course: 'Full Stack',
            batch: '2026',
            academic_year: '2026',
            status_label: 'Active'
          },
          {
            recipient_ref: 'STD-2',
            name: 'Bob',
            email: 'bob@example.com',
            department: 'CSE',
            role_or_course: 'Full Stack',
            batch: '2026',
            academic_year: '2026',
            status_label: 'Active'
          }
        ],
        []
      ];
    }
    if (sql.includes('mail_suppressions')) return [[], []];
    return [[], []];
  });

  const result = await resolveRecipients(pool, {
    categories: ['students'],
    filters: {},
    selectionMode: 'manual',
    includedEmails: ['alice@example.com', 'nobody@example.com']
  });
  assert.equal(result.total, 1);
  assert.equal(result.recipients[0].email, 'alice@example.com');
});

test('additional email addresses are always appended and deduplicated', async () => {
  const pool = mockPool(async (sql) => {
    if (sql.includes('FROM students')) {
      return [[
        {
          recipient_ref: 'STD-1',
          name: 'Alice',
          email: 'alice@example.com',
          department: 'CSE',
          role_or_course: 'Full Stack',
          batch: '2026',
          academic_year: '2026',
          status_label: 'Active'
        }
      ], []];
    }
    if (sql.includes('mail_suppressions')) return [[], []];
    return [[], []];
  });

  const result = await resolveRecipients(pool, {
    categories: ['students'],
    filters: {},
    selectionMode: 'manual',
    includedEmails: ['alice@example.com'],
    extraEmails: ['carol@example.com', 'ALICE@example.com', 'invalid']
  });

  assert.equal(result.total, 2);
  assert.deepEqual(result.recipients.map((row) => row.email), ['alice@example.com', 'carol@example.com']);
  assert.equal(result.byCategory.additional, 2);
});

test('Zoho Mail SMTP config resolves region, rejects placeholders, and supports ZOHO_ and SMTP_ vars', () => {
  const keys = [
    'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM',
    'ZOHO_SMTP_HOST', 'ZOHO_SMTP_PORT', 'ZOHO_SMTP_SECURE', 'ZOHO_MAIL_USER', 'ZOHO_MAIL_PASS', 'ZOHO_MAIL_FROM',
    'ZOHO_REGION', 'ZOHO_ACCOUNT_TYPE'
  ];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));

  try {
    keys.forEach((k) => delete process.env[k]);
    let cfg = sender.smtpConfig();
    assert.equal(cfg.host, 'smtp.zoho.in');
    assert.equal(cfg.primaryPort, 465);
    assert.equal(cfg.secure, true);
    assert.equal(cfg.configured, false);
    assert.equal(cfg.provider, 'zoho');

    process.env.SMTP_USER = 'your_zoho_email@atideto.in';
    process.env.SMTP_PASS = 'your_zoho_app_password';
    assert.equal(sender.isProviderConfigured(), false);

    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    process.env.ZOHO_REGION = 'com';
    process.env.ZOHO_ACCOUNT_TYPE = 'pro';
    process.env.ZOHO_MAIL_USER = 'hr@atideto.in';
    process.env.ZOHO_MAIL_PASS = 'app-pass-1234';
    cfg = sender.smtpConfig();
    assert.equal(cfg.host, 'smtppro.zoho.com');
    assert.equal(cfg.configured, true);
    assert.equal(cfg.from, '"Atideto Technologies" <hr@atideto.in>');
    assert.equal(sender.getProviderStatus().mode, 'zoho-smtp');
  } finally {
    keys.forEach((k) => {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    });
  }
});

test('offer letter email builder escapes HTML, formats dates, and decodes valid PDFs', () => {
  const rendered = buildOfferLetterEmail({
    studentName: '<Saravanan> M',
    email: 'student@example.com',
    collegeName: 'Mahendra College of Engineering',
    domain: 'Full Stack Development',
    duration: '30 Days',
    startDate: '2026-09-28',
    endDate: '2026-10-28',
    mode: 'Industrial Hybrid',
    offerLetterNo: 'ATD-OFL-2026-4143',
    issueDate: '2026-11-29',
    salutation: 'Mr.',
    subject: 'Offer for ${name} - ${offer_no}',
    message: 'Welcome ${first_name} to ${domain}!',
    pdfFilename: 'ATIDETO_Official_OfferLetter_Saravanan_ATD-OFL-2026-4143.pdf'
  });

  assert.equal(rendered.subject, 'Offer for <Saravanan> M - ATD-OFL-2026-4143');
  assert.ok(rendered.html.includes('&lt;Saravanan&gt; M'));
  assert.ok(rendered.html.includes('28 September 2026'));
  assert.ok(rendered.html.includes('ATD-OFL-2026-4143'));
  assert.ok(rendered.html.includes('src="cid:atideto-logo"'));
  assert.ok(rendered.html.includes('ATIDETO_Official_OfferLetter_Saravanan_ATD-OFL-2026-4143.pdf'));
  assert.ok(!rendered.html.includes('Verify Offer Letter'));
  assert.ok(!rendered.text.includes('Verify Offer Letter'));
  assert.ok(rendered.text.includes('Welcome <Saravanan> to Full Stack Development!'));

  const samplePdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF').toString('base64');
  const att = decodePdfAttachment(`data:application/pdf;base64,${samplePdf}`, 'Offer Letter <1>.pdf', 'Candidate');
  assert.equal(att.contentType, 'application/pdf');
  assert.equal(att.filename, 'Offer_Letter_1_.pdf');
  assert.equal(att.content.slice(0, 5).toString('ascii'), '%PDF-');

  assert.throws(
    () => decodePdfAttachment(Buffer.from('not-a-pdf').toString('base64'), 'bad.pdf', 'Candidate'),
    /Invalid PDF/
  );
});

test('stateless Zoho mail routes work without MySQL and enforce admin auth', async () => {
  const token = signAuthToken({ uid: 'usr-admin-01', email: 'admin@atideto.in', role: 'admin' });
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;

  try {
    let status = 0;
    let body = null;
    const sendJson = (_res, code, data) => {
      status = code;
      body = data;
    };
    const parseBody = async () => ({ email: 'student@example.com', studentName: 'Test Student', domain: 'Web Dev' });
    const failingPool = () => {
      throw new Error('MySQL should not be called for stateless endpoints');
    };

    const unauthHandled = await handleMailRoutes(
      { headers: {} },
      {},
      new URL('http://localhost/api/mail/provider-status'),
      'GET',
      { sendJson, parseBody, getPool: failingPool }
    );
    assert.equal(unauthHandled, true);
    assert.equal(status, 401);

    const statusHandled = await handleMailRoutes(
      { headers: { authorization: `Bearer ${token}` } },
      {},
      new URL('http://localhost/api/mail/provider-status'),
      'GET',
      { sendJson, parseBody, getPool: failingPool }
    );
    assert.equal(statusHandled, true);
    assert.equal(status, 200);
    assert.equal(body.provider.mode, 'zoho-smtp');

    const offerHandled = await handleMailRoutes(
      { headers: { authorization: `Bearer ${token}` } },
      {},
      new URL('http://localhost/api/mail/offer-letters/send'),
      'POST',
      { sendJson, parseBody, getPool: failingPool }
    );
    assert.equal(offerHandled, true);
    assert.equal(status, 503);
    assert.match(body.error, /Zoho Mail/);

    process.env.SMTP_USER = 'admin@atideto.in';
    process.env.SMTP_PASS = 'test-pass';
    const missingPdfHandled = await handleMailRoutes(
      { headers: { authorization: `Bearer ${token}` } },
      {},
      new URL('http://localhost/api/mail/offer-letters/send'),
      'POST',
      { sendJson, parseBody, getPool: failingPool }
    );
    assert.equal(missingPdfHandled, true);
    assert.equal(status, 400);
    assert.match(body.error, /PDF attachment is required/);
  } finally {
    if (prevUser === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = prevUser;
    if (prevPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = prevPass;
  }
});

