import { toLocalDateTime } from '../simulation';

import { claimMock } from '../attachments';
import { acceptAnswer, conversation, oneComment, replies as repliesPage, resolveParent, visibleCount } from '../feed-comments';
import { deleteComment, deletePost, editComment, editPost } from '../feed-edit';
import { payloadOf, problemOf, summaryOf as blocksSummary, type BuiltKind, type PostBlock } from '../../post-blocks';
import { MockPost, json, maskedName, meResponse, pendingReviewCountOf, problem } from '../store';
import type { MockCtx } from '../store';
import { markNoticesReadByBell } from './notices';
import { createShare, receivedShares, removeShare, shareFields, shareListed, type Viewer } from '../feed-share';
import { storyOf } from '../../share-rules';

/** Rotas do domínio «feed» do mock; devolve `undefined` quando o pedido não é deste domínio. */
const notificationReads = new Map<number, string>();

/** Quem lê, para as regras de partilha: as turmas onde está matriculado e quem está bloqueado com ele. */
function viewerOf(db: MockCtx['db'], accountId: number): Viewer {
  return {
    accountId,
    classIds: new Set(db.enrollments.filter((e) => e.accountId === accountId && e.status === 'ACTIVE').map((e) => e.classId)),
    blockedWith: (other) => db.blocks.some((b) => (b.accountId === accountId && b.blockedAccountId === other) || (b.accountId === other && b.blockedAccountId === accountId)),
    nameOf: (id) => maskedName(db, id),
  };
}

