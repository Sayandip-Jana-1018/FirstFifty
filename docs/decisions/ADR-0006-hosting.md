# ADR-0006: Portable self-hosting on k3s, free tier first, paid VPS at launch

- Status: Accepted (29 Nov 2026; proposed 24 Nov 2026)
- Date: 2026-11-29
- Deciders: Sayandip (money), Claude (engineering)

## Context
The original plan assumed Oracle Cloud's Always Free Arm allowance of 4 OCPUs and 24 GB. On 15 June 2026 Oracle changed its documentation to 2 OCPUs and 12 GB for free-only accounts, without an announcement; support reportedly told users that Pay-As-You-Go accounts keep 4/24 at no charge, which Oracle has not confirmed (InfoQ, July 2026). Arm capacity is often scarce, and Indian users report that PIN-only debit cards fail verification. Vercel's Hobby plan forbids commercial use.

## Decision
Run on a portable stack (Terraform, k3s, Helm) behind Cloudflare, with backups in Cloudflare R2 whatever the provider. **Free first: ₹0 on hosting until the public launch** (Sayandip, 29 Nov 2026).
1. **Phases 0-3: free tier.** Phase 0 needs no server (everything runs locally in Docker). At the start of Phase 1, Sayandip tries **Oracle Cloud Always Free** (Arm A1, 2 OCPUs / 12 GB on a free account; home region Hyderabad or Mumbai). If sign-up or Arm capacity fails, use **Azure for Students** credit (Central India, no card needed) as the bridge.
2. **Phase 4 (public launch), or earlier only if the free tier proves unreliable: a paid VPS.** Primary: OVHcloud VPS-3 in Mumbai (6 vCores / 12 GB, from ₹1,160 a month before GST, about ₹1,370 with it; 1 TB monthly traffic, then 10 Mbps). Fallback: Vultr 4 vCPU / 8 GB in Mumbai, Bangalore or Delhi (about $40 a month). Prices checked 28-29 Nov 2026; see docs/research/HOSTING-2026-11.md. Switching to paid needs Sayandip's go-ahead.

## Consequences
- Stage 1 is a single node, so the availability target is 99.5%; the memory plan is in docs/engineering/INFRA-OPS.md.
- Moving providers is a day's work, not a rewrite, which is what makes free-first safe.
- The free tier can change or disappear without notice (Oracle did on 15 June 2026), so backups and infrastructure-as-code are mandatory from the first deploy, and a restore drill proves we can move.
- On 2 Arm cores / 12 GB, the memory plan in docs/engineering/INFRA-OPS.md and the research doc must hold; multi-arch images are required.

## Alternatives considered
- **Managed platforms (Vercel, Render, Railway):** free tiers forbid commercial use or sleep; paid tiers cost more than a VPS.
- **Kubernetes on a big cloud:** control-plane and load-balancer costs.

## Revisit when
The provider changes its terms, capacity fails, or we move to a 99.9% target (stage 4).
