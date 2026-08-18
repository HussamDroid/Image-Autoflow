import { NextRequest, NextResponse } from "next/server";
import {
  checkImageQuality as openaiCheckImageQuality,
  editProductImage as openaiEditImage,
  OpenAIRequestError,
} from "@/lib/openai";
import {
  LocalProviderError,
  ollamaCheckImageQuality,
  sdEditImage,
} from "@/lib/local";
import { ACCEPTED_MIME_TYPES, exportVertical, MAX_UPLOAD_BYTES } from "@/lib/resize";

// Force the Node.js runtime (not Edge) because `sharp` needs native bindings.
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_ATTEMPTS = 3;

function str(v: FormDataEntryValue | null, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const provider = str(formData.get("provider"), "openai"); // "openai" | "local"
  const file = formData.get("image");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing image file." }, { status: 400 });
  }
  if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
    return NextResponse.json(
      { error: `Unsupported file type: ${file.type}. Use JPG, PNG, or WEBP.` },
      { status: 400 }
    );
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "File exceeds the 20 MB limit." }, { status: 400 });
  }

  let apiKey = "";
  let ollamaBaseUrl = "";
  let ollamaModel = "";
  let sdBaseUrl = "";

  if (provider === "openai") {
    apiKey = str(formData.get("apiKey"));
    if (!apiKey.trim()) {
      return NextResponse.json({ error: "Missing OpenAI API key." }, { status: 400 });
    }
  } else if (provider === "local") {
    ollamaBaseUrl = str(formData.get("ollamaBaseUrl"), "http://localhost:11434");
    ollamaModel = str(formData.get("ollamaModel"), "llama3.2-vision");
    sdBaseUrl = str(formData.get("sdBaseUrl"), "http://127.0.0.1:7860");
  } else {
    return NextResponse.json({ error: `Unknown provider: ${provider}` }, { status: 400 });
  }

  const sourceBuffer = Buffer.from(await file.arrayBuffer());
  const log: { attempt: number; passed: boolean; reason: string }[] = [];

  try {
    let candidate: Buffer | null = null;
    let feedback: string | undefined;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const generated =
        provider === "openai"
          ? await openaiEditImage(apiKey, sourceBuffer, file.type, feedback)
          : await sdEditImage(sdBaseUrl, sourceBuffer, feedback);

      const quality =
        provider === "openai"
          ? await openaiCheckImageQuality(apiKey, sourceBuffer, file.type, generated)
          : await ollamaCheckImageQuality(ollamaBaseUrl, ollamaModel, sourceBuffer, generated);

      log.push({ attempt, passed: quality.passed, reason: quality.reason });

      if (quality.passed) {
        candidate = generated;
        break;
      }
      feedback = quality.reason;
      candidate = generated; // keep the latest attempt as a fallback
    }

    if (!candidate) {
      return NextResponse.json(
        { error: "Image generation did not produce a result.", log },
        { status: 502 }
      );
    }

    const finalImage = await exportVertical(candidate);
    const passedFinal = log[log.length - 1]?.passed ?? false;

    return NextResponse.json({
      image: `data:image/png;base64,${finalImage.toString("base64")}`,
      passed: passedFinal,
      attempts: log.length,
      log,
      provider,
    });
  } catch (err) {
    if (err instanceof OpenAIRequestError || err instanceof LocalProviderError) {
      return NextResponse.json({ error: err.message }, { status: err.status || 502 });
    }
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
