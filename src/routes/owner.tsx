import { createFileRoute, Outlet } from "@tanstack/react-router";
import { OwnerGuard } from "@/components/layouts/workspace-shell";

export const Route = createFileRoute("/owner")({
  component: OwnerLayout,
});

function OwnerLayout() {
  return (
    <OwnerGuard>
      <Outlet />
    </OwnerGuard>
  );
}
