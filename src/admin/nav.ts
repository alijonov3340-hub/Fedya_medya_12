import { createContext, useContext } from 'react';
import type { OrderFilter } from './data';

/** Admin panel ichidagi sahifalar */
export type AdminPage =
  | { name: 'home' }
  | { name: 'orders'; filter?: OrderFilter }
  | { name: 'order'; id: string }
  | { name: 'products' }
  | { name: 'product'; id?: string }
  | { name: 'categories' }
  | { name: 'reviews'; product?: string }
  | { name: 'banners' }
  | { name: 'banner'; id?: string }
  | { name: 'promos' }
  | { name: 'sales' }
  | { name: 'sale'; id?: string }
  | { name: 'settings' }
  | { name: 'payments' }
  | { name: 'admins' }
  | { name: 'bot' }
  | { name: 'channel' }
  | { name: 'excel'; file?: string };

export interface AdminNav {
  push(p: AdminPage): void;
  pop(): void;
  replace(p: AdminPage): void;
}

export const AdminNavCtx = createContext<AdminNav>({ push() {}, pop() {}, replace() {} });
export const useAdminNav = () => useContext(AdminNavCtx);
