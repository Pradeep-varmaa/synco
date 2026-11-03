'use client';

import React, { useState } from 'react';
import { useSession, signOut } from 'next-auth/react';
import {
  ShieldAlert,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  ArrowRight,
  LogOut,
} from 'lucide-react';
import styles from './first-login-modal.module.css';

interface FirstLoginModalProps {
  onSuccess?: () => void;
}

export default function FirstLoginModal({ onSuccess }: FirstLoginModalProps) {
  const { data: session, update } = useSession();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const isMinLength = newPassword.length >= 6;
  const isMatching = newPassword.length > 0 && newPassword === confirmPassword;
  const isFormValid = Boolean(currentPassword && isMinLength && isMatching);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || loading) return;

    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to update password');
      }

      setSuccess(true);
      // Update NextAuth session JWT to reflect firstLogin = false
      await update({ firstLogin: false });

      // Notify parent or unmount
      setTimeout(() => {
        if (onSuccess) {
          onSuccess();
        }
      }, 1200);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An unexpected error occurred. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className={styles.modalCard}>
        <div className={styles.header}>
          <div className={styles.iconWrapper}>
            <KeyRound size={32} />
          </div>
          <span className={styles.badge}>
            <ShieldAlert size={14} />
            Security Notice
          </span>
          <h2 id="modal-title" className={styles.title}>
            Change Your Password
          </h2>
          <p className={styles.subtitle}>
            Welcome to SYNCO! Since this is your first time signing in, please replace your default or
            temporary password with a secure personal password.
          </p>
          {session?.user?.email && (
            <div className={styles.userEmailBadge}>
              <span className={styles.userEmailDot} />
              <span>{session.user.email}</span>
            </div>
          )}
        </div>

        {error && (
          <div className={styles.errorBanner}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className={styles.successBanner}>
            <CheckCircle2 size={18} />
            <span>Password updated successfully! Unlocking your workspace...</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="currentPassword">
              <span>Current / Default Password</span>
              <span className={styles.labelHint}>e.g. Synco@123</span>
            </label>
            <div className={styles.inputWrapper}>
              <Lock size={18} className={styles.inputIcon} />
              <input
                id="currentPassword"
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                required
                className={styles.input}
                disabled={loading || success}
                autoFocus
              />
              <button
                type="button"
                className={styles.eyeButton}
                onClick={() => setShowCurrent(!showCurrent)}
                tabIndex={-1}
                aria-label={showCurrent ? 'Hide password' : 'Show password'}
              >
                {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="newPassword">
              <span>New Password</span>
              <span className={styles.labelHint}>Min 6 characters</span>
            </label>
            <div className={styles.inputWrapper}>
              <Lock size={18} className={styles.inputIcon} />
              <input
                id="newPassword"
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Create new password"
                required
                className={styles.input}
                disabled={loading || success}
              />
              <button
                type="button"
                className={styles.eyeButton}
                onClick={() => setShowNew(!showNew)}
                tabIndex={-1}
                aria-label={showNew ? 'Hide password' : 'Show password'}
              >
                {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="confirmPassword">
              <span>Confirm New Password</span>
            </label>
            <div className={styles.inputWrapper}>
              <Lock size={18} className={styles.inputIcon} />
              <input
                id="confirmPassword"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                required
                className={`${styles.input} ${
                  confirmPassword && !isMatching ? styles.inputError : ''
                }`}
                disabled={loading || success}
              />
              <button
                type="button"
                className={styles.eyeButton}
                onClick={() => setShowConfirm(!showConfirm)}
                tabIndex={-1}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className={styles.rulesList}>
            <div className={`${styles.ruleItem} ${isMinLength ? styles.ruleValid : styles.ruleInvalid}`}>
              <CheckCircle2 size={14} />
              <span>At least 6 characters long</span>
            </div>
            <div className={`${styles.ruleItem} ${isMatching ? styles.ruleValid : styles.ruleInvalid}`}>
              <CheckCircle2 size={14} />
              <span>Passwords match</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={!isFormValid || loading || success}
            className={styles.submitButton}
          >
            {loading ? (
              <span className={styles.spinner} />
            ) : success ? (
              <>
                <CheckCircle2 size={18} />
                <span>Saved</span>
              </>
            ) : (
              <>
                <span>Update Password & Continue</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <div className={styles.footerActions}>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: '/login' })}
            className={styles.signOutButton}
          >
            <LogOut size={14} />
            <span>Not your account? Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
