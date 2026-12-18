import { UserCheck } from "lucide-react";
import type { Route } from "./+types/customers";
import { AppLayout } from "~/components/layout/AppLayout";
import { Badge } from "~/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { formatCurrency, formatDateTime } from "~/lib/utils";
import { requireStaffUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { requirePermission } from "~/services/rbac.server";
import { listCustomers } from "~/services/user.server";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireStaffUser(request);
  requirePermission(user, "users:read");
  const business = getBusinessProfile();
  const customers = await listCustomers();
  return { user, businessName: business.name, customers };
}

export default function CustomersPage({ loaderData }: Route.ComponentProps) {
  const { user, businessName, customers } = loaderData;

  return (
    <AppLayout user={user} businessName={businessName}>
      <div className="space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <UserCheck className="h-6 w-6 text-primary" />
            Customer Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Registered storefront shoppers, order frequency, and lifetime spend.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Registered Customers ({customers.length})</CardTitle>
            <CardDescription>
              Customer accounts created via the public storefront registration flow.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {customers.length === 0 ? (
              <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
                No registered customers yet.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Orders</TableHead>
                    <TableHead>Total Spent</TableHead>
                    <TableHead>Last Order</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Joined</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.map((customer) => (
                    <TableRow key={customer.id}>
                      <TableCell className="font-medium">
                        {customer.name}
                      </TableCell>
                      <TableCell>{customer.email}</TableCell>
                      <TableCell>{customer.ordersCount}</TableCell>
                      <TableCell className="font-semibold text-primary">
                        {formatCurrency(customer.totalSpent)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {customer.lastOrderAt
                          ? formatDateTime(customer.lastOrderAt)
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={customer.isActive ? "success" : "destructive"}
                        >
                          {customer.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(customer.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
