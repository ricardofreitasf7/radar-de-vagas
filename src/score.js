// Pontuação 0-100 explicável de aderência entre uma vaga e um perfil.
// Entrada: vaga (campos extraídos) + perfil do candidato.
// Uso: node src/score.js exemplos/vaga.json exemplos/perfil.json
const FAMILIA = { fde: 15, automacao_ia: 15, solucoes_ia: 15, integracoes: 15, ai_engineer: 12, dev_ia: 12, automacao_rpa: 10, infra_ia: 8, outro: 0 };
const SENIOR = { junior: 10, pleno: 7, nao_informada: 6, estagio: 4, senior: 2, especialista: 0 };
const LOCAL = { remoto_br: 10, regiao: 10, hibrido_100km: 7, remoto_exterior: 6, outra_cidade: 4 };
const BENEF = ['saude', 'vr_va', 'auxilio_educacao', 'plr_bonus', 'home_office'];
const CRESC = ['ia_generativa', 'capacitacao', 'plano_carreira', 'empresa_tecnologia', 'contato_cliente'];
const FAIXAS = [[90, 'Excelente'], [75, 'Alta compatibilidade'], [60, 'Interessante'], [0, 'Baixa prioridade']];

function nivel(perfil, tag) { const v = perfil.competencias?.[tag]; return v === 1 || v === 0.5 ? v : 0; }
function reqs(lista, perfil, peso, vazio) {
  if (!lista || !lista.length) return { pontos: vazio, itens: [] };
  const itens = lista.map(r => ({ ...r, nivel: nivel(perfil, r.tag) }));
  const soma = itens.reduce((a, r) => a + r.nivel, 0);
  return { pontos: Math.round(peso * soma / itens.length * 10) / 10, itens };
}
function pontuar(v, perfil) {
  const ob = reqs(v.obrigatorios, perfil, 30, 0);
  const de = reqs(v.desejaveis, perfil, 10, 5);
  let local = LOCAL[v.local_tipo] ?? 0;
  const travas = [];
  if (v.local_tipo === 'outra_cidade' && !perfil.aceita_mudanca) { local = 0; travas.push('Presencial fora da região e mudança não confirmada'); }
  let sal = 5;
  if (v.salario_max != null || v.salario_min != null) {
    const s = v.salario_max ?? v.salario_min;
    sal = s >= (perfil.salario_meta ?? Infinity) ? 10 : s >= (perfil.salario_min ?? 0) ? 6 : 0;
    if (perfil.salario_min != null && s < perfil.salario_min) travas.push('Salário informado abaixo do mínimo');
  }
  if (v.ingles_fluente_obrigatorio && perfil.ingles !== 'fluente') travas.push('Inglês fluente obrigatório');
  if (v.graduacao_obrigatoria && !perfil.graduacao_concluida) travas.push('Graduação concluída obrigatória');
  const ben = v.beneficios == null ? 2 : Math.min(5, BENEF.filter(b => v.beneficios.includes(b)).length);
  const cre = Math.min(10, 2 * CRESC.filter(c => (v.crescimento || []).includes(c)).length);
  const criterios = [
    { nome: 'Requisitos obrigatórios', max: 30, pontos: ob.pontos },
    { nome: 'Família de cargo', max: 15, pontos: FAMILIA[v.familia] ?? 0 },
    { nome: 'Senioridade', max: 10, pontos: SENIOR[v.senioridade] ?? 6 },
    { nome: 'Requisitos desejáveis', max: 10, pontos: de.pontos },
    { nome: 'Local e modelo', max: 10, pontos: local },
    { nome: 'Remuneração', max: 10, pontos: sal },
    { nome: 'Benefícios', max: 5, pontos: ben },
    { nome: 'Crescimento', max: 10, pontos: cre },
  ];
  let total = Math.round(criterios.reduce((a, c) => a + c.pontos, 0));
  if (travas.length) total = Math.min(total, 59);
  const faixa = FAIXAS.find(([m]) => total >= m)[1];
  return { total, faixa, criterios, travas, obrigatorios: ob.itens, desejaveis: de.itens };
}
if (typeof module !== 'undefined') module.exports = { pontuar };
if (typeof require !== 'undefined' && require.main === module) {
  const fs = require('fs');
  const [v, p] = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
  console.log(JSON.stringify(pontuar(v, p), null, 2));
}
