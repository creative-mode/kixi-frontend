'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarClock, CircleAlert, ClipboardCheck, Inbox } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { listarTarefas } from '@/app/actions/schoolops';
import { filtrarTarefas, SEM_FILTRO, type FiltroDeTarefas, type Tarefa } from '@/lib/schoolops/tarefas';

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' });
const DIA = 86_400_000;

type Estado = { rotulo: string; variante: 'pop' | 'warning' | 'success' | 'outline'; barra: string };

/** O estado do prazo de uma tarefa, em palavras (nunca só pela cor): ultrapassado, a acabar, dentro do prazo ou sem prazo. */
function estadoDoPrazo(t: Tarefa, agora: number): Estado {
  if (t.prazo === null) return { rotulo: 'Sem prazo', variante: 'outline', barra: 'bg-border' };
  const resta = new Date(t.prazo).getTime() - agora;
  if (resta < 0) return { rotulo: 'Prazo ultrapassado', variante: 'pop', barra: 'bg-destructive' };
  const dias = Math.ceil(resta / DIA);
  if (dias <= 1) return { rotulo: 'Termina hoje', variante: 'warning', barra: 'bg-warning' };
  if (dias <= 3) return { rotulo: `Termina em ${dias} dias`, variante: 'warning', barra: 'bg-warning' };
  return { rotulo: 'Dentro do prazo', variante: 'success', barra: 'bg-success' };
}

export function TarefasLista() {
  const [tarefas, setTarefas] = useState<Tarefa[] | null>(null);
  const [total, setTotal] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  // O relógio lê-se ao carregar a lista, não a cada render.
  const [agora, setAgora] = useState(0);
  const [filtro, setFiltro] = useState<FiltroDeTarefas>(SEM_FILTRO);

  const carregar = useCallback(async () => {
    setErro(null);
    const r = await listarTarefas();
    if (r.ok) {
      setAgora(Date.now());
      setTarefas(r.data.tarefas);
      setTotal(r.data.total);
    }
    else {
      setTarefas([]);
      setErro(r.error);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void carregar(), 0);
    return () => window.clearTimeout(t);
  }, [carregar]);

  const processos = useMemo(() => [...new Set((tarefas ?? []).map((t) => t.processo))].sort((a, b) => a.localeCompare(b, 'pt')), [tarefas]);
  const visiveis = useMemo(() => filtrarTarefas(tarefas ?? [], filtro, agora), [tarefas, filtro, agora]);

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <header className="mb-6 flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-primary">
          <ClipboardCheck size={22} aria-hidden />
        </span>
        <div>
          <h1 className="text-xl font-semibold tracking-tight md:text-2xl">Tarefas das pautas</h1>
          <p className="text-sm text-muted-foreground">Correcções, validações e reclamações que esperam por si.</p>
        </div>
      </header>

      {tarefas === null ? (
        <div className="grid gap-3" role="status" aria-label="A carregar as tarefas">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : erro ? (
        <Card className="py-0">
          <CardContent className="grid justify-items-center gap-3 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-danger-soft text-destructive"><CircleAlert size={22} aria-hidden /></span>
            <p role="alert" className="max-w-md text-sm text-destructive">{erro}</p>
            <Button size="sm" variant="outline" onClick={carregar}>Tentar de novo</Button>
          </CardContent>
        </Card>
      ) : tarefas.length === 0 ? (
        <Card className="py-0">
          <CardContent className="grid justify-items-center gap-2 py-16 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-accent text-primary"><Inbox size={22} aria-hidden /></span>
            <p className="font-medium">Não tem tarefas por fazer.</p>
            <p className="text-sm text-muted-foreground">Quando uma pauta ou correcção precisar de si, aparece aqui.</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {total > tarefas.length && (
            <p className="mb-3 text-sm text-muted-foreground">A mostrar as {tarefas.length} mais antigas de {total} tarefas.</p>
          )}
          <div className="mb-4 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
            <label className="grid gap-1.5 text-sm sm:w-56">
              <span className="font-medium">Tipo</span>
              <NativeSelect value={filtro.processo} onChange={(e) => setFiltro((f) => ({ ...f, processo: e.target.value }))}>
                <option value="">Todos</option>
                {processos.map((p) => <option key={p} value={p}>{p}</option>)}
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 text-sm sm:w-56">
              <span className="font-medium">Prazo</span>
              <NativeSelect value={filtro.prazo} onChange={(e) => setFiltro((f) => ({ ...f, prazo: e.target.value as FiltroDeTarefas['prazo'] }))}>
                <option value="todas">Todas</option>
                <option value="em-prazo">Dentro do prazo</option>
                <option value="atrasadas">Prazo ultrapassado</option>
              </NativeSelect>
            </label>
            <p className="col-span-2 text-sm text-muted-foreground sm:ml-auto sm:pb-2.5" role="status">{visiveis.length} de {tarefas.length} tarefas</p>
          </div>
          {visiveis.length === 0 && (
            <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">Nenhuma tarefa corresponde ao filtro.</p>
          )}
          <ul className="grid gap-3">
            {visiveis.map((t) => {
              const estado = estadoDoPrazo(t, agora);
              return (
                <li key={t.key}>
                  <Link
                    href={`/tarefas/${t.key}`}
                    className="group relative flex items-center gap-4 overflow-hidden rounded-xl border bg-card py-4 pr-4 pl-5 shadow-xs transition-[border-color,background-color,box-shadow] hover:border-primary/40 hover:bg-accent/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  >
                    <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${estado.barra}`} />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{t.processo}</Badge>
                        <Badge variant={estado.variante}>{estado.rotulo}</Badge>
                      </div>
                      <p className="font-medium leading-snug">{t.nome}</p>
                      {t.detalhe && <p className="text-sm text-muted-foreground">{t.detalhe}</p>}
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                        <span>Aberta a {data(t.criadaEm)}</span>
                        {t.prazo && (
                          <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                            <CalendarClock size={12} aria-hidden /> Prazo {data(t.prazo)}
                          </span>
                        )}
                      </p>
                    </div>
                    <ArrowRight size={18} aria-hidden className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
