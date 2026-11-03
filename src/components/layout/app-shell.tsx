'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Sidebar from '@/components/sidebar/sidebar';
import Topbar from '@/components/topbar/topbar';
import FirstLoginModal from '@/components/auth/first-login-modal';
import styles from './app-shell.module.css';

interface AppShellProps {
  children: React.ReactNode;
}

const titlesByPath: Record<string, string> = {
  '/': 'Calendar',
  '/calendar': 'Calendar',
  '/dashboard': 'Dashboard',
  '/tasks': 'Tasks & Delegation',
  '/notes': 'Notes',
  '/customers': 'Customer Communications',
  '/settings': 'Settings',
  '/profile': 'My Profile',
  '/change-password': 'Change Password',
};

export default function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status } = useSession();
  const [passwordChangeCompleted, setPasswordChangeCompleted] = useState(false);
  const currentTitle = titlesByPath[pathname] || 'SYNCO';
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const isFirstLogin = Boolean(session?.user?.firstLogin && !passwordChangeCompleted);

  // Client-side session check: if unauthenticated on a protected page, automatically push to /login
  useEffect(() => {
    const isAuthPage = pathname?.startsWith('/auth') || pathname?.startsWith('/login');
    if (!isAuthPage && status === 'unauthenticated') {
      router.push(`/login?callbackUrl=${encodeURIComponent(pathname || '/')}`);
    }
  }, [status, pathname, router]);

  // For authentication pages (e.g. /login, /auth/signin), do not show sidebar or topbar
  if (pathname?.startsWith('/auth') || pathname?.startsWith('/login')) {
    return <>{children}</>;
  }

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setMobileDrawerOpen((prev) => !prev);
    } else {
      setIsCollapsed((prev) => !prev);
    }
  };

  const handleCloseMobileDrawer = () => {
    setMobileDrawerOpen(false);
  };

  return (
    <div className={styles.shellContainer}>
      {isFirstLogin && (
        <FirstLoginModal onSuccess={() => setPasswordChangeCompleted(true)} />
      )}
      <Sidebar
        isOpen={mobileDrawerOpen}
        onClose={handleCloseMobileDrawer}
        isCollapsed={isCollapsed}
      />
      <div className={styles.mainSection}>
        <Topbar
          title={currentTitle}
          onToggleSidebar={handleToggleSidebar}
        />
        <main className={styles.contentWrapper}>{children}</main>
      </div>
    </div>
  );
}
