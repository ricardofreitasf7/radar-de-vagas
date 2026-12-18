# Radar de Vagas

Coleta vagas de várias fontes, junta as repetidas e dá a cada uma uma **nota explicável de aderência ao perfil**, de 0 a 100. Nasceu para resolver um problema real: acompanhar dezenas de vagas por dia em LinkedIn, Gupy e páginas de carreira sem perder as boas no meio do ruído.

![testes](https://github.com/ricardofreitasf7/radar-de-vagas/actions/workflows/testes.yml/badge.svg)

## Como funciona

```mermaid
flowchart LR
    A[Fontes<br/>LinkedIn público · Gupy<br/>Greenhouse · Lever · Ashby<br/>páginas com JSON-LD] --> B[Leitores<br/>src/radar.js]
    B --> C[Normalização<br/>texto limpo, modalidade,<br/>e-mail de contato, id]
    C --> D[Deduplicação<br/>mesma vaga em fontes diferentes]
    D --> E[Triagem<br/>caminhos, exclusões, região,<br/>sinais bons e ruins]
    E --> F[Nota de aderência<br/>src/score.js]
    F --> G[Lista ordenada<br/>com os motivos de cada nota]
```

1. **Leitores por fonte.** Cada fonte tem um leitor que recebe a resposta bruta (JSON da API ou HTML) e devolve vagas no mesmo formato.
2. **Normalização.** Limpa HTML escapado, detecta se a vaga é remota, híbrida ou presencial e extrai o e-mail de contato quando existe.
3. **Deduplicação.** Uma chave por empresa e palavras do título encontra a mesma vaga publicada no LinkedIn e na Gupy.
4. **Triagem.** Regras em `config/exemplo.json`: caminhos de carreira, termos de título, exclusões (senioridade, áreas fora do foco), região e empresas-alvo.
5. **Nota de aderência.** `src/score.js` compara os requisitos da vaga com o perfil e explica cada ponto. Travas como "inglês fluente obrigatório" limitam a nota em 59.

Exemplo com a vaga e o perfil fictícios de `exemplos/`:

```
$ node src/score.js exemplos/vaga.json exemplos/perfil.json
79 · Alta compatibilidade
Requisitos obrigatórios  25/30
Família de cargo         12/15
Senioridade              10/10
Requisitos desejáveis     5/10
Local e modelo           10/10
Remuneração              10/10
Benefícios                3/5
Crescimento               4/10
```

## Como rodar

Precisa só de Node 18 ou mais novo, sem dependências.

```bash
npm test                                              # 21 testes
node src/score.js exemplos/vaga.json exemplos/perfil.json
```

O `src/radar.js` também roda no navegador: um agente de IA abre a página ou a API da fonte, cola o script e chama `Radar.rodar(...)` na própria aba. Assim não há raspagem com login nem chave de API.

## Decisões

- **Sem envio automático de candidaturas.** O radar encontra e prioriza vagas. Quem decide e envia é uma pessoa (ou um agente supervisionado), porque os termos de uso das plataformas proíbem automação de envio.
- **Nota explicável em vez de nota opaca.** Cada critério tem peso fixo e motivo escrito, para dar para discordar da nota e ajustar o perfil.
- **Sem rede própria.** O código só interpreta respostas. Quem busca é o agente, o que facilita testar com respostas gravadas.

## Limitações

- Os leitores dependem do HTML público das fontes. Se o LinkedIn mudar o layout, o leitor de cards precisa de ajuste.
- A extração de requisitos da descrição (quais são obrigatórios ou desejáveis) é feita pelo agente com LLM antes do `score.js`. Este repositório cobre a parte determinística.
- A configuração de exemplo usa região e empresas fictícias. Troque pelas suas.

## Créditos

Partes dos leitores e da deduplicação foram adaptadas de [radar-vagas](https://github.com/muinoscaio/radar-vagas), de Caio Muinos (MIT). Detalhes em [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Desenvolvido com apoio de agente de código (Claude Code), com revisão de cada mudança e testes antes de cada commit.

Licença MIT.
