import React, { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  type UserCredential,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from '../lib/firebase';
// import { requestNotificationPermissions, getExpoPushToken, registerDeviceToken, removeDeviceToken } from '../services/pushNotifications';
import type { AuthUser, UserRole, UserProfileDoc, LoginResult } from '../types/auth';

type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  usesFirebase: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  logout: () => void;
  updateUser: (patch: Partial<Pick<AuthUser, 'name' | 'email' | 'customLogo' | 'avatarUrl'>>) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isUserRole(value: unknown): value is UserRole {
  return (
    value === 'superadmin' ||
    value === 'admin' ||
    value === 'hr' ||
    value === 'employee'
  );
}

async function resolveAuthEmailAlias(email: string): Promise<string | null> {
  // Client-side email alias resolution by querying Firestore
  // This mimics the web app's behavior without calling the serverless function
  try {
    const db = getFirebaseDb();

    // Check userProfiles collection
    const profileSnap = await getDoc(doc(db, 'userProfiles', email));
    if (profileSnap.exists()) {
      const data = profileSnap.data() as UserProfileDoc;
      return data.email || null;
    }

    // Check organisationTenants collection for admin email
    const tenantsQuery = await getDocs(
      query(collection(db, 'organisationTenants'), where('adminEmail', '==', email))
    );
    
    if (!tenantsQuery.empty) {
      const tenant = tenantsQuery.docs[0].data();
      const adminAuthUid = typeof tenant.adminAuthUid === 'string' ? tenant.adminAuthUid : '';
      if (adminAuthUid) {
        const profileSnap = await getDoc(doc(db, 'userProfiles', adminAuthUid));
        if (profileSnap.exists()) {
          const data = profileSnap.data() as UserProfileDoc;
          return data.email || null;
        }
      }
    }

    return null;
  } catch (error) {
    console.error('[AuthContext] Failed to resolve email alias:', error);
    return null;
  }
}

async function signInWithEmailAliasFallback(
  email: string,
  password: string,
): Promise<UserCredential> {
  const auth = getFirebaseAuth();
  try {
    return await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    const alias = await resolveAuthEmailAlias(email);
    if (alias && alias !== email) {
      try {
        return await signInWithEmailAndPassword(auth, alias, password);
      } catch {
        // Keep the original error message for the email the user entered.
      }
    }
    throw error;
  }
}

async function createAuthUserForUpdatedLoginEmail(
  email: string,
  password: string,
): Promise<UserCredential | null> {
  try {
    return await createUserWithEmailAndPassword(getFirebaseAuth(), email, password);
  } catch {
    return null;
  }
}

async function isTenantActive(tenantId: string): Promise<{ active: boolean; error?: string }> {
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, 'organisationTenants', tenantId));
    if (!snap.exists()) return { active: false };

    const data = snap.data();

    // Check if tenant is inactive
    if (data.status === 'inactive') {
      return { active: false };
    }

    // Check if tenant has freelancers plan with 0 employees limit
    if (data.customPackage && data.customPackage.packageType === 'Freelancers' && data.customPackage.employees === 0) {
      return {
        active: false,
        error: 'You have a Freelancers plan which does not include employee accounts. If you need employee accounts, please contact support to upgrade your plan.',
      };
    }

    return { active: true };
  } catch {
    // If we can't check status, allow login (fail open for availability)
    return { active: true };
  }
}

async function fetchUserProfile(uid: string, email?: string): Promise<AuthUser | null> {
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, 'userProfiles', uid));
    if (!snap.exists()) return null;

    const data = snap.data() as UserProfileDoc;

    if (
      typeof data.name !== 'string' ||
      typeof data.email !== 'string' ||
      !isUserRole(data.role)
    ) {
      return null;
    }

    const tenantId = typeof data.tenantId === 'string' ? data.tenantId : undefined;

    // Check if the tenant/organization is active
    if (tenantId) {
      const tenantActive = await isTenantActive(tenantId);
      if (!tenantActive.active) {
        if (tenantActive.error) {
          throw new Error(tenantActive.error);
        }
        return null;
      }

      // Fetch tenant customLogo to ensure all users see the organization logo
      try {
        const tenantSnap = await getDoc(doc(db, 'organisationTenants', tenantId));
        if (tenantSnap.exists()) {
          const tenantData = tenantSnap.data();
          if (typeof tenantData.customLogo === 'string' && tenantData.customLogo) {
            // Use tenant's customLogo instead of user's individual logo
            data.customLogo = tenantData.customLogo;
          }
        }
      } catch {
        // If we can't fetch tenant logo, continue with user's logo
      }
    }

    return {
      id: uid,
      name: data.name,
      email: data.email,
      role: data.role,
      tenantId,
      orgName: typeof data.orgName === 'string' ? data.orgName : undefined,
      allowedPages: data.allowedPages,
      customLogo: typeof data.customLogo === 'string' ? data.customLogo : undefined,
      avatarUrl:
        typeof data.avatarUrl === 'string'
          ? data.avatarUrl
          : data.avatarUrl === null
            ? null
            : undefined,
    } as AuthUser;
  } catch (error) {
    console.error('[AuthContext] Failed to fetch user profile:', error);
    if (error instanceof Error) {
      throw error;
    }
    return null;
  }
}

