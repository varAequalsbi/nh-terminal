drop index conversation_participants_user_idx;
alter table conversations drop column direct_user_low, drop column direct_user_high;
