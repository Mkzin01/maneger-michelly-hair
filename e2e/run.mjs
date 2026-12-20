/**
 * Testes end-to-end do Michelly Hair Manager contra um Supabase LOCAL.
 *
 * Pré-requisitos:
 *   npx supabase start            (stack local)
 *   npm run dev                   (app em http://localhost:5173 com .env.local a apontar ao stack local)
 *   export SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=...   (de `npx supabase status -o env`)
 *
 * A chave service_role é usada APENAS aqui para criar utilizadores de teste no stack local.
 */
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const require = createRequire(import.meta.url)
let pw
try { pw = require('playwright') } catch { pw = require('/opt/node-tools/node_modules/playwright') }

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const URL_ = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
const ANON = process.env.SUPABASE_ANON_KEY
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!ANON || !SERVICE) {
  console.error('Defina SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY (npx supabase status -o env).')
  process.exit(2)
}
if (!/127\.0\.0\.1|localhost/.test(URL_)) {
  console.error('Por segurança, os testes E2E só correm contra um Supabase local.')
  process.exit(2)
}

const OUT = new URL('./output/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })

const EMAIL = 'michelly.e2e@example.test'
const PASSWORD = 'Salao2026seguro'
const INTRUDER = 'intrusa.e2e@example.test'

const results = []
async function step(name, fn) {
  const t = Date.now()
  try {
    await fn()
    results.push({ name, ok: true })
    console.log(`  ✓ ${name} (${Date.now() - t} ms)`)
  } catch (e) {
    results.push({ name, ok: false, error: e.message })
    if (globalThis.__page) await globalThis.__page.screenshot({ path: `${OUT}falha-${results.length}.png` }).catch(() => {})
    console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`)
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg) }

const lisbonToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const today = lisbonToday()

// --- Preparação: utilizadores de teste -------------------------------------
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } })
async function resetUser(email, password) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 })
  for (const u of data.users.filter((u) => u.email === email)) {
    // remove ficheiros privados do utilizador antes de o apagar
    const { data: files } = await admin.storage.from('client-photos').list(u.id, { limit: 1000 })
    for (const folder of files ?? []) {
      const { data: inner } = await admin.storage.from('client-photos').list(`${u.id}/${folder.name}`)
      if (inner?.length) await admin.storage.from('client-photos').remove(inner.map((f) => `${u.id}/${folder.name}/${f.name}`))
    }
    await admin.auth.admin.deleteUser(u.id)
  }
  const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw error
  return created.user
}

console.log('\nMichelly Hair Manager — testes E2E\n')
const user = await resetUser(EMAIL, PASSWORD)
await resetUser(INTRUDER, PASSWORD)

// Cliente Supabase "como a Michelly" para semear dados históricos rapidamente.
const api = createClient(URL_, ANON, { auth: { persistSession: false } })

await step('Registo público está desativado', async () => {
  const anon = createClient(URL_, ANON, { auth: { persistSession: false } })
  const { error } = await anon.auth.signUp({ email: 'qualquer@example.test', password: 'Abcdef123456' })
  assert(error && /disabled|not allowed/i.test(error.message), `signUp devia falhar, obteve: ${error?.message}`)
})

await step('Sem sessão não há acesso a dados de clientes', async () => {
  const anon = createClient(URL_, ANON, { auth: { persistSession: false } })
  const { data, error } = await anon.from('clients').select('*')
  assert(error || (data ?? []).length === 0, 'anónimo leu clientes')
})

// --- Browser -----------------------------------------------------------------
const browser = await pw.chromium.launch()
const iphone = pw.devices['iPhone 13']
const ctx = await browser.newContext({ ...iphone, timezoneId: 'Europe/Lisbon', locale: 'pt-PT' })
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: APP })
const page = await ctx.newPage()
globalThis.__page = page
const consoleErrors = []
page.on('pageerror', (e) => consoleErrors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|400|401|403|404|406|409/.test(m.text())) consoleErrors.push(m.text()) })
// Captura das aberturas do WhatsApp (window.open) sem sair da página.
await page.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null } })

const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}${name}.png`, fullPage: false }) }
const toastText = () => page.locator('[role=status],[role=alert]').allInnerTexts()

await step('Páginas internas exigem autenticação', async () => {
  await page.goto(`${APP}/clientes`)
  await page.waitForURL(/\/entrar/)
  await shot('01-login')
})

await step('Login com palavra-passe errada mostra erro', async () => {
  await page.getByLabel('Email').fill(EMAIL)
  await page.getByLabel('Palavra-passe').fill('errada-123456')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByText('Email ou palavra-passe incorretos.').waitFor()
})

await step('Login e criação automática do catálogo', async () => {
  await page.getByLabel('Palavra-passe').fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(/\/clientes$/)
  await page.goto(`${APP}/`)
  await page.getByRole('heading', { name: /Bom dia|Boa tarde|Boa noite/ }).waitFor()
  await api.auth.signInWithPassword({ email: EMAIL, password: PASSWORD })
  const { data } = await api.from('services').select('name')
  assert(data.length === 9, `esperava 9 serviços, obteve ${data.length}`)
})

