# Gemini 이미지 도구

## 방법 1: MCP 도구 (자연어)
이미지 생성/편집이 필요하면 gemini-image MCP 도구를 사용.
- `generate_image` — 텍스트로 이미지 생성
- `edit_image` — 기존 이미지 편집
- `start_image_session` — 멀티턴 편집 세션 시작
- `continue_image_session` — 세션 이어서 편집
- `get_image_config_info` — 설정 옵션 확인

## 방법 2: JS 모듈 (코드에서 import)
코드에서 프로그래밍적으로 이미지 처리가 필요할 때:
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

## 기본 출력 경로
이미지 출력 경로는 프로젝트 상위 디렉토리의 `../output/`을 사용. 프로젝트 내부가 아닌 바깥 디렉토리에 저장.

## 설정 옵션
- **aspectRatio**: `"1:1"`, `"2:3"`, `"3:2"`, `"3:4"`, `"4:3"`, `"4:5"`, `"5:4"`, `"9:16"`, `"16:9"`, `"21:9"`
- **imageSize**: `"1K"` (기본), `"2K"`, `"4K"` — 반드시 대문자 K

## API 키
환경변수 `GEMINI_API_KEY` 사용. 프로젝트 루트의 `.env` 파일에 설정.
