import type { NavItem } from '@/types';

export const NAV_ITEMS: NavItem[] = [
  { label: 'Home', href: '/' },
  { label: 'Services', href: '/services' },
  { label: 'Courses', href: '/courses' },
  { label: 'Upskill', href: '/upskill' },
  { label: 'About Us', href: '/about' },
  { label: 'Careers', href: '/careers' },
  { label: 'Connect', href: '/client-connect' },
  { label: 'Login / Register', href: '/login' },
];

export const CATEGORIZED_SERVICE_NAV = [
  { id: 'ai-automation', num: '01', shortTitle: 'AI & Automation' },
  { id: 'business-systems', num: '02', shortTitle: 'Business Systems' },
  { id: 'app-development', num: '03', shortTitle: 'App Development' },
  { id: 'digital-marketing', num: '04', shortTitle: 'Digital Marketing' },
  { id: 'website-development', num: '05', shortTitle: 'Website Development' },
  { id: 'custom-software-development', num: '06', shortTitle: 'Custom Software' },
  { id: 'ui-ux-design', num: '07', shortTitle: 'UI/UX & Product Design' },
] as const;
