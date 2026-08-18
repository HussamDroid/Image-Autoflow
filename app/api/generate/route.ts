import { NextRequest, NextResponse } from "next/server";
import {
  checkImageQuality,
  editProductImage,
  OpenAIRequestError,
} from "@/lib/openai";
import { ACCEPTED_MIME_TYPES, exportVertical, MAX_UPLOAD_BYTES } from "@/lib/resize";

// Force the Node.js runtime (not Edge) because `sharp` needs native bindings.
// This works out of the box on both Vercel and Netlify.
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_ATTEMPTS = 3;

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const apiKey = formData.get("apiKey");
  const file = formData.get("image");

  if (typeof apiKey !== "string" || !apiKey.trim()) {
    return NextResponse.json({ error: "Missing OpenAI API key." }, { status: 400 });
  }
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

  const sourceBuffer = Buffer.from(await file.arrayBuffer());
  const log: { attempt: number; passed: boolean; reason: string }[] = [];

  try {
    let candidate: Buffer | null = null;
    let feedback: string | undefined;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const generated = await editProductImage(apiKey, sourceBuffer, file.type, feedback);
      const quality = await checkImageQuality(apiKey, sourceBuffer, file.type, generated);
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
    });
  } catch (err) {
    if (err instanceof OpenAIRequestError) {
      return NextResponse.json({ error: err.message }, { status: err.status || 502 });
    }
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
