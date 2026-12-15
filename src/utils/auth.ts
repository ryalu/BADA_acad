const STORAGE_TOKEN_KEY = "bada_auth_token";

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(STORAGE_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(STORAGE_TOKEN_KEY);
    }
  } catch {
    // ignore storage access errors
  }
}

export function clearAuthToken(): void {
  setAuthToken(null);
}

function isSameOriginApiRequest(urlStr: string): boolean {
  if (!urlStr) return false;
  if (urlStr.startsWith("/api/")) return true;
  try {
    const parsed = new URL(urlStr, window.location.origin);
    return parsed.origin === window.location.origin && parsed.pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

export function installAuthFetchInterceptor(): void {
  if (typeof window === "undefined") return;
  const win = window as unknown as Record<string, unknown>;
  if (win.__badaAuthFetchInstalled) return;
  win.__badaAuthFetchInstalled = true;

  const origFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (!isSameOriginApiRequest(urlStr)) {
      return origFetch(input, init);
    }

    const token = getAuthToken();
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    if (init?.headers) {
      new Headers(init.headers).forEach((val, key) => {
        headers.set(key, val);
      });
    }
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const nextInit: RequestInit = {
      ...init,
      headers,
      credentials: init?.credentials || "same-origin"
    };
    return origFetch(input, nextInit);
  };
}