await step('Sessão persiste após recarregar', async () => {
  await page.reload()
  await page.getByRole('heading', { name: /Bom dia|Boa tarde|Boa noite/ }).waitFor()
  await shot('02-dashboard-vazio')
})

await step('Criar produto com custo unitário automático', async () => {
  await page.goto(`${APP}/produtos`)
  await page.getByRole('button', { name: 'Novo produto' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Nome').fill('Tinta 7.1')
  await dlg.getByLabel('Marca').fill('Marca X')
  await dlg.getByLabel('Quantidade da embalagem').fill('60')
  await dlg.getByLabel('Preço de compra (embalagem)').fill('9,00')
  await dlg.getByText('0,15 €').waitFor()
  await dlg.getByLabel('Quantidade disponível').fill('180')
  await dlg.getByLabel('Stock mínimo').fill('60')
  await dlg.getByRole('button', { name: 'Guardar' }).click()
  await page.getByText('Produto adicionado.').waitFor()
  await page.getByText('Tinta 7.1').waitFor()
})

await step('Adicionar cliente com consentimentos (atalho rápido)', async () => {
  await page.goto(`${APP}/clientes`)
  await page.getByRole('button', { name: 'Adicionar cliente' }).first().click()
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Nome completo').fill('Ana Silva')
  await dlg.getByLabel('Telefone').fill('912 345 678')
  await dlg.getByLabel('Telefone').press('Tab')
  assert(await dlg.getByLabel(/nascimento/i).count() === 0, 'a data de nascimento devia ter saído do formulário')
  await dlg.getByLabel('NIF (opcional)').fill('PT 123 456 789')
  await dlg.getByText('Autoriza fotografias').click()
  await dlg.getByText('Autoriza comunicações comerciais').click()
  await dlg.getByRole('button', { name: 'Guardar' }).click()
  await page.waitForURL(/\/clientes\/[0-9a-f-]{36}/)
  await page.getByRole('heading', { name: 'Ana Silva' }).waitFor()
  await page.getByText('123 456 789').waitFor()
  const { data } = await api.from('clients').select('*').eq('full_name', 'Ana Silva').single()
  assert(data.phone === '+351912345678', `telefone normalizado incorretamente: ${data.phone}`)
  // Com a coluna nif (atualização SQL feita) vai para a coluna; sem ela, para a 1.ª linha das observações.
  const nif = 'nif' in data ? data.nif : /^NIF: (\d{9})/.exec(data.notes ?? '')?.[1]
  assert(nif === '123456789', `NIF gravado incorretamente: ${JSON.stringify({ nif: data.nif, notes: data.notes })}`)
  const { count } = await api.from('consent_records').select('*', { count: 'exact', head: true })
  assert(count === 2, `esperava 2 registos de consentimento, obteve ${count}`)
})

await step('Validação de formulário de cliente', async () => {
  await page.goto(`${APP}/clientes`)
  await page.getByRole('button', { name: 'Adicionar cliente' }).first().click()
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Nome completo').fill('A')
  await dlg.getByLabel('Telefone').fill('123')
  await dlg.getByLabel('NIF (opcional)').fill('123456780')
  await dlg.getByRole('button', { name: 'Guardar' }).click()
  await dlg.getByText('Indique o nome completo.').waitFor()
  await dlg.getByText(/NIF inválido/).waitFor()
  await dlg.getByText(/Telefone inválido/).waitFor()
  await dlg.getByRole('button', { name: 'Cancelar' }).click()
})

let appointmentId
await step('Agenda: criar marcação e impedir conflito de horário', async () => {
  await page.goto(`${APP}/agenda?dia=${today}`)
  await page.getByRole('button', { name: 'Nova marcação' }).first().click()
  let dlg = page.getByRole('dialog')
  await dlg.getByLabel('Cliente').fill('Ana')
  await dlg.getByRole('option', { name: /Ana Silva/ }).click()
  await dlg.getByLabel('Serviço').selectOption({ label: 'Retoque de raiz' })
  await dlg.getByLabel('Data').fill(today)
  await dlg.getByLabel('Hora').fill('09:00')
  await dlg.getByRole('button', { name: 'Marcar' }).click()
  await page.getByText('Marcação criada.').waitFor()
  // Se a hora ainda não passou, abre-se a proposta de confirmação por WhatsApp (sem emojis).
  const proposta = page.getByRole('dialog', { name: 'Marcação criada' })
  if (await proposta.isVisible().catch(() => false) || await proposta.waitFor({ timeout: 1500 }).then(() => true, () => false)) {
    assert(!/\p{Extended_Pictographic}/u.test(await proposta.getByLabel('Mensagem').inputValue()), 'mensagem com emoji')
    await proposta.getByRole('button', { name: 'Agora não' }).click()
  }
  await page.getByText('Retoque de raiz · 90 min').waitFor()

  await page.getByRole('button', { name: 'Nova marcação' }).first().click()
  dlg = page.getByRole('dialog')
  await dlg.getByLabel('Cliente').fill('Ana')
  await dlg.getByRole('option', { name: /Ana Silva/ }).click()
  await dlg.getByLabel('Serviço').selectOption({ label: 'Hidratação' })
  await dlg.getByLabel('Data').fill(today)
  await dlg.getByLabel('Hora').fill('09:30')
  await dlg.getByText(/Conflito de horário/).waitFor()
  assert(await dlg.getByRole('button', { name: 'Marcar' }).isDisabled(), 'botão devia estar desativado em conflito')
  await dlg.getByRole('button', { name: 'Cancelar' }).click()
  const { data } = await api.from('appointments').select('id').single()
  appointmentId = data.id
  await shot('03-agenda-dia')
})

await step('Agenda: confirmar presença', async () => {
  await page.getByText('Retoque de raiz · 90 min').click()
  await page.getByRole('button', { name: 'Confirmar presença' }).click()
  await page.getByText('Presença confirmada.').waitFor()
  const { data } = await api.from('appointments').select('status').eq('id', appointmentId).single()
  assert(data.status === 'confirmed', 'estado não atualizado')
})

await step('Concluir marcação → atendimento com produto, pagamento e stock', async () => {
  await page.getByText('Retoque de raiz · 90 min').click()
  await page.getByRole('button', { name: 'Concluir e registar atendimento' }).click()
  await page.waitForURL(/atendimentos\/novo\?marcacao=/)
  await page.getByText('Ana Silva').first().waitFor()
  const valor = page.getByLabel('Valor', { exact: true })
  for (let i = 0; i < 30 && (await valor.inputValue()) !== '35'; i++) await page.waitForTimeout(100)
  assert((await valor.inputValue()) === '35', `valor previsto não pré-preenchido (${await valor.inputValue()})`)
  await page.getByLabel('Desconto').fill('5')
  await page.getByRole('button', { name: 'Produto' }).click()
  await page.getByLabel('Produto', { exact: true }).selectOption({ label: 'Tinta 7.1 · Marca X (180 ml)' })
  await page.getByLabel('Quantidade').fill('30')
  await page.getByText('4,50 €').first().waitFor()
  await page.getByLabel('Fórmula de coloração').fill('7.1 (30 g) + oxidante 20 vol')
  await shot('04-novo-atendimento')
  await page.getByRole('button', { name: /Registar atendimento · 30,00/ }).click()
  await page.waitForURL(/\/clientes\/.*tab=historico/)
  await page.getByText('7.1 (30 g) + oxidante 20 vol').waitFor()
  const { data: p } = await api.from('products').select('quantity_available').single()
  assert(Number(p.quantity_available) === 150, `stock esperado 150, obteve ${p.quantity_available}`)
  const { data: a } = await api.from('appointments').select('status').eq('id', appointmentId).single()
  assert(a.status === 'completed', 'marcação não ficou concluída')
  const { data: pay } = await api.from('payments').select('amount, method').single()
  assert(Number(pay.amount) === 30 && pay.method === 'mbway', 'pagamento incorreto')
  await shot('05-historico-cliente')
})

await step('Editar atendimento ajusta stock', async () => {
  await page.getByRole('button', { name: 'Editar atendimento' }).click()
  await page.getByLabel('Quantidade').fill('40')
  await page.getByRole('button', { name: 'Guardar alterações' }).click()
  await page.waitForURL(/tab=historico/)
  const { data: p } = await api.from('products').select('quantity_available').single()
  assert(Number(p.quantity_available) === 140, `stock esperado 140, obteve ${p.quantity_available}`)
})

await step('Produto sem quantidade não é obrigatório', async () => {
  await page.getByRole('button', { name: 'Editar atendimento' }).click()
  await page.getByRole('button', { name: 'Produto', exact: true }).click()
  await page.getByLabel('Produto', { exact: true }).last().selectOption({ label: 'Tinta 7.1 · Marca X (140 ml)' })
  await page.getByText('Sem quantidade: este produto não é registado nem desconta stock.').waitFor()
  await page.getByRole('button', { name: 'Guardar alterações' }).click()
  await page.waitForURL(/tab=historico/)
  const { data: p } = await api.from('products').select('quantity_available').single()
  assert(Number(p.quantity_available) === 140, `stock esperado 140, obteve ${p.quantity_available}`)
  const { count } = await api.from('treatment_products').select('id', { count: 'exact', head: true })
  assert(count === 1, `esperava 1 produto registado, obteve ${count}`)
})

// Dados históricos para a inteligência de manutenção (como a Michelly, via API autenticada).
const seedClient = async (name, phone, marketing = true) => {
  const { data, error } = await api.from('clients').insert({ full_name: name, phone, marketing_consent: marketing, photo_consent: false }).select().single()
  if (error) throw error
  return data
}
const svc = async (category) => (await api.from('services').select('id').eq('category', category).single()).data.id
let carla, beatriz, sofia
await step('Semear histórico: atrasada, prevista e aproximando-se', async () => {
  carla = await seedClient('Carla Mendes', '+351913000001')
  beatriz = await seedClient('Beatriz Costa', '+351913000002')
  sofia = await seedClient('Sofia Reis', '+351913000003', false)
  for (const [c, cat, days] of [[carla, 'madeixas', 140], [beatriz, 'retoque_raiz', 36], [sofia, 'hidratacao', 16], [beatriz, 'hidratacao', 5]]) {
    const { error } = await api.rpc('save_treatment', { p_treatment_id: null, p_data: { client_id: c.id, service_id: await svc(cat), performed_on: addDays(today, -days), price: 40, payment: { amount: 40, method: 'numerario' } } })
    if (error) throw error
  }
})

const mrow = (name) => page.locator('li', { has: page.getByText(name, { exact: true }) }).first()
await step('Clientes para contactar: estados e dias calculados', async () => {
  await page.goto(`${APP}/manutencao?estado=todos`)
  // Uma linha por cliente; os ciclos de cada serviço aparecem ao tocar na linha.
  await mrow('Carla Mendes').getByText('Atrasada', { exact: true }).waitFor()
  await mrow('Carla Mendes').getByText('Madeixas · há 140 dias').waitFor()
  const bea = mrow('Beatriz Costa')
  assert((await page.getByText('Beatriz Costa', { exact: true }).count()) === 1, 'Beatriz devia aparecer uma só vez')
  await bea.getByText('Prevista', { exact: true }).waitFor()
  await bea.getByText('Retoque de raiz (36 d) · Hidratação (5 d)').waitFor()
  await shot('06-manutencao')
  await page.getByText('Beatriz Costa', { exact: true }).click()
  const retoque = bea.locator('li', { hasText: 'Retoque de raiz' })
  await retoque.getByText('Manutenção prevista').waitFor()
  await retoque.getByText('36', { exact: true }).waitFor()
  await bea.getByRole('link', { name: 'Abrir ficha da cliente' }).waitFor()
  await mrow('Sofia Reis').getByText('Aproximando-se').waitFor()
  await mrow('Sofia Reis').getByText('Sem consentimento comercial').waitFor()
})

await step('Filtros por estado e serviço', async () => {
  await page.goto(`${APP}/manutencao?estado=atrasada`)
  await page.getByText('Carla Mendes', { exact: true }).waitFor()
  assert(!(await page.getByText('Beatriz Costa', { exact: true }).count()), 'filtro de estado falhou')
  await page.goto(`${APP}/manutencao?estado=todos`)
  await page.getByLabel('Filtrar por serviço').selectOption({ label: 'Hidratação' })
  await page.getByText('Sofia Reis', { exact: true }).waitFor()
  assert(!(await page.getByText('Carla Mendes', { exact: true }).count()), 'filtro de serviço falhou')
})

await step('Mensagem personalizada → WhatsApp → contacto confirmado', async () => {
  await page.goto(`${APP}/manutencao?estado=prevista`)
  await page.getByRole('button', { name: 'WhatsApp a Beatriz Costa' }).click()
  const dlg = page.getByRole('dialog')
  const msg = dlg.getByLabel('Mensagem', { exact: true })
  await msg.waitFor()
  const text = await msg.inputValue()
  assert(text.startsWith('Olá, Beatriz! Tudo bem?') && text.includes('cerca de 36 dias') && text.includes('retoque de raiz') && text.includes('Michelly Hair'), `mensagem inesperada: ${text}`)
  assert(!text.includes('horários disponíveis'), 'não devia mencionar disponibilidade por omissão')
  await dlg.getByText('Mencionar horários disponíveis esta semana').click()
  for (let i = 0; i < 20 && !(await msg.inputValue()).includes('horários disponíveis'); i++) await page.waitForTimeout(100)
  assert((await msg.inputValue()).includes('Temos alguns horários disponíveis esta semana.'), 'frase de disponibilidade em falta')
  await msg.fill((await msg.inputValue()) + ' Beijinhos!')
  await shot('07-mensagem')
  await dlg.getByRole('button', { name: 'Copiar' }).click()
  await dlg.getByRole('button', { name: 'Abrir WhatsApp' }).click()
  const opened = await page.evaluate(() => window.__opened)
  assert(opened.length === 1 && opened[0].startsWith('https://wa.me/351913000002?text=Ol%C3%A1%2C%20Beatriz') && opened[0].includes('Beijinhos'), `link WhatsApp inválido: ${opened}`)
  const { count: before } = await api.from('contact_history').select('*', { count: 'exact', head: true })
  assert(before === 0, 'contacto registado antes da confirmação')
  await dlg.getByRole('button', { name: 'Sim, registar contacto' }).click()
  await dlg.getByText('Contacto registado').waitFor()
  await dlg.getByRole('button', { name: 'Concluir' }).click()
  const { data } = await api.from('contact_history').select('*').single()
  assert(data.status === 'contactada' && data.channel === 'whatsapp' && data.reason === 'manutencao' && data.message.endsWith('Beijinhos!'), 'contacto mal registado')
})

await step('Sem consentimento comercial o WhatsApp fica bloqueado', async () => {
  await page.goto(`${APP}/manutencao?estado=todos`)
  await page.getByRole('button', { name: 'WhatsApp a Sofia Reis' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByText(/não autorizou comunicações comerciais/).waitFor()
  assert(await dlg.getByRole('button', { name: 'Abrir WhatsApp' }).isDisabled(), 'WhatsApp devia estar desativado')
  await page.keyboard.press('Escape')
})

await step('Atualizar contacto: respondeu e marcou', async () => {
  await page.goto(`${APP}/recuperacao`)
  await page.getByText('Beatriz Costa').first().click()
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('radio', { name: 'Respondeu' }).click()
  await dlg.getByLabel('Resposta da cliente').fill('Vou ver a agenda e digo algo.')
  await dlg.getByRole('button', { name: 'Guardar' }).click()
  await page.getByText('Contacto atualizado.').waitFor()
  const { data } = await api.from('contact_history').select('status,response').single()
  assert(data.status === 'respondeu', 'estado do contacto não atualizado')
})

await step('Cliente recuperada após novo atendimento', async () => {
  const { error } = await api.rpc('save_treatment', { p_treatment_id: null, p_data: { client_id: beatriz.id, service_id: await svc('retoque_raiz'), performed_on: today, price: 35, payment: { amount: 35, method: 'mbway' } } })
  if (error) throw error
  await page.goto(`${APP}/recuperacao`)
  await page.getByText('Taxa de recuperação').waitFor()
  await page.locator('div,button', { hasText: /^Taxa de recuperação100%/ }).first().waitFor()
  await page.getByText(/Regressou/).first().waitFor()
  await shot('08-recuperacao')
  await page.goto(`${APP}/manutencao?estado=todos`)
  await mrow('Beatriz Costa').getByText('Em dia', { exact: true }).waitFor()
})

await step('Previsão individual por cliente e serviço', async () => {
  await page.goto(`${APP}/manutencao?estado=todos`)
  await page.getByText('Carla Mendes', { exact: true }).click()
  await mrow('Carla Mendes').getByRole('button', { name: 'Ajustar' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Intervalo individual (dias)').fill('145')
  await dlg.getByRole('button', { name: 'Guardar' }).click()
  await page.getByText('Previsão de manutenção atualizada.').waitFor()
  await mrow('Carla Mendes').getByText('Aproximando-se').first().waitFor()
  await mrow('Carla Mendes').getByText(/Previsão individual da cliente: 145 dias/).waitFor()
})

await step('Fotografias privadas: carregar, ver por URL temporária, bloquear acesso público', async () => {
  const ana = (await api.from('clients').select('id').eq('full_name', 'Ana Silva').single()).data
  await page.goto(`${APP}/clientes/${ana.id}?tab=fotografias`)
  await page.getByRole('button', { name: 'Adicionar' }).click()
  const dlg = page.getByRole('dialog')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==', 'base64')
  await dlg.getByTestId('photo-input').setInputFiles({ name: 'antes.png', mimeType: 'image/png', buffer: png })
  await dlg.getByRole('button', { name: 'Guardar fotografias' }).click()
  await page.getByText('Fotografia adicionada.').waitFor()
  const img = page.locator('img[alt^="Antes"]').first()
  await img.waitFor()
  const src = await img.getAttribute('src')
  assert(src.includes('/object/sign/client-photos/') && src.includes('token='), `URL não assinada: ${src}`)
  const ok = await page.evaluate(async (u) => (await fetch(u)).status, src)
  assert(ok === 200, 'URL assinada não funcionou')
  const { data: photo } = await api.from('client_photos').select('storage_path').single()
  const pub = await fetch(`${URL_}/storage/v1/object/public/client-photos/${photo.storage_path}`)
  assert(pub.status >= 400, `acesso público devia falhar, obteve ${pub.status}`)
  await shot('09-fotografias')
})

await step('Fotografia rejeitada sem consentimento (base de dados)', async () => {
  const { error } = await api.from('client_photos').insert({ client_id: carla.id, storage_path: `${user.id}/${carla.id}/x.jpg` })
  assert(error && error.code === '42501', `devia ser rejeitada: ${error?.code}`)
})

await step('Registar despesa e ver cálculos financeiros', async () => {
  await page.goto(`${APP}/financeiro`)
  await page.getByRole('button', { name: 'Despesa' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('radio', { name: 'Renda' }).click()
  await dlg.getByLabel('Descrição').fill('Renda de dezembro')
  await dlg.getByLabel('Valor').fill('400')
  await dlg.getByRole('button', { name: 'Guardar' }).click()
  await page.getByText('Despesa registada.').waitFor()
  // Faturamento do mês: 30 (Ana) + 35 (Beatriz hoje) + pagamentos semeados no mês corrente
  const monthStart = today.slice(0, 8) + '01'
  const { data: pays } = await api.from('payments').select('amount, paid_on').gte('paid_on', monthStart)
  const revenue = pays.reduce((s, p) => s + Number(p.amount), 0)
  const fmt = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(revenue).replace(/\s/g, ' ')
  const statText = (await page.locator('main').innerText()).replace(/\s/g, ' ')
  assert(statText.includes(fmt), `faturamento ${fmt} não encontrado`)
  assert(statText.includes('Margem estimada') && statText.includes('Não corresponde ao lucro líquido'), 'aviso de margem em falta')
  await shot('10-financeiro')
})

await step('Registar compra de produto (stock + despesa)', async () => {
  await page.goto(`${APP}/produtos`)
  await page.getByRole('button', { name: 'Registar compra' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Embalagens').fill('2')
  await dlg.getByRole('button', { name: 'Registar' }).click()
  await page.getByText('Entrada de stock registada.').waitFor()
  const { data: p } = await api.from('products').select('quantity_available').single()
  assert(Number(p.quantity_available) === 260, `stock esperado 260, obteve ${p.quantity_available}`)
})

await step('Dashboard com indicadores reais', async () => {
  await page.goto(`${APP}/`)
  await page.getByText('Clientes registadas').waitFor()
  const text = await page.locator('main').innerText()
  assert(/Clientes registadas\s*4/.test(text), 'total de clientes incorreto')
  assert(/Manutenção atrasada\s*0/.test(text), 'contagem de atrasadas incorreta (Carla passou a ter previsão individual)')
  assert(/Clientes recuperadas\s*1/.test(text), 'recuperadas incorreto')
  await shot('11-dashboard')
})

await step('Pesquisa global', async () => {
  await page.getByRole('button', { name: 'Pesquisar' }).first().click()
  await page.getByPlaceholder(/Pesquisar clientes/).fill('carla')
  await page.getByRole('dialog').getByRole('button', { name: /Carla Mendes/ }).click()
  await page.waitForURL(new RegExp(`/clientes/${carla.id}`))
})

await step('Exportação RGPD dos dados da cliente', async () => {
  await page.goto(`${APP}/clientes/${carla.id}?tab=privacidade`)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportar dados da cliente/ }).click()])
  const path = await download.path()
  const json = JSON.parse((await import('node:fs')).readFileSync(path, 'utf8'))
  assert(json.client.full_name === 'Carla Mendes' && json.treatments.length === 1 && json.consent_records.length === 2, 'exportação incompleta')
})

await step('Anonimização RGPD', async () => {
  await page.getByRole('button', { name: 'Anonimizar dados pessoais' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Anonimizar' }).click()
  await page.getByText('Dados pessoais anonimizados.').waitFor()
  const { data } = await api.from('clients').select('full_name, phone').eq('id', carla.id).single()
  assert(data.full_name === 'Cliente anonimizada' && data.phone === null, 'anonimização falhou')
})

await step('RLS: outra conta não acede a dados nem fotografias', async () => {
  const other = createClient(URL_, ANON, { auth: { persistSession: false } })
  await other.auth.signInWithPassword({ email: INTRUDER, password: PASSWORD })
  for (const t of ['clients', 'treatments', 'payments', 'contact_history', 'client_photos', 'products', 'expenses']) {
    const { data } = await other.from(t).select('id')
    assert((data ?? []).length === 0, `intrusa leu ${t}`)
  }
  const { data: photo } = await api.from('client_photos').select('storage_path').single()
  const { error } = await other.storage.from('client-photos').download(photo.storage_path)
  assert(error, 'intrusa descarregou fotografia')
  const { data: signed } = await other.storage.from('client-photos').createSignedUrl(photo.storage_path, 60)
  assert(!signed?.signedUrl, 'intrusa gerou URL assinada')
  const { data: upd } = await other.from('clients').update({ full_name: 'Hacked' }).eq('id', beatriz.id).select()
  assert((upd ?? []).length === 0, 'intrusa alterou cliente')
})

await step('Eliminar cliente a partir da ficha e da edição', async () => {
  for (const via of ['ficha', 'edicao']) {
    const c = await seedClient(`Teste Eliminar ${via}`, null)
    const { error } = await api.from('appointments').insert({ client_id: c.id, service_name: 'Corte', starts_at: new Date(Date.now() + 3 * 86400000).toISOString(), ends_at: new Date(Date.now() + 3 * 86400000 + 45 * 60000).toISOString(), duration_minutes: 45 })
    if (error) throw error
    await page.goto(`${APP}/clientes/${c.id}`)
    await page.getByRole('heading', { name: c.full_name }).waitFor()
    if (via === 'ficha') {
      await page.getByRole('button', { name: 'Eliminar cliente' }).click()
    } else {
      await page.getByRole('button', { name: 'Editar ficha' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Eliminar cliente' }).click()
    }
    const dlg = page.getByRole('dialog', { name: `Eliminar ${c.full_name}?` })
    await dlg.waitFor()
    if (via === 'ficha') await shot('13-eliminar-cliente')
    await dlg.getByRole('button', { name: 'Eliminar cliente' }).click()
    await page.waitForURL(/\/clientes$/)
    await page.getByText('Cliente e respetivos dados eliminados.').first().waitFor()
    const { data } = await api.from('clients').select('id').eq('id', c.id)
    assert(data.length === 0, `cliente não foi eliminada (${via})`)
    const { data: ap } = await api.from('appointments').select('id').eq('client_id', c.id)
    assert(ap.length === 0, 'marcações da cliente não foram eliminadas')
    assert(!(await page.getByText(c.full_name, { exact: true }).count()), 'cliente ainda aparece na lista')
  }
})

await step('Marcação futura: propor confirmação por WhatsApp e registar envio', async () => {
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)
  await page.goto(`${APP}/agenda?dia=${tomorrow}`)
  await page.getByRole('button', { name: 'Nova marcação' }).first().click()
  let dlg = page.getByRole('dialog')
  await dlg.getByLabel('Cliente').fill('Ana')
  await dlg.getByRole('option', { name: /Ana Silva/ }).click()
  await dlg.getByLabel('Serviço').selectOption({ label: 'Hidratação' })
  await dlg.getByLabel('Data').fill(tomorrow)
  await dlg.getByLabel('Hora').fill('11:00')
  await dlg.getByRole('button', { name: 'Marcar' }).click()
  dlg = page.getByRole('dialog', { name: 'Marcação criada' })
  await dlg.waitFor()
  const msg = await dlg.getByRole('textbox').inputValue()
  assert(msg.includes('Ana') && msg.includes('11:00') && /hidratação/i.test(msg), `mensagem inesperada: ${msg}`)
  await shot('03b-confirmacao-marcacao')
  await page.evaluate(() => { window.__opened = [] })
  await dlg.getByRole('button', { name: 'Abrir WhatsApp' }).click()
  const opened = await page.evaluate(() => window.__opened)
  assert(opened.length === 1 && opened[0].startsWith('https://wa.me/351'), `link WhatsApp inesperado: ${opened}`)
  await page.getByRole('button', { name: 'Sim, foi enviada' }).click()
  await page.getByText('Confirmação registada como enviada.').waitFor()
  const { data } = await api.from('appointments').select('confirmation_sent_at, reminder_sent_at').eq('service_name', 'Hidratação').single()
  assert(data.confirmation_sent_at && !data.reminder_sent_at, 'confirmação não registada')
})

await step('Agenda mensal: tocar num dia mostra marcações, duração e horários livres', async () => {
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)
  await page.goto(`${APP}/agenda?vista=mes&dia=${today}`)
  await page.getByRole('button', { name: new RegExp(`${Number(tomorrow.slice(8))} de .*1 marcação`) }).click()
  const panel = page.getByRole('region', { name: /^Agenda de / }).or(page.locator('[aria-label^="Agenda de "]')).first()
  await panel.getByText('Hidratação · 1 h').waitFor()
  await panel.getByText('11:00', { exact: true }).first().waitFor()
  await panel.getByText(/Livre/).first().waitFor()
  await shot('12b-agenda-mes-dia')
  await panel.getByRole('button', { name: /Livre até às 11:00/ }).click()
  const dlg = page.getByRole('dialog', { name: 'Nova marcação' })
  await dlg.waitFor()
  assert((await dlg.getByLabel('Hora').inputValue()) === '08:00', 'hora livre não pré-preenchida')
  assert((await dlg.getByLabel('Data').inputValue()) === tomorrow, 'dia não pré-preenchido')
  await dlg.getByRole('button', { name: 'Cancelar' }).click()
  // Vista do dia: grelha de horas com os períodos livres
  await panel.getByRole('button', { name: 'Ver dia' }).click()
  await page.getByRole('grid', { name: 'Grelha do dia' }).waitFor()
  await page.getByRole('button', { name: /Livre das 12:00 às 19:00/ }).waitFor()
  await shot('12c-agenda-dia-grelha')
})

await step('Registar atendimentos já feitos (histórico anterior ao sistema)', async () => {
  const past = new Date(Date.parse(`${today}T12:00:00Z`) - 4 * 86400000).toISOString().slice(0, 10)
  // Na agenda, um dia que já passou oferece o registo rápido
  await page.goto(`${APP}/agenda?vista=mes&dia=${past}`)
  await page.getByRole('button', { name: 'Registar atendimento já feito neste dia' }).click()
  await page.waitForURL(/atendimentos\/ja-feitos\?data=/)
  const first = page.getByRole('generic', { name: 'Atendimento 1' }).or(page.locator('[aria-label="Atendimento 1"]')).first()
  assert((await first.getByLabel('Data').inputValue()) === past, 'data do dia não pré-preenchida')
  await first.getByLabel('Cliente').fill('Ana')
  await first.getByRole('option', { name: /Ana Silva/ }).click()
  await first.getByLabel('Serviço').selectOption({ label: 'Hidratação' })
  await first.getByLabel('Valor').fill('40')
  await page.getByRole('button', { name: 'Adicionar outro atendimento' }).click()
  const second = page.locator('[aria-label="Atendimento 2"]')
  assert((await second.getByLabel('Data').inputValue()) === past, 'a nova linha devia manter a data')
  await second.getByLabel('Cliente').fill('Rita Antiga')
  await second.getByRole('button', { name: /Nova cliente: “Rita Antiga”/ }).click()
  await second.getByText('Rita Antiga').first().waitFor()
  await second.getByLabel('Serviço').selectOption({ label: 'Retoque de raiz' })
  await second.getByLabel('Pago').uncheck()
  await shot('16-atendimentos-ja-feitos')
  await page.getByRole('button', { name: /Guardar 2 atendimentos/ }).click()
  await page.getByText('2 atendimentos registados').first().waitFor()
  const { data: rita } = await api.from('clients').select('id').eq('full_name', 'Rita Antiga').single()
  const { data: tr } = await api.from('treatments').select('performed_on, price, client_id').eq('performed_on', past)
  assert(tr.length === 2 && tr.some((t) => t.client_id === rita.id), `atendimentos antigos não gravados: ${JSON.stringify(tr)}`)
  const { data: pays } = await api.from('payments').select('amount, paid_on').eq('paid_on', past)
  assert(pays.length === 1 && Number(pays[0].amount) === 40, `pagamento antigo incorreto: ${JSON.stringify(pays)}`)
})

await step('Modo salão no iPad (horizontal e vertical)', async () => {
  for (const [w, h, n] of [[1180, 820, 'ipad-horizontal'], [820, 1180, 'ipad-vertical']]) {
    const tab = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, timezoneId: 'Europe/Lisbon', locale: 'pt-PT', storageState: await ctx.storageState() })
    const tp = await tab.newPage()
    tp.on('pageerror', (e) => consoleErrors.push(String(e)))
    await tp.goto(`${APP}/salao`)
    await tp.getByText('A seguir').first().waitFor()
    await tp.getByText(/Resumo de hoje/).waitFor()
    await tp.waitForLoadState('networkidle')
    const overflow = await tp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    assert(overflow <= 1, `scroll horizontal (${overflow}px) no modo salão ${n}`)
    await tp.waitForTimeout(500)
    await tp.screenshot({ path: `${OUT}${n}.png` })
    if (n === 'ipad-horizontal') {
      await tp.goto(`${APP}/agenda?dia=${today}`)
      await tp.locator('[data-appointment]').first().waitFor()
      await tp.waitForTimeout(400)
      await tp.screenshot({ path: `${OUT}ipad-agenda-dia.png` })
    }
    await tab.close()
  }
})

await step('Responsividade: sem scroll horizontal em telemóvel e computador', async () => {
  const routes = ['/', '/clientes', `/clientes/${beatriz.id}`, '/agenda?vista=semana', '/agenda?vista=mes', '/atendimentos', '/produtos', '/financeiro', '/manutencao', '/recuperacao', '/fotografias', '/definicoes', '/definicoes?sec=servicos', '/definicoes?sec=mensagens', '/atendimentos/novo', '/salao', `/agenda?dia=${today}`]
  for (const r of routes) {
    await page.goto(`${APP}${r}`)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const culprit = overflow > 1 ? await page.evaluate(() => {
      const w = document.documentElement.clientWidth
      const wide = (e) => e.getBoundingClientRect().right > w + 1 && getComputedStyle(e).position !== 'fixed'
      const e = [...document.querySelectorAll('body *')].find((el) => wide(el) && ![...el.children].some(wide))
      return e ? `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 80)} «${(e.textContent ?? '').trim().slice(0, 40)}»` : ''
    }) : ''
    assert(overflow <= 1, `scroll horizontal (${overflow}px) em ${r} (telemóvel) ${culprit}`)
  }
  await page.goto(`${APP}/agenda?vista=mes`); await shot('12-agenda-mes')
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Europe/Lisbon', locale: 'pt-PT', storageState: await ctx.storageState() })
  const dp = await desk.newPage()
  for (const r of routes) {
    await dp.goto(`${APP}${r}`)
    await dp.waitForLoadState('networkidle')
    const overflow = await dp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    assert(overflow <= 1, `scroll horizontal (${overflow}px) em ${r} (computador)`)
  }
  for (const [r, n] of [['/', 'd-dashboard'], ['/manutencao?estado=todos', 'd-manutencao'], [`/clientes/${beatriz.id}?tab=historico`, 'd-ficha'], ['/financeiro', 'd-financeiro'], ['/agenda?vista=semana', 'd-agenda']]) {
    await dp.goto(`${APP}${r}`)
    await dp.waitForLoadState('networkidle')
    await dp.waitForTimeout(400)
    await dp.screenshot({ path: `${OUT}${n}.png` })
  }
  await desk.close()
})

await step('Logout limpa a sessão', async () => {
  await page.goto(`${APP}/definicoes?sec=seguranca`)
  await page.getByRole('button', { name: 'Terminar sessão', exact: true }).last().click()
  await page.waitForURL(/\/entrar/)
  await page.goto(`${APP}/clientes`)
  await page.waitForURL(/\/entrar/)
})

await step('Sem erros de JavaScript na consola', async () => {
  assert(consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
})

await step('Eliminar a conta remove todos os dados em cascata', async () => {
  const { error } = await admin.auth.admin.deleteUser(user.id)
  assert(!error, `falhou: ${error?.message}`)
  const { count } = await admin.from('clients').select('*', { count: 'exact', head: true }).eq('owner_id', user.id)
  assert(count === 0, 'ficaram clientes órfãs')
})

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} testes E2E passaram. Capturas em e2e/output/`)
process.exit(failed.length ? 1 : 0)
