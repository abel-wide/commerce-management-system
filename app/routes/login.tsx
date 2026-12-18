import * as React from "react";
import { Form, Link, redirect, useActionData, useNavigation } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, ArrowLeft, Lock, Mail, Store } from "lucide-react";
import type { Route } from "./+types/login";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { isStaffUser } from "~/lib/permissions";
import { loginSchema, type LoginInput } from "~/schemas/auth.schema";
import {
  authenticateCredentials,
  getOptionalUser,
} from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { toSafeErrorMessage } from "~/services/errors.server";
import { createUserSession } from "~/services/session.server";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getOptionalUser(request);
  if (user) {
    throw redirect(isStaffUser(user) ? "/admin" : "/");
  }
  const business = getBusinessProfile();
  const url = new URL(request.url);
  return {
    businessName: business.name,
    redirectTo: url.searchParams.get("redirectTo") ?? "",
  };
}

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const rawEmail = String(formData.get("email") ?? "");
  const rawPassword = String(formData.get("password") ?? "");
  const redirectToRaw = String(formData.get("redirectTo") ?? "");

  const parsed = loginSchema.safeParse({
    email: rawEmail,
    password: rawPassword,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid login credentials.",
    };
  }

  try {
    const user = await authenticateCredentials(
      parsed.data.email,
      parsed.data.password
    );
    const defaultDestination = isStaffUser(user) ? "/admin" : "/";
    const safeRedirectTo = redirectToRaw.startsWith("/")
      ? redirectToRaw
      : defaultDestination;
    return createUserSession(user.id, safeRedirectTo);
  } catch (error) {
    return {
      error: toSafeErrorMessage(error),
    };
  }
}

export default function LoginPage({ loaderData }: Route.ComponentProps) {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const formRef = React.useRef<HTMLFormElement | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link
            to="/"
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm"
          >
            <Store className="h-6 w-6" />
          </Link>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            {loaderData.businessName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in to shop online or manage operations
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign In</CardTitle>
            <CardDescription>
              Customers are directed to the storefront; staff &amp; admins enter
              the Admin Dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form
              ref={formRef}
              method="post"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit(() => {
                  formRef.current?.submit();
                })(event);
              }}
              className="space-y-4"
            >
              <input
                type="hidden"
                name="redirectTo"
                value={loaderData.redirectTo}
              />

              {actionData?.error ? (
                <div className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{actionData.error}</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="admin@commerce.local"
                    className="pl-9"
                    {...register("email")}
                  />
                </div>
                {errors.email ? (
                  <p className="text-xs text-destructive">
                    {errors.email.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    className="pl-9"
                    {...register("password")}
                  />
                </div>
                {errors.password ? (
                  <p className="text-xs text-destructive">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Signing in..." : "Sign In"}
              </Button>
            </Form>

            <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
              <Link to="/" className="inline-flex items-center gap-1 hover:text-foreground">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Storefront
              </Link>
              <Link to="/register" className="font-semibold text-primary hover:underline">
                New Customer? Register
              </Link>
            </div>

            <div className="mt-4 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">
                Seeded Demo Accounts:
              </p>
              <ul className="mt-1 space-y-0.5">
                <li>Admin: admin@commerce.local / Admin@1234</li>
                <li>Manager: manager@commerce.local / Manager@1234</li>
                <li>Cashier: cashier@commerce.local / Cashier@1234</li>
                <li>Customer: customer@commerce.local / Customer@1234</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
