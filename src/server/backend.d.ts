import type { IncomingMessage, ServerResponse } from 'http';
import type { Pool } from 'pg';

export function getDbPool(): Pool;

export function handleApiRequest(
  req: IncomingMessage & { body?: any; url?: string; method?: string; headers?: any; socket?: any },
  res: ServerResponse & { json?: (data: any) => any; status?: (code: number) => any },
  firebaseVerifier?: ((idToken: string) => Promise<{ uid: string; email?: string; name?: string }>) | null
): Promise<any>;
