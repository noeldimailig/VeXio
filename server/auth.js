import { betterAuth, APIError } from 'better-auth';
import { fromNodeHeaders } from 'better-auth/node';

const DEV_SECRET = 'embedsim-development-secret-change-me-0123456789';

function parseOrigins() {
  const values = [
    process.env.APP_URL,
    process.env.BETTER_AUTH_URL,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:*',
    'http://127.0.0.1:*'
  ].filter(Boolean);
  return [...new Set(values.map((value) => value.replace(/\/$/, '')))];
}

export function createAuth(pool) {
  const secret = process.env.BETTER_AUTH_SECRET || DEV_SECRET;
  if (!process.env.BETTER_AUTH_SECRET) {
    console.warn('[auth] BETTER_AUTH_SECRET is not set. Using an insecure development secret.');
  }

  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:3000',
    secret,
    database: pool,
    trustedOrigins: parseOrigins(),
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      requireEmailVerification: false,
      minPasswordLength: 8
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24
    },
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: true,
          defaultValue: 'student',
          input: true
        },
        instructorCode: {
          type: 'string',
          required: false,
          input: true,
          returned: false
        }
      }
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const role = user.role === 'instructor' ? 'instructor' : 'student';
            const requiredCode = process.env.INSTRUCTOR_SIGNUP_CODE;
            if (role === 'instructor' && requiredCode && user.instructorCode !== requiredCode) {
              throw new APIError('BAD_REQUEST', {
                message: 'A valid instructor access code is required to create an instructor account.'
              });
            }
            return {
              data: {
                ...user,
                role,
                instructorCode: undefined
              }
            };
          }
        }
      }
    }
  });
}

export async function getSessionUser(auth, req) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers)
  });
  if (!session?.user) return null;
  return {
    session: session.session,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
      image: session.user.image
    }
  };
}
