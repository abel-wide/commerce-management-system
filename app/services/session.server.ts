import { createCookieSessionStorage, redirect } from "react-router";
import { getServerEnv } from "~/config/env.server";

interface SessionData {
  userId: number;
}

interface SessionFlashData {
  error: string;
}

let storageInstance: ReturnType<
  typeof createCookieSessionStorage<SessionData, SessionFlashData>
> | null = null;

/**
 * Returns the singleton HTTP-only cookie session storage configured for React Router v7.
 */
export function getSessionStorage() {
  if (storageInstance) {
    return storageInstance;
  }
  const env = getServerEnv();
  storageInstance = createCookieSessionStorage<SessionData, SessionFlashData>({
    cookie: {
      name: "__commerce_session",
      httpOnly: true,
      maxAge: 60 * 60 * 8,
      path: "/",
      sameSite: "lax",
      secrets: [env.SESSION_SECRET],
      secure: env.NODE_ENV === "production",
    },
  });
  return storageInstance;
}

/**
 * Reads the current request session cookie.
 */
export async function getUserSession(request: Request) {
  const storage = getSessionStorage();
  return storage.getSession(request.headers.get("Cookie"));
}

/**
 * Extracts the authenticated userId from the session cookie if valid.
 */
export async function getSessionUserId(request: Request): Promise<number | null> {
  const session = await getUserSession(request);
  const rawUserId = session.get("userId");
  if (typeof rawUserId !== "number" || !Number.isInteger(rawUserId) || rawUserId <= 0) {
    return null;
  }
  return rawUserId;
}

/**
 * Creates a signed HTTP-only session cookie and redirects the user.
 */
export async function createUserSession(
  userId: number,
  redirectTo: string
): Promise<Response> {
  const storage = getSessionStorage();
  const session = await storage.getSession();
  session.set("userId", userId);
  return redirect(redirectTo, {
    headers: {
      "Set-Cookie": await storage.commitSession(session),
    },
  });
}

/**
 * Destroys the active session cookie and redirects to /login.
 */
export async function destroyUserSession(request: Request): Promise<Response> {
  const storage = getSessionStorage();
  const session = await getUserSession(request);
  return redirect("/login", {
    headers: {
      "Set-Cookie": await storage.destroySession(session),
    },
  });
}
