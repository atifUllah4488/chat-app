// Authentication service interface for future Firebase/backend integration
// This is a placeholder that will be replaced with actual auth implementation

export interface AuthService {
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  getCurrentUser: () => Promise<any>;
  onAuthStateChange: (callback: (user: any) => void) => () => void;
}

class MockAuthService implements AuthService {
  async login(email: string, password: string): Promise<void> {
    // Mock implementation - replace with Firebase auth
    console.log('Mock login:', email);
  }

  async logout(): Promise<void> {
    // Mock implementation - replace with Firebase auth
    console.log('Mock logout');
  }

  async getCurrentUser(): Promise<any> {
    // Mock implementation - replace with Firebase auth
    return null;
  }

  onAuthStateChange(callback: (user: any) => void): () => void {
    // Mock implementation - replace with Firebase auth listener
    return () => {};
  }
}

export const authService = new MockAuthService();
