import { describe, expect, it } from 'vitest'
import { chooseTemplateKey, generateAppointmentMessage, generateMessage, humanizeElapsed, renderTemplate } from './messages'

const salon = 'Michelly Hair'

describe('mensagens personalizadas', () => {
  it('retoque de raiz usa nome, dias reais e serviço', () => {
    const { key, text } = generateMessage({
      clientName: 'Ana Silva', salonName: salon, serviceName: 'Retoque de raiz', serviceCategory: 'retoque_raiz',
      daysSince: 35, lastTreatmentOn: '2026-11-01', status: 'prevista', mentionAvailability: true,
    })
    expect(key).toBe('retoque_raiz')
    expect(text).toBe(
      'Olá, Ana! Tudo bem? Já passaram cerca de 35 dias desde o teu último retoque de raiz na Michelly Hair. Está a aproximar-se o momento de avaliarmos a manutenção da tua cor. Temos alguns horários disponíveis esta semana. Gostarias de reservar o teu?',
    )
  })

  it('não menciona horários disponíveis se a Michelly não o indicar (não inventa)', () => {
    const { text } = generateMessage({
      clientName: 'Ana Silva', salonName: salon, serviceName: 'Retoque de raiz', serviceCategory: 'retoque_raiz',
      daysSince: 35, lastTreatmentOn: '2026-11-01', status: 'prevista',
    })
    expect(text).not.toContain('horários disponíveis')
    expect(text).toContain('da tua cor. Gostarias')
  })

  it('alisamento e madeixas seguem os modelos', () => {
    expect(generateMessage({ clientName: 'Mariana Costa', salonName: salon, serviceCategory: 'alisamento', daysSince: 100, lastTreatmentOn: '2026-08-01', status: 'prevista' }).text)
      .toMatch(/^Olá, Mariana! Como está o teu cabelo\? Já passou algum tempo desde o teu último alisamento/)
    expect(generateMessage({ clientName: 'Sofia', salonName: salon, serviceCategory: 'madeixas', daysSince: 90, lastTreatmentOn: '2026-09-01', status: 'aproximando' }).text)
      .toContain('desde as tuas últimas madeixas na Michelly Hair')
  })

  it('cliente atrasada recebe o modelo de saudade, independentemente do serviço', () => {
    const { key, text } = generateMessage({
      clientName: 'Carla', salonName: salon, serviceCategory: 'madeixas', daysSince: 160, lastTreatmentOn: '2026-06-30', status: 'atrasada',
    })
    expect(key).toBe('atrasada')
    expect(text.startsWith('Olá, Carla! Já sentimos a tua falta na Michelly Hair!')).toBe(true)
  })

  it('sem histórico não inventa datas nem serviços', () => {
    const { key, text } = generateMessage({ clientName: 'Rita', salonName: salon })
    expect(key).toBe('sem_historico')
    expect(text).not.toMatch(/dias|desde/)
  })

  it('serviço sem modelo próprio usa o modelo geral com o nome do serviço', () => {
    const { key, text } = generateMessage({
      clientName: 'Joana', salonName: salon, serviceName: 'Corte', serviceCategory: 'corte', daysSince: 70, lastTreatmentOn: '2026-09-28', status: 'prevista',
    })
    expect(key).toBe('geral')
    expect(text).toContain('cerca de 2 meses')
    expect(text).toContain('(corte)')
  })

  it('modelos personalizados substituem os de origem', () => {
    const { text } = generateMessage(
      { clientName: 'Ana Silva', salonName: salon, serviceCategory: 'hidratacao', daysSince: 20, lastTreatmentOn: '2026-11-17', status: 'aproximando' },
      { hidratacao: 'Oi {nome}, {dias} dias desde {data_ultimo}!' },
    )
    expect(text).toBe('Oi Ana, 20 dias desde 17/11/2026!')
  })

  it('marcadores desconhecidos ficam intactos', () => {
    expect(renderTemplate('Olá {nome} {xpto}', { clientName: 'Ana', salonName: salon })).toBe('Olá Ana {xpto}')
  })

  it('tempo decorrido em linguagem natural', () => {
    expect(humanizeElapsed(1)).toBe('1 dia')
    expect(humanizeElapsed(36)).toBe('cerca de 36 dias')
    expect(humanizeElapsed(95)).toBe('cerca de 3 meses')
    expect(humanizeElapsed(400)).toBe('mais de um ano')
  })

  it('gera confirmação e lembrete da marcação com data e hora reais', () => {
    const ctx = { clientName: 'Ana Silva', salonName: 'Michelly Hair', serviceName: 'Retoque de raiz', appointmentDate: '2026-12-11', appointmentTime: '15:30' }
    const conf = generateAppointmentMessage('confirmacao_marcacao', ctx)
    expect(conf).toBe('Olá, Ana! A tua marcação na Michelly Hair está confirmada: retoque de raiz, sexta-feira, 11 de dezembro, às 15:30. Se precisares de alterar, avisa-me por aqui. Até breve!')
    expect(generateAppointmentMessage('lembrete_marcacao', ctx)).toContain('hoje às 15:30 tens a tua marcação de retoque de raiz')
    expect(generateAppointmentMessage('lembrete_marcacao', ctx, { lembrete_marcacao: '{nome}, às {hora}!' })).toBe('Ana, às 15:30!')
  })

  it('modelos de marcação nunca são escolhidos para mensagens de manutenção', () => {
    expect(chooseTemplateKey({ clientName: 'Ana', salonName: 'X', serviceCategory: 'confirmacao_marcacao', daysSince: 30, lastTreatmentOn: '2026-11-01' })).toBe('geral')
  })

  it('uma só mensagem quando faltam vários serviços', () => {
    const r = generateMessage({ clientName: 'Beatriz Costa', salonName: 'Michelly Hair', services: ['Retoque de raiz', 'Hidratação', 'Corte'], daysSince: 40, lastTreatmentOn: '2026-10-31', status: 'atrasada' })
    expect(r.key).toBe('varios_servicos')
    expect(r.text).toContain('Olá, Beatriz!')
    expect(r.text).toContain('retoque de raiz, hidratação e corte')
    expect(r.text).toContain('cerca de 40 dias')
  })
})

describe('mensagens sem emojis', () => {
  it('remove emojis mesmo de textos personalizados guardados', () => {
    expect(renderTemplate('Olá, {nome}! ❤️ Tudo bem? ✨😊', { clientName: 'Ana Silva', salonName: 'Michelly Hair' })).toBe('Olá, Ana! Tudo bem?')
  })
})
