# Arquitetura — Extração de Metadados de Produtos (ETAPA 05)

> Documento consolidado no bloco 05.5 (2026-12-18). Versão inicial no bloco 05.1.
> Nenhum dado pessoal ou credencial real é registrado aqui.

## 1. Escopo

Serviço de extração de metadados de produtos a partir de URLs de lojas
virtuais, usado exclusivamente pelo admin (ETAPA 06) para **prévia de
importação** de um presente. A extração NUNCA cria presente, reserva,
compra nem altera disponibilidade — apenas produz um resultado tipado
(`ProductMetadataResult`) para o administrador revisar.

## 2. Runtime e dependências

- **Node.js apenas** (server actions/route handlers, runtime padrão do
  Next). **Edge Runtime explicitamente evitado**: as proteções de rede
  (DNS pinning via `lookup` customizado do módulo `https`) exigem o
  runtime Node, disponível na Vercel.
- Dependências adicionadas nesta etapa (justificadas):
  - `htmlparser2` — parser HTML maduro e leve, sem DOM de navegador,
    base do cheerio; tipos embutidos.
  - `ipaddr.js` — classificação precisa de endereços IPv4/IPv6
    (loopback, privado, link-local, ULA, multicast, reservado, CGNAT,
    IPv4-mapeado); sem dependências; tipos embutidos.
- Native, sem dependência: `URL` (normalização), `dns.promises.lookup`
  (resolução com `all: true`), módulo `https`/`http` com `lookup`
  customizado (conexão pinada), `zlib` (descompressão com limite).
- **Sem** Puppeteer/Playwright, sem navegador headless, sem serviços
  de scraping pagos, sem API comercial obrigatória.

## 3. Estrutura de módulos

```text
src/lib/gifts/metadata/
    types.ts                  ← contrato do resultado (tipos puros)
    errors.ts                 ← códigos de erro estáveis
    import-contract.ts         ← ImportPreview (prévia administrativa)
    import-service.ts          ← autorização→limites→cache→camada 05.2→prévia
    merge-policy.ts            ← merge explícito por campo (preserva manual)
    product-matcher.ts         ← comparação produto cadastrado × declarado
    url-normalizer.ts          ← URLs: original/final/canônica/comparação
    price-normalizer.ts        ← BRL → centavos inteiros; ambíguo = ausente
    sanitize.ts                ← sanitização de texto extraído (nunca HTML bruto)
    rate-limit.ts              ← limites por identidade/domínio (janela fixa)
    parser.ts                  ← htmlparser2 → modelo pequeno (meta, scripts, canonical, title)
    extractors/
        json-ld.ts             ← Nível 1: Schema.org Product/@graph/variants
        open-graph.ts          ← Nível 2
        twitter-card.ts        ← Nível 3
        microdata.ts           ← Nível 4 (itemprop)
        html-fallback.ts        ← Nível 4 (title + meta description + canonical)
    extractor.ts               ← orquestra o pipeline por prioridade de campo
    normalizer.ts              ← merge determinístico + conflitos → warnings
    security/
        url-validator.ts       ← protocolo/credenciais/portas
        ip-classifier.ts       ← ipaddr.js → lista de endereços proibidos
        dns-resolver.ts        ← resolve all → valida → retorna só IPs seguros
        safe-http-client.ts    ← transporte pinado, limites, redirects
        transport.ts           ← lookup pinado + headers mínimos
    adapters/
        registry.ts             ← extensível; adaptadores só com evidência
    cache/
        metadata-cache.ts      ← LRU + TTL por resultado + single-flight
```

Server Action: `src/app/actions/import-gift-metadata.action.ts`
(`requireAdminSession` + Zod `httpUrl` + `ApiResponse` — padrão do projeto).

Separação estrita: segurança de rede ∥ transporte ∥ parsing ∥ extração ∥
normalização ∥ validação ∥ comparação ∥ persistência ∥ autorização.
Nenhum módulo depende de React.

## 4. Proteção SSRF (requisito crítico)

Pipeline por salto (incluindo cada redirecionamento):

1. `url-validator`: só http/https; sem credenciais embutidas (`user:pass@`);
   porta só 80/443 (ou ausente).
2. `dns-resolver`: `dns.promises.lookup(hostname, { all: true })` → TODOS
   os endereços passam pelo `ip-classifier`. Se QUALQUER endereço for
   proibido (loopback, privado, link-local/169.254.169.254, ULA fc00::/7,
   multicast, reservado, CGNAT 100.64/10, IPv4-mapeado em rede proibida,
   endereço não especificado), o hostname inteiro é bloqueado.
