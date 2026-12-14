import { Logger } from '@nestjs/common'
import { BackgroundWork } from './background-work'

function controlled() {
  let settle!: () => void
  const promise = new Promise<void>((resolve) => {
    settle = resolve
  })
  return { promise, settle }
}

describe('BackgroundWork', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('whenIdle waits for the work started so far', async () => {
    // Arrange
    const work = new BackgroundWork(new Logger('test'))
    const lookup = controlled()
    let idle = false
    work.run('look up', () => lookup.promise)
    const waiting = work.whenIdle().then(() => {
      idle = true
    })

    // Act
    await Promise.resolve()
    const beforeSettling = idle
    lookup.settle()
    await waiting

    // Assert
    expect(beforeSettling).toBe(false)
    expect(idle).toBe(true)
  })

  it('whenIdle also waits for work started while it waits', async () => {
    // Arrange
    const work = new BackgroundWork(new Logger('test'))
    const first = controlled()
    const second = controlled()
    let idle = false
    work.run('first', () => first.promise)
    const waiting = work.whenIdle().then(() => {
      idle = true
    })
    work.run('second', () => second.promise)

    // Act
    first.settle()
    await new Promise((resolve) => setImmediate(resolve))
    const afterFirst = idle
    second.settle()
    await waiting

    // Assert
    expect(afterFirst).toBe(false)
    expect(idle).toBe(true)
  })

  it('logs a failure with the error name only', async () => {
    // Arrange
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    const work = new BackgroundWork(new Logger('test'))

    // Act
    work.run('send the e-mail', () => Promise.reject(new TypeError('ana.souza@exemplo.com')))
    await work.whenIdle()

    // Assert
    expect(error).toHaveBeenCalledWith('Failed to send the e-mail (TypeError)')
  })
})
