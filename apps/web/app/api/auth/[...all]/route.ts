import { getAuth } from "@/lib/auth";

// Built per request through getAuth(): the instance is created on the first call, never during `next build`.
export const GET = (request: Request) => getAuth().handler(request);
export const POST = (request: Request) => getAuth().handler(request);
