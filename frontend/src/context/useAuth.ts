import { createContext, useContext } from "react";

export interface User {
  id: string;
  username: string;
  email: string;
}

export interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (newToken: string, newUser: User) => void;
  logout: () => void;
  setUser: (user: User | null) => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("Error: useAuth must be used within an AuthProvider.");
  }
  return context;
};
