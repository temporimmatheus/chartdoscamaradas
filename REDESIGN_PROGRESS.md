# Chart.fm — andamento do redesign

Este arquivo registra o trabalho realizado seguindo o plano de redesign vaporwave/dream pop. O objetivo visual aprovado é manter uma ferramenta direta, com capas em destaque e uma mistura de minimalismo, dream pop e referências retrô discretas.

## Estado atual

- Etapa 1: concluída.
- Etapas 2 e 3: implementadas, versionadas e aceitas tecnicamente no escopo verificado; homologação visual pendente.
- Etapa 4: implementada e aceita tecnicamente no escopo verificado; aguardando versionamento e homologação visual.
- Etapas 5 a 9: não iniciadas.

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
4. O README contém resultados de testes datados de 19/11/2026; eles são registros históricos e não foram tratados como validação das etapas 2 a 4.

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
- Estado oficial: Etapa 4 implementada e aceita tecnicamente no escopo verificado, aguardando versionamento. A suíte não foi repetida nesta atualização documental.

### Pendências de homologação

Não declarar os seguintes itens como verificados ou concluídos:

- Validação visual do redesign mobile e homologação visual pelo Product Owner.
- Comportamento real da pinça e do pan.
- Geometria e limites de rolagem renderizados.
- Seleção de álbuns após gestos em dispositivos reais.
- Preservação da rolagem, foco e escala durante o diálogo.
- Navegação por teclado e fechamento por Escape em navegador.
- Verificação das safe areas e possíveis transbordamentos.
- Integridade do PNG efetivamente baixado.

### Pendências anteriores preservadas

- Homologação visual desktop.
- Contraste da borda do botão secundário no hover, quando necessária à identificação do controle.
- Problema preexistente de compartilhamento nativo.
- Consistência entre as cores da interface e do PNG exportado.
- Identificação dos arquivos auditados por hashes completos, ainda não registrada integralmente.

## Próximas etapas

| Etapa | Escopo do plano | Estado |
|---|---|---|
| 5 | Simplificação das configurações, preferências persistentes e textos | Não iniciada |
| 6 | Temas e personalização do chart exportado | Não iniciada |
| 7 | Desempenho, cache e organização técnica necessária | Não iniciada |
| 8 | Polimento visual, microinterações e tema escuro | Não iniciada |
| 9 | Validação desktop/mobile, tamanhos, API, exportação e acessibilidade | Não iniciada |

## Critério para atualizar este registro

Marcar uma etapa como concluída somente depois de conferir os arquivos resultantes e registrar quais verificações foram realmente executadas. Não considerar os itens planejados ou pendentes de homologação como funcionalidades validadas.
