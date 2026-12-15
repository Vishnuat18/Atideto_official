export interface ErpSoftwareSystem {
  id: string;
  badge: string;
  badgeVariant: 'solid' | 'muted';
  status: string;
  statusTone: 'emerald' | 'blue' | 'purple';
  title: string;
  description: string;
  specs: { label: string; value: string }[];
  actionLabel: string;
  isActiveInstance?: boolean;
}

export interface CollaboratorRecord {
  id: string;
  category: 'academic' | 'industry' | 'government';
  badge: string;
  badgeDark?: boolean;
  status: string;
  statusTone: 'emerald' | 'blue' | 'purple';
  name: string;
  subtitle: string;
  details: { label: string; value: string }[];
}

export const ERP_SOFTWARE_SYSTEMS: ErpSoftwareSystem[] = [
  {
    id: 'sys-website-erp',
    badge: 'Flagship Product',
    badgeVariant: 'solid',
    status: 'Live Production',
    statusTone: 'emerald',
    title: 'Website cum ERP System',
    description:
      'Comprehensive institutional & corporate ERP featuring real-time admissions, student registries, tuition and client billing ledger, QR-verifiable certificate issuance engine, and staff permissions.',
    specs: [
      { label: 'Client Deployments', value: 'Arrox Tech Company, MEC & MCE' },
      { label: 'Tech Stack', value: 'React, TypeScript, Tailwind, Node.js, MySQL' },
      { label: 'Contract Value', value: '₹15,000 (Advance & Milestone 1 Cleared)' },
    ],
    actionLabel: 'Active System Instance',
    isActiveInstance: true,
  },
  {
    id: 'sys-college-lms',
    badge: 'Academic Suite',
    badgeVariant: 'muted',
    status: 'Deployable',
    statusTone: 'blue',
    title: 'College LMS & Assessment Portal',
    description:
      'Autonomous higher education Learning Management System supporting batch attendance telemetry, automated assignment grading, syllabus milestones, and digital grade card publishing.',
    specs: [
      { label: 'Target Partners', value: 'Engineering & Autonomous Colleges' },
      { label: 'Capabilities', value: 'Attendance, Continuous Assessment, LMS' },
      { label: 'SLA', value: '99.9% Uptime with Cloud Hosting' },
    ],
    actionLabel: 'Export LMS Spec Sheet',
  },
  {
    id: 'sys-placement-sandbox',
    badge: 'Career & Training',
    badgeVariant: 'muted',
    status: 'Integrated',
    statusTone: 'purple',
    title: 'Placement Preparation & Code Sandbox',
    description:
      'Multi-language online compiler sandbox, DSA challenges, company-specific test archives, AI mock interview engine, and automated student portfolio builder.',
    specs: [
      { label: 'Supported Languages', value: 'Java, Python, C++, JavaScript' },
      { label: 'Question Bank', value: '500+ Curated Placement Challenges' },
      { label: 'Outcome', value: 'Direct Industry Job Matching' },
    ],
    actionLabel: 'Export Sandbox Spec Sheet',
  },
];

