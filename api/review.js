import { review } from '../server/live.js';

export function GET(request) { return review.GET(request); }
export function POST(request) { return review.POST(request); }
