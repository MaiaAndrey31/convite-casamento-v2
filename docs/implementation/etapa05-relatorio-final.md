# ETAPA 05 — Relatório Final (Extração de Metadados com Proteção SSRF)

> Conclusão: 2026-12-18. Documento de fechamento para aprovação do dono.
> Nenhum commit, push ou deploy foi executado. Firebase/Vercel originais intocados.
> Sem UI, sem endpoint público de extração, sem Puppeteer/Playwright,
> sem scraping pago, sem bypass de CAPTCHA.

## Bloco 05.4 — Integração com o domínio (concluído)

| # | Critério | Evidência |
|---|---|---|
| 1 | Importação administrativa segue a ordem auth → validação → limites → cache → extração segura → prévia tipada | `src/lib/gifts/metadata/import-service.ts` (ordem fixa no `importUrl`); testes do serviço comprovam cada fronteira |
| 2 | Nunca cria presentes, reservas, compras nem altera disponibilidade | Contrato `ImportPreview` não possui campos de persistência; teste de integração com emulador comprova banco intacto (contagem de docs + `version` idêntica) |
| 3 | Reusa schemas da ETAPA 04 (`httpUrl`); sem validação paralela | `src/app/actions/import-gift-metadata.action.ts` importa `httpUrl` de `src/lib/gifts/schemas.ts` |
| 4 | Server Action no padrão real do projeto (`requireAdminSession` + Zod + `ApiResponse`) | Igual às demais actions em `src/app/actions/` |
| 5 | Sem endpoint público de extração | Único ponto de entrada é a Server Action autenticada |
| 6 | Prévia com todos os campos tipados (título, descrição, imagens, preço em centavos BRL, moeda, loja, domínio, URLs original/final/canônica, marca, modelo, SKU, GTIN, variantes, fieldSources, data, avisos, status) | `import-contract.ts` (`ImportPreview` + `ProductMetadata`) |
| 7 | Estados completos e distintos: complete, partial, store_blocked, unavailable, blocked_by_security, timeout, usage_limited, revisão manual | `ImportPreviewStatus`; mapa de erros → status em `import-service.ts` |
| 8 | Diferença completa × parcial × bloqueada × indisponível visível ao admin | Status + `warnings` + `requiresManualReview` na prévia |
| 9 | Cliente não vê stack, HTML nem IPs | Auditoria: mensagens genéricas na action; `dns-resolver.ts` expõe só contagens; `GiftMetadataError` sem detalhes internos |
| 10 | Cache LRU limitado com TTL por resultado (complete 24h; parcial 1h; store_blocked 2h; indisponível 10min; falha temporária nunca; rejeição de segurança nunca) | `cache/metadata-cache.ts` (`TTL_BY_STATUS` justificado no doc §8) |
| 11 | Autorização válida mesmo em cache hit | `authorize` roda antes do cache; teste dedicado ("cache hit NÃO pula a autorização") |
| 12 | Single-flight comprovado: 10 chamadas simultâneas = 1 requisição | Teste com transporte contador (`calls.length === 1`); promise removida em sucesso e em falha |
| 13 | Sem Redis/filas; limitação serverless documentada | Cache em processo; `gift-metadata-extraction.md` §8 |
| 14 | Rate limiting por identidade admin/convidado/domínio + concorrência global; IP não é identidade | `rate-limit.ts` (admin 30/h, guest 10/h, domínio 10/h) + concorrência ≤4 da camada 05.2 |
| 15 | Mecanismo persistente para Vercel PROPPOSTO (não implementado) | `gift-metadata-extraction.md` §12: `events/{eventId}/usageCounters` com incremento transacional |
| 16 | Merge explícito por campo (importado × personalizado × ausente); nova extração nunca sobrescreve manual (título, descrição, imagem, preço, categoria, quantidade, ordem, publicação, reservas, compras, auditoria) | `merge-policy.ts` (`MERGEABLE_FIELDS`, campo de origem `admin` protegido); teste de integração comprova preservação |
| 17 | Product Matcher determinístico sem IA/percentuais; hierarquia forte (GTIN com dígito verificador, SKU mesma loja, marca+modelo, variante) × complementar; preço nunca identificador; SKU entre lojas não conclusivo; divergência crítica comprovada derruba equivalência; ausência ≠ incompatibilidade; estados `GiftProductMatchStatus` da ETAPA 04 | `product-matcher.ts` + 23 cenários de teste (reprodutível) |

