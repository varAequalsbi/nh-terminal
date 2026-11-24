alter table conversations
  add column direct_user_low uuid references users(id),
  add column direct_user_high uuid references users(id),
  add constraint conversations_direct_pair_check check (
    (direct_user_low is null and direct_user_high is null)
    or (kind = 'direct' and direct_user_low is not null and direct_user_high is not null and direct_user_low < direct_user_high)
  ),
  add constraint conversations_direct_pair_unique unique (direct_user_low, direct_user_high);

-- Reuse the oldest existing direct conversation for each pair.
with pairs as (
  select c.id, c.created_at, array_agg(cp.user_id order by cp.user_id) as members
  from conversations c join conversation_participants cp on cp.conversation_id = c.id
  where c.kind = 'direct'
  group by c.id
  having count(*) = 2
), oldest as (
  select distinct on (members) id, members from pairs order by members, created_at, id
)
update conversations c
set direct_user_low = oldest.members[1], direct_user_high = oldest.members[2]
from oldest where c.id = oldest.id;

create index conversation_participants_user_idx on conversation_participants(user_id, conversation_id);
