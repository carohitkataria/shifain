import "server-only";
import { GoogleGenerativeAI, type ResponseSchema } from "@google/generative-ai";
import Anthropic from "@anthropic-ai/sdk";
import { available, geminiBaseUrl, noteError, noteFailure, noteSuccess, withGeminiModel } from "./providers";
import { toGeminiSchema } from "./plan-schema";
import { READING_SCHEMA, normaliseReading, readingPrompt, type FileReading } from "../case-reader-rules";

/**
 * Reads one report (or the patient's own words) into the fields of the case
 * file. It copies what is stated and marks what is unclear; it never adds a
 * finding of its own. Gemini first, then Claude, like the rest of the site.
 * Null when neither could read it: the file is kept and a coordinator reads it.
 */
const CLAUDE_MODEL = process.env.ANTHROPIC_CHAT_MODEL?.trim() || process.env.ANTHROPIC_MODEL?.trim() || "claude-haiku-5-5";
const TIMEOUT_MS = 45_000;
const MAX_TOKENS = 8_000;
const CLAUDE_READABLE = /^(application\/pdf|image\/(png|jpeg|webp|gif))$/;
const READABLE = /^(application\/pdf|image\/(png|jpeg|webp|gif|heic|heif))$/;

export type ReadableFile = { fileId: string; filename: string; mediaType: string; body: Buffer };
type Input = { file: ReadableFile } | { words: string };
type Schema = Record<string, unknown>;

async function askGemini(model: string, timeoutMs: number, input: Input, prompt: { system: string; user: string }, schema: Schema): Promise<unknown> {
  const parts =
    "file" in input
      ? [{ inlineData: { mimeType: input.file.mediaType, data: input.file.body.toString("base64") } }, { text: prompt.user }]
      : [{ text: `${prompt.user}\n\n${input.words}` }];
  const result = await new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)
    .getGenerativeModel(
      {
        model,
        systemInstruction: prompt.system,
        generationConfig: { responseMimeType: "application/json", responseSchema: toGeminiSchema(schema as never) as unknown as ResponseSchema, temperature: 0, maxOutputTokens: MAX_TOKENS },
      },
      { timeout: timeoutMs, baseUrl: geminiBaseUrl() },
    )
    .generateContent({ contents: [{ role: "user", parts }] });
  return JSON.parse(result.response.text());
}

async function askClaude(input: Input, prompt: { system: string; user: string }, schema: Schema): Promise<unknown> {
  const content: Anthropic.ContentBlockParam[] = [];
  if ("file" in input) {
    const data = input.file.body.toString("base64");
    content.push(
      input.file.mediaType === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
        : { type: "image", source: { type: "base64", media_type: input.file.mediaType as "image/png" | "image/jpeg" | "image/webp" | "image/gif", data } },
    );
  }
  content.push({ type: "text", text: "file" in input ? prompt.user : `${prompt.user}\n\n${input.words}` });
  const response = await new Anthropic().messages.create(
    {
      model: CLAUDE_MODEL,
      max_tokens: MAX_TOKENS,
      system: prompt.system,
      messages: [{ role: "user", content }],
      tools: [{ name: "form", description: "The form, filled in only with what is stated.", input_schema: schema as Anthropic.Tool.InputSchema }],
      tool_choice: { type: "tool", name: "form" },
    },
    { timeout: TIMEOUT_MS, maxRetries: 0 },
  );
  const block = response.content.find((item) => item.type === "tool_use");
  return block && block.type === "tool_use" ? block.input : null;
}

/** Asks each provider in turn for a filled-in form; null when none could. */
export async function readIntoForm(input: Input, prompt: { system: string; user: string }, schema: Schema): Promise<unknown> {
  if ("file" in input && !READABLE.test(input.file.mediaType)) return null;
  if (available("gemini")) {
    try {
      const answer = await withGeminiModel((model) => askGemini(model, TIMEOUT_MS, input, prompt, schema), { tier: "chat", timeoutMs: TIMEOUT_MS, attempts: 2, budgetMs: 70_000 });
      if (answer) return answer;
    } catch (error) {
      console.error("[shifain] Gemini could not read a file for the case:", error);
      noteFailure("gemini", error);
    }
  }
  // iPhone HEIC photos are read by Gemini only.
  if (available("claude") && (!("file" in input) || CLAUDE_READABLE.test(input.file.mediaType))) {
    try {
      const answer = await askClaude(input, prompt, schema);
      noteSuccess("claude", CLAUDE_MODEL);
      if (answer) return answer;
    } catch (error) {
      console.error("[shifain] Claude could not read a file for the case:", error);
      noteError("claude", CLAUDE_MODEL, error);
      noteFailure("claude", error);
    }
  }
  return null;
}

const today = () => new Date().toISOString().slice(0, 10);

export async function readFileForCase(file: ReadableFile, language: string): Promise<FileReading | null> {
  const raw = await readIntoForm({ file }, readingPrompt(language, "file"), READING_SCHEMA);
  return raw ? normaliseReading(raw, { fileId: file.fileId, filename: file.filename }, today()) : null;
}

export async function readWordsForCase(words: string, language: string): Promise<FileReading | null> {
  const raw = await readIntoForm({ words }, readingPrompt(language, "words"), READING_SCHEMA);
  return raw ? normaliseReading(raw, { fileId: "words", filename: "" }, today()) : null;
}
