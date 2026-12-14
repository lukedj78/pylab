import { AdminTableSkeleton } from "../_components/admin-skeleton";

/** The admin tables' skeleton (I1-loading), with this page's three columns. */
export default function AdminInvitesLoading() {
  return <AdminTableSkeleton columns={3} rows={4} search={false} />;
}
