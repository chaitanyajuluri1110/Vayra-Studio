# Upgrade Vayra V1–V4 to V5 on Cloudflare

**From V4** — V5 uses the same eight tables. Complete section 1, verify the tables, skip section 2 on an intact V4 database and continue with sections 3 and 4. Keep the existing binding names, custom routes and secrets. Saved replies are optional JSON fields. If rolling back to V4, avoid editing the profile there until you have copied the new shortcuts. Earlier code may omit these fields on save.

Keep the previous archive and export the current database first. V2 and V3 normally have the leads table and need only 0002_operations.sql. V1 usually needs 0001 followed by 0002. Never run 0000 on an existing installation. Check actual tables before applying migrations.

Use this path only for the existing Vayra Worker with a D1 database and the tables shops, chats, meters and events. If you have a static Pages site or a different schema, use the fresh standalone Worker steps in README.md with a new name and new database. Keep V1 live until you have tested that separate deployment.

## 1. Check the deployment

In Cloudflare open your existing Worker and check its DB binding. Record the exact Worker name, D1 database name and UUID, active Worker version, custom routes and other bindings. If you added custom bindings, merge them into the generated worker.json before deploying. Keep any secrets in Cloudflare. Use Node.js 24, extract the entire ZIP with hidden files and open a terminal inside Vayra.

The ZIP already has a compiled build. If you change the code, run npm run build after npm ci and before generating the Worker configuration. Replace the three uppercase placeholders with your existing values.

```sh
npm ci
npx wrangler login
npx wrangler whoami
node scripts/worker-config.mjs WORKER_NAME D1_DATABASE_UUID D1_DATABASE_NAME
npx wrangler deploy --config dist/server/worker.json --dry-run
npx wrangler d1 execute DB --remote --config dist/server/worker.json --command "SELECT name FROM sqlite_master WHERE type='table'"
```

Confirm the intended account, DB binding and existing tables before proceeding. Keep your backup private. Choose a new output filename for every backup and keep it outside this project.

```sh
npx wrangler d1 export DB --remote --config dist/server/worker.json --output ../vayra-before-v5.sql
```

## 2. Upgrade the database

After a successful backup, run this command once if the leads table is absent. It adds leads and an index. Never rerun 0000 on your V1 database. If you already have a leads table, verify it matches drizzle/0001_lumpy_nightshade.sql before skipping this step. Stop on a schema mismatch.

```sh
npx wrangler d1 execute DB --remote --config dist/server/worker.json --file drizzle/0001_lumpy_nightshade.sql
```

After verifying the leads table, add the V4 versions, shifts and activity tables. Apply once only if all three are absent. If they already exist, compare them and their indexes to the migration. Stop if there is a partial match.

```sh
npx wrangler d1 execute DB --remote --config dist/server/worker.json --file drizzle/0002_operations.sql
npx wrangler d1 execute DB --remote --config dist/server/worker.json --command "SELECT name FROM sqlite_master WHERE type='table'"
```

Verify shops, chats, meters, events, leads, versions, shifts and activity are present.

## 3. Release

Review the generated Worker name and DB UUID again. This command replaces the active code at that Worker.

```sh
npx wrangler deploy --config dist/server/worker.json
```

Verify VAYRA_PASSWORD and SARVAM_API_KEY in Worker settings. Keep existing values. For a missing secret, use the matching command below and paste the value only into its hidden prompt. Use a random ASCII owner password of at least 20 characters. Without Sarvam, chat rules and device speech are available. A configured API key can incur provider charges for visitors, including the sample site.

```sh
npx wrangler secret put VAYRA_PASSWORD --config dist/server/worker.json
npx wrangler secret put SARVAM_API_KEY --config dist/server/worker.json
```

## 4. Verify before sharing

- Sign in at / and verify an existing profile and its inbox. Keep the existing embed snippet when the origin and shop ID are unchanged.
- Select Overview → Try reply assist. Type /hours, insert and edit a draft, and send it to the practice chat. Check that Private note hides suggestions.
- Run checks in Overview. Verify the role restrictions in a separate browser, revoke access and confirm that the desk stops refreshing.
- Open /demo and try the sample callback flow in README.md. Reload the owner studio and choose the newly created Forma Living sample if you have existing profiles.
- Test the widget on the real host over HTTPS. Test mic permission, playback, a voice interruption, language switching and the human handoff on target phones.
- To revert the app, roll back to the recorded Worker version through Cloudflare. Keep the additive tables so saved revisions, shifts and callbacks survive. Revoke issued shifts before rollback. Avoid restoring an older database over newer customer records.

## Optional vector search

V5 works with the original DB binding. The optional AI and VAYRA_INDEX bindings are documented in README.md. To retain a configured index in subsequent releases, pass its name as the fourth argument to scripts/worker-config.mjs. Never run the fresh database setup on a working V1, V2 or V3 deployment.
