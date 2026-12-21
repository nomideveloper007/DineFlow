import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SuperAdminGuard } from "@/components/layouts/workspace-shell";

export const Route = createFileRoute("/super-admin")({
  component: SuperAdminLayout,
});

function SuperAdminLayout() {
  return (
    <SuperAdminGuard>
      <Outlet />
    </SuperAdminGuard>
  );
}
