import { useEffect, useState } from "react";
import { AuthContext } from "./auth-context";
import { apiRequest, getToken, saveToken, clearToken } from "../api";

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // Only "loading" if there is a saved token we still need to check.
  const [loading, setLoading] = useState(() => Boolean(getToken()));

  // On page load: if a token is saved, ask the server who it belongs to.
  useEffect(() => {
    if (!getToken()) return;

    apiRequest("/api/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => clearToken()) // expired or invalid token
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const data = await apiRequest("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    saveToken(data.token);
    setUser(data.user);
    return data.user;
  }

  async function register(form) {
    const data = await apiRequest("/api/auth/register", {
      method: "POST",
      body: form,
    });
    saveToken(data.token);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    clearToken();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}