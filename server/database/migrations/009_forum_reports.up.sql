create table forum_reports (
  id uuid primary key,
  reporter_id uuid not null references users(id) on delete cascade,
  post_id uuid not null references forum_posts(id) on delete cascade,
  comment_id uuid references forum_comments(id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'scam', 'other')),
  details text not null default '',
  reported_body text not null,
  status text not null default 'pending' check (status in ('pending', 'removed', 'dismissed')),
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  check ((status = 'pending') = (reviewed_at is null))
);

create unique index forum_reports_reporter_post_idx
  on forum_reports(reporter_id, post_id) where comment_id is null;
create unique index forum_reports_reporter_comment_idx
  on forum_reports(reporter_id, comment_id) where comment_id is not null;
create index forum_reports_queue_idx on forum_reports(status, created_at, id);
create index forum_reports_post_idx on forum_reports(post_id, comment_id);
