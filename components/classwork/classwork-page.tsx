/** Moldura das páginas de materiais: a mesma largura e título das Pautas. */
export function ClassworkPage({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl space-y-8 p-4 sm:p-6 md:p-8 lg:p-10">
      <div>
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-foreground">{title}</h1>
        {description ? <p className="mt-1 text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </div>
  );
}
