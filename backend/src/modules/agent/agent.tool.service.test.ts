import { describe, expect, it } from 'vitest'
import { buildResultPreview } from './agent.tool.service.js'

describe('buildResultPreview', () => {
  it('shows the first saved image absolute path for image_generate', () => {
    const content = JSON.stringify({
      ok: true,
      data: {
        images: [
          {
            format: 'png',
            absolutePath: 'D:\\1052-os\\data\\generated-images\\2026-05\\20260529-174303-1.png',
            workspaceAbsolutePath:
              'D:\\1052-os\\data\\agent-workspace\\generated-images\\2026-05\\20260529-174303-1.png',
          },
        ],
      },
    })

    expect(buildResultPreview(content, 'image_generate')).toContain(
      'D:\\1052-os\\data\\agent-workspace\\generated-images\\2026-05\\20260529-174303-1.png',
    )
  })

  it('keeps generic previews unchanged for non-image tools', () => {
    const content = JSON.stringify({
      ok: true,
      data: {
        items: [1, 2, 3],
        total: 3,
      },
    })

    expect(buildResultPreview(content, 'websearch_query')).toBe('{ items, total }')
  })
})
