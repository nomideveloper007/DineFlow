import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, Loader2, Mail, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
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
import { ErrorAlert, SupabaseSetupBanner } from "@/components/shared/page-states";
import { isSupabaseBrowserConfigured } from "@/lib/auth/client-auth";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/modules/authentication/authentication.schema";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [{ title: "Reset Password — DineFlow" }],
  }),
  component: ForgotPasswordScreen,
});

function ForgotPasswordScreen() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const browserConfigured = isSupabaseBrowserConfigured();

  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    setErrorMsg(null);
    if (!browserConfigured) {
      setErrorMsg("Supabase environment variables are missing in .env.");
      return;
    }

    const { supabase } = await import("@/integrations/supabase/client");
    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/login`,
    });

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setSubmittedEmail(values.email);
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-foreground">DineFlow</span>
          </Link>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-foreground">
            Reset your password
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Enter your account email to receive a password recovery link.
          </p>
        </div>

        {!browserConfigured ? <SupabaseSetupBanner /> : null}

        <div className="rounded-2xl border border-border bg-card p-7 shadow-xs sm:p-8">
          {submittedEmail ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">Check your inbox</h2>
                <p className="text-sm text-muted-foreground">
                  If an account exists for <strong>{submittedEmail}</strong>, a password recovery
                  link has been sent.
                </p>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link to="/login">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Return to sign in
                </Link>
              </Button>
            </div>
          ) : (
            <>
              {errorMsg ? (
                <div className="mb-5">
                  <ErrorAlert title="Reset failed" message={errorMsg} />
                </div>
              ) : null}

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Account email</FormLabel>
                        <FormControl>
                          <Input
                            type="email"
                            autoComplete="email"
                            placeholder="you@restaurant.com"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={form.formState.isSubmitting || !browserConfigured}
                  >
                    {form.formState.isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Sending link...
                      </>
                    ) : (
                      <>
                        <Mail className="mr-2 h-4 w-4" />
                        Send recovery link
                      </>
                    )}
                  </Button>
                </form>
              </Form>

              <div className="mt-5 text-center">
                <Link
                  to="/login"
                  className="inline-flex items-center text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                  Back to sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
