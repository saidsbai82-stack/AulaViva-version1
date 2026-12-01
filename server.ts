import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || "Unknown error");
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; status?: string; code?: number } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // not JSON
  }
  return raw;
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || "")).toLowerCase();
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("resource_exhausted") ||
    msg.includes("overloaded") ||
    msg.includes("timeout") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed")
  );
}

function safeParseJsonObject<T = Record<string, unknown>>(rawText: string): T {
  let cleaned = (rawText || "").trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error("Model returned an invalid JSON structure. Please try again.");
  }
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: {
    contents: unknown;
    config?: Record<string, unknown>;
    primaryModel?: string;
    fallbackModel?: string;
  }
) {
  const primary = params.primaryModel || "gemini-4-hydrogen";
  const fallback = params.fallbackModel || "gemini-3.1-flash-lite";
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: primary, delayMs: 0 },
    { model: fallback, delayMs: 300 },
    { model: primary, delayMs: 800 },
  ];

  let lastError: unknown = null;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      return await ai.models.generateContent({
        model: attempt.model,
        contents: params.contents as never,
        config: params.config as never,
      });
    } catch (err) {
      lastError = err;
      if (!isRetryableGeminiError(err)) {
        throw err;
      }
    }
  }
  throw lastError;
}

function prepareTranscriptForPrompt(rawTranscript: string, maxChars = 24000): string {
  const sanitized = rawTranscript
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (sanitized.length <= maxChars) return sanitized;

  const headLen = Math.floor(maxChars * 0.55);
  const tailLen = Math.floor(maxChars * 0.4);
  return `${sanitized.slice(0, headLen)}\n\n[...]\n\n${sanitized.slice(-tailLen)}`;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

function extractYouTubeVideoId(url: string): string | null {
  try {
    const trimmed = url.trim();
    if (YOUTUBE_ID_REGEX.test(trimmed)) return trimmed;
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    let candidate: string | null = null;
    if (host === "youtu.be" || host.endsWith(".youtu.be")) {
      candidate = parsed.pathname.replace(/^\//, "").split("/")[0] || null;
    } else if (
      host === "youtube.com" ||
      host.endsWith(".youtube.com") ||
      host === "youtube-nocookie.com" ||
      host.endsWith(".youtube-nocookie.com")
    ) {
      const v = parsed.searchParams.get("v");
      if (v) {
        candidate = v;
      } else {
        const parts = parsed.pathname.split("/").filter(Boolean);
        if ((parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") && parts[1]) {
          candidate = parts[1];
        }
      }
    }
    return candidate && YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\n+/g, " ")
    .trim();
}

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function isBlockedPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local")
  ) {
    return true;
  }
  if (/^(10\.|192\.168\.|169\.254\.)/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  return false;
}

function extractVimeoId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === "vimeo.com" || host.endsWith(".vimeo.com")) {
      const match = parsed.pathname.match(/\/(?:video\/)?(\d+)/);
      return match?.[1] || null;
    }
    return null;
  } catch {
    return null;
  }
}

function extractDailymotionId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === "dai.ly") {
      const id = parsed.pathname.replace(/^\//, "").split("/")[0];
      return id || null;
    }
    if (host === "dailymotion.com" || host.endsWith(".dailymotion.com")) {
      const match = parsed.pathname.match(/\/(?:embed\/)?video\/([a-zA-Z0-9]+)/);
      return match?.[1] || null;
    }
    return null;
  } catch {
    return null;
  }
}

function isDirectMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return /\.(mp4|webm|mov|m4v|ogv|ogg|mp3|wav|m4a|aac)(\?.*)?$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

function parseVttOrSrtToTimestamped(raw: string): string {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let currentStamp = "";
  let buffer: string[] = [];

  const flush = () => {
    const text = buffer.join(" ").replace(/<[^>]+>/g, "").trim();
    if (text) {
      out.push(currentStamp ? `[${currentStamp}] ${text}` : text);
    }
    buffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === "WEBVTT" || /^\d+$/.test(line)) {
      if (!line) flush();
      continue;
    }
    const timeMatch = line.match(/^(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,]\d{3}\s*-->/);
    if (timeMatch) {
      flush();
      const hrs = timeMatch[1] ? parseInt(timeMatch[1], 10) : 0;
      const mins = parseInt(timeMatch[2], 10) + hrs * 60;
      const secs = parseInt(timeMatch[3], 10);
      currentStamp = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      continue;
    }
    buffer.push(line);
  }
  flush();
  return out.join("\n");
}

