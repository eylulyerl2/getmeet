// Base address of the GetMeet API.
// Can be changed with VITE_API_URL in client/.env; defaults to the local server.
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

// Key under which the login token is kept in the browser.
const TOKEN_KEY = "getmeet_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

// Sends a request to the API and returns the JSON body.
// If the request fails, it throws an error carrying the server's message.
export async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) {
    headers.Authorization = "Bearer " + token;
  }

  let response;
  try {
    response = await fetch(API_URL + path, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    // fetch only throws when the server cannot be reached at all.
    throw new Error("Cannot reach the server. Please try again later.");
  }

  // Some responses may have no body, so fall back to an empty object.
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || "Something went wrong.");
    error.status = response.status;
    error.fields = data.errors || [];
    throw error;
  }

  return data;
}