export const INITIAL_COLLABORATORS: CollaboratorRecord[] = [
  {
    id: 'col-mec',
    category: 'academic',
    badge: 'Academic MOU',
    badgeDark: true,
    status: 'MOU Signed',
    statusTone: 'emerald',
    name: 'Muthayammal Engineering College (Autonomous)',
    subtitle: 'Rasipuram, Namakkal District, Tamil Nadu',
    details: [
      { label: 'Department Focus', value: 'B.Tech Information Technology (Class of 2027)' },
      { label: 'Specialization', value: 'Full Stack Web Development & Java' },
    ],
  },
  {
    id: 'col-mce',
    category: 'academic',
    badge: 'Academic MOU',
    badgeDark: true,
    status: 'MOU Signed',
    statusTone: 'emerald',
    name: 'Mahendra College of Engineering',
    subtitle: 'Minnampalli, Salem, Tamil Nadu',
    details: [
      { label: 'Department Focus', value: 'B.E Computer Science & B.Tech IT (Class of 2027)' },
      { label: 'Specialization', value: 'Full Stack Development & Cloud' },
    ],
  },
  {
    id: 'col-anna',
    category: 'academic',
    badge: 'University Affiliation',
    status: 'State Affiliated',
    statusTone: 'blue',
    name: 'Anna University',
    subtitle: 'Guindy, Chennai, Tamil Nadu',
    details: [
      { label: 'Curriculum Alignment', value: 'Industry Internship & Credit Compliance' },
      { label: 'Track', value: 'Web Development & Cloud Certification' },
    ],
  },
  {
    id: 'col-zyrflow',
    category: 'industry',
    badge: 'Certification Partner',
    badgeDark: true,
    status: 'Official Issuer',
    statusTone: 'emerald',
    name: 'Zyrflow Technologies Pvt. Ltd.',
    subtitle: 'Sikarajapuram, Vellore – 632515',
    details: [
      { label: 'Role', value: 'Dual Certifying Entity on all Atideto Offer Letters & Completion Credentials' },
      { label: 'Portal', value: 'zyrflow.com • internships@zyrflow.com' },
    ],
  },
  {
    id: 'col-pivilis',
    category: 'industry',
    badge: 'R&D Partner',
    status: 'Technology Lab',
    statusTone: 'purple',
    name: 'Pivilis Tech Lab',
    subtitle: 'Advanced Enterprise Systems & Cloud Architectures',
    details: [
      { label: 'Domain', value: 'Generative AI, Cloud DevOps, Distributed Systems' },
      { label: 'Engagement', value: 'Mentorship & Guest Lecture Series' },
    ],
  },
  {
    id: 'col-arrox',
    category: 'industry',
    badge: 'Enterprise Client',
    status: 'Active Contract',
    statusTone: 'emerald',
    name: 'Arrox Tech Company',
    subtitle: 'praveenshakthi001@gmail.com',
    details: [
      { label: 'Project', value: 'Website cum ERP Development' },
      { label: 'Billing', value: 'Quotation ₹15,000 • Received ₹8,000' },
    ],
  },
  {
    id: 'col-startupindia',
    category: 'government',
    badge: 'Govt Recognition',
    badgeDark: true,
    status: 'DPIIT Recognized',
    statusTone: 'emerald',
    name: '#startupindia (DPIIT)',
    subtitle: 'Department for Promotion of Industry and Internal Trade',
    details: [
      { label: 'Ministry', value: 'Ministry of Commerce & Industry, Govt of India' },
      { label: 'Badge', value: 'Official Startup India certificate accreditation' },
    ],
  },
  {
    id: 'col-msme',
    category: 'government',
    badge: 'Govt Registration',
    badgeDark: true,
    status: 'Active UDYAM',
    statusTone: 'emerald',
    name: 'MSME Government of India',
    subtitle: 'Ministry of Micro, Small & Medium Enterprises',
    details: [
      { label: 'Registration No', value: 'UDYAM-TN-28-0242534' },
      { label: 'Status', value: 'Active Registered Enterprise' },
    ],
  },
];

export const INITIAL_STAFF_MEMBERS = [
  { id: 4, emp_id: 'EMP-01', name: 'Sam Absihek', role: 'Founder', email: 'sam@atideto.in', phone: '+91 94432 10001', department: 'Executive Leadership', status: 'Active', assigned_students: 13 },
  { id: 5, emp_id: 'EMP-02', name: 'Neevas Nagil A R', role: 'Co-Founder', email: 'neevas@atideto.in', phone: '+91 94432 10002', department: 'Executive Leadership', status: 'Active', assigned_students: 13 },
  { id: 6, emp_id: 'EMP-03', name: 'Vishnu', role: 'CEO', email: 'vishnu@atideto.in', phone: '+91 94432 10003', department: 'Executive Leadership', status: 'Active', assigned_students: 13 },
  { id: 7, emp_id: 'EMP-04', name: 'Kiran', role: 'COO', email: 'kiran@atideto.in', phone: '+91 94432 10004', department: 'Operations Department', status: 'Active', assigned_students: 10 },
  { id: 8, emp_id: 'EMP-05', name: 'Yogesh', role: 'Full Stack Developer', email: 'yogesh@atideto.in', phone: '+91 94432 10005', department: 'Software Engineering', status: 'Active', assigned_students: 13 },
  { id: 9, emp_id: 'EMP-06', name: 'Sanjay', role: 'Editor & Designer', email: 'sanjay@atideto.in', phone: '+91 94432 10006', department: 'Design & Media', status: 'Active', assigned_students: 8 },
  { id: 10, emp_id: 'EMP-07', name: 'Sachin', role: 'Client Manager', email: 'sachin@atideto.in', phone: '+91 94432 10007', department: 'Client Operations & CRM', status: 'Active', assigned_students: 12 },
];

