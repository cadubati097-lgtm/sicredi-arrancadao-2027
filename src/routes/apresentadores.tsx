import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Play } from "lucide-react";

import eventLogo from "@/assets/sicredi-event-logo.png.asset.json";
import { Ranking } from "@/components/simulator/Ranking";
import { ResetRanking } from "@/components/simulator/ResetRanking";
import { Button } from "@/components/ui/button";
import { useRankingLive } from "@/hooks/use-ranking";
import { checkAdminKey, readAdminKey } from "@/lib/admin-key";

export const Route = createFileRoute("/apresentadores")({
  validateSearch: (s: Record<string, unknown>): { chave?: string } => {
    const chave = readAdminKey(s["chave"]);
    return chave ? { chave } : {};
  },
  head: () => ({
    meta: [
      { title: "Apresentadores — Arrancadão Sicredi 2027" },
      { name: "description", content: "Área restrita dos apresentadores do Arrancadão Sicredi 2027." },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Apresentadores — Arrancadão Sicredi 2027" },
      { property: "og:description", content: "Área restrita dos apresentadores do evento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Presenters,
});

function Presenters() {
  const { chave } = Route.useSearch();
  const access = useQuery({
    queryKey: ["admin-access", chave],
    queryFn: () => checkAdminKey(chave ?? ""),
    enabled: !!chave,
    retry: false,
  });

  return (
    <main className="presenter-page">
      <section className="presenter-card">
        <img src={eventLogo.url} alt="Sicredi" />
        <span className="gate-tag">Área dos apresentadores</span>
        <h1>Arrancadão 2027</h1>
        {!chave ? (
          <p className="presenter-alert" role="alert">
            Esta área abre só pelo link completo de administrador. Peça o link ao organizador.
          </p>
        ) : access.isLoading ? (
          <p>Verificando o link…</p>
        ) : access.isError ? (
          <p className="presenter-alert" role="alert">
            Não foi possível verificar o link. Recarregue a página.
          </p>
        ) : access.data !== true ? (
          <p className="presenter-alert" role="alert">
            Este link de administrador não é válido. Peça o link certo ao organizador.
          </p>
        ) : (
          <Allowed adminKey={chave} />
        )}
      </section>
    </main>
  );
}

function Allowed({ adminKey }: { adminKey: string }) {
  useRankingLive();
  return (
    <>
      <Ranking boardAction={<ResetRanking adminKey={adminKey} />} />
      <p>
        Para zerar os tempos, abra o <b>Telão</b>: o botão fica discreto no canto inferior direito
        da tela cheia.
      </p>
      <Button asChild size="lg" variant="secondary">
        <Link to="/" search={{ livre: true, chave: adminKey }}>
          <Play /> Jogar sem nome
        </Link>
      </Button>
      <p>O treino dos apresentadores não pede nome e não entra no ranking.</p>
    </>
  );
}
