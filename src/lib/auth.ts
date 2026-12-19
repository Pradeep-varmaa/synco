import { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { query } from '@/lib/db';

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET || 'synco_default_secret_key_123456789',
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            authorization: {
              params: {
                scope:
                  'openid email profile https://www.googleapis.com/auth/calendar.events',
                access_type: 'offline',
                prompt: 'consent',
              },
            },
          }),
        ]
      : []),
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email', placeholder: 'you@organization.com' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = credentials.email.trim().toLowerCase();
        const plainPassword = credentials.password;

        // Query database for user and authenticate strictly via Bcrypt
        try {
          // Ensure first_login column exists in users table
          try {
            await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS first_login BOOLEAN DEFAULT TRUE');
          } catch {
            // Ignore alter table error if not supported/offline
          }

          const userRes = await query(
            'SELECT id, name, email, password, image, role, first_login FROM users WHERE LOWER(email) = $1 LIMIT 1',
            [email]
          );

          if (userRes && userRes.rows.length > 0) {
            const dbUser = userRes.rows[0];

            if (dbUser.password) {
              const isMatch = await bcrypt.compare(plainPassword, dbUser.password);
              if (isMatch) {
                return {
                  id: String(dbUser.id),
                  name: dbUser.name || 'User',
                  email: dbUser.email,
                  image: dbUser.image || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
                  role: dbUser.role || 'Member',
                  firstLogin: dbUser.first_login !== false,
                };
              }
            }
          }
        } catch (dbErr) {
          console.error('Database query during authorize failed:', dbErr);
        }

        return null;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        token.role = (user as any).role || 'Member';
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        token.firstLogin = (user as any).firstLogin ?? true;
      }
      if (trigger === 'update' && session) {
        if (session.firstLogin !== undefined) {
          token.firstLogin = session.firstLogin;
        } else if (session.user?.firstLogin !== undefined) {
          token.firstLogin = session.user.firstLogin;
        }
      }
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;

        // Persist token in Neon accounts table if available
        if (user && account.provider === 'google') {
          try {
            await query(
              `INSERT INTO accounts (user_id, type, provider, provider_account_id, refresh_token, access_token, expires_at, scope)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [
                user.id,
                account.type,
                account.provider,
                account.providerAccountId,
                account.refresh_token,
                account.access_token,
                account.expires_at,
                account.scope,
              ]
            );
          } catch (e) {
            console.warn('Could not persist oauth tokens to db accounts table', e);
          }
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (session.user as any).id = token.id;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (session.user as any).role = token.role;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (session.user as any).firstLogin = token.firstLogin ?? false;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (session as any).accessToken = token.accessToken;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  secret: process.env.NEXTAUTH_SECRET || 'synco_default_secret_key_123456789',
};
