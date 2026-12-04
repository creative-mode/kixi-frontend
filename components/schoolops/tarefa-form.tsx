'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CircleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { abrirTarefa, concluir, type TarefaAberta } from '@/app/actions/schoolops';
import { FolhasUploader } from './folhas-uploader';
import { FormCamunda } from './form-camunda';

export function TarefaForm({ chave }: { chave: string }) {
  const router = useRouter();
  const [aberta, setAberta] = useState<TarefaAberta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aEnviar, setAEnviar] = useState(false);

  useEffect(() => {
    let activo = true;
    abrirTarefa(chave)
      .then((r) => {
        if (!activo) return;
        if (r.ok) setAberta(r.data);
        else setErro(r.error);
      })
      .catch(() => activo && setErro('Não foi possível abrir a tarefa. Tente de novo.'));
    return () => {
      activo = false;
    };
  }, [chave]);

  async function enviar(dados: Record<string, unknown>) {
    setAEnviar(true);
    try {
      const r = await concluir(chave, dados);
      if (r.ok) {
        toast.success('Tarefa concluída.');
        router.push('/tarefas');
        router.refresh();
        return;
      }
      toast.error(r.error);
    } catch {
      toast.error('Não foi possível concluir a tarefa. Tente de novo.');
    }
    setAEnviar(false);
  }

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <Link href="/tarefas" className="mb-5 -ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-md px-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
        <ArrowLeft size={14} aria-hidden /> Tarefas
      </Link>

      {erro ? (
        <Card className="py-0">
          <CardContent className="grid justify-items-center gap-3 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-danger-soft text-destructive"><CircleAlert size={22} aria-hidden /></span>
            <p role="alert" className="max-w-md text-sm text-destructive">{erro}</p>
            <Button size="sm" variant="outline" asChild><Link href="/tarefas">Voltar às tarefas</Link></Button>
          </CardContent>
        </Card>
      ) : aberta === null ? (
        <div className="grid gap-3" role="status" aria-label="A carregar a tarefa">
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="mt-2 h-72 w-full rounded-[20px]" />
        </div>
      ) : (
        <>
          <header className="mb-5">
            <Badge variant="secondary" className="mb-2">{aberta.tarefa.processo}</Badge>
            <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{aberta.tarefa.nome}</h1>
            {aberta.tarefa.detalhe ? <p className="mt-1 text-sm leading-relaxed text-muted-foreground" data-testid="tarefa-detalhe">{aberta.tarefa.detalhe}</p> : null}
          </header>
          <Card className="gap-0 py-0 shadow-xs">
            <CardContent className="p-4 md:p-6">
              {aberta.precisaDeFicheiros ? (
                <FolhasUploader
                  chave={chave}
                  onConcluida={() => {
                    toast.success('Folhas enviadas. A tarefa está concluída e o sistema vai ler as respostas.');
                    router.push('/tarefas');
                    router.refresh();
                  }}
                />
              ) : aberta.schema ? (
                <FormCamunda schema={aberta.schema} dados={aberta.dados} aEnviar={aEnviar} onEnviar={enviar} />
              ) : (
                <p className="text-sm text-muted-foreground">Esta tarefa não tem formulário.</p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
