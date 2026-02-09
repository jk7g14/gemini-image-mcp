import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { randomUUID } from "crypto";
import "dotenv/config";

import {
  generateImage,
  editImage,
  createSession,
  getConfigInfo,
} from "./gemini-image.js";

const sessions = new Map(); // sessionId → session 객체

const server = new McpServer({
  name: "gemini-image",
  version: "1.0.0",
});

// ─── 1. generate_image ──────────────────────────────────────────────

server.tool(
  "generate_image",
  "텍스트 프롬프트로 이미지를 생성합니다",
  {
    prompt: z.string().describe("이미지 생성을 위한 텍스트 프롬프트"),
    outputPath: z.string().describe("생성된 이미지를 저장할 파일 경로"),
    aspectRatio: z
      .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"])
      .optional()
      .describe("이미지 비율 (기본: 1:1)"),
    imageSize: z
      .enum(["1K", "2K", "4K"])
      .optional()
      .describe("이미지 크기 (기본: 1K). 4K는 pro 모델만 지원"),
    model: z
      .string()
      .optional()
      .describe("사용할 모델 (기본: gemini-3-pro-image-preview)"),
  },
  async ({ prompt, outputPath, aspectRatio, imageSize, model }) => {
    try {
      const result = await generateImage(prompt, {
        outputPath,
        aspectRatio,
        imageSize,
        model,
      });

      if (!result.success) {
        return {
          content: [{ type: "text", text: result.text }],
          isError: !result.overloaded,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `이미지가 생성되었습니다: ${result.outputPath}${result.text ? "\n\n" + result.text : ""}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `이미지 생성 실패: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ─── 2. edit_image ──────────────────────────────────────────────────

server.tool(
  "edit_image",
  "기존 이미지를 프롬프트에 따라 편집합니다",
  {
    imagePath: z.string().describe("편집할 원본 이미지 파일 경로"),
    prompt: z.string().describe("이미지 편집 지시사항"),
    outputPath: z.string().describe("편집된 이미지를 저장할 파일 경로"),
    aspectRatio: z
      .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"])
      .optional()
      .describe("출력 이미지 비율"),
    imageSize: z
      .enum(["1K", "2K", "4K"])
      .optional()
      .describe("출력 이미지 크기 (기본: 1K)"),
    model: z
      .string()
      .optional()
      .describe("사용할 모델"),
  },
  async ({ imagePath, prompt, outputPath, aspectRatio, imageSize, model }) => {
    try {
      const result = await editImage(imagePath, prompt, {
        outputPath,
        aspectRatio,
        imageSize,
        model,
      });

      if (!result.success) {
        return {
          content: [{ type: "text", text: result.text }],
          isError: !result.overloaded,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `이미지가 편집되었습니다: ${result.outputPath}${result.text ? "\n\n" + result.text : ""}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `이미지 편집 실패: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ─── 3. start_image_session ─────────────────────────────────────────

server.tool(
  "start_image_session",
  "멀티턴 이미지 편집 세션을 시작합니다. 이전 맥락을 유지하며 반복 수정이 가능합니다.",
  {
    prompt: z.string().describe("첫 번째 이미지 생성/편집 지시사항"),
    outputPath: z.string().describe("결과 이미지를 저장할 파일 경로"),
    imagePath: z
      .string()
      .optional()
      .describe("편집할 원본 이미지 경로 (없으면 텍스트로 새 이미지 생성)"),
    aspectRatio: z
      .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"])
      .optional()
      .describe("이미지 비율"),
    imageSize: z
      .enum(["1K", "2K", "4K"])
      .optional()
      .describe("이미지 크기 (기본: 1K)"),
    model: z
      .string()
      .optional()
      .describe("사용할 모델"),
  },
  async ({ prompt, outputPath, imagePath, aspectRatio, imageSize, model }) => {
    try {
      const sessionId = randomUUID();
      const session = createSession({ aspectRatio, imageSize, model });
      sessions.set(sessionId, session);

      let result;
      if (imagePath) {
        result = await session.sendWithImage(imagePath, prompt, { outputPath });
      } else {
        result = await session.send(prompt, { outputPath });
      }

      if (!result.success) {
        return {
          content: [
            {
              type: "text",
              text: `세션 생성됨 (ID: ${sessionId})\n\n${result.text}`,
            },
          ],
          isError: !result.overloaded,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `세션이 시작되었습니다.\n세션 ID: ${sessionId}\n저장 경로: ${result.outputPath}${result.text ? "\n\n" + result.text : ""}\n\ncontinue_image_session 도구로 이 세션을 이어서 편집할 수 있습니다.`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `세션 시작 실패: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ─── 4. continue_image_session ──────────────────────────────────────

server.tool(
  "continue_image_session",
  "기존 멀티턴 세션을 이어서 이미지를 편집합니다. 이전 대화 맥락이 유지됩니다.",
  {
    sessionId: z.string().describe("start_image_session에서 받은 세션 ID"),
    prompt: z.string().describe("추가 편집 지시사항"),
    outputPath: z.string().describe("결과 이미지를 저장할 파일 경로"),
    imagePath: z
      .string()
      .optional()
      .describe("추가로 참조할 이미지 경로 (선택사항)"),
  },
  async ({ sessionId, prompt, outputPath, imagePath }) => {
    try {
      const session = sessions.get(sessionId);
      if (!session) {
        return {
          content: [
            {
              type: "text",
              text: `세션을 찾을 수 없습니다 (ID: ${sessionId}). start_image_session으로 새 세션을 시작하세요.`,
            },
          ],
          isError: true,
        };
      }

      let result;
      if (imagePath) {
        result = await session.sendWithImage(imagePath, prompt, { outputPath });
      } else {
        result = await session.send(prompt, { outputPath });
      }

      if (!result.success) {
        return {
          content: [{ type: "text", text: result.text }],
          isError: !result.overloaded,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `이미지가 편집되었습니다: ${result.outputPath}${result.text ? "\n\n" + result.text : ""}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `세션 편집 실패: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// ─── 5. get_image_config_info ───────────────────────────────────────

server.tool(
  "get_image_config_info",
  "이미지 생성/편집에 사용 가능한 설정 옵션 정보를 반환합니다",
  async () => {
    const info = getConfigInfo();
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(info, null, 2),
        },
      ],
    };
  }
);

// ─── 서버 실행 ──────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("gemini-image MCP 서버가 시작되었습니다.");
}

main().catch((error) => {
  console.error("서버 시작 실패:", error);
  process.exit(1);
});
