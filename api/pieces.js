import { pieces } from '../server/live.js';

export function GET(request) { return pieces.GET(request); }
export function POST(request) { return pieces.POST(request); }
