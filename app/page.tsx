"use client";

import { useCallback, useMemo, useRef, useState } from "react";

type Stage = "upload" | "generating" | "result" | "error";
type Provider = "openai" | "local";

interface AttemptLog {
  attempt: number;
  passed: boolean;
  reason: string;
}

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_MB = 20;

export default function Home() {
  const [stage, setStage] = useState<Stage>("upload");
  const [provider, setProvider] = useState<Provider>("openai");
  const [apiKey, setApiKey] = useState("");
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState("http://localhost:11434");
  const [ollamaModel, setOllamaModel] = useState("llama3.2-vision");
  const [sdBaseUrl, setSdBaseUrl] = useState("http://127.0.0.1:7860");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreview, setSourcePreview] = useState<string | null>(null);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<AttemptLog[]>([]);
  const [passed, setPassed] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const canGenerate = useMemo(() => {
    if (!sourceFile || stage === "generating") return false;
    if (provider === "openai") return apiKey.trim().length > 10;
    return ollamaBaseUrl.trim().length > 0 && sdBaseUrl.trim().length > 0;
  }, [sourceFile, apiKey, stage, provider, ollamaBaseUrl, sdBaseUrl]);

  const handleFile = useCallback((file: File) => {
    setErrorMsg(null);
    if (!ACCEPTED.includes(file.type)) {
      setErrorMsg("Use a JPG, PNG, or WEBP file.");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setErrorMsg(`File is larger than ${MAX_MB} MB.`);
      return;
    }
    setSourceFile(file);
    setSourcePreview(URL.createObjectURL(file));
    setResultImage(null);
    setAttempts([]);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragActive(false);
      const file = e.dataTransfer.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const runGeneration = useCallback(async () => {
    if (!sourceFile) return;
    setStage("generating");
    setErrorMsg(null);
    setAttempts([]);

    try {
      const form = new FormData();
      form.append("provider", provider);
      form.append("image", sourceFile);
      if (provider === "openai") {
        form.append("apiKey", apiKey);
      } else {
        form.append("ollamaBaseUrl", ollamaBaseUrl);
        form.append("ollamaModel", ollamaModel);
        form.append("sdBaseUrl", sdBaseUrl);
      }

      const res = await fetch("/api/generate", { method: "POST", body: form });
      const data = await res.json();

      if (!res.ok) {
        setAttempts(data.log ?? []);
        throw new Error(data.error ?? "Generation failed.");
      }

      setResultImage(data.image);
      setAttempts(data.log ?? []);
      setPassed(Boolean(data.passed));
      setStage("result");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong.");
      setStage("error");
    }
  }, [sourceFile, provider, apiKey, ollamaBaseUrl, ollamaModel, sdBaseUrl]);

  const reset = useCallback(() => {
    setStage("upload");
    setSourceFile(null);
    setSourcePreview(null);
    setResultImage(null);
    setAttempts([]);
    setErrorMsg(null);
  }, []);

  const stages: { key: Stage; label: string }[] = [
    { key: "upload", label: "01 Load" },
    { key: "generating", label: "02 Develop" },
    { key: "result", label: "03 Export" },
  ];
  const activeIndex =
    stage === "error" ? 1 : stages.findIndex((s) => s.key === stage);

  return (
    <main className="min-h-screen flex flex-col">
      <header className="border-b border-graphite-line/60 px-6 py-5 md:px-10">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div>
            <p className="font-mono text-xs tracking-[0.25em] text-amber uppercase">
              Image AutoFlow
            </p>
            <h1 className="font-display text-xl md:text-2xl font-medium">
              Raw photo &rarr; validated vertical listing image
            </h1>
          </div>
          <div className="hidden md:flex items-center gap-3 frame-tick py-2 pl-4">
            {stages.map((s, i) => (
              <span
                key={s.key}
                className={`font-mono text-[11px] tracking-wider px-2 ${
                  i <= activeIndex ? "text-amber" : "text-paper/35"
                }`}
              >
                {s.label}
              </span>
            ))}
          </div>
        </div>
      </header>

      <section className="flex-1 px-6 md:px-10 py-10">
        <div className="mx-auto max-w-5xl grid md:grid-cols-[1fr_1.1fr] gap-10">
          {/* Left: controls */}
          <div className="space-y-6">
            <div>
              <label className="font-mono text-xs uppercase tracking-wider text-paper/60">
                Provider
              </label>
              <div className="mt-2 flex border border-graphite-line">
                <button
                  type="button"
                  onClick={() => setProvider("openai")}
                  className={`flex-1 py-2.5 font-mono text-xs uppercase tracking-wider transition-colors ${
                    provider === "openai"
                      ? "bg-amber text-graphite"
                      : "text-paper/50 hover:text-paper"
                  }`}
                >
                  OpenAI
                </button>
                <button
                  type="button"
                  onClick={() => setProvider("local")}
                  className={`flex-1 py-2.5 font-mono text-xs uppercase tracking-wider transition-colors border-l border-graphite-line ${
                    provider === "local"
                      ? "bg-teal text-paper"
                      : "text-paper/50 hover:text-paper"
                  }`}
                >
                  Local (Ollama + SD)
                </button>
              </div>
            </div>

            {provider === "openai" ? (
              <div>
                <label className="font-mono text-xs uppercase tracking-wider text-paper/60">
                  OpenAI API key
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  autoComplete="off"
                  className="mt-2 w-full rounded-none border border-graphite-line bg-graphite-soft px-3 py-2.5 font-mono text-sm text-paper placeholder:text-paper/30 focus:border-amber focus:outline-none"
                />
                <p className="mt-1.5 text-xs text-paper/45">
                  Kept only in this tab&rsquo;s memory. Sent straight to your
                  own server route for this request only, never stored.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="border border-teal/40 bg-teal/10 px-3 py-2 text-xs text-paper/70">
                  Local mode calls Ollama and Automatic1111 from this app&rsquo;s
                  server. That only works if this app is running on the same
                  machine (or network) as those services &mdash; a Vercel/Netlify
                  deployment can&rsquo;t reach your laptop&rsquo;s localhost.
                </p>
                <div>
                  <label className="font-mono text-xs uppercase tracking-wider text-paper/60">
                    Automatic1111 base URL
                  </label>
                  <input
                    type="text"
                    value={sdBaseUrl}
                    onChange={(e) => setSdBaseUrl(e.target.value)}
                    placeholder="http://127.0.0.1:7860"
                    className="mt-2 w-full border border-graphite-line bg-graphite-soft px-3 py-2.5 font-mono text-sm text-paper placeholder:text-paper/30 focus:border-teal focus:outline-none"
                  />
                  <p className="mt-1.5 text-xs text-paper/45">
                    Start it with the <code>--api</code> flag.
                  </p>
                </div>
                <div>
                  <label className="font-mono text-xs uppercase tracking-wider text-paper/60">
                    Ollama base URL
                  </label>
                  <input
                    type="text"
                    value={ollamaBaseUrl}
                    onChange={(e) => setOllamaBaseUrl(e.target.value)}
                    placeholder="http://localhost:11434"
                    className="mt-2 w-full border border-graphite-line bg-graphite-soft px-3 py-2.5 font-mono text-sm text-paper placeholder:text-paper/30 focus:border-teal focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono text-xs uppercase tracking-wider text-paper/60">
                    Ollama vision model
                  </label>
                  <input
                    type="text"
                    value={ollamaModel}
                    onChange={(e) => setOllamaModel(e.target.value)}
                    placeholder="llama3.2-vision"
                    className="mt-2 w-full border border-graphite-line bg-graphite-soft px-3 py-2.5 font-mono text-sm text-paper placeholder:text-paper/30 focus:border-teal focus:outline-none"
                  />
                  <p className="mt-1.5 text-xs text-paper/45">
                    Pull it first: <code>ollama pull llama3.2-vision</code>
                  </p>
                </div>
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={onDrop}
              onClick={() => inputRef.current?.click()}
              className={`cursor-pointer border border-dashed px-6 py-10 text-center transition-colors ${
                dragActive ? "border-amber bg-amber/5" : "border-graphite-line"
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPTED.join(",")}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }}
              />
              {sourcePreview ? (
                <div className="space-y-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sourcePreview}
                    alt="Source product"
                    className="mx-auto max-h-52 object-contain"
                  />
                  <p className="font-mono text-xs text-paper/50">
                    {sourceFile?.name} &middot; click or drop to replace
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-display text-base">
                    Drop a product photo, or click to browse
                  </p>
                  <p className="font-mono text-xs text-paper/45">
                    JPG · PNG · WEBP &nbsp;up to {MAX_MB} MB
                  </p>
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="border border-rust/40 bg-rust/10 px-3 py-2 text-sm text-rust">
                {errorMsg}
              </p>
            )}

            <div className="flex gap-3">
              <button
                onClick={runGeneration}
                disabled={!canGenerate}
                className="flex-1 bg-amber px-5 py-3 font-mono text-sm uppercase tracking-wider text-graphite disabled:cursor-not-allowed disabled:bg-graphite-line disabled:text-paper/40 hover:bg-amber-dim transition-colors"
              >
                {stage === "generating" ? "Developing…" : "Run AutoFlow"}
              </button>
              {(stage === "result" || stage === "error") && (
                <button
                  onClick={reset}
                  className="border border-graphite-line px-5 py-3 font-mono text-sm uppercase tracking-wider text-paper/70 hover:border-paper/40"
                >
                  Start over
                </button>
              )}
            </div>
          </div>

          {/* Right: light table / result */}
          <div className="border border-graphite-line bg-graphite-soft p-5 min-h-[420px] flex flex-col">
            <p className="font-mono text-xs uppercase tracking-wider text-paper/50 mb-4">
              Light table
            </p>

            {stage === "generating" && (
              <div className="flex-1 flex flex-col items-center justify-center gap-4 relative overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-px bg-amber/70 scan-line" />
                <p className="font-display text-lg">
                  Rendering scene &amp; checking quality&hellip;
                </p>
                <ul className="font-mono text-xs text-paper/55 space-y-1 text-center">
                  {attempts.length === 0 && <li>Attempt 1 of 3 in progress</li>}
                  {attempts.map((a) => (
                    <li key={a.attempt}>
                      Attempt {a.attempt}: {a.passed ? "passed" : `retrying — ${a.reason}`}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {stage === "upload" && !sourcePreview && (
              <div className="flex-1 flex items-center justify-center text-center text-paper/35 font-mono text-xs">
                Your before / after comparison will appear here
              </div>
            )}

            {stage === "upload" && sourcePreview && (
              <div className="flex-1 flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sourcePreview}
                  alt="Loaded source"
                  className="max-h-96 object-contain opacity-80"
                />
              </div>
            )}

            {stage === "error" && (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center">
                <p className="font-display text-lg text-rust">Generation failed</p>
                <p className="font-mono text-xs text-paper/50 max-w-xs">{errorMsg}</p>
              </div>
            )}

            {stage === "result" && resultImage && (
              <div className="flex-1 flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="font-mono text-[10px] uppercase text-paper/40 mb-1">
                      Original
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={sourcePreview ?? undefined}
                      alt="Original"
                      className="w-full h-56 object-contain border border-graphite-line"
                    />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase text-amber mb-1">
                      Result &middot; 1080&times;1920
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resultImage}
                      alt="Generated result"
                      className="w-full h-56 object-contain border border-amber/60"
                    />
                  </div>
                </div>

                <p
                  className={`font-mono text-xs ${
                    passed ? "text-teal" : "text-rust"
                  }`}
                >
                  {passed
                    ? `Passed quality check in ${attempts.length} attempt${
                        attempts.length === 1 ? "" : "s"
                      }.`
                    : "Used the best attempt after 3 tries — review before publishing."}
                </p>

                <a
                  href={resultImage}
                  download="image-autoflow-export.png"
                  className="mt-auto inline-flex items-center justify-center bg-teal px-5 py-3 font-mono text-sm uppercase tracking-wider text-paper hover:bg-teal-dim transition-colors"
                >
                  Download PNG
                </a>
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="border-t border-graphite-line/60 px-6 py-5 md:px-10">
        <p className="mx-auto max-w-5xl font-mono text-[11px] text-paper/35">
          Each visitor supplies their own OpenAI API key. Keys are never
          written to disk, a database, or logs on this server.
        </p>
      </footer>
    </main>
  );
}
