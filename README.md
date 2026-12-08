# Solísio

**Potencial solar e eólico por município**

Prévia da consulta solar offline. Abra `solisio.html` com dois cliques ou hospede o próprio arquivo em HTTPS. Para incorporar em uma página, aponte um iframe para o HTML hospedado.

```html
<iframe src="solisio.html" title="Solísio — Potencial solar e eólico por município"
        width="100%" height="850"></iframe>
```

Selecione a UF e o município. Na opção **Plano horizontal**, importe o arquivo `global_horizontal_means.csv` extraído do ZIP nacional do Atlas Solar. O Solísio lista os pontos em até 15 km da sede, em ordem de distância WGS84. O CSV permanece no dispositivo. No Windows, o executável x64 abre a mesma interface no navegador padrão.

## Dados e cobertura

- Sedes e códigos históricos de seis dígitos do material original, com 5.570 municípios. A edição e a data do cadastro municipal não foram informadas no material recebido.
- Plano horizontal com as médias mensais e anual da irradiação diária do **Atlas Brasileiro de Energia Solar, INPE/LABREN, 2017**. O CSV nacional tem 72.272 pontos e valores em Wh/m²/dia. A interface apresenta kWh/m²/dia. A base tem termos próprios, incluindo a exigência de autorização expressa do INPE para cópia comercial. [Dados e termos do Atlas Solar](https://labren.ccst.inpe.br/atlas_2017.html)
- O arquivo de irradiação direta normal do REV01 tem o mesmo esquema do CSV horizontal. Importe o arquivo horizontal com seu nome original. A verificação do nome ajuda a evitar a troca acidental das duas grades.
- O SunData informa inclinação mínima de 10° para seus resultados em planos inclinados. A comparação com a convenção efetiva do CSV de plano inclinado do LABREN ficou pendente. [Documentação do SunData](https://www.cresesb.cepel.br/index.php?section=sundata)
- As quatro métricas eólicas continuam indisponíveis na interface. O produto legado tem resolução sazonal a 50 m. O Novo Atlas do CEPEL lista as quatro métricas como médias anuais da simulação de 2013 a 100 m. [Mapas e dados do Novo Atlas](https://novoatlas.cepel.br/index.php/mapas-tematicos/)

## Consultas online

Em 8 de dezembro de 2026, as URLs HTTPS do SunData e do Atlas Eólico do CRESESB retornaram uma página de bloqueio do CEPEL a partir do ambiente de verificação. Os downloads do Novo Atlas testados retornaram a mesma página. A variante com `www` do CRESESB falhou na validação do nome do certificado no Windows.

O script histórico do SunData aponta para um POST de formulário com `latitude_dec`, `longitude_dec`, `hemi_lat`, `formato`, `lang`, `section`, `latitude` e `longitude`. O exemplo usa latitudes e longitudes decimais em módulo nos campos de entrada, hemisfério sul igual a 0, norte igual a 1 e coordenadas com sinal nos campos `latitude` e `longitude`. O fragmento `#data` pertence à navegação da página. A resposta atual, o comportamento com coordenadas do hemisfério norte e a leitura em navegador seguem sem confirmação.

## Compilação e verificação

Execute no diretório do repositório com Python 3 e o diretório original extraído ao lado do checkout.

```powershell
py -3 build.py --originais '../PESQUISA INDICE'
py -3 verify.py '../PESQUISA INDICE' 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
```

A verificação usa Edge headless em uma janela de 390 px, via `file://`, com o CSV histórico real. Cobre a busca de Barretos, a comparação com uma varredura da grade, o limite de 15 km e seus vizinhos imediatos, desempate, consulta sem pontos, acentos, cidades homônimas, cadastro com latitudes positivas, troca de ponto e descarte da importação de uma seleção anterior. O launcher Windows foi executado e o HTML extraído teve o SHA-256 conferido. A validação em Safari, em HTTPS, em dispositivo Android e em emulador ficou pendente.

O código original do Solísio e seu logotipo são licenciados sob MIT. As grades mantêm os termos das respectivas fontes.
