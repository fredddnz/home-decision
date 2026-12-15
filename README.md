# Home Decision

**What should you check before making an offer on an Auckland home?** Enter a price, set a budget and mark the checks you have already done. Keep a private checklist and copy only the outstanding document requests for the listing agent.

**[Try an offer without signing in](https://nz-home-decision.zhengfucheng0506.chatgpt.site/)** · [Release recovery](#release-recovery) · [Read the guest tests](tests/guest.test.mjs)

**My role** · [Fucheng Zheng](https://github.com/fredddnz) · Independent project  
I directed and reviewed the AI-assisted build. I wanted buyers to try a decision before creating an account. The guest checklist runs in JavaScript, and the sign-in handoff carries only the address and offer.

[![Free home buyer checklist with the six-member team and an interactive example offer](docs/live-demo.jpg)](https://nz-home-decision.zhengfucheng0506.chatgpt.site/)

## Try it in a minute

1. Select **Start free**. Enter a nickname like “Long Bay home”, an offer of NZ$1,850,000 and an optional budget of NZ$2,000,000.
2. Tick **Building report**. Select **Copy questions** to copy the request for the record of title. Edit the offer to NZ$2,050,000. Your private next step changes while the message stays the same.
3. **Download private checklist** saves a text file with the home, offer, budget if entered, checked items and next steps. Keep it private. Ask your insurer about cover separately.
4. Select **Clear and start over** or choose **Save or compare homes** on the hosted site to continue with ChatGPT.

You can also adjust the fictional example on the home page or expand **Your home team**. Scout, Penny, Oak, Atlas, Mira and Vera offer six perspectives with scripted greetings.

![Private offer and insurance reminder alongside questions for the listing agent](docs/buyer-brief.webp)

<img src="docs/guest.webp" width="280" alt="Guest checklist showing an offer one dollar above the buyer’s budget">

## Release recovery

An address lookup worked in Node.js but failed after deployment. The hosted release was rolled back. I reviewed the failure and the change to how the app handles redirects.

- **Cause.** Cloudflare Workers did not support the redirect setting used in the local build. The fix handled redirects explicitly and rejected responses outside the 2xx range.
- **Verification.** The regression ran in the Workers runtime. In separate hosted checks, a saved assessment reopened from Cloudflare D1 and an outdated edit returned HTTP 409, protecting the newer version.

Those checks covered the hosted backend. This repository contains the public frontend. You can inspect how it [recovers from a failed account request](tests/account-recovery.test.mjs) and [discards expired drafts](tests/guest.test.mjs).

## Privacy and scope

The copy button uses fixed questions for the report and title. It excludes the home name, offer, budget and insurance question. You choose whether to send anything. Clearing the form leaves any clipboard and file copies on your device.

The guest checklist uses only your entries and simple rules. It does not check public property records, run an AI model, value a home or provide professional advice. A reload clears the form. If you choose to sign in from the checklist, the tab can restore your address and offer for ten minutes. Review those fields before saving. Budget and checkbox choices stay out of the handoff.

The hosted workspace supports two saved homes, shared buyer needs, scenarios, document extracts and follow-ups. AI document reading is optional and subject to configuration and usage limits. A personal API key may incur provider charges. The coastal image is an AI-generated illustration of a fictional home.

<a name="preview-source"></a>

## Run the public frontend

Use Node.js 22.13 or later. No package install or secrets are required.

```sh
node preview.mjs
```

Open [the local preview](http://127.0.0.1:4179/). It serves the guest interface on loopback with anonymous account responses. Use the hosted site for sign-in, storage, comparison and provider-backed features. This repository contains public browser code and a local preview server. The hosted backend, deployment credentials and buyer data are excluded.

```sh
node --test tests/*.test.mjs
```

## Implementation

- [Private checklist and agent questions](ui/buyer-brief.mjs) · [Privacy tests](tests/buyer-brief.test.mjs)
- [Guest calculations and handoff](ui/guest.mjs)
- [Interactive example](ui/offer-preview.mjs)
- [Buyer workspace](ui/property-workspace.mjs)
- [PDF page inspection](pdf-pages.mjs)
- [Property scenarios](risk-diagnostics.mjs) and [financial scenarios](monte-carlo-diagnostics.mjs)

[Third-party notices](THIRD_PARTY_NOTICES.md)