3. **Conexão pinada**: o transporte usa `https.request` com `lookup`
   customizado que devolve EXCLUSIVAMENTE os IPs já validados — a conexão
   não pode resolver de novo (DNS rebinding impossível mesmo com TTL=0).
   `servername`/`Host` permanecem o hostname original; validação de
   certificado TLS NUNCA desabilitada.
4. Redirecionamentos: máx. 5; cada `Location` re-passa por 1–3 (URL
   relativa resolvida contra a URL atual).
5. Limites: deadline total 10 s (AbortController), HTML descomprimido
   máx. 3 MiB medido EM STREAM (não confia em `Content-Length`),
   descompressão com limite próprio, `Content-Type` só texto/HTML,
   concurrency global (semáforo) e dedupe por hostname.
6. Privacidade: nenhum cookie/token/segredo encaminhado; headers mínimos
   (UA identificável, `Accept`); logs sem query strings sensíveis.

## 5. Pipeline de extração (prioridade por campo)

Nível 1 JSON-LD (Product/ProductGroup/Offer/AggregateOffer, `@graph`,
múltiplos blocos, variantes, referência por `@id`; produto principal ≠
recomendações) → Nível 2 Open Graph → Nível 3 Twitter Card → Nível 4
microdata/`<title>`/meta description/canonical. Cada campo registra a
origem (`fieldSources`). Conflito não resolvível com segurança → warning
`manual_review_required`, sem sobrescrever silenciosamente.

## 6. Normalização

- **Preços**: apenas inteiros em centavos, moeda do domínio (`BRL`);
  `R$ 1.299,90` → `129990`. Ambíguo (parcelas, faixas, "a partir de") →
  campo AUSENTE + warning. Sem conversão cambial.
- **URLs**: `originalUrl` (informada), `finalUrl` (após redirects),
  `canonicalUrl` (declarada na página — NUNCA re-requestada sem passar
  pela camada de segurança), `compareKey` (parâmetros de rastreamento
  removidos SOMENTE quando não alteram identidade: cor, tamanho, voltagem,
  variante, modelo, SKU preservados).
- **Imagens**: só referências (nada baixado); URLs relativas resolvidas
  contra a origem; sem protocolos inseguros; duplicadas removidas.
- **Sanitização**: todo texto é tratado como não confiável — HTML
  removido, entidades decodificadas com segurança, espaços normalizados,
  limites de comprimento. Jamais `dangerouslySetInnerHTML`.

## 7. Resultado tipado (contrato)

```typescript
type MetadataExtractionStatus =
  | 'complete' | 'partial' | 'unavailable'
  | 'blocked_by_security' | 'timeout' | 'store_blocked'
  | 'incompatible_response' | 'parse_failed';

type ProductMetadataResult = {
  status: MetadataExtractionStatus;
  metadata: Partial<ProductMetadata>;   // campos encontrados
  fieldSources: Partial<Record<keyof ProductMetadata, MetadataSource>>;
  warnings: MetadataWarning[];          // conflitos/ambiguidades/revisão
  extractedAt: string;                   // ISO
  timings?: MetadataTimings;             // métricas internas (não vazam stack/IP)
};
```

## 8. Cache e controle (implementado no 05.4)

Cache em memória (processo), chave = `buildCompareKey` (rastreio removido,
identidade de variante preservada), LRU com `maxEntries = 200`.

**TTL por resultado** (justificativa):

| Status | TTL | Por quê |
| --- | --- | --- |
| `complete` | 24 h | página estável; conforme §5 do briefing |
| `partial` | 1 h | página pode ganhar estrutura; retry rápido |
| `store_blocked` | 2 h | evita martelada em bot-wall, mas permite re-teste no dia |
| `unavailable` / `parse_failed` | 10 min | a página pode estar em transição |
| `timeout` / `incompatible_response` / `usage_limited` | **não armazena** | falha temporária nunca bloqueia novas tentativas por 24 h |
| `blocked_by_security` | **nunca** | rejeição de segurança não é "resultado de produto" |

- `extractedAt` é o horário ORIGINAL da extração (sobrevive a cache hit).
- **Single-flight**: 10 chamadas simultâneas para a mesma chave ⇒ 1
  requisição externa; a promise é removida em sucesso E em falha
  (comprovado por teste: `calls.length === 1` com transporte injetado).
- **Autorização vale até em cache hit** (`authorize` roda antes do
  cache; comprovado por teste).
- Cache nunca é fonte de verdade de disponibilidade nem de pagamento.
- `invalidate(url)` para re-extração manual controlada (respeita os
  mesmos limites de utilização).

