'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import FirstLoginModal from '@/components/auth/first-login-modal';
import styles from './change-password.module.css';

export default function ChangePasswordPage() {
  const router = useRouter();

  return (
    <div className={styles.container}>
      <FirstLoginModal onSuccess={() => router.push('/')} />
    </div>
  );
}
