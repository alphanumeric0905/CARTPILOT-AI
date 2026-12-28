import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [devVerificationToken, setDevVerificationToken] = useState(null);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setDevVerificationToken(null);
      setLoading(false);
      return null;
    }
    try {
      const data = await api.get('/api/auth/me');
      setUser(data.user);
      setDevVerificationToken(data.devVerificationToken || null);
      return data.user;
    } catch {
      setStoredToken('');
      setUser(null);
      setDevVerificationToken(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const data = await api.post('/api/auth/login', { email, password });
    setStoredToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await api.post('/api/auth/register', payload);
    setStoredToken(data.token);
    setUser(data.user);
    setDevVerificationToken(data.devVerificationToken || null);
    return data;
  };

  const logout = () => {
    setStoredToken('');
    setUser(null);
    setDevVerificationToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        devVerificationToken,
        setDevVerificationToken,
        setUser,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
