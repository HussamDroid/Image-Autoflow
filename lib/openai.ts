const OPENAI_BASE = "https://api.openai.com/v1";

export class OpenAIRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function assertOk(res: Response, context: string) {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new OpenAIRequestError(
      `${context} failed (${res.status}): ${body.slice(0, 500)}`,
      res.status
    );
  }
}

const SCENE_PROMPT = `You are editing a product photograph for e-commerce use.
Keep the original product and its packaging completely unchanged: same shape,
same colors, same proportions, same visible text on the product/packet itself.
Remove any watermarks, stray text, backgrounds clutter, or unrelated objects
that are not the product or its packaging. Place the product in a premium,
softly lit studio scene with tasteful shadows and a shallow depth of field
background that complements (does not compete with) the product. Do not add
any new text, logos, or graphic overlays anywhere in the image.`;

/**
 * Calls the OpenAI image edit endpoint to place the product in a premium
 * studio scene while preserving the product itself.
 */
export async function editProductImage(
  apiKey: string,
  imageBuffer: Buffer,
  mimeType: string,
  feedback?: string
): Promise<Buffer> {
  const form = new FormData();
  form.append("model", "gpt-image-1");
  form.append(
    "image",
    new Blob([new Uint8Array(imageBuffer)], { type: mimeType }),
    "source.png"
  );
  form.append(
    "prompt",
    feedback
      ? `${SCENE_PROMPT}\n\nA previous attempt had this problem, fix it: ${feedback}`
      : SCENE_PROMPT
  );
  form.append("size", "1024x1536");
  form.append("quality", "high");
  form.append("n", "1");

  const res = await fetch(`${OPENAI_BASE}/images/edits`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  await assertOk(res, "Image generation");

  const data = (await res.json()) as { data: { b64_json: string }[] };
  return Buffer.from(data.data[0].b64_json, "base64");
}

export interface QualityCheckResult {
  passed: boolean;
  reason: string;
}

/**
 * Uses a vision-capable chat model to check that the generated image kept
 * the product consistent with the source and didn't introduce extra text
 * or artifacts.
 */
export async function checkImageQuality(
  apiKey: string,
  sourceBuffer: Buffer,
  sourceMime: string,
  candidateBuffer: Buffer
): Promise<QualityCheckResult> {
  const sourceB64 = sourceBuffer.toString("base64");
  const candidateB64 = candidateBuffer.toString("base64");

  const res = await fetch(`${OPENAI_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are a strict QA reviewer for e-commerce product photography. " +
            "Compare the ORIGINAL product photo to the GENERATED image. Respond only " +
            'with JSON: {"passed": boolean, "reason": string}. Fail (passed: false) if ' +
            "the product shape, color, or packaging text changed; if any watermark, stray " +
            "text, or extra logo appears; or if the product looks distorted. Otherwise pass.",
        },
        {
          role: "user",
          content: [
            { type: "text", text: "ORIGINAL:" },
            {
              type: "image_url",
              image_url: { url: `data:${sourceMime};base64,${sourceB64}` },
            },
            { type: "text", text: "GENERATED:" },
            {
              type: "image_url",
              image_url: { url: `data:image/png;base64,${candidateB64}` },
            },
          ],
        },
      ],
      max_tokens: 300,
    }),
  });
  await assertOk(res, "Quality check");

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content ?? "{}";
  try {
    const parsed = JSON.parse(content);
    return {
      passed: Boolean(parsed.passed),
      reason: String(parsed.reason ?? ""),
    };
  } catch {
    return { passed: false, reason: "Could not parse quality check response." };
  }
}
