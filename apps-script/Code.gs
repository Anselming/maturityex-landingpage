// MaturityEx: grava os pedidos de contato (e avisa por e-mail) e as métricas de cada visita.
// Cole este código em Extensões > Apps Script, dentro de uma planilha Google.
// Cópia de referência usada pelos testes de contrato (tests/). No Apps Script real, troque DESTINO pelo seu e-mail.
const DESTINO = 'destino@example.com';
const ABA = 'Leads';
const PLANOS = ['Teste grátis', 'Essencial', 'Profissional', 'Enterprise'];

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.tipo === 'metrica') return resposta(gravaMetrica(d));
    if (d._honey) return resposta(true); // campo invisível preenchido = robô
    const lead = {
      plano: PLANOS.indexOf(d.plano) >= 0 ? d.plano : '',
      nome: limpa(d.nome, 120),
      telefone: limpa(d.telefone, 30),
      email: limpa(d.email, 160)
    };
    if (!lead.plano || !lead.nome || !lead.telefone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) {
      return resposta(false);
    }
    grava(lead);
    avisa(lead);
    return resposta(true);
  } catch (erro) {
    console.error(erro);
    return resposta(false);
  }
}

// Rode uma vez pelo editor: pede as autorizações e cria uma linha de exemplo.
function testar() {
  const lead = { plano: 'Profissional', nome: 'Contato de exemplo', telefone: '(41) 90000-0000', email: DESTINO };
  grava(lead);
  avisa(lead);
  abaMetricas();
}

const ABA_METRICAS = 'Métricas';
const COLUNAS = ['Início da visita', 'Visita', 'Cliques', 'Rolagem (%)', 'Box inicial (s)', 'Diagnóstico (s)',
  'Avaliações (s)', 'Preços (s)', 'Perguntas (s)', 'Preencher formulário (s)', 'Abriu formulário', 'Enviou', 'Plano', 'Tela', 'IP', 'User-agent', 'Atualização',
  'Dropdown: itens e tempo', 'Dropdown: último item'];

// Uma linha por visita: cada envio da página atualiza a mesma linha.
function gravaMetrica(d) {
  if (!/^[a-z0-9]{8,32}$/.test(d.visita)) return false;
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    const aba = abaMetricas();
    const ultima = aba.getLastRow();
    const achada = ultima > 1
      ? aba.getRange(2, 2, ultima - 1, 1).createTextFinder(d.visita).matchEntireCell(true).findNext()
      : null;
    const linha = achada ? achada.getRow() : ultima + 1;
    // Um envio atrasado não pode apagar um mais novo.
    if (achada && numero(d.n) <= aba.getRange(linha, COLUNAS.indexOf('Atualização') + 1).getValue()) return true;
    const inicio = achada ? aba.getRange(linha, 1).getValue() : new Date();
    aba.getRange(linha, 1, 1, COLUNAS.length).setValues([[
      inicio, d.visita, numero(d.cliques), Math.min(numero(d.rolagem), 100),
      numero(d.inicio), numero(d.diagnostico), numero(d.avaliacoes), numero(d.precos), numero(d.perguntas),
      d.formulario === null ? '' : numero(d.formulario),
      d.abriu ? 'Sim' : 'Não', d.enviou ? 'Sim' : 'Não',
      PLANOS.indexOf(d.plano) >= 0 ? d.plano : '',
      d.tela === 'celular' ? 'celular' : 'computador',
      /^[0-9a-fA-F:.]{3,45}$/.test(d.ip) ? d.ip : '',
      texto(limpa(d.ua, 400)),
      numero(d.n),
      texto(limpa(d.dropdown, 600)),
      texto(limpa(d.ultimo, 60))
    ]]);
    SpreadsheetApp.flush();
    return true;
  } finally {
    trava.releaseLock();
  }
}

function abaMetricas() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  let aba = planilha.getSheetByName(ABA_METRICAS);
  if (aba) {
    // Planilha criada antes das colunas do dropdown: completa os títulos.
    if (aba.getRange(1, COLUNAS.length).getValue() !== COLUNAS[COLUNAS.length - 1]) {
      aba.getRange(1, 1, 1, COLUNAS.length).setValues([COLUNAS]);
    }
    return aba;
  }
  aba = planilha.insertSheet(ABA_METRICAS);
  aba.appendRow(COLUNAS);
  aba.setFrozenRows(1);
  criaResumo(planilha);
  return aba;
}

// Rode pelo editor para numerar os leads já gravados e refazer a aba Resumo, sem criar linhas de exemplo.
function atualizarPlanilha() {
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    abaLeads();
    abaMetricas();
  } finally {
    trava.releaseLock();
  }
  criaResumo(SpreadsheetApp.getActiveSpreadsheet());
}

