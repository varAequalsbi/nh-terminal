import seed from '../../server/data/db.json';
import { defaultSignalExpiry } from '../../server/domain/signals';
import { canManage } from '../auth/roles';

const storageKey = 'nh.client-preview.v1';
const demoRoles = ['member', 'admin', 'owner'];
const demoPassword = 'NHAdmin1234!';
const previewUsers = [
  ...demoRoles.map((role) => ({
    id: role === 'admin' ? seed.profile.id : `preview-${role}`,
    username: `demo-${role}`,
    name: `Demo ${role[0].toUpperCase() + role.slice(1)}`,
    email: `${role}@nhterminal.local`,
    role,
  })),
  {
    id: 'preview-raka-demo',
    username: 'raka-demo',
    name: 'Raka Demo',
    email: 'raka-demo@nhterminal.local',
    role: 'member',
  },
];

const readState = () => {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey)) || structuredClone(seed);
  } catch {
    return structuredClone(seed);
  }
};

const saveState = (state) => sessionStorage.setItem(storageKey, JSON.stringify(state));
const inputOf = (config) => {
  if (typeof config.data === 'string') {
    try {
      return JSON.parse(config.data);
    } catch {
      return {};
    }
  }
  return config.data || {};
};
const page = (items, params = {}) => {
  const offset = Number(params.cursor || 0);
  const limit = Number(params.limit || 50);
  return {
    items: items.slice(offset, offset + limit),
    total: items.length,
    nextCursor: offset + limit < items.length ? String(offset + limit) : null,
  };
};
const response = (config, data, status = 200) => ({
  data,
  status,
  statusText: status === 201 ? 'Created' : 'OK',
  headers: {},
  config,
});
const reject = (config, status, message) =>
  Promise.reject({
    config,
    response: { status, data: { code: 'PREVIEW_ONLY', message } },
    message,
  });
