# Vayra Studio V5

**Existing Cloudflare deployment** — read [UPGRADE.md](UPGRADE.md) first. The standalone archive includes the compiled Worker and assets plus the full source. This is a Worker with a D1 binding. Uploading only the static client will leave chat and leads disconnected.

Multilingual AI receptionist pilot for small businesses. The managed preview is owner-only. The standalone ZIP can be deployed separately. Its owner workspace is password protected and its visitor endpoint is independent. The starter app includes three fictional demo businesses.

## V5 reply assist

Open Overview → Try reply assist to create a studio-only chat assigned to the owner. It is saved in the inbox and never contacts a customer. In a real conversation choose Inbox → Take over. Support shifts open /desk. Reviewers have read access only.

- Type a prefix such as “Hi, del” or a shortcut like /hours, /delivery, /thanks or /Luna. Use the arrows or Alt + Up/Down for alternatives. Choose Insert or press Tab after typing. Undo restores the previous draft. Press Escape to disable assistance and use the Reply assist button to re-enable it.
- Review and edit the draft before sending. Enter sends a normal reply. Shift + Enter inserts a line break. Enter on a matching slash shortcut inserts it into the draft. The send button stays disabled for unexpanded shortcuts. New messages require draft review. If the business has changed, refresh suggestions and verify the new terms.
- Add up to 20 shared shortcuts under Knowledge → Saved staff replies. They are part of the versioned business profile. Keep secrets and personal data out. Drafts are held in the current inbox tab and can be lost on navigation or reload.
- The assigned responder gets a ranked set of answers using the latest question, local conversation engine, catalogue, FAQs and templates. The browser filters this set as you type. Keystrokes never trigger a model request. Private notes use a separate field and stay out of suggestions. The customer never sees a suggestion unless staff sends it.
- With a Sarvam key, Ask Sarvam lets the engine use translation or a model for eligible questions. The action can share a filtered customer question, recent conversational context and relevant business data with Sarvam. It shares the customer allowance, including translation. The model can select approved evidence. Local answers remain available when there is no model match. Check all amounts, names and commitments before sending.
- Try “Luna price entha”, “rendu teesukunte entha”, “delivery eppudu” and “sare” in sequence on Forma Living. Voice mode shortens basic product answers and reads supported prices as rupees. “Can you repeat that?” reuses a recent eligible answer within five minutes. The browser can reuse the last generated voice clip up to 1 MiB for two minutes in the same chat. Ending the call clears the clip. A repeat can reflect an earlier price. Ask a new price question to refresh.
- Run npm test, npm run build, then node scripts/test-desk.cjs from this folder after npm ci. The last command runs the actual Worker routes in Miniflare using an isolated in-memory database. It checks practice mode, visitor polling, duplicate suppression, shift access, takeovers, suggestions, private notes, staff replies and revocation.

## V5 operator walkthrough

1. Open Overview → Quality and run the checks. Add up to ten saved question and expected phrase pairs in Knowledge. This runs the local engine in the browser. A pass checks the specified phrase or routing outcome only. Check the live provider and voice separately.
2. Try the Forma Living demo. Ask “Compare Luna and Aria”, “Which one seats three?”, “How wide is it?” and “What’s the total for 2?” in order. Expect Aria, 215 cm and ₹73,800. Ask for a human. The chat should appear in the owner inbox. Private notes stay out of the visitor view and the model context. Resume AI explicitly when finished.
3. On the standalone deployment, an owner can create a one-use code in Overview → Team. Send it privately to one trusted teammate who opens /desk directly over HTTPS. A code expires after 15 minutes. The resulting browser session lasts eight hours. Reviewers can see customer transcripts, contact identifiers and notes. Responders can also claim, flag, annotate and reply. Only the owner can delete chats or edit settings. A shared browser has one active shift cookie at a time. End access with Revoke or sign out of the desk. An expired assignment can be claimed by a new responder. Use an independent browser profile for staff. The private preview still requires its platform account.
4. Test taking over a chat from two browser profiles. Only one claim at a given revision should succeed. Inbox loads 20 rows at a time and searches transcript text and room IDs. The overview shows the latest update day per web or WhatsApp thread in UTC. A 15-minute warning is a queue indicator. It does not measure contractual response time.
5. Save edited knowledge and review the previous version under Overview → Versions. Compare and run checks before saving. The last twelve previous profiles are available. This includes voice, widget and allowance settings. Rebuild a changed semantic index after restoring. The last 60 activity events are visible. Events are written separately from changes and are not a tamper-proof compliance record.
6. Set the customer Sarvam allowance under Knowledge. The default of 200 shares a 24-hour window between web visitors and WhatsApp. Pause stops new customer Sarvam requests. Existing speech streams may finish. Local answers and staff handoff remain available. Studio, Workers AI, Vectorize, network usage and messaging fees are separate. A speech session can vary in duration and cost. The Studio playback timer measures final transcript submission to first browser playback of streamed audio, excluding transcription and microphone setup.

