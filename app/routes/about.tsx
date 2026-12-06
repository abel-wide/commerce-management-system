import {
  Building2,
  Clock,
  Globe,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import type { Route } from "./+types/about";
import { AppLayout } from "~/components/layout/AppLayout";
import { Badge } from "~/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { requireAuthenticatedUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireAuthenticatedUser(request);
  const business = getBusinessProfile();
  return { user, business };
}

export default function AboutCommercePage({ loaderData }: Route.ComponentProps) {
  const { user, business } = loaderData;

  return (
    <AppLayout user={user} businessName={business.name}>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">About Commerce</h1>
          <p className="text-sm text-muted-foreground">
            Registered business details, contact channels, and operating location.
          </p>
        </div>

        <Card>
          <CardHeader className="border-b">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <Building2 className="h-6 w-6" />
                </div>
                <div>
                  <CardTitle className="text-xl">{business.name}</CardTitle>
                  <CardDescription>{business.tagline}</CardDescription>
                </div>
              </div>
              <Badge variant="outline">Tax ID: {business.taxId}</Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-6">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Business Description
              </h2>
              <p className="mt-2 leading-relaxed text-sm sm:text-base">
                {business.description}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-lg border p-4">
                <Mail className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Contact Email
                  </p>
                  <p className="font-medium">{business.email}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border p-4">
                <Phone className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Phone Number
                  </p>
                  <p className="font-medium">{business.phone}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border p-4">
                <MapPin className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Business Location
                  </p>
                  <p className="font-medium">{business.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border p-4">
                <Clock className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Operating Hours
                  </p>
                  <p className="font-medium">{business.operatingHours}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border p-4">
                <Globe className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Website
                  </p>
                  <p className="font-medium">{business.website}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border p-4">
                <ShieldCheck className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Primary Currency
                  </p>
                  <p className="font-medium">{business.currency}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