export async function feedRoutes({ method, pathname, search, filter, body, text, accountId, account, staff, db }: MockCtx): Promise<Response | undefined> {
  void [method, pathname, search, filter, body, text, accountId, account, staff, db];
  // ── feed social da turma/escola (#120/#30) ──────────────────────────────────
  // Isolamento como o backend real: a turma pedida tem de ser uma onde a conta
  // está matriculada (não confiamos em classId só porque veio do cliente).
  if (pathname === '/feed/posts' && method === 'GET') {
    const classId = filter('classId');
    const myClasses = new Set(
      db.enrollments.filter((e) => e.accountId === account.id && e.status === 'ACTIVE').map((e) => e.classId),
    );
    if (classId !== undefined && !myClasses.has(classId)) return problem(403, 'Not in your scope');
    const page = filter('page') ?? 1;
    const limit = filter('limit') ?? 10;
    const viewer = viewerOf(db, account.id);
    const scoped = db.posts
      .filter((p) => myClasses.has(p.classId) && (classId === undefined || p.classId === classId) && shareListed(db.posts, p, viewer))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const start = (page - 1) * limit;
    return json(
      scoped.slice(start, start + limit).map((p) => {
        const mine = p.authorAccountId === account.id;
        // Como o backend (#612): quando o autor esconde a nota, só ele a recebe.
        const hidden = p.showScore === false && !mine && p.simulation != null;
        return {
          ...p,
          ...(hidden
            ? { simulation: { ...p.simulation, finalScore: null, maxScore: null, correctAnswers: null, totalQuestions: null } }
            : {}),
          hasReacted: db.postReactions.some((r) => r.postId === p.id && r.accountId === account.id),
          ...shareFields(db.posts, p, viewer),
        };
      }),
    );
  }

  // «Para ti» (kixi#674): no mock, uma versão simples da regra do servidor. Publicações dos outros (o mock
  // não tem «partilhar com todo o Kixi», por isso valem todas) e enunciados visíveis ainda sem tentativa
  // concluída, intercalados, cada um com o seu motivo. Só `canComment` respeita a turma, como o servidor.
  if (pathname === '/feed/recommended' && method === 'GET') {
    const page = Math.max(1, filter('page') ?? 1);
    const size = Math.min(20, Math.max(1, filter('size') ?? 10));
    const myClasses = new Set(
      db.enrollments.filter((e) => e.accountId === account.id && e.status === 'ACTIVE').map((e) => e.classId),
    );
    const viewer = viewerOf(db, account.id);
    // Uma história (o original e as partilhas que o levam) aparece uma só vez, como no servidor.
    const stories = new Set<number>();
    const posts = db.posts
      .filter((p) => p.authorAccountId !== account.id && shareListed(db.posts, p, viewer))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .filter((p) => !stories.has(storyOf({ id: p.id, type: p.type, sharedPost: p.sharedPostId != null ? { id: p.sharedPostId } : null })) && !!stories.add(storyOf({ id: p.id, type: p.type, sharedPost: p.sharedPostId != null ? { id: p.sharedPostId } : null })))
      .map((p) => ({
        kind: 'post' as const,
        reason: myClasses.has(p.classId) ? 'Da tua turma' : 'Descobre o que os outros partilham',
        canComment: myClasses.has(p.classId),
        // Como no feed da turma (#612): quando o autor esconde a nota, o servidor não a envia a mais ninguém.
        post: {
          ...p,
          ...(p.showScore === false && p.simulation != null
            ? { simulation: { ...p.simulation, finalScore: null, maxScore: null, correctAnswers: null, totalQuestions: null } }
            : {}),
          hasReacted: db.postReactions.some((r) => r.postId === p.id && r.accountId === account.id),
          ...shareFields(db.posts, p, viewer),
        },
        statement: null,
      }));
    const done = new Set(db.simulations.filter((x) => x.accountId === account.id && x.status === 'FINISHED').map((x) => x.statementId));
    const statements = db.statements
      .filter((x) => x.visible && !done.has(x.id))
      .slice(0, 12)
      .map((x) => ({
        kind: 'statement_suggestion' as const,
        reason: 'Novo enunciado no Kixi',
        canComment: false,
        post: null,
        statement: {
          id: x.id,
          title: x.title,
          examType: x.examType,
          subject: x.subjectId != null ? db.subjects.find((su) => su.id === x.subjectId)?.name ?? null : null,
          schoolName: db.institutions.find((i) => i.id === x.institutionId)?.name ?? null,
          myStatus: null,
          recentAttempts: 0,
        },
      }));
    // Um enunciado depois de cada duas publicações; os que sobrarem vão para o fim.
    const all: unknown[] = [];
    let next = 0;
    posts.forEach((item, i) => {
      all.push(item);
      if (i % 2 === 1 && next < statements.length) all.push(statements[next++]);
    });
    all.push(...statements.slice(next));
    const start = (page - 1) * size;
    return json({ items: all.slice(start, start + size), page, size, hasMore: start + size < all.length });
  }

  if (pathname === '/feed/posts' && method === 'POST') {
    const type = text('type').toLowerCase();
    const classId = Number(body.classId);
    const isSimulation = type === 'simulation';
    if (!['doubt', 'topic', 'simulation', 'study_card', 'solution', 'challenge'].includes(type)) return problem(400, 'Post type is required');
    if (!Number.isInteger(classId)) return problem(400, 'classId is required');
    // Como o backend: com blocos, o conteúdo é o resumo deles; os tipos construídos exigem blocos.
    const blocks = Array.isArray(body.blocks) ? payloadOf(body.blocks as PostBlock[]) : [];
    if (isSimulation && blocks.length > 0) return problem(400, 'A SIMULATION post has no blocks');
    if (['study_card', 'solution', 'challenge'].includes(type) && blocks.length === 0) return problem(400, 'This post type needs blocks');
    if (blocks.length > 0) {
      const invalid = problemOf(type as BuiltKind, text('title'), blocks);
      if (invalid) return problem(400, invalid);
    }
    const content = blocks.length > 0 ? blocksSummary(blocks) : text('content');
    if (isSimulation ? content.length > 2000 : content.length < 5 || content.length > 2000) {
      return problem(400, 'Content cannot be empty');
    }
    const enrolled = db.enrollments.some(
      (e) => e.accountId === account.id && e.classId === classId && e.status === 'ACTIVE',
    );
    if (!enrolled) return problem(403, 'Not in your scope');
    const klass = db.classes.find((c) => c.id === classId);
    if (!klass) return problem(404, 'Class not found');
    let simulation: MockPost['simulation'];
    if (isSimulation) {
      const sim = db.simulations.find((x) => x.id === Number(body.simulationId) && x.accountId === account.id);
      if (!sim) return problem(404, 'Simulation not found');
      if (sim.status !== 'FINISHED') return problem(409, 'Simulation is not finished');
      if (db.posts.some((p) => p.simulation?.simulationId === sim.id)) return problem(409, 'This simulation was already published');
      const statement = db.statements.find((x) => x.id === sim.statementId);
      // O cabeçalho congela-se aqui, com o resto do instantâneo (#602): o cartão do
      // feed mostra a folha como era ao publicar, sem ir ler o enunciado por cartão.
      const klassOfStatement = db.classes.find((c) => c.id === statement?.classId);
      const yearOfStatement = db.schoolYears.find((y) => y.id === statement?.schoolYearId);
      simulation = {
        simulationId: sim.id,
        statementId: sim.statementId,
        statementTitle: statement?.title ?? null,
        schoolName: db.institutions.find((i) => i.id === klass.institutionId)?.name ?? null,
        paperKind: statement?.examType ?? null,
        grade: klassOfStatement?.grade != null ? `${klassOfStatement.grade}ª Classe` : null,
        subject: statement?.subjectId != null ? db.subjects.find((s) => s.id === statement.subjectId)?.name ?? null : null,
        durationMinutes: statement?.durationMinutes ?? null,
        schoolYear: yearOfStatement ? `${yearOfStatement.startYear}/${yearOfStatement.endYear}` : null,
        variant: statement?.variant ?? null,
        finalScore: sim.finalScore, maxScore: statement?.totalMaxScore ?? null,
        correctAnswers: null, totalQuestions: null, timeSpentSeconds: sim.timeSpentSeconds,
        pendingReviewCount: pendingReviewCountOf(db, sim),
      };
    }
    const now = toLocalDateTime(new Date());
    const post: MockPost = {
      id: db.nextPost++,
      authorAccountId: account.id,
      institutionId: klass.institutionId,
      schoolYearId: klass.schoolYearId,
      courseId: klass.courseId,
      classId,
      type,
      title: text('title') || null,
      content,
      isAutoGenerated: false,
      commentCount: 0,
      createdAt: now,
      updatedAt: now,
      ...(body.sharePublicly === true ? { sharedPublicly: true } : {}),
      ...(isSimulation ? { showScore: body.showScore !== false } : {}),
      ...(blocks.length > 0 ? { blocks } : {}),
      ...(simulation ? { simulation } : {}),
    };
    const claimed = claimMock(account.id, post.id, body.attachmentIds, body.links);
    if ('error' in claimed) { db.nextPost--; return problem(claimed.error.startsWith('An attachment') ? 404 : 400, claimed.error); }
    if (claimed.length > 0) post.attachments = claimed;
    db.posts.unshift(post);
    return json({ ...post, hasReacted: false, shareCount: 0, sharedByMe: false }, 201);
  }

  // Partilhar publicações (kixi#700): com ou sem comentário; desfazer; abrir uma publicação pelo id; o que o autor recebeu.
  const sharesMatch = pathname.match(/^\/feed\/posts\/(\d+)\/shares$/);
  if (sharesMatch && method === 'POST') {
    const viewer = viewerOf(db, account.id);
    const done = createShare(
      db.posts, db.nextPost, Number(sharesMatch[1]), viewer, text('comment'),
      (classId) => {
        const klass = db.classes.find((c) => c.id === classId);
        return klass ? { institutionId: klass.institutionId, schoolYearId: klass.schoolYearId, courseId: klass.courseId, classId } : undefined;
      },
      toLocalDateTime(new Date()),
    );
    if (!done.ok) return problem(done.status, done.message);
    if (done.created) db.nextPost += 1;
    return json({ ...done.post, hasReacted: false, ...shareFields(db.posts, done.post, viewer) }, done.created ? 201 : 200);
  }
  if (sharesMatch && method === 'DELETE') {
    const done = removeShare(db.posts, Number(sharesMatch[1]), account.id);
    if (!done.ok) return problem(done.status, done.message);
    return new Response(null, { status: 204 });
  }
  if (pathname === '/feed/shares/received' && method === 'GET') {
    return json(receivedShares(db.posts, account.id, viewerOf(db, account.id)));
  }
  const onePostMatch = pathname.match(/^\/feed\/posts\/(\d+)$/);
  if (onePostMatch && method === 'GET') {
    const viewer = viewerOf(db, account.id);
    const post = db.posts.find((p) => p.id === Number(onePostMatch[1]));
    const reachable = post && (post.sharedPublicly || viewer.classIds.has(post.classId)) && !viewer.blockedWith(post.authorAccountId) && shareListed(db.posts, post, viewer);
    if (!post || !reachable) return problem(404, 'Post not found');
    return json({
      ...post,
      hasReacted: db.postReactions.some((r) => r.postId === post.id && r.accountId === account.id),
      ...shareFields(db.posts, post, viewer),
    });
  }

  const reactionMatch = pathname.match(/^\/feed\/posts\/(\d+)\/reactions$/);
  if (reactionMatch && (method === 'POST' || method === 'PUT')) {
    const postId = Number(reactionMatch[1]);
    const type = text('reaction').toLowerCase();
    if (!['applause', 'strength'].includes(type)) return problem(400, 'Reaction type is required');
    if (!db.posts.some((p) => p.id === postId)) return problem(404, 'Post not found');
    const existing = db.postReactions.findIndex(
      (r) => r.postId === postId && r.accountId === account.id && r.type === type,
    );
    if (method === 'PUT') {
      const reacted = body.reacted === true;
      if (reacted && existing < 0) db.postReactions.push({ postId, accountId: account.id, type });
      if (!reacted && existing >= 0) db.postReactions.splice(existing, 1);
      return json({ reacted });
    }
    if (existing >= 0) {
      db.postReactions.splice(existing, 1);
      return json({ reacted: false });
    }
    db.postReactions.push({ postId, accountId: account.id, type });
    return json({ reacted: true });
  }

  // Notificações lidas (kixi#729): até quando o aluno já viu o que é derivado das suas atividades.
  if (pathname === '/me/notifications' && method === 'GET') {
    const at = notificationReads.get(account.id);
    return json(at ? { readAt: at } : {});
  }
  if (pathname === '/me/notifications/read' && method === 'POST') {
    const at = new Date().toISOString();
    notificationReads.set(account.id, at);
    markNoticesReadByBell(account.id);
    return json({ readAt: at });
  }

  const acceptMatch = pathname.match(/^\/feed\/posts\/(\d+)\/comments\/(\d+)\/accept$/);
  if (acceptMatch && method === 'PATCH') {
    const post = db.posts.find((p) => p.id === Number(acceptMatch[1]));
    if (!post) return problem(404, 'Post not found');
    const done = acceptAnswer(db.postComments, post, account.id, Number(acceptMatch[2]));
    if ('ok' in done) return problem(done.status, done.message);
    return json({ ...done, mine: done.authorAccountId === account.id, displayName: maskedName(db, done.authorAccountId), replyCount: 0, replies: [] });
  }

  const commentMatch = pathname.match(/^\/feed\/posts\/(\d+)\/comments$/);
  if (commentMatch && method === 'POST') {
    const postId = Number(commentMatch[1]);
    const content = text('content');
    const post = db.posts.find((p) => p.id === postId);
    if (!post) return problem(404, 'Post not found');
    if (!content || content.length > 500) return problem(400, 'Comment content cannot be empty');
    const parent = resolveParent(db.postComments, postId, typeof body.parentCommentId === 'number' ? body.parentCommentId : null);
    if ('ok' in parent) return problem(parent.status, parent.message);
    const comment = {
      id: db.nextPostComment,
      postId,
      authorAccountId: account.id,
      content,
      isHidden: false,
      createdAt: toLocalDateTime(new Date()),
      updatedAt: toLocalDateTime(new Date()),
      parentCommentId: parent.parentCommentId,
      replyToAccountId: parent.replyToAccountId,
    };
    db.nextPostComment += 1;
    db.postComments.push(comment);
    post.commentCount = visibleCount(db.postComments, postId);
    return json({ ...comment, mine: true, displayName: maskedName(db, account.id), replyCount: 0, replies: [] }, 201);
  }

  // A conversa, do mais antigo para o mais novo, como o backend (#179). Um post de outra
  // turma é 404 e não uma lista vazia: o id veio do URL e um vazio diria que não há nada.
  if (commentMatch && method === 'GET') {
    const postId = Number(commentMatch[1]);
    const myClasses = new Set(
      db.enrollments.filter((e) => e.accountId === account.id && e.status === 'ACTIVE').map((e) => e.classId),
    );
    const rows = conversation(
      db.postComments.filter((c) => c.postId === postId),
      db.posts.some((p) => p.id === postId && myClasses.has(p.classId)),
      account.id,
      (id) => maskedName(db, id),
      filter('page') ?? 1,
      filter('limit') ?? 20,
    );
    if (!Array.isArray(rows)) return problem(rows.status, rows.message);
    return json(rows);
  }

  const repliesMatch = pathname.match(/^\/feed\/posts\/(\d+)\/comments\/(\d+)\/replies$/);
  if (repliesMatch && method === 'GET') {
    const postId = Number(repliesMatch[1]);
    const myClasses = new Set(db.enrollments.filter((e) => e.accountId === account.id && e.status === 'ACTIVE').map((e) => e.classId));
    const rows = repliesPage(
      db.postComments.filter((c) => c.postId === postId),
      db.posts.some((p) => p.id === postId && myClasses.has(p.classId)),
      account.id,
      (id) => maskedName(db, id),
      Number(repliesMatch[2]),
      filter('page') ?? 1,
      filter('limit') ?? 20,
    );
    if (!Array.isArray(rows)) return problem(rows.status, rows.message);
    return json(rows);
  }

  // Editar e eliminar publicações (#753). O autor edita; o autor ou um moderador elimina.
  const postMatch = pathname.match(/^\/feed\/posts\/(\d+)$/);
  if (postMatch && method === 'PUT') {
    const post = db.posts.find((p) => p.id === Number(postMatch[1]));
    if (!post) return problem(404, 'Post not found');
    const done = editPost(post, account.id, body, toLocalDateTime(new Date()));
    if (!done.ok) return problem(done.status, done.message);
    return json({
      ...post,
      hasReacted: db.postReactions.some((r) => r.postId === post.id && r.accountId === account.id),
    });
  }
  if (postMatch && method === 'DELETE') {
    const done = deletePost(db.posts, db.postComments, Number(postMatch[1]), account.id, staff);
    if (!done.ok) return problem(done.status, done.message);
    return new Response(null, { status: 204 });
  }

  const oneCommentMatch = pathname.match(/^\/feed\/posts\/(\d+)\/comments\/(\d+)$/);
  if (oneCommentMatch && method === 'GET') {
    const postId = Number(oneCommentMatch[1]);
    const myClasses = new Set(db.enrollments.filter((e) => e.accountId === account.id && e.status === 'ACTIVE').map((e) => e.classId));
    const one = oneComment(
      db.postComments.filter((c) => c.postId === postId),
      db.posts.some((p) => p.id === postId && myClasses.has(p.classId)),
      account.id,
      (id) => maskedName(db, id),
      Number(oneCommentMatch[2]),
    );
    if ('ok' in one) return problem(one.status, one.message);
    return json(one);
  }
  if (oneCommentMatch && method === 'PUT') {
    const done = editComment(db.postComments, Number(oneCommentMatch[1]), Number(oneCommentMatch[2]), account.id, text('content'), toLocalDateTime(new Date()));
    if (!done.ok) return problem(done.status, done.message);
    return json({ ...done.comment, mine: true, displayName: maskedName(db, done.comment.authorAccountId), replyCount: 0, replies: [] });
  }
  if (oneCommentMatch && method === 'DELETE') {
    const postId = Number(oneCommentMatch[1]);
    const post = db.posts.find((p) => p.id === postId);
    if (!post) return problem(404, 'Post not found');
    const done = deleteComment(db.postComments, post, Number(oneCommentMatch[2]), account.id, staff);
    if (!done.ok) return problem(done.status, done.message);
    return new Response(null, { status: 204 });
  }

  const reportMatch = pathname.match(/^\/feed\/posts\/(\d+)\/reports$/);
  if (reportMatch && method === 'POST') {
    const postId = Number(reportMatch[1]);
    const reason = text('reason');
    const reported = db.posts.find((p) => p.id === postId);
    if (!reported) return problem(404, 'Post not found');
    if (!reason) return problem(400, 'Report reason is required');
    reported.reports = (reported.reports ?? 0) + 1;
    return json({ id: 1, postId, reporterAccountId: account.id, reason }, 201);
  }

  if (pathname === '/me' && method === 'PUT') {
    const first = text('first_name');
    const last = text('last_name');
    const photo = text('photo');

    if (first.length > 100 || last.length > 100) {
      return problem(400, 'First name must not exceed 100 characters');
    }
    if (photo.length > 500) return problem(400, 'Photo must not exceed 500 characters');
    if (!account.firstName || !account.lastName) {
      if (!first || !last) {
        return problem(400, 'First and last name are required to create the profile');
      }
    }

    if (first) account.firstName = first;
    if (last) account.lastName = last;
    // MeService assigns whatever it receives, so an empty string clears the photo
    // rather than nulling it; the client treats blank as "no picture".
    if (body.photo !== undefined) account.photo = photo;
    return json(meResponse(db, account));
  }

  return undefined;
}
