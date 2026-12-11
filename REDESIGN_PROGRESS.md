# Chart.fm — andamento do redesign

Este arquivo registra o trabalho realizado seguindo o plano de redesign vaporwave/dream pop. O objetivo visual aprovado é manter uma ferramenta direta, com capas em destaque e uma mistura de minimalismo, dream pop e referências retrô discretas.

## Estado atual

- Etapa 1: concluída.
- Etapas 2, 3 e 4: implementadas, versionadas e aceitas tecnicamente no escopo verificado.
- Etapa 5: implementada, versionada e aceita tecnicamente no escopo verificado.
- Etapa 6: cancelada por decisão de produto; nenhuma implementação experimental foi incorporada aos commits.
- Etapa 7: próxima etapa — desempenho e cache.
- Etapa 8: implementada, versionada e aceita tecnicamente no escopo verificado.
- Etapa 9: próxima etapa — homologação final.
- O desenvolvimento planejado está encerrado. Permanecem limitações de homologação independente em navegador e dispositivos reais, detalhadas abaixo.

## Etapa 1 — diagnóstico e inventário

O projeto é um site estático, sem compilação nem dependências de produção. Seus arquivos principais são:

- `index.html` e `style.css`: estrutura e apresentação da interface.
- `chart-core.js`: validação, preferências, identidade do usuário/período e limites da imagem.
- `lastfm.js`: chamadas ao Last.fm, cancelamento, timeout, paginação e cache.
- `chart-export.js`: desenho e exportação de PNG com canvas.
- `chart-zoom.js`: ampliação e navegação visual pelo chart na interface.
- `script.js`: estado da aplicação e interações entre os componentes.
- `assets/` e `favicon.ico`: ícones e identidade visual.
- `tests/`: testes automatizados existentes.

O navegador consulta o Last.fm diretamente com uma chave de API mantida no código cliente. A exportação gera o PNG localmente, limita dimensões e substitui capas indisponíveis por placeholders.

### Achados registrados

1. Se o navegador oferece compartilhamento nativo, mas não aceita arquivos, o fluxo de exportação pode compartilhar somente texto e ainda informar que o PNG foi compartilhado. A mensagem e a alternativa de download precisam ser corrigidas. **Pendente.**
2. As cores da interface e do PNG são definidas em lugares diferentes; uma mudança de tema pode deixar a prévia e o arquivo exportado inconsistentes. **Pendente para a etapa de personalização/exportação.**
3. O CSS anterior tinha regras de tema acrescentadas ao final, sobrepondo declarações anteriores. A etapa 2 removeu essa sobreposição e consolidou as regras em um único conjunto.
4. O README contém resultados de testes datados de 19/11/2026; eles são registros históricos e não foram tratados como validação posterior.

## Etapas 2 e 3 — design system e redesign desktop

### Implementado

- Substituída a sequência de estilos base e sobrescritas no `style.css` por uma folha consolidada.
- Criados tokens CSS para paleta, tipografia, escala de espaçamento, raios, bordas, sombras, alturas de controles, ícones, largura de conteúdo, camadas e movimento.
- Aplicada a paleta clara do plano: fundo `#F6F0F5`, superfície `#FFF9FC`, rosa `#E9B8D1`, lavanda `#C4B4DB`, azul `#C4D9EB` e texto `#493C50`, com cores semânticas auxiliares para estados e contraste.
- Definidas pilhas tipográficas com Space Grotesk e Inter como preferências de display, Inter para corpo e IBM Plex Mono para elementos técnicos. As fontes não são baixadas; o navegador usa alternativas locais quando não estão instaladas.
- Padronizados os estados de foco, seleção, erro, botões, campos, cartões, prévia, exportação e diálogo.
- Mantidos os nomes de classes e seletores utilizados pela lógica JavaScript. O redesign desktop foi implementado em HTML e CSS, sem alterações na lógica JavaScript (OS-003).
- Adicionados ícones SVG inline de download e compartilhamento; a cor segue `currentColor` e os ícones são ocultos das tecnologias assistivas porque os botões já têm rótulos textuais.
- Atualizada a cor de tema do navegador e a versão da folha de estilos no HTML para evitar cache antigo.
- Mantida a preferência por movimento reduzido do sistema.

### Verificações e aceite técnico