## Start locally

Use Node 24 with npm. Extract the whole archive including the hidden .openai directory. Run these commands from the project root.

```sh
npm ci
npm run check
npm test
npm run build
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_abnormal_power_pack.sql
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_lumpy_nightshade.sql
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_operations.sql
npm run dev
```

Open the printed local URL. Never expose the development server publicly. In development there is a shared local owner when no password is set. For local testing put optional secrets in .dev.vars and restart. Avoid entering customer data while testing.

## Try V5

- Open /demo and switch among Forma Living, Daybreak Café and Rosa Studio. Follow View storefront to ask about an item. The product button writes an editable question and waits for Send. The demos and storefront use a shared session per business in the same tab.
- Try “A sofa for three people”, “Anything cheaper?”, “Where can I park?” and “Do you deliver to Pune?” in Forma. At Daybreak ask “Can I bring a dog?” and “How much is oat milk?”. In Rosa try “Wheelchair access?” and “Can I book a haircut?”. Existing V2 sample data is preserved. New notes and imagery are seeded only for newly created samples.
- Under Knowledge, edit public Business knowledge one policy per line. Keep exceptions on the same line. Test knowledge search previews matching passages from your draft. Save to use the changes for customers. Never add internal instructions, private customer details or secrets.
- From Voice studio select a language and speaker, test a phrase and save. Live samples need a connected key. The catalogue has 261 speaker IDs across 11 speech languages. Provider availability may change. For another language, use the text channel. There are 23 language codes plus Hinglish and Tenglish reply styles. For languages with shared scripts use the selector. Without Sarvam the five built-in styles have limited rules and untranslated business facts.
- In Insights, review languages, staff requests, callback win rate and unanswered questions. Draft FAQ requires owner review and saving. Leads supports preferred times in India and tentative .ics reminders with a 10-minute alert. Import reminders into your calendar. There is no live availability sync, confirmed scheduling or automated outreach.

## How answers work

Direct answers use approved structured data, local business rules and templates. No chat model call is needed for a typical price, quantity, opening hours or handoff. Some templates and category words are hand-written. The demo businesses have fictional data.

For uncertain questions, lib/retrieval.ts runs lexical BM25 on the current business’s approved notes, product details, FAQs and store information. Up to five matching passages go to the Sarvam 105B resolver with the question, previous product, product names and FAQ titles. The model can classify intent or compose an extractive response from up to two cited passages. The server checks the IDs and the entire proposed text against the retrieved bodies before use. Evidence checks happen before translation. This is constrained retrieval-augmented generation without a vector database. It cannot guarantee relevance or perfect translation. With no key or a failed provider request, a strong local search match may answer directly. Otherwise the assistant asks for clarification or routes to staff. The server does not automatically publish scraped text or learn customer claims.

Inspect the source indicator in the studio. For example add a note “Loaner umbrellas are at reception. Return them by closing time.” Save, start a new chat and ask “Loaner umbrellas?”. Edit the note, save again, and repeat in another chat. Source numbers refer to the note lines at answer time.

## Callback walkthrough

