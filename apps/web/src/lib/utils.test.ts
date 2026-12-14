import { describe, it, expect } from 'vitest'
import {
  cn,
  formatarMoeda,
  formatarData,
  toDatetimeLocal,
  calcularDatasRepeticao,
  INTERVALOS,
} from './utils'

// ── cn ────────────────────────────────────────────────────────────────────────

describe('cn', () => {
  it('concatena classes simples', () => {
    expect(cn('foo', 'bar')).toBe('foo bar')
  })

  it('ignora valores falsy', () => {
    expect(cn('base', false && 'skip', undefined, null, '', 'keep')).toBe('base keep')
  })

  it('deduplica classes tailwind conflitantes (last-wins)', () => {
    expect(cn('text-red-500', 'text-blue-500')).toBe('text-blue-500')
  })

  it('retorna string vazia sem argumentos', () => {
    expect(cn()).toBe('')
  })
})

// ── formatarMoeda ─────────────────────────────────────────────────────────────

describe('formatarMoeda', () => {
  it('formata inteiro como BRL', () => {
    const result = formatarMoeda(200)
    expect(result).toContain('200,00')
    expect(result).toContain('R$')
  })

  it('formata decimal com separador de milhar', () => {
    expect(formatarMoeda(1234.56)).toContain('1.234,56')
  })

  it('retorna R$ 0,00 para null e undefined', () => {
    expect(formatarMoeda(null)).toContain('0,00')
    expect(formatarMoeda(undefined)).toContain('0,00')
  })

  it('aceita string numérica', () => {
    expect(formatarMoeda('150.50')).toContain('150,50')
  })

  it('formata zero', () => {
    expect(formatarMoeda(0)).toContain('0,00')
  })
})

// ── formatarData ──────────────────────────────────────────────────────────────

describe('formatarData', () => {
  it('retorna "—" para null, undefined e string vazia', () => {
    expect(formatarData(null)).toBe('—')
    expect(formatarData(undefined)).toBe('—')
    expect(formatarData('')).toBe('—')
  })

  it('retorna a string original para data inválida', () => {
    expect(formatarData('nao-e-data')).toBe('nao-e-data')
  })

  it('formata ISO válida no padrão dd/MM/yyyy HH:mm', () => {
    const result = formatarData('2024-06-15T14:30:00.000Z')
    expect(result).toMatch(/\d{2}\/\d{2}\/\d{4}/)
    expect(result).toMatch(/\d{2}:\d{2}/)
  })
})

// ── toDatetimeLocal ───────────────────────────────────────────────────────────

describe('toDatetimeLocal', () => {
  it('retorna string vazia para null, undefined e data inválida', () => {
    expect(toDatetimeLocal(null)).toBe('')
    expect(toDatetimeLocal(undefined)).toBe('')
    expect(toDatetimeLocal('nao-e-data')).toBe('')
  })

  it('retorna string de 16 chars no formato YYYY-MM-DDTHH:MM', () => {
    const result = toDatetimeLocal('2024-06-15T10:30:00.000Z')
    expect(result).toHaveLength(16)
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  })
})

// ── calcularDatasRepeticao ────────────────────────────────────────────────────

const BASE = '2024-06-15T10:00:00'
const MS_DAY = 24 * 60 * 60 * 1000

