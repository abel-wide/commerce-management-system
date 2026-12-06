import { redirect } from "react-router";
import type { Route } from "./+types/logout";
import { destroyUserSession } from "~/services/session.server";

export async function loader() {
  throw redirect("/login");
}

export async function action({ request }: Route.ActionArgs) {
  return destroyUserSession(request);
}
