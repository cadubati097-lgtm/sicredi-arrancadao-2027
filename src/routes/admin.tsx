import { createFileRoute, redirect } from "@tanstack/react-router";

import { readAdminKey } from "@/lib/admin-key";

// Short, easy-to-share address for the presenters area; the secret code travels along.
export const Route = createFileRoute("/admin")({
  validateSearch: (s: Record<string, unknown>): { chave?: string } => {
    const chave = readAdminKey(s["chave"]);
    return chave ? { chave } : {};
  },
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/apresentadores", search });
  },
});
