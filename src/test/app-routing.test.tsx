import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

describe("DineFlow Phase 1 App Routing", () => {
  const phase1Paths = [
    "/",
    "/login",
    "/forgot-password",
    "/accept-invitation",
    "/super-admin/dashboard",
    "/super-admin/restaurants",
    "/super-admin/restaurants/new",
    "/super-admin/restaurants/550e8400-e29b-41d4-a716-446655440000",
    "/super-admin/users",
    "/owner/dashboard",
    "/owner/branches",
    "/owner/staff",
    "/owner/settings",
  ];

  it.each(phase1Paths)(
    "matches Phase 1 route %s without falling back to root not-found",
    (path) => {
      const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
      const matches = router.matchRoutes(path);
      expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    },
  );
});
