import { GoogleGenAI } from "@google/genai";
import fs from "fs";
import path from "path";
import "dotenv/config";

const DEFAULT_MODEL = "gemini-3-pro-image-preview";
const FALLBACK_MODEL = "gemini-2.5-flash-image";

const VALID_ASPECT_RATIOS = [
  "1:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "21:9",
];
const VALID_IMAGE_SIZES = ["1K", "2K", "4K"];

function getAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY 환경변수가 설정되지 않았습니다. .env 파일을 확인하세요."
    );
  }
  return new GoogleGenAI({ apiKey });
}

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function resolveOutput(outputPath) {
  return path.resolve(outputPath);
}

function extractImageFromResponse(response) {
  const candidates = response.candidates || [];
  for (const candidate of candidates) {
    const parts = candidate.content?.parts || [];
    for (const part of parts) {
      if (part.inlineData && part.inlineData.data) {
        return {
          data: part.inlineData.data,
          mimeType: part.inlineData.mimeType || "image/png",
        };
      }
    }
  }
  return null;
}

function extractTextFromResponse(response) {
  return response.text || "";
}

function getMimeTypeFromPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
  };
  return mimeTypes[ext] || "image/png";
}

function getExtFromMimeType(mimeType) {
  const extensions = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
  };
  return extensions[mimeType] || ".png";
}

function isOverloadError(error) {
  const msg = String(error?.message || error || "");
  const status = error?.status || error?.httpStatusCode || 0;
  return (
    status === 429 ||
    status === 503 ||
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("overloaded")
  );
}

function buildConfig(options = {}) {
  const config = {
    responseModalities: ["TEXT", "IMAGE"],
  };
  if (options.aspectRatio) {
    config.aspectRatio = options.aspectRatio;
  }
  if (options.imageSize) {
    config.imageSize = options.imageSize;
  }
  return config;
}

// ─── 1. generateImage ───────────────────────────────────────────────

export async function generateImage(prompt, options = {}) {
  const ai = getAI();
  const model = options.model || DEFAULT_MODEL;
  const outputPath = resolveOutput(
    options.output || options.outputPath || "./generated.png"
  );

  const config = buildConfig(options);

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config,
    });

    const image = extractImageFromResponse(response);
    const text = extractTextFromResponse(response);

    if (!image) {
      const fallbackMsg = text || "이미지가 생성되지 않았습니다.";
      return { success: false, text: fallbackMsg, outputPath: null };
    }

    ensureDir(outputPath);
    const finalPath = outputPath.match(/\.\w+$/)
      ? outputPath
      : outputPath + getExtFromMimeType(image.mimeType);

    fs.writeFileSync(finalPath, Buffer.from(image.data, "base64"));

    return { success: true, outputPath: finalPath, text: text || "" };
  } catch (error) {
    if (isOverloadError(error)) {
      return {
        success: false,
        text: `API 과부하 에러 (${model}). model: "${FALLBACK_MODEL}" 옵션으로 다시 시도해보세요.`,
        outputPath: null,
        overloaded: true,
      };
    }
    throw error;
  }
}

// ─── 2. editImage ───────────────────────────────────────────────────

export async function editImage(imagePath, prompt, options = {}) {
  const ai = getAI();
  const model = options.model || DEFAULT_MODEL;
  const outputPath = resolveOutput(
    options.output || options.outputPath || "./edited.png"
  );

  const absImagePath = path.resolve(imagePath);
  if (!fs.existsSync(absImagePath)) {
    throw new Error(`이미지 파일을 찾을 수 없습니다: ${absImagePath}`);
  }

  const imageData = fs.readFileSync(absImagePath);
  const base64Image = imageData.toString("base64");
  const mimeType = getMimeTypeFromPath(absImagePath);

  const config = buildConfig(options);

  const contents = [
    {
      inlineData: {
        mimeType,
        data: base64Image,
      },
    },
    { text: prompt },
  ];

  try {
    const response = await ai.models.generateContent({
      model,
      contents,
      config,
    });

    const image = extractImageFromResponse(response);
    const text = extractTextFromResponse(response);

    if (!image) {
      const fallbackMsg = text || "편집된 이미지가 생성되지 않았습니다.";
      return { success: false, text: fallbackMsg, outputPath: null };
    }

    ensureDir(outputPath);
    const finalPath = outputPath.match(/\.\w+$/)
      ? outputPath
      : outputPath + getExtFromMimeType(image.mimeType);

    fs.writeFileSync(finalPath, Buffer.from(image.data, "base64"));

    return { success: true, outputPath: finalPath, text: text || "" };
  } catch (error) {
    if (isOverloadError(error)) {
      return {
        success: false,
        text: `API 과부하 에러 (${model}). model: "${FALLBACK_MODEL}" 옵션으로 다시 시도해보세요.`,
        outputPath: null,
        overloaded: true,
      };
    }
    throw error;
  }
}

