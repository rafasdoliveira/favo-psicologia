import { parseOrigins } from './app.setup'

describe('parseOrigins', () => {
  it('ignores the spaces around each origin', () => {
    // Act
    const origins = parseOrigins('http://localhost:5173, https://app.example.com ')

    // Assert
    expect(origins).toEqual(['http://localhost:5173', 'https://app.example.com'])
  })

  it('ignores empty entries', () => {
    // Act
    const origins = parseOrigins('http://localhost:5173,,')

    // Assert
    expect(origins).toEqual(['http://localhost:5173'])
  })
})
