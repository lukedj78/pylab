import { AdminTableSkeleton } from "../_components/admin-skeleton";

/** I3-loading: the admin tables' shared skeleton (I1-loading). */
export default function AdminItemsLoading() {
  return <AdminTableSkeleton columns={5} />;
}
