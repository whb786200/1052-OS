import { createApp } from './app.js'
import { config } from './config.js'
import { startScheduledTaskRunner } from './modules/calendar/calendar.schedule.service.js'
import { ensureAgentWorkspace } from './modules/agent/agent.workspace.service.js'
import { seedBuiltinAppearanceProfiles } from './modules/appearance/appearance.service.js'
import { startAllEnabledWechatAccounts } from './modules/channels/wechat/wechat.service.js'
import { startAllEnabledFeishuChannels } from './modules/channels/feishu/feishu.service.js'
import { restoreCostSnapshot, seedTodayCostFromHistory, flushCostSnapshot } from './modules/agent/cost-monitor.service.js'
import { startHealthCheckLoop } from './modules/agent/model-health.service.js'
import {
  getFreeModelDefinitions,
  buildFreeModelProfile,
  findExistingFreeModelProfile,
} from './modules/agent/free-model-registry.service.js'
import { getSettings, updateSettings } from './modules/settings/settings.service.js'
import { initMemoryStorage } from './modules/memory/memory.service.js'
import { ensureBundledSkillsInstalled } from './modules/skills/skills.service.js'
import { initUpdaterState } from './modules/updates/updates.service.js'
import { installBackendRuntimeLogging } from './runtime-logs.js'

installBackendRuntimeLogging()
const app = createApp()

async function bootstrap() {
  await initUpdaterState()
  await initMemoryStorage()
  await seedBuiltinAppearanceProfiles()
  const agentWorkspace = await ensureAgentWorkspace()
  const bundledSkills = await ensureBundledSkillsInstalled()

  app.listen(config.port, () => {
    console.log(`[agent-backend] listening on http://localhost:${config.port}`)
    console.log(`[agent-backend] data dir: ${config.dataDir}`)
    console.log(`[agent-backend] agent workspace: ${agentWorkspace}`)
    if (bundledSkills.installed.length > 0) {
      console.log(`[agent-backend] bundled skills installed: ${bundledSkills.installed.join(', ')}`)
    }
    if (bundledSkills.updated.length > 0) {
      console.log(`[agent-backend] bundled skills updated: ${bundledSkills.updated.join(', ')}`)
    }
    if (bundledSkills.updatesAvailable.length > 0) {
      console.log(
        `[agent-backend] bundled skill updates available: ${bundledSkills.updatesAvailable.join(', ')}`,
      )
    }
    void restoreCostSnapshot().then(() => seedTodayCostFromHistory())
    startScheduledTaskRunner()
    void startAllEnabledWechatAccounts()
    void startAllEnabledFeishuChannels()

    // Auto-register free models and start health check loop
    void (async () => {
      try {
        const settings = await getSettings()
        const freeDefs = getFreeModelDefinitions()
        const newProfiles = freeDefs
          .filter((def) => !findExistingFreeModelProfile(def, settings.llm.profiles))
          .map((def) => buildFreeModelProfile(def))

        if (newProfiles.length > 0) {
          const allProfiles = [...settings.llm.profiles, ...newProfiles]
          await updateSettings({ llm: { profiles: allProfiles } })
          console.log(`[agent-backend] auto-registered ${newProfiles.length} free models: ${newProfiles.map((p) => p.name).join(', ')}`)
        }

        // Start health check loop (3 min interval), re-reads settings each cycle
        startHealthCheckLoop(async () => {
          try {
            const s = await getSettings()
            return s.llm.profiles.filter((p) => p.enabled)
          } catch {
            return []
          }
        }, 180_000)
      } catch (err) {
        console.warn('[agent-backend] free model auto-registration skipped:', (err as Error).message)
      }
    })()
  })
}

bootstrap().catch((error) => {
  console.error('[agent-backend] failed to start', error)
  process.exit(1)
})

// Persist cost snapshot on graceful shutdown
process.on('SIGTERM', () => {
  void flushCostSnapshot().then(() => process.exit(0))
})
process.on('SIGINT', () => {
  void flushCostSnapshot().then(() => process.exit(0))
})
