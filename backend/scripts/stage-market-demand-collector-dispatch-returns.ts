import { stageMarketDemandCollectorDispatchReturns } from '../src/modules/market-demand/market-demand.collector-dispatch-returns.js'

type Args = {
  overwrite: boolean
  dryRun: boolean
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const result = await stageMarketDemandCollectorDispatchReturns({
    overwrite: args.overwrite,
    dryRun: args.dryRun,
  })
  console.log(
    JSON.stringify(
      {
        outputDir: result.dispatchPack?.outputDir,
        overwrite: result.overwrite,
        dryRun: result.dryRun,
        summary: result.summary,
        staged: result.items
          .filter((item) => item.status === 'staged')
          .map((item) => ({
            platform: item.platform,
            expectedFileName: item.expectedFileName,
            dropFilePath: item.dropFilePath,
            bytes: item.bytes,
          })),
      },
      null,
      2,
    ),
  )
}

function parseArgs(argv: string[]): Args {
  return {
    overwrite: argv.includes('--overwrite'),
    dryRun: argv.includes('--dry-run') || argv.includes('--dryRun'),
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
