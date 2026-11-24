import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { canManage } from '../../auth/roles';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCheck,
  CornerUpLeft,
  Flag,
  Heart,
  Image,
  MessageSquare,
  Monitor,
  Plus,
  Send,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { dataService, queryKeys } from '../../services/dataService';
import { AsyncBoundary, StateScreen } from '../Common/AsyncStates';
import { readSession } from '../../auth/session';
import { ForumModeration, ReportForumContent } from './ForumModeration';
import './community.css';

const tabs = [
  ['forum', 'Forum', Users],
  ['live', 'Live Trade', Monitor],
  ['chat', 'Chat', MessageSquare],
  ['info', 'Info', AlertCircle],
];
const apiError = (error) =>
  error.response?.data?.message || error.message || 'Unable to complete this action.';
function Header({ active, setActive, showModeration, hasUnreadChats }) {
  return (
    <section className="community-header">
      <h1>COMMUNITY</h1>
      <nav className={showModeration ? 'with-moderation' : undefined}>
        {(showModeration ? [...tabs, ['moderation', 'Moderation', Flag]] : tabs).map(
          ([id, label, Icon]) => (
            <button
              className={active === id ? 'active' : ''}
              onClick={() => setActive(id)}
              aria-describedby={id === 'chat' && hasUnreadChats ? 'unread-chat-notice' : undefined}
              key={id}
            >
              <Icon />
              {label}
              {id === 'chat' && hasUnreadChats && (
                <span className="chat-unread-dot" aria-hidden="true" />
              )}
            </button>
          )
        )}
      </nav>
      {hasUnreadChats && (
        <span id="unread-chat-notice" hidden>
          Unread chat messages
        </span>
      )}
    </section>
  );
}
function Avatar({ gold = false }) {
  return (
    <span className={`community-avatar ${gold ? 'gold' : ''}`}>
      <User />
    </span>
  );
}
function InlineComposer({ placeholder, onSend, pending, onCancel }) {
  const [value, setValue] = useState('');
  const send = async () => {
    if (!value.trim() || pending) return;
    try {
      await onSend(value.trim());
      setValue((current) => (current === value ? '' : current));
    } catch {
      // The thread shows the submission error and keeps the draft.
    }
  };
  return (
    <div className="inline-composer">
      <input
        maxLength="300"
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') send();
        }}
      />
      <button
        aria-label={onCancel ? 'Send reply' : 'Send comment'}
        disabled={pending || !value.trim()}
        onClick={send}
      >
        <Send />
      </button>
      {onCancel && (
        <button aria-label="Cancel reply" onClick={onCancel}>
          <X />
        </button>
      )}
    </div>
  );
}

