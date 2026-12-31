import type { RoomPhoto, SessionResponse } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authApi, homeApi, session } from '@/lib/api'
import { roomsApi } from '@/lib/rooms-api'
import { NOTHING } from '@/pages/home/fixtures'
import { renderApp } from '@/test/render-app'
import { wideScreen } from '@/test/wide-screen'
import { found, roomToRent, search } from './fixtures'

const SIGNED_IN: SessionResponse = {
  accessToken: 'token-acesso',
  expiresIn: 900,
  user: { id: 'u1', name: 'Helena Prado', email: 'helena@exemplo.com', platformAdmin: false, account: { id: 'a1', name: 'Helena Prado', features: { seesPatients: true, subletsRooms: false } } },
}
const roomPhoto = (id: string, caption: string | null, of: RoomPhoto['of'] = 'room', expires = Date.now() + 60_000): RoomPhoto => ({
  id,
  caption,
  of,
  small: `/api/photos/${id}/small?expires=${expires}`,
  large: `/api/photos/${id}/large?expires=${expires}`,
})
const PHOTOS = [roomPhoto('f1', null), roomPhoto('f2', 'Poltronas'), roomPhoto('f3', 'Recepção', 'place')]
const large = () => screen.getAllByRole('img').map((image) => image.getAttribute('alt'))

// SPEC-036 · The photos, for who looks for a room
describe('the photos of the rooms of others', () => {
  beforeEach(() => {
    vi.spyOn(authApi, 'refresh').mockResolvedValue(SIGNED_IN)
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
    vi.spyOn(roomsApi, 'places').mockResolvedValue({ cities: [{ city: 'São Paulo', state: 'SP', neighbourhoods: ['Pinheiros'] }] })
    vi.spyOn(roomsApi, 'room').mockResolvedValue(roomToRent({ photos: PHOTOS }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    session.clear()
  })

  it('AC-11 · each room found has its photo above the name, or says it has none', async () => {
    // Arrange
    vi.spyOn(roomsApi, 'search').mockResolvedValue(search({ rooms: [found({ photos: [PHOTOS[0]] }), found({ id: 'r2', name: 'Sala 2' })], total: 2 }))

    // Act
    renderApp('/rooms')

    // Assert
    const [one, other] = await screen.findAllByRole('article')
    expect(within(one).getByRole('img', { name: 'Foto da Sala 1, Espaço Ipê' })).toBe(one.firstElementChild)
    expect(other.firstElementChild).toHaveTextContent('Sem foto')
  })

  it('AC-12 · on the computer, one chosen becomes the large one, with the focus still on its button', async () => {
    // Arrange
    wideScreen()
    const { user } = renderApp('/rooms/r1')
    const choose = await screen.findByRole('button', { name: 'Ampliar: Recepção, Espaço Ipê' })
    const before = large()
    choose.focus()

    // Act
    await user.keyboard('{Enter}')

    // Assert
    expect(before).toEqual(['Foto da Sala 1, Espaço Ipê'])
    expect(large()).toEqual(['Recepção, Espaço Ipê'])
    expect(screen.getByRole('button', { name: 'Ampliar: Foto da Sala 1, Espaço Ipê' })).toHaveFocus()
  })

  it('AC-12 · on the phone, there is one at a time, and after the last comes the first', async () => {
    // Arrange
    const { user } = renderApp('/rooms/r1')
    await screen.findByText('Foto 1 de 3')

    // Act
    await user.click(screen.getByRole('button', { name: 'Foto anterior' }))

    // Assert
    expect(screen.getByText('Foto 3 de 3')).toBeInTheDocument()
    expect(large()).toEqual(['Recepção, Espaço Ipê'])
  })

  it('AC-14 · one that fails to load says so, and the rest of the page works', async () => {
    // Arrange
    renderApp('/rooms/r1')
    const image = await screen.findByRole('img')

    // Act
    fireEvent.error(image)

    // Assert
    expect(await screen.findByText('Foto indisponível')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tenho interesse' })).toBeInTheDocument()
    expect(roomsApi.room).toHaveBeenCalledTimes(1)
  })

  it('AC-14 · with the network back, it is tried again', async () => {
    // Arrange
    renderApp('/rooms/r1')
    fireEvent.error(await screen.findByRole('img'))
    await screen.findByText('Foto indisponível')

    // Act
    fireEvent(window, new Event('online'))

    // Assert
    expect(screen.getByRole('img', { name: 'Foto da Sala 1, Espaço Ipê' })).toBeInTheDocument()
  })

  it('AC-15 · one whose address is over asks for new ones', async () => {
    // Arrange
    vi.mocked(roomsApi.room).mockResolvedValue(roomToRent({ photos: [roomPhoto('f1', 'Poltronas', 'room', 1)] }))
    renderApp('/rooms/r1')
    const image = await screen.findByRole('img')
    vi.mocked(roomsApi.room).mockResolvedValue(roomToRent({ photos: [roomPhoto('f1', 'Poltronas')] }))

    // Act
    fireEvent.error(image)

    // Assert
    await waitFor(() => expect(screen.getByRole('img', { name: 'Poltronas, Espaço Ipê' }).getAttribute('src')).not.toContain('expires=1&'))
    expect(roomsApi.room).toHaveBeenCalledTimes(2)
  })
})
