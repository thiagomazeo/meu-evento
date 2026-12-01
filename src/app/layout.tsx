import type { Metadata } from 'next';
import './globals.css';
import InactivityLogout from '@/components/InactivityLogout';

export const metadata: Metadata = {
  title: 'MEU EVENTO — Gestão Profissional de Eventos',
  description: 'Gestão financeira, contratos, fornecedores e fechamento semanal de eventos.',
  icons: {
    icon: '/icon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased bg-slate-50 text-slate-900">
        <InactivityLogout />
        {children}
      </body>
    </html>
  );
}