import { redirect } from 'next/navigation';
import { AppShell } from '@/components/shell/app-shell';
import { apiFetch, getSession } from '@/lib/api';
import { UnauthorizedError } from '@ai-trading/contracts';
import type { SystemStatus } from '@ai-trading/contracts';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  try {
    const [session, status] = await Promise.all([
      getSession(),
      apiFetch<SystemStatus>('/system/status'),
    ]);
    return (
      <AppShell user={session.user} mode={status.mode}>
        {children}
      </AppShell>
    );
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect('/api/auth/session-expired');
    }
    redirect('/service-unavailable');
  }
}
