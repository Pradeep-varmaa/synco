import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { query } from '@/lib/db';
import { getCurrentUser } from '@/lib/current-user';
import { updateDummyUserPassword, DUMMY_USERS } from '@/lib/dummy-data';

export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 });
  }

  try {
    const { currentPassword, newPassword } = await req.json();

    if (!currentPassword) {
      return NextResponse.json({ error: 'Current password is required.' }, { status: 400 });
    }

    if (!newPassword || newPassword.length < 6) {
      return NextResponse.json(
        { error: 'New password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    // 1. Verify current password
    let isCurrentValid = false;

    try {
      const userRes = await query('SELECT password FROM users WHERE id::text = $1 OR LOWER(email) = LOWER($2) LIMIT 1', [
        currentUser.id,
        currentUser.email,
      ]);

      if (userRes && userRes.rows.length > 0 && userRes.rows[0].password) {
        isCurrentValid = await bcrypt.compare(currentPassword, userRes.rows[0].password);
      }
    } catch (e) {
      console.warn('Could not query DB for password verification:', e);
    }

    if (!isCurrentValid) {
      // Check runtime store if user was created dynamically during session
      const runtimeUser = DUMMY_USERS.find(
        (u) => u.id === currentUser.id || u.email.toLowerCase() === currentUser.email.toLowerCase()
      );
      if (runtimeUser) {
        isCurrentValid = await bcrypt.compare(currentPassword, runtimeUser.passwordHash);
      }
    }

    if (!isCurrentValid) {
      return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });
    }

    // 2. Hash new password with Bcrypt (10 salt rounds)
    const newHash = await bcrypt.hash(newPassword, 10);

    // 3. Update database: set new password and mark first_login = FALSE
    try {
      await query(
        `UPDATE users
         SET password = $1,
             first_login = FALSE,
             updated_at = CURRENT_TIMESTAMP
         WHERE id::text = $2`,
        [newHash, currentUser.id]
      );
    } catch (e) {
      console.warn('Could not update users table in DB:', e);
    }

    // 4. Update in-memory fallback store
    updateDummyUserPassword(currentUser.id, newHash);
    updateDummyUserPassword(currentUser.email, newHash);

    return NextResponse.json({
      success: true,
      message: 'Password updated successfully. First-time login security completed.',
    });
  } catch (err) {
    console.error('Password change error:', err);
    return NextResponse.json(
      { error: 'An unexpected error occurred while updating password.' },
      { status: 500 }
    );
  }
}
