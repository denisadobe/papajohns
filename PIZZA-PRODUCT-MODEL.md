# Modelo de produto das pizzas no Adobe Commerce (proposta)

Base: o montador de pizza do papajohns.cl (drawer "Personaliza tu pizza") e o que o drop-in de PDP
instalado (storefront-pdp 3.4.0) renderiza nativamente no drawer do site
(`scripts/components/commerce-product-drawer`): **opções configuráveis**, **opções de bundle**
(com quantidade por seleção) e **customizable options**.

## Os grupos do montador no site original

| Grupo (original) | Tipo de escolha | Exemplo de preço | Precisa de estoque? |
|---|---|---|---|
| Tamaño (Requerido) | 1 de 4 | Individual $5.900 / Mediana $13.000 / Familiar $16.900 / XL $21.900 (preço total muda por pizza) | Sim (massa/caixa por tamanho) |
| Tipo de masa (Requerido) | 1 de 5 | Masa Maestra, Tradicional, Delgada grátis; Borde de queso / Parmesan Crunch +$3.490 (+$3.790 em algumas) | Opcional (borda recheada sim) |
| Cantidad de salsa (Requerido) | 1 de 4 | Extra salsa +$1.940; os outros grátis | Não |
| Queso (Requerido) | 1 de 4 | Extra Mozzarella com preço; Sin/Poca grátis | Não (ou sim para mozzarella) |
| Shots | vários | Pesto, BBQ +$1.940 | Não |
| Carnes / Vegetales / Quesos especiales | vários, com o padrão da pizza já marcado (ex.: Pepperoni NORMAL / DOBLE) | +$1.940 cada extra | **Sim: é aqui que entra o "ingrediente em falta"** |

## Recomendação

Uma **pizza = 1 produto Bundle** (preço dinâmico), com:

1. **Tamanho → opção de bundle "radio" obrigatória**, cujas seleções são produtos simples
   "Base Mediana / Familiar / XL" (um por tamanho, com preço e **estoque**).
   - Preço total = base do tamanho + extras, como no original.
   - Sem estoque de um tamanho → a opção aparece indisponível.
2. **Ingredientes (Carnes, Vegetales, Shots, Quesos especiales) → opções de bundle "checkbox"**, cada
   ingrediente um produto simples com preço (+$1.940) e **estoque**.
   - Os ingredientes da receita entram como seleção **padrão** (`is_default`), e o cliente pode desmarcar ("quitar").
   - "Doble" = quantidade 2 da seleção (o drop-in já envia `bundleOptionQuantities`).
   - **Demo de falta de estoque:** zere o estoque de um ingrediente (ex.: Champiñón). Ele fica visível mas não selecionável, e o pedido não sai com ele.
3. **Escolhas que só mudam preço (Tipo de masa, Cantidad de salsa, Queso) → customizable options**
   (radio, obrigatória) com acréscimo fixo (+$3.490 / +$1.940 / $0).
   - Não controlam estoque; vão no pedido como opção do item.
4. **Escolhas só informativas** (ex.: "cortar em 12", "bem assada", observação para a cozinha) →
   customizable option com preço $0 (radio, ou campo de texto para observação).
   - Vão no pedido sem mexer em preço nem estoque.

Por que não os outros tipos:

- **Configurável** (variações por tamanho): dá estoque por tamanho, mas **não** tem estoque por
  ingrediente. Ingredientes viram customizable options, só com preço.
  - Serve se a demo de "ingrediente em falta" não for necessária.
  - É o mais simples de cadastrar.
- **Agrupado (grouped)**: adiciona cada filho como **linha separada** no carrinho, sem regra de
  "1 obrigatório". Não serve para montar uma pizza.
  - Serve no máximo para uma vitrine de produtos independentes, ex.: "bebidas para acompanhar".
- **Promoções/combos** (Box Navideña, 2 pizzas + bebida) → também Bundle, com uma opção por item do combo,
  ou cart price rules para descontos.

## Pontos a validar quando os produtos existirem

- **Preço do extra por tamanho.** No original é fixo (+$1.940), o que funciona no bundle. Se variar por tamanho, use um
  produto de ingrediente por tamanho ou um preço por regra.
- **Como o drop-in mostra um bundle "checkbox" com seleção padrão e quantidade:** testar com 1 pizza real
  e só então cadastrar as 10.
- **Moeda CLP, país padrão Chile e nomes dos meios de pagamento:** são configurações da loja. Hoje os meios de pagamento
  aparecem como "Cartão de Crédito" e "Pix", herdados do Porto, porque é o mesmo tenant.
- **Imagens dos produtos:** são necessárias para o drawer e os cards.
