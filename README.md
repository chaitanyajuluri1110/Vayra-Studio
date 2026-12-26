# Vayra-Studio
Vayra Studio is a no-code AI platform that empowers businesses to create multilingual voice and chat assistants powered by Sarvam AI. Easily configure business knowledge, personalize agents, and embed intelligent customer support into websites using Cloudflare's scalable infrastructure.
# Vayra Studio

Vayra Studio is a multilingual AI receptionist for small and medium businesses. It helps an owner create a grounded business assistant, test it by text or voice, hand serious conversations to staff, and embed the assistant on a website.

The included demo business, **Forma Living**, is fictional and clearly intended for testing.

## Problem statement

Businesses often lack staff to answer repetitive questions about hours, delivery, products, prices and availability. Generic chatbots may invent answers or expose private business configuration.

## Proposed solution

Vayra provides an owner workspace backed by Cloudflare D1, deterministic business-grounded replies, Sarvam AI classification and speech, staff handoff, and an embeddable customer widget. Business data and conversations are isolated by workspace.

## Key features

- Business profile, catalogue, FAQs and discount configuration
- English, Hinglish, Tenglish, Hindi and Telugu replies
- Sarvam Saaras v4 transcription and Bulbul v4 Flash text-to-speech
- Turn-based browser voice with microphone cleanup and text fallback
- Staff inbox, WhatsApp adapter, and staff/AI handoff
- Public website widget and copyable embed snippet
- D1 persistence, optimistic revisions and usage limits

## Technology stack

- React 19 and Vinext on Cloudflare Workers
- Cloudflare D1/SQLite
- Sarvam AI chat, speech-to-text and text-to-speech APIs
- Zod, Drizzle, Papa Parse and Lucide

## Start locally

Use Node 24 with npm. Extract the whole archive including the hidden .openai directory. Run these commands from the project root.

```sh
npm ci
npm run check
npm test
npm run build
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_abnormal_power_pack.sql
npm run dev
```

Open the printed local URL. The public hackathon demo uses shared workspace data and does not require a password. Avoid entering private customer data.

Copy `.dev.vars.example` to `.dev.vars` if you want optional local secrets.

## Environment variables and secrets

| Variable | Required | Purpose |
|---|---:|---|
| `SARVAM_API_KEY` | Optional | Server-side chat, transcription and speech |
| `WA_APP_SECRET` | WhatsApp only | HMAC verification |
| `WA_VERIFY_TOKEN` | WhatsApp only | Meta webhook verification |
| `WA_TOKEN` | WhatsApp only | Graph API send token |
| `WA_PHONE_ID` | WhatsApp only | Incoming and outgoing phone-number ID |
| `WA_VERSION` | WhatsApp only | Supported Graph API version such as `v23.0` |
| `WA_WORKSPACE` | WhatsApp only | Public D1 workspace UUID |

Never put a secret in `.env*` files that are committed to Git or in frontend environment variables.

## Two-minute demo

1. Choose Teach Mira, use the example, review all extracted values and approve. Try updating hours or availability. Review any inferred date, product, service area or number before approval.
2. Ask "Hyderabad ki delivery unda?", "Sofas under 30k", "Discount hai kya?" and "Teach me Java". Try the language selector to pin a reply style.
3. Choose Website and enable the widget if needed. Open Try on sample website. Close the widget and click Chat or talk to reopen. Voice call uses a browser microphone and speaker. End returns to the same transcript.
4. Ask for a human or request a discount above the limit. Open Inbox in the owner tab. Reply as staff, then resume AI. The visitor must keep the page open to see incoming replies.
5. Use the workspace menu to add an unrelated business. Check the Knowledge tab. Import a CSV with name, price (whole rupees) and available (yes or no). Review the draft before saving. Up to 80 products and 30 FAQs per workspace.

## Speech and model access

Device mode uses deterministic rules plus browser recognition and synthesis where available. Browser speech may transmit audio to the browser provider. Language support and mic access vary. Choose a specific language for device dictation if Auto detect misses it. Keyboard dictation remains available.

Set SARVAM_API_KEY as a Worker secret for visitors, WhatsApp and the studio. A temporary key entered in Studio only applies to that owner tab. It is transmitted to the backend, never saved in the database. Sarvam charges can apply. Audio and questions are sent to Sarvam for connected features. Respect your customers’ privacy, explain processing before recording and follow your applicable consent and retention requirements.

- Saaras v4 converts recorded audio into mixed-script text. The voice screen uses short utterances with pause detection and a 29-second maximum. Bulbul v4 Flash speaks replies. It is a turn-based browser conversation. It does not dial a phone number.
- Sarvam 105B drafts structured owner updates and classifies ambiguous requests into an allowlisted intent. It cannot author arbitrary customer replies or modify the business. Unrecognised or unavailable model results fall back to rules.
- Replies use templates for English, Hindi, Telugu, Hinglish and Tenglish. Owner-provided names, policies and FAQ text may remain in their original language. The template matcher is heuristic. Test wording, named products, speech and accents for each deployment.
- Hours, delivery and price ceilings use stored business data. Offers expire in IST. Bookings, purchases, disputes and refunds require staff. No payments are processed. The staff inbox is a chat handoff, not live voice transfer.

## Public deployment

