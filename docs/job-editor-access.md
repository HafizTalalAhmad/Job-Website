# Team job publishing

- Administrator: `/#/admin` — existing privileges and security are unchanged. The new **Team Access** panel can grant or revoke editor access by an existing Supabase Auth user's UID.
- Job editor: `/#/editor` — individual sign-in, direct publishing, editing of their own unarchived posts, and poster uploads. No deletion, archiving, featured controls, subscriber access, messaging, team grants, or alert dispatch.
- Public users: no editor access. The administrator allowlist is separate.

## Set up a team member
1. In the project's Authentication → Users dashboard, use Add user → Create new user with their individual email. Set a distinct strong initial password and confirm the address only after verifying it belongs to the intended team member.
2. Copy the new user's **User UID**. Do not use the project/database password or a service key.
3. Sign in at the website admin route, open Team Access, enter the member name and UID, then Grant Job Editor Access.
4. Privately share the editor portal link and initial password; the editor can change it from their dashboard. Do not share the administrator credentials. The website does not automatically invite or email anybody.
5. To revoke, use Remove Access in Team Access. Existing vacancies remain; database policies immediately deny editor writes even if a previous token has not expired.

Editor publication requires a current deadline, employer URL, complete fields and a verification checkbox. Server-side validation independently enforces the role, ownership, dates, duplicate detection, and poster restrictions. The automatic government collection continues administrator-only approval; outgoing job alerts remain paused. Editor upload objects are not directly deletable by editors, to prevent breaking public advertisements; failed/replaced uploads may require administrator cleanup.
