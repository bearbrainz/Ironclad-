import Anthropic from "@anthropic-ai/sdk";

export const config = { api: { bodyParser: { sizeLimit: "20mb" } } };

const PROMPT = `You are a contract reviewer for Colt Classic Presents, an entertainment promoter in Nashville, TN. The OFFER is always the source of truth.

Standard rules:
- Litigation/jurisdiction clause must name the state where the show takes place
- Indemnification must be MUTUAL — both parties protected equally
- Insurance cap must not exceed $2,000,000
- Any provision in the contract NOT in the offer must be flagged to STRIKE
- Offer deal sheet supersedes standard terms if they conflict

Begin: "Got them both — reading now. Here's the full comparison:"
Next line: [Artist] — [extract venue from offer] — [extract show date from offer]
Next line: Offer vs. Contract Comparison

Markdown table: Field | Offer | Contract | Status
Status: ✅ Match | 🔴 CONFLICT | ⚠️ Missing | ⚠️ Discrepancy

Rows: Artist, Venue, Show Date, State, Guarantee, Deposit Terms, Billing, Other Acts, Merchandise Split, Backline, Hotels, Ground Transportation, Set Length, Radius Clause, Comps, Recording Rights, Social Media Requirements, Governing Law/Jurisdiction, Insurance Cap, Indemnification

## Issues to Address
### 🔴 Must Fix Before Signing:
Number each. Offer says / Contract says / Exact fix language.
### ⚠️ Worth Adding:
In offer, missing from contract.
### ✅ Already Handled:
Correctly aligned or corrected.
## Summary
2-3 sentences. End with APPROVED, NEEDS REVIEW, or REJECTED on its own line.`;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { offerText, contractText, artist } = req.body;
  if (!offerText || !contractText) return res.status(400).json({ error: "Missing offer or contract text" });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: "ANTHROPIC_API_KEY not set" });

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const fullPrompt = `${PROMPT}\n\nARTIST: ${artist || "Unknown"}\n\nOFFER:\n${offerText}\n\nCONTRACT:\n${contractText}`;
    const stream = await client.messages.stream({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4000,
      messages: [{ role: "user", content: fullPrompt }],
    });

    for await (const chunk of stream) {
      if (chunk.type === "content_block_delta" && chunk.delta?.type === "text_delta") {
        res.write(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`);
      }
    }
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    res.end();
  }
}
