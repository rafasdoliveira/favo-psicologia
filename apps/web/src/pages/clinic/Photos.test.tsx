import { AUTH_MESSAGES, CLINIC_MESSAGES, MAX_PHOTO_BYTES, PHOTO_MESSAGES } from '@favo/shared'
import type { Photo, SessionResponse } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi, homeApi, session } from '@/lib/api'
import { clinicApi } from '@/lib/clinic-api'
import { NOTHING } from '@/pages/home/fixtures'
import { OFFLINE } from '@/pages/schedule/test-support'
import { renderApp } from '@/test/render-app'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { photo, PLACE, room } from './fixtures'

const SIGNED_IN: SessionResponse = {
  accessToken: 'token-acesso',
  expiresIn: 900,
  user: { id: 'u1', name: 'Rita Moraes', email: 'rita@exemplo.com', platformAdmin: false, account: { id: 'a1', name: 'Espaço Ipê', features: { seesPatients: false, subletsRooms: true } } },
}
const jpeg = (name = 'foto.jpg') => new File(['foto'], name, { type: 'image/jpeg' })
const refusal = (status: number, message: string) => new ApiRequestError(status, message, { message })
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const group = (name: string) => within(screen.getByRole('group', { name }))
const picker = (name: string) => screen.getByLabelText(`Escolher: ${name}`)

async function openPlace(photos: Photo[] = []) {
  vi.mocked(clinicApi.place).mockResolvedValue({ place: PLACE, photos })
  const view = renderApp('/clinic/place')
  await screen.findByRole('group', { name: 'Fotos do local' })
  return view
}

async function openNewRoom() {
  const view = renderApp('/clinic/rooms/new')
  await screen.findByRole('group', { name: 'Fotos da sala' })
  fill('Nome', 'Sala 5')
  fill('Pessoas', '3')
  fill('Valor por hora', '45,00')
  return view
}