// ─── 3. createSession (멀티턴) ──────────────────────────────────────

export function createSession(options = {}) {
  const ai = getAI();
  const model = options.model || DEFAULT_MODEL;
  const config = buildConfig(options);

  const chat = ai.chats.create({
    model,
    config,
  });

  return {
    async send(prompt, sendOptions = {}) {
      const outputPath = resolveOutput(
        sendOptions.output || sendOptions.outputPath || "./session-output.png"
      );

      try {
        const response = await chat.sendMessage({
          message: prompt,
        });

        const image = extractImageFromResponse(response);
        const text = extractTextFromResponse(response);

        if (!image) {
          const fallbackMsg = text || "이미지가 생성되지 않았습니다.";
          return { success: false, text: fallbackMsg, outputPath: null };
        }

        ensureDir(outputPath);
        const finalPath = outputPath.match(/\.\w+$/)
          ? outputPath
          : outputPath + getExtFromMimeType(image.mimeType);

        fs.writeFileSync(finalPath, Buffer.from(image.data, "base64"));

        return { success: true, outputPath: finalPath, text: text || "" };
      } catch (error) {
        if (isOverloadError(error)) {
          return {
            success: false,
            text: `API 과부하 에러 (${model}). model: "${FALLBACK_MODEL}" 옵션으로 다시 시도해보세요.`,
            outputPath: null,
            overloaded: true,
          };
        }
        throw error;
      }
    },

    async sendWithImage(imagePath, prompt, sendOptions = {}) {
      const outputPath = resolveOutput(
        sendOptions.output || sendOptions.outputPath || "./session-output.png"
      );

      const absImagePath = path.resolve(imagePath);
      if (!fs.existsSync(absImagePath)) {
        throw new Error(`이미지 파일을 찾을 수 없습니다: ${absImagePath}`);
      }

      const imageData = fs.readFileSync(absImagePath);
      const base64Image = imageData.toString("base64");
      const mimeType = getMimeTypeFromPath(absImagePath);

      const message = [
        {
          inlineData: {
            mimeType,
            data: base64Image,
          },
        },
        { text: prompt },
      ];

      try {
        const response = await chat.sendMessage({ message });

        const image = extractImageFromResponse(response);
        const text = extractTextFromResponse(response);

        if (!image) {
          const fallbackMsg = text || "편집된 이미지가 생성되지 않았습니다.";
          return { success: false, text: fallbackMsg, outputPath: null };
        }

        ensureDir(outputPath);
        const finalPath = outputPath.match(/\.\w+$/)
          ? outputPath
          : outputPath + getExtFromMimeType(image.mimeType);

        fs.writeFileSync(finalPath, Buffer.from(image.data, "base64"));

        return { success: true, outputPath: finalPath, text: text || "" };
      } catch (error) {
        if (isOverloadError(error)) {
          return {
            success: false,
            text: `API 과부하 에러 (${model}). model: "${FALLBACK_MODEL}" 옵션으로 다시 시도해보세요.`,
            outputPath: null,
            overloaded: true,
          };
        }
        throw error;
      }
    },
  };
}

// ─── 4. getConfigInfo ───────────────────────────────────────────────

export function getConfigInfo() {
  return {
    aspectRatios: VALID_ASPECT_RATIOS,
    imageSizes: VALID_IMAGE_SIZES,
    models: {
      default: DEFAULT_MODEL,
      fallback: FALLBACK_MODEL,
      notes: "4K는 pro 모델에서만 지원됩니다.",
    },
    docs: "https://ai.google.dev/gemini-api/docs/image-generation?hl=ko",
  };
}
