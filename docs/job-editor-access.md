# Team job publishing

- Administrator: `/#/admin` — existing privileges and security are unchanged. The new **Team Access** panel can grant or revoke editor access by an existing Supabase Auth user's UID.
- Job editor: `/#/editor` — individual sign-in, direct publishing, editing of their own unarchived posts, and poster uploads. No deletion, restoration, subscriber access, messaging, team grants, or alert dispatch. Archive access is disabled by default and requires a separate administrator grant. Featured access is disabled by default and requires a separate administrator grant for their own postings.
- Public users: no editor access. The administrator allowlist is separate.

## Set up a team member
1. In the project's Authentication → Users dashboard, use Add user → Create new user with their individual email. Set a distinct strong initial password and confirm the address only after verifying it belongs to the intended team member.
2. Copy the new user's **User UID**. Do not use the project/database password or a service key.
3. Sign in at the website admin route, open Team Access, enter the member name and UID, then Grant Job Editor Access.
4. Privately share the editor portal link and initial password; the editor can change it from their dashboard. Do not share the administrator credentials. The website does not automatically invite or email anybody.
5. To revoke, use Remove Access in Team Access. Existing vacancies remain; database policies immediately deny editor writes even if a previous token has not expired.

Editor publication requires a current deadline, employer URL, complete fields and a verification checkbox. Server-side validation independently enforces the role, ownership, dates, duplicate detection, and poster restrictions. The automatic government collection continues administrator-only approval; outgoing job alerts remain paused. Editor upload objects are not directly deletable by editors, to prevent breaking public advertisements; failed/replaced uploads may require administrator cleanup.

## Invitation and password setup
The Supabase Authentication → URL Configuration Site URL must be `https://pakistanjobservice.com/`, with that exact HTTPS root as an allowed redirect. A valid invitation or recovery email opens the secure password setup route automatically. The user sets their own password, then signs in at `/#/editor`; a password reset never grants editor privileges. Expired or previously used links require a new recovery link. Confirm the member's Job Editor permission before asking them to sign in. On the editor login, select **Set or reset password** and request a link for the member's own email. Supabase's configured authentication email sender and rate limits still apply. No job alerts are enabled.

## Featured-job permission
In Team Access, select **Grant Featured Access** beside an existing editor. That editor can check **Mark as Featured Job** when publishing or editing their own unarchived posts. Only administrators can change the permission. **Revoke Featured Access** stops future feature/unfeature changes without removing ordinary editor access or changing existing postings.


## Archive permission
In Team Access, select **Grant Archive Access** next to an editor. They can use **Archive Job** under My Posted Jobs for their own active or expired, unarchived listings. This removes the vacancy from active listings without deleting any data. Archived jobs cannot be edited, restored, or deleted by editors; only administrators can restore them. The archive operation cannot change any job content or feature flags. **Revoke Archive Access** stops future archive operations and does not restore previously archived jobs.

## All-job management
Administrators may select **Grant All-Job Access** for an editor. This includes editing, featuring, archiving, and restoring any vacancy, including those posted by others, from the same Job Editor portal. Restoring requires a verified current vacancy and full server-side publication checks. Archived listings can be repaired before restoration. Job managers cannot permanently delete records or posters, grant permissions, access private subscriber/contact/alert data, or approve collected candidates. Revoke All-Job Access returns the member to their separately configured own-job permissions.
