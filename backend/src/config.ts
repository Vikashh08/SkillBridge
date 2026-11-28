import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://skillbridge:skillbridge_dev_password@localhost:5432/skillbridge',
  aiServiceUrl: process.env.AI_SERVICE_URL ?? 'http://localhost:8000',
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  sessionSecret:
    process.env.SESSION_SECRET ?? 'skillbridge_dev_session_secret_please_change_in_prod_32chars',
  oidcMode: (process.env.OIDC_MODE ?? 'oidc') as 'oidc' | 'dev-oidc',
  oidcIssuerUrl: process.env.OIDC_ISSUER_URL ?? 'http://localhost:8080/realms/skillbridge',
  oidcPublicIssuerUrl:
    process.env.OIDC_PUBLIC_ISSUER_URL ??
    process.env.OIDC_ISSUER_URL ??
    'http://localhost:8080/realms/skillbridge',
  oidcClientId: process.env.OIDC_CLIENT_ID ?? 'skillbridge-web',
  oidcClientSecret: process.env.OIDC_CLIENT_SECRET ?? 'skillbridge-client-secret',
  oidcRedirectUri: process.env.OIDC_REDIRECT_URI ?? 'http://localhost:4000/api/auth/callback',
  uploadDir: path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? './storage/uploads'),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB ?? 10) * 1024 * 1024,
};
