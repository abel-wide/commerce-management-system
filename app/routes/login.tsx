import * as React from "react";
import { Form, redirect, useActionData, useNavigation } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, Lock, Mail, Store } from "lucide-react";
import type { Route } from "./+types/login";
import { loginSchema, type LoginInput } from "~/schemas/auth.schema";
import {
  authenticateCredentials,
  getOptionalUser,
} from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { toSafeErrorMessage } from "~/services/errors.server";
import { createUserSession } from "~/services/session.server";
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

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getOptionalUser(request);
  if (user) {
    throw redirect("/");
  }
  const business = getBusinessProfile();
  const url = new URL(request.url);
  return {
    businessName: business.name,
    redirectTo: url.searchParams.get("redirectTo") ?? "/",
  };
}

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const rawEmail = String(formData.get("email") ?? "");
  const rawPassword = String(formData.get("password") ?? "");
  const redirectToRaw = String(formData.get("redirectTo") ?? "/");
  const safeRedirectTo = redirectToRaw.startsWith("/") ? redirectToRaw : "/";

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
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            {loaderData.businessName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in to the Commerce Management System
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Administrator & Staff Login</CardTitle>
            <CardDescription>
              Enter your credentials to access your role-authorized workspace.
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

            <div className="mt-5 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">
                Seeded Demo Accounts (after db:seed):
              </p>
              <ul className="mt-1 space-y-0.5">
                <li>Admin: admin@commerce.local / Admin@1234</li>
                <li>Manager: manager@commerce.local / Manager@1234</li>
                <li>Cashier: cashier@commerce.local / Cashier@1234</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
