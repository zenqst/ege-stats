declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(config: {
            client_id: string;
            scope: string;
            callback?: (response: { access_token?: string; error?: string }) => void;
            error_callback?: (error: { error?: string; type?: string; message?: string }) => void;
          }): {
            requestAccessToken(options?: { prompt?: string }): void;
          };
          revoke(token: string, done?: () => void): void;
        };
      };
    };
  }
}

export {};
