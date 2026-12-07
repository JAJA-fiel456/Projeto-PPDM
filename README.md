# Ecompra

Ecompra e uma aplicacao web instalavel para organizar produtos e listas de compras. O publico-alvo sao pessoas que querem registrar itens, consultar precos e quantidades e montar uma lista de compras, inclusive sem conexao depois do primeiro acesso.

## Funcionalidades

- Vitrine com busca, precos, quantidades disponiveis e favoritos.
- Cadastro de produtos com nome, preco, quantidade, descricao e foto.
- Captura de foto pela camera do dispositivo ou selecao de imagem.
- Lista de compras com ajuste de quantidades e total estimado.
- Favoritos e produtos armazenados localmente no IndexedDB.
- Manifest, Service Worker, Cache API e telas principais disponiveis offline.
- Notificacao opcional ao cadastrar um produto.

## Executar localmente

Na pasta do projeto, inicie um servidor HTTP:

```sh
python3 -m http.server 8000
```

Abra `http://localhost:8000`. A camera e as notificacoes dependem de permissao do navegador e de um contexto seguro (HTTPS ou localhost). Os produtos e a lista ficam neste dispositivo e navegador; nao ha sincronizacao com servidor.

## Estrutura

- `index.html`: vitrine e busca de produtos.
- `adicionar.html`: cadastro de produtos e camera.
- `favoritos.html`: produtos salvos.
- `carrinho.html`: lista de compras.
- `app.js`, `styles.css`, `sw.js` e `manifest.webmanifest`: logica, interface e recursos da PWA.
