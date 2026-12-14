import { AdminTableSkeleton } from "../_components/admin-skeleton";

/** I4-loading: the admin tables' shared skeleton (I1-loading). */
export default function AdminSpendLoading() {
  return <AdminTableSkeleton columns={4} rows={4} search={false} />;
}