Open /demo with fictional data. Ask “Show me sofas under 40k” and then “the second one”. Ask “anything cheaper?” and check that only the less expensive sofa appears. Tap Enquire, give sample details and consent, then send. In the owner studio select Forma Living and Leads. Refresh, inspect the conversation, set a stage and export the filtered CSV. Callbacks are requests for staff, with no automatic phone calls or confirmed appointments. The most recent 200 are visible. Removing a lead and deleting a chat are separate actions.

The sample workspace is enabled by default. Treat its catalogue, instructions and replies as public on a standalone deployment. Keep it fictional. Create a separate business for real use. Set VAYRA_DEMO to off on the standalone Worker to disable public demo access. Disable each sample widget from Website as well.

Use Teach to scan a public HTTPS URL or upload a TXT, Markdown or HTML file up to 500 KB. The scanner reads up to three public HTML pages on the same origin, including supported structured INR products and FAQs. It skips redirects and cannot render JavaScript-only content. Use the final URL without query parameters. Only import information you have permission to use. Review the resulting draft, remove confidential information and correct prices and stock before approving. A connected Sarvam account may receive the draft text when training. Product photos use external HTTPS image URLs and load from those hosts in visitors’ browsers.

## More demo scenarios

1. Choose Teach Mira, use the example, review all extracted values and approve. Try updating hours or availability. Review any inferred date, product, service area or number before approval.
2. Ask "Hyderabad ki delivery unda?", "Sofas under 30k", "Discount hai kya?" and "Teach me Java". Try the language selector to pin a reply style.
3. Choose Website and enable the widget if needed. Open Try on sample website. Close the widget and click Chat or talk to reopen. Voice call uses a browser microphone and speaker. End returns to the same transcript.
4. Ask for a human or request a discount above the limit. Open Inbox in the owner tab. Reply as staff, then resume AI. The visitor must keep the page open to see incoming replies.
5. Use the workspace menu to add an unrelated business. Check the Knowledge tab. Import a CSV with name, price (whole rupees) and available (yes or no). Review the draft before saving. Up to 80 products and 30 FAQs per workspace.

## Speech and model access

Device mode uses deterministic rules plus browser recognition and synthesis where available. Browser speech may transmit audio to the browser provider. Language support and mic access vary. Choose a specific language for device dictation if Auto detect misses it. Keyboard dictation remains available.

Set SARVAM_API_KEY as a Worker secret for visitors, WhatsApp and the studio. A temporary key entered in Studio only applies to that owner tab. It is transmitted to the backend, never saved in the database. Sarvam charges can apply. Audio and questions are sent to Sarvam for connected features. Respect your customers’ privacy, explain processing before recording and follow your applicable consent and retention requirements.

- Saaras v4 converts recorded audio into mixed-script text. With a server key and supported browser, the microphone streams short turns via a single-use WebSocket ticket and shows partial transcriptions. Recorded voice notes provide a fallback. Bulbul v4 Flash streams reply audio with buffered playback on unsupported devices. A voice session reuses the stream for multiple turns within a time and audio limit. Pause detection is targeted at 480 ms in streaming mode and about 640 ms in recorded mode. These are silence thresholds, not measured reply speeds. Tap to interrupt or optionally enable Speak to interrupt with headphones. The latter detects energy on device and may react to noise. It is a turn-based browser conversation. It does not dial a phone number.
- Sarvam 105B drafts structured owner updates and classifies ambiguous requests into an allowlisted intent. It can assemble cited replies from approved passages. Customer chat cannot modify the business. Unrecognised or unavailable model results fall back to rules.
- Local replies use templates for English, Hindi, Telugu, Hinglish and Tenglish. Owner-provided names, policies and FAQ text may remain in their original language. The template matcher is heuristic. Test wording, named products, speech and accents for each deployment.
- Hours, delivery and price ceilings use stored business data. Offers expire in IST. Bookings, purchases, disputes and refunds require staff. No payments are processed. The staff inbox is a chat handoff, not live voice transfer.

## Standalone pilot deployment

The standalone archive is intended for one trusted operator managing multiple businesses. For self-service SaaS replace the operator password with a verified identity provider and tenant memberships. Never expose tenant data to another business. Keep the standalone flag in .openai/hosting.json. The managed site separately uses its platform identity.