function PostThread({ post }) {
  const qc = useQueryClient();
  const [replyTo, setReplyTo] = useState(null);
  const comments = useQuery({
    queryKey: ['post-comments', post.id],
    queryFn: () => dataService.community.comments(post.id),
  });
  const create = useMutation({
    mutationFn: ({ body, parentId }) =>
      dataService.community.createComment(post.id, { body, parentId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['post-comments', post.id] });
      qc.invalidateQueries({ queryKey: ['posts'] });
      qc.invalidateQueries({ queryKey: ['forum-post', post.id] });
      setReplyTo(null);
    },
  });
  const items = comments.data?.items || [];
  const roots = items.filter((item) => !item.parentId);
  return (
    <section className="post-thread" aria-labelledby="forum-comments">
      <h2 id="forum-comments" tabIndex={-1}>
        Comments
      </h2>
      <InlineComposer
        placeholder="Write a comment…"
        pending={create.isPending}
        onSend={(body) => create.mutateAsync({ body })}
      />
      {create.isError && <p role="alert">{apiError(create.error)}</p>}
      <AsyncBoundary
        isLoading={comments.isLoading}
        error={comments.error}
        onRetry={comments.refetch}
      >
        <div className="thread-list">
          {!roots.length && <p className="forum-muted">No comments yet. Start the conversation.</p>}
          {roots.map((comment) => (
            <div className="thread-comment" key={comment.id}>
              <div>
                <Avatar gold={canManage(comment.role)} />
                <span>
                  <b>{comment.author}</b>
                  <small>{new Date(comment.createdAt).toLocaleString()}</small>
                </span>
              </div>
              <p>{comment.body}</p>
              <button className="reply-action" onClick={() => setReplyTo(comment.id)}>
                <CornerUpLeft />
                Reply
              </button>
              <ReportForumContent postId={post.id} commentId={comment.id} label="Report comment" />
              {items
                .filter((reply) => reply.parentId === comment.id)
                .map((reply) => (
                  <div className="thread-reply" key={reply.id}>
                    <b>{reply.author}</b>
                    <p>{reply.body}</p>
                    <small>{new Date(reply.createdAt).toLocaleString()}</small>
                    <ReportForumContent
                      postId={post.id}
                      commentId={reply.id}
                      label="Report reply"
                    />
                  </div>
                ))}
              {replyTo === comment.id && (
                <InlineComposer
                  placeholder={`Reply to ${comment.author}…`}
                  pending={create.isPending}
                  onCancel={() => setReplyTo(null)}
                  onSend={(body) => create.mutateAsync({ body, parentId: comment.id })}
                />
              )}
            </div>
          ))}
        </div>
      </AsyncBoundary>
    </section>
  );
}
function PostAuthor({ post }) {
  return (
    <div className="forum-post-author">
      <Avatar />
      <strong>{post.author}</strong>
      <time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleDateString()}</time>
    </div>
  );
}
function PostPhoto({ post, preview = false }) {
  return post.imageUrl ? (
    <div className="forum-photo">
      <img
        src={post.imageUrl}
        alt={`Image attached by ${post.author}`}
        loading={preview ? 'lazy' : 'eager'}
      />
    </div>
  ) : null;
}
function PostActions({ post, liked, onLike, children }) {
  return (
    <div className="forum-post-actions">
      <button className="forum-pill" aria-label="Like post" aria-pressed={liked} onClick={onLike}>
        <Heart fill={liked ? 'currentColor' : 'none'} />
        {post.reactions + Number(liked)}
      </button>
      {children}
      <ReportForumContent postId={post.id} label="Report post" />
    </div>
  );
}
function MemberCard({ post, liked, onLike, rememberScroll }) {
  const to = `?post=${encodeURIComponent(post.id)}`;
  const remember = (event) => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) rememberScroll();
  };
  return (
    <article className="member-card forum-card">
      <Link className="forum-post-link" to={to} state={{ fromForum: true }} onClick={remember}>
        <PostAuthor post={post} />
        <h3>{post.body}</h3>
        <PostPhoto post={post} preview />
      </Link>
      <PostActions post={post} liked={liked} onLike={onLike}>
        <Link className="forum-pill" to={to} state={{ fromForum: true }} onClick={remember}>
          <MessageSquare />
          {post.comments} {post.comments === 1 ? 'comment' : 'comments'}
        </Link>
      </PostActions>
    </article>
  );
}

async function prepareForumPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10_000_000)
    throw new Error('Choose a JPG, PNG, or WebP image under 10 MB.');
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    for (const maxEdge of [1600, 1200, 900, 640]) {
      const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL('image/webp', 0.82);
      if (result.length <= 240_000 && result.startsWith('data:image/')) return result;
    }
    throw new Error('This photo is too large. Try a smaller image.');
  } finally {
    image.close();
  }
}

