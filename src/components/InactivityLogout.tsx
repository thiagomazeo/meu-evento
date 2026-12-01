'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';

// Altere aqui o tempo de inatividade em minutos (ex: 15, 30, 60)
const INACTIVITY_LIMIT_MINUTES = 0.5;
const INACTIVITY_LIMIT_MS = INACTIVITY_LIMIT_MINUTES * 60 * 1000;
const STORAGE_KEY = 'meu_evento_last_activity';

export default function InactivityLogout() {
  const pathname = usePathname();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLoggingOutRef = useRef(false);

  useEffect(() => {
    // Não monitora se já estiver na tela de login
    if (pathname === '/login') return;

    const handleLogout = async () => {
      if (isLoggingOutRef.current) return;

      const { data } = await supabase.auth.getSession();
      if (!data?.session) return;

      isLoggingOutRef.current = true;
      localStorage.removeItem(STORAGE_KEY);
      await supabase.auth.signOut();
      window.location.href = '/login';
    };

    const resetTimer = () => {
      const now = Date.now();
      localStorage.setItem(STORAGE_KEY, String(now));

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(handleLogout, INACTIVITY_LIMIT_MS);
    };

    const checkInactivity = () => {
      const lastActivity = Number(localStorage.getItem(STORAGE_KEY) || Date.now());
      if (Date.now() - lastActivity >= INACTIVITY_LIMIT_MS) {
        handleLogout();
      } else {
        resetTimer();
      }
    };

    // Eventos que indicam que o usuário está usando o sistema
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((event) => window.addEventListener(event, resetTimer, { passive: true }));

    // Verifica novamente se o usuário destravou o celular ou voltou para a aba
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Inicia o monitoramento
    checkInactivity();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      events.forEach((event) => window.removeEventListener(event, resetTimer));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [pathname]);

  return null;
}