export const INITIAL_PAYMENTS_LIST = [
  {
    id: 'RCPT-ARX-01',
    payer: 'Arrox Tech Company (praveenshakthi001@gmail.com)',
    type: 'Website cum ERP — Advance Payment',
    amount: '₹3,000',
    method: 'UPI / Direct Bank Transfer',
    status: 'Verified',
    date: '2026-10-10',
  },
  {
    id: 'RCPT-ARX-02',
    payer: 'Arrox Tech Company (praveenshakthi001@gmail.com)',
    type: 'Website cum ERP — Milestone 1 Payment',
    amount: '₹5,000',
    method: 'UPI / Direct Bank Transfer',
    status: 'Verified',
    date: '2026-10-20',
  },
  {
    id: 'RCPT-MEC-BATCH',
    payer: 'Institutional Student Cohort (MEC & MCE Class 2027)',
    type: '21-Candidate Cohort Tuition Invoiced',
    amount: '₹7,14,000',
    method: 'Institutional NEFT',
    status: 'Verified',
    date: '2026-10-25',
  },
];

export const INITIAL_EXPENSES_LIST = [
  {
    id: 'EXP-2026-001',
    title: 'AWS & GCP Server Infrastructure & Cloud Hosting',
    category: 'Cloud Hosting',
    amount: '₹4,200',
    numericAmount: 4200,
    vendor: 'Amazon Web Services / Google Cloud',
    date: '2026-10-05',
    paymentMethod: 'Corporate Credit Card',
    status: 'Paid',
  },
  {
    id: 'EXP-2026-002',
    title: 'Vercel Pro & Supabase Production Stack',
    category: 'Cloud Hosting',
    amount: '₹1,800',
    numericAmount: 1800,
    vendor: 'Vercel Inc. / Supabase',
    date: '2026-10-08',
    paymentMethod: 'Corporate Card',
    status: 'Paid',
  },
  {
    id: 'EXP-2026-003',
    title: 'Domain & SSL Certs (atideto.com, atideto.in)',
    category: 'Domains & Security',
    amount: '₹1,499',
    numericAmount: 1499,
    vendor: 'GoDaddy / Namecheap',
    date: '2026-09-15',
    paymentMethod: 'UPI NetBanking',
    status: 'Paid',
  },
  {
    id: 'EXP-2026-004',
    title: 'Google Workspace Enterprise Suite (Email & Storage)',
    category: 'Software Licenses',
    amount: '₹2,100',
    numericAmount: 2100,
    vendor: 'Google Cloud EMEA',
    date: '2026-10-12',
    paymentMethod: 'Auto-Debit',
    status: 'Paid',
  },
  {
    id: 'EXP-2026-005',
    title: 'Technical Mentor Stipends & Guest Honorariums',
    category: 'Honorariums & Stipends',
    amount: '₹25,000',
    numericAmount: 25000,
    vendor: 'Industry Mentors & Guest Lecturers',
    date: '2026-10-18',
    paymentMethod: 'Direct Bank IMPS',
    status: 'Paid',
  },
  {
    id: 'EXP-2026-006',
    title: 'Lab Networking, Hardware & Office Maintenance',
    category: 'Infrastructure & Lab',
    amount: '₹12,300',
    numericAmount: 12300,
    vendor: 'Local Facility Operations',
    date: '2026-10-22',
    paymentMethod: 'Direct Bank Transfer',
    status: 'Paid',
  },
];

