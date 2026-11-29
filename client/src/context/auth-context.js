import { createContext, useContext } from "react";

// Shared "box" that holds the logged-in user and the auth functions.
export const AuthContext = createContext(null);

// Any component can call useAuth() to read the user or call login/logout.
export function useAuth() {
  return useContext(AuthContext);
}