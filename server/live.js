// The answers as they are on Vercel. The two variables of the database come with it, REVIEW_KEY is set by hand.
// Previews and production share one database and keep their pieces apart by the prefix.

import { answers } from './answers.js';
import { redis } from './redis.js';

const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token, REVIEW_KEY: reviewKey, VERCEL_ENV: prefix = 'development' } = process.env;

export const { pieces, review } = answers({ run: url && token ? redis(url, token) : null, prefix, secret: token, reviewKey });
