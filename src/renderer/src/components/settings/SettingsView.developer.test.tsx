import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { _resetSettingsStore } from '../../settings/useSettings'
import { SettingsView } from './SettingsView'

const planfold = {
  hasApiKey: vi.fn().mockResolvedValue(false),
  setApiKey: vi.fn().mockResolvedValue(undefined),
  deleteApiKey: vi.fn().mockResolvedValue(undefined),
  pickDirectory: vi.fn()
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  _resetSettingsStore()
  // @ts-expect-error partial stub for the test
  globalThis.window.planfold = planfold
})

function openDeveloper(): void {
  render(<SettingsView vaultDir={null} onChangeVault={() => {}} onBack={() => {}} />)
  fireEvent.click(screen.getByText('Developer'))
}

describe('Developer settings — API key', () => {
  it('saves a typed Anthropic key via setApiKey', async () => {
    openDeveloper()
    const input = await screen.findByLabelText('Anthropic API key')
    fireEvent.change(input, { target: { value: 'test-key-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Anthropic API key' }))
    await waitFor(() => expect(planfold.setApiKey).toHaveBeenCalledWith('anthropic', 'test-key-123'))
  })

  it('saves a typed OpenAI key via setApiKey', async () => {
    openDeveloper()
    const input = await screen.findByLabelText('OpenAI API key')
    fireEvent.change(input, { target: { value: 'sk-openai-xyz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save OpenAI API key' }))
    await waitFor(() => expect(planfold.setApiKey).toHaveBeenCalledWith('openai', 'sk-openai-xyz'))
  })

  it('shows configured state and removes the Anthropic key', async () => {
    planfold.hasApiKey.mockResolvedValue(true)
    openDeveloper()
    await screen.findAllByText(/A key is configured/)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Anthropic API key' }))
    await waitFor(() => expect(planfold.deleteApiKey).toHaveBeenCalledWith('anthropic'))
  })
})