## Bloco 05.5 — Testes, segurança e documentação (concluído)

| # | Critério | Evidência |
|---|---|---|
| 18 | Testes de integração com emulador real cobrindo os cenários do briefing (importação completa, não autorizado, loja bloqueante, limites, merge preserva manual, metadados inválidos) | `src/lib/gifts/metadata/metadata-extraction.integration.test.ts` — 6/6 verdes; suíte total de integração 51/51 |
| 19 | Testes de cache comprovando contagem de requisições no transporte (hit/miss/expiração/single-flight/autorização) | `cache/metadata-cache.test.ts` + `import-service.test.ts` (transporte injetado, zero rede) |
| 20 | Testes do matcher com evidências por cenário | `product-matcher.test.ts` (GTIN válido/inválido, SKU mesma loja × lojas diferentes, voltagem/capacidade/peças/cor, títulos relacionados, reprodutibilidade) |
| 21 | Auditoria de segurança: sem stack/HTML/IP nas respostas; sem logs no módulo; sem segredos nos arquivos; erros com detalhes só contagens | Verificações desta sessão (leitura da action, `dns-resolver.ts`, varredura de padrões) |
| 22 | Baseline preservada: nenhum teste novo ignorado, nenhum warning novo | 524 passed + 12 skipped (mesmos 12 placeholders de check-in da ETAPA 04); lint 0 erros / 61 avisos (baseline) |
| 23 | Regressão completa verde | 524 unit + 12 skip, 51 integração, typecheck limpo, lint 0 erros, `next build` OK |
| 24 | Documentação consolidada | `docs/architecture/gift-metadata-extraction.md` (estrutura, cache, autorização, merge, matcher, limitações), `docs/architecture/gift-registry.md` §17 (contratos consumidos), roadmap atualizado |
| 25 | Testes da camada HTTP 05.2 reconfirmados antes de expor contrato externo | 86/86 verdes na rodada de verificação do 05.4; nenhuma mudança posterior na camada de segurança |
| 26 | Aprovação do dono antes da ETAPA 06 | Este relatório; ETAPA 06 permanece bloqueada |

## Números finais

| Suíte | Resultado |
|---|---|
| Unitários (`npm test`) | **524 passed / 12 skipped** (baseline ETAPA 04: 456+12; +68 do 05.4, +0 perdido) |
| Integração (`npm run test:integration`) | **51 passed** (45 da ETAPA 04 + 6 novos) |
| Typecheck | limpo |
| Lint | 0 erros / 61 avisos (todos pré-existentes) |
| Build | OK |

## Limitações conhecidas (aceites, documentadas)

1. Cache e limites são por processo (serverless: instâncias independentes) — proteção distribuída proposta em Firestore, não implementada.
2. Extração genérica (N1–N4) cobre páginas com Schema.org/OG/Twitter/microdata; lojas sem estrutura entregam `partial`/`unavailable` e o cadastro manual segue disponível.
3. Nenhum adaptador específico de loja implementado (só entra com evidência — registry pronto).

## Pendências que seguem para a ETAPA 06

- UI de importação/administrativa consumindo `importGiftMetadataAction` + `buildMergeProposal`/`applyMerge`.
- Persistência efetiva de metadados no documento do presente (campos já previstos: `canonicalUrl`, `metadataSource`, `metadataFetchedAt`, `reportedCanonicalUrl`, `productMatchStatus`).