async function transcribeBufferWithGemini(
  buffer: Buffer,
  mimeType: string,
  displayName: string
): Promise<string> {
  const ai = getAiClient();
  const isAudio = mimeType.startsWith("audio/");
  const model = isAudio ? "gemini-3.5-transcribe" : "gemini-4-hydrogen";
  const promptText =
    "Transcribe the spoken audio/speech in this media accurately line by line with [MM:SS] timestamps in its spoken language (Spanish). Output ONLY the timestamped transcript lines, without commentary or markdown.";

  if (buffer.length <= 12 * 1024 * 1024) {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: buffer.toString("base64"),
            },
          },
          { text: promptText },
        ],
      },
    });
    return (response.text || "").trim();
  }

  // Use Gemini Files API for larger media files (12 MB - 50 MB)
  const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
  const uploaded = await ai.files.upload({
    file: blob,
    config: {
      mimeType,
      displayName: displayName.slice(0, 120) || "uploaded-media",
    },
  });

  try {
    let fileInfo = uploaded;
    let attempts = 0;
    while (fileInfo.state === "PROCESSING" && attempts < 30) {
      await new Promise((r) => setTimeout(r, 2000));
      if (!fileInfo.name) break;
      fileInfo = await ai.files.get({ name: fileInfo.name });
      attempts++;
    }

    if (fileInfo.state === "FAILED") {
      throw new Error("Media file processing failed on Gemini Files API.");
    }

    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            fileData: {
              fileUri: fileInfo.uri,
              mimeType: fileInfo.mimeType || mimeType,
            },
          },
          { text: promptText },
        ],
      },
    });
    return (response.text || "").trim();
  } finally {
    if (uploaded.name) {
      ai.files.delete({ name: uploaded.name }).catch(() => {
        // Ignore cleanup error
      });
    }
  }
}

async function fetchYouTubeMetadataAndCaptions(videoId: string): Promise<{
  title: string;
  author: string;
  transcript: string;
  captionsFound: boolean;
  language: string | null;
  source: "youtube" | "gemini" | "unavailable";
  downloadSubtitlesUrl: string;
}> {
  let title = "";
  let author = "";
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const downloadSubtitlesUrl = `https://www.downloadyoutubesubtitles.com/es/?u=${encodeURIComponent(canonicalUrl)}`;

  // Fetch public oEmbed metadata
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
    const oembedRes = await fetch(oembedUrl, {
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (oembedRes.ok) {
      const meta = (await oembedRes.json()) as { title?: string; author_name?: string };
      title = meta.title || "";
      author = meta.author_name || "";
    }
  } catch {
    // Continue to watch page scrape
  }

  // Try direct YouTube watch page captionTracks
  try {
    const watchRes = await fetch(`${canonicalUrl}&hl=es`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        Cookie: "CONSENT=YES+cb.20210328-17-p0.en+FX+999; SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVzIAEaBgiA_LyaBg",
      },
    });
    if (watchRes.ok) {
      const html = await watchRes.text();

      if (!title) {
        const titleMatch = html.match(/<title>(.*?)<\/title>/);
        if (titleMatch?.[1]) {
          title = titleMatch[1].replace(" - YouTube", "").trim();
        }
      }

      const captionsMatch = html.match(/"captionTracks":(\[.*?\])(?=,"audioTracks"|,"translationLanguages"|,"defaultAudioTrackIndex")/);
      if (captionsMatch?.[1]) {
        const tracks = JSON.parse(captionsMatch[1]) as Array<{
          baseUrl?: string;
          languageCode?: string;
          kind?: string;
        }>;

        if (Array.isArray(tracks) && tracks.length > 0) {
          const preferred =
            tracks.find((t) => t.languageCode?.startsWith("es") && t.kind !== "asr") ||
            tracks.find((t) => t.languageCode?.startsWith("es")) ||
            tracks[0];

          if (preferred?.baseUrl && preferred.baseUrl.startsWith("https://")) {
            const captionRes = await fetch(preferred.baseUrl);
            if (captionRes.ok) {
              const xml = await captionRes.text();
              const segments: string[] = [];
              const regex = /<text start="([^"]+)"[^>]*>([\s\S]*?)<\/text>/g;
              let match: RegExpExecArray | null;
              while ((match = regex.exec(xml)) !== null) {
                const startSec = parseFloat(match[1]);
                const cleaned = decodeXmlEntities(match[2].replace(/<[^>]+>/g, ""));
                if (cleaned) {
                  segments.push(`[${formatTimestamp(isNaN(startSec) ? 0 : startSec)}] ${cleaned}`);
                }
              }

              const transcript = segments.join("\n");
              if (transcript.length > 0) {
                return {
                  title,
                  author,
                  transcript,
                  captionsFound: true,
                  language: preferred.languageCode || null,
                  source: "youtube",
                  downloadSubtitlesUrl,
                };
              }
            }
          }
        }
      }
    }
  } catch {
    // Fall through to Gemini YouTube video transcription
  }

  // Fallback: Use Gemini YouTube video understanding to extract spoken transcript
  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            {
              fileData: {
                fileUri: canonicalUrl,
              },
            },
            {
              text: "Extract the exact spoken Spanish (or primary language) transcript of this video line by line with [MM:SS] timestamps. Output ONLY the transcript lines without commentary, markdown formatting, or intro text.",
            },
          ],
        },
      });
      const aiTranscript = (response.text || "").trim();
      if (aiTranscript.length > 20 && !aiTranscript.toLowerCase().includes("cannot access")) {
        return {
          title,
          author,
          transcript: aiTranscript,
          captionsFound: true,
          language: "es",
          source: "gemini",
          downloadSubtitlesUrl,
        };
      }
    } catch {
      // Return graceful unavailable status with DownloadYoutubeSubtitles URL
    }
  }

  return {
    title,
    author,
    transcript: "",
    captionsFound: false,
    language: null,
    source: "unavailable",
    downloadSubtitlesUrl,
  };
}

