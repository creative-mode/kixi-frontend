'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Archive, Check, DoorOpen, Eye, EyeOff, FileSearch, ScanText, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { reportActionError } from '@/lib/notify-session-expired';
import { useCompact } from '@/hooks/use-compact';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { approveStatement, deleteRow, listStatements, setStatementVisible } from '@/app/actions/crud';
import { ENTITIES, type Row } from '@/lib/crud/entities';
import { statementInScope, useTeacherScope } from '@/hooks/use-teacher-scope';
import { useQueryChoice } from '@/hooks/use-query-state';
import { LoadError } from './load-state';
import { matchesStatementFilter, STATEMENT_FILTERS, STATEMENT_FILTER_KEYS, statementCounts } from '@/lib/crud/review-queue';
import { Confirm, type ConfirmState } from './confirm';
import { FilterTabs, filterPanelProps } from './filter-tabs';
import { PageHead } from './page-head';
import { TableRowsSkeleton } from './loading';

const entity = ENTITIES.statements;

export function StatementsManager() {
  // O filtro vive no endereço (`?filtro=`): sobrevive ao recarregamento e pode ir numa ligação.
  const [filter, setFilter] = useQueryChoice('filtro', STATEMENT_FILTER_KEYS, 'todos');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  // O professor vê os enunciados que pode escrever (o ADMIN vê todos). Sem
  // scope resolvido fica null, e a tabela continua no esqueleto.
  const { scope, retry: retryScope } = useTeacherScope();
  const scoped = useMemo(
    () => (rows && scope ? rows.filter((r) => statementInScope(scope, r)) : null),
    [rows, scope],
  );
  // Carrega-se a lista inteira uma vez: as contagens e os filtros saem dela, sem um pedido por separador.
  const counts = useMemo(() => (scoped ? statementCounts(scoped) : null), [scoped]);
  const shown = useMemo(() => (scoped ? scoped.filter((r) => matchesStatementFilter(r, filter)) : null), [scoped, filter]);
  // A lixeira é gestão (o proxy não a abre ao professor), por isso só o ADMIN vê o link.
  const admin = scope ? !scope.restricted : false;

  // Não se esvazia a lista ao recarregar: as contagens dos separadores não podem desaparecer a cada ação.
  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await listStatements('all');
      if (res.ok) setRows(res.data);
      else {
        setRows([]);
        setError(res.error);
      }
    } catch (e: unknown) {
      // A rede lança no cliente, fora do `guard` do servidor.
      setRows([]);
      setError(e instanceof Error && e.message ? e.message : 'Não foi possível contactar o servidor.');
    }
  }, []);
  useEffect(() => {
    const task = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(task);
  }, [load]);

  async function act(p: Promise<{ ok: boolean; error?: string }>, done: string) {
    const res = await p;
    if (res.ok) {
      toast.success(done);
      load();
    } else reportActionError(res.error ?? 'Erro');
  }

  const compact = useCompact();

  function rowActions(row: Row) {
    return (
      <>
                        <Button variant="ghost" size="sm" asChild aria-label="Ver questões" title="Ver questões">
          <Link href={`/statements/${row.id}`}><FileSearch size={16} /></Link>
        </Button>
        {row.visible && !row.needsReview ? (
          <Button variant="ghost" size="sm" asChild aria-label="Criar sala com este enunciado" title="Criar sala com este enunciado">
            <Link href={`/exam-rooms/new?statementId=${row.id}`}><DoorOpen size={16} /></Link>
          </Button>
        ) : null}
        {row.needsReview ? (
          <Button variant="ghost" size="sm" aria-label="Aprovar revisão" title="Aprovar revisão" onClick={() => act(approveStatement(row.id), 'Revisão aprovada')}>
            <Check size={16} />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          aria-label={row.visible ? 'Ocultar aos alunos' : 'Publicar aos alunos'}
          title={row.visible ? 'Ocultar aos alunos' : 'Publicar aos alunos'}
          onClick={() => act(setStatementVisible(row.id, !row.visible), row.visible ? 'Enunciado ocultado' : 'Enunciado publicado')}
        >
          {row.visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="hover:bg-danger-soft hover:text-destructive"
          aria-label="Mover para a lixeira"
          onClick={() =>
            setConfirm({
              title: 'Mover para a lixeira?',
              description: `«${row.title}» deixa de aparecer aos alunos. Pode restaurá-lo na lixeira.`,
              action: 'Mover para a lixeira',
              destructive: true,
              run: () => act(deleteRow('statements', row.id), 'Enunciado movido para a lixeira'),
            })
          }
        >
          <Trash2 size={16} />
        </Button>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <PageHead
        entity={entity}
        actions={
          <div className="flex gap-2">
            {admin ? (
              <Button asChild variant="outline">
                <Link href="/statements/trash"><Archive size={16} /> Lixeira</Link>
              </Button>
            ) : null}
            <Button asChild>
              <Link href="/exam-builder?importar=1"><ScanText size={16} /> Importar prova</Link>
            </Button>
          </div>
        }
      />
      <FilterTabs
        group="enunciados"
        label="Filtro"
        value={filter}
        onChange={setFilter}
        tabs={STATEMENT_FILTERS.map((f) => ({ key: f.key, label: f.label, count: counts ? counts[f.key] : null }))}
      />
      {/* Telemóvel: um cartão por enunciado; a tabela, com cinco colunas e ações, não cabe. */}
      {compact ? (
      <div {...filterPanelProps('enunciados', filter)}>
        {error ? (
          <LoadError message={error} onRetry={() => void load()} />
        ) : scope?.error ? (
          <LoadError message={`Não foi possível determinar as suas turmas, por isso a lista fica vazia: ${scope.error}`} onRetry={retryScope} />
        ) : shown === null ? (
          <p role="status" className="py-8 text-center text-sm text-muted-foreground">A carregar…</p>
        ) : shown.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Nenhum enunciado neste filtro.</p>
        ) : (
          <ul className="grid gap-3">
            {shown.map((row) => (
              <li key={row.id} className="rounded-[20px] border bg-card p-4">
                <Link href={`/statements/${row.id}`} className="block font-semibold">{row.title}</Link>
                <p className="mt-1 text-sm text-muted-foreground">{row.examType}{row.durationMinutes ? ` · ${row.durationMinutes} min` : ''} · {row.source}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge variant={row.visible ? 'default' : 'outline'}>{row.visible ? 'Publicado' : 'Oculto'}</Badge>
                  {row.needsReview ? <Badge variant="secondary">A rever</Badge> : null}
                </div>
                <div className="mt-2 flex justify-end gap-1 border-t pt-2 [&_a]:min-h-11 [&_button]:min-h-11">{rowActions(row)}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
      ) : (
      <Card {...filterPanelProps('enunciados', filter)}>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                {entity.columns.map((c) => (
                  <TableHead key={c.label} className={`font-medium text-muted-foreground ${c.className ?? ''}`}>{c.label}</TableHead>
                ))}
                <TableHead className="font-medium text-muted-foreground">Estado</TableHead>
                <TableHead className="text-right font-medium text-muted-foreground">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {error ? (
                <TableRow><TableCell colSpan={6} className="py-12 text-center"><LoadError message={error} onRetry={() => void load()} /></TableCell></TableRow>
              ) : scope?.error ? (
                <TableRow><TableCell colSpan={6} className="py-12 text-center"><LoadError message={`Não foi possível determinar as suas turmas, por isso a lista fica vazia: ${scope.error}`} onRetry={retryScope} /></TableCell></TableRow>
              ) : shown === null ? (
                <TableRowsSkeleton cols={6} />
              ) : shown.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="py-16 text-center text-sm text-muted-foreground">Nenhum enunciado neste filtro.</TableCell></TableRow>
              ) : (
                shown.map((row) => (
                  <TableRow key={row.id} className="border-border hover:bg-accent/50">
                    {entity.columns.map((c) => (
                      <TableCell key={c.label} className={c.className}>{c.value(row)}</TableCell>
                    ))}
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant={row.visible ? 'default' : 'outline'}>{row.visible ? 'Publicado' : 'Oculto'}</Badge>
                        {row.needsReview ? <Badge variant="secondary">A rever</Badge> : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">{rowActions(row)}</div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      )}
      <Confirm state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