- OS-001: 32 testes aprovados e contratos JavaScript preservados.
- OS-002: validação visual local impedida pelas restrições do ambiente. Testes no site publicado não comprovam equivalência com o código local.
- OS-004: revisão estática independente; 32 testes aprovados; três problemas de contraste identificados.
- OS-005: os três problemas de contraste foram corrigidos; 32 testes aprovados; `git diff --check` aprovado.
- OS-006: correções de contraste verificadas independentemente e aprovadas com ressalvas.
- Estado oficial: etapas 2 e 3 implementadas, versionadas e aceitas tecnicamente no escopo verificado; homologação visual pendente.

## Etapa 4 — redesign mobile e zoom

### Implementado

- Organização compacta da interface mobile, com navegação entre configurações e prévia, controles adequados ao toque e barra de exportação adaptada às safe areas.
- Corrigidos o gerenciamento de rolagem e o foco do diálogo de álbuns.
- Implementado zoom dedicado de 100% a 300%, com ampliação por pinça, controles acessíveis e navegação interna no chart ampliado.
- Preservado o zoom durante a consulta de álbuns; o zoom é reiniciado após geração bem-sucedida.
- Preservado o último chart válido após falha, com proteção contra exportação desatualizada.
- Mantida a independência entre a ampliação visual e os parâmetros de exportação.

### Qualificações registradas

- OS-008: redesign mobile implementado; 32 testes aprovados.
- OS-009: qualificação com ressalvas; ausência de zoom dedicado identificada.
- OS-009A: corrigidos rolagem e foco do diálogo de álbuns; 33 testes aprovados.
- OS-010: zoom dedicado implementado em módulo independente; 43 testes aprovados.
- OS-011: qualificação reprovada por incompatibilidade geométrica do zoom; três bugs registrados.
- OS-011A: corrigidos BUG-001, BUG-002 e BUG-003; 47 testes aprovados.
- OS-011B: três correções aceitas no escopo verificado; BUG-004 identificado.
- OS-011C: corrigida supressão indevida de cliques após cancelamento; 51 testes aprovados.
- OS-011D: BUG-004 aprovado independentemente; 51 testes aprovados; nenhuma regressão relacionada identificada.
- Estado oficial: Etapa 4 implementada, versionada e aceita tecnicamente no escopo verificado. Homologação visual pendente.

### Pendências de homologação

- Validação visual do redesign mobile e homologação visual pelo Product Owner.
- Comportamento real da pinça e do pan.
- Geometria e limites de rolagem renderizados.
- Seleção de álbuns após gestos em dispositivos reais.
- Preservação da rolagem, foco e escala durante o diálogo.
- Navegação por teclado e fechamento por Escape em navegador.
- Verificação das safe areas e possíveis transbordamentos.
- Integridade do PNG efetivamente baixado.
- Medições reais de desempenho da exportação e uso de memória.

## Etapa 5 — simplificação das configurações

### Implementado

- Configurações essenciais mantidas visíveis; agrupamento expansível descartado por não haver opções complementares independentes.
- Rótulo de formato alterado para tamanho do chart.
- Espaçamentos reduzidos, especialmente no mobile, preservando as áreas de toque.
- Mecanismo de persistência existente e chave `chartgen.preferences.v2` preservados.
- Nenhum módulo JavaScript de produção foi alterado.
- Adicionados dois testes de preferências.

### Qualificações registradas

- OS-013: 53 testes aprovados; `git diff --check` aprovado.
- OS-014: controles, opções e presets 3×3, 5×5 e 10×10 preservados; padrão 5×5 mantido; contratos HTML e JavaScript preservados. Confirmada cobertura de preferências válidas, ausentes e inválidas, indisponibilidade de armazenamento e descarte de estados temporários. Módulos de lógica, zoom, exportação e Last.fm inalterados. Qualificação aprovada com ressalva de homologação visual; 53 testes aprovados.
- Estado oficial: Etapa 5 implementada e aceita tecnicamente no escopo verificado, aguardando versionamento. A suíte não foi repetida nesta atualização documental.

## Etapa 6 — cancelada por decisão de produto

O sistema de temas para a composição exportada foi cancelado. O chart mantém uma identidade estética única, priorizando simplicidade, facilidade de uso e desempenho. Esta decisão não cancela o eventual tema escuro da interface geral do site, previsto para a Etapa 8. O cancelamento é uma decisão de produto e não uma reprovação definitiva da arquitetura experimental. As alterações experimentais foram removidas e o Checkpoint 03 foi restaurado; nove arquivos foram restaurados e o histórico Git foi preservado. Nenhuma implementação da Etapa 6 foi incorporada aos commits.

