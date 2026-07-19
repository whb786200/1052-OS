import { describe, expect, it } from 'vitest'
import {
  deriveEvidenceGateStatus,
  missingMarketDemandEvidence,
  renderMarketDemandEvidenceSnapshotMarkdown,
} from './market-demand.evidence-snapshot.js'

describe('market-demand evidence snapshot', () => {
  it('lists missing comments, demand signals, and reply chains independently', () => {
    expect(missingMarketDemandEvidence(0, 0, 0)).toEqual(['comments', 'demand signals', 'reply chains'])
    expect(missingMarketDemandEvidence(12, 0, 3)).toEqual(['demand signals'])
    expect(missingMarketDemandEvidence(12, 4, 0)).toEqual(['reply chains'])
    expect(missingMarketDemandEvidence(12, 4, 2)).toEqual([])
  })

  it('renders a non-acceptable final gate when required evidence is missing', () => {
    const markdown = renderMarketDemandEvidenceSnapshotMarkdown({
      generatedAt: '2026-07-13T00:00:00.000Z',
      status: {
        completion: 'incomplete',
        complete: false,
        failedGates: 4,
        latestReport: 'customer-demand-report.md',
      },
      totals: {
        observations: 12857,
        demandSignals: 496,
        sources: 98,
      },
      pipeline: {
        scanned: 26,
        filesPresent: 0,
        ready: 0,
        imported: 0,
        normalizedRows: 0,
        acceptedRows: 0,
        dryRun: true,
      },
      mediaCrawler: {
        seeds: 26,
        ready: 0,
        needsReview: 0,
        missing: 26,
        supportedFiles: 0,
        normalizedRows: 0,
        replyRows: 0,
      },
      mediaCrawlerDiagnosis: {
        total: 26,
        ready: 0,
        needsReview: 0,
        noRunLog: 25,
        failedCdp: 0,
        failedLogin: 1,
        failedRiskVerification: 0,
        failedQrcode: 0,
        ranNoOutput: 0,
        failed: 0,
        missing: 0,
        cdp: {
          port: 9222,
          accessible: true,
          browser: 'Edg/149.0.4022.62',
          error: '',
        },
      },
      platformAuth: {
        cookieHintPresent: 0,
        noCookieHint: 4,
        cdpUnavailable: false,
        loginConfirmed: 0,
        loginConfirmedAfterFailure: 0,
      },
      requiredPlatforms: [
        {
          platform: 'weibo',
          label: 'Weibo',
          rawSamples: 0,
          demandSignals: 0,
          replies: 0,
          status: 'fail',
          missing: ['comments', 'demand signals', 'reply chains'],
          nextSeed: 'weibo-01',
          target: '100/20',
          command: 'D:\\1052-OS\\tools\\market-demand-run-required-platform-sample.cmd weibo --runner "D:\\1052-OS\\runner"',
          seedCommandPath: 'D:\\1052-OS\\runner\\seeds\\weibo-01-search.cmd',
          saveDataPath: 'D:\\1052-OS\\data\\market-demand\\collector-return-inbox\\mediacrawler-output\\weibo-01',
          diagnosisStatus: 'failed-login',
          diagnosisNextAction: 'Rerun the seed and complete normal QR/app login.',
          diagnosisLogFile: 'D:\\1052-OS\\data\\market-demand\\collector-return-inbox\\mediacrawler-output\\weibo-01\\run-weibo-01.log',
          authStatus: 'no-cookie-hint',
          authCookieHints: [],
          authNextAction: 'Open official login page in CDP browser.',
          loginConfirmed: false,
          loginConfirmedAt: '',
          loginConfirmedAfterFailure: false,
          loginConfirmationNextAction:
            'Complete normal platform login, then run: powershell -NoProfile -ExecutionPolicy Bypass -File tools\\market-demand-confirm-platform-login.ps1 -Platform weibo',
        },
      ],
      gates: {
        canGenerateFinalReport: false,
        blocker: 'Missing real comments, reply chains, and demand signals for required high-flow Chinese platforms.',
      },
      nextCommands: ['D:\\1052-OS\\tools\\market-demand-run-next-required-samples.cmd'],
      inputs: {
        completionAudit: 'completion.json',
        mediaCrawlerAudit: 'mediacrawler.json',
        mediaCrawlerRunDiagnosis: 'diagnosis.json',
        platformAuthStatus: 'auth.json',
        platformLoginConfirmations: 'confirmations.json',
        authorizedPipeline: 'pipeline.json',
        nextRequiredSamples: 'next.json',
      },
    })

    expect(markdown).toContain('Final customer-demand report can be accepted: false')
    expect(markdown).toContain('MediaCrawler diagnosis: total=26')
    expect(markdown).toContain('MediaCrawler CDP: port=9222, accessible=true')
    expect(markdown).toContain('Platform auth hints: cookieHintPresent=0, noCookieHint=4')
    expect(markdown).toContain('loginConfirmed=0, loginConfirmedAfterFailure=0')
    expect(markdown).toContain('| Weibo | fail | 0/0/0 | comments, demand signals, reply chains | weibo-01 | failed-login | no-cookie-hint | none | Rerun the seed')
    expect(markdown).toContain('market-demand-run-required-platform-sample.cmd weibo')
    expect(markdown).not.toContain('weibo-01-search.cmd')
    expect(markdown).toContain('Missing real comments, reply chains, and demand signals')
  })

  it('forces incomplete when required platforms have no evidence even if completion audit is absent', () => {
    expect(
      deriveEvidenceGateStatus({
        requiredPlatforms: [
          { status: 'unknown', missing: ['comments', 'demand signals', 'reply chains'] },
          { status: 'unknown', missing: ['comments', 'demand signals', 'reply chains'] },
          { status: 'unknown', missing: ['comments', 'demand signals', 'reply chains'] },
          { status: 'unknown', missing: ['comments', 'demand signals', 'reply chains'] },
        ],
      }),
    ).toEqual({
      completion: 'incomplete',
      complete: false,
      failedGates: 4,
    })
  })
})


