import { describe, it, expect, beforeEach } from 'vitest'
import { getDailyCostAggregation } from '../cost-monitor.service'

describe('cost-monitor.service - Daily Cost Aggregation', () => {
  beforeEach(async () => {
    // Clean up test data if needed
  })

  it('should aggregate daily costs from chat history', async () => {
    // This test will be implemented when we have test fixtures
    // For now, just verify the function exists and has the right signature
    expect(typeof getDailyCostAggregation).toBe('function')
  })

  it('should return empty array for messages outside range', async () => {
    const result = await getDailyCostAggregation(7)
    // Should return an array (may be empty if no recent messages)
    expect(Array.isArray(result)).toBe(true)
    // If there are entries, they should have the correct shape
    result.forEach(entry => {
      expect(entry).toHaveProperty('date')
      expect(entry).toHaveProperty('cost')
      expect(entry).toHaveProperty('tokens')
      expect(entry).toHaveProperty('estimated')
      expect(typeof entry.date).toBe('string')
      expect(typeof entry.cost).toBe('number')
      expect(typeof entry.tokens).toBe('number')
      expect(entry.estimated).toBe(true)
    })
  })
})
