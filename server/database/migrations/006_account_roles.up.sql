update roles set code = 'owner', name = 'Owner' where code = 'super-admin';

-- Retired roles keep member access without gaining administrative privileges.
insert into user_roles (user_id, role_id, granted_at)
select ur.user_id, member.id, min(ur.granted_at)
from user_roles ur
join roles legacy on legacy.id = ur.role_id and legacy.code in ('expert', 'moderator')
cross join roles member
where member.code = 'member'
group by ur.user_id, member.id
on conflict (user_id, role_id) do nothing;

delete from user_roles using roles
where user_roles.role_id = roles.id and roles.code in ('expert', 'moderator');
delete from roles where code in ('expert', 'moderator');

update sessions set revoked_at = now()
from users
where sessions.user_id = users.id and sessions.revoked_at is null and users.email_verified_at is null;
