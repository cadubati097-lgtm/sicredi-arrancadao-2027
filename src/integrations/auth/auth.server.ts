// Created by the Lovable Auth integration. Edit to tune SDK options; it is
// only re-created when deleted.
import { createAuthServer, type AuthServer } from "@lovable.dev/lovable-auth-js/server";

import { AUTH_SETUP } from "@/integrations/auth/setup";

let instance: AuthServer | null = null;

export function getAuth(): AuthServer {
  if (!instance) {
    instance = createAuthServer({
      setup: AUTH_SETUP,
      trustRequestOrigin: true,
      errorURL: "/apresentadores",
      hooks: {
        session: {
          create: {
            // Presenters invited by email get their role the first time they sign in.
            before: async ({ user }) => {
              const { redeemInvitations } = await import("@/lib/invitations.server");
              await redeemInvitations(user);
            },
          },
        },
      },
    });
  }
  return instance;
}