### Histórico da decisão

- OS-016: diagnóstico e proposta arquitetural.
- OS-017 a OS-020: implementação experimental do sistema de temas; não disponível no produto.
- OS-021: qualificação integrada identificou dois defeitos.
- OS-021A: correções implementadas; 72 testes aprovados.
- OS-021B: cancelada por decisão de produto.
- OS-021C: alterações experimentais removidas e retorno ao Checkpoint 03; suíte final com 53 testes aprovados e nenhuma falha.

## Etapa 7 — desempenho e cache

### Diagnóstico e decisões

- OS-023 registrou o cache LRU em memória, TTL de cinco minutos, capacidade de 12 entradas e até 400 álbuns por entrada.
- A exportação já limita a seis os carregamentos simultâneos de imagens. Foram identificadas chamadas redundantes quando URLs se repetem.
- Decisão do Lead: preservar a arquitetura atual de cache e API.

### Implementação e qualificação

- OS-024 implementou deduplicação de carregamentos por URL em cada exportação, compartilhamento de promessas, contagem de usos e liberação de imagens após o último uso.
- Preservação de posições, dimensões, qualidade e aparência no escopo testado; falhas compartilhadas tratadas; quatro testes adicionados.
- OS-024 registrou 57 testes aprovados. OS-025 reproduziu sete cenários sintéticos e confirmou o benchmark e o ciclo de vida dos recursos; não identificou defeitos funcionais relacionados. Qualificação aprovada com ressalvas, 57 testes aprovados e `git diff --check` aprovado.

| Caso | Álbuns | URLs únicas | Loader antes | Loader depois | Redução |
|---|---:|---:|---:|---:|---:|
| P01 | 9 | 9 | 9 | 9 | 0% |
| P02 | 25 | 25 | 25 | 25 | 0% |
| P03 | 100 | 100 | 100 | 100 | 0% |
| P04 | 25 | 20 | 25 | 20 | 20% |
| P05 | 100 | 50 | 100 | 50 | 50% |
| P06 | 100 | 10 | 100 | 10 | 90% |
| P07 | 100 | 1 | 100 | 1 | 99% |

Os números são chamadas ao loader em cenários sintéticos; não representam tráfego HTTP nem medem o tempo real de exportação.

### Limitações

- Validação em navegador pendente.
- Ganhos reais de velocidade e memória não mensurados.
- Frequência de URLs repetidas no uso cotidiano não mensurada.
- Isolamento entre exportações simultâneas avaliado estaticamente, sem teste dedicado.
- Estado oficial: Etapa 7 implementada, versionada e aceita tecnicamente no escopo verificado. Não foram repetidos testes ou benchmarks nesta atualização documental.

## Etapa 8 — polimento visual

### Implementado e qualificado

- OS-027 consolidou tokens cromáticos, refinou a tipografia secundária e os estados interativos, e integrou as cores e a família tipográfica do PNG aos tokens CSS com fallback.
- Geometria e dimensões da exportação, deduplicação de imagens e comportamento existente foram preservados no escopo verificado.
- Foram adicionados dois testes; 59 testes aprovados. Não houve validação visual em navegador.
- OS-028 confirmou consistência cromática, hierarquia tipográfica, foco visível, estados interativos, breakpoints, alvos mobile e `prefers-reduced-motion` no escopo estático; contratos HTML/JavaScript e dimensões/enquadramento/concorrência/deduplicação/recursos preservados.
- Contrastes verificados: texto principal 9,88:1; secundário 4,91:1; destaque 6,26:1; hover 8,12:1. Nenhum defeito funcional relacionado foi identificado.
- 59 testes aprovados; `git diff --check` aprovado. Classificação: aprovado.
- Não houve validação em navegador. A composição anterior já não incluía identificação textual Chart.fm; essa condição foi preservada e não constitui regressão. Não registrar marca-d'água ou identificação textual no PNG como recurso existente.
- Estado oficial: Etapa 8 implementada, versionada e aceita tecnicamente no escopo verificado.

## Etapa 9 — homologação final e encerramento