describe('calcularDatasRepeticao', () => {
  it('retorna [] quando data está vazia', () => {
    expect(
      calcularDatasRepeticao({ data: '', frequencia: 'semanal', modoEncerramento: 'qtd', qtdRepeticoes: 4, dataLimite: '' })
    ).toHaveLength(0)
  })

  it('retorna [] para frequência desconhecida', () => {
    expect(
      calcularDatasRepeticao({ data: BASE, frequencia: 'desconhecida', modoEncerramento: 'qtd', qtdRepeticoes: 4, dataLimite: '' })
    ).toHaveLength(0)
  })

  describe('modo qtd', () => {
    it('retorna exatamente qtdRepeticoes datas', () => {
      const datas = calcularDatasRepeticao({ data: BASE, frequencia: 'semanal', modoEncerramento: 'qtd', qtdRepeticoes: 4, dataLimite: '' })
      expect(datas).toHaveLength(4)
    })

    it('espaça datas semanais em 7 dias', () => {
      const datas = calcularDatasRepeticao({ data: BASE, frequencia: 'semanal', modoEncerramento: 'qtd', qtdRepeticoes: 3, dataLimite: '' })
      expect(datas[1].getTime() - datas[0].getTime()).toBe(7 * MS_DAY)
      expect(datas[2].getTime() - datas[1].getTime()).toBe(7 * MS_DAY)
    })

    it('espaça datas diárias em 1 dia', () => {
      const datas = calcularDatasRepeticao({ data: BASE, frequencia: 'diario', modoEncerramento: 'qtd', qtdRepeticoes: 5, dataLimite: '' })
      datas.slice(1).forEach((d, i) => {
        expect(d.getTime() - datas[i].getTime()).toBe(MS_DAY)
      })
    })

    it('respeita os intervalos de todas as frequências definidas', () => {
      Object.entries(INTERVALOS).forEach(([freq, { dias }]) => {
        const datas = calcularDatasRepeticao({ data: BASE, frequencia: freq, modoEncerramento: 'qtd', qtdRepeticoes: 2, dataLimite: '' })
        expect(datas).toHaveLength(2)
        expect(datas[1].getTime() - datas[0].getTime()).toBe(dias * MS_DAY)
      })
    })

    it('limita a 365 datas mesmo quando qtd > 365', () => {
      const datas = calcularDatasRepeticao({ data: BASE, frequencia: 'diario', modoEncerramento: 'qtd', qtdRepeticoes: 999, dataLimite: '' })
      expect(datas).toHaveLength(365)
    })

    it('primeira data é a data base', () => {
      const datas = calcularDatasRepeticao({ data: BASE, frequencia: 'semanal', modoEncerramento: 'qtd', qtdRepeticoes: 3, dataLimite: '' })
      expect(datas[0].getTime()).toBe(new Date(BASE).getTime())
    })
  })

  describe('modo data', () => {
    it('retorna [] quando dataLimite está vazia', () => {
      const datas = calcularDatasRepeticao({ data: BASE, frequencia: 'semanal', modoEncerramento: 'data', qtdRepeticoes: 0, dataLimite: '' })
      expect(datas).toHaveLength(0)
    })

    it('retorna datas dentro do limite', () => {
      // Base: 15-jun, limite: 15-jul (30 dias), semanal → 15,22,29-jun + 06,13-jul = 5
      const datas = calcularDatasRepeticao({
        data: '2024-06-15T10:00:00', frequencia: 'semanal',
        modoEncerramento: 'data', qtdRepeticoes: 0, dataLimite: '2024-07-15',
      })
      expect(datas).toHaveLength(5)
      const limite = new Date('2024-07-15T23:59:59')
      datas.forEach(d => expect(d.getTime()).toBeLessThanOrEqual(limite.getTime()))
    })

    it('retorna apenas 1 data quando base == limite (mesmo dia)', () => {
      const datas = calcularDatasRepeticao({
        data: '2024-06-15T10:00:00', frequencia: 'semanal',
        modoEncerramento: 'data', qtdRepeticoes: 0, dataLimite: '2024-06-15',
      })
      expect(datas).toHaveLength(1)
    })

    it('limita a 365 datas no modo data', () => {
      const datas = calcularDatasRepeticao({
        data: '2024-01-01T00:00:00', frequencia: 'diario',
        modoEncerramento: 'data', qtdRepeticoes: 0, dataLimite: '2030-01-01',
      })
      expect(datas).toHaveLength(365)
    })
  })
})
