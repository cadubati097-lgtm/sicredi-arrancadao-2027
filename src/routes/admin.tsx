import { createFileRoute, redirect } from "@tanstack/react-router";

// Short, easy-to-share address for the presenters area.
export const Route = createFileRoute("/admin")({
  beforeLoad: () => {
    throw redirect({ to: "/apresentadores" });
  },
});
