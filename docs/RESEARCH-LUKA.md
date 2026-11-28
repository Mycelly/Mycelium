# Research (Luka): how Mycelium can win Hack Days Georgia

Checked Sat 28 Nov 2026. Research only; no code changed. Every claim has a link. "Unsure" means the source is weak,
old or secondhand. Prices are what the page showed on 28 Nov 2026 and can change.

Our limits: DNS only (domain + time, no live app names; app names only from Apple's App Privacy Report import),
Cloudflare free plan, Expo Go opens only for our accounts, no paid Apple account, ends Sun 29 Nov 15:00. No gamification.

## 1. Competitors, price, how we differ

| Product | What it is | Price (checked 28 Nov 2026) | How Mycelium differs |
|---|---|---|---|
| NextDNS | Configurable DNS filter, logs, analytics | Free: 300,000 queries/month, then "continue to answer DNS queries like a classic non-blocking DNS service". Pro $1.99/month or $19.90/year ([pricing](https://nextdns.io/pricing)) | We explain results in plain language ("which companies", "this phone"), one-tap setup, no account. NextDNS is a power-user dashboard. We can also run on NextDNS (Route A). |
| AdGuard DNS | DNS filter with dashboard | Plans "+VAT, billed monthly / annually", Black Friday 65% off Personal ([license page](https://adguard-dns.io/license.html)). Base price not shown on the page. Competitor blog says Personal $2.49/month + VAT ([Control D blog](https://controld.com/blog/adguard-dns-pricing/), unsure: competitor source) | Same as above. AdGuard focuses on blocking ads; we focus on showing who tracks you and letting you decide. |
| Control D | DNS filter, personal + business | Business: "$2 / endpoint / month" for SMB ([pricing](https://controld.com/pricing)). Personal prices did not load on the official page. Its own blog says $3/month "Some Control", $6/month "Full Control" ([blog](https://controld.com/blog/control-d-pricing-guide/), unsure: not the price page) | Business price per device is a useful pricing anchor for us. |
| Lockdown Privacy (iOS) | On-device firewall (local VPN) blocking trackers | Free download. In-app: Firewall $3.99/month or $29.99/year, VPN Pro $99.99/year (US App Store listing; prices vary by country) ([App Store](https://apps.apple.com/app/id1469783711)) | Lockdown needs an iOS Network Extension; a free Apple ID cannot sign one (our CLAUDE.md). We use a DNS profile instead, so no VPN. |
| Cloudflare 1.1.1.1 for Families | Free DNS that blocks malware (1.1.1.2) or malware + adult content (1.1.1.3) ([Cloudflare blog](https://blog.cloudflare.com/introducing-1-1-1-1-for-families/)) | Free | No dashboard of who your phone talks to; no tracker view. |
| DuckDuckGo App Tracking Protection | Blocks third-party trackers in Android apps ([help page](https://duckduckgo.com/duckduckgo-help-pages/p-app-tracking-protection/what-is-app-tracking-protection)) | Free | Android only; not on iPhone. Google's own trackers in Google apps are not covered ([ghacks, 2021](https://www.ghacks.net/2021/12/31/my-experience-with-duckduckgos-app-tracking-protection-feature/)). |
| Apple App Privacy Report | Built into iOS 15.2+: domains each app contacted in the last 7 days, off by default ([Apple](https://support.apple.com/102188)) | Free | Raw lists, no company names or explanations. We import it and turn it into "which apps talk to which tracking companies". |

Our niche: plain-language, iPhone-first view of tracking companies, no VPN and no account, plus a Block button. Most
competitors are either power-user dashboards (NextDNS, AdGuard, Control D) or blockers without explanation.
Not checked: Pi-hole, Jumbo (search gave no usable source, so they are left out).

## 2. Eight feature ideas, ranked by judge impact vs hours

Impact: what judges value (convenience, saving time/money, scalable startup). Hours: our estimate for the two of us.

| # | Idea | Judge impact | Hours | Within our limits? |
|---|---|---|---|---|
| 1 | **"Block all trackers" in one tap** (block every tracker domain seen, with Undo all) | High: convenience, one action instead of many | 2-3 | Possible. Block list exists; server caps it at 500 domains (koiafk STATUS). |
| 2 | **Web dashboard for anyone** (koiafk's install page + lookups site, no Expo Go) | High: shows it scales beyond our two phones | 2-4 (koiafk owns it) | Possible. The website on workers.dev already shows lookups and imports reports (koiafk STATUS). |
| 3 | **Family / multiple devices view** (one screen: each device, its tracker companies) | High: clear paying customer (parents) | 2-3 | Possible. Devices already exist (`listDevices`, Add a device). |
| 4 | **Weekly summary to share** (image or text: companies seen, domains blocked) | Medium-high: shows value in seconds, spreads by word of mouth | 3 | Possible with counts we have. Not "MB saved" (see 8). |
| 5 | **Georgian language** (ka) for all screens | Medium-high for a Georgian jury | 3-4 | Possible; texts only. Needs a native speaker check. |
| 6 | **Small business / school report** (export per device, list of tracker companies) tied to Georgia's data protection law | Medium-high: fundable B2B angle | 3-4 | Possible as a CSV/share export. Legal claims need care: we would not give legal advice. |
| 7 | **Alert when a new tracking company appears** | Medium | n/a | Not possible now: no background tasks or remote push in our setup without a dev build (unsure for Expo Go local notifications; would need research). |
| 8 | **"Money / data saved" in MB or GEL** | High if true | n/a | Not possible honestly: DNS shows no bytes. Published shares are old and vary widely (17% of app traffic to ad/tracking services in [a 2016 paper](https://arxiv.org/pdf/1609.07190); 18-79% of data on 8 news sites in 2016 per [Enders via BetaNews](https://betanews.com/2016/03/16/mobile-data-ads/)). Only as a clearly labelled estimate, if at all. |

Ruled out by our limits: live per-app names (DNS has none), VPN-based blocking (free Apple ID), App Store release.

## 3. Who would pay, and a pricing idea

Who (hypotheses, not validated with customers):
- **Parents / families**: see and block trackers on kids' phones. Comparable: Cloudflare offers a free family DNS, so
  the paid value must be the explanations and per-device view.
- **Privacy-minded individuals**: already pay NextDNS $1.99/month or Lockdown $3.99/month (links above).
- **Small businesses, schools, NGOs in Georgia**: Georgia's new personal data protection law was adopted 14 Jun 2023,
  most of it in force from 1 Mar 2024 ([KPMG Georgia](https://kpmg.com/ge/en/home/insights/2023/07/personal-data-law.html),
  [law text, Matsne](https://matsne.gov.ge/en/document/view/5827307)). Showing which tracking companies work phones
  talk to is a simple first step. Unsure: one source says supervision moved to the State Audit Office from 2 Mar 2026
  ([DLA Piper](https://www.dlapiperdataprotection.com/index.html?t=law&c=GE)); check before using it in the pitch.

Pricing idea (anchored on competitors, not tested):
- Free: 1 device, 24 hours of history, block up to a small number of domains.
- Family: 5 devices, longer history, around NextDNS Pro / Lockdown level (USD 2-4 per month).
- Business: per device per month, like Control D's "$2 / endpoint / month" for SMB.

What it costs us: Cloudflare Workers Free allows 100,000 requests per day, then Error 1027
([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)). D1 Free allows 100,000 rows written and
5 million rows read per day, 5 GB storage ([D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)). Every
DNS lookup is a Worker request, so the free plan fits only a small pilot. Workers Paid: $5/month minimum with
10 million requests included, then $0.30 per million ([Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
Unsure: lookups per phone per day. Measure it from our own server before quoting users per dollar.

## 4. Five facts for the pitch

1. 90.4% of ~1 million Android apps studied contained at least one tracker; median 10 per app (Oxford, 2018,
   [arXiv](https://arxiv.org/pdf/1804.03603v3.pdf)). Old and Android-only: say so.
2. iPhone apps are not much better: Google Firebase in 54% of iOS apps vs 58% of Android apps, Facebook trackers in
   26% vs 28% (Kollnig et al., apps updated 2018-2020, before iOS 14.5 opt-in,
   [arXiv](https://arxiv.org/abs/2109.13722)).
3. Google Firebase Analytics is the most common tracker Exodus Privacy has found, in 58% of the apps it analysed
   ([Exodus stats](https://reports.exodus-privacy.eu.org/en/trackers/stats); page shows no date, share of analysed apps only).
4. iPhones already record which domains each app contacts, but the App Privacy Report is off by default and shows raw
   domains ([Apple](https://support.apple.com/102188)). Mycelium turns that into company names and a Block button.
5. Georgia's personal data protection law has been in force since 1 Mar 2024 ([KPMG Georgia](https://kpmg.com/ge/en/home/insights/2023/07/personal-data-law.html)).
   Plus our own measured fact (from STATUS-LUKA, real iPhone, Sat 28 Nov): an App Privacy Report import showed
   29 apps, 11 contacted trackers, 6 companies, 1,174 lookups. One phone, one week: say so.

## My top 3

1. **"Block all trackers" in one tap** (2-3 h, Luka): the clearest convenience win to demo, uses what already works.
2. **Family / devices screen** (2-3 h, Luka): gives judges an obvious paying customer and uses existing devices.
3. **Web dashboard as the "anyone can use it" story** (koiafk, mostly exists): answers "does it scale beyond Expo Go?".
   Pitch line: free pilot on Cloudflare, $5/month covers 10 million lookups.

```
git add docs/RESEARCH-LUKA.md
git commit -m "Research: competitors, feature ideas, pricing, pitch facts"
git pull --rebase --autostash
git push
```