export const INITIAL_COURSES_LIST = [
  { id: 'c-mern', title: 'Full Stack Web Development (MERN Stack)', instructor: 'Karthik Ramanathan (AI & Web Lead)', enrolled: 68, duration: '12 Weeks', modules: 16, category: 'Full Stack', tools: ['MongoDB', 'Express', 'React', 'Node.js'] },
  { id: 'c-java-fs', title: 'Full Stack Web Development (Java & Spring Boot)', instructor: 'Senior Java Architect', enrolled: 45, duration: '12 Weeks', modules: 18, category: 'Full Stack', tools: ['Java', 'Spring Boot', 'React', 'MySQL'] },
  { id: 'c-genai', title: 'Generative AI & LLM Systems Engineering', instructor: 'Karthik Ramanathan (AI Lead)', enrolled: 52, duration: '12 Weeks', modules: 16, category: 'AI & Data', tools: ['PyTorch', 'LangChain', 'LlamaIndex', 'Pinecone'] },
  { id: 'c-python', title: 'Python Programming & Backend Architecture', instructor: 'Lead Python Engineer', enrolled: 74, duration: '8 Weeks', modules: 12, category: 'Programming', tools: ['Python', 'Django', 'FastAPI', 'PostgreSQL'] },
  { id: 'c-nextjs', title: 'Next.js 15, React 19 & TypeScript Systems', instructor: 'Priya Sundaram (Staff Architect)', enrolled: 58, duration: '10 Weeks', modules: 14, category: 'Full Stack', tools: ['Next.js 15', 'React 19', 'TypeScript', 'Tailwind'] },
  { id: 'c-data-analytics', title: 'Data Analytics & Power BI Mastery', instructor: 'Lead Data Scientist', enrolled: 62, duration: '8 Weeks', modules: 12, category: 'AI & Data', tools: ['Python', 'SQL', 'Pandas', 'Power BI', 'Excel'] },
  { id: 'c-cloud-devops', title: 'Cloud-Native DevOps & Docker on GCP', instructor: 'Cloud Infrastructure Lead', enrolled: 38, duration: '8 Weeks', modules: 12, category: 'Cloud', tools: ['AWS', 'GCP', 'Docker', 'Kubernetes', 'CI/CD'] },
  { id: 'c-uiux', title: 'UI / UX Design & Figma Masterclass', instructor: 'Principal Product Designer', enrolled: 42, duration: '6 Weeks', modules: 10, category: 'Design', tools: ['Figma', 'Wireframing', 'Prototyping', 'Design Systems'] },
  { id: 'c-cyber', title: 'Cyber Security & Ethical Hacking', instructor: 'Certified Ethical Hacker (CEH)', enrolled: 31, duration: '8 Weeks', modules: 12, category: 'Security', tools: ['Kali Linux', 'Wireshark', 'Metasploit', 'Network Security'] },
  { id: 'c-mobile', title: 'Mobile App Development (Flutter & React Native)', instructor: 'Lead Mobile Architect', enrolled: 36, duration: '10 Weeks', modules: 14, category: 'Programming', tools: ['Flutter', 'Dart', 'React Native', 'Firebase'] },
  { id: 'c-core-java', title: 'Core Java & Object-Oriented Systems', instructor: 'Senior Java Mentor', enrolled: 80, duration: '6 Weeks', modules: 10, category: 'Programming', tools: ['Java 21', 'OOPs', 'Multithreading', 'Collections'] },
  { id: 'c-data-science', title: 'Data Science & Machine Learning Engineering', instructor: 'AI Research Lead', enrolled: 44, duration: '12 Weeks', modules: 16, category: 'AI & Data', tools: ['Python', 'Scikit-Learn', 'TensorFlow', 'NumPy'] },
];

