import { handleApiRequest } from '../src/server/backend.js';

export default async function handler(req, res) {
  return handleApiRequest(req, res, null);
}