This build is configured for open demo access. Anyone can open the Studio and the included Forma Living demo. There is no password. This is suitable only for a controlled hackathon demonstration, not a private multi-tenant SaaS deployment.

1. Run npm ci and npm run build. Authenticate with npx wrangler login and run npx wrangler d1 create vayra-pilot-db.
2. Prepare Wrangler config after every build and apply migrations to the intended D1 database.
3. Set `SARVAM_API_KEY` as a secret if live AI, transcription and speech are required.

```sh
node scripts/worker-config.mjs vayra-pilot YOUR_D1_DATABASE_ID
npx wrangler d1 migrations apply DB --remote --config dist/server/worker.json
npx wrangler deploy --config dist/server/worker.json
npx wrangler secret put SARVAM_API_KEY --config dist/server/worker.json
```

Open the HTTPS deployment, sign in, enable Website and copy the generated script into the host site's HTML before the closing body tag. The script loads the iframe on demand. The host must permit the script and frame origins in its content security policy and delegate the microphone permission to the iframe origin. A strict host style policy can also restrict launcher styles. Test on real iOS and Android devices. Do not copy a private preview URL into a public site.

## WhatsApp adapter

The optional endpoint is /api/whatsapp on a public HTTPS deployment. Configure WA_APP_SECRET, WA_VERIFY_TOKEN, WA_TOKEN, WA_PHONE_ID, WA_VERSION (a supported Graph API version in vNN.N format), and WA_WORKSPACE (from the Website tab). Use Worker secrets. Configure the Meta webhook verification challenge and subscribe to messages. The adapter verifies raw-body HMAC, filters the phone ID, suppresses duplicate IDs and handles typed questions and short supported voice notes with text replies. Only one number maps to one workspace per deployment. Operator replies require an open 24-hour window. No templates, campaigns, PSTN or WhatsApp voice calls are enabled. Validate with a Meta test number before real traffic.

## Architecture and pilot limits

React + Vinext on Cloudflare Workers, D1 SQL, Zod, Papa Parse, Lucide and Inter. All scripts, launcher styles, fonts and motion graphics are served locally. SQL uses parameter binding and revision checks. The widget uses a per-tab random visitor credential in session storage. Only a hash forms the room ID. Do not share session values. The shop ID in the snippet is public. Enabling the widget allows anyone with its ID to ask questions. Never store private facts in approved replies.

Agent decisions are in lib/business.ts, integration contracts in lib/provider.ts and lib/whatsapp.ts, storage in lib/store.ts, channels in app/api, and the embed loader in public/vayra.js. Tests use an in-memory SQLite adapter and simulated provider responses.

The most recent 60 transcript entries per thread are retained. Usage and inbox display the latest 50 threads. Older threads can remain in storage. No audio is persisted by the application. Rate controls cap guest and WhatsApp paid requests at 200 per workspace over a 24-hour window. Studio has 300 per owner. These count calls, not tokens or money. Scale with an indexed thread summary table, paginated inbox, explicit retention jobs, per-tenant spending limits and a durable message queue with retry reconciliation. Add abuse controls at the edge, monitoring, custom domain restrictions, opt-in analytics, multi-user roles, invoicing and subscription enforcement before a public SaaS launch. The webhook currently processes inline. Failed sends and simultaneous inbound messages need operator supervision. Verify provider access, opt-in, costs, cross-origin embedding and end-to-end audio prior to customer onboarding.

## Integration references

- https://docs.sarvam.ai/voice-agents/overview
- https://docs.sarvam.ai/api
- https://github.com/sarvamai/skills
- https://github.com/fbsamples/whatsapp-api-examples

## Cloudflare deployment commands

Do not deploy or create remote resources until you authorize it. The placeholder in local/build configuration is not a real D1 database ID.

Run from the project root:

```sh
npm ci
npm run check
npm test
npm run lint
npm run build
npx wrangler login
npx wrangler d1 create vayra-pilot-db
npm run db:migrate:local
```

After the D1 create command, copy the returned database ID. Replace `WORKER_NAME` and `DATABASE_ID` as actual values:

```sh
npm run deploy:prepare -- WORKER_NAME DATABASE_ID
npx wrangler d1 migrations apply DB --remote --config dist/server/worker.json
npx wrangler secret put SARVAM_API_KEY --config dist/server/worker.json
npx wrangler deploy --config dist/server/worker.json
npx wrangler tail --config dist/server/worker.json
```

The remote migration command applies `drizzle/0000_abnormal_power_pack.sql` once and does not destroy existing rows.

## Cloudflare Git-based deployment

- Root directory: `Vayra` (if the repository root contains this project folder)
- Build command: `npm ci && npm run build`
- Deploy command: `npx wrangler deploy --config dist/server/worker.json`
- D1 binding: `DB`
- Framework: Vinext/Vite on Cloudflare Workers

Generate `dist/server/worker.json` before a Git deployment, using a real D1 database ID. Store `SARVAM_API_KEY` with the Cloudflare Worker Secrets UI or `wrangler secret put`. The public demo has no login password.

## GitHub upload

```sh
git init
git add .
git commit -m "Prepare Vayra Studio for Cloudflare"
git remote add origin <GITHUB_REPOSITORY_URL>
git branch -M main
git push -u origin main
```