// SPEC-036 · The photos of the place and of the rooms, for who sublets
describe('the photos of the clinic', () => {
  beforeEach(() => {
    wideScreen()
    // jsdom has neither
    URL.createObjectURL = vi.fn<() => string>(() => 'blob:foto')
    URL.revokeObjectURL = vi.fn<() => void>()
    vi.spyOn(authApi, 'refresh').mockResolvedValue(SIGNED_IN)
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
    vi.spyOn(clinicApi, 'place').mockResolvedValue({ place: PLACE, photos: [] })
    vi.spyOn(clinicApi, 'rooms').mockResolvedValue({ hasPlace: true, rooms: [room()] })
    vi.spyOn(clinicApi, 'createRoom').mockResolvedValue(room({ id: 'r5', name: 'Sala 5' }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    session.clear()
  })

  it('AC-1 · one picked in "Dados do local" is sent, and has a field for its name', async () => {
    // Arrange
    const addPhoto = vi.spyOn(clinicApi, 'addPhoto').mockResolvedValue(photo({ caption: null }))
    const { user } = await openPlace()
    const file = jpeg()

    // Act
    await user.upload(picker('Fotos do local'), file)

    // Assert
    expect(await screen.findByLabelText('Nome da foto 1')).toHaveValue('')
    expect(screen.getByRole('img', { name: 'Foto 1' })).toHaveAttribute('src', '/api/photos/f1/small?expires=1')
    expect(addPhoto).toHaveBeenCalledWith(null, file, '')
  })

  it('AC-1 · one of a room is sent to that room', async () => {
    // Arrange
    const addPhoto = vi.spyOn(clinicApi, 'addPhoto').mockResolvedValue(photo())
    const { user } = renderApp('/clinic/rooms/r1/edit')
    await screen.findByRole('group', { name: 'Fotos da sala' })

    // Act
    await user.upload(picker('Fotos da sala'), jpeg())

    // Assert
    expect(await screen.findByLabelText('Nome da foto 1')).toHaveValue('Fachada')
    expect(addPhoto).toHaveBeenCalledWith('r1', expect.any(File), '')
  })

  it.each([
    ['/clinic/place', 'Fotos do local'],
    ['/clinic/rooms/new', 'Fotos da sala'],
    ['/clinic/rooms/r1/edit', 'Fotos da sala'],
  ])('AC-2 · %s asks for photos without people before any is picked', async (address, name) => {
    // Act
    renderApp(address)

    // Assert
    await screen.findByRole('group', { name })
    expect(group(name).getByText(PHOTO_MESSAGES.noPeople, { exact: false })).toBeInTheDocument()
    expect(group(name).getByRole('button', { name: 'Adicionar fotos' })).toHaveAccessibleDescription(expect.stringContaining(PHOTO_MESSAGES.noPeople))
  })

  it('AC-3 · several go one after the other, each with how it is going', async () => {
    // Arrange
    let answer: (sent: Photo) => void = () => {}
    const addPhoto = vi.spyOn(clinicApi, 'addPhoto').mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    const { user } = await openPlace()

    // Act
    await user.upload(picker('Fotos do local'), [jpeg('1.jpg'), jpeg('2.jpg')])

    // Assert
    expect(await screen.findByText('Enviando...')).toBeInTheDocument()
    expect(screen.getByText('Na fila')).toBeInTheDocument()
    expect(addPhoto).toHaveBeenCalledTimes(1)
    answer(photo())
    await waitFor(() => expect(addPhoto).toHaveBeenCalledTimes(2))
  })

  it('AC-3 · one that fails says why, and the next one still goes', async () => {
    // Arrange
    vi.spyOn(clinicApi, 'addPhoto').mockRejectedValueOnce(refusal(400, PHOTO_MESSAGES.file)).mockResolvedValue(photo({ caption: 'Recepção' }))
    const { user } = await openPlace()

    // Act
    await user.upload(picker('Fotos do local'), [jpeg('1.jpg'), jpeg('2.jpg')])

    // Assert
    expect(await screen.findByDisplayValue('Recepção')).toBeInTheDocument()
    expect(group('Fotos do local').getAllByText(PHOTO_MESSAGES.file)).not.toHaveLength(0)
    expect(screen.queryByRole('button', { name: /Tentar novamente/ })).not.toBeInTheDocument()
  })

  it('AC-7 · one over 10 MB is not even sent', async () => {
    // Arrange
    const addPhoto = vi.spyOn(clinicApi, 'addPhoto')
    const { user } = await openPlace()
    const file = jpeg()
    Object.defineProperty(file, 'size', { value: MAX_PHOTO_BYTES + 1 })

    // Act
    await user.upload(picker('Fotos do local'), file)

    // Assert
    const [shown, announced] = await screen.findAllByText(PHOTO_MESSAGES.size)
    expect(shown).toBeVisible()
    expect(announced.closest('[aria-live]')).not.toBeNull()
    expect(addPhoto).not.toHaveBeenCalled()
  })

  it('AC-19 · after a failure of the API, the same file is sent again', async () => {
    // Arrange
    const addPhoto = vi.spyOn(clinicApi, 'addPhoto').mockRejectedValueOnce(refusal(500, AUTH_MESSAGES.unexpected)).mockResolvedValue(photo())
    const { user } = await openPlace()
    const file = jpeg()
    await user.upload(picker('Fotos do local'), file)
    await screen.findAllByText(AUTH_MESSAGES.unexpected)

    // Act
    await user.click(screen.getByRole('button', { name: 'Tentar novamente a foto 1' }))

    // Assert
    expect(await screen.findByLabelText('Nome da foto 1')).toBeInTheDocument()
    expect(addPhoto.mock.calls.map(([, sent]) => sent)).toEqual([file, file])
  })

  it('AC-8 · with 8 photos, no other one can be picked', async () => {
    // Act
    await openPlace(Array.from({ length: 8 }, (_, index) => photo({ id: `f${index}` })))

    // Assert
    const add = screen.getByRole('button', { name: 'Adicionar fotos' })
    expect(add).toHaveAttribute('aria-disabled', 'true')
    expect(add).toHaveAccessibleDescription(`${PHOTO_MESSAGES.tooMany} ${PHOTO_MESSAGES.noPeople} ${PHOTO_MESSAGES.atOnce}`)
  })

  it('AC-8 · of more than what fits, says how many stayed out, without counting what was refused', async () => {
    // Arrange
    const addPhoto = vi.spyOn(clinicApi, 'addPhoto').mockImplementation(() => new Promise(() => {}))
    await openPlace(Array.from({ length: 6 }, (_, index) => photo({ id: `f${index}` })))
    const pdf = new File(['x'], 'x.jpg', { type: 'application/pdf' })
    const input = picker('Fotos do local')

    // Act
    fireEvent.change(input, { target: { files: [pdf, jpeg('1.jpg'), jpeg('2.jpg'), jpeg('3.jpg')] } })

    // Assert
    expect((await screen.findAllByText(PHOTO_MESSAGES.leftOut(1)))[0]).toBeVisible()
    expect(screen.getAllByText(/Na fila|Enviando\.\.\./)).toHaveLength(2)
    await waitFor(() => expect(addPhoto).toHaveBeenCalledTimes(1))
  })

  it('AC-9 · with 8 photos, the focus goes to the button that adds after one is removed', async () => {
    // Arrange
    vi.spyOn(clinicApi, 'removePhoto').mockResolvedValue(undefined)
    const { user } = await openPlace(Array.from({ length: 8 }, (_, index) => photo({ id: `f${index}` })))
    await user.click(screen.getByRole('button', { name: 'Remover foto 8' }))

    // Act
    await user.click(await screen.findByRole('button', { name: 'Remover foto' }))

    // Assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Adicionar fotos' })).toHaveFocus())
  })

  it('AC-9 · one that was not removed says why under it', async () => {
    // Arrange
    vi.spyOn(clinicApi, 'removePhoto').mockRejectedValue(OFFLINE)
    const { user } = await openPlace([photo()])
    await user.click(screen.getByRole('button', { name: 'Remover foto 1' }))

    // Act
    await user.click(await screen.findByRole('button', { name: 'Remover foto' }))

    // Assert
    expect((await group('Fotos do local').findAllByText(OFFLINE.message))[0]).toBeVisible()
    expect(screen.getByRole('button', { name: 'Remover foto 1' })).toBeInTheDocument()
  })

  it('AC-19 · saving with one that failed says that it did not go', async () => {
    // Arrange
    vi.spyOn(clinicApi, 'addPhoto').mockRejectedValue(OFFLINE)
    vi.spyOn(clinicApi, 'updateRoom').mockResolvedValue(room())
    const { user } = renderApp('/clinic/rooms/r1/edit')
    await screen.findByRole('group', { name: 'Fotos da sala' })
    await user.upload(picker('Fotos da sala'), jpeg())
    await screen.findByRole('button', { name: 'Tentar novamente a foto 1' })

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    expect(await findToast('Sala atualizada, mas 1 foto não foi enviada.')).toBeInTheDocument()
  })

  it('AC-19 · leaving with one that failed asks first', async () => {
    // Arrange
    vi.spyOn(clinicApi, 'addPhoto').mockRejectedValue(OFFLINE)
    const { user } = renderApp('/clinic/rooms/r1/edit')
    await screen.findByRole('group', { name: 'Fotos da sala' })
    await user.upload(picker('Fotos da sala'), jpeg())
    await screen.findByRole('button', { name: 'Tentar novamente a foto 1' })

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    // Assert
    expect(await screen.findByText('Há fotos que não foram enviadas.')).toBeInTheDocument()
  })

  it('AC-3 · the ones still waiting when the page is left do not go', async () => {
    // Arrange
    let answer: (sent: Photo) => void = () => {}
    const addPhoto = vi.spyOn(clinicApi, 'addPhoto').mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    const { user, unmount } = await openPlace()
    await user.upload(picker('Fotos do local'), [jpeg('1.jpg'), jpeg('2.jpg')])
    await screen.findByText('Enviando...')
    unmount()

    // Act
    answer(photo())

    // Assert
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(addPhoto).toHaveBeenCalledTimes(1)
  })

  it('AC-3 · leaving the page while they are sent asks first', async () => {
    // Arrange
    vi.spyOn(clinicApi, 'addPhoto').mockImplementation(() => new Promise(() => {}))
    const { user } = await openPlace()
    await user.upload(picker('Fotos do local'), jpeg())
    await screen.findByText('Enviando...')

    // Act
    await user.click(screen.getByRole('link', { name: 'Início' }))

    // Assert
    expect(await screen.findByText('As fotos que ainda não foram enviadas serão perdidas.')).toBeInTheDocument()
  })

  it('AC-10 · the name being typed is saved also when the drawer is closed', async () => {
    // Arrange
    const renamePhoto = vi.spyOn(clinicApi, 'renamePhoto').mockResolvedValue(photo({ caption: 'Fachada azul' }))
    vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room({ photos: [photo()] })] })
    const { user } = renderApp('/clinic/rooms/r1/edit')
    await user.type(await screen.findByLabelText('Nome da foto 1'), ' azul')

    // Act
    await user.keyboard('{Escape}')

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(renamePhoto.mock.calls).toEqual([['f1', 'Fachada azul']])
  })

  it('AC-10 · a name not saved after the drawer closed is said in a notice', async () => {
    // Arrange
    vi.spyOn(clinicApi, 'renamePhoto').mockRejectedValue(refusal(404, PHOTO_MESSAGES.notFound))
    vi.mocked(clinicApi.rooms).mockResolvedValue({ hasPlace: true, rooms: [room({ photos: [photo()] })] })
    const { user } = renderApp('/clinic/rooms/r1/edit')
    await user.type(await screen.findByLabelText('Nome da foto 1'), ' azul')

    // Act
    await user.keyboard('{Escape}')

    // Assert
    expect(await findToast(`O nome da foto não foi salvo. ${PHOTO_MESSAGES.notFound}`)).toBeInTheDocument()
  })

  it('AC-4 · the ones of a new room go after it is stored, with their names', async () => {
    // Arrange
    const addPhoto = vi.spyOn(clinicApi, 'addPhoto').mockResolvedValue(photo())
    const { user } = await openNewRoom()
    await user.upload(picker('Fotos da sala'), jpeg())
    fill('Nome da foto 1', 'Poltronas')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    expect(await findToast(CLINIC_MESSAGES.roomCreated)).toBeInTheDocument()
    expect(addPhoto).toHaveBeenCalledWith('r5', expect.any(File), 'Poltronas')
    expect(clinicApi.createRoom).toHaveBeenCalledWith(expect.not.objectContaining({ picked: expect.anything() }))
  })

  it('AC-4 · one that fails leaves the room there, and says so', async () => {
    // Arrange
    vi.spyOn(clinicApi, 'addPhoto').mockRejectedValueOnce(OFFLINE).mockResolvedValue(photo())
    const { user } = await openNewRoom()
    await user.upload(picker('Fotos da sala'), [jpeg('1.jpg'), jpeg('2.jpg')])

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    expect(await findToast('Sala cadastrada, mas 1 foto não foi enviada.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('AC-4 · the ones of a new place go after it is stored', async () => {
    // Arrange
    vi.mocked(clinicApi.place).mockResolvedValue({ place: null, photos: [] })
    vi.spyOn(clinicApi, 'savePlace').mockResolvedValue({ place: PLACE, photos: [] })
    const addPhoto = vi.spyOn(clinicApi, 'addPhoto').mockResolvedValue(photo())
    const { user } = renderApp('/clinic/place')
    await screen.findByRole('group', { name: 'Fotos do local' })
    for (const [label, value] of [['CEP', '04000000'], ['Número', '300'], ['Rua', 'Rua Ilustração'], ['Bairro', 'Vila Mariana'], ['Cidade', 'São Paulo']]) fill(label, value)
    await user.click(screen.getByRole('combobox', { name: 'Estado' }))
    await user.click(await screen.findByRole('option', { name: 'SP' }))
    await user.upload(picker('Fotos do local'), jpeg())

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar e cadastrar sala' }))

    // Assert
    expect(await findToast(CLINIC_MESSAGES.placeSaved)).toBeInTheDocument()
    expect(addPhoto).toHaveBeenCalledWith(null, expect.any(File), '')
  })

  it('AC-9 · removed after a question, it leaves the page', async () => {
    // Arrange
    const removePhoto = vi.spyOn(clinicApi, 'removePhoto').mockResolvedValue(undefined)
    const { user } = await openPlace([photo(), photo({ id: 'f2', caption: 'Recepção' })])
    await user.click(screen.getByRole('button', { name: 'Remover foto 1' }))
    const question = await screen.findByRole('alertdialog', { name: 'Remover esta foto?' })

    // Act
    await user.click(within(question).getByRole('button', { name: 'Remover foto' }))

    // Assert
    expect(await findToast(PHOTO_MESSAGES.removed)).toBeInTheDocument()
    expect(removePhoto).toHaveBeenCalledWith('f1')
    expect(screen.getByLabelText('Nome da foto 1')).toHaveValue('Recepção')
    expect(screen.queryByLabelText('Nome da foto 2')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Adicionar fotos' })).toHaveFocus())
  })

  it('AC-10 · the name is saved when the field is left', async () => {
    // Arrange
    const renamePhoto = vi.spyOn(clinicApi, 'renamePhoto').mockResolvedValue(photo({ caption: 'Entrada' }))
    const { user } = await openPlace([photo()])
    await user.clear(screen.getByLabelText('Nome da foto 1'))
    await user.type(screen.getByLabelText('Nome da foto 1'), 'Entrada')

    // Act
    await user.tab()

    // Assert
    await waitFor(() => expect(renamePhoto).toHaveBeenCalledWith('f1', 'Entrada'))
    expect(renamePhoto).toHaveBeenCalledTimes(1)
  })

  it('AC-10 · a refused name says why under it', async () => {
    // Arrange
    vi.spyOn(clinicApi, 'renamePhoto').mockRejectedValue(refusal(404, PHOTO_MESSAGES.notFound))
    const { user } = await openPlace([photo()])

    // Act
    await user.type(screen.getByLabelText('Nome da foto 1'), ' azul{Enter}')

    // Assert
    await waitFor(() => expect(screen.getByLabelText('Nome da foto 1')).toHaveAccessibleDescription(PHOTO_MESSAGES.notFound))
  })
})
