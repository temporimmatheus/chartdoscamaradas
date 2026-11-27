# chart.fm · chart generator

Aplicação estática para montar charts com os álbuns mais ouvidos de um perfil no Last.fm.

## Usar

Abra `index.html` ou sirva a pasta em um servidor estático. Para publicar, envie os arquivos da raiz e a pasta `assets` juntos. Não há compilação nem dependências de produção para instalar.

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