function getHomePath(role: UserRole): string {
  switch (role) {
    case 'superadmin':
    case 'admin':
    case 'hr':
    case 'employee':
      return '/(tabs)';
    default:
      return '/(tabs)';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const usesFirebase = isFirebaseConfigured();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    if (!usesFirebase) {
      setUser(null);
      setAuthLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(getFirebaseAuth(), async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setAuthLoading(false);
        return;
      }

      try {
        const profile = await fetchUserProfile(fbUser.uid, fbUser.email || undefined);
        setUser(profile);
      } catch (error) {
        console.error('[AuthContext] Failed to resolve user profile:', error);
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    });

    // Timeout to prevent infinite loading state
    const timeout = setTimeout(() => {
      setAuthLoading(false);
    }, 10000); // 10 seconds timeout

    return () => {
      clearTimeout(timeout);
      unsubscribe();
    };
  }, [usesFirebase]);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      const trimmedEmail = normalizeEmail(email);

      if (!usesFirebase) {
        return {
          ok: false,
          message:
            'Firebase is not configured. Set EXPO_PUBLIC_FIREBASE_* environment variables and reload the app.',
        };
      }

      let createdFallbackAccount = false;

      try {
        let credential: UserCredential;
        try {
          credential = await signInWithEmailAliasFallback(trimmedEmail, password);
        } catch (signInError) {
          const created = await createAuthUserForUpdatedLoginEmail(trimmedEmail, password);
          if (!created) throw signInError;
          credential = created;
          createdFallbackAccount = true;
        }

        const profile = await fetchUserProfile(
          credential.user.uid,
          credential.user.email || undefined,
        );
        if (!profile) {
          if (createdFallbackAccount) {
            await deleteUser(credential.user).catch(() => undefined);
          }
          await signOut(getFirebaseAuth());
          return {
            ok: false,
            message:
              'Your account is not set up yet, or your organization has been deactivated. Contact your administrator.',
          };
        }
        setUser(profile);

        // Register push notification token after successful login
        // try {
        //   const hasPermission = await requestNotificationPermissions();
        //   if (hasPermission) {
        //     const token = await getExpoPushToken();
        //     if (token) {
        //       await registerDeviceToken(profile.id, token);
        //     }
        //   }
        // } catch (error) {
        //   console.error('[AuthContext] Failed to register push token:', error);
        //   // Don't fail login if push registration fails
        // }

        return { ok: true, path: getHomePath(profile.role) };
      } catch (error) {
        console.error('[auth] login failed', error);
        let message = 'Login failed. Please check your credentials and try again.';
        
        if (error instanceof Error) {
          // Firebase auth error codes
          if (error.message.includes('auth/invalid-email')) {
            message = 'Invalid email address.';
          } else if (error.message.includes('auth/user-not-found')) {
            message = 'Account not found. Please check your email.';
          } else if (error.message.includes('auth/wrong-password')) {
            message = 'Incorrect password.';
          } else if (error.message.includes('auth/too-many-requests')) {
            message = 'Too many failed attempts. Please try again later.';
          } else if (error.message.includes('Freelancers plan')) {
            message = error.message;
          }
        }
        
        return { ok: false, message };
      }
    },
    [usesFirebase],
  );

  const logout = useCallback(async () => {
    // Remove push notification token before logout
    // if (user) {
    //   try {
    //     const token = await getExpoPushToken();
    //     if (token) {
    //       await removeDeviceToken(user.id, token);
    //     }
    //   } catch (error) {
    //     console.error('[AuthContext] Failed to remove push token on logout:', error);
    //     // Don't fail logout if token removal fails
    //   }
    // }

    if (usesFirebase) {
      void signOut(getFirebaseAuth());
    }
    setUser(null);
  }, [usesFirebase, user]);

  const updateUser = useCallback(
    (patch: Partial<Pick<AuthUser, 'name' | 'email' | 'customLogo' | 'avatarUrl'>>) => {
      setUser((prev) => (prev ? { ...prev, ...patch } : null));
    },
    [],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        authLoading,
        usesFirebase,
        login,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
