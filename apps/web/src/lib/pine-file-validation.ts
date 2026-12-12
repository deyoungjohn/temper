"use client";

const MAX_PINE_FILE_BYTES = 256 * 1024; // 256 KB

export interface PineFileValidationResult {
  ok: boolean;
  content?: string;
  fileName?: string;
  error?: string;
}

/**
 * Strict client-side validation for uploaded/dropped TradingView Pine Script files.
 * Rejects non-.pine extensions, empty/oversized files, binary blobs, and arbitrary
 * text/log files that lack genuine Pine Script headers or declarations.
 */
export async function validatePineUploadFile(
  file: File | null | undefined
): Promise<PineFileValidationResult> {
  if (!file) {
    return { ok: false, error: "No file selected." };
  }

  const name = file.name.trim();
  if (!/\.pine$/i.test(name)) {
    return {
      ok: false,
      error: "Only .pine files are accepted. Please select a TradingView Pine Script (.pine) file.",
    };
  }

  if (file.size === 0) {
    return {
      ok: false,
      error: "The selected .pine file is empty.",
    };
  }

  if (file.size > MAX_PINE_FILE_BYTES) {
    return {
      ok: false,
      error: "Pine Script file exceeds the 256 KB size limit.",
    };
  }

  const text = await file.text();
  if (!text.trim()) {
    return {
      ok: false,
      error: "The selected .pine file contains no code.",
    };
  }

  // Reject binary / non-UTF8 payloads
  if (text.includes("\u0000")) {
    return {
      ok: false,
      error: "Unsupported binary file. Please upload a plain-text TradingView .pine script.",
    };
  }

  // Verify genuine Pine Script header or declaration so renamed .txt/.log files are rejected
  const hasPineVersion = /\/\/@version\s*=\s*[1-6]\b/.test(text);
  const hasPineDeclaration = /\b(?:strategy|indicator|study)\s*\(/.test(text);
  if (!hasPineVersion && !hasPineDeclaration) {
    return {
      ok: false,
      error:
        "This file does not appear to be valid Pine Script. Include a //@version=5 header or strategy()/indicator() declaration.",
    };
  }

  return {
    ok: true,
    content: text,
    fileName: name,
  };
}