function uiLangLabel(lang: string): string {
  switch (lang) {
    case "ar":
      return "Arabic (العربية)";
    case "es":
      return "Spanish (Español)";
    case "fr":
      return "French (Français)";
    default:
      return "English";
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "10mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Universal video/audio transcript & metadata inspector (YouTube, Vimeo, Dailymotion, MP4, Web)
  const handleInspectVideoUrl = async (req: express.Request, res: express.Response) => {
    try {
      const { url } = req.body as { url?: string };
      if (!url || typeof url !== "string" || !url.trim()) {
        res.status(400).json({ error: "Please provide a valid video URL." });
        return;
      }

      const rawUrl = url.trim();
      const ytId = extractYouTubeVideoId(rawUrl);
      if (ytId) {
        const data = await fetchYouTubeMetadataAndCaptions(ytId);
        res.json({
          sourceType: "youtube",
          videoId: ytId,
          ...data,
        });
        return;
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        res.status(400).json({ error: "Please enter a valid video URL starting with https:// or http://." });
        return;
      }

      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        res.status(400).json({ error: "Only HTTP and HTTPS video URLs are supported." });
        return;
      }
      if (isBlockedPrivateHost(parsedUrl.hostname)) {
        res.status(400).json({ error: "Private or local network URLs cannot be fetched by the server." });
        return;
      }

      // 1. Vimeo URL
      const vimeoId = extractVimeoId(rawUrl);
      if (vimeoId) {
        let title = `Vimeo Video #${vimeoId}`;
        let author = "";
        try {
          const oembedRes = await fetch(
            `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(rawUrl)}`,
            { headers: { "User-Agent": "Mozilla/5.0" } }
          );
          if (oembedRes.ok) {
            const meta = (await oembedRes.json()) as { title?: string; author_name?: string };
            if (meta.title) title = meta.title;
            if (meta.author_name) author = meta.author_name;
          }
        } catch {
          // ignore oEmbed failure
        }

        res.json({
          sourceType: "vimeo",
          videoId: vimeoId,
          title,
          author,
          transcript: "",
          captionsFound: false,
          language: null,
          source: "unavailable",
        });
        return;
      }

      // 2. Dailymotion URL
      const dmId = extractDailymotionId(rawUrl);
      if (dmId) {
        let title = `Dailymotion Video (${dmId})`;
        let author = "";
        try {
          const oembedRes = await fetch(
            `https://www.dailymotion.com/services/oembed?url=${encodeURIComponent(rawUrl)}`,
            { headers: { "User-Agent": "Mozilla/5.0" } }
          );
          if (oembedRes.ok) {
            const meta = (await oembedRes.json()) as { title?: string; author_name?: string };
            if (meta.title) title = meta.title;
            if (meta.author_name) author = meta.author_name;
          }
        } catch {
          // ignore oEmbed failure
        }

        res.json({
          sourceType: "dailymotion",
          videoId: dmId,
          title,
          author,
          transcript: "",
          captionsFound: false,
          language: null,
          source: "unavailable",
        });
        return;
      }

      // 3. Direct MP4 / WebM / Audio URL
      if (isDirectMediaUrl(rawUrl)) {
        const cleanFileName = decodeURIComponent(parsedUrl.pathname.split("/").pop() || "Video")
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]+/g, " ");

        let transcript = "";
        let captionsFound = false;
        let source: "gemini" | "unavailable" = "unavailable";

        if (process.env.GEMINI_API_KEY) {
          try {
            const mediaRes = await fetch(rawUrl, {
              headers: { "User-Agent": "Mozilla/5.0" },
              signal: AbortSignal.timeout(15000),
            });
            if (mediaRes.ok) {
              const contentType = (mediaRes.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
              const contentLength = Number(mediaRes.headers.get("content-length") || "0");
              if (
                (contentType.startsWith("video/") || contentType.startsWith("audio/")) &&
                contentLength <= 22 * 1024 * 1024
              ) {
                const arrBuf = await mediaRes.arrayBuffer();
                const buf = Buffer.from(arrBuf);
                if (buf.length > 0 && buf.length <= 22 * 1024 * 1024) {
                  transcript = await transcribeBufferWithGemini(buf, contentType, cleanFileName);
                  if (transcript.length > 15) {
                    captionsFound = true;
                    source = "gemini";
                  }
                }
              }
            }
          } catch {
            // Fall back to direct HTML5 playback without auto-transcript
          }
        }

        res.json({
          sourceType: "html5",
          directMediaUrl: rawUrl,
          title: cleanFileName || "Video",
          author: parsedUrl.hostname,
          transcript,
          captionsFound,
          language: captionsFound ? "es" : null,
          source,
        });
        return;
      }

      // 4. Generic video webpage (inspect HTML for <title>, og:video, <video>, <track>)
      let title = parsedUrl.hostname;
      let directMediaUrl = "";
      let transcript = "";
      let captionsFound = false;
      let source: "captions" | "gemini" | "unavailable" = "unavailable";

      try {
        const pageRes = await fetch(rawUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
            "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
          },
          signal: AbortSignal.timeout(10000),
        });

        if (pageRes.ok) {
          const contentType = (pageRes.headers.get("content-type") || "").toLowerCase();
          if (contentType.startsWith("video/") || contentType.startsWith("audio/")) {
            directMediaUrl = rawUrl;
          } else if (contentType.includes("text/html")) {
            const html = await pageRes.text();
            const ogTitle =
              html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
              html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];
            const htmlTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
            title = decodeXmlEntities(ogTitle || htmlTitle || title);

            const ogVideo =
              html.match(/<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
              html.match(/<video[^>]+src=["']([^"']+)["']/i)?.[1] ||
              html.match(/<source[^>]+src=["']([^"']+\.(?:mp4|webm|m4v|ogg|mp3)[^"']*)["']/i)?.[1];
            if (ogVideo) {
              try {
                const resolvedVideo = new URL(ogVideo, rawUrl).toString();
                if (isDirectMediaUrl(resolvedVideo)) {
                  directMediaUrl = resolvedVideo;
                }
              } catch {
                // ignore invalid media URL
              }
            }

            const trackSrc =
              html.match(/<track[^>]+srclang=["']es[^"']*["'][^>]+src=["']([^"']+)["']/i)?.[1] ||
              html.match(/<track[^>]+src=["']([^"']+\.(?:vtt|srt)[^"']*)["']/i)?.[1];
            if (trackSrc) {
              try {
                const resolvedTrack = new URL(trackSrc, rawUrl).toString();
                const trackRes = await fetch(resolvedTrack, { signal: AbortSignal.timeout(8000) });
                if (trackRes.ok) {
                  const rawTrack = await trackRes.text();
                  const parsed = parseVttOrSrtToTimestamped(rawTrack);
                  if (parsed.length > 15) {
                    transcript = parsed;
                    captionsFound = true;
                    source = "captions";
                  }
                }
              } catch {
                // ignore caption track fetch failure
              }
            }
          }
        }
      } catch {
        // Ignore webpage fetch errors
      }

      res.json({
        sourceType: directMediaUrl ? "html5" : "external",
        directMediaUrl: directMediaUrl || undefined,
        title,
        author: parsedUrl.hostname,
        transcript,
        captionsFound,
        language: captionsFound ? "es" : null,
        source,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to inspect video URL.";
      res.status(500).json({ error: message });
    }
  };

  app.post("/api/video/transcript", handleInspectVideoUrl);
  app.post("/api/youtube/transcript", handleInspectVideoUrl);

  // Transcribe an uploaded local video or audio file (MP4, WebM, MOV, MP3, WAV, M4A, OGG) up to 50 MB
  app.post(
    "/api/video/transcribe-upload",
    express.raw({ type: "*/*", limit: "50mb" }),
    async (req, res) => {
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buf.length === 0) {
          res.status(400).json({ error: "No video or audio file bytes were received." });
          return;
        }

        const rawMime = String(req.headers["x-file-mime"] || "video/mp4")
          .split(";")[0]
          .trim()
          .toLowerCase();
        const rawNameHeader = String(req.headers["x-file-name"] || "video.mp4");
        let fileName = "video.mp4";
        try {
          fileName = decodeURIComponent(rawNameHeader);
        } catch {
          fileName = rawNameHeader;
        }

        const ALLOWED_MEDIA_MIMES = new Set([
          "video/mp4",
          "video/webm",
          "video/quicktime",
          "video/x-m4v",
          "video/ogg",
          "audio/mpeg",
          "audio/mp3",
          "audio/mp4",
          "audio/x-m4a",
          "audio/wav",
          "audio/x-wav",
          "audio/webm",
          "audio/ogg",
          "audio/aac",
        ]);

        const effectiveMime =
          ALLOWED_MEDIA_MIMES.has(rawMime)
            ? rawMime === "audio/mp3"
              ? "audio/mpeg"
              : rawMime
            : /\.mp3$/i.test(fileName)
            ? "audio/mpeg"
            : /\.wav$/i.test(fileName)
            ? "audio/wav"
            : /\.m4a$/i.test(fileName)
            ? "audio/mp4"
            : /\.ogg$/i.test(fileName)
            ? "audio/ogg"
            : /\.webm$/i.test(fileName)
            ? "video/webm"
            : /\.mov$/i.test(fileName)
            ? "video/quicktime"
            : "video/mp4";

        const transcript = await transcribeBufferWithGemini(buf, effectiveMime, fileName);
        if (!transcript) {
          res.status(422).json({
            error: "Could not detect spoken dialogue in this file. You can paste or upload a .txt/.srt/.vtt transcript manually.",
          });
          return;
        }

        const cleanTitle = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
        res.json({
          title: cleanTitle || "Uploaded Video",
          transcript,
          language: "es",
          source: "gemini-upload",
        });
      } catch (error) {
        const message = extractReadableError(error) || "Failed to transcribe uploaded video/audio.";
        res.status(500).json({ error: message });
      }
    }
  );

  // Analyze any video + transcription with Gemini
  app.post("/api/gemini/analyze-video", async (req, res) => {
    try {
      const { videoUrl, videoTitle, transcript, uiLanguage = "ar", userLevel = "B1" } = req.body as {
        videoUrl?: string;
        videoTitle?: string;
        transcript?: string;
        uiLanguage?: string;
        userLevel?: string;
      };

      const rawTranscript = typeof transcript === "string" ? transcript : "";
      const cleanTranscript = prepareTranscriptForPrompt(rawTranscript);
      const cleanUrl = (videoUrl || "").trim();

      if (!cleanTranscript && !cleanUrl) {
        res.status(400).json({
          error: "Provide any video URL, upload a video/audio file, or paste a transcription to analyze.",
        });
        return;
      }

      const ai = getAiClient();
      const targetLanguageDesc = uiLangLabel(uiLanguage);

      const promptText = `You are an expert Spanish (ELE) language teacher.
Analyze the following Spanish video and/or transcript for a learner at CEFR level ${userLevel}.
Write all explanations, translations, nuances, pronunciation tips, quiz explanations, cultural notes, and the UI-language summary in ${targetLanguageDesc}.
Keep Spanish target terms, common expressions, examples, quotes, shadowing sentences, and quiz questions/options in natural Spanish.
Generate EXACTLY 10 items for each of these 6 arrays (keep each explanation concise, 1-2 short sentences so all 10 items are clear and crisp):
- Exactly 10 common Spanish expressions / idioms / conversational connectors from the video ("commonExpressions")
- Exactly 10 key vocabulary items ("vocabulary")
- Exactly 10 grammar points found in the video ("grammarPoints")
- Exactly 10 spoken sentences from the video for shadowing & pronunciation practice ("shadowingSentences")
- Exactly 10 fill-in-the-blank drills using expressions/words from the video ("clozeDrills", use "_____" for the blank)
- Exactly 10 comprehension quiz questions ("comprehensionQuiz")
- Plus 1 brief cultural/register note ("culturalNote")

Video URL: ${cleanUrl || "Not provided"}
Video Title: ${videoTitle || "Untitled Spanish Video"}

Transcription:
${cleanTranscript || "(No transcript text pasted — inspect the provided URL context and title to produce the educational breakdown.)"}`;

      const config: Record<string, unknown> = {
        systemInstruction:
          "You produce structured, pedagogically accurate Spanish learning analyses grounded strictly in the provided video transcript or URL context. Always provide exactly 10 items for commonExpressions, vocabulary, grammarPoints, shadowingSentences, clozeDrills, and comprehensionQuiz, keeping individual notes concise.",
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            estimatedLevel: { type: Type.STRING, description: "CEFR level like A1, A2, B1, or B2" },
            levelRationale: { type: Type.STRING },
            summarySpanish: { type: Type.STRING },
            summaryUiLang: { type: Type.STRING },
            culturalNote: { type: Type.STRING },
            keyThemes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            commonExpressions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  expression: { type: Type.STRING },
                  register: { type: Type.STRING, description: "e.g., Coloquial, Neutro, Formal, Modismo, Conector" },
                  meaningUiLang: { type: Type.STRING },
                  nuanceUiLang: { type: Type.STRING },
                  exampleFromVideo: { type: Type.STRING },
                  alternativeSpanish: { type: Type.STRING },
                  timestampSeconds: { type: Type.INTEGER, description: "Start time in seconds from transcript [MM:SS], or 0 if unavailable" },
                  timestampLabel: { type: Type.STRING, description: "Formatted timestamp like 00:32" },
                },
                required: [
                  "expression",
                  "register",
                  "meaningUiLang",
                  "nuanceUiLang",
                  "exampleFromVideo",
                  "alternativeSpanish",
                  "timestampSeconds",
                  "timestampLabel",
                ],
              },
            },
            shadowingSentences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sentenceSpanish: { type: Type.STRING },
                  translationUiLang: { type: Type.STRING },
                  pronunciationTipUiLang: { type: Type.STRING },
                  timestampSeconds: { type: Type.INTEGER },
                  timestampLabel: { type: Type.STRING },
                },
                required: [
                  "sentenceSpanish",
                  "translationUiLang",
                  "pronunciationTipUiLang",
                  "timestampSeconds",
                  "timestampLabel",
                ],
              },
            },
            clozeDrills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sentenceWithBlank: { type: Type.STRING, description: "Spanish sentence containing _____ where the expression/word goes" },
                  answer: { type: Type.STRING },
                  hintUiLang: { type: Type.STRING },
                },
                required: ["sentenceWithBlank", "answer", "hintUiLang"],
              },
            },
            vocabulary: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  partOfSpeech: { type: Type.STRING },
                  meaningUiLang: { type: Type.STRING },
                  exampleFromVideo: { type: Type.STRING },
                  usageNote: { type: Type.STRING },
                  timestampSeconds: { type: Type.INTEGER, description: "Start time in seconds from transcript [MM:SS], or 0 if unavailable" },
                  timestampLabel: { type: Type.STRING, description: "Formatted timestamp like 00:32" },
                },
                required: ["term", "partOfSpeech", "meaningUiLang", "exampleFromVideo", "usageNote", "timestampSeconds", "timestampLabel"],
              },
            },
            grammarPoints: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  structure: { type: Type.STRING },
                  explanationUiLang: { type: Type.STRING },
                  quoteFromVideo: { type: Type.STRING },
                  timestampSeconds: { type: Type.INTEGER, description: "Start time in seconds from transcript [MM:SS], or 0 if unavailable" },
                  timestampLabel: { type: Type.STRING, description: "Formatted timestamp like 00:32" },
                },
                required: ["structure", "explanationUiLang", "quoteFromVideo", "timestampSeconds", "timestampLabel"],
              },
            },
            comprehensionQuiz: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanationUiLang: { type: Type.STRING },
                },
                required: ["question", "options", "correctIndex", "explanationUiLang"],
              },
            },
            mediationPrompt: { type: Type.STRING },
          },
          required: [
            "title",
            "estimatedLevel",
            "levelRationale",
            "summarySpanish",
            "summaryUiLang",
            "culturalNote",
            "keyThemes",
            "commonExpressions",
            "shadowingSentences",
            "clozeDrills",
            "vocabulary",
            "grammarPoints",
            "comprehensionQuiz",
            "mediationPrompt",
          ],
        },
      };

      if (!cleanTranscript && cleanUrl) {
        config.tools = [{ urlContext: {} }];
      }

      const response = await generateWithRetry(ai, {
        contents: promptText,
        config,
      });

      const parsed = safeParseJsonObject(response.text || "{}");
      res.json(parsed);
    } catch (error) {
      const message = extractReadableError(error) || "Video analysis failed.";
      res.status(500).json({ error: message });
    }
  });

  // Evaluate Producción escrita / Mediación lingüística
  app.post("/api/gemini/evaluate-production", async (req, res) => {
    try {
      const {
        taskTitle,
        taskType,
        promptText,
        sourceText,
        userResponse,
        uiLanguage = "ar",
        userLevel = "B1",
      } = req.body as {
        taskTitle?: string;
        taskType?: string;
        promptText?: string;
        sourceText?: string;
        userResponse?: string;
        uiLanguage?: string;
        userLevel?: string;
      };

      if (!userResponse || userResponse.trim().length < 10) {
        res.status(400).json({ error: "Please write a longer response before requesting evaluation." });
        return;
      }

      const ai = getAiClient();
      const targetLanguageDesc = uiLangLabel(uiLanguage);

      const prompt = `Evaluate this Spanish learner submission.
Task Title: ${taskTitle || "Spanish Task"}
Task Type: ${taskType === "mediation" ? "Mediación lingüística" : "Producción escrita"}
Target CEFR Level: ${userLevel}
Instructions: ${promptText || ""}
${sourceText ? `Source Material:\n${sourceText}\n` : ""}
Student Submission:
${userResponse}

Provide strengths, concrete improvements, and detailed feedback in ${targetLanguageDesc}.
Provide the improved/corrected natural Spanish version in Spanish.`;

      const response = await generateWithRetry(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            "You are a certified DELE / CEFR Spanish examiner. Grade fairly, encouragingly, and specifically.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.INTEGER, description: "Score from 0 to 100" },
              estimatedCefr: { type: Type.STRING },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctedText: { type: Type.STRING },
              detailedFeedback: { type: Type.STRING },
            },
            required: ["score", "estimatedCefr", "strengths", "improvements", "correctedText", "detailedFeedback"],
          },
        },
      });

      const parsed = safeParseJsonObject(response.text || "{}");
      res.json(parsed);
    } catch (error) {
      const message = extractReadableError(error) || "Evaluation failed.";
      res.status(500).json({ error: message });
    }
  });

  // Evaluate Video Prompt answer (typed Spanish text and/or handwritten image upload)
  app.post("/api/gemini/evaluate-video-prompt", async (req, res) => {
    try {
      const {
        videoTitle,
        transcript,
        promptText,
        writtenAnswer,
        imageBase64,
        imageMimeType,
        uiLanguage = "ar",
        userLevel = "B1",
      } = req.body as {
        videoTitle?: string;
        transcript?: string;
        promptText?: string;
        writtenAnswer?: string;
        imageBase64?: string;
        imageMimeType?: string;
        uiLanguage?: string;
        userLevel?: string;
      };

      const cleanWritten = typeof writtenAnswer === "string" ? writtenAnswer.trim() : "";
      const hasImage = typeof imageBase64 === "string" && imageBase64.trim().length > 0;

      if (cleanWritten.length < 5 && !hasImage) {
        res.status(400).json({ error: "Please write an answer or upload a photo of your handwritten response." });
        return;
      }

      const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
      const parts: Array<Record<string, unknown>> = [];

      if (hasImage) {
        const mime = typeof imageMimeType === "string" ? imageMimeType.toLowerCase().trim() : "";
        if (!ALLOWED_MIMES.has(mime)) {
          res.status(400).json({ error: "Unsupported image format. Please upload JPG, PNG, or WEBP." });
          return;
        }
        const strippedBase64 = imageBase64!.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
        if (!/^[A-Za-z0-9+/=]+$/.test(strippedBase64) || strippedBase64.length > 8_500_000) {
          res.status(400).json({ error: "Invalid or oversized image payload." });
          return;
        }
        parts.push({
          inlineData: {
            mimeType: mime,
            data: strippedBase64,
          },
        });
      }

      const ai = getAiClient();
      const targetLanguageDesc = uiLangLabel(uiLanguage);
      const clippedTranscript = typeof transcript === "string" ? transcript.slice(0, 3500) : "";

      const evaluationPrompt = `You are a certified DELE / CEFR Spanish examiner.
The learner watched a Spanish video ("${videoTitle || "Spanish Video"}") and responded to this Video Prompt:
Prompt: ${promptText || "Summarize and respond to the video in Spanish."}

${clippedTranscript ? `Video Transcript Context:\n${clippedTranscript}\n` : ""}
Target CEFR Level: ${userLevel}
${cleanWritten ? `Typed Answer from Learner:\n${cleanWritten}\n` : ""}
${hasImage ? "A photo of the learner's handwritten Spanish answer is attached above. Carefully read every word of the handwriting." : ""}

Instructions:
1. In "transcribedText", put the exact Spanish text read from the handwritten image (preserving the learner's original spelling/grammar mistakes so they can see what was read), combined with any typed text if both were provided.
2. Grade the response fairly from 0 to 100 and estimate its CEFR level (A1, A2, B1, or B2).
3. List specific "corrections" as objects { original, corrected, explanation }, where "original" is the erroneous phrase, "corrected" is the natural Spanish fix, and "explanation" is in ${targetLanguageDesc}.
4. Provide "strengths", "improvements", and "detailedFeedback" in ${targetLanguageDesc}.
5. Provide "correctedText" as the complete, polished, natural Spanish version of the learner's answer.`;

      parts.push({ text: evaluationPrompt });

      const response = await generateWithRetry(ai, {
        contents: { parts },
        config: {
          systemInstruction:
            "You accurately read Spanish learner handwriting from images, correct grammar/spelling/vocabulary errors precisely, and deliver encouraging, structured CEFR-aligned feedback.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.INTEGER, description: "Score from 0 to 100" },
              estimatedCefr: { type: Type.STRING },
              transcribedText: { type: Type.STRING },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
              corrections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    original: { type: Type.STRING },
                    corrected: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ["original", "corrected", "explanation"],
                },
              },
              correctedText: { type: Type.STRING },
              detailedFeedback: { type: Type.STRING },
            },
            required: [
              "score",
              "estimatedCefr",
              "transcribedText",
              "strengths",
              "improvements",
              "corrections",
              "correctedText",
              "detailedFeedback",
            ],
          },
        },
      });

      const parsed = safeParseJsonObject(response.text || "{}");
      res.json(parsed);
    } catch (error) {
      const message = extractReadableError(error) || "Prompt evaluation failed.";
      res.status(500).json({ error: message });
    }
  });

  // Generate fresh Reading Comprehension passage
  app.post("/api/gemini/generate-reading", async (req, res) => {
    try {
      const { userLevel = "B1", uiLanguage = "ar", topic = "" } = req.body as {
        userLevel?: string;
        uiLanguage?: string;
        topic?: string;
      };

      const ai = getAiClient();
      const targetLanguageDesc = uiLangLabel(uiLanguage);

      const response = await generateWithRetry(ai, {
        contents: `Create an engaging Spanish reading comprehension passage calibrated strictly to CEFR level ${userLevel}${topic ? ` about: ${topic}` : ""}.
Include:
- An authentic Spanish title and short category label (e.g., Cultura, Sociedad, Correo, Artículo)
- 2-3 rich paragraphs in Spanish
- 5 key vocabulary items from the text with meanings in ${targetLanguageDesc}
- 3 multiple-choice comprehension questions in Spanish with 4 options each, the correct index (0-3), and explanations in ${targetLanguageDesc}.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              category: { type: Type.STRING },
              estimatedMinutes: { type: Type.INTEGER },
              text: { type: Type.STRING },
              glossary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    word: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ["word", "meaning"],
                },
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ["question", "options", "correctIndex", "explanation"],
                },
              },
            },
            required: ["title", "category", "estimatedMinutes", "text", "glossary", "questions"],
          },
        },
      });

      const parsed = safeParseJsonObject(response.text || "{}");
      res.json(parsed);
    } catch (error) {
      const message = extractReadableError(error) || "Reading generation failed.";
      res.status(500).json({ error: message });
    }
  });

  // Generate fresh Listening Comprehension script + quiz
  app.post("/api/gemini/generate-listening", async (req, res) => {
    try {
      const { userLevel = "B1", uiLanguage = "ar" } = req.body as {
        userLevel?: string;
        uiLanguage?: string;
      };

      const ai = getAiClient();
      const targetLanguageDesc = uiLangLabel(uiLanguage);

      const response = await generateWithRetry(ai, {
        contents: `Create a natural Spanish listening comprehension exercise (spoken monologue or realistic everyday situation) calibrated strictly to CEFR level ${userLevel}.
Include:
- Title and short context description in ${targetLanguageDesc}
- Natural spoken Spanish transcript (around 90-140 words)
- 3 comprehension questions in Spanish with 4 options each, correctIndex (0-3), and explanation in ${targetLanguageDesc}.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              contextUiLang: { type: Type.STRING },
              transcript: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ["question", "options", "correctIndex", "explanation"],
                },
              },
            },
            required: ["title", "contextUiLang", "transcript", "questions"],
          },
        },
      });

      const parsed = safeParseJsonObject(response.text || "{}");
      res.json(parsed);
    } catch (error) {
      const message = extractReadableError(error) || "Listening generation failed.";
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req, res) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AulaViva server running on http://localhost:${PORT}`);
  });
}

startServer();
