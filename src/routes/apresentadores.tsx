import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { RotateCcw } from "lucide-react";
import { useState } from "react";

import eventLogo from "@/assets/sicredi-event-logo.png.asset.json";
import { Ranking } from "@/components/simulator/Ranking";
import { Button } from "@/components/ui/button";
import { useRankingLive } from "@/hooks/use-ranking";
import { lovable } from "@/integrations/lovable-client";
import { getPresenterAccess, resetRanking } from "@/lib/presenters.functions";

const HERE = "/apresentadores";
const LOCALE = "pt-BR";

export const Route = createFileRoute("/apresentadores")({
  validateSearch: (s: Record<string, unknown>): { error?: string; error_description?: string } => {
    const error = s["error"];
    const description = s["error_description"];
    return {
      ...(typeof error === "string" ? { error } : {}),
      ...(typeof description === "string" ? { error_description: description } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Apresentadores — Arrancadão Sicredi 2027" },
      { name: "description", content: "Área restrita dos apresentadores do Arrancadão Sicredi 2027." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Apresentadores — Arrancadão Sicredi 2027" },
      { property: "og:description", content: "Área restrita dos apresentadores do evento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Presenters,
});

function Presenters() {
  const search = Route.useSearch();
  const router = useRouter();
  const { data: session, isPending } = lovable.auth.useSession();
  const [authError, setAuthError] = useState<string | null>(null);

  const start = (kind: "signIn" | "signUp") => {
    setAuthError(null);
    void lovable.auth[kind]({ callbackURL: HERE, errorCallbackURL: HERE, locale: LOCALE }).then(
      ({ error }) => {
        if (error) setAuthError("A entrada não foi concluída. Tente de novo.");
        else void router.invalidate();
      },
    );
  };

  return (
    <main className="presenter-page">
      <section className="presenter-card">
        <img src={eventLogo.url} alt="Sicredi" />
        <span className="gate-tag">Área dos apresentadores</span>
        <h1>Arrancadão 2027</h1>
        {session ? (
          <SignedIn
            label={session.user.name ?? session.user.email ?? "Conta conectada"}
            image={session.user.image ?? null}
          />
        ) : isPending ? (
          <p>Carregando…</p>
        ) : (
          <>
            {search.error ? (
              <p className="presenter-alert" role="alert">
                A entrada não foi concluída.
                {search.error_description ? ` ${search.error_description}` : ""}
              </p>
            ) : (
              <p>Entre com a sua conta para gerenciar o ranking do evento.</p>
            )}
            {authError ? (
              <p className="presenter-alert" role="alert">
                {authError}
              </p>
            ) : null}
            <Button size="lg" onClick={() => start("signIn")}>
              Entrar
            </Button>
            <Button size="lg" variant="outline" onClick={() => start("signUp")}>
              Criar conta
            </Button>
          </>
        )}
        <Link to="/" className="presenter-back">
          Voltar ao jogo
        </Link>
      </section>
    </main>
  );
}

function SignedIn({ label, image }: { label: string; image: string | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [accountError, setAccountError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  useRankingLive();
  const fetchAccess = useServerFn(getPresenterAccess);
  const reset = useServerFn(resetRanking);
  const access = useQuery({ queryKey: ["presenter-access"], queryFn: () => fetchAccess() });
  const resetMutation = useMutation({
    mutationFn: () => reset(),
    onSuccess: (result) => {
      setDone(
        result.ok
          ? `Ranking zerado: ${result.archived} ${result.archived === 1 ? "largada arquivada" : "largadas arquivadas"}.`
          : "Não foi possível zerar o ranking. Tente de novo.",
      );
      void queryClient.invalidateQueries({ queryKey: ["ranking"] });
      void queryClient.invalidateQueries({ queryKey: ["presenter-access"] });
    },
    onError: () => setDone("Não foi possível zerar o ranking. Tente de novo."),
  });

  return (
    <>
      <div className="presenter-user">
        {image ? <img src={image} alt="" /> : null}
        <strong>{label}</strong>
      </div>
      {access.isLoading ? (
        <p>Verificando permissão…</p>
      ) : access.isError ? (
        <p className="presenter-alert" role="alert">
          Não foi possível verificar a sua permissão. Recarregue a página.
        </p>
      ) : !access.data?.allowed ? (
        <p className="presenter-alert" role="alert">
          Esta conta não tem permissão para gerenciar o ranking. Peça a liberação ao organizador.
        </p>
      ) : (
        <>
          <Ranking
            boardAction={
              <ResetControl
                pending={resetMutation.isPending}
                status={done}
                onConfirm={() => resetMutation.mutate()}
              />
            }
          />
          <p>
            Largadas valendo agora: <b>{access.data.passes}</b>
          </p>
          <p>
            Para zerar os tempos, abra o <b>Telão</b>: o botão fica discreto no canto inferior
            direito da tela cheia.
          </p>
          {done ? (
            <p role="status" className="presenter-done">
              {done}
            </p>
          ) : null}
        </>
      )}
      {accountError ? (
        <p className="presenter-alert" role="alert">
          {accountError}
        </p>
      ) : null}
      <div className="presenter-account">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const { error } = lovable.auth.openAccount({ locale: LOCALE });
            setAccountError(error ? "Não foi possível abrir a página da conta." : null);
          }}
        >
          Gerenciar conta
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void lovable.auth.signOut({ callbackURL: HERE }).then(({ error }) => {
              if (error) setAccountError("Não foi possível sair. Tente de novo.");
              else void router.invalidate();
            });
          }}
        >
          Sair
        </Button>
      </div>
    </>
  );
}

// Lives inside the big screen: a dialog would render outside the fullscreen element and stay hidden.
function ResetControl({
  pending,
  status,
  onConfirm,
}: {
  pending: boolean;
  status: string | null;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <div className="board-reset-confirm" role="group" aria-label="Zerar os tempos?">
        <span>Zerar os tempos?</span>
        <button
          type="button"
          className="is-danger"
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          Sim, zerar
        </button>
        <button type="button" onClick={() => setAsking(false)}>
          Cancelar
        </button>
      </div>
    );
  }
  return (
    <>
      {status ? (
        <span role="status" className="board-reset-status">
          {status}
        </span>
      ) : null}
      <button
        type="button"
        className="board-reset"
        aria-label="Zerar tempos"
        title="Zerar tempos"
        disabled={pending}
        onClick={() => setAsking(true)}
      >
        <RotateCcw size={16} aria-hidden />
      </button>
    </>
  );
}
