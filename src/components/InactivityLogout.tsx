'use client';

import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';

// Altere aqui o tempo de inatividade em minutos (ex: 15, 30, 60)
const INACTIVITY_LIMIT_MINUTES = 30;
const INACTIVITY_LIMIT_MS = INACTIVITY_LIMIT_MINUTES * 60 * 1000;
const STORAGE_KEY = 'meu_evento_last_activity';

export default function InactivityLogout() {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLoggingOutRef = useRef(false);

  useEffect(() => {
    const isLoginPage = () => window.location.pathname === '/login';

    const handleLogout = async () => {
      if (isLoggingOutRef.current || isLoginPage()) return;

      const { data } = await supabase.auth.getSession();
      if (!data?.session) return;

      isLoggingOutRef.current = true;
      localStorage.removeItem(STORAGE_KEY);
      await supabase.auth.signOut();
      window.location.href = '/login';
    };

    const resetTimer = () => {
      if (isLoginPage()) return;

      const now = Date.now();
      localStorage.setItem(STORAGE_KEY, String(now));

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(handleLogout, INACTIVITY_LIMIT_MS);
    };

    const checkInactivity = () => {
      if (isLoginPage()) return;

      const lastActivity = Number(localStorage.getItem(STORAGE_KEY) || Date.now());
      if (Date.now() - lastActivity >= INACTIVITY_LIMIT_MS) {
        handleLogout();
      } else {
        resetTimer();
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((event) => window.addEventListener(event, resetTimer, { passive: true }));

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    checkInactivity();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      events.forEach((event) => window.removeEventListener(event, resetTimer));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return null;
}