export const INITIAL_INTERNSHIPS_LIST = [
  { id: 'fs-java', title: 'Full Stack Web Development (Java)', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Full Stack', mentor: 'Senior Java Architect', skills: ['Java', 'Spring Boot', 'React', 'MySQL'], description: 'Enterprise full stack applications with microservices and high scalability.', status: 'Active' },
  { id: 'fs-mern', title: 'Full Stack Development (MERN Stack)', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Full Stack', mentor: 'Karthik Ramanathan', skills: ['MongoDB', 'Express', 'React', 'Node.js'], description: 'Build end-to-end commercial web apps with real-time sockets and cloud databases.', status: 'Active' },
  { id: 'fs-mean', title: 'Full Stack Development (MEAN Stack)', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Full Stack', mentor: 'Staff Frontend Lead', skills: ['MongoDB', 'Express', 'Angular', 'Node.js'], description: 'Enterprise TypeScript and Angular architectural engineering.', status: 'Active' },
  { id: 'web-dev', title: 'Web Development Internship', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Programming', mentor: 'Priya Sundaram', skills: ['HTML5', 'CSS3', 'JavaScript', 'Responsive UI'], description: 'Modern responsive client portals and interactive UI engineering.', status: 'Active' },
  { id: 'python', title: 'Python Internship', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Programming', mentor: 'Lead Python Engineer', skills: ['Python', 'Django', 'Flask', 'Automation'], description: 'Automated backend pipelines, web scraping, and API services.', status: 'Active' },
  { id: 'core-java', title: 'Core Java', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Programming', mentor: 'Java Mentor Lead', skills: ['OOPs', 'Data Structures', 'Multithreading'], description: 'Object-oriented software systems and algorithms.', status: 'Active' },
  { id: 'data-science', title: 'Data Science Internship', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'AI & Data', mentor: 'AI Lead', skills: ['Python', 'Machine Learning', 'Pandas', 'SQL'], description: 'Statistical modeling, predictive algorithms, and automated analytics.', status: 'Active' },
  { id: 'data-analyst', title: 'Data Analyst Internship', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'AI & Data', mentor: 'BI Specialist', skills: ['Python', 'SQL', 'Power BI', 'Excel', 'Tableau'], description: 'Business intelligence dashboards, KPI telemetry, and executive reporting.', status: 'Active' },
  { id: 'digital-marketing', title: 'Digital Marketing Internship', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Marketing', mentor: 'Growth Lead', skills: ['SEO', 'Google Ads', 'Social Media', 'Analytics'], description: 'Search engine optimization, paid ad funnels, and conversion analysis.', status: 'Active' },
  { id: 'app-dev', title: 'App Development Internship', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Programming', mentor: 'Mobile Lead', skills: ['Flutter', 'React Native', 'Android', 'iOS'], description: 'Cross-platform mobile apps published to Google Play and Apple App Store.', status: 'Active' },
  { id: 'cyber-security', title: 'Cyber Security Internship', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Security', mentor: 'Security Consultant', skills: ['Ethical Hacking', 'Network Security', 'Linux'], description: 'Vulnerability assessment, penetration testing, and defensive engineering.', status: 'Active' },
  { id: 'cloud', title: 'Cloud & DevOps Internship', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Cloud', mentor: 'DevOps Lead', skills: ['AWS', 'GCP', 'Docker', 'Kubernetes'], description: 'Containerized microservices and automated CI/CD cloud pipelines.', status: 'Active' },
  { id: 'ui-ux', title: 'UI / UX Design Internship', duration: '30 Days', startDate: '2026-09-14', endDate: '2026-10-14', category: 'Design', mentor: 'Principal UX Designer', skills: ['Figma', 'Wireframing', 'Prototyping', 'Design Systems'], description: 'Human-centered user journeys, design systems, and clickable prototypes.', status: 'Active' },
];

export const INITIAL_TASKS = [
  { id: 'TSK-101', title: 'Review Code Submissions for Student Cohort', assignee: 'Karthik Ramanathan', priority: 'High', status: 'In Progress', due: 'Today' },
  { id: 'TSK-102', title: 'Deploy Student Attendance Sync Lambda to Cloud', assignee: 'Vishnu R.', priority: 'Medium', status: 'In Progress', due: 'Tomorrow' },
  { id: 'TSK-103', title: 'Audit Spring Boot Capstone Code Submissions', assignee: 'Priya Sundaram', priority: 'High', status: 'In Progress', due: '23 Oct' },
  { id: 'TSK-104', title: 'Dispatch Official Offer Letters for Class 2027', assignee: 'Atideto Labs Coordinator', priority: 'Low', status: 'Completed', due: '20 Oct' },
];

export function normalizeStaffRecords(records: any[]): any[] {
  const safe = Array.isArray(records) ? records : [];
  const dedupedMap = new Map<string, any>();

  for (const r of safe) {
    if (!r) continue;
    const rawEmpId = String(r.emp_id || '').trim().toUpperCase();
    const rawEmail = String(r.email || '').trim().toLowerCase();
    const rawName = String(r.name || '').trim().toLowerCase();
    const stableKey =
      rawEmpId ||
      (rawEmail ? `email:${rawEmail}` : '') ||
      (rawName ? `name:${rawName}` : '') ||
      `id:${String(r.id || '')}`;

    const existing = dedupedMap.get(stableKey);
    if (!existing) {
      dedupedMap.set(stableKey, r);
    } else {
      const merged = { ...existing };
      for (const [k, v] of Object.entries(r)) {
        if (v !== undefined && v !== null && v !== '') {
          merged[k] = v;
        }
      }
      dedupedMap.set(stableKey, merged);
    }
  }

  return Array.from(dedupedMap.values());
}
