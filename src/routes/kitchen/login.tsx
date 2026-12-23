import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChefHat, Loader2, Lock } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ErrorAlert, SupabaseSetupBanner } from "@/components/shared/page-states";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import {
  isSupabaseBrowserConfigured,
  signOutCurrentUser,
  VIEWER_QUERY_KEY,
} from "@/lib/auth/client-auth";
import {
  loginSchema,
  type LoginInput,
} from "@/modules/authentication/authentication.schema";
import { resolveKitchenPortalContextFn } from "@/modules/staff/staff.functions";

export const Route = createFileRoute("/kitchen/login")({
  head: () => ({
    meta: [{ title: "Kitchen Portal Sign In — DineFlow" }],
  }),
  component: KitchenLoginScreen,
});

function KitchenLoginScreen() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [authError, setAuthError] = useState<string | null>(null);
  const browserConfigured = isSupabaseBrowserConfigured();

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values: LoginInput) => {
    setAuthError(null);
    if (!browserConfigured) {
      setAuthError("Supabase environment variables are missing in .env.");
      return;
    }

    const { supabase } = await import("@/integrations/supabase/client");
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      setAuthError(
        error.message === "Invalid login credentials"
          ? "Invalid email or password. Verify your kitchen credentials and try again."
          : error.message,
      );
      return;
    }

    const contextRes = await resolveKitchenPortalContextFn();
    await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });

    if (!contextRes.ok) {
      await signOutCurrentUser();
      setAuthError(contextRes.error.message);
      return;
    }

    toast.success(`Signed in to ${contextRes.data.restaurantName} Kitchen.`);
    await navigate({ to: "/kitchen/dashboard" });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
            <ChefHat className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            Kitchen Display Portal
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in with your authorized kitchen staff credentials.
          </p>
        </div>

        {!browserConfigured ? <SupabaseSetupBanner /> : null}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {authError ? (
            <div className="mb-4">
              <ErrorAlert message={authError} />
            </div>
          ) : null}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Kitchen Staff Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="email"
                        placeholder="kitchen@restaurant.com"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <PasswordInput
                        autoComplete="current-password"
                        placeholder="Enter password"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button
                type="submit"
                className="w-full bg-blue-600 text-white hover:bg-blue-700"
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Verifying Kitchen Access...
                  </>
                ) : (
                  <>
                    <Lock className="mr-2 h-4 w-4" />
                    Enter Kitchen Dashboard
                  </>
                )}
              </Button>
            </form>
          </Form>
        </div>

        <p className="text-center text-xs text-slate-500">
          Restaurant owner or floor staff?{" "}
          <Link to="/login" className="font-semibold text-blue-600 hover:underline">
            Sign in at the main portal
          </Link>
        </p>
      </div>
    </div>
  );
}
