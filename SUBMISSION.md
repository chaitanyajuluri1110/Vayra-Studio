# Vayra Studio

## One-line description

Vayra Studio gives small businesses a grounded, multilingual AI receptionist that can chat, speak and hand off customers to staff.

## Short hackathon description

Vayra lets a business configure its profile and approved knowledge, test it through text or voice, and embed a customer assistant on its website. Sarvam AI provides multilingual speech and chat capabilities while the application keeps replies anchored to stored business facts.

## Detailed problem statement

Small and medium businesses lose sales and staff time answering routine questions across phone, website and messaging channels. Generic assistants can invent prices or policies and often require technical setup.

## Solution and innovation

Vayra combines a no-code owner workspace with deterministic grounding, a small D1-backed knowledge base, Sarvam speech capabilities, staff handoff and an embeddable widget. Serious requests and uncertain answers escalate rather than inventing a commitment.

## How Sarvam AI is integrated

- Saaras v4 transcribes uploaded voice recordings.
- Bulbul v4 Flash generates multilingual base64 MP3 audio in the voice interface.
- Sarvam 105B assists owner data extraction and ambiguous request classification.
- Customer replies remain template-grounded and do not use the external model to author arbitrary answers.

## Business impact

Vayra can reduce repetitive reception work, provide consistent opening hours and catalogue answers, and route bookings, complaints and discounts to staff. A public widget can increase availability without hiring additional staff.

## Scalability and cost efficiency

The pilot uses parameter-bound D1 queries, a 60-message transcript cap, local rule matching before optional AI classification, and D1 usage counters. Production scale should add D1 indexes, pagination, tenant limits, observability and durable processing for the optional WhatsApp webhook.

## Demonstration steps

1. Open the public Studio. No password or account is required.
2. Choose the fictional Forma Living workspace and review its catalogue, hours and FAQs.
3. Ask "Hyderabad ki delivery unda?", "Sofas under 30k", "Discount hai kya?" and "Teach me Java".
4. Switch to Hindi or Telugu and test voice dictation or text fallback.
5. Ask for a human or place an order, then open Inbox and reply as staff.
6. Open Website, enable the widget and test the sample website.

## Repository

GitHub repository URL: `<GITHUB_REPOSITORY_URL>`

## Deployment

Live deployment URL: `<CLOUDFLARE_DEPLOYMENT_URL>`
