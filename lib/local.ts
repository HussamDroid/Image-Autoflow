export class LocalProviderError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

async function assertOk(res: Response, context: string) {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new LocalProviderError(
      `${context} failed (${res.status}): ${body.slice(0, 500)}`,
      res.status
    );
  }
}

const SCENE_PROMPT =
  "premium e-commerce product photography, the product kept exactly as-is, " +
  "softly lit professional studio scene, shallow depth of field, tasteful " +
  "shadows, no added text, no watermark, no extra logos, photorealistic";
const NEGATIVE_PROMPT =
  "watermark, text, logo, caption, extra objects, blurry, distorted product, " +
  "warped packaging, low quality, deformed";

/**
 * Generates the studio scene using a local Automatic1111 (or compatible)
 * Stable Diffusion server via its img2img REST API.
 * Requires the server to be started with the `--api` flag.
 */
export async function sdEditImage(
  baseUrl: string,
  imageBuffer: Buffer,
  feedback?: string
): Promise<Buffer> {
  const url = baseUrl.replace(/\/+$/, "");
  const prompt = feedback ? `${SCENE_PROMPT}. Fix this issue: ${feedback}` : SCENE_PROMPT;

  const res = await fetch(`${url}/sdapi/v1/img2img`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      init_images: [imageBuffer.toString("base64")],
      prompt,
      negative_prompt: NEGATIVE_PROMPT,
      denoising_strength: 0.45,
      steps: 30,
      cfg_scale: 7,
      width: 768,
      height: 1152,
      sampler_name: "DPM++ 2M Karras",
    }),
  });
  await assertOk(res, "Automatic1111 img2img");

  const data = (await res.json()) as { images: string[] };
  if (!data.images?.[0]) {
    throw new LocalProviderError("Automatic1111 returned no image.");
  }
  return Buffer.from(data.images[0], "base64");
}

export interface QualityCheckResult {
  passed: boolean;
  reason: string;
}

/**
 * Uses a local Ollama vision model (e.g. llama3.2-vision, qwen2.5vl,
 * llava) to compare the source and generated images.
 */
export async function ollamaCheckImageQuality(
  baseUrl: string,
  model: string,
  sourceBuffer: Buffer,
  candidateBuffer: Buffer
): Promise<QualityCheckResult> {
  const url = baseUrl.replace(/\/+$/, "");

  const res = await fetch(`${url}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      messages: [
        {
          role: "system",
          content:
            "You are a strict QA reviewer for e-commerce product photography. " +
            "You will see two images: ORIGINAL then GENERATED. Respond only with " +
            'JSON: {"passed": boolean, "reason": string}. Fail (passed: false) if the ' +
            "product shape, color, or packaging text changed; if any watermark, stray " +
            "text, or extra logo appears; or if the product looks distorted. Otherwise pass.",
        },
        {
          role: "user",
          content: "ORIGINAL image, then GENERATED image. Compare them and respond in JSON.",
          images: [sourceBuffer.toString("base64"), candidateBuffer.toString("base64")],
        },
      ],
    }),
  });
  await assertOk(res, "Ollama quality check");

  const data = await res.json();
  const content = data.message?.content ?? "{}";
  try {
    const parsed = JSON.parse(content);
    return {
      passed: Boolean(parsed.passed),
      reason: String(parsed.reason ?? ""),
    };
  } catch {
    return { passed: false, reason: "Could not parse local model's response." };
  }
}