**Limitações serverless (documentadas)**: memória não é compartilhada
entre instâncias da Vercel — cada instância tem cache/limites próprios.
Suficiente para o porte do projeto; para proteção distribuída, ver §12.

## 9. Autorização (implementado no 05.4)

`importGiftMetadataAction` (Server Action):

1. `requireAdminSession()` — lança/rejeita ANTES de cache, limites e rede;
2. validação Zod (`httpUrl` da ETAPA 04);
3. limites de utilização (identidade + domínio);
4. cache → extração pela camada segura 05.2 (nunca `fetch` direto).

Respostas sem stack, HTML bruto ou detalhes de rede (`ImportRejectedError`
com mensagem genérica). O fluxo futuro de comparação do convidado passará
por operação de domínio autorizada (nunca extrator genérico).

## 10. Testes (executados nos blocos 05.3–05.5)

- Fixtures HTML fictícias determinísticas (`fixtures.ts`): JSON-LD válido/
  inválido/@graph/ProductGroup/recomendações/faixa, OG, Twitter, microdata,
  conflitos de preço, malicioso, CAPTCHA, mínimo, formatos BR de preço.
- Segurança com DNS/transporte INJETÁVEIS (zero requisições reais):
  protocolo proibido, credenciais, loopback/privado/IPv6/mapeado/link-local/
  metadata cloud, DNS misto, redirect público→privado (transporte nunca
  tocado), redirects em excesso, porta, timeout, tamanho, descompressão
  gzip, content-type, concorrência, headers sem segredos.
- Importação (05.4/05.5): autorização antes de rede (inclusive cache hit),
  limites, cache hit/miss/expiração, single-flight (10⇒1 comprovado),
  variantes isoladas, estados controlados, emulador real para
  "banco intacto após importação" e "manual preservado".
- Comparação: GTIN (válido/inválido/divergente), SKU mesma loja × lojas
  diferentes, voltagem/capacidade/peças/cor, título semelhante com
  variante incompatível, reprodutibilidade.

## 11. Decisões arquiteturais

1. **DNS pinning via `lookup` do módulo `https`** em vez de `fetch`
   (o fetch do undici não permite pinning confiável do socket).
2. **Hostname bloqueado se qualquer IP resolvido for proibido** (fail
   closed) — evita A-record misto como vetor de rebinding.
3. **htmlparser2 + ipaddr.js** em vez de parsing manual por regex
   (fragilidade) ou cheerio (peso desnecessário).
4. **Adaptadores só com evidência** — registry pronto, nenhum adaptador
   específico implementado nesta etapa.
5. **Extração não toca persistência**: contrato de importação
   (`ImportPreview`) consumido pela ETAPA 06.
6. **Merge explícito por campo** (`merge-policy.ts`): valores atuais ×
   novos; campo com origem `admin` exige seleção explícita; campos
   internos (categoria, quantidade, ordem, publicação, version) nunca
   entram no contrato.
7. **Matcher determinístico sem percentuais**: classificação por regras
   sobre evidências estruturadas (GTIN com dígito verificador, SKU
   contextualizado por loja, atributos críticos); divergência comprovada
   → `mismatch`; ausência ≠ incompatibilidade.

## 12. Rate limiting e requisito de publicação

Limites EM MEMÓRIA por processo (janela fixa de 1 h): admin 30/h,
convidado 10/h, domínio externo 10/h, concorrência global 4 (camada
05.2). IP não é identidade. **Limitação**: em Vercel as instâncias não
compartilham contadores — NÃO é proteção distribuída.

**Requisito de publicação (NÃO implementado, exige autorização)**: se a
proteção distribuída for necessária, persistir a janela em Firestore
(`events/{eventId}/usageCounters`, incremento transacional) usando a
infraestrutura existente — sem serviço novo nem custo adicional.

## 13. Contratos disponíveis para a ETAPA 06

- `importGiftMetadataAction` (Server Action) → `ApiResponse<ImportPreview>`.
- `ImportPreview` — status + metadata + fieldSources + warnings +
  extractedAt + fromCache + requiresManualReview.
- `buildMergeProposal` / `applyMerge` — tabela atual × novo para a UI,
  seleção explícita por campo.
- `matchProducts` → `ProductMatchResult` (status do domínio
  `GiftProductMatchStatus`, evidências matched/conflicting/missing).
- `createImportService` (injeção de deps para testes/fluxos futuros).

**Limitações de compatibilidade**: extração genérica (N1–N4) funciona
para páginas com Schema.org/OG/Twitter/microdata; lojas sem estrutura
entregam `partial`/`unavailable` e o cadastro manual segue disponível
(`giftCreateSchema` não depende da extração). Nenhuma loja específica
foi declarada compatível sem evidência.
