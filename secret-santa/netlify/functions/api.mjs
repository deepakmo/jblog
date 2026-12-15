// Netlify Function: /api/* for online game rooms, backed by Netlify Database.
import { getDatabase } from '@netlify/database';
import { createApi } from '../../server/api.js';

let handle;

export default async (req) => {
  handle ??= createApi(getDatabase().pool);
  return handle(req);
};

export const config = { path: '/api/*' };
