// radar.js: coleta normalizada e triagem de vagas de várias fontes.
// Funciona no Node (testes) e no Chrome (colar no javascript_tool e chamar Radar.*).
// Sem rede própria: quem busca é o agente (fetch na aba); aqui só se interpreta e filtra.
// Partes adaptadas de radar-vagas (https://github.com/muinoscaio/radar-vagas),
// Copyright (c) 2026 Caio Muinos, licença MIT (texto em THIRD_PARTY_NOTICES.md).
var Radar = (function () {
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', middot: '·', hellip: '…',
    aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', eacute: 'é', ecirc: 'ê', iacute: 'í', oacute: 'ó', ocirc: 'ô', otilde: 'õ', uacute: 'ú', uuml: 'ü', ccedil: 'ç',
    Aacute: 'Á', Acirc: 'Â', Atilde: 'Ã', Eacute: 'É', Ecirc: 'Ê', Iacute: 'Í', Oacute: 'Ó', Ocirc: 'Ô', Otilde: 'Õ', Uacute: 'Ú', Ccedil: 'Ç' };

  function decode(s) {
    if (!s) return '';
    return String(s).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, function (f, e) {
      if (e[0] === '#') { var c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return isFinite(c) ? String.fromCodePoint(c) : f; }
      return ENT[e] != null ? ENT[e] : f;
    });
  }

  function texto(html) {
    if (!html) return '';
    var w = String(html);
    for (var i = 0; i < 2 && /&(?:amp;)?(?:#0*60|#x0*3c|lt);\/?[a-z]/i.test(w); i++) w = decode(w);
    w = w.replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(br|hr)\s*\/?>/gi, '\n').replace(/<li\b[^>]*>/gi, '\n• ')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|ul|ol)>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, ' ');
    w = decode(decode(w)).replace(/\r\n?/g, '\n').replace(/[ \t ​-‍﻿]+/g, ' ');
    var out = [], prev = '';
    w.split('\n').forEach(function (l) { l = l.trim(); if (l && l !== '•' && l !== prev) { out.push(l); prev = l; } });
    return out.join('\n');
  }

  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  // Mesmo id do banco: slug(empresa + "-" + titulo), até 80 caracteres.
  function slug(empresa, titulo) {
    return norm(empresa + '-' + titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
  }
  // Chave para achar a mesma vaga em fontes diferentes (ignora ordem, pontuação e palavras curtas do título).
  function chave(empresa, titulo) {
    var emp = norm(empresa).replace(/\b(ltda|s\.?a\.?|sa|me|eireli|brasil|brazil|group|grupo)\b/g, '').replace(/[^a-z0-9]+/g, '');
    var pal = norm(titulo).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(function (p) { return p.length > 2 || /^(ia|ai|n[123]|ti|jr)$/.test(p); }).sort();
    return emp + '|' + pal.join('-');
  }

  function urlOk(raw, base) {
    try { var u = base ? new URL(String(raw).trim(), base) : new URL(String(raw).trim()); return /^https?:$/.test(u.protocol) ? u.toString() : ''; } catch (e) { return ''; }
  }

  var EMAIL_IGNORAR = /^(example\.(com|org)|sentry\.io|wixpress\.com|w3\.org|schema\.org|linkedin\.com|github\.com|gupy\.io|indeed\.com)$/;
  function email(txt) {
    if (!txt) return '';
    var m = String(txt).match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    for (var i = 0; i < m.length; i++) {
      var e = m[i].toLowerCase().replace(/[.,;:)>\]]+$/, ''), p = e.split('@');
      if (!p[0] || !p[1] || EMAIL_IGNORAR.test(p[1])) continue;
      if (/^(no-?reply|donotreply|privacy|privacidade|dpo|lgpd|abuse|postmaster|security|webmaster|ouvidoria|denuncia)$/.test(p[0])) continue;
      if (/\.(png|jpe?g|gif|svg|webp|css|js)$/.test(p[1])) continue;
      return e;
    }
    return '';
  }

  // remoto | hibrido | presencial | ''
  function modalidade(local, titulo, desc) {
    var head = norm((local || '') + ' ' + (titulo || '')), full = norm((local || '') + ' ' + (titulo || '') + ' ' + String(desc || '').slice(0, 1500));
    if (/\b(hibrid[oa]?|hybrid)\b/.test(head)) return 'hibrido';
    if (/\b(remot[oa]?|remote|home office|anywhere|teletrabalho)\b/.test(head)) return 'remoto';
    if (/\b(presencial|on-?site|onsite)\b/.test(head)) return 'presencial';
    if (/\b(hibrid[oa]?|hybrid)\b/.test(full)) return 'hibrido';
    if (/\b(100% remot[oa]|trabalho remot[oa]|atuacao remot[oa]|fully remote|remote-first|home office)\b/.test(full)) return 'remoto';
    if (/\b(100% presencial|atuacao presencial|trabalho presencial|on-?site)\b/.test(full)) return 'presencial';
    return '';
  }

  function vaga(o) {
    var desc = texto(o.descricao || '').slice(0, 8000);
    return { titulo: String(o.titulo || '').trim(), empresa: String(o.empresa || '').trim(), local_texto: String(o.local || '').trim(),
      modalidade: o.modalidade || modalidade(o.local, o.titulo, desc), url: urlOk(o.url || ''), url_candidatura: urlOk(o.url_candidatura || o.url || ''),
      publicada_iso: o.publicada || '', fonte: o.fonte, descricao: desc, email_contato: email(desc), id: slug(o.empresa, o.titulo), chave: chave(o.empresa, o.titulo) };
  }

  // ---------- Leitores por fonte (entrada = resposta bruta da API ou HTML) ----------
  var MODO_GUPY = { remote: 'remoto', hybrid: 'hibrido', 'on-site': 'presencial' };
  function gupy(json) {
    var d = typeof json === 'string' ? JSON.parse(json) : json;
    return (d.data || []).map(function (j) {
      var loc = [j.city, j.state].filter(Boolean).join('/');
      return vaga({ titulo: j.name, empresa: j.careerPageName, local: loc, modalidade: MODO_GUPY[j.workplaceType] || '', url: j.jobUrl, publicada: j.publishedDate, descricao: j.description, fonte: 'Gupy (busca)' });
    });
  }

  // Cards de /jobs-guest/jobs/api/seeMoreJobPostings/search (HTML; o DOMParser volta vazio ali).
  function linkedinCards(html) {
    var out = [], vistos = {};
    String(html).split(/<li[\s>]/i).slice(1).forEach(function (c) {
      var id = (c.match(/jobPosting:(\d{7,})/) || c.match(/\/jobs\/view\/[^"?]*?(\d{7,})/) || [])[1];
      var t = (c.match(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/i) || [])[1];
      if (!id || !t || vistos[id]) return; vistos[id] = 1;
      var emp = (c.match(/base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/i) || [])[1] || '';
      var loc = (c.match(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/i) || [])[1] || '';
      var dt = (c.match(/<time[^>]+datetime="([^"]+)"/i) || [])[1] || '';
      var titulo = texto(t).replace(/\s+/g, ' ');
      if (titulo.indexOf('***') >= 0) return;
      out.push(vaga({ titulo: titulo, empresa: texto(emp).replace(/\s+/g, ' '), local: texto(loc).replace(/\s+/g, ' '), url: 'https://www.linkedin.com/jobs/view/' + id + '/', publicada: dt, fonte: 'LinkedIn (busca)' }));
      out[out.length - 1].linkedin_id = id;
    });
    return out;
  }

  // Detalhe de /jobs-guest/jobs/api/jobPosting/<id>: descrição e link externo de candidatura, se houver.
  function linkedinDetalhe(html) {
    var desc = '', m = String(html).match(/show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    if (m) desc = texto(m[1]);
    var ap = String(html).match(/id="applyUrl"[^>]*><!--\s*"([^"]+)"\s*-->/i), externo = '';
    if (ap) { try { var dec = decodeURIComponent(decode(ap[1])); externo = urlOk(new URL(dec).searchParams.get('url') || dec); } catch (e) { externo = urlOk(decode(ap[1])); } }
    return { descricao: desc.slice(0, 8000), email_contato: email(desc), url_externa: externo, modalidade: modalidade('', '', desc) };
  }

  function greenhouse(json, empresa) {
    var d = typeof json === 'string' ? JSON.parse(json) : json;
    return (d.jobs || []).map(function (j) { return vaga({ titulo: j.title, empresa: empresa, local: (j.location || {}).name, url: j.absolute_url, publicada: j.first_published || j.updated_at, descricao: j.content, fonte: 'Greenhouse' }); });
  }
  function lever(json, empresa) {
    var d = typeof json === 'string' ? JSON.parse(json) : json;
    return (Array.isArray(d) ? d : []).map(function (j) {
      var c = j.categories || {};
      return vaga({ titulo: j.text, empresa: empresa, local: [c.location || c.allLocations, j.workplaceType].filter(Boolean).join(' · '), url: j.hostedUrl, url_candidatura: j.applyUrl,
        publicada: typeof j.createdAt === 'number' ? new Date(j.createdAt).toISOString() : '', descricao: (j.descriptionPlain || j.description || '') + '\n' + (j.additionalPlain || j.additional || ''), fonte: 'Lever' });
    });
  }
  function ashby(json, empresa) {
    var d = typeof json === 'string' ? JSON.parse(json) : json;
    return (d.jobs || []).map(function (j) {
      return vaga({ titulo: j.title, empresa: empresa, local: j.location || (j.isRemote ? 'Remoto' : ''), modalidade: j.isRemote ? 'remoto' : '', url: j.jobUrl, url_candidatura: j.applyUrl, publicada: j.publishedAt, descricao: j.descriptionPlain || j.descriptionHtml, fonte: 'Ashby' });
    });
  }

  // Página de carreiras: schema.org/JobPosting (JSON-LD). Sem JSON-LD, devolve [] (o agente lê a página).
  function jsonLd(html, urlPagina, empresaPadrao) {
    var achados = [];
    function coletar(n) {
      if (!n) return; if (Array.isArray(n)) { n.forEach(coletar); return; }
      if (typeof n !== 'object') return;
      var t = [].concat(n['@type']).map(function (x) { return String(x).toLowerCase(); });
      if (t.indexOf('jobposting') >= 0) achados.push(n);
      coletar(n['@graph']); coletar(n.itemListElement); coletar(n.item);
    }
    var re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi, m;
    while ((m = re.exec(String(html)))) { try { coletar(JSON.parse(m[1].trim())); } catch (e) {} }
    return achados.map(function (p) {
      var loc = [].concat(p.jobLocation || [])[0] || {}, a = loc.address || {};
      var tele = String(p.jobLocationType || '').toUpperCase() === 'TELECOMMUTE';
      return vaga({ titulo: texto(p.title || p.name || ''), empresa: (p.hiringOrganization || {}).name || empresaPadrao, local: [a.addressLocality, a.addressRegion].filter(Boolean).join('/') || (tele ? 'Remoto' : ''),
        modalidade: tele ? 'remoto' : '', url: urlOk(p.url || urlPagina, urlPagina), publicada: p.datePosted, descricao: p.description, fonte: 'Site da empresa' });
    }).filter(function (v) { return v.titulo; });
  }

  // ---------- Triagem (antes de ler e pontuar com o score.js) ----------
  function bate(h, termo) {
    var t = norm(termo); if (!t) return false;
    var esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp((/^[a-z0-9]/.test(t) ? '(?:^|[^a-z0-9])' : '') + esc + (/[a-z0-9]$/.test(t) ? '(?:$|[^a-z0-9])' : '')).test(h);
  }
  function diasDesde(iso, hoje) {
    if (!iso) return null; var d = new Date(iso); if (isNaN(d)) return null;
    return Math.floor(((hoje ? new Date(hoje) : new Date()) - d) / 86400000);
  }

  // cfg = config/exemplo.json (campo "triagem"). Devolve a vaga com: manter, caminho, nota_triagem (0-100), motivos.
  function triar(v, cfg, hoje) {
    var T = cfg.triagem || cfg, motivos = [];
    var tit = norm(v.titulo), desc = norm(v.descricao), emp = norm(v.empresa), loc = norm(v.local_texto);
    var fora = function (r) { return Object.assign({}, v, { manter: false, caminho: null, nota_triagem: 0, motivos: [r] }); };
    for (var i = 0; i < T.excluir_empresa.length; i++) if (bate(emp, T.excluir_empresa[i])) return fora('empresa excluída: ' + T.excluir_empresa[i]);
    for (i = 0; i < T.excluir_titulo.length; i++) if (bate(tit, T.excluir_titulo[i])) return fora('título excluído: ' + T.excluir_titulo[i]);
    var idade = diasDesde(v.publicada_iso, hoje);
    if (idade != null && idade > T.max_dias) return fora('publicada há ' + idade + ' dias');

    var melhor = null;
    Object.keys(T.caminhos).forEach(function (nome) {
      var c = T.caminhos[nome], noTit = c.titulo.filter(function (k) { return bate(tit, k); });
      var noDesc = (c.descricao || []).filter(function (k) { return bate(desc, k); });
      if (!noTit.length) return;
      var pts = Math.min(60, 30 + 15 * (noTit.length - 1) + 5 * noDesc.length);
      if (!melhor || pts > melhor.pts) melhor = { nome: nome, pts: pts, termos: noTit.concat(noDesc), c: c };
    });
    if (!melhor) return fora('título fora dos caminhos configurados');
    motivos.push(melhor.nome + ': ' + melhor.termos.slice(0, 5).join(', '));
    var pts = melhor.pts;

    var regiao = T.regiao.some(function (r) { return bate(loc, r); });
    var mod = v.modalidade;
    if (mod === 'remoto') { pts += 20; motivos.push('remoto'); }
    else if (regiao) { pts += 20; motivos.push('região-alvo'); }
    else if (mod === 'hibrido') { pts += 12; motivos.push('híbrido fora da região'); }
    else if (mod === 'presencial') { pts += 10; motivos.push('presencial fora da região (aceita mudança)'); }
    else pts += 12;

    var exige = melhor.c.exige_na_descricao || [];
    if (exige.length && desc && !exige.some(function (k) { return bate(desc, k) || bate(tit, k); }))
      return fora(melhor.nome + ': falta ' + exige.join('/') + ' no texto');
    var alvo = (T.empresas_alvo || []).some(function (k) { return bate(emp, k); });
    if (alvo) { pts += 15; motivos.push('empresa-alvo'); }
    var turnoOk = (melhor.c.turno_preferido || []).some(function (k) { return bate(tit + ' ' + desc, k); });
    if (turnoOk) { pts += 10; motivos.push('turno preferido'); }
    if (melhor.c.so_turno_ou_remoto_ou_regiao && !turnoOk && !alvo && mod !== 'remoto' && !regiao && !bate(tit, 'noc') && !bate(tit, 'monitoramento'))
      return fora('suporte diurno fora da região e não remoto');

    T.sinais_bons.forEach(function (k) { if (bate(tit + ' ' + desc, k)) { pts += 3; motivos.push('+' + k); } });
    T.sinais_ruins.forEach(function (k) { if (bate(desc, k)) { pts -= 8; motivos.push('-' + k); } });
    if (idade != null && idade <= 2) pts += 5;
    if (v.email_contato) motivos.push('e-mail de contato: ' + v.email_contato);
    pts = Math.max(0, Math.min(100, pts));
    return Object.assign({}, v, { manter: pts >= T.nota_minima, caminho: melhor.nome, nota_triagem: pts, motivos: motivos });
  }

  // Remove repetidas (mesma chave) e as que já estão no banco (lista de ids e/ou chaves).
  function novas(lista, jaNoBanco) {
    var vistos = {}; (jaNoBanco || []).forEach(function (k) { vistos[k] = 1; });
    return lista.filter(function (v) { if (vistos[v.id] || vistos[v.chave]) return false; vistos[v.id] = vistos[v.chave] = 1; return true; });
  }

  // Atalho para o Chrome: triar + ordenar + resumo curto para pôr no DOM.
  function rodar(lista, cfg, jaNoBanco, hoje) {
    var r = novas(lista, jaNoBanco).map(function (v) { return triar(v, cfg, hoje); });
    var ok = r.filter(function (v) { return v.manter; }).sort(function (a, b) { return b.nota_triagem - a.nota_triagem; });
    return { total: lista.length, mantidas: ok, descartadas: r.length - ok.length,
      resumo: ok.map(function (v) { return v.nota_triagem + ' | ' + v.caminho + ' | ' + v.empresa + ' | ' + v.titulo + ' | ' + v.local_texto + ' | ' + v.url + (v.email_contato ? ' | ' + v.email_contato : ''); }).join('\n') };
  }

  return { texto: texto, norm: norm, slug: slug, chave: chave, email: email, modalidade: modalidade, gupy: gupy, linkedinCards: linkedinCards, linkedinDetalhe: linkedinDetalhe,
    greenhouse: greenhouse, lever: lever, ashby: ashby, jsonLd: jsonLd, triar: triar, novas: novas, rodar: rodar };
})();
if (typeof module !== 'undefined') module.exports = Radar;
