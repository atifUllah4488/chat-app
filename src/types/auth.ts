export type UserRole = 'superadmin' | 'admin' | 'hr' | 'employee';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  tenantId?: string;
  orgName?: string;
  allowedPages?: string[];
  customLogo?: string;
  avatarUrl?: string | null;
}

export interface UserProfileDoc {
  name: string;
  email: string;
  role: UserRole;
  tenantId?: string;
  orgName?: string;
  phone?: string;
  jobTitle?: string;
  allowedPages?: string[];
  bio?: string;
  avatarUrl?: string | null;
  profileUpdatedAt?: string;
  customLogo?: string;
  selectedPlan?: string;
  selectedDuration?: string;
}

export type LoginResult =
  | { ok: true; path: string }
  | { ok: false; message: string };
