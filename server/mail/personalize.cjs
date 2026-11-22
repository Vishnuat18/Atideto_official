const VARIABLE_PATTERN = /\$\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}/g;

const SAMPLE_VARIABLES = Object.freeze({
  name: 'Kiran Patil',
  first_name: 'Kiran',
  last_name: 'Patil',
  email: 'kiran.patil@example.com',
  department: 'Computer Science',
  course: 'B.Tech CSE',
  role: 'Administrator',
  batch: '2026',
  recipient_type: 'Student'
});

function normalizeVariables(variables) {
  if (!variables || typeof variables !== 'object') return null;
  const map = Object.create(null);
  Object.entries(variables).forEach(([key, value]) => {
    map[String(key).toLowerCase()] = String(value == null ? '' : value)
      .replace(/[\r\n\u0000]+/g, ' ')
      .trim();
  });
  return map;
}

function applyVariables(value, variables) {
  const source = String(value == null ? '' : value);
  const map = normalizeVariables(variables);
  if (!map) return source;
  return source.replace(VARIABLE_PATTERN, (_match, key) => {
    const normalized = String(key).toLowerCase();
    return Object.prototype.hasOwnProperty.call(map, normalized) ? map[normalized] : '';
  });
}

function sampleVariables(overrides = {}) {
  return { ...SAMPLE_VARIABLES, ...overrides };
}

function recipientTypeLabel(value) {
  const type = String(value || '').toLowerCase();
  if (type.startsWith('student')) return 'Student';
  if (type.startsWith('admin')) return 'Administrator';
  if (type.startsWith('employee') || type === 'staff') return 'Employee';
  return 'Recipient';
}

function buildRecipientVariables(recipient) {
  const row = recipient && typeof recipient === 'object' ? recipient : {};
  const email = String(row.email || '').toLowerCase().trim();
  const emailName = email ? email.split('@')[0].replace(/[._-]+/g, ' ').trim() : '';
  const name = String(row.name || '').trim() || emailName || 'there';
  const parts = name.split(/\s+/).filter(Boolean);
  const roleOrCourse = String(row.role_or_course || row.roleOrCourse || '').trim();
  return {
    name,
    first_name: parts[0] || name,
    last_name: parts.slice(1).join(' '),
    email,
    department: String(row.department || '').trim(),
    course: String(row.course || roleOrCourse).trim(),
    role: String(row.role || roleOrCourse).trim(),
    batch: String(row.batch || '').trim(),
    recipient_type: recipientTypeLabel(row.recipient_type || row.recipientType)
  };
}

const BLOCK_TEXT_FIELDS = ['heading', 'body', 'alt', 'caption', 'text', 'title', 'fileName'];

function personalizeBlock(block, variables) {
  if (!block || typeof block !== 'object' || !variables) return block;
  let next = null;
  BLOCK_TEXT_FIELDS.forEach((field) => {
    if (typeof block[field] !== 'string' || !block[field].includes('${')) return;
    if (!next) next = { ...block };
    next[field] = applyVariables(block[field], variables);
  });
  return next || block;
}

module.exports = {
  VARIABLE_PATTERN,
  SAMPLE_VARIABLES,
  normalizeVariables,
  applyVariables,
  sampleVariables,
  recipientTypeLabel,
  buildRecipientVariables,
  personalizeBlock
};
