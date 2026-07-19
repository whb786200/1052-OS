# Codex and Image Routing

## What exists today

- `1052-OS -> Codex` is already wired through `codex-proxy -> ccNexus`
- `1052-OS -> image generation` is already wired through the built-in `image_generate` tool
- Chat-side routing already prefers `image-pack -> image_generate` for image requests

## Runtime paths

- `codex`
  - Tool: `backend/src/modules/agent/tools/codex.tools.ts`
  - Proxy: `backend/src/modules/codex-proxy/codex-proxy.routes.ts`
  - Mounted from: `repo-pack`
- `image_generate`
  - Tool: `backend/src/modules/agent/tools/image.tools.ts`
  - Service: `backend/src/modules/images/image-generation.service.ts`
  - Mounted from: `image-pack`
  - Output path: `/api/generated-images/...`

## Routing rule

- Image creation requests should go to `image-pack -> image_generate`
- Coding and technical requests should go to `repo-pack -> codex`

This rule is already encoded in:

- `backend/src/modules/agent/agent.p0.service.ts`
- `backend/src/modules/agent/agent.prompt.service.ts`
- `backend/src/modules/agent/agent.pack.service.ts`

## Minimal chat API example

```http
POST /api/agent/chat
Content-Type: application/json

{
  "messages": [
    {
      "role": "user",
      "content": "生成一张极简风的黑猫海报，白底，单个主体，适合做封面"
    }
  ]
}
```

If `imageGeneration.baseUrl`, `imageGeneration.modelId`, and `imageGeneration.apiKey` are configured, the Agent will mount `image-pack`, call `image_generate`, and save the image under `/api/generated-images/...`.

## Minimal streaming example

```http
POST /api/agent/chat/stream
Content-Type: application/json

{
  "messages": [
    {
      "role": "user",
      "content": "生成一张极简风的黑猫海报，白底，单个主体，适合做封面"
    }
  ]
}
```

## Operational requirements

- The backend must be running
- The image-generation provider settings must be configured
- For Codex, the local `ccNexus` relay on `http://localhost:3000` must be reachable, unless `CODEX_PROXY_BASE_URL` overrides it

## Direct conclusion

- Do not call `codex` to generate images
- Do call the normal Agent chat endpoint and let routing mount `image-pack`
- Use `codex` only for code and technical work
