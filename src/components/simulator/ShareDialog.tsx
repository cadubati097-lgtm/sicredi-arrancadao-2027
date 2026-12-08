import { Check, Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isShareableHost } from "@/lib/share";

export function ShareDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [link, setLink] = useState("");
  const [shareable, setShareable] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLink(`${window.location.origin}/`);
    setShareable(isShareableHost(window.location.hostname));
  }, []);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Jogar pelo celular</DialogTitle>
          <DialogDescription>
            Aponte a câmera do celular para o QR code e deite o aparelho para largar.
          </DialogDescription>
        </DialogHeader>
        {link && (
          <div className="share-qr">
            <QRCodeSVG value={link} size={240} marginSize={2} level="M" title="QR code do jogo" />
          </div>
        )}
        {!shareable && (
          <div className="share-warning" role="note">
            Este é o endereço de pré-visualização, que só abre para você. Publique o jogo e abra
            este QR code no endereço publicado para compartilhar com outras pessoas.
          </div>
        )}
        <div className="share-link">
          <span>{link}</span>
          <Button variant="outline" size="sm" onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />} {copied ? "Copiado" : "Copiar link"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
