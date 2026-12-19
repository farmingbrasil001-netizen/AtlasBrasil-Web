# Atlas Brasil Web

Site responsivo com mapa dos 26 estados e do Distrito Federal, pesquisa de notícias, vídeos e checagens. Funciona no navegador do celular e do computador.

## Abrir

Abra `index.html` no navegador. Para editar, abra a pasta no VS Code. Não há etapa de instalação ou compilação.

Selecione dois estados no mapa para pesquisar pelos locais. O campo de tema permite uma busca personalizada. A linha é uma ligação visual entre os estados.

## Publicar no GitHub Pages

Envie os arquivos da pasta ao repositório. Em Settings → Pages, escolha **Deploy from a branch**, a branch **main** e a pasta **/ (root)**.

## Fontes e limites

- O mapa usa dados públicos do IBGE distribuídos por [br-geojson](https://github.com/henriquemalvar/br-geojson), sob CC0.
- Notícias vêm do Google Notícias por meio do serviço público RSS2JSON. A consulta é enviada a esses serviços.
- Vídeos vêm da busca pública do PeerTube na instância Framatube. São filtrados pela data de publicação e pela duração máxima de 16 horas.
- Checagens procuram títulos relacionados de Aos Fatos e Lupa. Uma correspondência de palavras não comprova uma afirmação.
- O botão de resumo envia títulos públicos ao serviço GrexLabs. A IA não assiste aos vídeos. Se o serviço estiver indisponível, consulte os links das fontes.
- As fontes externas podem limitar pedidos ou ficar indisponíveis. O mapa permanece disponível localmente.

## Arquivos

`index.html` contém a página, `styles.css` a aparência, `app.js` a lógica e `map-data.js` os limites do mapa.
