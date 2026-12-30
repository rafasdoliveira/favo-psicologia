import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Button, Textarea } from './index'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './dialog'

const LEAVE = { description: 'A resposta que você escreveu será perdida.', stay: 'Continuar escrevendo' }

function ReplyDialog() {
  const [text, setText] = useState('')
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>Responder</Button>
      </DialogTrigger>
      <DialogContent unsaved={text ? LEAVE : null}>
        <DialogHeader>
          <DialogTitle>Responder chamado</DialogTitle>
          <DialogDescription>A resposta vai para quem abriu o chamado.</DialogDescription>
        </DialogHeader>
        <Textarea aria-label="Resposta" value={text} onChange={(event) => setText(event.target.value)} />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function renderDialog() {
  const user = userEvent.setup()
  render(<ReplyDialog />)
  return user
}

async function openDialog() {
  const user = renderDialog()
  await user.click(screen.getByRole('button', { name: 'Responder' }))
  return user
}

async function openWithReply() {
  const user = await openDialog()
  await user.type(screen.getByLabelText('Resposta'), 'Olá')
  return user
}

/** With something typed, Esc brings the question. */
async function askToLeave() {
  const user = await openWithReply()
  await user.keyboard('{Escape}')
  return user
}

/** Opened by state, as the ones that serve a whole list, without a `DialogTrigger`. */
function ListWithDialog({ removes = false }: Readonly<{ removes?: boolean }>) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState(['Ana'])
  return (
    <main>
      <h1>Pagamentos</h1>
      {items.map((item) => (
        <Button key={item} onClick={() => setOpen(true)}>
          Completar {item}
        </Button>
      ))}
      {open && (
        <Dialog
          open
          onOpenChange={() => {
            setOpen(false)
            if (removes) setItems([])
          }}
        >
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Completar</DialogTitle>
          </DialogContent>
        </Dialog>
      )}
    </main>
  )
}

describe('Dialog', () => {
  it.each([
    ['to what opened it', false, 'button', 'Completar Ana'],
    ['to the title of the page, when what opened it is gone', true, 'heading', 'Pagamentos'],
  ] as const)('#205 · opened by state, closing gives the focus back %s', async (_, removes, role, name) => {
    // Arrange
    const user = userEvent.setup()
    render(<ListWithDialog removes={removes} />)
    await user.click(screen.getByRole('button', { name: 'Completar Ana' }))

    // Act
    await user.keyboard('{Escape}')

    // Assert
    await waitFor(() => expect(screen.getByRole(role, { name })).toHaveFocus())
  })

  it('#128 · opens with its title as its name and the focus inside', async () => {
    // Arrange
    const user = renderDialog()

    // Act
    await user.click(screen.getByRole('button', { name: 'Responder' }))

    // Assert
    const dialog = screen.getByRole('dialog', { name: 'Responder chamado' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
  })

  it('#128 · closes with Esc and gives the focus back to what opened it', async () => {
    // Arrange
    const user = await openDialog()

    // Act
    await user.keyboard('{Escape}')

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Responder' })).toHaveFocus())
  })

  it('#128 · closes with the button "Fechar janela"', async () => {
    // Arrange
    const user = await openDialog()

    // Act
    await user.click(screen.getByRole('button', { name: 'Fechar janela' }))

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('#128 · asks before closing with something typed', async () => {
    // Arrange
    const user = await openWithReply()

    // Act
    await user.keyboard('{Escape}')

    // Assert
    expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toHaveTextContent(LEAVE.description)
    expect(screen.getByLabelText('Resposta')).toHaveValue('Olá')
  })

  it('#128 · asks too when the button "Fechar janela" is pressed with something typed', async () => {
    // Arrange
    const user = await openWithReply()

    // Act
    await user.click(screen.getByRole('button', { name: 'Fechar janela' }))

    // Assert
    expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
  })

  it('#128 · keeps what was typed when she chooses to stay', async () => {
    // Arrange
    const user = await askToLeave()

    // Act
    await user.click(screen.getByRole('button', { name: LEAVE.stay }))

    // Assert
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Resposta')).toHaveValue('Olá')
    await waitFor(() => expect(screen.getByLabelText('Resposta')).toHaveFocus())
  })

  it('#128 · closes without saving when she confirms', async () => {
    // Arrange
    const user = await askToLeave()

    // Act
    await user.click(screen.getByRole('button', { name: 'Sair sem salvar' }))

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('#128 · gives the focus back to what opened it after closing without saving', async () => {
    // Arrange
    const user = await askToLeave()

    // Act
    await user.click(screen.getByRole('button', { name: 'Sair sem salvar' }))

    // Assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Responder' })).toHaveFocus())
  })

  it('#128 · asks too when a button of the form closes it with something typed', async () => {
    // Arrange
    const user = await openWithReply()

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    // Assert
    expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
    // Under the question, the dialog is hidden from screen readers, but still open, with what was typed
    expect(screen.getByLabelText('Resposta')).toHaveValue('Olá')
  })

  it('#128 · a button of the form closes it at once when nothing was typed', async () => {
    // Arrange
    const user = await openDialog()

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('#128 · leaves the page clickable after closing without saving', async () => {
    // Arrange
    const user = await askToLeave()

    // Act
    await user.click(screen.getByRole('button', { name: 'Sair sem salvar' }))

    // Assert
    await waitFor(() => expect(document.body).not.toHaveStyle({ pointerEvents: 'none' }))
  })
})
