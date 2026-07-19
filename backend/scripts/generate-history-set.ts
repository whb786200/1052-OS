import fs from 'node:fs/promises'
import path from 'node:path'
import { generateImages } from '../src/modules/images/image-generation.service.ts'

type Job = {
  id: string
  prompt: string
}

type FigureJob = Job & {
  fileName: string
}

const WORKSPACE_ROOT = path.join(
  'D:/1052-os/data/agent-workspace',
  '\u51b0\u5c71\u8bfb\u53f2\u00b7\u79e6\u6c49\u98ce\u4e91',
)

type FigureConfig = {
  folder: string[]
  prefix?: string
  jobs: Job[]
}

type CliOptions = {
  keys: string[]
  prefix?: string
  concurrency: number
  overwrite: boolean
}

const FIGURES: Record<string, FigureConfig> = {
  qinshihuang: {
    folder: ['01_\u5e1d\u738b', '\u79e6\u59cb\u7687'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Qin Shi Huang, emperor in black robe above the water, warm golden empire and battle banners on top, giant blue iceberg with hidden state structure underwater, powerful, majestic, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Qin Shi Huang, small visible emperor figure above water and enormous underwater institutional architecture, layered iceberg chambers, law, bureaucracy, county system, information network, military power, standardization, warm gold sky above and cold blue underwater world below, ultra detailed, strong visual impact, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy infographic about Qin Shi Huang versus the six states, emperor above water, map of warring states, conquest arrows, underwater iceberg chambers showing hidden strategic forces and governing leverage, warm gold above and cold blue below, strong political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event infographic about Qin Shi Huang unifying the realm, command platform, armies, palace skyline, dramatic above-water imperial scene, underwater iceberg showing the hidden machinery that made unification possible, warm gold above and cold blue below, ultra detailed, strong visual impact, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny infographic about Qin Shi Huang, glorious emperor above water, fragile empire logic hidden below in a giant blue iceberg, contrast of supreme power and structural burden, lonely and majestic, warm gold above and cold blue below, ultra detailed, strong visual impact, no watermark',
      },
    ],
  },
  lisi: {
    folder: ['01_\u5e1d\u738b', '\u674e\u65af'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Li Si, Qin dynasty chancellor in dark scholar robes above the water, warm golden imperial court and decree banners on top, giant blue iceberg with hidden legalist state structure underwater, sharp, disciplined, formidable, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Li Si, visible Qin chancellor above the water, enormous underwater architecture of legalist governance, standardization, bureaucracy, memorials, seals, document flow, warm golden sky above and cold blue underwater world below, powerful, refined, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Li Si, Li Si above the water, Qin Shi Huang, Zhao Gao and court factions in the warm upper world, giant blue iceberg of hidden leverage, law, persuasion and political risk below the water, tense political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Li Si, dramatic imperial edict scene above the water, palace, bamboo slips, clerks, standardization orders, giant blue underwater iceberg showing the hidden machinery that unified writing, law and administration, majestic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Li Si, brilliant Qin statesman above the water, vast blue iceberg of hidden compromise, court danger and tragic downfall below, contrast of supreme statecraft and fatal political entanglement, lonely and restrained, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  fusu: {
    folder: ['01_\u5e1d\u738b', '\u6276\u82cf'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Fusu, noble Qin crown prince in elegant dark robes above the water, warm golden frontier light and imperial banners on top, giant blue iceberg with hidden succession pressure underwater, gentle, idealistic, tragic, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Fusu, visible Qin crown prince above the water, huge blue underwater iceberg filled with hidden succession structure, frontier military experience, Confucian restraint, court pressure, imperial command chain, warm golden sky above and cold blue depths below, refined and tragic, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Fusu, Fusu above the water, Qin Shi Huang, Li Si, Zhao Gao and Meng Tian as surrounding forces, succession struggle in the warm upper world, giant blue iceberg of hidden court leverage and imperial risk below the water, tense political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Fusu, dramatic exile-to-frontier and fatal edict scene above the water, command scroll, frontier fortress, armored troops, giant blue underwater iceberg showing the hidden machinery of succession reversal below, tragic and majestic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Fusu, noble Qin prince above the water, vast blue iceberg of hidden filial duty, political innocence and doomed succession below, contrast of moral clarity and historical tragedy, lonely and restrained, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  zhaogao: {
    folder: ['01_\u5e1d\u738b', '\u8d75\u9ad8'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Zhao Gao, sinister Qin court manipulator in dark official robes above the water, warm golden palace corridors and imperial shadow on top, giant blue iceberg with hidden court intrigue underwater, cold, dangerous, theatrical, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Zhao Gao, visible court official above the water, enormous underwater architecture of manipulation, secret edicts, succession tampering, fear, palace control, rumor network and bureaucratic coercion, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Zhao Gao, Zhao Gao above the water, Hu Hai, Li Si and collapsing Qin court factions in the warm upper world, giant blue iceberg of hidden leverage, forged orders and palace conspiracy below the water, tense political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Zhao Gao, dramatic palace deception scene above the water, forged imperial decree, frightened courtiers, sealed command scrolls, giant blue underwater iceberg showing the hidden machinery of court capture below, sinister and majestic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Zhao Gao, powerful manipulator above the water, vast blue iceberg of hidden terror, fragility and inevitable backlash below, contrast of temporary control and catastrophic collapse, lonely and ominous, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  mengtian: {
    folder: ['01_\u5e1d\u738b', '\u8499\u606c'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Meng Tian, Qin frontier general in dark armor above the water, warm golden desert frontier and wall battlements on top, giant blue iceberg with hidden imperial military system underwater, resolute, disciplined, tragic, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Meng Tian, visible Qin frontier commander above the water, huge blue underwater architecture of logistics, frontier defense, command routes, engineering and imperial trust, warm golden sky above and cold blue depths below, powerful and restrained, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Meng Tian, Meng Tian above the water, Fusu, Qin court and northern frontier pressure in the warm upper world, giant blue iceberg of hidden military leverage and court vulnerability below the water, tense political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Meng Tian, dramatic frontier command scene above the water, Great Wall works, cavalry formations, desert wind, imperial orders, giant blue underwater iceberg showing the hidden machinery of border stabilization below, majestic and tragic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Meng Tian, loyal Qin general above the water, vast blue iceberg of hidden loyalty, suspicion and dynastic downfall below, contrast of military honor and political sacrifice, lonely and powerful, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  hanxin: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u97e9\u4fe1'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Han Xin, great general in armor above the water, warm golden battlefield and banners on top, giant blue iceberg with hidden military structure underwater, powerful, majestic, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic iceberg infographic of Han Xin, small visible general above the water, huge blue underwater iceberg filled with hidden military strategy structure, maps, formations, logistics, command system, warm golden sky above, cold blue depths below, powerful and majestic, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic strategy poster of Han Xin, Han Xin above the water, Liu Bang and Xiao He as surrounding forces, map arrows and alliance tension in the warm upper world, giant blue iceberg of hidden leverage below the water, strong political game atmosphere, majestic, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic historical event poster of Han Xin, dramatic battlefield maneuver above the water, armies, banners, command platform and movement, giant blue underwater iceberg showing hidden military machinery below, majestic, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic destiny poster of Han Xin, glorious general above the water, vast blue iceberg of hidden danger and political burden below, contrast of military genius and tragic fate, lonely and majestic, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  zhangliang: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u5f20\u826f'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Zhang Liang, elegant strategist in scholar robes above the water, warm golden palace and banners on top, giant blue iceberg with hidden strategy structure underwater, powerful, refined, majestic, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic iceberg infographic of Zhang Liang, small visible strategist above the water, huge blue underwater iceberg filled with hidden planning structure, maps, alliances, palace influence, hidden leverage, warm golden sky above, cold blue depths below, refined and powerful, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic strategy poster of Zhang Liang, Zhang Liang above the water, Liu Bang and Han Xin as surrounding forces, alliance tension and political game in the warm upper world, giant blue iceberg of hidden leverage below the water, refined, majestic, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic historical event poster of Zhang Liang, dramatic key strategy moment above the water, palace plotting, maps, command planning, giant blue underwater iceberg showing the hidden machinery of success below, refined and powerful, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic destiny poster of Zhang Liang, brilliant strategist above the water, vast blue iceberg of hidden burden and withdrawal below, contrast of fame and retreat, lonely and refined, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  liubang: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u5218\u90a6'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Liu Bang, founding emperor above the water, warm golden palace and war banners on top, giant blue iceberg with hidden power structure underwater, majestic, ambitious, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic iceberg infographic of Liu Bang, visible emperor above the water, huge blue underwater iceberg filled with hidden coalition structure, allies, logistics, power integration, warm golden sky above, cold blue depths below, powerful and majestic, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic strategy poster of Liu Bang, Liu Bang above the water, Han Xin Zhang Liang Xiao He as surrounding forces, alliance and power game in the warm upper world, giant blue iceberg of hidden leverage below the water, majestic, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic historical event poster of Liu Bang, dramatic founding empire scene above the water, palace skyline, armies, command and state building, giant blue underwater iceberg showing hidden machinery of victory below, majestic, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic destiny poster of Liu Bang, successful emperor above the water, vast blue iceberg of hidden compromise and burden below, contrast of victory and cost, lonely and majestic, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  liubangv1: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u5218\u90a6'],
    jobs: [
      {
        id: '01-main',
        prompt:
          'Cinematic portrait of Liu Bang as founding emperor, humble origins contrast with imperial grandeur, iceberg metaphor showing rapid rise from peasant to emperor, water level rising dramatically, worn cloth under imperial robes subtly revealed, Chinese historical epic, vertical 2:3 poster, realistic, dramatic lighting, no text, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical Chinese historical infographic about Liu Bang and the founding of Han, iceberg metaphor visualization, top layer shows peasant uprising and seizing the empire, underwater layers show talent selection, coalition management, pragmatic power balancing, dark ink blue and warm gold palette, cinematic visual essay, vertical 2:3, no text, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic strategy poster of Liu Bang during Chu Han contention, Liu Bang at center above the water while Han Xin, Xiao He and Zhang Liang form the hidden system beneath the surface, Xiang Yu as looming rival, iceberg structure, Chinese historical strategy aesthetic, dramatic composition, vertical 2:3, no text, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic historical collage of Liu Bang rise: entering Guanzhong, surviving the Hongmen Banquet, founding the Han dynasty, all arranged around a giant iceberg symbol, Chinese epic historical painting mixed with modern visual essay, dramatic but clean, vertical 2:3, no text, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Legacy portrait of Liu Bang, founder of Han, reflecting on fate and statecraft, iceberg breaking the waterline to reveal the enduring system beneath one man, restrained imperial emotion, Chinese cinematic realism, muted gold and deep blue, vertical 2:3 poster, no text, no watermark',
      },
    ],
  },
  xiaohe: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u8427\u4f55'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Xiao He, master statesman and logistics architect of the Han founding era, dignified official in scholar robes above the water, warm golden palace archives and transport routes on top, giant blue iceberg with hidden governance structure underwater, majestic, restrained, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic iceberg infographic of Xiao He, visible Han statesman above the water, huge blue underwater iceberg filled with hidden logistics structure, grain routes, administration, archives, talent preservation, transport system, warm golden sky above, cold blue depths below, refined and powerful, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic strategy poster of Xiao He, Xiao He above the water, Liu Bang Han Xin Zhang Liang as surrounding forces, alliance and power game in the warm upper world, giant blue iceberg of hidden logistics leverage below the water, refined, majestic, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic historical event poster of Xiao He, dramatic state-building and supply scene above the water, palace records, grain depots, dispatch orders, imperial administration, giant blue underwater iceberg showing the hidden machinery of governance below, refined and powerful, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic destiny poster of Xiao He, accomplished founding statesman above the water, vast blue iceberg of hidden burden and political compromise below, contrast of quiet achievement and structural weight, lonely and restrained, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  chenping: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u9648\u5e73'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Chen Ping, subtle Han strategist and political operator, elegant official in scholar robes above the water, warm golden palace intrigue and imperial court on top, giant blue iceberg with hidden political leverage underwater, refined, dangerous, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic iceberg infographic of Chen Ping, visible Han strategist above the water, huge blue underwater iceberg filled with hidden court maneuvering structure, persuasion, faction balance, crisis management, secret leverage, warm golden sky above, cold blue depths below, refined and sharp, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic strategy poster of Chen Ping, Chen Ping above the water, Liu Bang, Xiang Yu and Han court factions as surrounding forces, alliance and political game in the warm upper world, giant blue iceberg of hidden manipulation and leverage below the water, refined, tense, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic historical event poster of Chen Ping, dramatic court decision scene above the water, palace debate, secret counsel, bamboo slips and seals, giant blue underwater iceberg showing the hidden machinery of political reversal below, refined and powerful, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic destiny poster of Chen Ping, accomplished Han strategist above the water, vast blue iceberg of hidden calculation and moral burden below, contrast of brilliant survival and cold compromise, lonely and restrained, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  wangmang: {
    folder: ['01_\u5e1d\u738b', '\u738b\u83bd'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Wang Mang, usurper emperor in elaborate Han-Xin style imperial robes above the water, warm golden court ritual on top, giant blue iceberg with hidden reform machine underwater, austere, ambitious, uncanny, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Wang Mang, visible emperor above the water, enormous underwater architecture of reform, currency change, land policy, classicist idealism, bureaucratic overreach and social fracture, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Wang Mang, Wang Mang above the water, Han court legitimacy, scholar officials, local elites and peasant unrest in the warm upper world, giant blue iceberg of hidden leverage and systemic contradiction below the water, tense political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Wang Mang, dramatic reform edicts, ritual court scene, new dynasty proclamation, market disruption and frontier tension above the water, giant blue underwater iceberg showing the hidden machinery and instability below, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Wang Mang, lonely emperor above the water, vast blue iceberg of hidden idealism, miscalculation and historical backlash below, contrast of moral claim and catastrophic collapse, cold and majestic, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  wendi: {
    folder: ['01_\u5e1d\u738b', '\u6587\u5e1d'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Emperor Wen of Han, calm and restrained ruler in elegant imperial robes above the water, warm golden early Han palace and quiet prosperity on top, giant blue iceberg with hidden fiscal discipline and governance structure underwater, humane, composed, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Emperor Wen of Han, visible emperor above the water, enormous underwater architecture of frugality, tax relief, legal moderation, recovery, grain reserves and quiet state capacity, warm golden sky above and cold blue underwater world below, refined and powerful, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Emperor Wen of Han, emperor above the water, princes, officials and frontier threats in the warm upper world, giant blue iceberg of hidden balance, restraint and institutional leverage below the water, subtle political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Emperor Wen of Han, dramatic but restrained court scene above the water, relief policies, legal reforms, stable granaries and recovering society, giant blue underwater iceberg showing the hidden machinery of prosperity below, elegant and majestic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Emperor Wen of Han, serene emperor above the water, vast blue iceberg of hidden patience, compromise and long-term statecraft below, contrast of quiet rule and enduring historical impact, lonely and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  jingdi: {
    folder: ['01_\u5e1d\u738b', '\u666f\u5e1d'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Emperor Jing of Han, disciplined emperor in refined imperial robes above the water, warm golden Han court and controlled order on top, giant blue iceberg with hidden centralization structure underwater, sharp, steady, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Emperor Jing of Han, visible emperor above the water, enormous underwater architecture of central authority, reduction of feudal threat, legal restraint, state consolidation and inherited prosperity, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Emperor Jing of Han, emperor above the water, rebellious princes and court officials in the warm upper world, giant blue iceberg of hidden leverage, command and institutional consolidation below the water, tense but controlled political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Emperor Jing of Han, dramatic court and military response scene above the water, Seven States Rebellion atmosphere, imperial orders, disciplined troops, giant blue underwater iceberg showing the hidden machinery of central victory below, majestic and precise, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Emperor Jing of Han, composed emperor above the water, vast blue iceberg of hidden tension, inherited burdens and decisive consolidation below, contrast of measured rule and enduring structural impact, lonely and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  lvbuwei: {
    folder: ['01_\u5e1d\u738b', '\u5415\u4e0d\u97e6'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Lu Buwei, powerful merchant-statesman in luxurious Qin-era robes above the water, warm golden court wealth and political theater on top, giant blue iceberg with hidden capital and influence structure underwater, ambitious, elegant, dangerous, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Lu Buwei, visible Qin merchant-chancellor above the water, enormous underwater architecture of money, patronage, talent networks, diplomacy, information and court leverage, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Lu Buwei, Lu Buwei above the water, Qin court, royal succession and rival factions in the warm upper world, giant blue iceberg of hidden capital, persuasion and political leverage below the water, tense political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Lu Buwei, dramatic court transaction scene above the water, seals, gifts, negotiations, heir-making politics, giant blue underwater iceberg showing the hidden machinery of influence below, majestic and cunning, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Lu Buwei, brilliant power broker above the water, vast blue iceberg of hidden risk, reputation and eventual downfall below, contrast of wealth-fueled ascent and political abandonment, lonely and refined, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  chensheng: {
    folder: ['01_\u5e1d\u738b', '\u9648\u80dc'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Chen Sheng, rebel leader in rough battle-worn robes above the water, warm golden stormy uprising and peasant banners on top, giant blue iceberg with hidden social pressure underwater, fierce, desperate, iconic, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Chen Sheng, visible rebel leader above the water, enormous underwater architecture of resentment, corvee burdens, legal terror, local collapse and mass mobilization, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Chen Sheng, Chen Sheng above the water, collapsing Qin authority, scattered rebels and local opportunists in the warm upper world, giant blue iceberg of hidden social force and unstable legitimacy below the water, tense historical game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Chen Sheng, dramatic Dazexiang uprising scene above the water, rain, mud, broken deadlines, raised weapons and defiant slogans, giant blue underwater iceberg showing the hidden machinery of revolt below, raw and majestic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Chen Sheng, defiant rebel above the water, vast blue iceberg of hidden anger, fragmentation and doomed momentum below, contrast of revolutionary spark and tragic brevity, lonely and intense, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  liuche: {
    folder: ['01_\u5e1d\u738b', '\u5218\u5f7b'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Emperor Wu of Han, powerful emperor in majestic imperial robes above the water, warm golden court, cavalry banners and expansionist energy on top, giant blue iceberg with hidden fiscal and military structure underwater, ambitious, radiant, overwhelming, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Emperor Wu of Han, visible emperor above the water, enormous underwater architecture of centralization, frontier wars, monopolies, talent recruitment, ideology and imperial extraction, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Emperor Wu of Han, emperor above the water, Xiongnu frontier, court factions and rising officials in the warm upper world, giant blue iceberg of hidden leverage, state mobilization and imperial ambition below the water, tense and grand political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Emperor Wu of Han, dramatic imperial campaign and reform scene above the water, cavalry, envoys, palace decrees and state monopolies, giant blue underwater iceberg showing the hidden machinery of expansion below, majestic and forceful, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Emperor Wu of Han, triumphant emperor above the water, vast blue iceberg of hidden cost, exhaustion and imperial overreach below, contrast of glory and structural burden, lonely and magnificent, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  huoguang: {
    folder: ['01_\u5e1d\u738b', '\u970d\u5149'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Huo Guang, powerful Han regent in dark formal robes above the water, warm golden court ritual and restrained authority on top, giant blue iceberg with hidden stabilizing state structure underwater, disciplined, cold, authoritative, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Huo Guang, visible Han regent above the water, enormous underwater architecture of regency, court discipline, elite balance, succession control and crisis management, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Huo Guang, Huo Guang above the water, child emperors, court factions and clan tension in the warm upper world, giant blue iceberg of hidden leverage, legitimacy and regent power below the water, tense but controlled political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Huo Guang, dramatic court judgment and regency scene above the water, palace debate, sealed edicts, officials in attendance, giant blue underwater iceberg showing the hidden machinery of stabilization below, solemn and majestic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Huo Guang, stern regent above the water, vast blue iceberg of hidden restraint, control and posthumous political reckoning below, contrast of saving the dynasty and bearing its cold burden, lonely and severe, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  zhoubo: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u5468\u52c3'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Zhou Bo, veteran Han founding general in dark armor above the water, warm golden court restoration and military banners on top, giant blue iceberg with hidden stabilizing power structure underwater, blunt, loyal, formidable, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Zhou Bo, visible Han general above the water, enormous underwater architecture of military prestige, restoration legitimacy, clan balance, palace security and reluctant political authority, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Zhou Bo, Zhou Bo above the water, Lü clan crisis, Han court factions and restoration forces in the warm upper world, giant blue iceberg of hidden leverage, army backing and dynastic legitimacy below the water, tense political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Zhou Bo, dramatic palace and military takeover scene above the water, armored guards, imperial gates, sealed commands and restored Han banners, giant blue underwater iceberg showing the hidden machinery of regime stabilization below, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Zhou Bo, stern restoring general above the water, vast blue iceberg of hidden caution, loyalty and political awkwardness below, contrast of saving the dynasty and resisting court finesse, lonely and powerful, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  chaosuo: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u6641\u9519'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Chao Cuo, sharp Han reform official in dark scholar robes above the water, warm golden court argument and policy scrolls on top, giant blue iceberg with hidden centralization structure underwater, intelligent, tense, exposed, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Chao Cuo, visible Han reformer above the water, enormous underwater architecture of reducing feudal power, frontier policy, administrative reform, legal severity and elite backlash, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Chao Cuo, Chao Cuo above the water, Emperor Jing, rebellious princes and rival officials in the warm upper world, giant blue iceberg of hidden leverage, reform logic and political vulnerability below the water, tense political game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Chao Cuo, dramatic court reform and crisis scene above the water, memorials, imperial debate, feudal tension and execution shadow, giant blue underwater iceberg showing the hidden machinery of centralization below, tragic and precise, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Chao Cuo, brilliant reform official above the water, vast blue iceberg of hidden foresight, isolation and sacrificial politics below, contrast of being right in structure and losing in court, lonely and cold, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  jiayi: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u8d3e\u8c0a'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Jia Yi, brilliant young Han scholar in dark flowing robes above the water, warm golden court debate and bamboo memorials on top, giant blue iceberg with hidden reform vision underwater, gifted, melancholic, exposed, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Jia Yi, visible young Han thinker above the water, enormous underwater architecture of reform thought, frontier concern, centralization, ritual order, strategic foresight and court exclusion, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Jia Yi, Jia Yi above the water, Emperor Wen, senior officials and suspicious court factions in the warm upper world, giant blue iceberg of hidden insight, structural diagnosis and political vulnerability below the water, tense intellectual game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Jia Yi, dramatic memorial-writing and exile scene above the water, palace chambers, bamboo slips, distant frontier road and broken ambition, giant blue underwater iceberg showing the hidden machinery of exclusion below, tragic and refined, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Jia Yi, lonely Han prodigy above the water, vast blue iceberg of hidden foresight, disappointment and unrealized statecraft below, contrast of early brilliance and historical sadness, cold and poetic, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  weiqing: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u536b\u9752'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Wei Qing, great Han general in dark armor above the water, warm golden cavalry banners and frontier victory on top, giant blue iceberg with hidden imperial military structure underwater, steady, disciplined, formidable, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Wei Qing, visible Han frontier commander above the water, enormous underwater architecture of cavalry logistics, court backing, strategic mobility, anti-Xiongnu campaigns and imperial trust, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Wei Qing, Wei Qing above the water, Emperor Wu, Xiongnu frontier and court competition in the warm upper world, giant blue iceberg of hidden leverage, military planning and clan politics below the water, grand strategic game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Wei Qing, dramatic Han cavalry campaign scene above the water, armored horsemen, desert wind, command standards and decisive advance, giant blue underwater iceberg showing the hidden machinery of frontier victory below, majestic and forceful, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Wei Qing, victorious Han general above the water, vast blue iceberg of hidden restraint, imperial dependence and quiet burden below, contrast of military glory and reserved survival, lonely and powerful, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  huoqubing: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u970d\u53bb\u75c5'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Huo Qubing, brilliant young Han cavalry general in shining armor above the water, warm golden frontier victory and galloping banners on top, giant blue iceberg with hidden imperial war machine underwater, fierce, youthful, unstoppable, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Huo Qubing, visible Han prodigy general above the water, enormous underwater architecture of cavalry mobility, imperial backing, supply lines, shock campaigns and strategic ambition, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Huo Qubing, Huo Qubing above the water, Emperor Wu, Xiongnu frontier and court expectation in the warm upper world, giant blue iceberg of hidden leverage, youth, speed and imperial strategy below the water, grand and tense game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Huo Qubing, dramatic deep-strike cavalry raid above the water, armored horses, desert storm, broken enemy banners and lightning advance, giant blue underwater iceberg showing the hidden machinery of rapid victory below, majestic and explosive, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Huo Qubing, radiant young victor above the water, vast blue iceberg of hidden exhaustion, mortality and unfinished possibility below, contrast of blazing achievement and brief life, lonely and glorious, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  simaqian: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u53f8\u9a6c\u8fc1'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Sima Qian, Han historian in scholar robes above the water, warm golden archives, stars and bamboo annals on top, giant blue iceberg with hidden memory structure underwater, dignified, wounded, lucid, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Sima Qian, visible Han historian above the water, enormous underwater architecture of archives, memory, court service, humiliation, truth-seeking and historical method, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Sima Qian, Sima Qian above the water, Emperor Wu, Li Ling case and court judgment in the warm upper world, giant blue iceberg of hidden truth, record keeping and political danger below the water, tense intellectual game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Sima Qian, dramatic archive-writing and courtroom humiliation scene above the water, bamboo slips, ink, prison shadow and unfinished manuscript, giant blue underwater iceberg showing the hidden machinery of history below, tragic and luminous, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Sima Qian, solitary historian above the water, vast blue iceberg of hidden pain, endurance and immortal record below, contrast of personal ruin and civilizational memory, cold and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  liguang: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u674e\u5e7f'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Li Guang, veteran Han frontier general in worn dark armor above the water, warm golden frontier dusk and lonely banners on top, giant blue iceberg with hidden battlefield burden underwater, heroic, frustrated, legendary, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Li Guang, visible Han frontier commander above the water, enormous underwater architecture of missed timing, frontier attrition, command difficulty, reputation, courage and structural bad luck, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Li Guang, Li Guang above the water, Emperor Wu, frontier command hierarchy and rival generals in the warm upper world, giant blue iceberg of hidden leverage, logistical disadvantage and tragic heroism below the water, tense strategic game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Li Guang, dramatic frontier battle scene above the water, desert wind, cavalry pursuit, broken formation and solitary archery mastery, giant blue underwater iceberg showing the hidden machinery of repeated frustration below, majestic and tragic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Li Guang, lonely Han general above the water, vast blue iceberg of hidden loyalty, reputation and unfulfilled command fate below, contrast of legendary courage and unsolved frustration, cold and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  dongzhongshu: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u8463\u4ef2\u8212'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Dong Zhongshu, Han philosopher-official in scholar robes above the water, warm golden court ritual, heaven symbols and bamboo texts on top, giant blue iceberg with hidden ideological structure underwater, solemn, visionary, doctrinal, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Dong Zhongshu, visible Han thinker above the water, enormous underwater architecture of Confucian state ideology, heaven-man resonance, examination roots, imperial orthodoxy and moralized power, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Dong Zhongshu, Dong Zhongshu above the water, Emperor Wu, court debate and competing schools in the warm upper world, giant blue iceberg of hidden ideological leverage, narrative power and institutional shaping below the water, tense intellectual game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Dong Zhongshu, dramatic court doctrine scene above the water, memorials, ritual symbols, stars, scholars and imperial decision, giant blue underwater iceberg showing the hidden machinery of orthodoxy below, majestic and abstract, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Dong Zhongshu, contemplative Han philosopher above the water, vast blue iceberg of hidden doctrine, state adoption and long historical afterlife below, contrast of personal scholarhood and civilizational imprint, cold and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  suwu: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u82cf\u6b66'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Su Wu, Han envoy in weathered robes holding an imperial staff above the water, warm golden memory of the Han court on top, giant blue iceberg with hidden endurance and diplomatic structure underwater, stoic, loyal, solitary, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Su Wu, visible Han envoy above the water, enormous underwater architecture of captivity, loyalty, imperial legitimacy, frontier diplomacy, survival and symbolic endurance, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Su Wu, Su Wu above the water, Han court, Xiongnu pressure and diplomatic tension in the warm upper world, giant blue iceberg of hidden leverage, honor and imperial symbolism below the water, tense geopolitical game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Su Wu, dramatic northern captivity scene above the water, snow, barren steppe, sheep herd, unbroken envoy staff and distant Han memory, giant blue underwater iceberg showing the hidden machinery of endurance below, tragic and majestic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Su Wu, solitary loyal envoy above the water, vast blue iceberg of hidden suffering, memory and civilizational symbolism below, contrast of personal hardship and immortal moral reputation, cold and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  zhangqian: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u5f20\u9a9e'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Zhang Qian, Han envoy-explorer in travel-worn robes above the water, warm golden western regions map and caravan banners on top, giant blue iceberg with hidden route network underwater, curious, determined, world-opening, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Zhang Qian, visible Han envoy above the water, enormous underwater architecture of routes, alliances, intelligence, geography, horses and long-distance state strategy, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Zhang Qian, Zhang Qian above the water, Emperor Wu, Xiongnu blockade and western regions diplomacy in the warm upper world, giant blue iceberg of hidden leverage, route opening and imperial strategic imagination below the water, grand geopolitical game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Zhang Qian, dramatic Silk Road opening scene above the water, caravans, mountains, desert passes, foreign envoys and maps, giant blue underwater iceberg showing the hidden machinery of connection below, majestic and exploratory, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Zhang Qian, weathered Han explorer above the water, vast blue iceberg of hidden distance, danger and world-changing contact below, contrast of hardship and civilizational expansion, lonely and visionary, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  banchao: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u73ed\u8d85'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Ban Chao, Han frontier envoy-general in travel-worn armor and robes above the water, warm golden western regions banners and desert fortresses on top, giant blue iceberg with hidden route-control structure underwater, resolute, strategic, world-spanning, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Ban Chao, visible Han frontier statesman above the water, enormous underwater architecture of oasis alliances, intelligence, route security, diplomacy, coercion and long-distance imperial influence, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Ban Chao, Ban Chao above the water, western regions kingdoms, Xiongnu pressure and Han court expectations in the warm upper world, giant blue iceberg of hidden leverage, caravan routes and imperial projection below the water, grand geopolitical game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Ban Chao, dramatic western regions mission scene above the water, desert passes, embassy firelight, mounted envoys and tense alliance-making, giant blue underwater iceberg showing the hidden machinery of frontier reconnection below, majestic and dangerous, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Ban Chao, weathered Han frontier hero above the water, vast blue iceberg of hidden loneliness, distance and imperial burden below, contrast of reopening worlds and living at the edge of empire, lonely and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  wangzhaojun: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u738b\u662d\u541b'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Wang Zhaojun, Han court woman in elegant robes above the water, warm golden palace memory and northern sky on top, giant blue iceberg with hidden marriage-alliance structure underwater, graceful, distant, symbolic, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Wang Zhaojun, visible Han woman above the water, enormous underwater architecture of heqin marriage diplomacy, court selection, frontier peace, gendered politics and imperial symbolism, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Wang Zhaojun, Wang Zhaojun above the water, Han court, Xiongnu alliance and frontier expectations in the warm upper world, giant blue iceberg of hidden leverage, beauty, sacrifice and interstate symbolism below the water, tense diplomatic game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Wang Zhaojun, dramatic departure-for-the-steppe scene above the water, palace gates, geese in flight, caravan, bridal mission and distant grasslands, giant blue underwater iceberg showing the hidden machinery of peace-making below, lyrical and majestic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Wang Zhaojun, solitary figure between court and steppe above the water, vast blue iceberg of hidden longing, diplomacy and civilizational memory below, contrast of personal exile and enduring symbolic peace, cold and beautiful, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  bangu: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u73ed\u56fa'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Ban Gu, Han historian-scholar in formal robes above the water, warm golden archives, court annals and celestial motifs on top, giant blue iceberg with hidden historiography structure underwater, learned, restrained, authoritative, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Ban Gu, visible Han historian above the water, enormous underwater architecture of archive control, imperial narrative, textual order, court service and historical framing, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Ban Gu, Ban Gu above the water, Han court, clan influence and official historiography in the warm upper world, giant blue iceberg of hidden narrative power, imperial legitimacy and literary politics below the water, tense intellectual game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Ban Gu, dramatic archive-compilation scene above the water, bamboo slips, scrolls, court chambers and family scholarship, giant blue underwater iceberg showing the hidden machinery of official history below, solemn and majestic, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Ban Gu, solitary historian above the water, vast blue iceberg of hidden court dependence, unfinished record and textual afterlife below, contrast of scholar service and the weight of empire memory, cold and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  cailun: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u8521\u4f26'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Cai Lun, Han court official and inventor in work robes above the water, warm golden workshop light, paper sheets and palace symbols on top, giant blue iceberg with hidden material civilization structure underwater, inventive, meticulous, understated, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Cai Lun, visible Han inventor-official above the water, enormous underwater architecture of paper making, bureaucracy, information flow, knowledge storage and state transmission, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Cai Lun, Cai Lun above the water, palace service, eunuch politics and imperial administration in the warm upper world, giant blue iceberg of hidden leverage, materials, records and communication power below the water, tense institutional game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Cai Lun, dramatic workshop and court presentation scene above the water, vats, fibers, pressed sheets and astonished officials, giant blue underwater iceberg showing the hidden machinery of knowledge transmission below, elegant and transformative, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Cai Lun, modest inventor above the water, vast blue iceberg of hidden court risk, technical legacy and civilizational spread below, contrast of fragile personal fate and world-changing medium, cold and luminous, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  liuxiu: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u5218\u79c0'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Liu Xiu, future Guangwu Emperor in modest war-torn robes above the water, warm golden restoration banners and rain-washed battlefield on top, giant blue iceberg with hidden rebuilding structure underwater, calm, resilient, restorative, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Liu Xiu, visible Eastern Han founder above the water, enormous underwater architecture of coalition building, restoration legitimacy, restrained governance, local elite integration and post-war recovery, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Liu Xiu, Liu Xiu above the water, Gengshi regime, rival warlords and broken empire in the warm upper world, giant blue iceberg of hidden leverage, patience and reconstruction below the water, tense dynastic game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Liu Xiu, dramatic restoration campaign scene above the water, cavalry, river crossing, ruined capitals and renewed Han banners, giant blue underwater iceberg showing the hidden machinery of reunification below, majestic and disciplined, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Liu Xiu, composed restorer above the water, vast blue iceberg of hidden compromise, burden and enduring statecraft below, contrast of low-profile rise and long-lasting restoration, lonely and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  banzhao: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u73ed\u662d'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Ban Zhao, Han woman scholar in elegant robes above the water, warm golden archives, court study and lamplight on top, giant blue iceberg with hidden textual structure underwater, learned, composed, enduring, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Ban Zhao, visible Han woman scholar above the water, enormous underwater architecture of family scholarship, archive continuation, gendered instruction, court education and textual authority, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Ban Zhao, Ban Zhao above the water, court women, imperial education and historiography in the warm upper world, giant blue iceberg of hidden leverage, authorship and intellectual legitimacy below the water, refined institutional game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Ban Zhao, dramatic archive and lecture scene above the water, scrolls, brushes, palace students and unfinished histories, giant blue underwater iceberg showing the hidden machinery of textual continuity below, elegant and luminous, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Ban Zhao, serene scholar above the water, vast blue iceberg of hidden labor, restraint and civilizational afterlife below, contrast of quiet authorship and lasting cultural influence, cold and noble, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  douxian: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u7aa6\u5baa'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Dou Xian, powerful Eastern Han general and court strongman in dark armor above the water, warm golden frontier victory and palace favor on top, giant blue iceberg with hidden clan power structure underwater, triumphant, dangerous, unstable, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Dou Xian, visible Eastern Han general above the water, enormous underwater architecture of imperial in-law power, frontier campaigns, court access, clan leverage and political overreach, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Dou Xian, Dou Xian above the water, imperial court, northern frontier and rival palace forces in the warm upper world, giant blue iceberg of hidden leverage, clan backing and court danger below the water, tense dynastic game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Dou Xian, dramatic frontier campaign and imperial monument scene above the water, cavalry, stele, northern steppe and court honors, giant blue underwater iceberg showing the hidden machinery of rise and backlash below, majestic and ominous, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Dou Xian, victorious yet isolated strongman above the water, vast blue iceberg of hidden arrogance, clan burden and political collapse below, contrast of frontier glory and court ruin, lonely and severe, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  zhangheng: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u5f20\u8861'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Zhang Heng, Eastern Han polymath in scholar robes above the water, warm golden observatory, maps and instruments on top, giant blue iceberg with hidden scientific structure underwater, contemplative, precise, visionary, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic Chinese iceberg system infographic about Zhang Heng, visible Eastern Han scholar above the water, enormous underwater architecture of astronomy, seismology, mathematics, instrument making and imperial knowledge systems, warm golden sky above and cold blue underwater world below, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic Chinese strategy poster of Zhang Heng, Zhang Heng above the water, court service, cosmic order and scholarly politics in the warm upper world, giant blue iceberg of hidden measurement, technical insight and state knowledge below the water, refined intellectual game atmosphere, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic Chinese historical event poster of Zhang Heng, dramatic observatory and invention scene above the water, bronze instruments, star charts, earthquake device and court astonishment, giant blue underwater iceberg showing the hidden machinery of scientific understanding below, elegant and transformative, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic Chinese destiny poster of Zhang Heng, solitary polymath above the water, vast blue iceberg of hidden method, curiosity and long scientific afterlife below, contrast of quiet scholarship and civilizational reach, cold and luminous, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  wangjian: {
    folder: ['01_\u5e1d\u738b', '\u738b\u7fe6'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Wang Jian, veteran Qin grand general, stern commander in dark armor above the water, warm golden battlefield and Qin banners on top, giant blue iceberg with hidden military system underwater, powerful, disciplined, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic iceberg infographic of Wang Jian, visible Qin general above the water, huge blue underwater iceberg filled with hidden military organization, logistics, veteran command, discipline, campaign endurance, warm golden sky above, cold blue depths below, powerful and restrained, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic strategy poster of Wang Jian, Wang Jian above the water, Qin court, rival states and campaign maps in the warm upper world, giant blue iceberg of hidden strategic leverage below the water, disciplined, tense, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic historical event poster of Wang Jian, dramatic Qin campaign scene above the water, armies advancing, command banners, siege momentum, giant blue underwater iceberg showing the hidden machinery of conquest below, powerful, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic destiny poster of Wang Jian, accomplished Qin general above the water, vast blue iceberg of hidden caution and historical weight below, contrast of supreme military success and political restraint, lonely and powerful, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  xiangyu: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u9879\u7fbd'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Xiang Yu, heroic warlord above the water, warm golden battlefield and Chu banners on top, giant blue iceberg with hidden burden underwater, powerful, tragic, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic iceberg infographic of Xiang Yu, visible warlord above the water, huge blue underwater iceberg filled with hidden military pressure, emotional burden, unstable coalition, warm golden sky above, cold blue depths below, powerful and tragic, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic strategy poster of Xiang Yu, Xiang Yu above the water, Liu Bang and rival forces in the warm upper world, giant blue iceberg of hidden weakness and leverage below the water, intense political game atmosphere, powerful, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic historical event poster of Xiang Yu, dramatic battlefield dominance above the water, banners, armies, command and conquest, giant blue underwater iceberg showing the hidden machinery and limits below, powerful, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic destiny poster of Xiang Yu, glorious warrior above the water, vast blue iceberg of hidden tragedy below, contrast of strength and downfall, lonely and majestic, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
  luzhi: {
    folder: ['02_\u6c49\u521d\u4eba\u7269', '\u5415\u96c9'],
    prefix: 'v2-',
    jobs: [
      {
        id: '01-main',
        prompt:
          'Vertical cinematic iceberg poster of Empress Lu Zhi, powerful empress in imperial robes above the water, warm golden palace and court banners on top, giant blue iceberg with hidden power structure underwater, majestic, formidable, strong visual hierarchy, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '02-iceberg',
        prompt:
          'Vertical cinematic iceberg infographic of Empress Lu Zhi, visible empress above the water, huge blue underwater iceberg filled with hidden court power structure, regency, palace control, clan leverage, warm golden sky above, cold blue depths below, formidable and majestic, ultra detailed, no watermark',
      },
      {
        id: '03-game',
        prompt:
          'Vertical cinematic strategy poster of Empress Lu Zhi, Empress Lu above the water, imperial court factions and clan forces in the warm upper world, giant blue iceberg of hidden control below the water, intense political game atmosphere, majestic, ultra detailed, no watermark',
      },
      {
        id: '04-event',
        prompt:
          'Vertical cinematic historical event poster of Empress Lu Zhi, dramatic court control scene above the water, palace, seals, attendants, regency power, giant blue underwater iceberg showing the hidden machinery of authority below, formidable, dramatic lighting, ultra detailed, no watermark',
      },
      {
        id: '05-fate',
        prompt:
          'Vertical cinematic destiny poster of Empress Lu Zhi, powerful empress above the water, vast blue iceberg of hidden cost and fear below, contrast of authority and cold burden, lonely and majestic, warm gold above, cold blue below, ultra detailed, no watermark',
      },
    ],
  },
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true })
}

async function archiveImage(seriesRoot: string, relativePath: string, fileName: string) {
  const sourcePath = path.join('D:/1052-os/data/generated-images', relativePath)
  const targetPath = path.join(seriesRoot, fileName)
  await fs.copyFile(sourcePath, targetPath)
  return targetPath
}

async function runJob(seriesRoot: string, job: FigureJob) {
  let lastError: unknown = null
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const result = await generateImages({
        prompt: job.prompt,
        size: '1024x1536',
        quality: 'high',
        outputFormat: 'png',
        count: 1,
      })
      const image = result.images[0]
      if (!image) throw new Error(`No image returned for ${job.id}`)
      const archived = await archiveImage(seriesRoot, image.relativePath, job.fileName)
      console.log(
        JSON.stringify(
          {
            ok: true,
            job: job.id,
            generated: path.join('D:/1052-os/data/generated-images', image.relativePath),
            archived,
            sizeBytes: image.sizeBytes,
          },
          null,
          2,
        ),
      )
      return
    } catch (error) {
      lastError = error
      console.error(
        JSON.stringify(
          {
            ok: false,
            job: job.id,
            attempt,
            error: error instanceof Error ? error.message : String(error),
          },
          null,
          2,
        ),
      )
      if (attempt < 3) await sleep(3000)
    }
  }
  throw lastError
}

async function mapWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
) {
  const queue = [...items]
  const runners = Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift()
      if (!item) return
      await worker(item)
    }
  })
  await Promise.all(runners)
}

function parseCli(argv: readonly string[]): CliOptions {
  const keys: string[] = []
  let prefix: string | undefined
  let concurrency = 1
  let overwrite = false

  for (const raw of argv) {
    const arg = raw.trim()
    if (!arg) continue
    if (arg.startsWith('--prefix=')) {
      prefix = arg.slice('--prefix='.length)
      continue
    }
    if (arg.startsWith('--concurrency=')) {
      const value = Number(arg.slice('--concurrency='.length))
      if (Number.isFinite(value) && value > 0) concurrency = Math.floor(value)
      continue
    }
    if (arg === '--overwrite') {
      overwrite = true
      continue
    }
    keys.push(arg.toLowerCase())
  }

  return {
    keys: keys.length > 0 ? keys : ['qinshihuang'],
    prefix,
    concurrency,
    overwrite,
  }
}

async function main() {
  const options = parseCli(process.argv.slice(2))
  const tasks: Array<{ seriesRoot: string; job: FigureJob }> = []

  for (const key of options.keys) {
    const figure = FIGURES[key]
    if (!figure) {
      throw new Error(`Unknown figure key: ${key}`)
    }
    const seriesRoot = path.join(WORKSPACE_ROOT, ...figure.folder)
    await ensureDir(seriesRoot)
    const activePrefix = options.prefix ?? figure.prefix ?? ''
    for (const job of figure.jobs) {
      const fileName = `${activePrefix}${job.id}.png`
      const targetPath = path.join(seriesRoot, fileName)
      if (!options.overwrite) {
        const exists = await fs
          .access(targetPath)
          .then(() => true)
          .catch(() => false)
        if (exists) {
          console.log(
            JSON.stringify(
              {
                ok: true,
                skipped: true,
                job: `${key}:${job.id}`,
                archived: targetPath,
              },
              null,
              2,
            ),
          )
          continue
        }
      }
      tasks.push({
        seriesRoot,
        job: { ...job, fileName },
      })
    }
  }

  await mapWithConcurrency(tasks, options.concurrency, async ({ seriesRoot, job }) => {
    await runJob(seriesRoot, job)
  })
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error))
  process.exit(1)
})
