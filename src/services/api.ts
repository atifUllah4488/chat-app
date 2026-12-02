// API service interface for future backend integration
// This is a placeholder that will be replaced with actual API calls

export interface ApiClient {
  get: <T>(url: string) => Promise<T>;
  post: <T>(url: string, data: any) => Promise<T>;
  put: <T>(url: string, data: any) => Promise<T>;
  delete: <T>(url: string) => Promise<T>;
}

class MockApiClient implements ApiClient {
  async get<T>(url: string): Promise<T> {
    // Mock implementation - replace with real API calls
    throw new Error('API not connected yet');
  }

  async post<T>(url: string, data: any): Promise<T> {
    // Mock implementation - replace with real API calls
    throw new Error('API not connected yet');
  }

  async put<T>(url: string, data: any): Promise<T> {
    // Mock implementation - replace with real API calls
    throw new Error('API not connected yet');
  }

  async delete<T>(url: string): Promise<T> {
    // Mock implementation - replace with real API calls
    throw new Error('API not connected yet');
  }
}

export const apiClient = new MockApiClient();
