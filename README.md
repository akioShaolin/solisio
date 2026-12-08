# Solísio

**Potencial solar e eólico por município**

Prévia offline para irradiação solar e métricas eólicas do Novo Atlas do CEPEL. Abra `solisio.html` com dois cliques ou hospede o próprio arquivo em HTTPS. Para incorporar em uma página, aponte um iframe para o HTML hospedado.

```html
<iframe src="solisio.html" title="Solísio — Potencial solar e eólico por município"
        width="100%" height="850"></iframe>
```

Selecione a UF e o município. Na opção **Plano horizontal**, importe o arquivo `global_horizontal_means.csv` extraído do ZIP nacional do Atlas Solar. Em **Inclinação igual à latitude**, importe tilted_latitude_means.csv do ZIP nacional de plano inclinado. O Solísio lista os pontos em até 15 km da sede, em ordem de distância WGS84. Para **Eólico**, importe dados_gerais_Brasil.csv na seção de CSVs do Novo Atlas. O arquivo nacional tem cerca de 382 MB. O CSV permanece no dispositivo. No Windows, o executável x64 abre a mesma interface no navegador padrão.

## Dados e cobertura

- Sedes e códigos históricos de seis dígitos do material original, com 5.570 municípios. A edição e a data do cadastro municipal não foram informadas no material recebido.
- Plano horizontal com as médias mensais e anual da irradiação diária do **Atlas Brasileiro de Energia Solar, INPE/LABREN, 2017**. O CSV nacional tem 72.272 pontos e valores em Wh/m²/dia. A interface apresenta kWh/m²/dia. A base tem termos próprios, incluindo a exigência de autorização expressa do INPE para cópia comercial. [Dados e termos do Atlas Solar](https://labren.ccst.inpe.br/atlas_2017.html)
- O arquivo de irradiação direta normal do REV01 tem o mesmo esquema do CSV horizontal. Importe o arquivo horizontal com seu nome original. A verificação do nome ajuda a evitar a troca acidental das duas grades.
- Plano inclinado do INPE/LABREN com o ângulo da latitude da célula, voltado para o equador. Em Barretos, o ponto 10341 corresponde a 20,5005° e publica 5,245 kWh/m²/dia em janeiro e 5,423 na média anual. O SunData usa um método de transposição diferente e publica um ângulo inteiro acompanhado da orientação.
- Novo Atlas Eólico Brasileiro, CEPEL, Simulações 2013. A grade nacional independente tem 400.194 posições e disponibiliza velocidade média anual, fator de escala C e fator de forma k a 100 m acima do solo. O produto legado tem resolução sazonal a 50 m. [Mapas e dados do Novo Atlas](https://novoatlas.cepel.br/index.php/mapas-tematicos/)

## Consultas online

Em 8 de dezembro de 2026, o formulário do SunData respondeu via POST a https://cresesb.cepel.br/index.php, com Content-Type text/html; charset=utf-8. A URL do formulário inclui o fragmento #data para a navegação local. O corpo é application/x-www-form-urlencoded e usa latitude_dec e longitude_dec em módulo, hemi_lat (0 sul, 1 norte), formato=1, lang=pt, section=sundata e os campos latitude e longitude com sinal.

- Barretos, SP, -20,55 e -48,56. Resposta de 18h20 BRT. A estação do SunData 10340 em 20,5° S e 48,549° O apresentou 5,81 em janeiro no plano horizontal e 5,26 no plano inclinado a 21° N, em kWh/m²/dia. O ponto correspondente na grade LABREN tem ID 10341. Por isso, uma integração precisa conferir as coordenadas.
- Boa Vista, RR, +2,82 e -60,67. Resposta de 18h21 BRT. Na estação Cantá (71343), o SunData apresentou janeiro de 4,60 no plano horizontal e 4,50 no plano inclinado, em kWh/m²/dia. O próprio HTML exibiu 3° N na linha de latitude, embora a documentação descreva um mínimo de 10°. Use a convenção efetivamente publicada quando a integração ao vivo estiver disponível.

No Edge, a resposta do POST não foi legível por fetch tanto via file:// quanto na origem HTTPS de GitHub Pages. O Solísio usa os dados locais nas tabelas. O botão **Abrir consulta no CRESESB** envia as coordenadas da sede ao formulário oficial em nova aba. O formulário eólico usa os mesmos campos, com section=atlas_eolico. Em Barretos, o POST eólico sem Origin não retornou antes do limite de 28 segundos. O CSV nacional do Novo Atlas contém velocidade a 100 m e os fatores de Weibull. No ponto 64885, próximo à sede histórica de Barretos, o CSV publica velocidade de 5,248630 m/s, fator C de 5,925910 m/s e fator k de 2,096240. São valores anuais da simulação de 2013. A densidade de potência está em um mapa temático separado, sem coluna correspondente no cabeçalho do CSV nacional inspecionado.
## Compilação e verificação

Execute no diretório do repositório com Python 3 e o diretório original extraído ao lado do checkout.

```powershell
py -3 build.py --originais '../PESQUISA INDICE'
py -3 verify.py '../PESQUISA INDICE' 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
```

A verificação usa Edge headless em uma janela de 390 px, via `file://`, com o CSV histórico real. Cobre a busca de Barretos, a comparação com uma varredura da grade, o limite de 15 km e seus vizinhos imediatos, desempate, consulta sem pontos, acentos, cidades homônimas, cadastro com latitudes positivas, troca de ponto e descarte da importação de uma seleção anterior. O launcher Windows da v0.1.0-alpha.1 foi executado e o HTML horizontal extraído teve o SHA-256 conferido. O Windows negou a execução do binário recompilado para a alpha.2. O HTML pode ser aberto diretamente. No Edge, o CSV eólico nacional retornou 29 pontos em Barretos, de acordo com uma varredura completa, e os valores de velocidade, C e k foram conferidos no CSV oficial. A abertura e a inicialização da interface foram conferidas no GitHub Pages. A validação em Safari, em dispositivo Android e em emulador ficou pendente.

O código original do Solísio e seu logotipo são licenciados sob MIT. As grades mantêm os termos das respectivas fontes.
