import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { query } from '@/lib/db';

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  image?: string;
  createdAt?: string;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return null;
    }

    const email = session.user.email.toLowerCase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let id = (session.user as any).id as string | undefined;

    // Check database
    try {
      const dbRes = await query(
        `SELECT u.id, u.name, u.email, u.role, u.image, u.created_at, tm.department
         FROM users u
         LEFT JOIN team_members tm ON tm.user_id::text = u.id::text OR LOWER(tm.email) = LOWER(u.email)
         WHERE LOWER(u.email) = $1
         LIMIT 1`,
        [email]
      );
      if (dbRes && dbRes.rows.length > 0) {
        const row = dbRes.rows[0];
        return {
          id: String(row.id),
          name: row.name || session.user.name || email.split('@')[0],
          email: row.email,
          role: row.role || 'Member',
          department: row.department || 'General',
          image: row.image || session.user.image || '',
          createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at || new Date().toISOString(),
        };
      }
    } catch (e) {
      console.warn('Could not query users table for current user details:', e);
    }

    // Dynamic session fallback
    return {
      id: id || `usr-${email.replace(/[^a-z0-9]/g, '_')}`,
      name: session.user.name || email.split('@')[0],
      email,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      role: (session.user as any)?.role || 'Member',
      department: 'General',
      image: session.user.image || '',
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    console.error('Error getting current user:', err);
    return null;
  }
}
