# Solísio

**Potencial solar e eólico por município**

Baixe o HTML, o APK para Android e o arquivo de verificação SHA-256 na [pré-release v0.1.0-alpha.3](https://github.com/akioShaolin/solisio/releases/tag/v0.1.0-alpha.3).

No computador, abra `solisio.html` em um navegador com suporte à descompactação gzip pela API `DecompressionStream`, como o Edge usado na validação. No Android, instale `Solisio-Android.apk` e abra **Solísio**. As duas versões incluem a interface, as sedes municipais e as grades nacionais usadas nas consultas. O link Galeria -2048 no rodapé leva à página do projeto. [Galeria -2048](https://www.galeria-2048.com.br/projetos/solisio/)

## Consulta

- **Município** abre por padrão. Escolha a UF e o município. Digitar no próprio seletor ajuda a localizar nomes. Mudar a UF limpa o município e o resultado anterior.
- **Coordenadas** aceita latitude e longitude WGS84 em campos separados. O exemplo de Cacoal (RO) aparece como `-11,43` e `-61,44` em graus decimais ou `11°25′48″ S` e `61°26′24″ O` em GMS. Ao trocar o formato, a posição válida é preservada.

O Solísio busca todos os pontos do atlas selecionado até 15.000 metros do centro pela distância geodésica WGS84, antes de arredondar. O primeiro resultado é o mais próximo. Em **Outros pontos até 15 km**, selecionar outra posição atualiza o gráfico, a tabela e a fonte.

A base incorporada fornece o resultado no próprio aplicativo, inclusive na primeira abertura sem internet. O crédito de cada série incorporada identifica a edição do atlas, a data do arquivo de origem e a data de preparação da cópia. Na consulta solar, a indicação **Consulta ao vivo** aparece quando o navegador consegue ler do SunData uma série compatível com o ponto, a edição, os períodos e a métrica. Uma falha de leitura mantém visíveis os dados incorporados e seu crédito. Na consulta eólica, o serviço legado do CRESESB responde para 50 m de altura. Os valores exibidos a 100 m vêm da grade incorporada do CEPEL.

**Copiar tabela** copia as duas colunas com cabeçalhos, tabulação e vírgula decimal. Zeros continuam numéricos e valores ausentes deixam a célula vazia. Se o navegador bloquear a cópia, selecione o comando de copiar do dispositivo no texto já destacado.

### Exemplos de consulta

**Jaguaré (ES), na web.** O gráfico e a tabela mostram o único valor de velocidade do vento disponível para o ponto selecionado, a média anual de 5,767 m/s a 100 m na simulação de 2013. A captura registra uma versão anterior do rodapé.

![Consulta de Jaguaré com a barra anual à esquerda e a tabela à direita.](docs/imagens/vento-jaguare-web.png)

<details>
<summary>Caldas Novas (GO), no Android</summary>

A consulta solar no plano horizontal mostra as doze médias mensais de irradiação e a média diária anual de 5,291 kWh/m²/dia. A tabela aparece abaixo do gráfico na tela do celular.

![Consulta de Caldas Novas no Android com os meses de janeiro a dezembro e a linha da média anual.](docs/imagens/solar-caldas-novas-android.jpeg)

</details>

<details>
<summary>Histórico do projeto — formulário Pesquisa Índice</summary>

O protótipo em C# foi criado em Windows Forms no Visual Studio. A captura preserva o formulário com os rótulos provisórios do Designer.

![Janela Pesquisa Índice com dois campos de texto, duas caixas de seleção e uma lista vazia.](docs/imagens/pesquisa-indice-winforms.png)

</details>

## Dados incorporados

| Base | Cobertura e resolução | Datas da fonte |
| --- | --- | --- |
| Sedes históricas do material original | 5.570 códigos municipais de seis dígitos, ligados às coordenadas por código | A data cadastral não foi informada |
| Atlas Brasileiro de Energia Solar, INPE/LABREN, 2ª edição | 72.272 pontos por grade. Plano horizontal e inclinação igual à latitude, 12 médias diárias mensais e média diária anual publicada | Atlas 2017, arquivos nacionais com última modificação HTTP em 20/02/2019 |
| Atlas Eólico Brasileiro, CEPEL, Simulações 2013 | 400.194 pontos. Velocidade, escala C e forma k anuais a 100 m | Simulação 2013, arquivo nacional com última modificação HTTP em 28/02/2024 |

O empacotamento confere o SHA-256 de cada CSV nacional. As coordenadas e métricas do vento mantêm a precisão numérica da fonte. A irradiação solar é guardada em Wh/m²/dia e convertida para kWh/m²/dia na leitura. As faixas de latitude são comprimidas separadamente para que cada consulta descompacte apenas as faixas necessárias. Os dados de irradiação direta normal da planilha REV01 não entram nas duas séries solares.

O plano inclinado do LABREN segue o ângulo da latitude da célula, voltado para o equador. O SunData faz sua própria transposição e publica o ângulo e a orientação da linha selecionada. No eólico, a densidade de potência de 2013 aparece em mapa temático, mas falta uma coluna numérica correspondente no CSV nacional. A interface identifica a métrica como indisponível para o ponto. [Atlas Solar](https://labren.ccst.inpe.br/atlas_2017.html) · [Mapa de densidade do CEPEL](https://novoatlas.cepel.br/wp-content/uploads/2017/03/7.MapasTematicos-DensidadeDePotencia100m.pdf)

O INPE permite o uso da base solar como entrada de análises com atribuição e solicita crédito na apresentação do aplicativo e nos gráficos e tabelas. O CEPEL disponibiliza os dados eólicos consolidados para download no portal do atlas. A licença MIT cobre o código original e o logotipo do Solísio. O HTML e o APK incluem as grades nacionais. A cópia integral ou parcial da base solar para fins comerciais requer autorização expressa do INPE. [Condições do INPE](https://labren.ccst.inpe.br/atlas_2017.html) · [Distribuição oficial do CEPEL](https://novoatlas.cepel.br/index.php/atlas-online/)

## Consulta direta ao CRESESB

Em 08/12/2026, os formulários solar e eólico aceitaram POST HTTPS para `https://cresesb.cepel.br/index.php` com resposta HTML. O corpo usa `application/x-www-form-urlencoded`, os campos `latitude_dec` e `longitude_dec` em módulo, `hemi_lat` igual a 0 para sul ou 1 para norte, `formato=1`, `lang=pt`, além de `latitude` e `longitude` com sinal. O campo `section` recebe `sundata` ou `atlas_eolico`. [SunData](https://cresesb.cepel.br/index.php?section=sundata) · [Consulta eólica](https://cresesb.cepel.br/index.php?section=atlas_eolico)

- **Solar.** Em Barretos (−20,55°, −48,56°), o formulário retornou 5,81 kWh/m²/dia em janeiro na horizontal e 5,26 no plano de 21° N. A posição solar identificada como 10340 no SunData corresponde ao ID 10341 no LABREN. Em Boa Vista (+2,82°, −60,67°), a resposta da estação Cantá apresentou janeiro de 4,60 e 4,50 kWh/m²/dia e inclinação de 3° N. A integração usa as coordenadas com a precisão publicada e o ângulo retornado na tabela.
- **Eólico.** O formulário legado a 50 m apresentou em Barretos médias anuais de 4,86 m/s, C de 5,49 m/s, k de 2,11 e densidade de 129 W/m². Em Boa Vista os valores foram 5,16 m/s, 5,82 m/s, 1,92 e 172 W/m². Essa resposta pertence a outra altura e edição. Os resultados do Novo Atlas a 100 m vêm da grade de 2013.
- **Acesso do navegador.** As oito tentativas diretas no Edge (dois modos, norte e sul, `file://` e HTTP local) falharam por ausência do cabeçalho CORS `Access-Control-Allow-Origin`. Os POSTs feitos fora do navegador retornaram HTTP 200. O aviso na interface informa o resultado da tentativa atual, inclusive falta de rede ou tempo excedido.

## Compilação e revisão local

Para gerar o HTML, use Python 3.11 ou posterior e a pasta histórica `PESQUISA INDICE`. Ela deve conter `Codigo_Nome_Municipios.txt` e `Sedes_Coordenadas_Municipios.csv`. Esses dois arquivos municipais acompanham o acervo local e precisam ser fornecidos a quem for recompilar a partir de um clone. Com a pasta ao lado do repositório, execute o comando na raiz do checkout.

```powershell
py -3 build.py --originais '../PESQUISA INDICE'
```

Para as grades solar e eólica, o gerador reutiliza os arquivos verificados presentes na pasta histórica ou no cache e baixa as grades oficiais faltantes. `--cache-atlas` escolhe a pasta de cache, `--data-copia AAAA-MM-DD` registra a data de preparação e `--saida` altera o destino do HTML. As URLs, datas HTTP e resumos SHA-256 estão em `snapshots.py`.

O empacotamento do Android usa o `solisio.html` da raiz do checkout e o apresenta em uma WebView. A compilação local usa JDK 17, Android SDK Build Tools 35 e o `android.jar` da plataforma 35. Execute `py -3 android/build.py --help` para consultar os argumentos. O APK de distribuição local se chama `Solisio-Android.apk` e usa uma chave de desenvolvimento guardada fora do repositório.

Para executar a verificação automática no Edge, o Python precisa do pacote `websocket-client`. A verificação usa os arquivos de referência extraídos `GLOBAL_HORIZONTAL/global_horizontal_means.csv` e `DIRECT_NORMAL/direct_normal_means.csv` dentro da pasta histórica. Execute `py -3 verify.py --help` para consultar os argumentos. A opção `--excel` verifica a colagem e o cálculo no Excel para Windows e também requer o pacote `pywin32`.

### Resultado da validação de 08/12/2026

- Dois perfis limpos do Edge abriram o HTML em arquivo local (1.200 px) e em HTTP local (390 px). Município e coordenadas produziram gráfico e tabela na mesma aba. A troca de UF limpou a seleção anterior. No arquivo local, ambas as consultas ao CRESESB excederam 10 segundos. Em HTTP local, o navegador não conseguiu ler a resposta solar e a consulta eólica excedeu 10 segundos. As séries incorporadas continuaram disponíveis nos dois perfis.
- Em um ensaio separado com uma resposta solar simulada do SunData, o gráfico e a tabela passaram a exibir os valores da resposta. O crédito e o link também mudaram para o SunData. O ensaio distinguiu o ID 10340 do serviço e o ID 10341 da grade incorporada.
- Barretos teve seis pontos solares. O primeiro foi o ID 10341 a 5.598,99 m da sede, com 5,807 kWh/m²/dia em janeiro e 5,194 na média anual horizontal. O centro manual −20,5005°, −48,4490° retornou o ID 10342 a zero metro. A consulta eólica encontrou 29 pontos. O teste incluiu ainda Boa Vista, mudança de ponto, busca vazia e falha simulada da base.
- A tabela do ponto alternativo 10163 ocupou 14 linhas por duas colunas no Excel. Os 13 valores entraram como números e `=B2*2` retornou 11,646.
- Na primeira consulta com a rede desligada, o HTML de 13,29 MiB retornou os valores solares e eólicos no Edge. Em largura de 390 px, o heap JavaScript medido após a coleta de memória foi de 1,31 MiB antes da busca, 15,19 MiB após a consulta solar e 15,86 MiB após a eólica. A medição foi feita no desktop.
- A assinatura v2/v3 do APK foi verificada, e o HTML incluído no aplicativo Android foi conferido com o da distribuição web. A validação desta compilação em um aparelho Android, no Safari e no GitHub Pages permanece pendente.

Para uma prévia em servidor estático local, sirva a pasta de distribuição e abra o arquivo pelo caminho `/solisio.html`. Em uma futura incorporação autorizada, o iframe pode usar o arquivo relativo:

```html
<iframe src="solisio.html" title="Solísio — Potencial solar e eólico por município"
        width="100%" height="850"></iframe>
```
