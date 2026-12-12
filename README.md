# gemini-image-mcp

A Node.js tool that generates and edits images with the Gemini API. It runs as an MCP server over stdio and also works as a plain JavaScript module.

Status: Working code from a single commit (February 2026). It supports text-to-image generation, image editing and multi-turn editing sessions. It has no tests and no CI. In December 2026 the server started and listed its five tools without an API key. Image generation was not re-run for this README, because it needs a Gemini API key.

## What it does

- Generates an image from a text prompt and saves it to a file (`generate_image`).
- Edits an existing image (PNG, JPEG, WebP or GIF) with a text prompt (`edit_image`).
- Keeps a multi-turn editing session in memory so that later prompts can build on earlier results (`start_image_session`, `continue_image_session`).
- Lets you set the aspect ratio (`1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `4:5`, `5:4`, `9:16`, `16:9`, `21:9`), the image size (`1K`, `2K`, `4K`) and the model.
- Returns the available options on request (`get_image_config_info`).

## How it works

- `gemini-image.js` holds the logic. It calls the Gemini API through the `@google/genai` package and writes the returned image data to the output path. The default model is `gemini-3-pro-image-preview`. The fallback model named in the error message is `gemini-2.5-flash-image`. If the API returns a 429 or 503 error, the function returns a message that suggests the fallback model. It does not retry on its own.
- `server.js` is the MCP server. It uses `@modelcontextprotocol/sdk` with a stdio transport and registers five tools. Tool inputs are checked with `zod`. Editing sessions are stored in an in-memory `Map`, so they are lost when the server stops.
- The API key is read from the `GEMINI_API_KEY` environment variable. `dotenv` loads it from a `.env` file in the current working directory. `.env.example` shows the format.
- `CLAUDE.md` tells Claude Code how to use the tools. Its note that output goes to `../output/` is a convention for that agent. The code itself writes to the path you give.

## How to run

Install the dependencies:

```bash
cd gemini-image-mcp
npm install
```

Set the API key:

```bash
cp .env.example .env
# put your real API key in .env
```

Option 1: register it as an MCP server in Claude Code. Run the command from the repository folder, so that `server.js` and `.env` are found.

```bash
claude mcp add --transport stdio gemini-image -- node server.js
```

After that you can ask Claude Code in plain language, for example:

- "Generate a cat image and save it as cat.png."
- "Change the background of cat.png to space and save it as cat-space.png."
- "Start an image editing session and draw a mountain landscape", then "add a lake".

MCP tools:

| Tool | Description |
|------|-------------|
| `generate_image` | Text to image |
| `edit_image` | Edit an existing image with a prompt |
| `start_image_session` | Start a multi-turn editing session |
| `continue_image_session` | Continue a session |
| `get_image_config_info` | Show the available options |

Option 2: use it as a JavaScript module (ES modules; `package.json` sets `"type": "module"`).

```js
import { generateImage, editImage, createSession } from './gemini-image.js';

// Generate an image
await generateImage('a cat', { output: './cat.png' });

// Edit an image
await editImage('./cat.png', 'change the background to space', { output: './cat-space.png' });

// Multi-turn session
const session = createSession();
await session.send('a mountain landscape', { output: './v1.png' });
await session.send('add a lake', { output: './v2.png' });
await session.sendWithImage('./photo.png', 'change the style', { output: './v3.png' });
```

To start the MCP server by hand, run `npm start` (it runs `node server.js`).

## Options

- **aspectRatio**: `"1:1"`, `"2:3"`, `"3:2"`, `"3:4"`, `"4:3"`, `"4:5"`, `"5:4"`, `"9:16"`, `"16:9"`, `"21:9"`
- **imageSize**: `"1K"` (default), `"2K"`, `"4K"`. The K must be uppercase. The code notes that 4K is supported only by the pro model.
- **model**: default `gemini-3-pro-image-preview`
- Gemini API documentation: https://ai.google.dev/gemini-api/docs/image-generation

## License

MIT. See [LICENSE](LICENSE).

## 한국어

Gemini API를 활용한 이미지 생성/편집 도구. MCP 서버와 JS 모듈 두 가지 방식으로 사용 가능.

### 설치

```bash
cd gemini-image-mcp
npm install
```

### API 키 설정

```bash
cp .env.example .env
# .env 파일에 실제 API 키 입력
```

### 사용법 1: MCP 서버 (Claude Code)

```bash
claude mcp add --transport stdio gemini-image -- node server.js
```

등록 후 Claude Code에서 자연어로 사용:
- "고양이 이미지 하나 생성해서 cat.png로 저장해줘"
- "cat.png에서 배경을 우주로 바꿔서 cat-space.png로 저장해줘"
- "이미지 편집 세션 시작해서 산 풍경 그려줘" → "호수 추가해줘"

### MCP 도구 목록

| 도구 | 설명 |
|------|------|
| `generate_image` | 텍스트 → 이미지 생성 |
| `edit_image` | 기존 이미지 + 프롬프트 → 편집 |
| `start_image_session` | 멀티턴 편집 세션 시작 |
| `continue_image_session` | 세션 이어서 편집 |
| `get_image_config_info` | 설정 옵션 정보 확인 |

### 사용법 2: JS 모듈

```js
import { generateImage, editImage, createSession } from './gemini-image.js';

// 이미지 생성
await generateImage('고양이', { output: './cat.png' });

// 이미지 편집
await editImage('./cat.png', '배경을 우주로', { output: './cat-space.png' });

// 멀티턴 세션
const session = createSession();
await session.send('산 풍경', { output: './v1.png' });
await session.send('호수 추가', { output: './v2.png' });
await session.sendWithImage('./photo.png', '스타일 변경', { output: './v3.png' });
```

### 설정 옵션

- **aspectRatio**: `"1:1"`, `"2:3"`, `"3:2"`, `"3:4"`, `"4:3"`, `"4:5"`, `"5:4"`, `"9:16"`, `"16:9"`, `"21:9"`
- **imageSize**: `"1K"` (기본), `"2K"`, `"4K"`
- **model**: 기본 `gemini-3-pro-image-preview`
- 참고 문서: https://ai.google.dev/gemini-api/docs/image-generation?hl=ko
