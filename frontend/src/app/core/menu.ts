export interface MenuItem {
  title: string;
  path?: string;
  action?: 'logout';
  children?: MenuItem[];
}

// User / Customer side menu (Shopping only — ERP & Admin tools are under /admin)
export const MENU: MenuItem[] = [
  { title: 'Shop Now', path: '/shop' },
  { title: 'Wishlist', path: '/wishlist' },
  { title: 'My Orders', path: '/orders' },
  { title: 'Exit', action: 'logout' },
];

export function findTitle(path: string, items: MenuItem[] = MENU): string | undefined {
  for (const m of items) {
    if (m.path === path) return m.title;
    const t = m.children && findTitle(path, m.children);
    if (t) return t;
  }
  return undefined;
}
