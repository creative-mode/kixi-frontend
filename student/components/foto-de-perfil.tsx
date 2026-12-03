'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { enviarFotoAction } from '@/lib/profile-actions';
import { Button } from '@/components/ui/button';
import { assetUrl } from '@/lib/assets';
import { deveReduzir, ladosReduzidos, MAX_BYTES, MENSAGEM_FALHA_ENVIO, nomeJpeg } from '@/lib/foto-rules';

/** Reduz a foto no dispositivo (maior lado 1024, JPEG): uma fotografia de telemóvel pesa vários MB e a server action só aceita 3 MB. */
async function reduzir(file: File): Promise<File> {
  const imagem = await createImageBitmap(file);
  const { largura, altura } = ladosReduzidos(imagem.width, imagem.height);
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, largura, altura);
  ctx.drawImage(imagem, 0, 0, largura, altura);
  imagem.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
  if (!blob) throw new Error('canvas');
  return new File([blob], nomeJpeg(file.name), { type: 'image/jpeg' });
}

/** A foto de perfil escolhida do dispositivo: envia-se ao escolher, e o formulário leva o endereço que o servidor devolve. */
export function FotoDePerfil({ name, initial, defaultValue }: { name: string; initial: string; defaultValue: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(defaultValue);
  // Com S3 o endereço guardado é uma referência que o browser não abre: mostra-se a própria foto escolhida.
  const [previa, setPrevia] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(file: File | undefined) {
    if (!file) return;
    setSending(true);
    setError(null);
    try {
      let envio = file;
      if (deveReduzir(file)) {
        try {
          envio = await reduzir(file);
        } catch {
          setError('Não foi possível ler esta imagem. Escolhe uma foto PNG, JPG ou WEBP.');
          return;
        }
      }
      if (envio.size > MAX_BYTES) {
        setError('A imagem deve ter no máximo 2 MB.');
        return;
      }
      const form = new FormData();
      form.append('file', envio);
      const res = await enviarFotoAction(form);
      if (res.error) setError(res.error);
      else if (res.url) {
        setUrl(res.url);
        setPrevia((antes) => {
          if (antes) URL.revokeObjectURL(antes);
          return URL.createObjectURL(envio);
        });
      }
    } catch {
      // O Next recusa o corpo antes de a action correr (500): sem isto o botão ficava preso em «a enviar».
      setError(MENSAGEM_FALHA_ENVIO);
    } finally {
      setSending(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border bg-secondary text-lg font-bold text-muted-foreground">
          {url && (previa ?? assetUrl(url, 192)) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previa ?? assetUrl(url, 192)} alt="A tua foto" className="size-full object-cover" />
          ) : (
            initial
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          <input ref={input} id={name} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={sending} onChange={(e) => void choose(e.target.files?.[0])} />
          <Button type="button" variant="outline" size="sm" disabled={sending} onClick={() => input.current?.click()}>
            {sending ? <Loader2 className="animate-spin" aria-hidden /> : <ImagePlus aria-hidden />}
            {url ? 'Trocar foto' : 'Escolher foto'}
          </Button>
          {url && (
            <Button type="button" variant="ghost" size="sm" disabled={sending} onClick={() => setUrl('')}>
              <Trash2 aria-hidden />Remover
            </Button>
          )}
        </div>
      </div>
      {error && <p role="alert" className="text-[13px] font-medium text-destructive">{error}</p>}
      <input type="hidden" name={name} value={url} />
    </div>
  );
}