const id = (prefix) => `${prefix}-preview-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const now = () => new Date().toISOString();
const withSamplePhoto = (post) =>
  post.id === seed.posts[0]?.id
    ? { ...post, imageUrl: '/assets/community/sample-chart.svg' }
    : post;

export async function previewAdapter(config) {
  const state = readState();
  const method = (config.method || 'get').toUpperCase();
  const url = new URL(config.url || '/', window.location.origin);
  const path = url.pathname;
  const params = { ...Object.fromEntries(url.searchParams), ...config.params };
  const input = inputOf(config);
  const reply = (data, status) => response(config, data, status);
  const save = (data, status) => {
    saveState(state);
    return reply(data, status);
  };

  if (path === '/auth/login' && method === 'POST') {
    const person = previewUsers.find((item) => input.email === item.email);
    if (!person || input.password !== demoPassword)
      return reject(config, 401, 'Use the Demo Account button for this client preview.');
    sessionStorage.setItem('nh.client-preview.signed-in', 'true');
    state.profile = {
      ...structuredClone(seed.profile),
      ...person,
    };
    return save({ user: state.profile });
  }
  if (path === '/auth/logout' && method === 'POST') {
    sessionStorage.removeItem('nh.client-preview.signed-in');
    return reply({ success: true });
  }
  if (
    !sessionStorage.getItem('nh.client-preview.signed-in') ||
    !demoRoles.includes(state.profile.role)
  )
    return reject(config, 401, 'Sign in with a preview account.');
  if (path === '/auth/me' || path === '/profile') return reply(state.profile);
  if (path === '/auth/refresh' && method === 'POST') return reply({ user: state.profile });
  if (path === '/auth/profile' && method === 'PUT') {
    const { name, username } = input;
    if (name !== undefined) state.profile.name = name;
    if (username !== undefined) state.profile.username = username;
    return save(state.profile);
  }
  if (path === '/auth/preferences' && method === 'PUT') {
    state.profile.preferences = { ...state.profile.preferences, ...input };
    return save(state.profile);
  }
  if (path.startsWith('/auth/'))
    return reject(config, 403, 'Account changes are unavailable in this client preview.');

  if (path.startsWith('/signals')) {
    const expired = state.signals.filter(
      (signal) =>
        signal.expiresAt &&
        Date.parse(signal.expiresAt) <= Date.now() &&
        ['published', 'running'].includes(signal.status)
    );
    for (const signal of expired) {
      signal.status = 'expired';
      signal.result = 'expired';
      signal.updatedAt = now();
    }
    if (expired.length) saveState(state);
  }
  if (path === '/tiers') return reply(page(state.tiers, params));
  if (path === '/signals' && method === 'GET') {
    if (String(params.archived) === 'true' && !canManage(state.profile.role))
      return reject(config, 403, 'Only administrators may view archived signals.');
    let items = [...state.signals];
    if (params.source) items = items.filter((item) => item.source === params.source);
    if (params.archived === 'true' || params.archived === true)
      items = items.filter((item) => item.archived);
    else items = items.filter((item) => !item.archived);
    if (params.history === 'true' || params.history === true)
      items = items.filter((item) =>
        ['completed', 'stopped', 'cancelled', 'expired'].includes(item.status)
      );
    if (params.status) items = items.filter((item) => item.status === params.status);
    if (params.result) items = items.filter((item) => item.result === params.result);
    if (params.session) items = items.filter((item) => item.session === params.session);
    if (params.search)
      items = items.filter((item) =>
        `${item.symbol} ${item.analysis}`
          .toLowerCase()
          .includes(String(params.search).toLowerCase())
      );
    return reply(page(items, params));
  }
  if (path === '/signals' && method === 'POST') {
    if (!canManage(state.profile.role))
      return reject(config, 403, 'Signal publishing permission is required.');
    const publishedAt = now();
    const entryType = input.entryType || 'market';
    const expiry = input.expiresAt
      ? new Date(input.expiresAt)
      : defaultSignalExpiry(new Date(publishedAt));
    if (!Number.isFinite(expiry.getTime()) || expiry <= new Date(publishedAt))
      return reject(config, 400, 'Expiry must be in the future.');
    const signal = {
      ...input,
      id: id('sig'),
      source: 'expert',
      authorId: state.profile.id,
      authorName: state.profile.name,
      entryType,
      expiresAt: expiry.toISOString(),
      activatedAt: entryType === 'market' ? publishedAt : null,
      status: entryType === 'market' ? 'running' : 'published',
      result: 'open',
      pips: 0,
      createdAt: publishedAt,
      publishedAt,
      demo: true,
    };
    state.signals.unshift(signal);
    return save(signal, 201);
  }
  const signalArchive = path.match(/^\/signals\/([^/]+)\/archive$/);
  if (signalArchive && method === 'POST') {
    if (!canManage(state.profile.role))
      return reject(config, 403, 'Signal archiving permission is required.');
    const signal = state.signals.find((item) => item.id === signalArchive[1]);
    if (!signal) return reject(config, 404, 'Signal not found.');
    signal.archived = true;
    signal.archiveReason = input.reason;
    signal.archivedAt = now();
    return save({ id: signal.id, archived: true });
  }
  const signalMatch = path.match(/^\/signals\/([^/]+)$/);
  if (signalMatch) {
    const signal = state.signals.find((item) => item.id === signalMatch[1]);
    if (!signal) return reject(config, 404, 'Signal not found.');
    if (method === 'GET') return reply(signal);
    if (method === 'PUT') {
      if (!canManage(state.profile.role))
        return reject(config, 403, 'Signal editing permission is required.');
      if (
        ['entryType', 'entry', 'stopLoss', 'targets', 'session', 'expiresAt'].some(
          (field) => input[field] !== undefined
        )
      )
        return reject(config, 409, 'Published signal levels cannot be edited.');
      if (input.status === 'completed' && signal.status !== 'running')
        return reject(config, 409, 'Only running signals can be closed.');
      Object.assign(signal, input);
      signal.updatedAt = now();
      if (input.status === 'cancelled') signal.result = 'cancelled';
      if (input.status === 'completed' && Number.isFinite(Number(input.exitPrice))) {
        const direction = signal.direction === 'SELL' ? -1 : 1;
        const multiplier = signal.symbol?.includes('JPY')
          ? 100
          : signal.symbol?.includes('XAU')
            ? 10
            : 10_000;
        signal.pips = Math.round((Number(input.exitPrice) - signal.entry) * direction * multiplier);
        signal.result = signal.pips > 0 ? 'win' : signal.pips < 0 ? 'loss' : 'breakeven';
      }
      return save(signal);
    }
  }

  const priceMatch = path.match(/^\/market\/price\/([^/]+)$/);
  if (priceMatch) return reply(state.market[priceMatch[1]] || state.market.XAUUSD);
  const candleMatch = path.match(/^\/market\/candles\/([^/]+)$/);
  if (candleMatch) {
    const quote = state.market[candleMatch[1]] || state.market.XAUUSD;
    return reply(
      Array.from({ length: 48 }, (_, index) => ({
        timestamp: new Date(Date.now() - (47 - index) * 300_000).toISOString(),
        open: quote.price,
        high: quote.price * 1.0004,
        low: quote.price * 0.9996,
        close: quote.price,
      }))
    );
  }
  if (path === '/market/calendar') {
    let items = state.calendar.map((item, index) => ({
      ...item,
      date: new Date(Date.now() + (index % 3) * 86_400_000).toISOString(),
      demo: true,
      source: 'Sample event',
    }));
    if (params.impact) items = items.filter((item) => item.impact === params.impact);
    if (params.country) items = items.filter((item) => item.country === params.country);
    if (params.search)
      items = items.filter((item) =>
        item.event.toLowerCase().includes(String(params.search).toLowerCase())
      );
    if (params.period === 'Today') items = items.filter((_, index) => index < 2);
    if (params.period === 'Tomorrow') items = items.filter((_, index) => index === 2);
    return reply({
      ...page(items, params),
      demoData: true,
      updatedAt: null,
      timezone: 'Asia/Jakarta',
      countries: [...new Set(state.calendar.map((item) => item.country))].sort(),
    });
  }
  if (path === '/market/outlook') return reply({ ...state.marketOutlook, demo: true });
  if (path === '/market/research') return reply({ ...state.marketResearch, demo: true });
  if (path.startsWith('/market/sentiment/'))
    return reply({
      symbol: path.split('/').at(-1),
      bullish: 68,
      bearish: 32,
      demo: true,
      source: 'Illustrative sample sentiment',
      updatedAt: null,
    });

  const reportReview = path.match(/^\/community\/forum-reports\/([^/]+)\/review$/);
  if (path === '/community/forum-reports' || reportReview) {
    const entries = state.forumReports || [];
    const reports = entries.map(({ report }) => report);
    const forumTarget = ({ postId, commentId }) => {
      const post = state.posts.find((item) => item.id === postId);
      const content = commentId
        ? state.comments.find((item) => item.id === commentId && item.postId === postId)
        : post;
      return { post, content };
    };
    if (!reportReview && method === 'POST') {
      const { post, content } = forumTarget(input);
      if (!post || !content || post.moderated || content.moderated)
        return reject(config, 404, 'Forum content not found.');
      if (
        entries.some(
          ({ reporterId, report }) =>
            reporterId === state.profile.id &&
            report.postId === input.postId &&
            report.commentId === (input.commentId || null)
        )
      )
        return reply({ alreadyReported: true });
      entries.unshift({
        reporterId: state.profile.id,
        report: {
          id: id('report'),
          postId: post.id,
          commentId: input.commentId || null,
          reason: input.reason,
          details: input.details || '',
          reportedBody: content.body,
          status: 'pending',
          createdAt: now(),
          reviewedAt: null,
          reviewNote: null,
        },
      });
      state.forumReports = entries;
      return save({ alreadyReported: false }, 201);
    }
    if (!canManage(state.profile.role))
      return reject(config, 403, 'Forum moderation permission is required.');
    if (!reportReview && method === 'GET') {
      const items = reports
        .filter((report) => report.status === (params.status || 'pending'))
        .map((report) => {
          const { post, content } = forumTarget(report);
          return {
            ...report,
            currentBody: content.body,
            author: content.author,
            contentRemoved: Boolean(post.moderated || content.moderated),
          };
        });
      return reply(page(items, params));
    }
    if (reportReview && method === 'POST') {
      const report = reports.find((item) => item.id === reportReview[1]);
      if (!report) return reject(config, 404, 'Forum report not found.');
      if (report.status !== 'pending')
        return reject(config, 409, 'This report has already been reviewed.');
      const removing = input.action === 'remove';
      const affected = new Set();
      if (removing && report.commentId) {
        const thread = [report.commentId];
        for (const commentId of thread) {
          if (affected.has(commentId)) continue;
          affected.add(commentId);
          const { content } = forumTarget({ postId: report.postId, commentId });
          content.moderated = true;
          thread.push(
            ...state.comments
              .filter((item) => item.postId === report.postId && item.parentId === commentId)
              .map((item) => item.id)
          );
        }
      } else if (removing) {
        forumTarget(report).post.moderated = true;
      }
      const status = removing ? 'removed' : 'dismissed';
      for (const related of reports) {
        if (
          related.status === 'pending' &&
          related.postId === report.postId &&
          (related.id === report.id ||
            (removing && (!report.commentId || affected.has(related.commentId))))
        )
          Object.assign(related, { status, reviewedAt: now(), reviewNote: input.note || null });
      }
      return save({ id: report.id, status });
    }
  }
  if (path === '/community/forum' && method === 'GET')
    return reply(page(state.posts.filter((post) => !post.moderated).map(withSamplePhoto), params));
  if (path === '/community/forum' && method === 'POST') {
    const post = {
      id: id('post'),
      author: state.profile.name,
      tier: state.profile.tier,
      body: input.body,
      imageUrl: input.imageUrl,
      reactions: 0,
      comments: 0,
      createdAt: now(),
    };
    state.posts.unshift(post);
    return save(post, 201);
  }
  const postId = path.match(/^\/community\/forum\/([^/]+)$/)?.[1];
  if (postId && method === 'GET') {
    const post = state.posts.find((item) => item.id === postId && !item.moderated);
    return post
      ? reply(withSamplePhoto(post))
      : reject(config, 404, 'This post is no longer available.');
  }
  const commentsMatch = path.match(/^\/community\/forum\/([^/]+)\/comments$/);
  const threadPost =
    commentsMatch && state.posts.find((post) => post.id === commentsMatch[1] && !post.moderated);
  if (commentsMatch && method === 'GET')
    return reply(
      page(
        threadPost
          ? state.comments.filter((item) => item.postId === threadPost.id && !item.moderated)
          : [],
        params
      )
    );
  if (commentsMatch && method === 'POST') {
    if (!threadPost) return reject(config, 404, 'Forum post not found.');
    const comment = {
      id: id('comment'),
      postId: commentsMatch[1],
      parentId: input.parentId || null,
      author: state.profile.name,
      role: state.profile.role,
      body: input.body,
      createdAt: now(),
    };
    state.comments.push(comment);
    return save(comment, 201);
  }
  const inPreviewConversation = (conversation) =>
    conversation &&
    (!conversation.participantIds || conversation.participantIds.includes(state.profile.id));
  const messagesFor = (conversationId) =>
    state.messages.filter((message) => message.conversationId === conversationId);
  const unreadFor = (conversation) => {
    const readThrough = conversation.readThrough?.[state.profile.id];
    // Older sample conversations already have an unread count for their seeded messages.
    const initialCount =
      !conversation.participantIds && readThrough === undefined ? conversation.unreadCount || 0 : 0;
    const initialMessages = conversation.participantIds
      ? 0
      : seed.messages.filter((message) => message.conversationId === conversation.id).length;
    return (
      initialCount +
      messagesFor(conversation.id)
        .slice(readThrough ?? initialMessages)
        .filter((message) => message.senderId !== state.profile.id).length
    );
  };
  const previewConversationTitle = (conversation) => ({
    id: conversation.id,
    title:
      conversation.title ||
      previewUsers.find(
        (person) =>
          person.id !== state.profile.id && conversation.participantIds.includes(person.id)
      )?.name ||
      'Private conversation',
    unreadCount: unreadFor(conversation),
    updatedAt: conversation.updatedAt,
  });
  if (path === '/conversations/recipients' && method === 'GET') {
    const search = String(params.search || '')
      .trim()
      .toLowerCase();
    if (search.length < 2) return reject(config, 400, 'Enter at least two characters.');
    const recipients = previewUsers.filter(
      (person) =>
        person.id !== state.profile.id &&
        (person.name.toLowerCase().includes(search) || person.username.includes(search))
    );
    return reply(
      page(
        recipients.map(({ id, name, username }) => ({ id, name, username })),
        params
      )
    );
  }
  if (path === '/conversations' && method === 'GET') {
    const conversations = state.conversations
      .filter(inPreviewConversation)
      .map(previewConversationTitle);
    conversations.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    return reply(page(conversations, params));
  }
  if (path === '/conversations' && method === 'POST') {
    const recipient = previewUsers.find(
      (person) =>
        person.id !== state.profile.id &&
        (input.contactAdmin ? canManage(person.role) : person.id === input.recipientId)
    );
    if (!recipient) return reject(config, 404, 'This member is unavailable to chat.');
    let conversation = state.conversations.find(
      (item) =>
        item.participantIds?.includes(state.profile.id) &&
        item.participantIds.includes(recipient.id)
    );
    if (!conversation) {
      conversation = {
        id: id('chat'),
        participantIds: [state.profile.id, recipient.id],
        updatedAt: now(),
      };
      state.conversations.unshift(conversation);
    }
    return save(previewConversationTitle(conversation));
  }
  const messagesMatch = path.match(/^\/conversations\/([^/]+)\/messages$/);
  const readMatch = path.match(/^\/conversations\/([^/]+)\/read$/);
  const conversationId = messagesMatch?.[1] || readMatch?.[1];
  const conversation =
    conversationId && state.conversations.find((item) => item.id === conversationId);
  if (conversationId && !inPreviewConversation(conversation))
    return reject(config, 403, 'Conversation access denied.');
  if (messagesMatch && method === 'GET') {
    const items = messagesFor(conversationId);
    const result = page(params.newest ? items.reverse() : items, params);
    if (params.newest) result.items.reverse();
    return reply(result);
  }
  if (messagesMatch && method === 'POST') {
    const prior =
      input.clientRequestId &&
      state.messages.find(
        (item) =>
          item.senderId === state.profile.id && item.clientRequestId === input.clientRequestId
      );
    if (prior) {
      if (prior.conversationId !== conversationId || prior.body !== input.body)
        return reject(config, 409, 'This message was already submitted.');
      return reply(prior, 201);
    }
    const message = {
      id: id('message'),
      conversationId: messagesMatch[1],
      senderId: state.profile.id,
      clientRequestId: input.clientRequestId,
      body: input.body,
      createdAt: now(),
      status: 'sent',
    };
    state.messages.push(message);
    conversation.updatedAt = message.createdAt;
    return save(message, 201);
  }
  if (readMatch && method === 'POST') {
    conversation.readThrough ??= {};
    conversation.readThrough[state.profile.id] = messagesFor(conversationId).length;
    return save({ success: true });
  }
  if (path === '/community/announcements' && method === 'GET')
    return reply(page(state.announcements, params));
  if (path === '/community/announcements' && method === 'POST') {
    if (!canManage(state.profile.role))
      return reject(config, 403, 'Administrator access required.');
    const announcement = {
      id: id('announcement'),
      author: state.profile.name,
      publishedAt: now(),
      pinned: false,
      readBy: [],
      ...input,
    };
    state.announcements.unshift(announcement);
    return save(announcement, 201);
  }
  const announcementMatch = path.match(/^\/community\/announcements\/([^/]+)$/);
  if (announcementMatch) {
    const announcement = state.announcements.find((item) => item.id === announcementMatch[1]);
    if (!announcement) return reject(config, 404, 'Announcement not found.');
    return reply(announcement);
  }
  if (path.match(/^\/community\/announcements\/[^/]+\/read$/)) return reply({ success: true });
  if (path === '/courses') return reply(page(state.courses, params));
  if (path === '/community/live-session' && method === 'GET')
    return reply({
      title: 'NH Live Trade',
      status: 'offline',
      playbackUrl: null,
      inputId: null,
      setupReady: false,
      updatedAt: null,
    });

  return reject(config, 404, 'This feature is unavailable in the client preview.');
}