// APAGA todos os leads e métricas (mantém os títulos) e reinicia o ID em 1.
function zerarDados() {
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    [abaLeads(), abaMetricas()].forEach((aba) => {
      const total = aba.getLastRow() - 1;
      if (total > 0) aba.getRange(2, 1, total, aba.getLastColumn()).clearContent();
    });
    PropertiesService.getScriptProperties().deleteProperty('ultimoId');
  } finally {
    trava.releaseLock();
  }
  criaResumo(SpreadsheetApp.getActiveSpreadsheet());
}

function criaResumo(planilha) {
  // Fórmulas de um só argumento funcionam em qualquer idioma de planilha.
  const m = "'" + ABA_METRICAS + "'!";
  const faixa = (col) => m + col + '2:' + col;
  const media = (col) => '=IFERROR(AVERAGE(' + faixa(col) + '))';
  const conta = (col) => '=SUMPRODUCT((' + faixa(col) + '="Sim")*1)';
  const linhas = [
    ['Indicador', 'Valor'],
    ['Visitas', '=COUNTA(' + m + 'B2:B)'],
    ['Cliques por visita', media('C')],
    ['Rolagem média (%)', media('D')],
    ['Chegaram ao rodapé', '=SUMPRODUCT((' + faixa('D') + '=100)*1)'],
    ['Box inicial (s, média)', media('E')],
    ['Diagnóstico (s, média)', media('F')],
    ['Avaliações (s, média)', media('G')],
    ['Preços (s, média)', media('H')],
    ['Perguntas (s, média)', media('I')],
    ['Preencher formulário (s, média)', media('J')],
    ['Abriram o formulário', conta('K')],
    ['Enviaram', conta('L')]
  ];
  const aba = planilha.getSheetByName('Resumo') || planilha.insertSheet('Resumo');
  aba.getRange(1, 1, linhas.length, 2).setValues(linhas);
  aba.getRange(2, 2, linhas.length - 1, 1)
    .setNumberFormats(linhas.slice(1).map((l) => [l[1].indexOf('AVERAGE') > 0 ? '0.0' : '0']));
  aba.setColumnWidth(1, 240);
  aba.setFrozenRows(1);
}

function numero(v) {
  const n = Math.round(Number(v));
  return n > 0 ? Math.min(n, 86400) : 0;
}

const COLUNAS_LEADS = ['ID', 'Recebido em', 'Plano', 'Nome', 'Telefone', 'E-mail', 'Situação'];

// Abre a aba de leads. Se ela ainda não tem a coluna ID, cria e numera as linhas existentes.
function abaLeads() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  let aba = planilha.getSheetByName(ABA);
  if (!aba) {
    aba = planilha.insertSheet(ABA);
    aba.appendRow(COLUNAS_LEADS);
    aba.setFrozenRows(1);
  } else if (aba.getRange(1, 1).getValue() !== 'ID') {
    aba.insertColumnBefore(1);
    aba.getRange(1, 1).setValue('ID');
    const total = aba.getLastRow() - 1;
    if (total > 0) {
      aba.getRange(2, 1, total, 1).setValues(Array.from({ length: total }, (_, i) => [i + 1]));
    }
  }
  // A coluna inserida herda o formato de data da vizinha; o ID precisa ser número.
  aba.getRange('A2:A').setNumberFormat('0');
  return aba;
}

// O número nunca se repete, mesmo que linhas sejam apagadas.
function proximoId(aba) {
  const guardado = PropertiesService.getScriptProperties();
  const total = aba.getLastRow() - 1;
  const naPlanilha = total > 0 ? aba.getRange(2, 1, total, 1).getValues().map((l) => Number(l[0]) || 0) : [];
  const id = Math.max(Number(guardado.getProperty('ultimoId')) || 0, ...naPlanilha) + 1;
  guardado.setProperty('ultimoId', String(id));
  return id;
}

function grava(lead) {
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    const aba = abaLeads();
    lead.id = proximoId(aba);
    aba.appendRow([lead.id, new Date(), lead.plano, texto(lead.nome), texto(lead.telefone), texto(lead.email), 'Novo']);
    SpreadsheetApp.flush();
  } finally {
    trava.releaseLock();
  }
}

// O lead já está gravado: se o aviso falhar, o visitante não precisa reenviar.
function avisa(lead) {
  try {
    MailApp.sendEmail({
      to: DESTINO,
      replyTo: lead.email,
      subject: 'MaturityEx: lead #' + lead.id + ', plano ' + lead.plano,
      body: 'ID: ' + lead.id + '\nPlano: ' + lead.plano + '\nNome: ' + lead.nome + '\nTelefone: ' + lead.telefone + '\nE-mail: ' + lead.email
    });
  } catch (erro) {
    console.error(erro);
  }
}

function limpa(valor, max) {
  return String(valor || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
}

// Impede que um valor digitado vire fórmula na planilha.
function texto(valor) {
  return /^[=+\-@]/.test(valor) ? "'" + valor : valor;
}

function resposta(ok) {
  return ContentService.createTextOutput(JSON.stringify({ success: ok }))
    .setMimeType(ContentService.MimeType.JSON);
}
