// node test/radar.test.js
const assert = require('assert');
const R = require('../src/radar.js');
const cfg = require('../config/exemplo.json');
const HOJE = '2026-12-14T12:00:00Z';
let n = 0; const t = (nome, f) => { f(); n++; console.log('ok -', nome); };

t('slug igual ao do banco', () => assert.equal(R.slug('Delta Group', 'Analista de Infraestrutura Jr'), 'delta-group-analista-de-infraestrutura-jr'));
t('chave junta fontes diferentes', () => assert.equal(R.chave('Atlas Redes', 'ANALISTA NOC'), R.chave('atlas redes', 'Analista - NOC')));
t('texto decodifica HTML escapado', () => assert.equal(R.texto('&lt;p&gt;Ol&amp;aacute; &amp;amp; IA&lt;/p&gt;'), 'Olá & IA'));
t('e-mail ignora noreply e gupy', () => {
  assert.equal(R.email('envie para noreply@x.com ou vagas@empresa.com.br.'), 'vagas@empresa.com.br');
  assert.equal(R.email('suporte@gupy.io'), '');
});
t('modalidade', () => {
  assert.equal(R.modalidade('Campinas, SP (Híbrido)', 'Analista'), 'hibrido');
  assert.equal(R.modalidade('', 'Analista', 'Atuação 100% remota'), 'remoto');
});
t('gupy', () => {
  const v = R.gupy({ data: [{ name: 'Analista de Automação com IA Jr', careerPageName: 'ACME', city: 'Campinas', state: 'São Paulo', workplaceType: 'hybrid', jobUrl: 'https://acme.gupy.io/jobs/1', publishedDate: '2026-12-13T10:00:00Z', description: '<p>Python, n8n e LLM. Contato: rh@acme.com.br</p>' }] })[0];
  assert.equal(v.modalidade, 'hibrido'); assert.equal(v.email_contato, 'rh@acme.com.br'); assert.equal(v.id, 'acme-analista-de-automacao-com-ia-jr');
  const r = R.triar(v, cfg, HOJE); assert.equal(r.manter, true); assert.equal(r.caminho, 'ia'); assert.ok(r.nota_triagem >= 70, r.nota_triagem);
});
t('linkedin cards', () => {
  const html = '<li><div class="base-card" data-entity-urn="urn:li:jobPosting:4499458279"><a class="base-card__full-link" href="https://br.linkedin.com/jobs/view/analista-4499458279?x=1"></a><h3 class="base-search-card__title">  ANALISTA MONITORAMENTO JR </h3><h4 class="base-search-card__subtitle"><a>Orbital Tech</a></h4><span class="job-search-card__location">São Paulo, SP (Remoto)</span><time datetime="2026-12-12"></time></div></li><li><div><h3 class="base-search-card__title">Sem id</h3></div></li>';
  const l = R.linkedinCards(html); assert.equal(l.length, 1); assert.equal(l[0].linkedin_id, '4499458279');
  assert.equal(l[0].url, 'https://www.linkedin.com/jobs/view/4499458279/'); assert.equal(l[0].modalidade, 'remoto');
  const r = R.triar(l[0], cfg, HOJE); assert.equal(r.manter, true); assert.equal(r.caminho, 'suporte_noc');
});
t('linkedin detalhe com link externo', () => {
  const d = R.linkedinDetalhe('<div class="show-more-less-html__markup relative">Vaga noturna 12x36 com Zabbix</div><code id="applyUrl" style="display:none"><!--"https://www.linkedin.com/jobs/view/externalApply/1?url=https%3A%2F%2Fexemplo%2Einhire%2Eapp%2Fvagas%2F1"--></code>');
  assert.ok(d.descricao.includes('Zabbix')); assert.equal(d.url_externa, 'https://exemplo.inhire.app/vagas/1');
});
t('greenhouse escapado', () => {
  const v = R.greenhouse({ jobs: [{ title: 'AI Solutions Engineer', location: { name: 'Remote - Brazil' }, absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/1', first_published: '2026-12-10T00:00:00Z', content: '&lt;p&gt;Build LLM agents&lt;/p&gt;' }] }, 'Acme')[0];
  assert.equal(v.descricao, 'Build LLM agents'); assert.equal(v.modalidade, 'remoto'); assert.equal(R.triar(v, cfg, HOJE).caminho, 'ia');
});
t('lever e ashby', () => {
  assert.equal(R.lever([{ text: 'Automation Engineer', categories: { location: 'Brazil' }, workplaceType: 'remote', hostedUrl: 'https://jobs.lever.co/x/1', applyUrl: 'https://jobs.lever.co/x/1/apply', createdAt: 1765584000000, descriptionPlain: 'n8n' }], 'X')[0].url_candidatura, 'https://jobs.lever.co/x/1/apply');
  assert.equal(R.ashby({ jobs: [{ title: 'AI Engineer', isRemote: true, jobUrl: 'https://jobs.ashbyhq.com/y/1' }] }, 'Y')[0].modalidade, 'remoto');
});
t('json-ld', () => {
  const html = '<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"JobPosting","title":"Analista de RPA","hiringOrganization":{"name":"Campineira SA"},"jobLocation":{"address":{"addressLocality":"Campinas","addressRegion":"SP"}},"datePosted":"2026-12-11","description":"UiPath e Python"}]}</script>';
  const v = R.jsonLd(html, 'https://empresa.com/carreiras', 'Emp')[0]; assert.equal(v.empresa, 'Campineira SA');
  const r = R.triar(v, cfg, HOJE); assert.equal(r.manter, true); assert.ok(r.motivos.includes('região-alvo'));
});
t('exclusões', () => {
  const mk = (titulo, empresa = 'A', extra = {}) => R.triar(Object.assign(R.gupy({ data: [{ name: titulo, careerPageName: empresa, workplaceType: 'remote', publishedDate: '2026-12-12', description: 'TI e sistemas' }] })[0], extra), cfg, HOJE);
  assert.equal(mk('Técnico em Automação Industrial').manter, false);
  assert.equal(mk('Agente de Atendimento IA').manter, false);
  assert.equal(mk('AI Engineer Sênior').manter, false);
  assert.equal(mk('Analista de IA', 'Empresa Confidencial').manter, false);
  assert.equal(mk('Analista de Marketing').manter, false);
  assert.equal(mk('Analista de IA', 'A', { publicada_iso: '2026-10-01' }).manter, false);
});
t('suporte diurno presencial fora da região sai; noturno fica', () => {
  const base = { titulo: 'Analista de Suporte N2', empresa: 'B', local: 'Porto Alegre/RS', modalidade: 'presencial', url: 'https://b.com/1', publicada: '2026-12-12', fonte: 'x' };
  const mk = (d) => R.triar(R.gupy({ data: [{ name: base.titulo, careerPageName: 'B', city: 'Porto Alegre', state: 'RS', workplaceType: 'on-site', jobUrl: 'https://b.com/1', publishedDate: '2026-12-12', description: d }] })[0], cfg, HOJE);
  assert.equal(mk('Suporte a sistemas e chamados, horário comercial').manter, false);
  assert.equal(mk('Suporte a sistemas e chamados, turno noturno 12x36').manter, true);
  assert.equal(mk('Suporte a clientes de cosméticos').manter, false);
});
t('novas tira repetidas e as do banco', () => {
  const a = R.gupy({ data: [{ name: 'Analista NOC', careerPageName: 'Atlas Redes', jobUrl: 'https://a/1' }, { name: 'Analista de IA', careerPageName: 'Z', jobUrl: 'https://a/2' }] });
  const b = R.linkedinCards('<li>jobPosting:4499367838 <h3 class="base-search-card__title">ANALISTA NOC</h3><h4 class="base-search-card__subtitle">Atlas Redes</h4></li>');
  assert.equal(R.novas(a.concat(b), ['z-analista-de-ia']).length, 1);
});
t('rodar devolve resumo ordenado', () => {
  const l = R.gupy({ data: [{ name: 'Analista de Suporte', careerPageName: 'C', workplaceType: 'remote', jobUrl: 'https://c/1', publishedDate: '2026-12-13', description: 'chamados de TI' }, { name: 'Desenvolvedor Júnior de Agentes de IA', careerPageName: 'D', workplaceType: 'remote', jobUrl: 'https://d/1', publishedDate: '2026-12-13', description: 'LLM, RAG e Python' }] });
  const r = R.rodar(l, cfg, [], HOJE); assert.equal(r.mantidas.length, 2); assert.ok(r.resumo.split('\n')[0].includes('Agentes'));
});
t('IA presencial fora da região passa (perfil aceita mudança)', () => {
  const v = R.gupy({ data: [{ name: 'Analista de Inteligência Artificial', careerPageName: 'Norte Agro', city: 'Cuiabá', state: 'MT', workplaceType: 'on-site', jobUrl: 'https://s/1', publishedDate: '2026-12-12', description: 'IA aplicada' }] })[0];
  assert.equal(R.triar(v, cfg, HOJE).manter, true);
});
t('empresa-alvo ganha bônus e passa no suporte diurno', () => {
  const v = R.gupy({ data: [{ name: 'Analista de Suporte N2', careerPageName: 'Empresa Alvo', city: 'Curitiba', state: 'PR', workplaceType: 'on-site', jobUrl: 'https://s/2', publishedDate: '2026-12-12', description: 'chamados de TI' }] })[0];
  const r = R.triar(v, cfg, HOJE); assert.equal(r.manter, true); assert.ok(r.motivos.includes('empresa-alvo'));
});
console.log(n + ' testes passaram');
