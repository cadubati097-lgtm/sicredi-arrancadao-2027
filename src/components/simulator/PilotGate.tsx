import { Maximize, QrCode } from "lucide-react";
import { useState, type FormEvent } from "react";

import eventLogo from "@/assets/sicredi-event-logo.png.asset.json";
import { Ranking } from "@/components/simulator/Ranking";
import { Button } from "@/components/ui/button";
import { MAX_ATTEMPTS, RANKING_SIZE, cleanName, isFullName } from "@/lib/ranking";

interface Props {
  initialName: string;
  busy: boolean;
  error: string | null;
  onSubmit: (name: string) => void;
  onShare: () => void;
}

export function PilotGate({ initialName, busy, error, onSubmit, onShare }: Props) {
  const [name, setName] = useState(initialName);
  const [touched, setTouched] = useState(false);
  const valid = isFullName(name);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (valid && !busy) onSubmit(cleanName(name));
  };

  return (
    <div className="game-overlay pilot-gate">
      <form className="gate-form" onSubmit={submit} noValidate>
        <img src={eventLogo.url} alt="Sicredi" />
        <span className="gate-tag">Simulador de largada</span>
        <strong>Arrancadão 2027</strong>
        <p>Digite seu nome completo para entrar no ranking.</p>
        <ul className="gate-facts">
          <li>
            <b>{MAX_ATTEMPTS}</b> tentativas
          </li>
          <li>
            <b>Top {RANKING_SIZE}</b> ao vivo
          </li>
        </ul>
        <label htmlFor="pilot-name">Nome completo</label>
        <input
          id="pilot-name"
          name="name"
          type="text"
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint="go"
          maxLength={60}
          placeholder="Ex.: Carlos Eduardo Silva"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={touched && !valid}
        />
        {touched && !valid ? (
          <span className="gate-error" role="alert">
            Informe nome e sobrenome.
          </span>
        ) : error ? (
          <span className="gate-error" role="alert">
            {error}
          </span>
        ) : null}
        <Button type="submit" size="lg" disabled={busy}>
          <Maximize /> {busy ? "Entrando…" : "Jogar em tela cheia"}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onShare}>
          <QrCode /> Compartilhar por QR code
        </Button>
      </form>
      <Ranking />
    </div>
  );
}