1. Run npm ci and npm run build. Sign in with npx wrangler login and run npx wrangler d1 create vayra-pilot-db. Choose a unique Worker name and replace the database ID placeholder below. The database should have the same name plus -db.
2. Prepare Wrangler config after every build. Apply the migrations to your intended D1 database. Deploy the Worker. It denies standalone owner access until the password secret exists.
3. Set VAYRA_PASSWORD to a unique random ASCII password of at least 20 characters. Never put it in the widget or frontend. Set SARVAM_API_KEY separately if required.

```sh
node scripts/worker-config.mjs vayra-pilot YOUR_D1_DATABASE_ID
npx wrangler d1 execute DB --remote --config dist/server/worker.json --file drizzle/0000_abnormal_power_pack.sql
npx wrangler d1 execute DB --remote --config dist/server/worker.json --file drizzle/0001_lumpy_nightshade.sql
npx wrangler d1 execute DB --remote --config dist/server/worker.json --file drizzle/0002_operations.sql
npx wrangler deploy --config dist/server/worker.json
npx wrangler secret put VAYRA_PASSWORD --config dist/server/worker.json
npx wrangler secret put SARVAM_API_KEY --config dist/server/worker.json
```

Open the HTTPS deployment, sign in, enable Website and copy the generated script into the host site's HTML before the closing body tag. The script loads the iframe on demand. The host must permit the script and frame origins in its content security policy and delegate the microphone permission to the iframe origin. A strict host style policy can also restrict launcher styles. Test on real iOS and Android devices. Do not copy a private preview URL into a public site.

## WhatsApp adapter

The optional endpoint is /api/whatsapp on a public HTTPS deployment. Configure WA_APP_SECRET, WA_VERIFY_TOKEN, WA_TOKEN, WA_PHONE_ID, WA_VERSION (a supported Graph API version in vNN.N format), and WA_WORKSPACE (from the Website tab). Use Worker secrets. Configure the Meta webhook verification challenge and subscribe to messages. The adapter verifies raw-body HMAC, filters the phone ID, suppresses duplicate IDs and handles typed questions and short supported voice notes with text replies. Only one number maps to one workspace per deployment. Operator replies require an open 24-hour window. No templates, campaigns, PSTN or WhatsApp voice calls are enabled. Validate with a Meta test number before real traffic.

## Architecture and pilot limits

React + Vinext on Cloudflare Workers, D1 SQL, Zod, Papa Parse, Lucide and Inter. All scripts, launcher styles, fonts and motion graphics are served locally. SQL uses parameter binding and revision checks. The widget uses a per-tab random visitor credential in session storage. Only a hash forms the room ID. Do not share session values. The shop ID in the snippet is public. Enabling the widget allows anyone with its ID to ask questions. Never store private facts in approved replies.

Agent decisions are in lib/business.ts, integration contracts in lib/provider.ts and lib/whatsapp.ts, storage in lib/store.ts, channels in app/api, and the embed loader in public/vayra.js. Tests use an in-memory SQLite adapter and simulated provider responses.

The most recent 60 transcript entries per thread are retained. Insights samples the latest 50 threads. The inbox paginates across older chats. Older threads can remain in storage. No audio is persisted by the application. Rate controls cap guest and WhatsApp paid requests at 200 per workspace over a 24-hour window. Studio has 300 per owner. These count calls, not tokens or money. Scale with an indexed thread summary table, explicit retention jobs, per-tenant currency limits and a durable message queue with retry reconciliation. Add abuse controls at the edge, monitoring, custom domain restrictions, opt-in analytics, permanent user identities and MFA, invoicing and subscription enforcement before a public SaaS launch. Session, lead, activity and conversation records require an explicit retention policy and cleanup job. Search and overview aggregations use JSON queries and should be load-tested at target volume. Chat retries use a request identifier while the message remains in retained history. Concurrent requests can still incur duplicate upstream work. The webhook currently processes inline. Failed sends and simultaneous inbound messages need operator supervision. Verify provider access, opt-in, costs, cross-origin embedding and end-to-end audio prior to customer onboarding.

## Integration references