- OS-030 qualificou a versão candidata no escopo final e registrou a suíte final: 59 testes aprovados, nenhuma falha.
- O Product Owner aprovou expressamente a versão candidata. O desenvolvimento planejado está encerrado e o projeto está em preparação para publicação; publicação em produção não é registrada como realizada.
- Checkpoints consolidados: 01 — design system e redesign desktop (Etapas 2–3); 02 — redesign mobile e zoom (Etapa 4); 03 — simplificação das configurações (Etapa 5); 04 — otimização da exportação (Etapa 7); 05 — polimento visual (Etapa 8).
- A aprovação do Product Owner não substitui a homologação independente em navegador. Não há evidência para declarar realizados testes práticos individuais de ponta a ponta ou em dispositivos reais.
- Permanecem pendentes medições reais de desempenho e memória e a homologação funcional, estética e responsiva em navegador/dispositivos, incluindo comportamento de toque, rolagem, foco/teclado, safe areas, transbordamentos e integridade do PNG baixado.
- Os ganhos de benchmark da Etapa 7 representam redução de chamadas ao loader nos sete cenários sintéticos (0%, 0%, 0%, 20%, 50%, 90% e 99%). Não demonstram tráfego HTTP economizado nem aumento de velocidade de exportação no uso real.
- Etapa 6 (temas do chart) e tema escuro da interface permanecem cancelados; a Etapa 8 é exclusivamente polimento visual.

## Pendências preservadas

- Homologação funcional, estética e responsiva das etapas anteriores, incluindo validação em navegador e dispositivos reais.
- Navegação real por teclado e fechamento do diálogo por Escape em navegador.
- Comportamento real de pinça e pan, geometria/limites de rolagem renderizados, seleção após gestos em dispositivos reais e preservação de rolagem, foco e escala no diálogo.
- Verificação das safe areas e de possíveis transbordamentos.
- Integridade do PNG efetivamente baixado.
- Medições reais de desempenho da exportação e uso de memória.
- Contraste da borda do botão secundário no hover, quando necessária à identificação do controle.
- Problema preexistente de compartilhamento nativo.
- Consistência entre as cores da interface e do PNG exportado.
- Identificação dos arquivos auditados por hashes completos, ainda não registrada integralmente.

## Roadmap final

| Etapa | Escopo do plano | Estado |
|---|---|---|
| 6 | Sistema de temas para o chart exportado | Cancelada por decisão de produto |
| 7 | Desempenho e cache | Implementada, versionada e aceita tecnicamente |
| 8 | Polimento visual | Concluída e aceita tecnicamente |
| 9 | Homologação final funcional, estética e responsiva | Candidata aprovada pelo Product Owner; limitações independentes registradas |

## Critério para atualizar este registro

Marcar uma etapa como concluída somente depois de conferir os arquivos resultantes e registrar quais verificações foram realmente executadas. Não considerar os itens planejados ou pendentes de homologação como funcionalidades validadas. O aceite do Product Owner e a qualificação técnica não substituem evidências de testes práticos específicos.

## Encerramento Recap V1 — OS-036 a OS-039

### Entrega

- Recap V1 implementado como formato editorial que coexiste com o chart clássico.
- OS-036 a OS-038B consolidam a implementação, as correções e a qualificação da V1. Os resultados incluem correções de concorrência/cancelamento, preservação do último recap válido, proteção contra associação/exportação de dados de outra identidade e reutilização do SVG com capas incorporadas entre prévia, download e compartilhamento.
- Suíte reportada: 80 testes aprovados.
- O Product Owner homologou visualmente a Recap V1.
- Hospedagem migrada para Cloudflare Pages. Endereço oficial: https://chart-fm.pages.dev/.
- Desenvolvimento planejado da V1 encerrado; minutos ouvidos e gênero favorito permanecem como escopo futuro da V2.

### Limitações de dados e validação

- A contagem de scrobbles depende dos campos e da disponibilidade da API Last.fm. Para períodos paginados, o código calcula o total pela primeira e última página, pressupondo páginas intermediárias completas; a contagem pode ser imprecisa se os dados estiverem incompletos.
- A paginação real do Last.fm não foi validada.
- A homologação visual do Product Owner está registrada. Não inferir que todos os cenários práticos de navegador, rede, dispositivos ou integração foram individualmente executados sem evidência específica.

## Preparação do commit de publicação

Arquivos atualmente modificados que compõem a entrega documentada/código/testes: `README.md`, `REDESIGN_PROGRESS.md`, `chart-core.js`, `chart-export.js`, `index.html`, `lastfm.js`, `script.js`, `style.css`, `tests/api.test.cjs`, `tests/app.test.cjs`, `tests/core.test.cjs`, `tests/export.test.cjs` e `tests/markup.test.cjs`. O diretório não rastreado `.vscode/` foi excluído desta relação e não deverá ser versionado.