function ForumComposer() {
  const [text, setText] = useState(() => localStorage.getItem('nh.forumDraft') || '');
  const [photo, setPhoto] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [preparing, setPreparing] = useState(false);
  const qc = useQueryClient();
  useEffect(() => localStorage.setItem('nh.forumDraft', text), [text]);
  const addPhoto = async (file) => {
    if (!file) return;
    setPreparing(true);
    setPhotoError('');
    try {
      setPhoto(await prepareForumPhoto(file));
    } catch (error) {
      setPhotoError(
        error instanceof DOMException ? 'This image could not be opened.' : error.message
      );
    } finally {
      setPreparing(false);
    }
  };
  const create = useMutation({
    mutationFn: dataService.community.createPost,
    onSuccess: () => {
      setText('');
      setPhoto('');
      setPhotoError('');
      localStorage.removeItem('nh.forumDraft');
      qc.invalidateQueries({ queryKey: ['posts'] });
    },
  });
  return (
    <div className="forum-composer forum-write">
      <textarea
        aria-label="Write a post"
        maxLength="500"
        placeholder="Write in the forum..."
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {photo && (
        <div className="forum-draft-photo">
          <img src={photo} alt="Photo preview" />
          <button
            type="button"
            className="forum-remove-photo"
            aria-label="Remove photo"
            disabled={preparing || create.isPending}
            onClick={() => {
              setPhoto('');
              setPhotoError('');
            }}
          >
            <X />
          </button>
        </div>
      )}
      {(photoError || create.isError) && <p role="alert">{photoError || apiError(create.error)}</p>}
      <div className="forum-compose-actions">
        <label className="file-action">
          <Image />
          {preparing ? 'Preparing…' : photo ? 'Change photo' : 'Photo'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={preparing || create.isPending}
            onChange={(event) => {
              const file = event.target.files[0];
              event.target.value = '';
              void addPhoto(file);
            }}
          />
        </label>
        <span className="composer-count">{text.length}/500</span>
        <button
          disabled={create.isPending || preparing || !text.trim()}
          onClick={() => create.mutate({ body: text.trim(), ...(photo && { imageUrl: photo }) })}
        >
          {create.isPending ? 'Posting…' : 'Post'} <Send />
        </button>
      </div>
    </div>
  );
}

function Forum({ postId }) {
  const location = useLocation();
  const navigate = useNavigate();
  const feedScroll = useRef(null);
  const backButton = useRef(null);
  const [likes, setLikes] = useState({});
  const postActions = (id) => ({
    liked: Boolean(likes[id]),
    onLike: () => setLikes((previous) => ({ ...previous, [id]: !previous[id] })),
  });
  const query = useQuery({
    queryKey: queryKeys.posts(),
    queryFn: () => dataService.community.posts(),
    enabled: !postId,
  });
  const detail = useQuery({
    queryKey: ['forum-post', postId],
    queryFn: () => dataService.community.post(postId),
    enabled: Boolean(postId),
    retry: (count, error) => error.response?.status !== 404 && count < 1,
  });
  useLayoutEffect(() => {
    if (postId) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      backButton.current?.focus({ preventScroll: true });
    } else if (!query.isLoading && feedScroll.current !== null) {
      window.scrollTo({ top: feedScroll.current, behavior: 'instant' });
    }
  }, [postId, query.isLoading]);

  if (postId) {
    const post = detail.data;
    const fromModeration = location.state?.fromModeration;
    return (
      <section className="forum-view forum-reader">
        <button
          ref={backButton}
          className="forum-back"
          onClick={() =>
            location.state?.fromForum || fromModeration
              ? navigate(-1)
              : navigate('/community?tab=forum', { replace: true })
          }
        >
          <ArrowLeft /> {fromModeration ? 'Back to reports' : 'Back to forum'}
        </button>
        {detail.error?.response?.status === 404 ? (
          <StateScreen
            state="empty"
            title="Post unavailable"
            message="This post may have been removed."
          />
        ) : (
          <AsyncBoundary isLoading={detail.isLoading} error={detail.error} onRetry={detail.refetch}>
            {post && (
              <>
                <article className="forum-reading-post">
                  <PostAuthor post={post} />
                  <h2>{post.body}</h2>
                  <PostPhoto post={post} />
                  <PostActions post={post} {...postActions(post.id)}>
                    <button
                      className="forum-pill"
                      onClick={() => {
                        const heading = document.getElementById('forum-comments');
                        heading?.focus({ preventScroll: true });
                        heading?.scrollIntoView();
                      }}
                    >
                      <MessageSquare /> {post.comments}{' '}
                      {post.comments === 1 ? 'comment' : 'comments'}
                    </button>
                  </PostActions>
                </article>
                <PostThread key={post.id} post={post} />
              </>
            )}
          </AsyncBoundary>
        )}
      </section>
    );
  }

  const posts = query.data?.items || [];
  return (
    <section className="forum-view">
      <div className="forum-main">
        <h2>
          <Calendar /> COMMUNITY FORUM
        </h2>
        <ForumComposer />
        <AsyncBoundary
          isLoading={query.isLoading}
          error={query.error}
          data={posts}
          onRetry={query.refetch}
        >
          {posts.map((post) => (
            <MemberCard
              post={post}
              key={post.id}
              {...postActions(post.id)}
              rememberScroll={() => {
                feedScroll.current = window.scrollY;
              }}
            />
          ))}
        </AsyncBoundary>
      </div>
    </section>
  );
}