- https://docs.sarvam.ai/voice-agents/overview
- https://docs.sarvam.ai/api
- https://github.com/sarvamai/skills
- https://github.com/fbsamples/whatsapp-api-examples


## V5 agent and cost controls

The assistant uses one scoped workspace per request. The model can request one read-only tool via Sarvam native function calling. The server resolves lookup_product, read_policy and read_faq against the owner's current approved record. It validates each argument, refuses bulk calls and renders the result itself. There is no payment, database query, order-write or outbound calling tool. Never store secrets or internal instructions in approved data.

A thread remembers the selected product, shortlist, category, most recent price limit and language. “Chairs in the same budget” and “What was my budget?” reuse these details. “Clear memory” resets working context. It does not delete the transcript. Preferences expire after 30 minutes idle. The model sees up to six previous entries clipped to 200 characters each, plus structured preferences, product names, FAQ titles and up to five passages. This is a character window, not a token guarantee. Staff and blocked exchanges are excluded from the recent context. Redaction of phone numbers and email addresses is best effort. Translation and speech process original input. Never request passwords, financial information or personal documents through the widget.

Confidence labels describe the answer path, not a probability. Direct means a structured match, matched means retrieval or model-assisted, low means uncertainty, blocked means declined, and staff means human review. Low-confidence website answers highlight the callback form. A customer must explicitly submit contact details and consent. Two consecutive unknown questions pause AI for staff. Inspect recent calls and unanswered questions in Insights. Counts are operational estimates. Provider invoices are authoritative.

For the least expensive pilot start with D1, local search and one server Sarvam key. Only augment weak matches where needed. Exact catalogue and policy questions usually need no model request in English. Translation, transcription and speech can still incur charges. Use one phrase to compare voices. Identical replays in the same editor use cached audio. The local test command below measures reply logic only. For production measure end-of-speech to audible response on real hardware, as well as HTTP p50/p95, failure rate, cost per resolved question and staff handoff rate.

~~~sh
node --import tsx scripts/benchmark.ts
~~~

## Optional multilingual vector search on the standalone Worker

This option needs Cloudflare Workers AI, a dedicated Vectorize index and SARVAM_API_KEY for visitor queries. It is off by default. Check account eligibility and pricing before enabling. Approved passages and ambiguous customer text may be processed by Cloudflare. Do not put these bindings on a public demo unless you intend to allow usage. Preserve your other custom bindings when regenerating worker.json. For an existing Worker follow UPGRADE.md first. Replace each placeholder. Use the index creation command only once.

~~~sh
npx wrangler vectorize create vayra-knowledge --dimensions=1024 --metric=cosine
node scripts/worker-config.mjs WORKER_NAME D1_DATABASE_UUID D1_DATABASE_NAME vayra-knowledge
npx wrangler deploy --config dist/server/worker.json --dry-run
npx wrangler deploy --config dist/server/worker.json
~~~

In Insights choose Index saved knowledge. Reindex after changing business content. This embeds up to 160 passages in batches with @cf/baai/bge-m3. Unchanged submissions are skipped. Indexing is asynchronous. Only results matching the shop namespace, scoped ID and current knowledge fingerprint are accepted. Stale records cannot supply reply text. Shortening the corpus may leave unused embeddings in storage. Remove the dedicated index when retiring the deployment.

If lexical retrieval is weak, the server gives semantic search up to one second to supplement it before using the local candidates. The timeout limits waiting and cannot cancel provider billing. The initial similarity cutoff of 0.55 is a candidate filter, not a confidence estimate. Tune against labelled questions. The model must still select approved evidence. A per-isolate cache holds up to 128 sets of numeric references for two minutes under hashed tenant, question and knowledge keys. The index operation is capped at six attempts per workspace per 24 hours. Search has a separate 200-attempt daily allowance. Remove the fourth config argument and redeploy without vector bindings to return to local retrieval.

Check the cutover using “Where can I park?”, “Do you have space for my vehicle?” and a deliberately unsupported question. Inspect the source and response in Studio. Run the suite before each release. The automated tools, embeddings and audio tests use simulations. Before accepting paying businesses, test real API credentials, real microphone permissions, provider quotas and concurrent traffic on staging.
