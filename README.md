# chart.fm · chart generator

Aplicação estática para montar charts com os álbuns mais ouvidos de um perfil no Last.fm.

## Usar

Versão hospedada oficialmente em [https://chart-fm.pages.dev/](https://chart-fm.pages.dev/) via Cloudflare Pages. Para desenvolvimento local, abra `index.html` ou sirva a pasta em um servidor estático. Não há compilação nem dependências de produção para instalar.

Após atualizar uma instalação existente, recarregue a página. As referências aos scripts e ao CSS incluem uma versão para evitar a combinação de arquivos antigos com a nova interface.

Preencha o usuário, escolha o período e o formato e clique em **gerar chart**. As preferências ficam neste navegador; a aplicação não consulta o Last.fm automaticamente ao abrir.

Na prévia, **ampliar** mantém as capas em um tamanho legível e permite rolagem horizontal. Cada álbum abre seus detalhes. No celular, gerar um chart leva à prévia e a barra de exportação permanece acessível.

## Exportação

O PNG é desenhado diretamente no canvas, sem carregar bibliotecas externas. Usa a identidade e o período do resultado carregado. A exportação possui cancelamento, fila de até seis capas simultâneas e um limite global de espera. Capas sem permissão de CORS ou indisponíveis recebem uma ilustração local; a interface informa a quantidade substituída.

A exportação sempre usa a qualidade padrão: até dois milhões de pixels e 2400 pixels por lado. As dimensões exatas dependem do formato; a largura e a altura são exibidas antes do download.

O botão de compartilhar permanece disponível na barra de exportação assim que o chart está carregado. Ele gera o PNG diretamente para o compartilhamento nativo, sem exigir um download anterior. Navegadores sem compartilhamento de arquivos PNG mostram uma orientação para usar o download.

Um botão discreto no rodapé compartilha o próprio site. Ele usa o compartilhamento nativo quando disponível e copia o endereço como alternativa nos demais navegadores.

## Estrutura

- `index.html` e `style.css`: interface responsiva em rosa, lilás e ciano.
- `chart-core.js`: validação, preferências, identidade e limites da imagem.
- `lastfm.js`: consultas com cancelamento, tempo limite de 15 segundos, paginação e cache de cinco minutos, limitado a 12 consultas.
- `chart-export.js`: geração de PNG, carregamento de capas e placeholders.
- `script.js`: estados e interações da interface.
- `assets/` e `favicon.ico`: identidade visual própria do projeto.
- `tests/`: verificações automatizadas, sem dependências externas.

## Testes

Com Node.js 20 ou superior:

```powershell
node --test tests/core.test.cjs tests/api.test.cjs tests/export.test.cjs tests/app.test.cjs tests/markup.test.cjs
```

Os testes cobrem a lógica com respostas simuladas, a integração dos controles e os limites dos 400 formatos possíveis em ambas as qualidades.

Verificado em 19 de novembro de 2026:

- 30 testes automatizados passaram.
- A página, `script.js`, `lastfm.js` e `chart-export.js` responderam com HTTP 200 em um servidor estático local.
- A consulta real ao Last.fm não foi realizada nesta verificação.

## Conferência manual

1. Gerar um chart com um usuário válido e confirmar que a grade substitui a tela vazia.
2. Trocar de período durante uma busca e conferir que aparece o período mais recente.
3. Alterar de 5 × 5 para 6 × 6 e confirmar a busca de 36 álbuns, se disponíveis.
4. Testar usuário inexistente, resultado sem álbuns e conexão indisponível.
5. Abrir detalhes por toque e teclado; fechar com o botão ou Escape.
6. Em 320, 390, 760 e 1280 pixels, conferir campos, grade ajustada e rolagem ampliada.
7. Exportar 1 × 20, 20 × 1 e 20 × 20; cancelar uma exportação e iniciar outra.
8. Conferir as capas no PNG, o link manual de salvar e o compartilhamento, quando disponível.

Os dados dependem da disponibilidade do Last.fm. A chave pública da API usada pelo projeto está configurada em `script.js`.

## Registro de redesign — 27/11/2026

As Etapas 2 e 3 foram implementadas e aceitas tecnicamente no escopo verificado, com homologação visual pendente. A OS-001 registrou 32 testes aprovados e contratos JavaScript preservados. A revisão estática da OS-004 registrou outros 32 testes aprovados e identificou três problemas de contraste; a OS-005 corrigiu esses problemas, registrou 32 testes aprovados e `git diff --check` aprovado. A OS-006 verificou independentemente as correções de contraste e as aprovou com ressalvas.

A validação visual local foi impedida pelas restrições do ambiente (OS-002); a verificação do site publicado não comprova equivalência com o código local. Permanecem pendentes: homologação visual desktop/mobile, navegação real por teclado, integridade do PNG baixado, contraste da borda do botão secundário no hover quando necessária à identificação do controle, problema preexistente de compartilhamento nativo, consistência entre cores da interface e do PNG e registro integral dos hashes dos arquivos auditados.

Este registro complementa os resultados históricos de 19/11/2026 acima; não substitui nem reinterpreta aquelas verificações.

## Registro de redesign — 27/11/2026 (Etapa 4)

A Etapa 4 foi implementada e aceita tecnicamente no escopo verificado, aguardando versionamento e homologação. O redesign mobile organiza a interface em configurações e prévia, oferece controles para toque e adapta a barra de exportação às safe areas. O módulo `chart-zoom.js` implementa zoom visual de 100% a 300%, pinça, controles acessíveis e navegação pelo chart ampliado, sem alterar os parâmetros de exportação. O zoom é preservado durante consultas; uma geração bem-sucedida o reinicia. Falhas preservam o último chart válido e impedem exportação desatualizada.

Qualificações: OS-008 (32 testes); OS-009 (ressalvas: faltava zoom dedicado); OS-009A (correção de rolagem/foco, 33 testes); OS-010 (zoom independente, 43 testes); OS-011 (reprovada, incompatibilidade geométrica e três bugs); OS-011A (três bugs corrigidos, 47 testes); OS-011B (correções aceitas no escopo verificado, BUG-004 identificado); OS-011C (supressão de clique corrigida, 51 testes); OS-011D (BUG-004 aprovado independentemente, 51 testes e nenhuma regressão relacionada identificada).

Permanecem pendentes a validação visual mobile e aprovação do Product Owner; pinça e pan em dispositivos reais; geometria e limites de rolagem renderizados; seleção após gestos; preservação de rolagem, foco e escala no diálogo; teclado e Escape em navegador; safe areas e transbordamentos; e integridade do PNG baixado. Continuam também as pendências anteriores de contraste da borda do botão secundário no hover, compartilhamento nativo, consistência de cores entre interface e PNG e registro integral dos hashes auditados. Nenhuma dessas verificações é declarada concluída por este registro.

Este registro complementa o histórico anterior, sem substituir os resultados de 19/11/2026 ou das Etapas 2 e 3.

## Registro de redesign — 27/11/2026 (Etapa 5)

A OS-013 simplificou a apresentação das configurações: manteve as opções essenciais visíveis, descartou um grupo expansível sem opções complementares independentes, renomeou o rótulo para tamanho do chart e reduziu espaçamentos com atenção ao mobile, preservando áreas de toque. O mecanismo de persistência e a chave `chartgen.preferences.v2` foram mantidos; nenhum módulo JavaScript de produção foi alterado. Foram adicionados dois testes de preferências.

A OS-013 registrou 53 testes aprovados e `git diff --check` aprovado. Na OS-014, a revisão independente confirmou controles, opções, presets 3×3, 5×5 e 10×10, padrão 5×5, contratos HTML/JavaScript e cobertura de preferências válidas, ausentes, inválidas, armazenamento indisponível e descarte de estados temporários. Os módulos de lógica, zoom, exportação e Last.fm permaneceram inalterados. A qualificação foi aprovada com ressalva de homologação visual, com 53 testes aprovados.

A Etapa 5 está implementada e aceita tecnicamente no escopo verificado, aguardando versionamento. A homologação visual das Etapas 2 a 5 permanece pendente. Este registro não declara homologação concluída e não substitui os registros históricos anteriores.

## Registro de decisão de produto — 27/11/2026 (OS-022)

O sistema de temas da composição exportada foi cancelado por decisão do Product Owner. O chart mantém uma identidade estética única, priorizando simplicidade, facilidade de uso e desempenho. A decisão não se aplica ao eventual tema escuro da interface geral, previsto na Etapa 8.

Histórico: OS-016 documentou diagnóstico e proposta arquitetural; OS-017 a OS-020 implementaram experimentalmente o sistema; OS-021 identificou dois defeitos; OS-021A implementou correções e registrou 72 testes aprovados; OS-021B foi cancelada por decisão de produto; OS-021C removeu as alterações experimentais e retornou ao Checkpoint 03, com nove arquivos restaurados, histórico Git preservado e 53 testes aprovados sem falhas. O cancelamento é uma decisão de produto, não uma reprovação definitiva da arquitetura. Nenhuma implementação experimental da Etapa 6 está incorporada aos commits.

Roadmap: Etapas 1 a 5 concluídas e aceitas tecnicamente; Etapa 6 cancelada; Etapa 7 (desempenho e cache) é a próxima; Etapa 8 (polimento visual) e Etapa 9 (validação final) permanecem planejadas. A homologação visual das etapas anteriores continua pendente.
## Atualização do roadmap — 27/11/2026 (OS-022A)

Por decisão do Product Owner, o tema escuro da interface foi cancelado. A Etapa 8 passa a se chamar exclusivamente **Polimento visual** e permanece independente. O sistema de temas do chart continua cancelado; a decisão anterior e seu histórico permanecem registrados acima. Assim, o roadmap mantém a numeração original: Etapa 6 cancelada; Etapa 7, desempenho e cache, próxima; Etapa 8, polimento visual; Etapa 9, validação final. A homologação visual das etapas anteriores continua pendente.
## Registro da Etapa 7 — desempenho e cache (OS-023 a OS-025)

A OS-023 documentou o cache LRU em memória (TTL de cinco minutos, até 12 entradas e 400 álbuns por entrada) e a concorrência de seis carregamentos de imagens. O Lead decidiu preservar a arquitetura atual de cache e API. A OS-024 implementou deduplicação de carregamentos por URL em cada exportação, compartilhamento de promessas e liberação da imagem após seu último uso. Posições, dimensões, qualidade e aparência foram preservadas no escopo testado; falhas compartilhadas são tratadas. Foram adicionados quatro testes. A OS-024 registrou 57 testes aprovados.

A OS-025 reproduziu sete cenários sintéticos, confirmou o ciclo de vida dos recursos e não identificou defeito funcional diretamente relacionado. Resultado: aprovado com ressalvas; 57 testes aprovados e `git diff --check` aprovado.

| Caso | Álbuns | URLs únicas | Loader antes | Loader depois | Redução |
|---|---:|---:|---:|---:|---:|
| P01 | 9 | 9 | 9 | 9 | 0% |
| P02 | 25 | 25 | 25 | 25 | 0% |
| P03 | 100 | 100 | 100 | 100 | 0% |
| P04 | 25 | 20 | 25 | 20 | 20% |
| P05 | 100 | 50 | 100 | 50 | 50% |
| P06 | 100 | 10 | 100 | 10 | 90% |
| P07 | 100 | 1 | 100 | 1 | 99% |

Essas contagens representam chamadas ao loader nos cenários sintéticos, não tráfego HTTP ou tempo real de exportação. Permanecem pendentes validação em navegador, medição de ganhos reais de velocidade e memória, frequência de URLs repetidas no uso cotidiano e teste dedicado de isolamento entre exportações simultâneas. A Etapa 7 está implementada e aceita tecnicamente no escopo verificado, aguardando versionamento.
## Registro da Etapa 8 — polimento visual (OS-027 e OS-028)

A OS-027 consolidou os tokens cromáticos, refinou a tipografia secundária e estados interativos e integrou as cores e a família tipográfica do PNG aos tokens CSS, com fallback. A geometria e as dimensões da exportação, sua deduplicação de imagens e a aparência foram preservadas no escopo testado. Foram adicionados dois testes; 59 testes passaram. Não foi feita validação visual em navegador.

A OS-028 confirmou estaticamente consistência cromática, hierarquia tipográfica, foco visível, estados, breakpoints, alvos mobile e `prefers-reduced-motion`; também confirmou os contratos HTML/JavaScript e a preservação de dimensões, enquadramento, concorrência, deduplicação e gerenciamento de recursos. Contrastes medidos: texto principal 9,88:1; secundário 4,91:1; destaque 6,26:1; hover 8,12:1. Nenhum defeito funcional relacionado foi identificado. Resultado aprovado; 59 testes e `git diff --check` aprovados.

A composição já não incluía identificação textual Chart.fm; isso foi preservado e não é regressão. Não há marca-d'água ou identificação textual no PNG documentada como funcionalidade. A Etapa 8 foi aceita tecnicamente e versionada. A homologação funcional, estética e responsiva e as medições reais de desempenho permanecem limitações documentadas; a candidata foi aprovada pelo Product Owner na OS-030.
## Encerramento do redesign — OS-030

A suíte final reportou 59 testes aprovados e nenhuma falha. O Product Owner aprovou expressamente a versão candidata; o desenvolvimento planejado está encerrado e a documentação registra preparação para publicação, sem afirmar publicação em produção.

Os cinco checkpoints funcionais consolidados são: 01, design system e redesign desktop (Etapas 2–3); 02, redesign mobile e zoom (Etapa 4); 03, simplificação das configurações (Etapa 5); 04, otimização da exportação (Etapa 7); 05, polimento visual (Etapa 8). A Etapa 6 (temas do chart) e o tema escuro da interface permanecem cancelados.

A aprovação do Product Owner não equivale à homologação independente de todos os cenários em navegador. Não se declaram executados testes práticos individuais sem evidência. Permanecem pendentes a homologação funcional, estética e responsiva em navegador e dispositivos reais e as medições reais de desempenho e memória. O benchmark da Etapa 7 demonstrou redução de chamadas ao loader em cenários sintéticos (de 0% a 99%, conforme repetição de URLs); não mediu tráfego HTTP nem tempo real de exportação.
## Recap V1 e chart clássico

O Recap V1 foi incorporado ao Chart.fm como uma composição editorial alternativa, coexistindo com o chart clássico. O usuário escolhe entre gerar um chart de álbuns no formato clássico ou um recap visual com os principais artistas e músicas do período, contagens de scrobbles e álbuns destacados. Os fluxos mantêm geração, prévia, download e compartilhamento da composição compatível.

A contagem de scrobbles depende dos dados e metadados da API do Last.fm. Para períodos recentes paginados, o cálculo usa os totais observados na primeira e na última página e pressupõe páginas intermediárias completas; casos com dados incompletos podem produzir estimativa imprecisa. A paginação real do Last.fm não foi validada nesta homologação.

## Encerramento da Recap V1 — OS-036 a OS-038B

- A OS-036 iniciou a implementação da Recap V1; as OS-036 a OS-038B consolidaram implementação, correções de concorrência/cancelamento, preservação do último recap válido, proteção de identidade entre consultas e reutilização dos recursos gráficos entre prévia, download e compartilhamento.
- Foram registrados 80 testes aprovados.
- O Product Owner realizou e aprovou a homologação visual da Recap V1.
- Limitações mantidas: contagem de scrobbles sujeita à cobertura da API, paginação real do Last.fm sem validação e demais cenários práticos que não tenham evidência individual registrada.

A hospedagem foi migrada para Cloudflare Pages; o endereço oficial é [https://chart-fm.pages.dev/](https://chart-fm.pages.dev/). Minutos ouvidos e gênero favorito permanecem no escopo futuro da V2.