function MessageComposer({ onSend, pending, failedBody, onRetry }) {
  const [value, setValue] = useState('');
  return (
    <form
      className="chat-composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (!value.trim() || pending) return;
        onSend(value.trim());
        setValue('');
      }}
    >
      <input
        aria-label="Message"
        placeholder="Write a message..."
        maxLength={5000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type="submit"
        className="chat-send"
        aria-label="Send message"
        disabled={pending || !value.trim()}
      >
        <Send aria-hidden="true" />
      </button>
      {failedBody && (
        <button type="button" className="retry-message" onClick={onRetry}>
          Retry
        </button>
      )}
    </form>
  );
}
function Chat({ conversations }) {
  const qc = useQueryClient();
  const userId = readSession()?.user?.id;
  const [selected, setSelected] = useState('');
  const [showRecipients, setShowRecipients] = useState(false);
  const [recipientInput, setRecipientInput] = useState('');
  const [recipientSearch, setRecipientSearch] = useState('');
  const messageList = useRef(null);
  const recipients = useQuery({
    queryKey: ['chat-recipients', recipientSearch],
    queryFn: () => dataService.chat.recipients(recipientSearch),
    enabled: showRecipients && recipientSearch.length >= 2,
  });
  const list = conversations.data?.items || [];
  const messages = useQuery({
    queryKey: ['messages', selected],
    queryFn: () => dataService.chat.messages(selected, { newest: true }),
    enabled: Boolean(selected),
    refetchInterval: 15_000,
  });
  const { mutate: markRead } = useMutation({
    mutationFn: dataService.chat.markRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.conversations }),
  });
  const open = useMutation({
    mutationFn: dataService.chat.open,
    onSuccess: (conversation) => {
      qc.setQueryData(queryKeys.conversations, (data) => {
        const previous = data?.items || [];
        const exists = previous.some((item) => item.id === conversation.id);
        return {
          ...data,
          total: (data?.total || 0) + Number(!exists),
          nextCursor: data?.nextCursor ?? null,
          items: [conversation, ...previous.filter((item) => item.id !== conversation.id)],
        };
      });
      setShowRecipients(false);
      setRecipientInput('');
      setRecipientSearch('');
      setSelected(conversation.id);
    },
  });
  const send = useMutation({
    mutationFn: ({ conversationId, body, clientRequestId }) =>
      dataService.chat.send(conversationId, body, clientRequestId),
    onSuccess: (_message, { conversationId }) => {
      qc.invalidateQueries({ queryKey: ['messages', conversationId] });
      qc.invalidateQueries({ queryKey: queryKeys.conversations });
    },
  });
  const sendInSelected = send.variables?.conversationId === selected;
  const lastMessageId = messages.data?.items.at(-1)?.id;
  const sendingHere = send.isPending && sendInSelected;
  useEffect(() => {
    if (selected && messages.isSuccess) markRead(selected);
  }, [selected, lastMessageId, messages.isSuccess, markRead]);
  useLayoutEffect(() => {
    const listElement = messageList.current;
    if (listElement) listElement.scrollTop = listElement.scrollHeight;
  }, [selected, lastMessageId, sendingHere]);
  const grouped = [];
  let lastDay = '';
  for (const item of messages.data?.items || []) {
    const day = new Date(item.createdAt).toLocaleDateString();
    if (day !== lastDay) {
      grouped.push({ day });
      lastDay = day;
    }
    grouped.push(item);
  }
  const active = list.find((item) => item.id === selected);
  return (
    <section className={`chat-view ${selected ? 'mobile-room-open' : ''}`}>
      <aside>
        <h2>Conversations</h2>
        <div className="chat-actions">
          <button
            type="button"
            aria-expanded={showRecipients}
            disabled={open.isPending}
            onClick={() => setShowRecipients((visible) => !visible)}
          >
            <Plus /> New chat
          </button>
          <button
            type="button"
            disabled={open.isPending}
            onClick={() => open.mutate({ contactAdmin: true })}
          >
            Contact admin
          </button>
        </div>
        {open.error && <p role="alert">{apiError(open.error)}</p>}
        {showRecipients && (
          <div className="chat-recipient-picker">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setRecipientSearch(recipientInput.trim());
              }}
            >
              <label>
                Name or username
                <input
                  value={recipientInput}
                  onChange={(event) => setRecipientInput(event.target.value)}
                  maxLength={80}
                />
              </label>
              <button type="submit" disabled={recipientInput.trim().length < 2 || open.isPending}>
                Search
              </button>
            </form>
            {recipients.isFetching && <p role="status">Searching…</p>}
            {recipients.error && <p role="alert">{apiError(recipients.error)}</p>}
            {recipients.data?.items.length === 0 && <p>No members found.</p>}
            {recipients.data?.items.map((person) => (
              <button
                type="button"
                key={person.id}
                disabled={open.isPending}
                onClick={() => open.mutate({ recipientId: person.id })}
              >
                {person.name}
                {person.username && <small>@{person.username}</small>}
              </button>
            ))}
          </div>
        )}
        {conversations.error && <p role="alert">{apiError(conversations.error)}</p>}
        {list.map((item) => (
          <button
            type="button"
            onClick={() => setSelected(item.id)}
            className="conversation-row"
            aria-current={selected === item.id ? 'true' : undefined}
            aria-label={
              item.unreadCount > 0 ? `${item.title}, ${item.unreadCount} unread` : undefined
            }
            key={item.id}
          >
            <Avatar />
            <span className="conversation-title" title={item.title}>
              {item.title}
            </span>
            {item.unreadCount > 0 && (
              <span className="unread-badge" aria-hidden="true">
                {item.unreadCount > 99 ? '99+' : item.unreadCount}
              </span>
            )}
          </button>
        ))}
      </aside>
      <div className={`chat-room ${selected ? 'has-conversation' : ''}`}>
        {selected ? (
          <>
            <header className="chat-room-header">
              <button aria-label="Back to conversations" onClick={() => setSelected('')}>
                <ArrowLeft />
              </button>
              <b>{active?.title}</b>
            </header>
            <div className="chat-messages" ref={messageList}>
              {grouped.map((item, index) =>
                item.day ? (
                  <span className="date-divider" key={`${item.day}-${index}`}>
                    {item.day}
                  </span>
                ) : (
                  <div
                    className={`bubble ${item.senderId === userId ? 'sent' : 'received'}`}
                    key={item.id}
                  >
                    <p>{item.body}</p>
                    <small>
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {item.senderId === userId && (
                        <span>
                          {item.status === 'read' ? <CheckCheck /> : <Check />}
                          {item.status}
                        </span>
                      )}
                    </small>
                  </div>
                )
              )}
              {messages.error && <p role="alert">{apiError(messages.error)}</p>}
              {messages.isSuccess && !grouped.length && <p>No messages yet.</p>}
              {sendingHere && (
                <div className="bubble sent pending">
                  <p>{send.variables.body}</p>
                  <small>Sending…</small>
                </div>
              )}
            </div>
            <MessageComposer
              key={selected}
              pending={send.isPending}
              failedBody={send.isError && sendInSelected ? send.variables.body : ''}
              onRetry={() => send.mutate(send.variables)}
              onSend={(body) =>
                send.mutate({
                  conversationId: selected,
                  body,
                  clientRequestId: crypto.randomUUID(),
                })
              }
            />
          </>
        ) : (
          <div className="chat-empty">
            <MessageSquare />
            <h3>Select a conversation</h3>
            <p>Choose a chat or start a new one.</p>
          </div>
        )}
      </div>
    </section>
  );
}
function LiveTrade() {
  const session = readSession();
  const canManageLive = canManage(session?.user?.role);
  const query = useQuery({
    queryKey: ['live-session'],
    queryFn: dataService.community.liveSession,
    refetchInterval: 30_000,
  });
  const live = query.data;
  return (
    <AsyncBoundary
      isLoading={query.isLoading}
      error={query.error}
      data={live}
      onRetry={query.refetch}
    >
      {live && (
        <section className="live-view">
          <div className="live-manage">
            <h2>{live.title}</h2>
            {canManageLive && (
              <div className="live-status" role="status">
                <span
                  className={`live-status-indicator ${live.status === 'live' ? 'is-live' : ''}`}
                />
                <div>
                  <strong>
                    {live.status === 'live'
                      ? 'Live now'
                      : live.setupReady
                        ? 'Ready to broadcast'
                        : 'Live stream setup pending'}
                  </strong>
                  <p>
                    {live.status === 'live'
                      ? 'Members can watch this broadcast now.'
                      : live.setupReady
                        ? 'Start streaming in OBS. The video will appear here automatically.'
                        : 'The website team is connecting the live stream.'}
                  </p>
                </div>
              </div>
            )}
          </div>
          {live.playbackUrl ? (
            <div className="live-screen">
              <span>● LIVE</span>
              <iframe
                src={live.playbackUrl}
                title={live.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="live-empty">
              <Video aria-hidden="true" />
              <h3>No video is being shared right now</h3>
              <p>
                {canManageLive
                  ? live.setupReady
                    ? 'Start streaming in OBS when you are ready.'
                    : 'Live Trade is being set up. Check back soon.'
                  : 'Check back here when the team starts a broadcast.'}
              </p>
            </div>
          )}
        </section>
      )}
    </AsyncBoundary>
  );
}

function AnnouncementDetail({ item, onClose }) {
  return (
    <div
      className="community-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <article
        className="announcement-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="announcement-title"
      >
        <button onClick={onClose} aria-label="Close announcement">
          <X />
        </button>
        {item.pinned && <span>PINNED</span>}
        <h2 id="announcement-title">{item.title}</h2>
        <time>{new Date(item.publishedAt).toLocaleString()}</time>
        <p>{item.body}</p>
        <footer>Published by {item.author}</footer>
      </article>
    </div>
  );
}
function Notice({ item, onOpen }) {
  return (
    <button className="notice" onClick={() => onOpen(item)}>
      <h3>{item.title}</h3>
      <time>{new Date(item.publishedAt).toLocaleString()}</time>
      <p>{item.body}</p>
      <b>{item.author}</b>
    </button>
  );
}
function InfoView() {
  const session = readSession();
  const canPublish = canManage(session?.user?.role);
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const query = useQuery({
    queryKey: queryKeys.announcements,
    queryFn: () => dataService.announcements.list(),
  });
  const create = useMutation({
    mutationFn: dataService.announcements.create,
    onSuccess: () => {
      setTitle('');
      setBody('');
      setError('');
      qc.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (failure) => setError(apiError(failure)),
  });
  const open = (item) => {
    setSelected(item);
    dataService.announcements.markRead(item.id).catch(() => {});
  };
  const notices = [...(query.data?.items || [])].sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) || new Date(b.publishedAt) - new Date(a.publishedAt)
  );
  return (
    <section className="info-view">
      {canPublish ? (
        <div className="announcement-form">
          <div>
            <h2>ANNOUNCEMENTS</h2>
            <button onClick={() => document.querySelector('.announcement-form input')?.focus()}>
              <Plus />
              Create Announcement
            </button>
          </div>
          <input
            maxLength="100"
            placeholder="Announcement title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="announcement-body">
            <textarea
              maxLength="1000"
              placeholder="Announcement body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            {error && <p className="community-error">{error}</p>}
            <button
              disabled={create.isPending || !title.trim() || !body.trim()}
              onClick={() => create.mutate({ title: title.trim(), body: body.trim() })}
            >
              Publish <Send />
            </button>
          </div>
        </div>
      ) : (
        <div className="info-heading">
          <h2>ANNOUNCEMENTS</h2>
          <p>Official NH Terminal updates.</p>
        </div>
      )}
      <AsyncBoundary
        isLoading={query.isLoading}
        error={query.error}
        data={notices}
        onRetry={query.refetch}
      >
        <div className="notices">
          {notices.map((item) => (
            <Notice item={item} onOpen={open} key={item.id} />
          ))}
        </div>
      </AsyncBoundary>
      {selected && <AnnouncementDetail item={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}
export default function CommunityPage() {
  const [params, setParams] = useSearchParams();
  const value = params.get('tab');
  const showModeration = canManage(readSession()?.user?.role);
  const active =
    showModeration && value === 'moderation'
      ? 'moderation'
      : ['forum', 'live', 'chat', 'info'].includes(value)
        ? value
        : 'forum';
  const setActive = (tab) => setParams({ tab });
  const postId = active === 'forum' ? params.get('post') : null;
  const conversations = useQuery({
    queryKey: queryKeys.conversations,
    queryFn: () => dataService.chat.conversations(),
    refetchInterval: 15_000,
    enabled: !postId,
  });
  const hasUnreadChats = Boolean(conversations.data?.items.some((chat) => chat.unreadCount > 0));
  return (
    <div className={`community-page${active === 'chat' ? ' community-chat-workspace' : ''}`}>
      {!postId && (
        <Header
          active={active}
          setActive={setActive}
          showModeration={showModeration}
          hasUnreadChats={hasUnreadChats}
        />
      )}
      {active === 'forum' && <Forum postId={postId} />}
      {active === 'live' && <LiveTrade />}
      {active === 'chat' && <Chat conversations={conversations} />}
      {active === 'info' && <InfoView />}
      {active === 'moderation' && <ForumModeration />}
    </div>
  );
}
