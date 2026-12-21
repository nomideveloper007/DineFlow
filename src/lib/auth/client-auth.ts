import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { getViewerContextFn } from "@/modules/authentication/authentication.functions";

export const VIEWER_QUERY_KEY = ["dineflow", "viewer-session"] as const;

export function isSupabaseBrowserConfigured(): boolean {
  const url = import.meta.env["VITE_SUPABASE_URL"];
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  return Boolean(
    typeof url === "string" &&
    url.trim().length > 0 &&
    typeof key === "string" &&
    key.trim().length > 0,
  );
}

export function useViewerSession() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isSupabaseBrowserConfigured()) return;

    let unsubscribe: (() => void) | undefined;
    void import("@/integrations/supabase/client").then(({ supabase }) => {
      const { data } = supabase.auth.onAuthStateChange(() => {
        void queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
      });
      unsubscribe = () => data.subscription.unsubscribe();
    });

    return () => {
      unsubscribe?.();
    };
  }, [queryClient]);

  return useQuery({
    queryKey: VIEWER_QUERY_KEY,
    queryFn: () => getViewerContextFn(),
    staleTime: 15_000,
    retry: false,
  });
}

export async function signOutCurrentUser(): Promise<void> {
  if (!isSupabaseBrowserConfigured()) return;
  const { supabase } = await import("@/integrations/supabase/client");
  await supabase.auth.signOut();
}
