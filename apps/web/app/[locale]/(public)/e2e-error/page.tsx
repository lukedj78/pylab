import { notFound } from "next/navigation";
import { connection } from "next/server";

/** A page that throws, only where E2E_ERROR_ROUTE is set (the e2e server): it lets the tests reach the 500 page (X2). */
export default async function E2eError() {
  await connection();
  if (process.env.E2E_ERROR_ROUTE !== "1") notFound();
  throw new Error("e2e: a page that fails on purpose");
}
