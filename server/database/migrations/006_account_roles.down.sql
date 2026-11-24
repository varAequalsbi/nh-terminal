update roles set code = 'super-admin', name = 'Super Administrator' where code = 'owner';

-- Restore the role definitions, but do not automatically regrant retired privileges.
insert into roles (id, code, name) values
  ('10000000-0000-4000-8000-000000000002', 'expert', 'Expert'),
  ('10000000-0000-4000-8000-000000000003', 'moderator', 'Moderator');
